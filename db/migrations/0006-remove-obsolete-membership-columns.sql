USE homekeeper;

-- Membership is represented by the housemate row itself. Existing invitees
-- become members; this runner executes migrations repeatedly, so only drop a
-- column while it exists.
DROP PROCEDURE IF EXISTS migrate_obsolete_housemate_columns;

DELIMITER //
CREATE PROCEDURE migrate_obsolete_housemate_columns()
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'housemate' AND COLUMN_NAME = 'status'
  ) THEN
    ALTER TABLE housemate DROP COLUMN status;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'household' AND COLUMN_NAME = 'label'
  ) THEN
    ALTER TABLE household DROP COLUMN label;
  END IF;
END//
DELIMITER ;

CALL migrate_obsolete_housemate_columns();
DROP PROCEDURE migrate_obsolete_housemate_columns;
