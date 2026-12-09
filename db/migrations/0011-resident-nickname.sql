USE homekeeper;

-- HK-162 Resident table structure, as agreed in the data model (Confluence "Data model", Table: resident;
-- design HK-161).
--
-- nickname: the name shown to other residents; 1–20 characters, not unique (BR-RES-05 … 07, HK-280).
-- The default is the first word of the Google name, cut to 20 characters. The database computes it, so new
-- residents get it without any backend change, and adding the column fills it for the existing rows,
-- including deleted accounts (their name is already only the first name).
--
-- Migrations run on every start of the db container, so the statement is idempotent.

ALTER TABLE resident
  ADD COLUMN IF NOT EXISTS nickname VARCHAR(20) NOT NULL
    DEFAULT (LEFT(SUBSTRING_INDEX(TRIM(name), ' ', 1), 20)) AFTER email;
