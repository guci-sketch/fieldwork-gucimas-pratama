-- RUN-AJ AJ-01, shared-target ledger hardening only; no writes to ledger data.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL standard_conforming_strings=on;
SET LOCAL check_function_bodies=on;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='45s';
-- Deliberately STOP by default. Change both placeholders ONLY after independent identity/backup/restore/maintenance verification.
-- For an independently verified disposable restore use the rehearsal pair stated in SHARED_SQL_RUNBOOK.md.
SET LOCAL fieldwork.run_aj_ack = 'NO';
SET LOCAL fieldwork.run_aj_target = 'NO';
DO $aj_gate$
BEGIN
 IF NOT coalesce(
  (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_SHARED_ERP_BACKUP_RESTORE_APPROVED_MAINTENANCE'
    AND current_setting('fieldwork.run_aj_target',true)='hdvrncdhxdlgmnhfzfwu'
    AND current_database()='postgres' AND current_user='postgres')
  OR (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_DISPOSABLE_REHEARSAL_NOT_SHARED'
      AND current_setting('fieldwork.run_aj_target',true)='DISPOSABLE_RESTORE'
      AND current_user='postgres'),false) THEN
   RAISE EXCEPTION 'RUN-AJ STOP: shared target or isolated rehearsal acknowledgement missing';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls))
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))<>3
 OR current_user IN ('anon','authenticated','service_role') THEN
   RAISE EXCEPTION 'RUN-AJ STOP: unsafe owner/API role contract';
 END IF;
END $aj_gate$;
LOCK TABLE public.schema_migrations IN ACCESS EXCLUSIVE MODE;
DO $before$
DECLARE t pg_class%ROWTYPE;
BEGIN
 SELECT * INTO STRICT t FROM pg_class WHERE oid=to_regclass('public.schema_migrations');
 IF t.relowner<>(SELECT oid FROM pg_roles WHERE rolname=current_user) OR t.relkind<>'r'
 OR t.relforcerowsecurity
 OR (SELECT count(*) FROM pg_attribute WHERE attrelid=t.oid AND attnum>0 AND NOT attisdropped)<>2
 OR NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=t.oid AND attname='name' AND atttypid='text'::regtype AND attnum>0 AND NOT attisdropped)
 OR NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=t.oid AND attname='applied_at' AND atttypid='timestamptz'::regtype AND attnum>0 AND NOT attisdropped)
 OR EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=t.oid AND attnum>0 AND NOT attisdropped AND attacl IS NOT NULL)
 OR EXISTS(SELECT 1 FROM pg_policy WHERE polrelid=t.oid)
 OR EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=t.oid AND NOT tgisinternal)
 OR EXISTS(SELECT 1 FROM pg_depend WHERE refclassid='pg_class'::regclass AND refobjid=t.oid AND classid IN ('pg_proc'::regclass,'pg_rewrite'::regclass))
 OR EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='public' AND tablename='schema_migrations')
 OR EXISTS(SELECT 1 FROM aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) a WHERE
   a.grantee NOT IN(t.relowner,'anon'::regrole::oid,'authenticated'::regrole::oid,'service_role'::regrole::oid)
   OR (a.grantee<>t.relowner AND(a.grantor<>t.relowner OR a.is_grantable)))
 OR NOT has_table_privilege(current_user,t.oid,'SELECT') OR NOT has_table_privilege(current_user,t.oid,'INSERT')
 OR NOT has_table_privilege('service_role',t.oid,'SELECT') OR NOT has_table_privilege('service_role',t.oid,'INSERT')
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role' AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'RUN-AJ ledger shape/owner/dependency/privilege drift; review ERP migrator'; END IF;
END $before$;
-- Table ACL revoke prevents non-row operations (e.g. TRUNCATE) that RLS does not govern.
-- Keep owner + existing service_role grants untouched; no policy granting browser access.
REVOKE ALL PRIVILEGES ON TABLE public.schema_migrations FROM PUBLIC, anon, authenticated;
ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
DO $after$
DECLARE t oid:=to_regclass('public.schema_migrations');
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=t AND relrowsecurity AND NOT relforcerowsecurity)
 OR EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated') AND
    (has_table_privilege(r.oid,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') OR has_any_column_privilege(r.oid,t,'SELECT,INSERT,UPDATE,REFERENCES')))
 OR NOT has_table_privilege(current_user,t,'SELECT') OR NOT has_table_privilege(current_user,t,'INSERT')
 OR NOT has_table_privilege('service_role',t,'SELECT') OR NOT has_table_privilege('service_role',t,'INSERT')
 THEN RAISE EXCEPTION 'RUN-AJ ledger postcondition failed; transaction rollback'; END IF;
END $after$;
NOTIFY pgrst,'reload schema';
COMMIT;
