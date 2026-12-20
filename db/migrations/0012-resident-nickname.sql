USE homekeeper;

-- HK-280 (BR-RES-05 … 07, BR-RES-12): every resident has a nickname, the name other residents see.
-- Existing residents get the default: the first word of their name, at most 20 characters.
-- The full name becomes optional, because it is deleted together with the account.
--
-- HK-162 (0011) may already have added the column with a computed default; this migration keeps that
-- default, so both can run in any order. Migrations run on every start of the db container: idempotent.
ALTER TABLE resident
  ADD COLUMN IF NOT EXISTS nickname VARCHAR(20) NULL AFTER name;

UPDATE resident
  SET nickname = LEFT(COALESCE(NULLIF(SUBSTRING_INDEX(TRIM(name), ' ', 1), ''), 'Resident'), 20)
  WHERE nickname IS NULL OR TRIM(nickname) = '';

ALTER TABLE resident
  MODIFY COLUMN nickname VARCHAR(20) NOT NULL DEFAULT (LEFT(SUBSTRING_INDEX(TRIM(name), ' ', 1), 20)),
  MODIFY COLUMN name VARCHAR(255) NULL;
