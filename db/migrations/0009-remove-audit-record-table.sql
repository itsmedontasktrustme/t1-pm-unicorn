USE homekeeper;

-- audit_record is replaced by the isolated audit service and the audit table.
-- The audit table is the only audit store; only the audit service accesses it.
DROP TRIGGER IF EXISTS audit_record_no_update;
DROP TRIGGER IF EXISTS audit_record_no_delete;
DROP TABLE IF EXISTS audit_record;
