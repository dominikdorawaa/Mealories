ALTER TABLE user_profiles ADD COLUMN seen_tips jsonb NOT NULL DEFAULT '[]';
ALTER TABLE user_profiles ADD COLUMN weight_changed_at timestamptz;

UPDATE user_profiles SET weight_changed_at = now() WHERE weight IS NOT NULL;
