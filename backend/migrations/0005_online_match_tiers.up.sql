-- ============================================================================
-- 0005_online_match_tiers.up.sql
-- Seeds full COIN match tiers matching the Online Setup UI stake stepper
-- (500..100,000 for 2P & 4P Classic/Quick, 5% rake matching UI prize display).
-- ============================================================================

INSERT INTO match_configs (
    id, slug, title, mode, player_count, tokens_per_player, currency,
    entry_fee, rake_bps, turn_timeout_sec, max_missed_turns,
    require_six_to_exit, quick_first_wins, allow_bots, sort_order
)
VALUES
    -- Classic 2P (5% rake -> 2x * 0.95 = 1.9x win prize)
    ('00000000-0000-7000-8000-000000000301', 'coin-classic-2p-500',    'Classic 1v1 • 500 Coins',    'classic', 2, 4, 'COIN', 500,    500, 15, 3, TRUE,  FALSE, FALSE, 10),
    ('00000000-0000-7000-8000-000000000302', 'coin-classic-2p-1000',   'Classic 1v1 • 1K Coins',     'classic', 2, 4, 'COIN', 1000,   500, 15, 3, TRUE,  FALSE, FALSE, 11),
    ('00000000-0000-7000-8000-000000000303', 'coin-classic-2p-2500',   'Classic 1v1 • 2.5K Coins',   'classic', 2, 4, 'COIN', 2500,   500, 15, 3, TRUE,  FALSE, FALSE, 12),
    ('00000000-0000-7000-8000-000000000304', 'coin-classic-2p-5000',   'Classic 1v1 • 5K Coins',     'classic', 2, 4, 'COIN', 5000,   500, 15, 3, TRUE,  FALSE, FALSE, 13),
    ('00000000-0000-7000-8000-000000000305', 'coin-classic-2p-10000',  'Classic 1v1 • 10K Coins',    'classic', 2, 4, 'COIN', 10000,  500, 15, 3, TRUE,  FALSE, FALSE, 14),
    ('00000000-0000-7000-8000-000000000306', 'coin-classic-2p-25000',  'Classic 1v1 • 25K Coins',    'classic', 2, 4, 'COIN', 25000,  500, 15, 3, TRUE,  FALSE, FALSE, 15),
    ('00000000-0000-7000-8000-000000000307', 'coin-classic-2p-50000',  'Classic 1v1 • 50K Coins',    'classic', 2, 4, 'COIN', 50000,  500, 15, 3, TRUE,  FALSE, FALSE, 16),
    ('00000000-0000-7000-8000-000000000308', 'coin-classic-2p-100000', 'Classic 1v1 • 100K Coins',   'classic', 2, 4, 'COIN', 100000, 500, 15, 3, TRUE,  FALSE, FALSE, 17),

    -- Classic 4P (5% rake -> 4x * 0.95 = 3.8x win prize)
    ('00000000-0000-7000-8000-000000000311', 'coin-classic-4p-500',    'Classic 4P • 500 Coins',     'classic', 4, 4, 'COIN', 500,    500, 15, 3, TRUE,  FALSE, FALSE, 20),
    ('00000000-0000-7000-8000-000000000312', 'coin-classic-4p-2500',   'Classic 4P • 2.5K Coins',    'classic', 4, 4, 'COIN', 2500,   500, 15, 3, TRUE,  FALSE, FALSE, 21),
    ('00000000-0000-7000-8000-000000000313', 'coin-classic-4p-5000',   'Classic 4P • 5K Coins',      'classic', 4, 4, 'COIN', 5000,   500, 15, 3, TRUE,  FALSE, FALSE, 22),
    ('00000000-0000-7000-8000-000000000314', 'coin-classic-4p-10000',  'Classic 4P • 10K Coins',     'classic', 4, 4, 'COIN', 10000,  500, 15, 3, TRUE,  FALSE, FALSE, 23),
    ('00000000-0000-7000-8000-000000000315', 'coin-classic-4p-25000',  'Classic 4P • 25K Coins',     'classic', 4, 4, 'COIN', 25000,  500, 15, 3, TRUE,  FALSE, FALSE, 24),
    ('00000000-0000-7000-8000-000000000316', 'coin-classic-4p-50000',  'Classic 4P • 50K Coins',     'classic', 4, 4, 'COIN', 50000,  500, 15, 3, TRUE,  FALSE, FALSE, 25),
    ('00000000-0000-7000-8000-000000000317', 'coin-classic-4p-100000', 'Classic 4P • 100K Coins',    'classic', 4, 4, 'COIN', 100000, 500, 15, 3, TRUE,  FALSE, FALSE, 26),

    -- Quick 2P (5% rake)
    ('00000000-0000-7000-8000-000000000321', 'coin-quick-2p-500',      'Quick 1v1 • 500 Coins',      'quick',   2, 2, 'COIN', 500,    500, 12, 3, FALSE, TRUE,  FALSE, 30),
    ('00000000-0000-7000-8000-000000000322', 'coin-quick-2p-1000',     'Quick 1v1 • 1K Coins',       'quick',   2, 2, 'COIN', 1000,   500, 12, 3, FALSE, TRUE,  FALSE, 31),
    ('00000000-0000-7000-8000-000000000323', 'coin-quick-2p-2500',     'Quick 1v1 • 2.5K Coins',     'quick',   2, 2, 'COIN', 2500,   500, 12, 3, FALSE, TRUE,  FALSE, 32),
    ('00000000-0000-7000-8000-000000000324', 'coin-quick-2p-5000',     'Quick 1v1 • 5K Coins',       'quick',   2, 2, 'COIN', 5000,   500, 12, 3, FALSE, TRUE,  FALSE, 33),
    ('00000000-0000-7000-8000-000000000325', 'coin-quick-2p-10000',    'Quick 1v1 • 10K Coins',      'quick',   2, 2, 'COIN', 10000,  500, 12, 3, FALSE, TRUE,  FALSE, 34),

    -- Quick 4P (5% rake)
    ('00000000-0000-7000-8000-000000000331', 'coin-quick-4p-1000',     'Quick 4P • 1K Coins',        'quick',   4, 2, 'COIN', 1000,   500, 12, 3, FALSE, TRUE,  FALSE, 40),
    ('00000000-0000-7000-8000-000000000332', 'coin-quick-4p-2500',     'Quick 4P • 2.5K Coins',      'quick',   4, 2, 'COIN', 2500,   500, 12, 3, FALSE, TRUE,  FALSE, 41),
    ('00000000-0000-7000-8000-000000000333', 'coin-quick-4p-5000',     'Quick 4P • 5K Coins',        'quick',   4, 2, 'COIN', 5000,   500, 12, 3, FALSE, TRUE,  FALSE, 42),
    ('00000000-0000-7000-8000-000000000334', 'coin-quick-4p-10000',    'Quick 4P • 10K Coins',       'quick',   4, 2, 'COIN', 10000,  500, 12, 3, FALSE, TRUE,  FALSE, 43)
ON CONFLICT (slug) DO NOTHING;

-- Keep legacy 4P 1000 coin tier at 5% rake too so UI prize matches server payout exactly.
UPDATE match_configs SET rake_bps = 500 WHERE slug = 'coin-classic-4p-1000';
