-- ============================================================================
-- Mobile Ludo — Batch 8: Knockout Tournaments & Ops Indexes
-- ============================================================================

CREATE TABLE IF NOT EXISTS tournaments (
    id              UUID PRIMARY KEY,
    title           TEXT NOT NULL,
    mode            TEXT NOT NULL CHECK (mode IN ('classic', 'quick')),
    currency        TEXT NOT NULL CHECK (currency IN ('COIN', 'INR', 'USD')),
    entry_fee       BIGINT NOT NULL CHECK (entry_fee >= 0),
    rake_bps        INT NOT NULL DEFAULT 1000 CHECK (rake_bps BETWEEN 0 AND 5000),
    max_players     INT NOT NULL CHECK (max_players IN (4, 8, 16, 32)),
    status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'running', 'completed', 'cancelled')),
    starts_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at        TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tournament_participants (
    tournament_id   UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seed            INT,
    eliminated_round INT,
    final_rank      INT,
    payout_amount   BIGINT NOT NULL DEFAULT 0,
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tournament_id, user_id)
);

CREATE TABLE IF NOT EXISTS tournament_brackets (
    id              UUID PRIMARY KEY,
    tournament_id   UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    round_number    INT NOT NULL CHECK (round_number >= 1),
    slot_index      INT NOT NULL CHECK (slot_index >= 0),
    player_a_id     UUID REFERENCES users(id),
    player_b_id     UUID REFERENCES users(id),
    winner_id       UUID REFERENCES users(id),
    match_id        UUID REFERENCES matches(id),
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'finished')),
    UNIQUE (tournament_id, round_number, slot_index)
);

CREATE INDEX IF NOT EXISTS idx_fraud_flags_unresolved ON fraud_flags(resolved, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

INSERT INTO tournaments (id, title, mode, currency, entry_fee, rake_bps, max_players, status, starts_at)
VALUES
    ('00000000-0000-7000-8000-000000000301', 'Quick 4P Blitz Cup',   'quick',   'COIN', 200, 1000, 4, 'open', NOW() + INTERVAL '1 hour'),
    ('00000000-0000-7000-8000-000000000302', 'Royal 8P Knockout Cup','classic', 'COIN', 500, 1000, 8, 'open', NOW() + INTERVAL '6 hours')
ON CONFLICT (id) DO NOTHING;
