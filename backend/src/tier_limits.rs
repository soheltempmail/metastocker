// Tier limits. Reads plan limits from Supabase and caches them in memory.
use crate::supabase;
use crate::util::{field, num_i64};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy)]
pub struct TierLimits {
    pub max_requests: i64,
    pub max_images_per_album: i64,
    pub max_albums: i64,
    pub daily_tokens: i64,
}

const CACHE_TTL: Duration = Duration::from_secs(60);

// Default limits used when Supabase has no row for the tier.
fn fallback(tier: &str) -> TierLimits {
    if tier == "pro" {
        TierLimits {
            max_requests: 500,
            max_images_per_album: 500,
            max_albums: 25,
            daily_tokens: -1,
        }
    } else {
        TierLimits {
            max_requests: 60,
            max_images_per_album: 100,
            max_albums: 5,
            daily_tokens: 100,
        }
    }
}

// In-memory cache of limits (60 second lifetime).
fn cache() -> &'static Mutex<HashMap<String, (TierLimits, Instant)>> {
    static CACHE: OnceLock<Mutex<HashMap<String, (TierLimits, Instant)>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

// Tier name helpers.
pub fn normalize_tier(tier: Option<&str>) -> &'static str {
    match tier {
        Some(t) if t.eq_ignore_ascii_case("pro") => "pro",
        _ => "free",
    }
}

pub fn clear_tier_limits_cache() {
    if let Ok(mut guard) = cache().lock() {
        guard.clear();
    }
}

/// Reads the tier_limits row with a short in-process cache, falling back to defaults.
pub async fn resolve_tier_limits(tier: Option<&str>) -> TierLimits {
    let key = normalize_tier(tier).to_string();

    if let Ok(guard) = cache().lock() {
        if let Some((value, at)) = guard.get(&key) {
            if at.elapsed() < CACHE_TTL {
                return *value;
            }
        }
    }

    let mut resolved = fallback(&key);

    if supabase::is_configured() {
        let query = format!("select=*&tier=eq.{}", supabase::encode(&key));
        if let Ok(Some(row)) = supabase::get_one("tier_limits", &query).await {
            let fb = fallback(&key);
            resolved = TierLimits {
                max_requests: num_i64(field(&row, "maxRequests"), fb.max_requests),
                max_images_per_album: num_i64(
                    field(&row, "max_images_per_album"),
                    fb.max_images_per_album,
                ),
                max_albums: num_i64(field(&row, "max_albums"), fb.max_albums),
                daily_tokens: num_i64(field(&row, "daily_tokens"), fb.daily_tokens),
            };
        }
    }

    if let Ok(mut guard) = cache().lock() {
        guard.insert(key, (resolved, Instant::now()));
    }
    resolved
}

pub async fn resolve_daily_limit(tier: Option<&str>) -> i64 {
    resolve_tier_limits(tier).await.daily_tokens
}

// Shape one tier_limits row for the admin API.
pub fn serialize_tier_limit_row(row: &Value) -> Value {
    json!({
        "tier": field(row, "tier"),
        "max_requests": num_i64(field(row, "maxRequests"), 0),
        "max_images_per_album": num_i64(field(row, "max_images_per_album"), 0),
        "max_albums": num_i64(field(row, "max_albums"), 0),
        "daily_tokens": num_i64(field(row, "daily_tokens"), 0),
        "updated_at": crate::auth::to_ms(field(row, "updated_at")).unwrap_or(0),
    })
}
