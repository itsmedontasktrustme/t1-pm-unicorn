USE homekeeper;

-- HK-276 / HK-145, Business Rules 4–5 (BR-AUD, BR-HIST, BR-CK).
--
-- audit_record: system audit of every successful create / update / delete of a resident, household,
-- housemate, task or invitation (BR-AUD-01 / 02). Written by the backend in the same transaction as the
-- change; the actor is the signed-in resident (BR-AUD-05). No foreign keys on purpose: the records
-- outlive deleted households and accounts (BR-AUD-07). Rows cannot be changed or deleted (BR-AUD-03).
-- The activity log of the frontend (table `history`, component/action) is a different thing.
--
-- task_completion: one record per transition of a task to DONE (BR-HIST-01 / 02). The completion
-- date and the cookies come from the latest record (task.completion_id); returning a task to TO DO
-- clears task.completion_id, so its cookies no longer count (BR-CK-05). Records are never changed.

CREATE TABLE IF NOT EXISTS audit_record (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity ENUM('resident', 'household', 'housemate', 'task', 'invitation') NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  resident_id BIGINT UNSIGNED NULL,
  household_id BIGINT UNSIGNED NULL,
  operation ENUM('create', 'update', 'delete') NOT NULL,
  action VARCHAR(255) NOT NULL,
  create_dt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY audit_record_entity (entity, entity_id),
  KEY audit_record_household (household_id, create_dt),
  KEY audit_record_resident (resident_id, create_dt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS task_completion (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  task_id BIGINT UNSIGNED NOT NULL,
  household_id BIGINT UNSIGNED NOT NULL,
  resident_id BIGINT UNSIGNED NULL,
  cookies INT NOT NULL,
  due_dt DATETIME NULL,
  credited_cookies INT NOT NULL,
  completed_dt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY task_completion_task (task_id, id),
  KEY task_completion_household (household_id, completed_dt),
  KEY task_completion_resident (resident_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE task
  ADD COLUMN IF NOT EXISTS completion_id BIGINT UNSIGNED NULL AFTER status;
CREATE UNIQUE INDEX IF NOT EXISTS task_completion_current ON task (completion_id);
ALTER TABLE task
  ADD FOREIGN KEY IF NOT EXISTS fk_task_completion (completion_id) REFERENCES task_completion (id);

-- Tasks that are DONE already get their completion record from the old columns; then the columns go.
DELIMITER //
BEGIN NOT ATOMIC
  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'homekeeper' AND TABLE_NAME = 'task' AND COLUMN_NAME = 'completed_dt'
  ) THEN
    EXECUTE IMMEDIATE 'INSERT INTO task_completion (task_id, household_id, resident_id, cookies, due_dt, credited_cookies, completed_dt)
      SELECT id, household_id, COALESCE(completed_by, assignee_id), cookies, due_dt, COALESCE(credited_cookies, 0),
             COALESCE(completed_dt, update_dt)
      FROM task WHERE status = ''done'' AND completion_id IS NULL';
    EXECUTE IMMEDIATE 'UPDATE task t JOIN task_completion c ON c.task_id = t.id
      SET t.completion_id = c.id WHERE t.status = ''done'' AND t.completion_id IS NULL';
    ALTER TABLE task DROP FOREIGN KEY IF EXISTS fk_task_completed_by;
    ALTER TABLE task DROP COLUMN IF EXISTS completed_dt, DROP COLUMN IF EXISTS completed_by;
  END IF;
END//
DELIMITER ;

-- 0004 adds credited_cookies again on every start; the cookies live in task_completion now.
ALTER TABLE task DROP COLUMN IF EXISTS credited_cookies;

-- BR-AUD-03 / BR-HIST-02: nobody changes or deletes these records, not even the backend.
CREATE TRIGGER IF NOT EXISTS audit_record_no_update BEFORE UPDATE ON audit_record FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Audit records cannot be changed';
CREATE TRIGGER IF NOT EXISTS audit_record_no_delete BEFORE DELETE ON audit_record FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Audit records cannot be deleted';
CREATE TRIGGER IF NOT EXISTS task_completion_no_update BEFORE UPDATE ON task_completion FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Completion records cannot be changed';
CREATE TRIGGER IF NOT EXISTS task_completion_no_delete BEFORE DELETE ON task_completion FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Completion records cannot be deleted';
