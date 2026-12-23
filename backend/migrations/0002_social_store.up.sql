-- ============================================================================
-- Mobile Ludo — Batch 7: Cosmetics Store, Friends, Referrals & Quests
-- ============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE;

-- Backfill short deterministic uppercase referral codes for existing users
UPDATE users
SET referral_code = UPPER(SUBSTR(REPLACE(id::text, '-', ''), 25, 8))
WHERE referral_code IS NULL;

CREATE TABLE IF NOT EXISTS referrals (
    id              UUID PRIMARY KEY,
    referrer_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    referee_id      UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    reward_amount   BIGINT NOT NULL DEFAULT 500 CHECK (reward_amount >= 0),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (referrer_id <> referee_id)
);

CREATE TABLE IF NOT EXISTS daily_quests (
    id              TEXT PRIMARY KEY,
    title           TEXT NOT NULL,
    target_count    INT NOT NULL CHECK (target_count > 0),
    reward_coins    BIGINT NOT NULL CHECK (reward_coins > 0),
    enabled         BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS user_quest_progress (
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    quest_id        TEXT NOT NULL REFERENCES daily_quests(id) ON DELETE CASCADE,
    quest_day       DATE NOT NULL,
    progress        INT NOT NULL DEFAULT 0,
    claimed         BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (user_id, quest_id, quest_day)
);

-- Rich 3D Cosmetics Catalog (Addressables CDN keys filled when bundles upload to R2)
INSERT INTO inventory_items (id, category, title, currency, price, asset_bundle_key, is_default, enabled) VALUES
    ('board_emerald_velvet', 'board', 'Emerald Velvet Board', 'COIN', 1500, 'boards/emerald_velvet', FALSE, TRUE),
    ('board_obsidian_gold',  'board', 'Obsidian Gold Board',  'COIN', 3500, 'boards/obsidian_gold',  FALSE, TRUE),
    ('dice_ruby_flame',      'dice',  'Ruby Flame Dice',      'COIN', 1200, 'dice/ruby_flame',       FALSE, TRUE),
    ('dice_sapphire_ice',    'dice',  'Sapphire Ice Dice',    'COIN', 1800, 'dice/sapphire_ice',     FALSE, TRUE),
    ('token_royal_diamond',  'token', 'Royal Diamond Pawns',  'COIN', 2200, 'tokens/royal_diamond',  FALSE, TRUE),
    ('emote_pack_pro',       'emote', 'Pro Reaction Pack',    'COIN', 800,  'emotes/pro_pack',       FALSE, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO daily_quests (id, title, target_count, reward_coins) VALUES
    ('play_1_match', 'Play 1 Match',        1, 200),
    ('win_1_match',  'Win 1 Match',         1, 450),
    ('roll_3_sixes', 'Roll Three 6s',       3, 300)
ON CONFLICT (id) DO NOTHING;
