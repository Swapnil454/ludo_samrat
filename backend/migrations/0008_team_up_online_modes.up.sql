-- ============================================================================
-- 0008_team_up_online_modes.up.sql
-- Adds authoritative 2v2 Team Up modes ('team_up_classic', 'team_up_quick')
-- with 5% rake (4x * 0.95 = 3.8x pool split 50/50 -> 1.9x per winning player!).
-- ============================================================================

ALTER TABLE match_configs DROP CONSTRAINT IF EXISTS match_configs_mode_check;
ALTER TABLE match_configs
    ADD CONSTRAINT match_configs_mode_check
    CHECK (mode IN ('classic', 'quick', 'one_kill_win', 'team_up_classic', 'team_up_quick'));

INSERT INTO match_configs (
    id, slug, title, mode, player_count, tokens_per_player, currency,
    entry_fee, rake_bps, turn_timeout_sec, max_missed_turns,
    require_six_to_exit, quick_first_wins, allow_bots, sort_order
)
VALUES
    -- Team Up Classic (4P 2v2, 4 tokens, 6 to exit, 15s turn)
    ('00000000-0000-7000-8000-000000000501', 'coin-teamup-classic-500',    'Team Up Classic • 500',    'team_up_classic', 4, 4, 'COIN', 500,    500, 15, 3, TRUE,  FALSE, FALSE, 70),
    ('00000000-0000-7000-8000-000000000502', 'coin-teamup-classic-1000',   'Team Up Classic • 1K',     'team_up_classic', 4, 4, 'COIN', 1000,   500, 15, 3, TRUE,  FALSE, FALSE, 71),
    ('00000000-0000-7000-8000-000000000503', 'coin-teamup-classic-2500',   'Team Up Classic • 2.5K',   'team_up_classic', 4, 4, 'COIN', 2500,   500, 15, 3, TRUE,  FALSE, FALSE, 72),
    ('00000000-0000-7000-8000-000000000504', 'coin-teamup-classic-5000',   'Team Up Classic • 5K',     'team_up_classic', 4, 4, 'COIN', 5000,   500, 15, 3, TRUE,  FALSE, FALSE, 73),
    ('00000000-0000-7000-8000-000000000505', 'coin-teamup-classic-10000',  'Team Up Classic • 10K',    'team_up_classic', 4, 4, 'COIN', 10000,  500, 15, 3, TRUE,  FALSE, FALSE, 74),
    ('00000000-0000-7000-8000-000000000506', 'coin-teamup-classic-25000',  'Team Up Classic • 25K',    'team_up_classic', 4, 4, 'COIN', 25000,  500, 15, 3, TRUE,  FALSE, FALSE, 75),
    ('00000000-0000-7000-8000-000000000507', 'coin-teamup-classic-50000',  'Team Up Classic • 50K',    'team_up_classic', 4, 4, 'COIN', 50000,  500, 15, 3, TRUE,  FALSE, FALSE, 76),
    ('00000000-0000-7000-8000-000000000508', 'coin-teamup-classic-100000', 'Team Up Classic • 100K',   'team_up_classic', 4, 4, 'COIN', 100000, 500, 15, 3, TRUE,  FALSE, FALSE, 77),

    -- Team Up Quick (4P 2v2, 2 tokens, no 6 to exit, 12s turn)
    ('00000000-0000-7000-8000-000000000511', 'coin-teamup-quick-500',      'Team Up Quick • 500',      'team_up_quick',   4, 2, 'COIN', 500,    500, 12, 3, FALSE, TRUE,  FALSE, 80),
    ('00000000-0000-7000-8000-000000000512', 'coin-teamup-quick-1000',     'Team Up Quick • 1K',       'team_up_quick',   4, 2, 'COIN', 1000,   500, 12, 3, FALSE, TRUE,  FALSE, 81),
    ('00000000-0000-7000-8000-000000000513', 'coin-teamup-quick-2500',     'Team Up Quick • 2.5K',     'team_up_quick',   4, 2, 'COIN', 2500,   500, 12, 3, FALSE, TRUE,  FALSE, 82),
    ('00000000-0000-7000-8000-000000000514', 'coin-teamup-quick-5000',     'Team Up Quick • 5K',       'team_up_quick',   4, 2, 'COIN', 5000,   500, 12, 3, FALSE, TRUE,  FALSE, 83),
    ('00000000-0000-7000-8000-000000000515', 'coin-teamup-quick-10000',    'Team Up Quick • 10K',      'team_up_quick',   4, 2, 'COIN', 10000,  500, 12, 3, FALSE, TRUE,  FALSE, 84),
    ('00000000-0000-7000-8000-000000000516', 'coin-teamup-quick-25000',    'Team Up Quick • 25K',      'team_up_quick',   4, 2, 'COIN', 25000,  500, 12, 3, FALSE, TRUE,  FALSE, 85),
    ('00000000-0000-7000-8000-000000000517', 'coin-teamup-quick-50000',    'Team Up Quick • 50K',      'team_up_quick',   4, 2, 'COIN', 50000,  500, 12, 3, FALSE, TRUE,  FALSE, 86),
    ('00000000-0000-7000-8000-000000000518', 'coin-teamup-quick-100000',   'Team Up Quick • 100K',     'team_up_quick',   4, 2, 'COIN', 100000, 500, 12, 3, FALSE, TRUE,  FALSE, 87)
ON CONFLICT (slug) DO NOTHING;
