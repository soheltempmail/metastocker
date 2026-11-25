//! TagGen AI Model Client & Content Dispatcher in Native Rust
//! Formats requests for Gemini, OpenAI, OpenRouter, Mistral, and Groq.
//! Automatically rotates to the next active key upon 429 rate limit errors.

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

use super::keys::{KeyRotationPool, ProviderType};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerationContentPayload {
    pub prompt: String,
    pub image_base64: Option<String>,
    pub mime_type: Option<String>,
    pub title_limit: Option<usize>,
    pub description_limit: Option<usize>,
    pub keywords_limit: Option<usize>,
    pub single_word_keywords: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedStockMetadata {
    pub title: String,
    pub description: String,
    pub keywords: Vec<String>,
    pub provider_used: String,
    pub model_used: String,
    pub key_id_used: String,
}

/// Strict 2026 commercial stock prompt builder
fn build_system_prompt(payload: &GenerationContentPayload) -> String {
    let title_max = payload.title_limit.unwrap_or(80);
    let desc_max = payload.description_limit.unwrap_or(120);
    let kw_max = payload.keywords_limit.unwrap_or(45);
    let single_word = payload.single_word_keywords.unwrap_or(true);

    format!(
        r#"You are an elite commercial stock photography metadata engine for Adobe Stock, Shutterstock, and Getty Images.
Analyze the provided visual subject and context. Return ONLY a single valid JSON object with keys:
- "title": (string) 30 to {title_max} characters. Strictly factual description of subject, action, context (5W framework). NEVER use subjective words like 'stunning', 'beautiful', '4K', 'amazing'.
- "description": (string) 50 to {desc_max} characters. Commercial stock caption detailing composition, lighting, environment, and visual attributes.
- "keywords": (array of strings) EXACTLY 35 to {kw_max} keywords.
  * Order strictly by relevance: Top-10 keywords MUST identify core subject, main action, and immediate context.
  * {single_word_rule}
  * NO camera technical terms (Canon, Nikon, f/1.8, ISO, 50mm, lens, bokeh).
  * NO duplicate words, NO generic fluff ('image', 'photo', 'picture').

Respond strictly with valid JSON. No conversational text, no markdown backticks."#,
        title_max = title_max,
        desc_max = desc_max,
        kw_max = kw_max,
        single_word_rule = if single_word {
            "All keywords MUST be single standalone words (e.g. 'portrait', 'modern', 'city'). NO multi-word phrases."
        } else {
            "Keywords can be single words or standard 2-word stock phrases."
        }
    )
}

/// Send content to AI providers based on rotating keys
pub async fn dispatch_content_with_rotation(
    pool: Arc<RwLock<KeyRotationPool>>,
    http_client: &reqwest::Client,
    payload: &GenerationContentPayload,
) -> Result<GeneratedStockMetadata, String> {
    let system_prompt = build_system_prompt(payload);
    let total_keys = {
        let p = pool.read().await;
        p.keys.len()
    };

    if total_keys == 0 {
        return Err("No AI provider keys configured in Rust backend.".to_string());
    }

    // Maximum attempts equal to number of keys
    let max_attempts = total_keys.min(6);

    for attempt in 0..max_attempts {
        // 1. Get next key from rotation
        let selected_key = {
            let mut p = pool.write().await;
            p.get_next_key()
        };

        let key = match selected_key {
            Some(k) => k,
            None => {
                return Err("All configured AI keys are currently on cooldown or disabled.".to_string());
            }
        };

        let provider = key.provider;
        let model = provider.default_model();

        // 2. Dispatch request to chosen provider
        let result = match provider {
            ProviderType::Gemini => {
                call_gemini_api(http_client, &key.key_value, model, &system_prompt, payload).await
            }
            ProviderType::OpenAI | ProviderType::OpenRouter | ProviderType::Groq => {
                let base_url = match provider {
                    ProviderType::OpenAI => "https://api.openai.com/v1/chat/completions",
                    ProviderType::OpenRouter => "https://openrouter.ai/api/v1/chat/completions",
                    ProviderType::Groq => "https://api.groq.com/openai/v1/chat/completions",
                    _ => unreachable!(),
                };
                call_openai_compatible_api(
                    http_client,
                    base_url,
                    &key.key_value,
                    model,
                    &system_prompt,
                    payload,
                )
                .await
            }
            ProviderType::Mistral => {
                call_openai_compatible_api(
                    http_client,
                    "https://api.mistral.ai/v1/chat/completions",
                    &key.key_value,
                    model,
                    &system_prompt,
                    payload,
                )
                .await
            }
        };

        // 3. Handle response or rotate on failure
        match result {
            Ok(parsed) => {
                let raw = sanitize_metadata(parsed, &payload.prompt);
                let keywords: Vec<String> = raw.keywords
                    .expect("keywords missing")
                    .as_array()
                    .map(|arr| arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
                    .unwrap_or_default();
                return Ok(GeneratedStockMetadata {
                    title: raw.title.expect("title missing"),
                    description: raw.description.expect("description missing"),
                    keywords,
                    provider_used: provider.as_str().to_string(),
                    model_used: model.to_string(),
                    key_id_used: key.id,
                });
            }
            Err(DispatchError::RateLimited(msg)) => {
                tracing::warn!(
                    "Key {} ({}) hit 429 rate limit: {}. Rotating to next key (attempt {}/{})...",
                    key.id,
                    provider.as_str(),
                    msg,
                    attempt + 1,
                    max_attempts
                );
                let mut p = pool.write().await;
                p.mark_cooldown(&key.id, 60); // 60s cooldown
            }
            Err(DispatchError::InvalidKey(msg)) => {
                tracing::error!(
                    "Key {} ({}) returned 401/403 invalid: {}. Disabling key and rotating...",
                    key.id,
                    provider.as_str(),
                    msg
                );
                let mut p = pool.write().await;
                p.mark_invalid(&key.id);
            }
            Err(DispatchError::NetworkOrParse(msg)) => {
                tracing::warn!(
                    "Key {} error: {}. Rotating...",
                    key.id,
                    msg
                );
            }
        }
    }

    Err("Failed to generate metadata after trying available keys in rotation pool.".to_string())
}

#[derive(Debug)]
enum DispatchError {
    RateLimited(String),
    InvalidKey(String),
    NetworkOrParse(String),
}

#[derive(Debug, Deserialize)]
struct RawStockJson {
    pub title: Option<String>,
    pub description: Option<String>,
    pub keywords: Option<serde_json::Value>,
}

fn parse_stock_json(raw_text: &str) -> Result<RawStockJson, String> {
    // Strip markdown code fences if model enclosed them in ```json ... ```
    let cleaned = raw_text
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();

    serde_json::from_str::<RawStockJson>(cleaned).map_err(|e| format!("JSON parse error: {} on: {}", e, cleaned))
}

fn sanitize_metadata(raw: RawStockJson, prompt_hint: &str) -> RawStockJson {
    let title = raw.title.unwrap_or_else(|| format!("Commercial stock subject {}", prompt_hint));
    let description = raw.description.unwrap_or_else(|| {
        format!("High resolution commercial stock photograph depicting {}.", prompt_hint)
    });

    let mut keywords = Vec::new();
    if let Some(val) = raw.keywords {
        if let Some(arr) = val.as_array() {
            for item in arr {
                if let Some(s) = item.as_str() {
                    let clean = s.trim().to_lowercase();
                    if !clean.is_empty() && !keywords.contains(&clean) {
                        keywords.push(clean);
                    }
                }
            }
        } else if let Some(s) = val.as_str() {
            for part in s.split(',') {
                let clean = part.trim().to_lowercase();
                if !clean.is_empty() && !keywords.contains(&clean) {
                    keywords.push(clean);
                }
            }
        }
    }

    RawStockJson {
        title: Some(title),
        description: Some(description),
        keywords: Some(serde_json::to_value(keywords).unwrap_or_default()),
    }
}

/// Call Gemini REST API
async fn call_gemini_api(
    client: &reqwest::Client,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    payload: &GenerationContentPayload,
) -> Result<RawStockJson, DispatchError> {
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model, api_key
    );

    let mut parts: Vec<serde_json::Value> = Vec::new();

    // If an image base64 was sent
    if let Some(img_b64) = &payload.image_base64 {
        let mime = payload.mime_type.as_deref().unwrap_or("image/jpeg");
        parts.push(serde_json::json!({
            "inlineData": {
                "mimeType": mime,
                "data": img_b64
            }
        }));
    }

    let user_text = if payload.prompt.trim().is_empty() {
        "Generate comprehensive commercial stock metadata for this image according to your instructions.".to_string()
    } else {
        format!("Visual subject / user context: {}\nGenerate complete stock metadata.", payload.prompt)
    };
    parts.push(serde_json::json!({ "text": user_text }));

    let request_body = serde_json::json!({
        "systemInstruction": {
            "parts": [{ "text": system_prompt }]
        },
        "contents": [{ "parts": parts }],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.2
        }
    });

    let res = client
        .post(&url)
        .json(&request_body)
        .send()
        .await
        .map_err(|e| DispatchError::NetworkOrParse(e.to_string()))?;

    let status = res.status();
    if status == reqwest::StatusCode::TOO_MANY_REQUESTS {
        return Err(DispatchError::RateLimited("Gemini quota/rate limit reached".into()));
    }
    if status == reqwest::StatusCode::UNAUTHORIZED || status == reqwest::StatusCode::FORBIDDEN {
        return Err(DispatchError::InvalidKey("Gemini key unauthorized or forbidden".into()));
    }
    if !status.is_success() {
        let body = res.text().await.unwrap_or_default();
        return Err(DispatchError::NetworkOrParse(format!("Gemini HTTP {}: {}", status, body)));
    }

    let json_resp: serde_json::Value = res
        .json()
        .await
        .map_err(|e| DispatchError::NetworkOrParse(e.to_string()))?;

    let candidate_text = json_resp["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .ok_or_else(|| DispatchError::NetworkOrParse("Missing text candidate in Gemini response".into()))?;

    let parsed = parse_stock_json(candidate_text)
        .map_err(|e| DispatchError::NetworkOrParse(e))?;

    Ok(sanitize_metadata(parsed, &payload.prompt))
}

/// Call OpenAI-compatible endpoints (OpenAI, OpenRouter, Groq, Mistral)
async fn call_openai_compatible_api(
    client: &reqwest::Client,
    endpoint: &str,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    payload: &GenerationContentPayload,
) -> Result<RawStockJson, DispatchError> {
    let mut user_content: Vec<serde_json::Value> = Vec::new();

    let user_text = if payload.prompt.trim().is_empty() {
        "Generate stock metadata for this image.".to_string()
    } else {
        format!("Subject context: {}. Generate stock metadata.", payload.prompt)
    };
    user_content.push(serde_json::json!({ "type": "text", "text": user_text }));

    if let Some(img_b64) = &payload.image_base64 {
        let mime = payload.mime_type.as_deref().unwrap_or("image/jpeg");
        let data_url = format!("data:{};base64,{}", mime, img_b64);
        user_content.push(serde_json::json!({
            "type": "image_url",
            "image_url": {
                "url": data_url,
                "detail": "low"
            }
        }));
    }

    let request_body = serde_json::json!({
        "model": model,
        "temperature": 0.2,
        "response_format": { "type": "json_object" },
        "messages": [
            { "role": "system", "content": system_prompt },
            { "role": "user", "content": user_content }
        ]
    });

    let res = client
        .post(endpoint)
        .header("Authorization", format!("Bearer {}", api_key))
        .json(&request_body)
        .send()
        .await
        .map_err(|e| DispatchError::NetworkOrParse(e.to_string()))?;

    let status = res.status();
    if status == reqwest::StatusCode::TOO_MANY_REQUESTS {
        return Err(DispatchError::RateLimited("Provider 429 rate limit".into()));
    }
    if status == reqwest::StatusCode::UNAUTHORIZED || status == reqwest::StatusCode::FORBIDDEN {
        return Err(DispatchError::InvalidKey("Provider 401/403 unauthorized".into()));
    }
    if !status.is_success() {
        let body = res.text().await.unwrap_or_default();
        return Err(DispatchError::NetworkOrParse(format!("Provider HTTP {}: {}", status, body)));
    }

    let json_resp: serde_json::Value = res
        .json()
        .await
        .map_err(|e| DispatchError::NetworkOrParse(e.to_string()))?;

    let message_text = json_resp["choices"][0]["message"]["content"]
        .as_str()
        .ok_or_else(|| DispatchError::NetworkOrParse("Missing message content in response".into()))?;

    let parsed = parse_stock_json(message_text)
        .map_err(|e| DispatchError::NetworkOrParse(e))?;

    Ok(sanitize_metadata(parsed, &payload.prompt))
}
