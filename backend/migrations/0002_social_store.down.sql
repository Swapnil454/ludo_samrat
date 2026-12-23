DROP TABLE IF EXISTS user_quest_progress;
DROP TABLE IF EXISTS daily_quests;
DROP TABLE IF EXISTS referrals;
ALTER TABLE users DROP COLUMN IF EXISTS referral_code;
DELETE FROM inventory_items WHERE id IN (
    'board_emerald_velvet', 'board_obsidian_gold',
    'dice_ruby_flame', 'dice_sapphire_ice',
    'token_royal_diamond', 'emote_pack_pro'
);
