USE homekeeper;

-- Canonical schema when migrations are run from the audit service project.
CREATE TABLE IF NOT EXISTS audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(255) NOT NULL,
  session_id VARCHAR(64) NULL,
  component VARCHAR(255) NOT NULL,
  action VARCHAR(255) NOT NULL,
  source VARCHAR(80) NULL,
  request_id VARCHAR(100) NULL,
  method VARCHAR(16) NULL,
  request_path TEXT NULL,
  details JSON NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(512) NULL,
  create_dt TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY audit_user_created (user_id, create_dt),
  KEY audit_component_action (component, action, create_dt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

DELIMITER //
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Audit records cannot be changed'//
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Audit records cannot be deleted'//
DELIMITER ;
