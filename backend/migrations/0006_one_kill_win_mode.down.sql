DELETE FROM match_configs
WHERE id BETWEEN '00000000-0000-7000-8000-000000000401' AND '00000000-0000-7000-8000-000000000418';

ALTER TABLE match_configs DROP CONSTRAINT IF EXISTS match_configs_mode_check;
ALTER TABLE match_configs
    ADD CONSTRAINT match_configs_mode_check
    CHECK (mode IN ('classic', 'quick'));
