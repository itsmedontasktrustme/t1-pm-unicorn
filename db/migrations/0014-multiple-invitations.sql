USE homekeeper;

-- HK-293: only the newest code per household could be valid before the upgrade.
-- NULL marks pre-upgrade rows until backfilled. Later startups leave new codes alone.
ALTER TABLE invitation ADD COLUMN IF NOT EXISTS superseded BOOLEAN NULL;
UPDATE invitation AS i
JOIN (SELECT household_id, MAX(id) AS latest FROM invitation GROUP BY household_id) AS h
  ON h.household_id = i.household_id
SET i.superseded = (i.id <> h.latest)
WHERE i.superseded IS NULL;
ALTER TABLE invitation MODIFY COLUMN superseded BOOLEAN NOT NULL DEFAULT FALSE;
