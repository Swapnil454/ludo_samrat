-- ============================================================================
-- 0007_quick_mode_complete.up.sql
-- Completes all Quick mode COIN tiers (500..100,000 for 2P & 4P) at uniform
-- 5% rake (rake_bps = 500) so server payouts match UI win prize exactly.
-- ============================================================================

UPDATE match_configs
SET rake_bps = 500
WHERE slug IN ('coin-quick-4p-500', 'coin-quick-2p-50');

INSERT INTO match_configs (
    id, slug, title, mode, player_count, tokens_per_player, currency,
    entry_fee, rake_bps, turn_timeout_sec, max_missed_turns,
    require_six_to_exit, quick_first_wins, allow_bots, sort_order
)
VALUES
    -- Quick 2P high tiers
    ('00000000-0000-7000-8000-000000000326', 'coin-quick-2p-25000',  'Quick 1v1 • 25K Coins',  'quick', 2, 2, 'COIN', 25000,  500, 12, 3, FALSE, TRUE, FALSE, 35),
    ('00000000-0000-7000-8000-000000000327', 'coin-quick-2p-50000',  'Quick 1v1 • 50K Coins',  'quick', 2, 2, 'COIN', 50000,  500, 12, 3, FALSE, TRUE, FALSE, 36),
    ('00000000-0000-7000-8000-000000000328', 'coin-quick-2p-100000', 'Quick 1v1 • 100K Coins', 'quick', 2, 2, 'COIN', 100000, 500, 12, 3, FALSE, TRUE, FALSE, 37),

    -- Quick 4P high tiers
    ('00000000-0000-7000-8000-000000000335', 'coin-quick-4p-25000',  'Quick 4P • 25K Coins',   'quick', 4, 2, 'COIN', 25000,  500, 12, 3, FALSE, TRUE, FALSE, 44),
    ('00000000-0000-7000-8000-000000000336', 'coin-quick-4p-50000',  'Quick 4P • 50K Coins',   'quick', 4, 2, 'COIN', 50000,  500, 12, 3, FALSE, TRUE, FALSE, 45),
    ('00000000-0000-7000-8000-000000000337', 'coin-quick-4p-100000', 'Quick 4P • 100K Coins',  'quick', 4, 2, 'COIN', 100000, 500, 12, 3, FALSE, TRUE, FALSE, 46)
ON CONFLICT (slug) DO NOTHING;
