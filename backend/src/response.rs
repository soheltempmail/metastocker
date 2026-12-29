// HTTP response helpers. Builds JSON, error, and redirect responses with headers and cookies.
use axum::body::Body;
use axum::http::{HeaderMap, HeaderName, HeaderValue, Response, StatusCode};
use serde_json::Value;

pub type Resp = Response<Body>;

// Basic responses: JSON, error, and method not allowed.
pub fn json(status: u16, body: &Value) -> Resp {
    let code = StatusCode::from_u16(status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    Response::builder()
        .status(code)
        .header("content-type", "application/json")
        .body(Body::from(body.to_string()))
        .unwrap()
}

pub fn error(status: u16, message: &str) -> Resp {
    json(status, &serde_json::json!({ "error": message }))
}

pub fn method_not_allowed(allow: &str) -> Resp {
    let mut res = error(405, "Method not allowed");
    if let Ok(value) = HeaderValue::from_str(allow) {
        res.headers_mut().insert(HeaderName::from_static("allow"), value);
    }
    res
}

// Redirect (302) and header helpers.
pub fn redirect(location: &str) -> Resp {
    let mut res = Response::builder()
        .status(StatusCode::FOUND)
        .body(Body::from(""))
        .unwrap();
    if let Ok(value) = HeaderValue::from_str(location) {
        res.headers_mut().insert(HeaderName::from_static("location"), value);
    }
    res
}

pub fn with_header(mut res: Resp, name: &'static str, value: &str) -> Resp {
    if let Ok(parsed) = HeaderValue::from_str(value) {
        res.headers_mut().insert(HeaderName::from_static(name), parsed);
    }
    res
}

pub fn with_set_cookies(mut res: Resp, cookies: Vec<String>) -> Resp {
    for cookie in cookies {
        if let Ok(value) = HeaderValue::from_str(&cookie) {
            res.headers_mut()
                .append(HeaderName::from_static("set-cookie"), value);
        }
    }
    res
}

// Request helpers: parse the JSON body and read one header.
pub fn body_json(bytes: &[u8]) -> Value {
    if bytes.is_empty() {
        return serde_json::json!({});
    }
    serde_json::from_slice(bytes).unwrap_or_else(|_| serde_json::json!({}))
}

pub fn header_value(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get(name)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string())
}
