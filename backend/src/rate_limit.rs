// In-memory rate limiter. Counts requests per key in fixed time windows.
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// Small in-process fixed-window rate limiter (per serverless instance).
/// It is a first line of defense; a persistent store is needed for strict limits
/// across all instances.
pub fn check(key: &str, limit: u32, window: Duration) -> Result<(), u64> {
    let map = buckets().lock().unwrap_or_else(|e| e.into_inner());
    let now = Instant::now();
    let mut map = map;
    // Bound memory: drop stale entries when the map gets large.
    if map.len() > 5000 {
        map.retain(|_, (start, _)| now.duration_since(*start) < Duration::from_secs(3600));
    }
    let entry = map.entry(key.to_string()).or_insert((now, 0));
    // Start a new window when the old one is over.
    if now.duration_since(entry.0) >= window {
        *entry = (now, 0);
    }
    // Over the limit: return the seconds to wait.
    if entry.1 >= limit {
        let remaining = window.saturating_sub(now.duration_since(entry.0));
        return Err(remaining.as_secs().max(1));
    }
    entry.1 += 1;
    Ok(())
}

// Shared map of counters for this server instance.
fn buckets() -> &'static Mutex<HashMap<String, (Instant, u32)>> {
    static BUCKETS: OnceLock<Mutex<HashMap<String, (Instant, u32)>>> = OnceLock::new();
    BUCKETS.get_or_init(|| Mutex::new(HashMap::new()))
}
