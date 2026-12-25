-- ============================================================================
-- 0006_one_kill_win_mode.up.sql
-- Adds authoritative 'one_kill_win' mode to match_configs CHECK constraint
-- and seeds 2P & 4P COIN tiers (5% rake matching UI prize display).
-- ============================================================================

ALTER TABLE match_configs DROP CONSTRAINT IF EXISTS match_configs_mode_check;
ALTER TABLE match_configs
    ADD CONSTRAINT match_configs_mode_check
    CHECK (mode IN ('classic', 'quick', 'one_kill_win'));

INSERT INTO match_configs (
    id, slug, title, mode, player_count, tokens_per_player, currency,
    entry_fee, rake_bps, turn_timeout_sec, max_missed_turns,
    require_six_to_exit, quick_first_wins, allow_bots, sort_order
)
VALUES
    -- One Kill Win 2P (5% rake -> 2x * 0.95 = 1.9x prize, instant win on 1st capture)
    ('00000000-0000-7000-8000-000000000401', 'coin-onekill-2p-500',    'One Kill 1v1 • 500 Coins',    'one_kill_win', 2, 4, 'COIN', 500,    500, 15, 3, FALSE, TRUE, FALSE, 50),
    ('00000000-0000-7000-8000-000000000402', 'coin-onekill-2p-1000',   'One Kill 1v1 • 1K Coins',     'one_kill_win', 2, 4, 'COIN', 1000,   500, 15, 3, FALSE, TRUE, FALSE, 51),
    ('00000000-0000-7000-8000-000000000403', 'coin-onekill-2p-2500',   'One Kill 1v1 • 2.5K Coins',   'one_kill_win', 2, 4, 'COIN', 2500,   500, 15, 3, FALSE, TRUE, FALSE, 52),
    ('00000000-0000-7000-8000-000000000404', 'coin-onekill-2p-5000',   'One Kill 1v1 • 5K Coins',     'one_kill_win', 2, 4, 'COIN', 5000,   500, 15, 3, FALSE, TRUE, FALSE, 53),
    ('00000000-0000-7000-8000-000000000405', 'coin-onekill-2p-10000',  'One Kill 1v1 • 10K Coins',    'one_kill_win', 2, 4, 'COIN', 10000,  500, 15, 3, FALSE, TRUE, FALSE, 54),
    ('00000000-0000-7000-8000-000000000406', 'coin-onekill-2p-25000',  'One Kill 1v1 • 25K Coins',    'one_kill_win', 2, 4, 'COIN', 25000,  500, 15, 3, FALSE, TRUE, FALSE, 55),
    ('00000000-0000-7000-8000-000000000407', 'coin-onekill-2p-50000',  'One Kill 1v1 • 50K Coins',    'one_kill_win', 2, 4, 'COIN', 50000,  500, 15, 3, FALSE, TRUE, FALSE, 56),
    ('00000000-0000-7000-8000-000000000408', 'coin-onekill-2p-100000', 'One Kill 1v1 • 100K Coins',   'one_kill_win', 2, 4, 'COIN', 100000, 500, 15, 3, FALSE, TRUE, FALSE, 57),

    -- One Kill Win 4P (5% rake -> 4x * 0.95 = 3.8x prize)
    ('00000000-0000-7000-8000-000000000411', 'coin-onekill-4p-500',    'One Kill 4P • 500 Coins',     'one_kill_win', 4, 4, 'COIN', 500,    500, 15, 3, FALSE, TRUE, FALSE, 60),
    ('00000000-0000-7000-8000-000000000412', 'coin-onekill-4p-1000',   'One Kill 4P • 1K Coins',      'one_kill_win', 4, 4, 'COIN', 1000,   500, 15, 3, FALSE, TRUE, FALSE, 61),
    ('00000000-0000-7000-8000-000000000413', 'coin-onekill-4p-2500',   'One Kill 4P • 2.5K Coins',    'one_kill_win', 4, 4, 'COIN', 2500,   500, 15, 3, FALSE, TRUE, FALSE, 62),
    ('00000000-0000-7000-8000-000000000414', 'coin-onekill-4p-5000',   'One Kill 4P • 5K Coins',      'one_kill_win', 4, 4, 'COIN', 5000,   500, 15, 3, FALSE, TRUE, FALSE, 63),
    ('00000000-0000-7000-8000-000000000415', 'coin-onekill-4p-10000',  'One Kill 4P • 10K Coins',     'one_kill_win', 4, 4, 'COIN', 10000,  500, 15, 3, FALSE, TRUE, FALSE, 64),
    ('00000000-0000-7000-8000-000000000416', 'coin-onekill-4p-25000',  'One Kill 4P • 25K Coins',     'one_kill_win', 4, 4, 'COIN', 25000,  500, 15, 3, FALSE, TRUE, FALSE, 65),
    ('00000000-0000-7000-8000-000000000417', 'coin-onekill-4p-50000',  'One Kill 4P • 50K Coins',     'one_kill_win', 4, 4, 'COIN', 50000,  500, 15, 3, FALSE, TRUE, FALSE, 66),
    ('00000000-0000-7000-8000-000000000418', 'coin-onekill-4p-100000', 'One Kill 4P • 100K Coins',    'one_kill_win', 4, 4, 'COIN', 100000, 500, 15, 3, FALSE, TRUE, FALSE, 67)
ON CONFLICT (slug) DO NOTHING;
