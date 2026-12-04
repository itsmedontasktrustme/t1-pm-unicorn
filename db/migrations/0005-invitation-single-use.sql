USE homekeeper;

-- HK-273, Business Rules 1.3 (BR-INV-03 … 16): an invitation code is valid 7 days and can be used once;
-- a new code replaces the previous one, but old, used and expired codes are kept (BR-INV-10, 12).
-- So a household now has many invitation rows; the valid one is the latest, unused and not expired.

-- The old one-row-per-household key goes; the household foreign key keeps a plain index.
CREATE INDEX IF NOT EXISTS invitation_household_created ON invitation (household_id, create_dt);
ALTER TABLE invitation DROP INDEX IF EXISTS invitation_household;

-- Who used the code and when (BR-INV-07).
ALTER TABLE invitation
  ADD COLUMN IF NOT EXISTS used_by BIGINT UNSIGNED NULL AFTER expiration_dt,
  ADD COLUMN IF NOT EXISTS used_dt DATETIME NULL AFTER used_by;
ALTER TABLE invitation
  ADD FOREIGN KEY IF NOT EXISTS fk_invitation_used_by (used_by) REFERENCES resident (id) ON DELETE SET NULL;

-- Joining with a code now makes the resident a housemate straight away (BR-INV-06):
-- residents still waiting from the earlier approval workflow become housemates.
UPDATE housemate SET status = 'member' WHERE status = 'invitee';
