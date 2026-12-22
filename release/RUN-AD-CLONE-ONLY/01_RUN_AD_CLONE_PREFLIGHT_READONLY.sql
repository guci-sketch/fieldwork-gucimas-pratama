-- RUN-AD / AD-02 + AD-04 - 22 Dec 2026.
-- OWNER ONLY, ISOLATED DUMMY SUPABASE CLONE ONLY. Never the shared ERP project.
-- Read-only evidence, not an APPLY migration. Returns hashes/counts only, no row data.
-- After checking the project REF against your isolated dummy clone inventory,
-- replace precisely NO with I_CONFIRM_ISOLATED_DUMMY_CLONE (manual acknowledgement).
BEGIN TRANSACTION READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
SET LOCAL fieldwork.run_ad_clone_confirm = 'NO';

DO $preflight$
DECLARE x record; obj oid;
BEGIN
  IF current_setting('fieldwork.run_ad_clone_confirm', true)
       IS DISTINCT FROM 'I_CONFIRM_ISOLATED_DUMMY_CLONE'
    THEN RAISE EXCEPTION 'RUN-AD CLONE ONLY: explicit clone acknowledgement missing'; END IF;
  IF current_user IN ('anon','authenticated','service_role')
    THEN RAISE EXCEPTION 'RUN-AD owner connection required'; END IF;
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')) <> 3
    THEN RAISE EXCEPTION 'RUN-AD expected API roles missing'; END IF;

  FOR x IN SELECT * FROM (VALUES
    ('public.users','id','uuid'),
    ('public.users','company_id','uuid'),
    ('public.users','role',NULL),
    ('public.users','is_active','boolean'),
    ('public.work_reports','id','uuid'),
    ('public.work_reports','company_id','uuid'),
    ('public.work_reports','project_id','uuid'),
    ('public.work_reports','executor_id','uuid'),
    ('public.work_reports','status',NULL),
    ('public.work_reports','team_members','jsonb'),
    ('public.work_reports','check_in_at','timestamp with time zone'),
    ('public.work_reports','check_out_at','timestamp with time zone'),
    ('public.work_reports','updated_at','timestamp with time zone'),
    ('public.projects','id','uuid'),
    ('public.projects','company_id','uuid'),
    ('public.treatment_records','work_report_id','uuid'),
    ('public.documentation_photos','work_report_id','uuid'),
    ('public.risk_events','work_report_id','uuid')
  ) e(relation_name, column_name, expected_type) LOOP
    obj := to_regclass(x.relation_name);
    IF obj IS NULL OR NOT EXISTS (
      SELECT 1 FROM pg_attribute a
      WHERE a.attrelid=obj AND a.attname=x.column_name AND a.attnum>0 AND NOT a.attisdropped
        AND (x.expected_type IS NULL OR format_type(a.atttypid,NULL)=x.expected_type)
    ) THEN RAISE EXCEPTION 'RUN-AD schema drift: %.%', x.relation_name,x.column_name; END IF;
  END LOOP;
END;
$preflight$;

WITH anchors(signature, expected_hash, anchor_kind) AS (
  VALUES
    ('public.fieldwork_commit_attendance(uuid,text,jsonb)','f08d03cc5bb644f618975f54b6721391','RUN-X V2'),
    ('public.fieldwork_k_guard_child()','2a198e4e3fe0e8f23e68345880b9c320','RUN-T V3'),
    ('public.fieldwork_k_guard_report()','666ff6833038baaf5a40482c3c115566','RUN-K'),
    ('public.fieldwork_k_lock_child(uuid)','d1b72c15d43b366915f413b69495a69c','RUN-Z inventory'),
    ('public.fieldwork_k_technician(uuid,uuid,jsonb)','38ceb42140340cf0dc65b04c448457e3','RUN-Z inventory'),
    ('public.fieldwork_k_report_scope(uuid,text)','119212180b0c5393052688f1edc96a1e','RUN-Z inventory'),
    ('public.fieldwork_assignment_read_allowed(uuid,uuid,jsonb)','947ff0e5a0657bfa2194e2a5cad6b4dd','RUN-Z inventory'),
    ('public.fieldwork_guard_report_assignment()','af81b27757510245baa1fd9a6692e883','Stage-G'),
    ('public.fieldwork_claim_task(uuid)','410918b60b3b0d9fa16249fe40dcb3e4','RUN-Z inventory'),
    ('public.fieldwork_read_pic_feedback(uuid)','3e6760ce581b9bbe09fba2a89815bab0','RUN-R V2'),
    ('public.fieldwork_ab_can_manage_user(uuid)','6f91057092a59441a026a98d705ab69c','RUN-AB clone source'),
    ('public.admin_set_user_active(uuid,boolean)','69403ac0f4fbf44eabfdffda7ebdeb0a','RUN-AB clone source'),
    ('public.process_status_approval(uuid,text,text)','eddb7cf547e83386313ba8067b9f60a0','RUN-AB clone source'),
    ('public.admin_delete_company_user(uuid)','b08b09d13ec5f5bba3f63eb8ceefda4c','RUN-AB clone source')
), function_inventory AS (
  SELECT a.signature,a.anchor_kind,a.expected_hash,p.oid IS NOT NULL AS object_exists,
    md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) AS actual_hash,
    p.prosecdef AS security_definer,
    coalesce('search_path=""'=ANY(p.proconfig),false) AS empty_pinned_search_path,
    has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
    has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
    has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
  FROM anchors a LEFT JOIN pg_proc p ON p.oid=to_regprocedure(a.signature)
), tracked_relations(relation_name) AS (
  VALUES ('public.work_reports'),('public.projects'),('public.treatment_records'),
         ('public.documentation_photos'),('public.risk_events'),('public.users'),
         ('fieldwork_run_r_private.pic_feedback')
), table_inventory AS (
  SELECT r.relation_name,c.oid IS NOT NULL AS object_exists,c.relrowsecurity AS rls_enabled,
    coalesce((SELECT count(*) FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal
                       AND t.tgenabled IN ('O','A') AND (t.tgtype::integer & 8)<>0),0) AS user_delete_trigger_count,
    coalesce((SELECT count(*) FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal
                       AND t.tgenabled IN ('O','A') AND (t.tgtype::integer & 4)<>0),0) AS user_insert_trigger_count,
    coalesce((SELECT count(*) FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal
                       AND t.tgenabled IN ('O','A') AND (t.tgtype::integer & 16)<>0),0) AS user_update_trigger_count,
    has_table_privilege('authenticated',c.oid,'DELETE') AS authenticated_delete_grant,
    has_table_privilege('service_role',c.oid,'UPDATE') AS service_update_grant
  FROM tracked_relations r LEFT JOIN pg_class c ON c.oid=to_regclass(r.relation_name)
), relevant_work AS (
  -- Open responsibility includes FLAGGED without checkout until Admin review.
  SELECT w.id,w.company_id,w.executor_id,w.status::text AS status,w.team_members,
         w.check_in_at,w.check_out_at
  FROM public.work_reports w
  WHERE w.status::text IN ('DRAFT','READY','WORKING')
    OR (w.status::text='FLAGGED' AND w.check_out_at IS NULL)
), owner_coverage AS (
  SELECT count(*) AS open_responsibility_reports,
    count(*) FILTER (WHERE w.status='WORKING') AS working_reports,
    count(*) FILTER (WHERE w.status='FLAGGED') AS unresolved_field_issue_reports,
    count(*) FILTER (WHERE w.executor_id IS NULL) AS unassigned_open_reports,
    count(*) FILTER (WHERE w.status='WORKING' AND w.executor_id IS NULL) AS working_without_owner,
    count(*) FILTER (WHERE w.executor_id IS NOT NULL AND (u.id IS NULL OR u.company_id IS DISTINCT FROM w.company_id)) AS missing_or_wrong_tenant_owner,
    count(*) FILTER (WHERE u.id IS NOT NULL AND u.company_id=w.company_id AND u.role::text='TEKNISI_LAPANGAN' AND NOT u.is_active) AS inactive_technician_owner_open,
    count(*) FILTER (WHERE u.id IS NOT NULL AND u.company_id=w.company_id AND u.role::text='TEKNISI_LAPANGAN' AND u.is_active) AS active_technician_owner_open,
    count(*) FILTER (WHERE w.status='WORKING' AND w.executor_id IS NOT NULL
      AND (u.id IS NULL OR u.company_id IS DISTINCT FROM w.company_id OR u.role::text<>'TEKNISI_LAPANGAN' OR NOT u.is_active)) AS working_invalid_or_inactive_owner,
    count(*) FILTER (WHERE jsonb_typeof(w.team_members) IS DISTINCT FROM 'array') AS malformed_team_reports
  FROM relevant_work w LEFT JOIN public.users u ON u.id=w.executor_id
), team_entries AS (
  SELECT w.id AS report_id,w.company_id,w.status,m.entry
  FROM relevant_work w
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(w.team_members)='array' THEN w.team_members ELSE '[]'::jsonb END
  ) AS m(entry)
), team_coverage AS (
  SELECT count(*) FILTER (WHERE jsonb_typeof(t.entry) IS DISTINCT FROM 'object') AS malformed_team_entries,
    count(*) FILTER (WHERE t.entry->>'isManual'='true') AS manual_name_entries,
    count(*) FILTER (WHERE jsonb_typeof(t.entry)='object' AND coalesce(t.entry->>'isManual','false')='false') AS linked_team_entries,
    count(*) FILTER (WHERE jsonb_typeof(t.entry)='object' AND coalesce(t.entry->>'isManual','false')='false'
       AND (u.id IS NULL OR u.company_id IS DISTINCT FROM t.company_id OR u.role::text<>'TEKNISI_LAPANGAN')) AS missing_or_invalid_linked_members,
    count(*) FILTER (WHERE jsonb_typeof(t.entry)='object' AND coalesce(t.entry->>'isManual','false')='false'
       AND u.id IS NOT NULL AND u.company_id=t.company_id AND u.role::text='TEKNISI_LAPANGAN' AND NOT u.is_active) AS inactive_linked_technician_entries,
    count(*) FILTER (WHERE jsonb_typeof(t.entry)='object' AND coalesce(t.entry->>'isManual','false') NOT IN ('false','true')) AS ambiguous_manual_flag_entries
  FROM team_entries t LEFT JOIN public.users u ON u.id::text=t.entry->>'id'
)
SELECT jsonb_build_object(
   'mode','CLONE_READONLY_ONLY_NOT_RUNTIME_PROOF',
   'observer', 'owner_aggregate',
   'functions',(SELECT jsonb_agg(to_jsonb(f)||jsonb_build_object('hash_matches',f.actual_hash IS NOT DISTINCT FROM f.expected_hash) ORDER BY f.signature) FROM function_inventory f),
   'mutation_inventory',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.relation_name) FROM table_inventory r),
   'api_bypass_rls',(SELECT jsonb_object_agg(rolname,rolsuper OR rolbypassrls) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')),
   'responsibility_counts',(SELECT to_jsonb(o) FROM owner_coverage o),
   'linked_team_counts',(SELECT to_jsonb(t) FROM team_coverage t),
   'checks_required','AB clone baseline + all mutation path audit + concurrent two-session authenticated regression; not a PASS'
) AS run_ad_clone_preflight;
COMMIT;
