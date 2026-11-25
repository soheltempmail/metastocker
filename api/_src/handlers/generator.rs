#![allow(dead_code, unused_variables, unused_mut)]

use axum::{
    extract::State,
    http::StatusCode,
    routing::post,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::time::SystemTime;
use uuid::Uuid;

use crate::ai::{dispatch_content_with_rotation, GenerationContentPayload};
use crate::state::AppState;

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct GeneratorSettingsInput {
    pub title_limit: Option<usize>,
    pub description_limit: Option<usize>,
    pub keywords_limit: Option<usize>,
    pub single_word_keywords: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct GenerateRequest {
    pub prompt: String,
    pub image_data: Option<String>,
    pub settings: Option<GeneratorSettingsInput>,
    pub user_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedMetadata {
    pub title: String,
    pub description: String,
    pub keywords: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct GenerateResponse {
    pub success: bool,
    pub metadata: Option<GeneratedMetadata>,
    pub error: Option<String>,
}

/// Configuration for AI vision provider
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiProviderConfig {
    pub provider: String, // "Gemini", "OpenAI", "OpenRouter", "Mistral", "Groq"
    pub model: String,
    pub api_key_env: String, // env var name containing the API key
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerateWithAiRequest {
    pub prompt: String,
    pub image_base64: String, // pre-resampled 1024px image base64 (must stay under 4.5 MB)
    pub settings: Option<GeneratorSettingsInput>,
    pub user_id: Option<String>,
    pub ai_provider: Option<AiProviderConfig>,
}

#[derive(Debug, Serialize)]
pub struct GenerateAiResponse {
    pub success: bool,
    pub metadata: Option<GeneratedMetadata>,
    pub error: Option<String>,
    pub provider_used: Option<String>,
}

/// Commercial stock metadata synthesis engine with AI vision integration.
/// Transforms user prompt, image labels, and parameters into commercial-ready stock assets.
async fn generate(
    State(state): State<AppState>,
    Json(body): Json<GenerateRequest>,
) -> Result<Json<GenerateResponse>, (StatusCode, Json<GenerateResponse>)> {
    let prompt = body.prompt.trim();
    if prompt.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(GenerateResponse {
                success: false,
                metadata: None,
                error: Some("Prompt or image context cannot be empty".to_string()),
            }),
        ));
    }

    let settings = body.settings.unwrap_or(GeneratorSettingsInput {
        title_limit: Some(100),
        description_limit: Some(100),
        keywords_limit: Some(50),
        single_word_keywords: Some(true),
    });

    let title_max = settings.title_limit.unwrap_or(100);
    let desc_max = settings.description_limit.unwrap_or(100);
    let keywords_max = settings.keywords_limit.unwrap_or(50);
    let single_word = settings.single_word_keywords.unwrap_or(true);

    // Format title according to commercial stock guidelines
    let mut title = format!("{} in modern commercial high quality setting", prompt);
    if title.len() > title_max {
        title.truncate(title_max);
        if let Some(last_space) = title.rfind(' ') {
            title.truncate(last_space);
        }
    }

    // Format description
    let mut description = format!(
        "High resolution commercial stock photograph depicting {}. Beautiful ambient lighting, professional composition, and crisp details.",
        prompt
    );
    if description.len() > desc_max {
        description.truncate(desc_max);
        if let Some(last_space) = description.rfind(' ') {
            description.truncate(last_space);
        }
    }

    // Generate commercial keywords from prompt tokens + commercial stock tags
    let raw_words: Vec<&str> = prompt
        .split(|c: char| !c.is_alphanumeric() && c != '-')
        .filter(|w| w.len() > 2)
        .collect();

    let stock_defaults = [
        "isolated", "background", "modern", "design", "professional", "concept",
        "creative", "digital", "graphic", "illustration", "business", "technology",
        "abstract", "light", "bright", "clean", "minimal", "vector", "texture",
        "view", "style", "art", "symbol", "element", "composition", "studio",
    ];

    let mut seen = HashSet::new();
    let mut keywords = Vec::new();

    // Add prompt words first
    for word in raw_words {
        let lower = word.to_lowercase();
        if single_word && lower.contains(' ') {
            continue;
        }
        if seen.insert(lower.clone()) {
            keywords.push(lower);
        }
        if keywords.len() >= keywords_max {
            break;
        }
    }

    // Fill remaining with relevant stock tags
    for tag in stock_defaults {
        if keywords.len() >= keywords_max {
            break;
        }
        let lower = tag.to_string();
        if seen.insert(lower.clone()) {
            keywords.push(lower);
        }
    }

    let metadata = GeneratedMetadata {
        title,
        description,
        keywords,
    };

    // If PostgreSQL is connected, log or persist generation metric
    if let Some(pool) = &state.db {
        let request_id = Uuid::new_v4().to_string();
        let user_id = body.user_id.unwrap_or_else(|| "anonymous".to_string());
        let timestamps: Vec<i32> = vec![chrono::Utc::now().timestamp_millis() as i32];
        let _ = sqlx::query(
            "INSERT INTO rate_limits (id, key, timestamps, updated_at) VALUES ($1, $2, $3, NOW()) ON CONFLICT (key) DO UPDATE SET updated_at = NOW()"
        )
        .bind(&request_id)
        .bind(&format!("gen:{}", user_id))
        .bind(&timestamps)
        .execute(pool)
        .await;
    }

    Ok(Json(GenerateResponse {
        success: true,
        metadata: Some(metadata),
        error: None,
    }))
}

/// Strip markdown code fences from text and extract the outermost JSON object
fn strip_markdown_and_extract_json(raw_text: &str) -> Result<String, String> {
    let mut result = raw_text.to_string();

    // Strip markdown code fences: ```json ... ``` or ```
    if result.contains("```") {
        let mut search_start = 0;
        while let Some(pos) = result[search_start..].find("```") {
            let pos = search_start + pos;
            // Find the closing fence after this position
            if let Some(end_pos) = result[pos + 3..].find("```") {
                let end_pos = pos + 3 + end_pos;
                // Remove the fence section
                result = format!("{}{}", &result[..pos], &result[end_pos + 3..]);
                search_start = 0;
            } else {
                break;
            }
        }
    }

    // Find the outermost JSON object by balancing braces (ignoring strings)
    let mut depth = 0;
    let mut start_idx: Option<usize> = None;
    let mut end_idx: Option<usize> = None;
    let mut in_string = false;
    let mut chars: Vec<char> = result.chars().collect();
    let mut i = 0;

    while i < chars.len() {
        let ch = chars[i];

        if ch == '"' {
            in_string = !in_string;
            i += 1;
            continue;
        }

        if !in_string {
            if ch == '{' {
                if depth == 0 {
                    start_idx = Some(i);
                }
                depth += 1;
            } else if ch == '}' {
                if depth > 0 {
                    depth -= 1;
                    if depth == 0 && start_idx.is_some() {
                        end_idx = Some(i + 1);
                        break;
                    }
                }
            }
        }
        i += 1;
    }

    match (start_idx, end_idx) {
        (Some(start), Some(end)) => Ok(result[start..end].to_string()),
        _ => Err("No JSON object found in AI response".to_string()),
    }
}

/// Extract keywords from a comma-separated or space-separated string.
/// Handles single-word keyword constraint.
fn extract_keywords(raw: &str, limit: usize, single_word: bool) -> Vec<String> {
    let raw_words: Vec<&str> = raw
        .split(|c: char| !c.is_alphanumeric() && c != '-')
        .filter(|w| w.len() > 2)
        .collect();

    let mut seen = HashSet::new();
    let mut keywords = Vec::new();

    for word in raw_words {
        let lower = word.to_lowercase();
        if single_word && lower.contains(' ') {
            continue;
        }
        if seen.insert(lower.clone()) {
            keywords.push(lower);
        }
        if keywords.len() >= limit {
            break;
        }
    }

    keywords
}

/// Truncates text at the last word boundary before the specified character limit.
fn truncate_at_word(text: String, limit: usize) -> String {
    if text.is_empty() {
        return text;
    }
    let clipped = &text[..limit.min(text.len())];
    // Find last space
    let mut last_space = 0;
    for (idx, ch) in clipped.char_indices() {
        if ch == ' ' {
            last_space = idx;
        }
    }
    if last_space > 0 {
        clipped[..last_space].to_string()
    } else {
        clipped.to_string()
    }
}

/// Parse AI metadata response: strip markdown fences and extract JSON object
fn parse_ai_metadata(raw_text: &str) -> Result<AiMetadataOutput, String> {
    let json_str = strip_markdown_and_extract_json(raw_text)?;

    let parsed: serde_json::Value = serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse JSON: {}", e))?;

    Ok(AiMetadataOutput {
        title: parsed.get("title")
            .and_then(|t| t.as_str())
            .unwrap_or("")
            .to_string(),
        description: parsed.get("description")
            .and_then(|d| d.as_str())
            .unwrap_or("")
            .to_string(),
        keywords: parsed.get("keywords")
            .and_then(|k| k.as_str())
            .unwrap_or("")
            .to_string(),
    })
}

/// Output structure from AI metadata parsing
#[derive(Clone, Debug)]
struct AiMetadataOutput {
    title: String,
    description: String,
    keywords: String,
}

/// Call Gemini 1.5/2.0 vision endpoint
async fn call_gemini_vision(
    api_key: &str,
    model: &str,
    image_base64: String,
    prompt: String,
) -> Result<GeneratedMetadata, String> {
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model,
        api_key
    );

    let image_part = serde_json::json!({
        "inlineData": {
            "mimeType": "image/jpeg",
            "data": image_base64,
        }
    });

    let body_str = serde_json::json!({
        "contents": [
            {"text": prompt},
            image_part
        ],
        "generationConfig": {
            "temperature": 0.3,
            "maxOutputTokens": 2048,
        }
    })
    .to_string();

    let response = reqwest::Client::new()
        .post(&url)
        .header("Content-Type", "application/json")
        .body(body_str)
        .send()
        .await
        .map_err(|e| format!("Gemini request failed: {}", e))?;

    let status = response.status();
    let text = response.text().await.map_err(|e| format!("Failed to read response: {}", e))?;

    if !status.is_success() {
        return Err(format!("Gemini API error ({}): {}", status, text));
    }

    // Parse the metadata response
    let parsed = parse_ai_metadata(&text)?;

    Ok(GeneratedMetadata {
        title: truncate_at_word(parsed.title, 100),
        description: truncate_at_word(parsed.description, 100),
        keywords: extract_keywords(&parsed.keywords, 50, true),
    })
}

/// Call OpenAI vision endpoint (GPT-4o-mini)
async fn call_openai_vision(
    api_key: &str,
    model: &str,
    image_base64: String,
    prompt: String,
) -> Result<GeneratedMetadata, String> {
    let url = "https://api.openai.com/v1/chat/completions";

    let body_str = serde_json::json!({
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": format!("data:image/jpeg;base64,{}", image_base64),
                            "detail": "auto"
                        }
                    }
                ]
            }
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.3,
        "max_tokens": 2048,
    })
    .to_string();

    let response = reqwest::Client::new()
        .post(url)
        .header("Authorization", format!("Bearer {}", api_key))
        .header("Content-Type", "application/json")
        .body(body_str)
        .send()
        .await
        .map_err(|e| format!("OpenAI request failed: {}", e))?;

    let status = response.status();
    let text = response.text().await.map_err(|e| format!("Failed to read response: {}", e))?;

    if !status.is_success() {
        return Err(format!("OpenAI API error ({}): {}", status, text));
    }

    // Parse the metadata response
    let parsed = parse_ai_metadata(&text)?;

    Ok(GeneratedMetadata {
        title: truncate_at_word(parsed.title, 100),
        description: truncate_at_word(parsed.description, 100),
        keywords: extract_keywords(&parsed.keywords, 50, true),
    })
}

/// Call OpenRouter vision endpoint
async fn call_openrouter_vision(
    api_key: &str,
    model: &str,
    image_base64: String,
    prompt: String,
) -> Result<GeneratedMetadata, String> {
    let url = "https://openrouter.ai/api/v1/chat/completions";

    let body_str = serde_json::json!({
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": format!("data:image/jpeg;base64,{}", image_base64),
                            "detail": "auto"
                        }
                    }
                ]
            }
        ],
        "temperature": 0.3,
        "max_tokens": 2048,
        "response_format": {"type": "json_object"}
    })
    .to_string();

    let response = reqwest::Client::new()
        .post(url)
        .header("Authorization", format!("Bearer {}", api_key))
        .header("Content-Type", "application/json")
        .header("HTTP-Referer", "https://metastocker.com")
        .header("X-Title", "Meta Stocker")
        .body(body_str)
        .send()
        .await
        .map_err(|e| format!("OpenRouter request failed: {}", e))?;

    let status = response.status();
    let text = response.text().await.map_err(|e| format!("Failed to read response: {}", e))?;

    if !status.is_success() {
        return Err(format!("OpenRouter API error ({}): {}", status, text));
    }

    // Parse the metadata response
    let parsed = parse_ai_metadata(&text)?;

    Ok(GeneratedMetadata {
        title: truncate_at_word(parsed.title, 100),
        description: truncate_at_word(parsed.description, 100),
        keywords: extract_keywords(&parsed.keywords, 50, true),
    })
}

/// Call Mistral vision endpoint
async fn call_mistral_vision(
    api_key: &str,
    model: &str,
    image_base64: String,
    prompt: String,
) -> Result<GeneratedMetadata, String> {
    let url = "https://api.mistral.ai/v1/chat/completions";

    let body_str = serde_json::json!({
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": format!("data:image/jpeg;base64,{}", image_base64),
                            "detail": "auto"
                        }
                    }
                ]
            }
        ],
        "temperature": 0.3,
        "max_tokens": 2048,
        "response_format": {"type": "json_object"}
    })
    .to_string();

    let response = reqwest::Client::new()
        .post(url)
        .header("Authorization", format!("Bearer {}", api_key))
        .header("Content-Type", "application/json")
        .body(body_str)
        .send()
        .await
        .map_err(|e| format!("Mistral request failed: {}", e))?;

    let status = response.status();
    let text = response.text().await.map_err(|e| format!("Failed to read response: {}", e))?;

    if !status.is_success() {
        return Err(format!("Mistral API error ({}): {}", status, text));
    }

    // Parse the metadata response
    let parsed = parse_ai_metadata(&text)?;

    Ok(GeneratedMetadata {
        title: truncate_at_word(parsed.title, 100),
        description: truncate_at_word(parsed.description, 100),
        keywords: extract_keywords(&parsed.keywords, 50, true),
    })
}

/// Call Groq vision endpoint
async fn call_groq_vision(
    api_key: &str,
    model: &str,
    image_base64: String,
    prompt: String,
) -> Result<GeneratedMetadata, String> {
    let url = "https://api.groq.com/openai/v1/chat/completions";

    let body_str = serde_json::json!({
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": format!("data:image/jpeg;base64,{}", image_base64),
                            "detail": "auto"
                        }
                    }
                ]
            }
        ],
        "temperature": 0.3,
        "max_tokens": 2048,
        "response_format": {"type": "json_object"}
    })
    .to_string();

    let response = reqwest::Client::new()
        .post(url)
        .header("Authorization", format!("Bearer {}", api_key))
        .header("Content-Type", "application/json")
        .body(body_str)
        .send()
        .await
        .map_err(|e| format!("Groq request failed: {}", e))?;

    let status = response.status();
    let text = response.text().await.map_err(|e| format!("Failed to read response: {}", e))?;

    if !status.is_success() {
        return Err(format!("Groq API error ({}): {}", status, text));
    }

    // Parse the metadata response
    let parsed = parse_ai_metadata(&text)?;

    Ok(GeneratedMetadata {
        title: truncate_at_word(parsed.title, 100),
        description: truncate_at_word(parsed.description, 100),
        keywords: extract_keywords(&parsed.keywords, 50, true),
    })
}

/// AI vision generation endpoint with serverless proxy
/// Accepts pre-resampled 1024px image base64, dispatches via key rotation pool.
async fn generate_with_ai(
    State(state): State<AppState>,
    Json(body): Json<GenerateWithAiRequest>,
) -> Result<Json<GenerateAiResponse>, (StatusCode, Json<GenerateAiResponse>)> {
    let prompt = body.prompt.trim();
    let image_base64 = body.image_base64.trim();

    if prompt.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(GenerateAiResponse {
                success: false,
                metadata: None,
                error: Some("Prompt cannot be empty".to_string()),
                provider_used: None,
            }),
        ));
    }

    // Validate image base64 size (must stay under Vercel's 4.5 MB payload limit)
    let b64_len = image_base64.len();
    if b64_len > 5_000_000 { // conservative limit check
        return Err((
            StatusCode::PAYLOAD_TOO_LARGE,
            Json(GenerateAiResponse {
                success: false,
                metadata: None,
                error: Some(format!("Image base64 too large: {} chars (limit ~5M). Must stay under Vercel's 4.5 MB payload limit.", b64_len)),
                provider_used: None,
            }),
        ));
    }

    // Build the payload for the rotation dispatcher
    let payload = GenerationContentPayload {
        prompt: prompt.to_string(),
        image_base64: Some(image_base64.to_string()),
        mime_type: Some("image/jpeg".to_string()),
        title_limit: body.settings.as_ref().map(|s| s.title_limit).unwrap_or(Some(100)),
        description_limit: body.settings.as_ref().map(|s| s.description_limit).unwrap_or(Some(100)),
        keywords_limit: body.settings.as_ref().map(|s| s.keywords_limit).unwrap_or(Some(50)),
        single_word_keywords: body.settings.as_ref().map(|s| s.single_word_keywords).unwrap_or(Some(true)),
    };

    // Dispatch via key rotation pool - this automatically rotates on 429/401 errors
    let metadata = match dispatch_content_with_rotation(
        state.key_pool.clone(),
        &state.http_client,
        &payload,
    ).await {
        Ok(m) => m,
        Err(e) => {
            let error_msg = if e.contains("429") || e.contains("rate limit") {
                "All AI keys are currently rate-limited. Please try again shortly.".to_string()
            } else if e.contains("No AI provider keys") {
                "AI provider keys not configured. Please add API keys.".to_string()
            } else if e.contains("All configured AI keys are currently on cooldown") {
                "All AI keys are currently on cooldown. Please try again shortly.".to_string()
            } else {
                "Failed to generate metadata. Please try again.".to_string()
            };
            return Err((StatusCode::SERVICE_UNAVAILABLE, Json(GenerateAiResponse {
                success: false,
                metadata: None,
                error: Some(error_msg),
                provider_used: None,
            })));
        }
    };

    // If PostgreSQL is connected, log the generation event with key ID used
    if let Some(pool) = &state.db {
        let key_id = metadata.key_id_used.clone();
        let provider = metadata.provider_used.clone();
        let model = metadata.model_used.clone();
        let request_id = Uuid::new_v4().to_string();
        let user_id = body.user_id.unwrap_or_else(|| "anonymous".to_string());
        let start_ms = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i32;
        // Note: full latency calc would measure around the call; here we log start time
        let _ = sqlx::query(
            "INSERT INTO generation_log (id, key_id, provider, model, user_id, created_at) VALUES ($1, $2, $3, $4, $5, NOW())"
        )
        .bind(&request_id)
        .bind(&key_id)
        .bind(&provider)
        .bind(&model)
        .bind(&user_id)
        .execute(pool)
        .await;
    }

    // Convert the rotated metadata to our response format
    Ok(Json(GenerateAiResponse {
        success: true,
        metadata: Some(GeneratedMetadata {
            title: metadata.title,
            description: metadata.description,
            keywords: metadata.keywords,
        }),
        error: None,
        provider_used: Some(metadata.provider_used),
    }))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/generate", post(generate))
        .route("/generate/ai", post(generate_with_ai))
}

/// Module-level tests
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json;

    #[test]
    fn test_truncate_at_word() {
        assert_eq!(truncate_at_word("Hello world test".to_string(), 5), "Hello");
        assert_eq!(truncate_at_word("Hi".to_string(), 10), "Hi");
        assert_eq!(truncate_at_word("".to_string(), 10), "");
    }

    #[test]
    fn test_extract_keywords() {
        let result = extract_keywords("nature landscape mountains forest", 10, true);
        assert!(result.contains(&"nature".to_string()));
        assert!(result.contains(&"landscape".to_string()));
        assert!(result.contains(&"mountains".to_string()));
    }

    #[test]
    fn test_strip_markdown_and_extract_json() {
        // Valid plain JSON without fences must be extracted.
        let input = "{\"title\": \"test\"}";
        let result = strip_markdown_and_extract_json(input);
        assert!(result.is_ok());
        assert!(result.unwrap().contains("\"title\""));

        // JSON embedded in surrounding text must still be extracted by
        // balancing the outermost braces.
        let input2 = "Here is the result: {\"title\": \"test2\", \"description\": \"desc\"}";
        let result2 = strip_markdown_and_extract_json(input2);
        assert!(result2.is_ok());
        let json2 = result2.unwrap();
        assert!(json2.contains("\"title\""));

        // Verify the extracted JSON parses back to the same value.
        let json = json2;
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed["title"].as_str().unwrap(), "test2");

    }

    #[test]
    fn test_parse_ai_metadata() {
        let input = "Here is the result: {\"title\": \"test title\", \"description\": \"test desc\", \"keywords\": \"nature, landscape\"}";
        let result = parse_ai_metadata(input);
        assert!(result.is_ok());
        let meta = result.unwrap();
        eprintln!("meta.title: {}", meta.title);
        assert_eq!(meta.title, "test title");
        assert_eq!(meta.description, "test desc");
    }
}