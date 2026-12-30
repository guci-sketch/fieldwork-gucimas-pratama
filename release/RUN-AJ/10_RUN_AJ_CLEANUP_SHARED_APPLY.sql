-- RUN-AJ bulk QA archive. Owner-run only, AFTER customer-directory shared migration and verified restore.
-- Explicitly verify project ref and maintenance externally. Never replace acknowledgement on an unknown DB.
-- This migration creates only private QA tables/functions and new public RPCs. It does not enroll or mutate business records.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL standard_conforming_strings=on;
SET LOCAL check_function_bodies=on;
SET LOCAL fieldwork.run_aj_ack = 'NO';
SET LOCAL fieldwork.run_aj_target = 'NO';
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
DO $guard$
BEGIN
 IF NOT coalesce(
  (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_SHARED_ERP_BACKUP_RESTORE_APPROVED_MAINTENANCE'
   AND current_setting('fieldwork.run_aj_target',true)='hdvrncdhxdlgmnhfzfwu' AND current_database()='postgres' AND current_user='postgres')
  OR (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_DISPOSABLE_REHEARSAL_NOT_SHARED'
   AND current_setting('fieldwork.run_aj_target',true)='DISPOSABLE_RESTORE' AND current_user='postgres'),false) THEN
   RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: shared target or isolated rehearsal acknowledgement required';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls))
    OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))<>3
    OR EXISTS(SELECT 1 FROM pg_publication WHERE puballtables) THEN
   RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: unsafe browser role or all-tables publication';
 END IF;
 IF to_regnamespace('fieldwork_aj_cleanup_private') IS NOT NULL OR
 EXISTS (SELECT 1 FROM pg_proc x JOIN pg_namespace n ON n.oid=x.pronamespace
         WHERE n.nspname='public' AND x.proname LIKE 'fieldwork_qa_cleanup_%') THEN
   RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: pre-existing objects, inspect rather than overwrite';
 END IF;
 IF to_regclass('fieldwork_run_ai_private.customer_profiles') IS NULL
    OR to_regclass('public.companies') IS NULL OR to_regclass('public.users') IS NULL OR to_regclass('auth.users') IS NULL
    OR to_regclass('public.work_reports') IS NULL OR to_regclass('public.projects') IS NULL
    OR to_regclass('public.documentation_photos') IS NULL OR to_regclass('public.treatment_records') IS NULL
    OR to_regclass('public.risk_events') IS NULL THEN
    RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: required schema missing';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)')
     AND p.prosecdef AND 'search_path=""'=ANY(p.proconfig) AND pg_get_userbyid(p.proowner)=current_user)
    OR NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_k_admin(uuid)')
     AND p.prosecdef AND 'search_path=""'=ANY(p.proconfig)
     AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))='36416d3d44a8644ba7a9cccf39001eeb') THEN
    RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: customer scope or owner baseline mismatch';
 END IF;
 IF (SELECT count(*) FROM pg_attribute a WHERE a.attrelid='public.work_reports'::regclass AND a.attname IN
     ('id','company_id','project_id','executor_id','team_members','status','check_out_at','updated_at') AND a.attnum>0 AND NOT a.attisdropped)<>8
   OR (SELECT count(*) FROM pg_attribute a WHERE a.attrelid='public.users'::regclass AND a.attname IN
     ('id','company_id','name','email','role','is_active','updated_at') AND a.attnum>0 AND NOT a.attisdropped)<>7
   OR (SELECT count(*) FROM pg_attribute a WHERE a.attrelid='auth.users'::regclass AND a.attname IN
     ('id','email','email_confirmed_at') AND a.attnum>0 AND NOT a.attisdropped)<>3
   OR (SELECT count(*) FROM pg_attribute a WHERE a.attrelid='public.projects'::regclass AND a.attname IN
     ('id','company_id','project_name','updated_at','quotation_id') AND a.attnum>0 AND NOT a.attisdropped)<>5
   OR (SELECT count(*) FROM pg_attribute a WHERE a.attrelid='fieldwork_run_ai_private.customer_profiles'::regclass AND a.attname IN
     ('id','company_id','name','archived_at','revision','updated_at','anchor_key') AND a.attnum>0 AND NOT a.attisdropped)<>7 THEN
    RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: schema contract drift';
 END IF;
 IF NOT has_table_privilege(current_user,'auth.users','SELECT') OR NOT has_table_privilege(current_user,'auth.users','UPDATE') THEN
  RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: owner cannot verify/lock Auth identity';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolbypassrls)
    AND EXISTS (SELECT 1 FROM pg_class c WHERE c.oid IN
      ('public.companies'::regclass,'public.users'::regclass,'public.projects'::regclass,'public.work_reports'::regclass,
       'public.documentation_photos'::regclass,'public.treatment_records'::regclass,'public.risk_events'::regclass,
       'fieldwork_run_ai_private.customer_profiles'::regclass)
      AND (pg_get_userbyid(c.relowner)<>current_user OR c.relforcerowsecurity)) THEN
   RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: run only by verified schema owner/bypass RLS migration role';
 END IF;
END $guard$;

CREATE SCHEMA fieldwork_aj_cleanup_private;
REVOKE ALL ON SCHEMA fieldwork_aj_cleanup_private FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE fieldwork_aj_cleanup_private.registry (
 company_id uuid NOT NULL,
 entity_type text NOT NULL CHECK(entity_type IN ('USER','CUSTOMER','REPORT','PROJECT')),
 entity_id uuid NOT NULL,
 run_label text NOT NULL CHECK(length(btrim(run_label)) BETWEEN 1 AND 100),
 evidence_reference text NOT NULL CHECK(length(btrim(evidence_reference)) BETWEEN 1 AND 300),
 enrolled_by text NOT NULL,
 enrolled_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 state text NOT NULL DEFAULT 'ACTIVE' CHECK(state IN ('ACTIVE','ARCHIVED')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 last_applied_fingerprint text,
 PRIMARY KEY(company_id,entity_type,entity_id),
 CHECK((state='ACTIVE') OR last_applied_fingerprint IS NOT NULL)
);
CREATE TABLE fieldwork_aj_cleanup_private.plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('archive','restore')),
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 20),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '5 minutes'),
 applied_at timestamptz,
 receipt jsonb,
 CHECK((receipt IS NULL)=(applied_at IS NULL))
);
CREATE INDEX qa_cleanup_actor_plan_idx ON fieldwork_aj_cleanup_private.plans(company_id,actor_id,created_at);
ALTER TABLE fieldwork_aj_cleanup_private.registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE fieldwork_aj_cleanup_private.plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA fieldwork_aj_cleanup_private FROM PUBLIC,anon,authenticated,service_role;

-- Internal auth gate. Scope locks prevent actor/company mutation while writing or reading a receipt.
-- Mutating callers must take the same customer-directory tenant advisory lock first.
CREATE FUNCTION fieldwork_aj_cleanup_private.require_admin(p_company uuid,p_lock_tenant boolean)
RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE v_actor uuid;
BEGIN
 v_actor:=auth.uid();
 IF v_actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.users u JOIN public.companies c ON c.id=u.company_id JOIN auth.users a ON a.id=u.id AND a.email_confirmed_at IS NOT NULL AND lower(a.email)=lower(u.email)
 WHERE u.id=v_actor AND u.company_id=p_company AND u.is_active AND u.role::text='ADMIN' AND c.status::text IN ('ACTIVE','TRIAL')) THEN
   RAISE EXCEPTION 'QA cleanup access denied' USING ERRCODE='42501';
 END IF;
 IF p_lock_tenant THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(p_company::text,412982));
 END IF;
 PERFORM 1 FROM public.companies c JOIN public.users u ON u.company_id=c.id
 JOIN auth.users a ON a.id=u.id AND a.email_confirmed_at IS NOT NULL AND lower(a.email)=lower(u.email)
 WHERE c.id=p_company AND c.status::text IN ('ACTIVE','TRIAL') AND u.id=v_actor AND u.is_active AND u.role::text='ADMIN'
 FOR SHARE OF c,u,a;
 IF NOT FOUND THEN RAISE EXCEPTION 'QA cleanup access denied' USING ERRCODE='42501'; END IF;
 RETURN v_actor;
END $$;

-- Internal entity snapshot, no business mutation and no sensitive evidence payloads.
-- Only exact IDs from owner-verified registry are passed by public APIs.
-- Reports are terminal only after actual checkout + COMPLETED/REVIEWED (FLAGGED needs review).
CREATE FUNCTION fieldwork_aj_cleanup_private.describe(p_company uuid,p_type text,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE v_name text; v_source text; v_reason text; v_state text; v_deps jsonb:='{}'::jsonb;
 v_related integer:=0; v_open integer:=0; v_bad integer:=0; v_linked text; v_eligible boolean:=true;
BEGIN
 IF p_type='USER' THEN
   SELECT u.name,CASE WHEN u.is_active THEN 'ACTIVE' ELSE 'ARCHIVED' END,
       concat_ws('|',u.id,u.company_id,u.role::text,u.is_active,lower(u.email),u.updated_at),u.role::text
   INTO v_name,v_state,v_source,v_linked FROM public.users u WHERE u.id=p_id AND u.company_id=p_company;
   IF FOUND THEN
     IF v_linked<>'TEKNISI_LAPANGAN' THEN v_reason:='Hanya teknisi QA yang dapat diubah'; END IF;
     IF p_id=auth.uid() THEN v_reason:='Akun sendiri dilindungi'; END IF;
     IF v_state='ARCHIVED' AND NOT EXISTS(SELECT 1 FROM public.users u JOIN auth.users a ON a.id=u.id
       WHERE u.id=p_id AND u.company_id=p_company AND a.email_confirmed_at IS NOT NULL AND lower(a.email)=lower(u.email)) THEN
       v_reason:='Akun Auth tidak terkonfirmasi atau email berbeda; tidak dapat dipulihkan';
     END IF;
     SELECT count(*), count(*) FILTER (WHERE w.check_out_at IS NULL OR w.status::text NOT IN ('COMPLETED','REVIEWED'))
       INTO v_related,v_open FROM public.work_reports w
       WHERE w.company_id=p_company AND (w.executor_id=p_id OR w.team_members @> jsonb_build_array(jsonb_build_object('id',p_id::text)));
     SELECT count(*) INTO v_bad FROM public.work_reports w WHERE w.company_id=p_company
       AND (w.check_out_at IS NULL OR w.status::text NOT IN ('COMPLETED','REVIEWED'))
       AND jsonb_typeof(w.team_members) IS DISTINCT FROM 'array';
     IF EXISTS(SELECT 1 FROM public.work_reports w WHERE w.company_id<>p_company AND
       (w.executor_id=p_id OR w.team_members @> jsonb_build_array(jsonb_build_object('id',p_id::text)))) THEN v_bad:=v_bad+1; END IF;
     v_deps:=jsonb_build_object('reports',v_related,'openReports',v_open,'unverifiedResponsibilities',v_bad);
     IF v_open>0 OR v_bad>0 THEN v_reason:='Tanggung jawab kerja terbuka atau tim belum dapat diverifikasi'; END IF;
   END IF;
 ELSIF p_type='CUSTOMER' THEN
   SELECT p.name,CASE WHEN p.archived_at IS NULL THEN 'ACTIVE' ELSE 'ARCHIVED' END,
       concat_ws('|',p.id,p.company_id,p.anchor_key,p.revision,p.archived_at,p.updated_at)
       INTO v_name,v_state,v_source FROM fieldwork_run_ai_private.customer_profiles p WHERE p.id=p_id AND p.company_id=p_company;
   v_deps:=jsonb_build_object('directoryOnly',1);
 ELSIF p_type='REPORT' THEN
   SELECT p.project_name || ' • Laporan',concat_ws('|',w.id,w.company_id,w.project_id,w.status::text,w.check_out_at,w.updated_at),
       CASE WHEN w.check_out_at IS NOT NULL AND w.status::text IN ('COMPLETED','REVIEWED') THEN NULL ELSE 'Laporan belum checkout atau belum ditinjau' END
       INTO v_name,v_source,v_reason
     FROM public.work_reports w JOIN public.projects p ON p.id=w.project_id AND p.company_id=w.company_id
     WHERE w.id=p_id AND w.company_id=p_company;
   IF FOUND THEN
     v_deps:=jsonb_build_object(
       'photos',(SELECT count(*) FROM public.documentation_photos d WHERE d.work_report_id=p_id),
       'treatment',(SELECT count(*) FROM public.treatment_records t WHERE t.work_report_id=p_id),
       'riskEvents',(SELECT count(*) FROM public.risk_events r WHERE r.work_report_id=p_id));
   END IF;
 ELSIF p_type='PROJECT' THEN
   SELECT p.project_name,concat_ws('|',p.id,p.company_id,p.updated_at,p.quotation_id)
     INTO v_name,v_source FROM public.projects p WHERE p.id=p_id AND p.company_id=p_company;
   IF FOUND THEN
     SELECT count(*), count(*) FILTER (WHERE w.company_id<>p_company OR w.check_out_at IS NULL OR w.status::text NOT IN ('COMPLETED','REVIEWED')
       OR NOT EXISTS(SELECT 1 FROM fieldwork_aj_cleanup_private.registry q WHERE q.company_id=p_company AND q.entity_type='REPORT' AND q.entity_id=w.id)),
       string_agg(concat_ws('|',w.id,w.company_id,w.status::text,w.check_out_at,w.updated_at),',' ORDER BY w.id)
       INTO v_related,v_bad,v_linked FROM public.work_reports w WHERE w.project_id=p_id;
     v_deps:=jsonb_build_object('reports',v_related,'unverifiedOrOpenReports',v_bad);
     IF v_related=0 OR v_bad>0 THEN v_reason:='Proyek belum memiliki seluruh laporan QA terverifikasi dan terminal'; END IF;
     v_source:=concat_ws('|',v_source,v_linked);
   END IF;
 ELSE
   RAISE EXCEPTION 'Invalid QA entity type' USING ERRCODE='22023';
 END IF;
 IF v_source IS NULL THEN v_reason:='Data sumber tidak ditemukan atau bukan perusahaan ini'; v_name:='Data sumber tidak tersedia'; END IF;
 IF v_reason IS NOT NULL THEN v_eligible:=false; END IF;
 RETURN jsonb_build_object('label',v_name,'eligible',v_eligible,
     'actualState',v_state,'reason',v_reason,'dependencies',v_deps,
     'fingerprint',CASE WHEN v_source IS NULL THEN NULL ELSE md5(v_source||'|'||v_deps::text) END);
END $$;

CREATE FUNCTION fieldwork_aj_cleanup_private.row_snapshot(p_row fieldwork_aj_cleanup_private.registry)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s jsonb; v_reason text;
BEGIN
 s:=fieldwork_aj_cleanup_private.describe(p_row.company_id,p_row.entity_type,p_row.entity_id);
 v_reason:=s->>'reason';
 -- Removing an overlay is safe even if ERP has reopened the terminal record.
 IF p_row.state='ARCHIVED' AND p_row.entity_type IN ('REPORT','PROJECT') AND s->>'fingerprint' IS NOT NULL THEN v_reason:=NULL; END IF;
 IF v_reason IS NULL AND p_row.entity_type IN ('USER','CUSTOMER') AND s->>'actualState' IS DISTINCT FROM p_row.state THEN
   v_reason:='Status sumber berbeda dari registri; perlu verifikasi pemilik';
 END IF;
 IF v_reason IS NULL AND p_row.state='ARCHIVED' AND p_row.entity_type IN ('USER','CUSTOMER')
      AND p_row.last_applied_fingerprint IS DISTINCT FROM s->>'fingerprint' THEN
   v_reason:='Data sumber berubah sejak cleanup; perlu verifikasi pemilik';
 END IF;
 RETURN s || jsonb_build_object('eligible',v_reason IS NULL,'reason',v_reason,
       'entityType',p_row.entity_type,'entityId',p_row.entity_id,'state',p_row.state,
       'revision',p_row.revision,'runLabel',p_row.run_label);
END $$;

-- Owner-only enrollment. Never callable by browser roles; requires exact ID and manually checked provenance.
CREATE FUNCTION fieldwork_aj_cleanup_private.enroll(p_company uuid,p_type text,p_id uuid,p_run text,p_evidence text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=p_company AND c.status::text IN ('ACTIVE','TRIAL')) THEN
   RAISE EXCEPTION 'Invalid target company';
 END IF;
 IF p_type IS NULL OR p_type NOT IN ('USER','CUSTOMER','REPORT','PROJECT') OR p_company IS NULL OR p_id IS NULL OR
   p_run IS NULL OR p_evidence IS NULL OR length(btrim(p_run)) NOT BETWEEN 1 AND 100 OR length(btrim(p_evidence)) NOT BETWEEN 1 AND 300 THEN
   RAISE EXCEPTION 'Invalid QA manifest record';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_company::text,412982));
 s:=fieldwork_aj_cleanup_private.describe(p_company,p_type,p_id);
 IF s->>'fingerprint' IS NULL OR (p_type IN ('USER','CUSTOMER') AND s->>'actualState' IS DISTINCT FROM 'ACTIVE')
   OR (p_type='USER' AND NOT EXISTS(SELECT 1 FROM public.users u WHERE u.id=p_id AND u.company_id=p_company AND u.role::text='TEKNISI_LAPANGAN' AND u.is_active)) THEN
   RAISE EXCEPTION 'QA manifest references unsupported/missing/out-of-scope/nonactive record';
 END IF;
 INSERT INTO fieldwork_aj_cleanup_private.registry(company_id,entity_type,entity_id,run_label,evidence_reference,enrolled_by)
 VALUES(p_company,p_type,p_id,btrim(p_run),btrim(p_evidence),current_user);
END $$;

-- Effective hidden ids for Fieldwork ADMIN read lists; ERP, source rows, history/detail and technician reads unchanged.
-- Recheck live terminal shape; if ERP adds a new or unverified report, project and implicit report overlay reappear.
CREATE FUNCTION fieldwork_aj_cleanup_private.hidden(p_company uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE report_ids uuid[]; project_ids uuid[];
BEGIN
 SELECT coalesce(array_agg(project_id ORDER BY project_id),ARRAY[]::uuid[]) INTO project_ids FROM (
   SELECT p.id AS project_id FROM public.projects p JOIN fieldwork_aj_cleanup_private.registry r
   ON r.company_id=p.company_id AND r.entity_type='PROJECT' AND r.entity_id=p.id AND r.state='ARCHIVED'
   WHERE p.company_id=p_company
   AND EXISTS(SELECT 1 FROM public.work_reports w WHERE w.project_id=p.id AND w.company_id=p_company)
   AND NOT EXISTS(SELECT 1 FROM public.work_reports w WHERE w.project_id=p.id
       AND (w.company_id<>p_company OR w.check_out_at IS NULL OR w.status::text NOT IN ('COMPLETED','REVIEWED')
       OR NOT EXISTS(SELECT 1 FROM fieldwork_aj_cleanup_private.registry q WHERE q.company_id=p_company AND q.entity_type='REPORT' AND q.entity_id=w.id)))
   LIMIT 101
 ) q;
 SELECT coalesce(array_agg(report_id ORDER BY report_id),ARRAY[]::uuid[]) INTO report_ids FROM (
   SELECT w.id AS report_id FROM public.work_reports w JOIN public.projects p ON p.id=w.project_id AND p.company_id=w.company_id
   JOIN fieldwork_aj_cleanup_private.registry r ON r.company_id=w.company_id AND r.entity_type='REPORT' AND r.entity_id=w.id
   WHERE w.company_id=p_company AND w.check_out_at IS NOT NULL AND w.status::text IN ('COMPLETED','REVIEWED')
       AND (r.state='ARCHIVED' OR w.project_id=ANY(project_ids)) LIMIT 101
 ) q;
 IF cardinality(report_ids)>100 OR cardinality(project_ids)>100 THEN
   RAISE EXCEPTION 'QA cleanup archive exceeds safe list limit; restore items or contact owner' USING ERRCODE='54000';
 END IF;
 RETURN jsonb_build_object('report_ids',report_ids,'project_ids',project_ids);
END $$;

CREATE FUNCTION public.fieldwork_qa_cleanup_hidden(p_company uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='3s' AS $$
BEGIN
 PERFORM fieldwork_aj_cleanup_private.require_admin(p_company,false);
 RETURN fieldwork_aj_cleanup_private.hidden(p_company);
END $$;

CREATE FUNCTION public.fieldwork_qa_cleanup_list(p_company uuid,p_state text,p_type text,p_offset integer,p_limit integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='3s' AS $$
DECLARE v_total bigint; v_items jsonb;
BEGIN
 PERFORM fieldwork_aj_cleanup_private.require_admin(p_company,false);
 IF p_state IS NULL OR p_state NOT IN ('ACTIVE','ARCHIVED') OR p_type IS NULL OR
    p_type NOT IN ('ALL','USER','CUSTOMER','REPORT','PROJECT') OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Invalid QA filter' USING ERRCODE='22023'; END IF;
 SELECT count(*) INTO v_total FROM fieldwork_aj_cleanup_private.registry r
 WHERE r.company_id=p_company AND r.state=p_state AND (p_type='ALL' OR r.entity_type=p_type);
 SELECT coalesce(jsonb_agg(fieldwork_aj_cleanup_private.row_snapshot(r.row_value)-'fingerprint' ORDER BY r.enrolled_at,r.entity_type,r.entity_id),'[]'::jsonb)
 INTO v_items FROM (SELECT q AS row_value,q.enrolled_at,q.entity_type,q.entity_id FROM fieldwork_aj_cleanup_private.registry q
   WHERE q.company_id=p_company AND q.state=p_state AND (p_type='ALL' OR q.entity_type=p_type)
   ORDER BY q.enrolled_at,q.entity_type,q.entity_id OFFSET p_offset LIMIT p_limit) r;
 RETURN jsonb_build_object('items',v_items,'total',v_total);
END $$;

-- Preview creates an expiring private plan, but never modifies source/business records.
CREATE FUNCTION public.fieldwork_qa_cleanup_preview(p_company uuid,p_action text,p_selection jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='3s' AS $$
DECLARE v_actor uuid; x jsonb; r fieldwork_aj_cleanup_private.registry%ROWTYPE; s jsonb;
 v_items jsonb:='[]'::jsonb; v_summary jsonb:='[]'::jsonb; token uuid; expires timestamptz;
BEGIN
 v_actor:=fieldwork_aj_cleanup_private.require_admin(p_company,true);
 IF p_action IS NULL OR p_action NOT IN ('archive','restore') OR jsonb_typeof(p_selection) IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'Invalid cleanup selection' USING ERRCODE='22023';
 END IF;
 IF jsonb_array_length(p_selection) NOT BETWEEN 1 AND 20 OR octet_length(p_selection::text)>6400 THEN
   RAISE EXCEPTION 'Select between one and twenty QA records' USING ERRCODE='22023';
 END IF;
 IF (SELECT count(DISTINCT (j->>'entityType',j->>'entityId')) FROM jsonb_array_elements(p_selection) j)<>jsonb_array_length(p_selection) THEN
   RAISE EXCEPTION 'Duplicate cleanup selection' USING ERRCODE='22023';
 END IF;
 -- Rate bound outstanding preview attempts; no automatic deletion of audit history.
 IF (SELECT count(*) FROM fieldwork_aj_cleanup_private.plans q WHERE q.company_id=p_company AND q.actor_id=v_actor
     AND q.created_at>clock_timestamp()-interval '60 seconds')>=10 THEN RAISE EXCEPTION 'Too many previews; retry later' USING ERRCODE='54000'; END IF;
 FOR x IN SELECT j FROM jsonb_array_elements(p_selection) j LOOP
   IF jsonb_typeof(x) IS DISTINCT FROM 'object' OR x->>'entityType' IS NULL OR x->>'entityId' IS NULL
      OR x->>'revision' IS NULL OR x->>'revision' !~ '^[1-9][0-9]{0,8}$' THEN
      RAISE EXCEPTION 'Invalid selected record' USING ERRCODE='22023';
   END IF;
   SELECT * INTO r FROM fieldwork_aj_cleanup_private.registry q
      WHERE q.company_id=p_company AND q.entity_type=x->>'entityType' AND q.entity_id=(x->>'entityId')::uuid
      AND q.revision=(x->>'revision')::integer AND q.state=CASE WHEN p_action='archive' THEN 'ACTIVE' ELSE 'ARCHIVED' END;
   IF NOT FOUND THEN RAISE EXCEPTION 'QA record unavailable or changed' USING ERRCODE='40001'; END IF;
   s:=fieldwork_aj_cleanup_private.row_snapshot(r);
   IF s->'eligible' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'QA selection blocked; refresh list' USING ERRCODE='55000'; END IF;
   v_items:=v_items || jsonb_build_array(jsonb_build_object('entityType',r.entity_type,'entityId',r.entity_id,'revision',r.revision,'fingerprint',s->>'fingerprint'));
   v_summary:=v_summary || jsonb_build_array(s-'fingerprint');
 END LOOP;
 INSERT INTO fieldwork_aj_cleanup_private.plans(company_id,actor_id,action,items) VALUES(p_company,v_actor,p_action,v_items)
   RETURNING id,expires_at INTO token,expires;
 RETURN jsonb_build_object('token',token,'expiresAt',expires,'items',v_summary,'action',p_action);
END $$;

-- Atomic all-or-nothing execution. Same token returns original committed receipt; stale plans fail.
-- User/account mutation is deliberately scoped to enrolled technicians; no auth.users/storage/global deletes.
CREATE FUNCTION public.fieldwork_qa_cleanup_apply(p_company uuid,p_token uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='3s' AS $$
DECLARE v_actor uuid; q fieldwork_aj_cleanup_private.plans%ROWTYPE; r fieldwork_aj_cleanup_private.registry%ROWTYPE;
 x jsonb; s jsonb; v_result jsonb:='[]'::jsonb; v_receipt jsonb; v_profile_revision integer; v_fingerprint text;
BEGIN
 v_actor:=fieldwork_aj_cleanup_private.require_admin(p_company,true);
 SELECT * INTO q FROM fieldwork_aj_cleanup_private.plans t WHERE t.id=p_token AND t.company_id=p_company AND t.actor_id=v_actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QA cleanup plan unavailable' USING ERRCODE='42501'; END IF;
 IF q.receipt IS NOT NULL THEN RETURN q.receipt; END IF;
 IF q.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'QA cleanup preview expired' USING ERRCODE='40001'; END IF;
 -- Short table lock only when needed to serialize dependency/assignment writes. Timeout => atomic rollback.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(q.items) j WHERE j->>'entityType' IN ('USER','REPORT','PROJECT')) THEN
   LOCK TABLE public.work_reports IN SHARE ROW EXCLUSIVE MODE;
 END IF;
 -- Lock concrete source rows, then validate the entire batch before business changes.
 FOR x IN SELECT j FROM jsonb_array_elements(q.items) j ORDER BY j->>'entityType',j->>'entityId' LOOP
   SELECT * INTO r FROM fieldwork_aj_cleanup_private.registry t WHERE t.company_id=p_company
     AND t.entity_type=x->>'entityType' AND t.entity_id=(x->>'entityId')::uuid FOR UPDATE;
   IF NOT FOUND OR r.revision<>(x->>'revision')::integer OR
     r.state IS DISTINCT FROM (CASE WHEN q.action='archive' THEN 'ACTIVE' ELSE 'ARCHIVED' END) THEN
     RAISE EXCEPTION 'QA selection has changed' USING ERRCODE='40001';
   END IF;
   IF r.entity_type='USER' THEN
     PERFORM 1 FROM public.users u WHERE u.id=r.entity_id AND u.company_id=p_company AND u.role::text='TEKNISI_LAPANGAN' AND u.id<>v_actor FOR UPDATE;
   ELSIF r.entity_type='CUSTOMER' THEN
     PERFORM 1 FROM fieldwork_run_ai_private.customer_profiles c WHERE c.id=r.entity_id AND c.company_id=p_company FOR UPDATE;
   ELSIF r.entity_type='PROJECT' THEN
     PERFORM 1 FROM public.projects p WHERE p.id=r.entity_id AND p.company_id=p_company FOR SHARE;
   ELSIF r.entity_type='REPORT' THEN
     PERFORM 1 FROM public.work_reports w JOIN public.projects p ON p.id=w.project_id AND p.company_id=w.company_id
       WHERE w.id=r.entity_id AND w.company_id=p_company FOR SHARE OF p,w;
   END IF;
   IF NOT FOUND THEN RAISE EXCEPTION 'QA source unavailable' USING ERRCODE='40001'; END IF;
   IF r.entity_type='USER' AND q.action='restore' THEN
     PERFORM 1 FROM public.users u JOIN auth.users a ON a.id=u.id
       WHERE u.id=r.entity_id AND u.company_id=p_company AND a.email_confirmed_at IS NOT NULL AND lower(a.email)=lower(u.email) FOR SHARE OF a;
     IF NOT FOUND THEN RAISE EXCEPTION 'QA Auth identity not confirmed' USING ERRCODE='55000'; END IF;
   END IF;
   s:=fieldwork_aj_cleanup_private.row_snapshot(r);
   IF s->'eligible' IS DISTINCT FROM 'true'::jsonb OR s->>'fingerprint' IS DISTINCT FROM x->>'fingerprint' THEN
     RAISE EXCEPTION 'QA dependencies or source changed; preview again' USING ERRCODE='40001';
   END IF;
 END LOOP;
 IF q.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'QA cleanup preview expired' USING ERRCODE='40001'; END IF;
 FOR x IN SELECT j FROM jsonb_array_elements(q.items) j ORDER BY j->>'entityType',j->>'entityId' LOOP
   SELECT * INTO STRICT r FROM fieldwork_aj_cleanup_private.registry t WHERE t.company_id=p_company
     AND t.entity_type=x->>'entityType' AND t.entity_id=(x->>'entityId')::uuid;
   IF r.entity_type='USER' THEN
     UPDATE public.users u SET is_active=(q.action='restore'),updated_at=clock_timestamp()
       WHERE u.id=r.entity_id AND u.company_id=p_company AND u.role::text='TEKNISI_LAPANGAN' AND u.id<>v_actor AND u.is_active=(q.action='archive')
       AND (q.action='archive' OR EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u.id AND a.email_confirmed_at IS NOT NULL AND lower(a.email)=lower(u.email)));
     IF NOT FOUND THEN RAISE EXCEPTION 'QA technician changed' USING ERRCODE='40001'; END IF;
   ELSIF r.entity_type='CUSTOMER' THEN
     SELECT revision INTO STRICT v_profile_revision FROM fieldwork_run_ai_private.customer_profiles c WHERE c.company_id=p_company AND c.id=r.entity_id;
     PERFORM public.fieldwork_customer_directory_mutate(p_company,q.action,r.entity_id,v_profile_revision,'{}'::jsonb);
   END IF;
   -- REPORT/PROJECT source data is immutable here. Only Fieldwork admin list overlay changes.
   v_fingerprint:=fieldwork_aj_cleanup_private.describe(p_company,r.entity_type,r.entity_id)->>'fingerprint';
   IF v_fingerprint IS NULL THEN RAISE EXCEPTION 'QA source unexpectedly missing'; END IF;
   UPDATE fieldwork_aj_cleanup_private.registry SET
     state=CASE WHEN q.action='archive' THEN 'ARCHIVED' ELSE 'ACTIVE' END,
     revision=revision+1,last_applied_fingerprint=v_fingerprint
     WHERE company_id=p_company AND entity_type=r.entity_type AND entity_id=r.entity_id;
   v_result:=v_result || jsonb_build_array(jsonb_build_object('entityType',r.entity_type,'entityId',r.entity_id,'state',
          CASE WHEN q.action='archive' THEN 'ARCHIVED' ELSE 'ACTIVE' END));
 END LOOP;
 -- Reject oversize filter manifests before committing; no data or audit transition if too many.
 PERFORM fieldwork_aj_cleanup_private.hidden(p_company);
 v_receipt:=jsonb_build_object('token',q.id,'action',q.action,'items',v_result,'appliedAt',clock_timestamp());
 UPDATE fieldwork_aj_cleanup_private.plans SET applied_at=clock_timestamp(),receipt=v_receipt WHERE id=q.id;
 RETURN v_receipt;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA fieldwork_aj_cleanup_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.fieldwork_qa_cleanup_hidden(uuid),public.fieldwork_qa_cleanup_list(uuid,text,text,integer,integer),
 public.fieldwork_qa_cleanup_preview(uuid,text,jsonb),public.fieldwork_qa_cleanup_apply(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.fieldwork_qa_cleanup_hidden(uuid),public.fieldwork_qa_cleanup_list(uuid,text,text,integer,integer),
 public.fieldwork_qa_cleanup_preview(uuid,text,jsonb),public.fieldwork_qa_cleanup_apply(uuid,uuid) TO authenticated;
-- No grants to anon, service-role, or PUBLIC; schema and tables remain inaccessible via Data API.
DO $after$
BEGIN
 IF (SELECT count(*) FROM pg_class c WHERE c.relnamespace=to_regnamespace('fieldwork_aj_cleanup_private') AND c.relkind='r' AND c.relrowsecurity)<>2
 OR EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN pg_roles r WHERE n.nspname='fieldwork_aj_cleanup_private'
   AND r.rolname IN ('anon','authenticated','service_role')
   AND (has_schema_privilege(r.oid,n.oid,'USAGE') OR has_schema_privilege(r.oid,n.oid,'CREATE')))
 OR EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
   WHERE n.nspname='fieldwork_aj_cleanup_private' AND a.grantee<>n.nspowner)
 OR EXISTS(SELECT 1 FROM pg_class c CROSS JOIN pg_roles r WHERE c.relnamespace=to_regnamespace('fieldwork_aj_cleanup_private') AND c.relkind='r'
   AND r.rolname IN ('anon','authenticated','service_role')
   AND (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') OR
      has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
 OR EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
   WHERE c.relnamespace=to_regnamespace('fieldwork_aj_cleanup_private') AND c.relkind='r' AND a.grantee<>c.relowner)
 OR EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN pg_roles r WHERE p.pronamespace=to_regnamespace('fieldwork_aj_cleanup_private')
   AND r.rolname IN ('anon','authenticated','service_role') AND has_function_privilege(r.oid,p.oid,'EXECUTE'))
 OR EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
   WHERE p.pronamespace=to_regnamespace('fieldwork_aj_cleanup_private') AND a.grantee<>p.proowner)
 OR (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname LIKE 'fieldwork_qa_cleanup_%' AND p.prosecdef
      AND 'search_path=""'=ANY(p.proconfig) AND has_function_privilege('authenticated',p.oid,'EXECUTE')
      AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')
      AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
          WHERE a.grantee NOT IN (p.proowner,'authenticated'::regrole::oid) OR (a.grantee<>p.proowner AND a.is_grantable)))<>4
 OR EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='fieldwork_aj_cleanup_private') THEN
   RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: private ACL/RLS/RPC/publication postcondition failed';
 END IF;
END $after$;
COMMIT;
