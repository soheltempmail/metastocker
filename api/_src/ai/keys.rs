//! TagGen AI Key Management & Rotation Engine in Native Rust
//! Handles multi-provider API keys, thread-safe round-robin rotation,
//! rate limit (429) cooldowns, invalid key detection (401/403), and usage telemetry.

use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProviderType {
    Gemini,
    OpenAI,
    OpenRouter,
    Mistral,
    Groq,
}

impl ProviderType {
    pub fn as_str(&self) -> &'static str {
        match self {
            ProviderType::Gemini => "gemini",
            ProviderType::OpenAI => "openai",
            ProviderType::OpenRouter => "openrouter",
            ProviderType::Mistral => "mistral",
            ProviderType::Groq => "groq",
        }
    }

    pub fn default_model(&self) -> &'static str {
        match self {
            ProviderType::Gemini => "gemini-2.0-flash",
            ProviderType::OpenAI => "gpt-4o-mini",
            ProviderType::OpenRouter => "google/gemini-2.0-flash-exp:free",
            ProviderType::Mistral => "pixtral-12b-2409",
            ProviderType::Groq => "llama-3.2-11b-vision-preview",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManagedApiKey {
    pub id: String,
    pub provider: ProviderType,
    pub key_value: String,
    pub label: String,
    pub is_enabled: bool,
    pub is_valid: bool,
    pub cooldown_until: Option<i64>, // Epoch milliseconds
    pub total_requests: u64,
    pub last_used_at: Option<i64>,
}

impl ManagedApiKey {
    pub fn new(id: String, provider: ProviderType, key_value: String, label: String) -> Self {
        Self {
            id,
            provider,
            key_value,
            label,
            is_enabled: true,
            is_valid: true,
            cooldown_until: None,
            total_requests: 0,
            last_used_at: None,
        }
    }

    /// Check if the key is currently usable (enabled, valid, and not on rate-limit cooldown)
    pub fn is_available(&self, now_ms: i64) -> bool {
        if !self.is_enabled || !self.is_valid {
            return false;
        }
        if let Some(cooldown) = self.cooldown_until {
            if now_ms < cooldown {
                return false;
            }
        }
        true
    }

    /// Return a safe masked version of the key (e.g. `AIza...9xQ2`)
    pub fn masked_key(&self) -> String {
        let len = self.key_value.len();
        if len <= 8 {
            return "********".to_string();
        }
        format!("{}...{}", &self.key_value[..4], &self.key_value[len - 4..])
    }
}

/// Thread-safe in-memory key rotation pool
#[derive(Debug, Clone, Default)]
pub struct KeyRotationPool {
    pub keys: Vec<ManagedApiKey>,
    pub current_index: usize,
}

impl KeyRotationPool {
    pub fn new() -> Self {
        Self {
            keys: Vec::new(),
            current_index: 0,
        }
    }

    /// Get current epoch time in milliseconds
    pub fn now_ms() -> i64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64
    }

    /// Add or update a key in the rotation pool
    pub fn add_or_update(&mut self, key: ManagedApiKey) {
        if let Some(existing) = self.keys.iter_mut().find(|k| k.id == key.id) {
            *existing = key;
        } else {
            self.keys.push(key);
        }
    }

    /// Remove a key by ID
    pub fn remove(&mut self, id: &str) -> bool {
        let initial_len = self.keys.len();
        self.keys.retain(|k| k.id != id);
        self.keys.len() < initial_len
    }

    /// Retrieve the next available key based on round-robin rotation across providers.
    /// Returns a clone of the key and its index.
    pub fn get_next_key(&mut self) -> Option<ManagedApiKey> {
        let len = self.keys.len();
        if len == 0 {
            return None;
        }

        let now = Self::now_ms();

        // Search in round-robin order for an available key
        for step in 0..len {
            let idx = (self.current_index + step) % len;
            let key = &mut self.keys[idx];

            // If key cooldown expired, clear it
            if let Some(cooldown) = key.cooldown_until {
                if now >= cooldown {
                    key.cooldown_until = None;
                }
            }

            if key.is_available(now) {
                // Update cursor for next turn
                self.current_index = (idx + 1) % len;
                key.total_requests += 1;
                key.last_used_at = Some(now);
                return Some(key.clone());
            }
        }

        None
    }

    /// Mark a key on cooldown when hitting HTTP 429 (rate-limit / quota exhausted)
    pub fn mark_cooldown(&mut self, key_id: &str, duration_secs: u64) {
        let now = Self::now_ms();
        let cooldown = now + (duration_secs as i64 * 1000);
        if let Some(key) = self.keys.iter_mut().find(|k| k.id == key_id) {
            key.cooldown_until = Some(cooldown);
        }
    }

    /// Mark a key invalid when hitting HTTP 401/403 (unauthorized / revoked key)
    pub fn mark_invalid(&mut self, key_id: &str) {
        if let Some(key) = self.keys.iter_mut().find(|k| k.id == key_id) {
            key.is_valid = false;
        }
    }

    /// Count available keys
    pub fn active_count(&self) -> usize {
        let now = Self::now_ms();
        self.keys.iter().filter(|k| k.is_available(now)).count()
    }
}
