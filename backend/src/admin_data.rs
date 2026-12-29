// Admin data helpers. Loads users, payments, and details from Supabase for the admin API.
use crate::auth::to_ms;
use crate::rows::{to_payment_summary, to_user_summary};
use crate::supabase;
use crate::util::{field, js_number, nullable_str, num_i64, truthy};
use serde_json::{Value, json};

// Load one user with their payments and usage totals.
pub async fn fetch_user_details(user_id: &str) -> Result<Option<Value>, String> {
    if !supabase::is_configured() {
        return Ok(None);
    }

    // Load the user row.
    let query = format!(
        "select=*&id=eq.{}&limit=1",
        supabase::encode(user_id)
    );
    let row = supabase::get_one("users", &query).await?;
    let Some(row) = row else {
        return Ok(None);
    };

    let summary = to_user_summary(&row);

    // Load this user's payments (newest first).
    let payments_query = format!(
        "select=*&user_id=eq.{}&order=created_at.desc",
        supabase::encode(user_id)
    );
    let payment_rows = supabase::get("payments", &payments_query)
        .await
        .unwrap_or_default();
    let payments: Vec<Value> = payment_rows.iter().map(to_payment_summary).collect();

    // Totals: approved spend, tokens used, and currency.
    let total_spend: f64 = payments
        .iter()
        .filter(|payment| {
            field(payment, "status")
                .as_str()
                .map(|s| s.eq_ignore_ascii_case("approved"))
                .unwrap_or(false)
        })
        .map(|payment| js_number(field(payment, "amount")))
        .sum();

    let daily_tokens_used = num_i64(field(&row, "daily_tokens_used"), 0);
    let total_usage = num_i64(field(&row, "total_usage"), 0).max(daily_tokens_used);

    let spend_currency = payments
        .first()
        .map(|p| field(p, "currency"))
        .and_then(|c| {
            if c.is_null() {
                None
            } else {
                Some(crate::util::js_str(c))
            }
        })
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| "BDT".to_string());

    let pending_block_days = {
        let v = field(&row, "block_days");
        if v.is_null() {
            Value::Null
        } else {
            num_i64(v, 0).into()
        }
    };

    let email_verified = to_ms(field(&row, "email_verified"));
    let has_seen_free_modal = {
        let v = field(&row, "has_seen_free_modal");
        if v.is_null() { true } else { truthy(v) }
    };

    Ok(Some(json!({
        "id": field(&summary, "id"),
        "email": field(&summary, "email"),
        "name": nullable_str(field(&row, "name")),
        "first_name": field(&summary, "first_name"),
        "last_name": field(&summary, "last_name"),
        "phone": field(&summary, "phone"),
        "image": nullable_str(field(&row, "image")),
        "division": nullable_str(field(&row, "division")),
        "city": nullable_str(field(&row, "city")),
        "address": nullable_str(field(&row, "address")),
        "tier": field(&summary, "tier"),
        "tier_expires_at": to_ms(field(&row, "tier_expires_at")),
        "email_verified": email_verified,
        "is_admin": truthy(field(&row, "is_admin")),
        "is_blocked": truthy(field(&row, "is_blocked")),
        "block_reason": nullable_str(field(&row, "block_reason")),
        "block_days": pending_block_days,
        "blocked_until": to_ms(field(&row, "blocked_until")),
        "has_seen_pro_modal": truthy(field(&row, "has_seen_pro_modal")),
        "has_seen_free_modal": has_seen_free_modal,
        "last_ip": nullable_str(field(&row, "last_ip")),
        "device_id": nullable_str(field(&row, "device_id")),
        "consent_status": nullable_str(field(&row, "consent_status")),
        "device_platform": nullable_str(field(&row, "device_platform")),
        "last_active_at": field(&summary, "last_active_at"),
        "created_at": field(&summary, "created_at"),
        "updated_at": field(&summary, "updated_at"),
        "total_payments": payments.len(),
        "total_spend": if total_spend.fract() == 0.0 { json!(total_spend as i64) } else { json!(total_spend) },
        "spend_currency": spend_currency,
        "total_usage": total_usage,
        "daily_tokens_used": daily_tokens_used,
        "payments": payments,
    })))
}
