-- ============================================================================
-- Mobile Ludo — Initial Schema (0001_init.up.sql)
-- Covers Virtual Coins launch + dormant Real-Money Gate (feature-flagged).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Identity & Sessions
-- ----------------------------------------------------------------------------
CREATE TABLE users (
    id              UUID PRIMARY KEY,
    username        TEXT NOT NULL UNIQUE,
    display_name    TEXT NOT NULL,
    email           TEXT UNIQUE,
    phone           TEXT UNIQUE,
    avatar_id       TEXT NOT NULL DEFAULT 'default_1',
    auth_provider   TEXT NOT NULL DEFAULT 'guest' CHECK (auth_provider IN ('guest', 'email', 'phone', 'google', 'apple')),
    password_hash   TEXT,
    kyc_status      TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified', 'pending', 'verified', 'rejected')),
    country_code    TEXT,
    is_bot          BOOLEAN NOT NULL DEFAULT FALSE,
    is_banned       BOOLEAN NOT NULL DEFAULT FALSE,
    role            TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin', 'support', 'auditor')),
    last_daily_claim_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_devices (
    id              UUID PRIMARY KEY,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id       TEXT NOT NULL,
    platform        TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
    device_model    TEXT,
    app_version     TEXT,
    push_token      TEXT,
    last_ip         INET,
    last_seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, device_id)
);
CREATE INDEX idx_user_devices_device_id ON user_devices(device_id);
CREATE INDEX idx_user_devices_last_ip ON user_devices(last_ip);

CREATE TABLE sessions (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id           TEXT NOT NULL,
    refresh_token_hash  TEXT NOT NULL UNIQUE,
    expires_at          TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sessions_user_id ON sessions(user_id);

-- ----------------------------------------------------------------------------
-- 2. Remote Feature Flags & Economy Config (Real-Money Gate)
-- ----------------------------------------------------------------------------
CREATE TABLE feature_flags (
    key             TEXT PRIMARY KEY,
    enabled         BOOLEAN NOT NULL DEFAULT FALSE,
    value_json      JSONB NOT NULL DEFAULT '{}'::jsonb,
    description     TEXT NOT NULL DEFAULT '',
    updated_by      UUID REFERENCES users(id),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE economy_configs (
    id                  UUID PRIMARY KEY,
    mode                TEXT NOT NULL CHECK (mode IN ('virtual', 'real_money')),
    active_currency     TEXT NOT NULL,
    is_active           BOOLEAN NOT NULL DEFAULT FALSE,
    starter_bonus       BIGINT NOT NULL DEFAULT 0 CHECK (starter_bonus >= 0),
    daily_bonus         BIGINT NOT NULL DEFAULT 0 CHECK (daily_bonus >= 0),
    min_deposit         BIGINT NOT NULL DEFAULT 0 CHECK (min_deposit >= 0),
    min_withdrawal      BIGINT NOT NULL DEFAULT 0 CHECK (min_withdrawal >= 0),
    max_daily_withdrawal BIGINT NOT NULL DEFAULT 0 CHECK (max_daily_withdrawal >= 0),
    default_rake_bps    INT NOT NULL DEFAULT 1000 CHECK (default_rake_bps >= 0 AND default_rake_bps <= 5000),
    allowed_countries   TEXT[] NOT NULL DEFAULT '{}',
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. Double-Entry Financial Ledger (Append-Only)
-- ----------------------------------------------------------------------------
CREATE TABLE wallet_accounts (
    id              UUID PRIMARY KEY,
    owner_type      TEXT NOT NULL CHECK (owner_type IN ('user', 'match', 'system')),
    owner_id        TEXT NOT NULL, -- UUID string for user/match, or named key e.g. 'treasury', 'house_rake'
    currency        TEXT NOT NULL CHECK (currency IN ('COIN', 'INR', 'USD')),
    bucket          TEXT NOT NULL CHECK (bucket IN ('deposit', 'bonus', 'winnings', 'escrow', 'treasury', 'house_rake', 'external_clearing')),
    balance         BIGINT NOT NULL DEFAULT 0,
    allow_negative  BOOLEAN NOT NULL DEFAULT FALSE, -- TRUE only for system/external clearing source accounts
    version         BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (owner_type, owner_id, currency, bucket),
    CHECK (allow_negative OR balance >= 0)
);
CREATE INDEX idx_wallet_accounts_owner ON wallet_accounts(owner_type, owner_id, currency);

CREATE TABLE ledger_transactions (
    id              UUID PRIMARY KEY,
    tx_type         TEXT NOT NULL CHECK (tx_type IN (
                        'starter_bonus', 'daily_bonus', 'referral_bonus',
                        'match_entry_lock', 'match_settlement', 'match_refund',
                        'store_purchase', 'deposit', 'withdrawal', 'withdrawal_refund',
                        'admin_adjustment'
                    )),
    currency        TEXT NOT NULL CHECK (currency IN ('COIN', 'INR', 'USD')),
    reference_type  TEXT NOT NULL,
    reference_id    TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_ledger_tx_ref ON ledger_transactions(reference_type, reference_id);

CREATE TABLE ledger_entries (
    id              BIGSERIAL PRIMARY KEY,
    transaction_id  UUID NOT NULL REFERENCES ledger_transactions(id),
    account_id      UUID NOT NULL REFERENCES wallet_accounts(id),
    amount_signed   BIGINT NOT NULL CHECK (amount_signed <> 0),
    balance_after   BIGINT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_ledger_entries_tx ON ledger_entries(transaction_id);
CREATE INDEX idx_ledger_entries_account ON ledger_entries(account_id, created_at DESC);

-- Prevent mutation/deletion of immutable financial entries.
CREATE OR REPLACE FUNCTION forbid_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'ledger tables are append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_entries_immutable
BEFORE UPDATE OR DELETE ON ledger_entries
FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();

CREATE TRIGGER trg_ledger_tx_immutable
BEFORE UPDATE OR DELETE ON ledger_transactions
FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();

-- ----------------------------------------------------------------------------
-- 4. Matchmaking Tiers, Matches & Replays
-- ----------------------------------------------------------------------------
CREATE TABLE match_configs (
    id                  UUID PRIMARY KEY,
    slug                TEXT NOT NULL UNIQUE,
    title               TEXT NOT NULL,
    mode                TEXT NOT NULL CHECK (mode IN ('classic', 'quick')),
    player_count        INT NOT NULL CHECK (player_count IN (2, 3, 4)),
    tokens_per_player   INT NOT NULL CHECK (tokens_per_player BETWEEN 1 AND 4),
    currency            TEXT NOT NULL CHECK (currency IN ('COIN', 'INR', 'USD')),
    entry_fee           BIGINT NOT NULL CHECK (entry_fee >= 0),
    rake_bps            INT NOT NULL DEFAULT 1000 CHECK (rake_bps >= 0 AND rake_bps <= 5000),
    turn_timeout_sec    INT NOT NULL DEFAULT 15 CHECK (turn_timeout_sec BETWEEN 5 AND 60),
    max_missed_turns    INT NOT NULL DEFAULT 3 CHECK (max_missed_turns BETWEEN 1 AND 10),
    require_six_to_exit BOOLEAN NOT NULL DEFAULT TRUE,
    quick_first_wins    BOOLEAN NOT NULL DEFAULT FALSE,
    allow_bots          BOOLEAN NOT NULL DEFAULT TRUE,
    enabled             BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order          INT NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE matches (
    id                  UUID PRIMARY KEY,
    config_id           UUID NOT NULL REFERENCES match_configs(id),
    room_code           TEXT UNIQUE,
    is_private          BOOLEAN NOT NULL DEFAULT FALSE,
    status              TEXT NOT NULL CHECK (status IN ('waiting', 'escrowed', 'active', 'finished', 'aborted', 'refunded')),
    currency            TEXT NOT NULL CHECK (currency IN ('COIN', 'INR', 'USD')),
    entry_fee           BIGINT NOT NULL CHECK (entry_fee >= 0),
    pot_total           BIGINT NOT NULL DEFAULT 0 CHECK (pot_total >= 0),
    rake_total          BIGINT NOT NULL DEFAULT 0 CHECK (rake_total >= 0),
    server_seed_hash    TEXT NOT NULL,
    server_seed         TEXT, -- Revealed only after match finishes/aborts
    game_node_id        TEXT,
    winner_user_id      UUID REFERENCES users(id),
    escrow_tx_id        UUID REFERENCES ledger_transactions(id),
    settlement_tx_id    UUID REFERENCES ledger_transactions(id),
    started_at          TIMESTAMPTZ,
    ended_at            TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_matches_status_updated ON matches(status, updated_at);

CREATE TABLE match_players (
    match_id            UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    seat                INT NOT NULL CHECK (seat BETWEEN 0 AND 3),
    user_id             UUID NOT NULL REFERENCES users(id),
    is_bot              BOOLEAN NOT NULL DEFAULT FALSE,
    entry_paid          BIGINT NOT NULL DEFAULT 0,
    source_buckets_json JSONB NOT NULL DEFAULT '{}'::jsonb, -- Exact bucket split for refunds
    finish_rank         INT,
    payout_amount       BIGINT NOT NULL DEFAULT 0,
    missed_turns        INT NOT NULL DEFAULT 0,
    disconnected_count  INT NOT NULL DEFAULT 0,
    status              TEXT NOT NULL DEFAULT 'seated' CHECK (status IN ('seated', 'active', 'finished', 'forfeited', 'left')),
    joined_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (match_id, seat),
    UNIQUE (match_id, user_id)
);
CREATE INDEX idx_match_players_user ON match_players(user_id, joined_at DESC);

CREATE TABLE match_events (
    match_id        UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    seq             BIGINT NOT NULL,
    event_type      TEXT NOT NULL,
    actor_seat      INT,
    payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (match_id, seq)
);

-- ----------------------------------------------------------------------------
-- 5. Dormant Real-Money Tables (Gated behind feature_flags)
-- ----------------------------------------------------------------------------
CREATE TABLE payment_orders (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES users(id),
    provider            TEXT NOT NULL,
    provider_order_id   TEXT UNIQUE,
    currency            TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
    amount              BIGINT NOT NULL CHECK (amount > 0),
    status              TEXT NOT NULL CHECK (status IN ('created', 'pending', 'paid', 'failed', 'refunded')),
    idempotency_key     TEXT NOT NULL UNIQUE,
    ledger_tx_id        UUID REFERENCES ledger_transactions(id),
    raw_webhook_json    JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE withdrawal_requests (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES users(id),
    currency            TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
    amount              BIGINT NOT NULL CHECK (amount > 0),
    destination_json    JSONB NOT NULL, -- Encrypted/masked bank or UPI metadata
    status              TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'processing', 'completed', 'rejected', 'failed')),
    reviewed_by         UUID REFERENCES users(id),
    review_note         TEXT,
    provider_payout_id  TEXT,
    lock_tx_id          UUID REFERENCES ledger_transactions(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE kyc_submissions (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES users(id),
    provider            TEXT NOT NULL,
    document_type       TEXT NOT NULL,
    status              TEXT NOT NULL CHECK (status IN ('pending', 'verified', 'rejected')),
    rejection_reason    TEXT,
    reviewed_by         UUID REFERENCES users(id),
    metadata_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. Cosmetics, Social, Fraud & Audit
-- ----------------------------------------------------------------------------
CREATE TABLE inventory_items (
    id              TEXT PRIMARY KEY, -- e.g. 'board_royal_wood', 'dice_gold_ivory'
    category        TEXT NOT NULL CHECK (category IN ('board', 'dice', 'token', 'emote', 'avatar')),
    title           TEXT NOT NULL,
    currency        TEXT NOT NULL CHECK (currency IN ('COIN', 'INR', 'USD')),
    price           BIGINT NOT NULL CHECK (price >= 0),
    asset_bundle_key TEXT,
    is_default      BOOLEAN NOT NULL DEFAULT FALSE,
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_inventory (
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id         TEXT NOT NULL REFERENCES inventory_items(id),
    equipped        BOOLEAN NOT NULL DEFAULT FALSE,
    acquired_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, item_id)
);

CREATE TABLE friendships (
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    friend_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status          TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'blocked')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, friend_id),
    CHECK (user_id <> friend_id)
);

CREATE TABLE reports (
    id              UUID PRIMARY KEY,
    reporter_id     UUID NOT NULL REFERENCES users(id),
    reported_id     UUID NOT NULL REFERENCES users(id),
    match_id        UUID REFERENCES matches(id),
    reason          TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE fraud_flags (
    id              UUID PRIMARY KEY,
    user_id         UUID NOT NULL REFERENCES users(id),
    match_id        UUID REFERENCES matches(id),
    flag_type       TEXT NOT NULL, -- 'shared_ip', 'shared_device', 'repeat_opponent', 'forfeit_abuse'
    severity        TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    details_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
    resolved        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id              BIGSERIAL PRIMARY KEY,
    actor_user_id   UUID REFERENCES users(id),
    action          TEXT NOT NULL,
    target_type     TEXT NOT NULL,
    target_id       TEXT NOT NULL,
    payload_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. Seed Default System Accounts, Feature Flags, Economy & Virtual Lobbies
-- ----------------------------------------------------------------------------
INSERT INTO wallet_accounts (id, owner_type, owner_id, currency, bucket, balance, allow_negative)
VALUES
    ('00000000-0000-7000-8000-000000000001', 'system', 'treasury',   'COIN', 'treasury',   0, TRUE),
    ('00000000-0000-7000-8000-000000000002', 'system', 'house_rake', 'COIN', 'house_rake', 0, FALSE),
    ('00000000-0000-7000-8000-000000000003', 'system', 'external_clearing', 'INR', 'external_clearing', 0, TRUE),
    ('00000000-0000-7000-8000-000000000004', 'system', 'house_rake', 'INR', 'house_rake', 0, FALSE)
ON CONFLICT DO NOTHING;

INSERT INTO feature_flags (key, enabled, description) VALUES
    ('real_money_enabled',  FALSE, 'Master gate for real-money economy mode (requires legal/store compliance)'),
    ('deposits_enabled',    FALSE, 'Allow real-money deposits'),
    ('withdrawals_enabled', FALSE, 'Allow real-money withdrawals'),
    ('kyc_required',        FALSE, 'Require KYC verification before cash actions'),
    ('private_rooms_enabled', TRUE, 'Enable shareable private rooms'),
    ('store_enabled',       TRUE,  'Enable virtual cosmetics store'),
    ('tournaments_enabled', FALSE, 'Enable knockout tournaments (Batch 8)'),
    ('voice_chat_enabled',  FALSE, 'Enable in-game voice chat (Batch 7)')
ON CONFLICT (key) DO NOTHING;

INSERT INTO economy_configs (id, mode, active_currency, is_active, starter_bonus, daily_bonus, min_deposit, min_withdrawal, max_daily_withdrawal, default_rake_bps, allowed_countries)
VALUES
    ('00000000-0000-7000-8000-000000000101', 'virtual',    'COIN', TRUE,  5000, 500, 0,   0,   0,      1000, '{}'),
    ('00000000-0000-7000-8000-000000000102', 'real_money', 'INR',  FALSE, 0,    0,   5000, 10000, 500000, 1000, '{}')
ON CONFLICT DO NOTHING;

INSERT INTO match_configs (id, slug, title, mode, player_count, tokens_per_player, currency, entry_fee, rake_bps, turn_timeout_sec, max_missed_turns, require_six_to_exit, quick_first_wins, allow_bots, sort_order)
VALUES
    ('00000000-0000-7000-8000-000000000201', 'coin-classic-2p-100',  'Classic 1v1 • 100 Coins',  'classic', 2, 4, 'COIN', 100,  1000, 15, 3, TRUE,  FALSE, TRUE, 1),
    ('00000000-0000-7000-8000-000000000202', 'coin-classic-4p-250',  'Classic 4P • 250 Coins',   'classic', 4, 4, 'COIN', 250,  1000, 15, 3, TRUE,  FALSE, TRUE, 2),
    ('00000000-0000-7000-8000-000000000203', 'coin-classic-4p-1000', 'Royal Pot 4P • 1K Coins',  'classic', 4, 4, 'COIN', 1000, 1000, 15, 3, TRUE,  FALSE, TRUE, 3),
    ('00000000-0000-7000-8000-000000000204', 'coin-quick-2p-50',     'Quick 1v1 • 50 Coins',     'quick',   2, 2, 'COIN', 50,   1000, 12, 3, FALSE, TRUE,  TRUE, 4),
    ('00000000-0000-7000-8000-000000000205', 'coin-quick-4p-500',    'Quick 4P • 500 Coins',     'quick',   4, 2, 'COIN', 500,  1000, 12, 3, FALSE, TRUE,  TRUE, 5)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO inventory_items (id, category, title, currency, price, is_default) VALUES
    ('board_royal_wood', 'board', 'Royal Wood Board', 'COIN', 0, TRUE),
    ('dice_gold_ivory',  'dice',  'Gold Ivory Dice',  'COIN', 0, TRUE),
    ('token_crown_v1',   'token', 'Crown Tokens',     'COIN', 0, TRUE)
ON CONFLICT (id) DO NOTHING;
