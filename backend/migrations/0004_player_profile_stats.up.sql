-- ============================================================================
-- 0004_player_profile_stats.up.sql
-- Strictly separated Profile & Statistics tables + Firebase Auth linkage.
-- Lets GET /v1/profile fetch ONLY profile fields without touching online
-- presence, matchmaking, wallet ledger, or match tables.
-- ============================================================================

CREATE TABLE IF NOT EXISTS player_profiles (
    user_id         UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    firebase_uid    TEXT UNIQUE,
    display_name    TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 20),
    avatar_id       TEXT NOT NULL DEFAULT 'royal_blue',
    status_text     TEXT NOT NULL DEFAULT '' CHECK (char_length(status_text) <= 100),
    country_code    CHAR(2) NOT NULL DEFAULT 'IN',
    photo_url       TEXT,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_profiles_firebase_uid
    ON player_profiles(firebase_uid)
    WHERE firebase_uid IS NOT NULL;

CREATE TABLE IF NOT EXISTS player_stats (
    user_id             UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    games_won           INT NOT NULL DEFAULT 0 CHECK (games_won >= 0),
    games_lost          INT NOT NULL DEFAULT 0 CHECK (games_lost >= 0),
    matches_played      INT NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
    win_streak          INT NOT NULL DEFAULT 0 CHECK (win_streak >= 0),
    best_win_streak     INT NOT NULL DEFAULT 0 CHECK (best_win_streak >= 0),
    tokens_captured     INT NOT NULL DEFAULT 0 CHECK (tokens_captured >= 0),
    tokens_killed       INT NOT NULL DEFAULT 0 CHECK (tokens_killed >= 0),
    performance_rating  INT NOT NULL DEFAULT 0 CHECK (performance_rating >= 0),
    tournaments_won     INT NOT NULL DEFAULT 0 CHECK (tournaments_won >= 0),
    xp                  BIGINT NOT NULL DEFAULT 0 CHECK (xp >= 0),
    level               INT NOT NULL DEFAULT 1 CHECK (level >= 1),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_stats_rating
    ON player_stats(performance_rating DESC);
