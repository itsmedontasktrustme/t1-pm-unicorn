USE homekeeper;

-- HK-279: a private household display name for each housemate. A NULL value means the canonical name.
ALTER TABLE housemate
  ADD COLUMN IF NOT EXISTS nickname VARCHAR(20) NULL AFTER resident_id;
