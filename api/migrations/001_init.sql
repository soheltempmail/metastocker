-- TagGen PostgreSQL Initialization Schema
-- Compatible with Neon, Supabase, and self-hosted PostgreSQL for taggen-backend (Rust / Axum)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255),
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(64) UNIQUE,
    password VARCHAR(255) NOT NULL,
    email_verified TIMESTAMPTZ,
    image TEXT,
    first_name VARCHAR(128),
    last_name VARCHAR(128),
    division VARCHAR(128),
    city VARCHAR(128),
    address TEXT,
    tier VARCHAR(32) NOT NULL DEFAULT 'free',
    tier_expires_at TIMESTAMPTZ,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    block_reason TEXT,
    block_days INTEGER,
    blocked_until TIMESTAMPTZ,
    has_seen_pro_modal BOOLEAN NOT NULL DEFAULT FALSE,
    has_seen_free_modal BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tier limits table
CREATE TABLE IF NOT EXISTS tier_limits (
    tier VARCHAR(32) PRIMARY KEY,
    "maxRequests" INTEGER NOT NULL DEFAULT 60,
    max_images_per_album INTEGER NOT NULL DEFAULT 100,
    max_albums INTEGER NOT NULL DEFAULT 5,
    daily_tokens INTEGER NOT NULL DEFAULT 100,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One-time safe migration for existing databases (must run before INSERT referencing daily_tokens)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'tier_limits' AND column_name = 'daily_tokens'
    ) THEN
        ALTER TABLE tier_limits ADD COLUMN daily_tokens INTEGER NOT NULL DEFAULT 100;
        UPDATE tier_limits SET daily_tokens = 100 WHERE tier = 'free';
        UPDATE tier_limits SET daily_tokens = -1 WHERE tier = 'pro';
    END IF;
END $$;

-- Seed default tier limits
INSERT INTO tier_limits (tier, "maxRequests", max_images_per_album, max_albums, daily_tokens, updated_at)
VALUES 
    ('free', 60, 100, 5, 100, NOW()),
    ('pro', 500, 500, 50, -1, NOW())
ON CONFLICT (tier) DO NOTHING;

ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_tokens_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS total_usage INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_tokens_reset_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_ip VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS device_id VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_status VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS device_platform VARCHAR(128);
UPDATE users SET last_active_at = COALESCE(last_active_at, updated_at, created_at) WHERE last_active_at IS NULL;

-- API Keys stored for user accounts
CREATE TABLE IF NOT EXISTS api_keys (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(64) NOT NULL,
    key TEXT NOT NULL,
    gmail VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_user_provider ON api_keys(user_id, provider);

-- Payments table
CREATE TABLE IF NOT EXISTS payments (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_email VARCHAR(255) NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    pack VARCHAR(64) NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'BDT',
    method VARCHAR(64) NOT NULL,
    sender_phone VARCHAR(64),
    sender_email VARCHAR(255) NOT NULL,
    transaction_id VARCHAR(255),
    screenshot_url TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at);

-- Admins table
CREATE TABLE IF NOT EXISTS admins (
    id VARCHAR(64) PRIMARY KEY,
    username VARCHAR(128) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
