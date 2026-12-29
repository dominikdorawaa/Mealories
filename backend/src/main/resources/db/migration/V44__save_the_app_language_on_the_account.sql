ALTER TABLE app_users ADD COLUMN language varchar(2) CHECK (language IN ('pl', 'en'));
