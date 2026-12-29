// Supabase REST (PostgREST) client. Sends requests with the service-role key.
use reqwest::{Client, Method};
use serde_json::Value;
use std::sync::OnceLock;

const DEFAULT_SUPABASE_URL: &str = "https://qzuhzjjgqdhyjpbtvxkj.supabase.co";

#[derive(Debug, Clone)]
pub struct PgError {
    pub status: u16,
    pub code: Option<String>,
    pub message: String,
}

static CLIENT: OnceLock<Client> = OnceLock::new();

// Reused HTTP client with a 25 second timeout.
pub fn http() -> &'static Client {
    CLIENT.get_or_init(|| {
        Client::builder()
            .timeout(std::time::Duration::from_secs(25))
            .build()
            .unwrap_or_else(|_| Client::new())
    })
}

fn env_nonempty(name: &str) -> Option<String> {
    std::env::var(name)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

/// Service-role client config. `None` when SUPABASE_SERVICE_ROLE_KEY is not set,
/// which makes routes use their offline fallbacks (same as the old TS helper).
pub fn config() -> Option<(String, String)> {
    let key = env_nonempty("SUPABASE_SERVICE_ROLE_KEY")?;
    let url = env_nonempty("NEXT_PUBLIC_SUPABASE_URL")
        .or_else(|| env_nonempty("SUPABASE_URL"))
        .unwrap_or_else(|| DEFAULT_SUPABASE_URL.to_string());
    Some((url.trim_end_matches('/').to_string(), key))
}

pub fn is_configured() -> bool {
    config().is_some()
}

pub fn encode(value: &str) -> String {
    urlencoding::encode(value).into_owned()
}

pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

// Turn an error response into a PostgREST error.
fn parse_pg_error(status: u16, text: &str) -> PgError {
    let parsed: Option<Value> = serde_json::from_str(text).ok();
    let message = parsed
        .as_ref()
        .and_then(|v| v.get("message"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            let trimmed = text.trim();
            if trimmed.is_empty() {
                format!("HTTP {status}")
            } else {
                trimmed.chars().take(500).collect()
            }
        });
    let code = parsed
        .as_ref()
        .and_then(|v| v.get("code"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    PgError {
        status,
        code,
        message,
    }
}

// URL and auth helpers for one table.
fn url_for(table: &str) -> Option<String> {
    let (base, _) = config()?;
    Some(format!("{base}/rest/v1/{table}"))
}

fn apply_auth(req: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
    if let Some((_, key)) = config() {
        req
            .header("apikey", key.clone())
            .header("Authorization", format!("Bearer {key}"))
    } else {
        req
    }
}

// Core request: send one request and return the status and text.
async fn run(method: Method, table: &str, query: &str, body: Option<Value>, prefer: Option<&str>) -> Result<(u16, String), PgError> {
    let base = url_for(table).ok_or(PgError {
        status: 503,
        code: None,
        message: "Database is not configured".to_string(),
    })?;
    let url = if query.is_empty() {
        base
    } else {
        format!("{base}?{query}")
    };

    let mut req = apply_auth(http().request(method, url));
    if let Some(prefer) = prefer {
        req = req.header("Prefer", prefer);
    }
    if let Some(body) = body {
        req = req.json(&body);
    }

    let res = req.send().await.map_err(|e| PgError {
        status: 502,
        code: None,
        message: e.to_string(),
    })?;
    let status = res.status().as_u16();
    let text = res.text().await.unwrap_or_default();
    if status >= 400 {
        return Err(parse_pg_error(status, &text));
    }
    Ok((status, text))
}

// Read, count, write, and delete helpers.
/// GET rows from a table; `query` is the raw PostgREST query string.
pub async fn get(table: &str, query: &str) -> Result<Vec<Value>, String> {
    let (_, text) = run(Method::GET, table, query, None, None)
        .await
        .map_err(|e| e.message)?;
    if text.trim().is_empty() {
        return Ok(vec![]);
    }
    serde_json::from_str::<Vec<Value>>(&text).map_err(|e| e.to_string())
}

/// HEAD request with `Prefer: count=exact`, returns the total count (or 0).
pub async fn count(table: &str, query: &str) -> Result<i64, String> {
    let base = url_for(table).ok_or_else(|| "Database is not configured".to_string())?;
    let url = if query.is_empty() {
        base
    } else {
        format!("{base}?{query}")
    };
    let res = apply_auth(http().request(Method::HEAD, url))
        .header("Prefer", "count=exact")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let range = res
        .headers()
        .get("content-range")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    if status >= 400 {
        return Err(format!("HTTP {status}"));
    }
    let total = range.split('/').nth(1).and_then(|s| s.parse::<i64>().ok());
    Ok(total.unwrap_or(0))
}

// Insert rows; optionally return them.
pub async fn insert(table: &str, rows: Value, returning: bool) -> Result<Vec<Value>, PgError> {
    let prefer = if returning {
        "return=representation"
    } else {
        "return=minimal"
    };
    let (_, text) = run(Method::POST, table, "", Some(rows), Some(prefer)).await?;
    if !returning || text.trim().is_empty() {
        return Ok(vec![]);
    }
    serde_json::from_str::<Vec<Value>>(&text).or_else(|_| {
        serde_json::from_str::<Value>(&text).map(|v| vec![v])
    }).map_err(|e| PgError {
        status: 500,
        code: None,
        message: e.to_string(),
    })
}

// Patch rows that match the query.
pub async fn update(table: &str, query: &str, patch: Value) -> Result<Vec<Value>, PgError> {
    let (_, text) = run(
        Method::PATCH,
        table,
        query,
        Some(patch),
        Some("return=representation"),
    )
    .await?;
    if text.trim().is_empty() {
        return Ok(vec![]);
    }
    serde_json::from_str::<Vec<Value>>(&text).map_err(|e| PgError {
        status: 500,
        code: None,
        message: e.to_string(),
    })
}

/// Upsert a single row (`on_conflict` column) and return the stored row when available.
pub async fn upsert(table: &str, on_conflict: &str, row: Value) -> Result<Option<Value>, PgError> {
    let query = format!("on_conflict={}", encode(on_conflict));
    let (_, text) = run(
        Method::POST,
        table,
        &query,
        Some(row),
        Some("resolution=merge-duplicates,return=representation"),
    )
    .await?;
    if text.trim().is_empty() {
        return Ok(None);
    }
    let rows: Vec<Value> = serde_json::from_str(&text).map_err(|e| PgError {
        status: 500,
        code: None,
        message: e.to_string(),
    })?;
    Ok(rows.into_iter().next())
}

// Delete rows that match the query.
pub async fn delete(table: &str, query: &str) -> Result<(), PgError> {
    run(Method::DELETE, table, query, None, Some("return=minimal")).await?;
    Ok(())
}

/// First row from a `limit=1` select.
pub async fn get_one(table: &str, query: &str) -> Result<Option<Value>, String> {
    Ok(get(table, query).await?.into_iter().next())
}
