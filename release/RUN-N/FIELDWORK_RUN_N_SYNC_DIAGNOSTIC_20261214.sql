-- RUN-N: read-only staging diagnostic. Execute the ENTIRE file together.
-- No INSERT/UPDATE/DELETE/DDL or grants. SET LOCAL role/JWT simulation is
-- confined to this transaction, which always ends in ROLLBACK.
-- Run in the SAME dummy Supabase project where RUN-G/K/M were installed,
-- using SQL Editor postgres role. Output contains metadata, counts and
-- SQLSTATE only. It does not print UUIDs, emails, tokens or GPS coordinates.
-- SQL role simulation is not a PostgREST request or a browser login. A timeout
-- of the DO block may terminate it rather than return individual stage results.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';

DO $prepare$
DECLARE
  v_actor uuid;
  v_fixture uuid;
  v_company uuid;
  v_count integer;
  v_events bigint;
  v_events_total bigint;
  v_claim_table regclass := to_regclass('fieldwork_claim_internal.claim_events');
  v_claim_columns_valid boolean;
  v_active_tech boolean;
  v_auth_exists boolean;
  v_auth_confirmed boolean;
  v_auth_not_banned boolean;
  v_auth_ban_column_present boolean;
  v_metadata jsonb;
  v_cols jsonb;
  v_detail_cols jsonb;
  v_fks jsonb;
  v_legacy jsonb;
  v_auth_triggers jsonb;
  v_tracking_table regclass := to_regclass('public.user_locations');
  v_tracking jsonb;
BEGIN
  -- Verify sole synthetic fixture and that its claimed owner is an active tech.
  SELECT count(*) INTO v_count
  FROM public.work_reports w
  JOIN public.projects p ON p.id=w.project_id AND p.company_id=w.company_id
  WHERE p.project_name='QA_RUN_L_20261214_SELF_CLAIM';

  IF v_count=1 THEN
    SELECT w.id, w.executor_id, w.company_id INTO v_fixture, v_actor, v_company
    FROM public.work_reports w
    JOIN public.projects p ON p.id=w.project_id AND p.company_id=w.company_id
    WHERE p.project_name='QA_RUN_L_20261214_SELF_CLAIM';
  END IF;

  -- RUN-G writes this exact internal table (company_id, report_id, technician_id).
  SELECT count(*)=3 INTO v_claim_columns_valid FROM pg_attribute
  WHERE attrelid=v_claim_table AND NOT attisdropped AND attnum>0
    AND attname IN ('company_id','report_id','technician_id')
    AND atttypid='uuid'::regtype;
  IF v_fixture IS NOT NULL AND v_claim_columns_valid THEN
    EXECUTE 'SELECT count(*) FROM fieldwork_claim_internal.claim_events WHERE report_id=$1'
      INTO v_events_total USING v_fixture;
    EXECUTE 'SELECT count(*) FROM fieldwork_claim_internal.claim_events WHERE report_id=$1 AND company_id=$2 AND technician_id=$3'
      INTO v_events USING v_fixture,v_company,v_actor;
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.users WHERE id=v_actor AND company_id=v_company
          AND role::text='TEKNISI_LAPANGAN' AND is_active IS TRUE) INTO v_active_tech;
  SELECT EXISTS(SELECT 1 FROM auth.users WHERE id=v_actor),
         EXISTS(SELECT 1 FROM auth.users WHERE id=v_actor AND email_confirmed_at IS NOT NULL)
    INTO v_auth_exists,v_auth_confirmed;
  SELECT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('auth.users')
    AND attname='banned_until' AND attnum>0 AND NOT attisdropped) INTO v_auth_ban_column_present;
  IF v_auth_ban_column_present THEN
    EXECUTE 'SELECT EXISTS(SELECT 1 FROM auth.users WHERE id=$1 AND (banned_until IS NULL OR banned_until<=now()))'
      INTO v_auth_not_banned USING v_actor;
  END IF;

  -- Compare every explicit list projection with schema and column privileges.
  WITH required(tbl, col) AS (
    SELECT 'work_reports', unnest(ARRAY[
      'id','company_id','project_id','executor_id','status','check_in_at',
      'check_in_latitude','check_in_longitude','check_in_accuracy','check_in_distance',
      'check_in_valid','check_out_at','check_out_latitude','check_out_longitude',
      'check_out_accuracy','check_out_distance','check_out_valid','duration_seconds',
      'risk_score','risk_level','reviewed_by','reviewed_at','review_notes',
      'customer_name','customer_phone','notes','team_members','created_at','updated_at'])
    UNION ALL SELECT 'users',unnest(ARRAY['id','name','email','role','is_active','company_id'])
    UNION ALL SELECT 'documentation_photos',unnest(ARRAY[
      'id','work_report_id','photo_type','photo_tag','latitude','longitude','accuracy',
      'distance_to_project','is_within_radius','captured_at','created_at','purged_at','metadata'])
    UNION ALL SELECT c.table_name::text,c.column_name::text
      FROM information_schema.columns c
      WHERE c.table_schema='public' AND c.table_name IN ('projects','treatment_records','risk_events')
  ), checks AS (
    SELECT r.tbl,r.col,c.column_name IS NOT NULL AS present,
      CASE WHEN c.column_name IS NOT NULL THEN
        has_column_privilege('authenticated',format('public.%I',r.tbl),r.col,'SELECT')
      ELSE false END AS selectable
    FROM required r LEFT JOIN information_schema.columns c ON
      c.table_schema='public' AND c.table_name=r.tbl AND c.column_name=r.col
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('table',tbl,'column',col,'exists',present,'selectable',selectable)
    ORDER BY tbl,col),'[]'::jsonb) INTO v_cols
  FROM checks WHERE NOT present OR NOT selectable;

  -- Full technician detail has three extra report fields and photos(*).
  WITH required(tbl,col) AS (
    SELECT 'work_reports',unnest(ARRAY['customer_signature','technician_signature','technician_signed_at'])
    UNION ALL SELECT c.table_name::text,c.column_name::text
    FROM information_schema.columns c
    WHERE c.table_schema='public' AND c.table_name='documentation_photos'
  ), checks AS (
    SELECT r.tbl,r.col,c.column_name IS NOT NULL AS present,
      CASE WHEN c.column_name IS NOT NULL THEN
        has_column_privilege('authenticated',format('public.%I',r.tbl),r.col,'SELECT')
      ELSE false END AS selectable
    FROM required r LEFT JOIN information_schema.columns c ON
      c.table_schema='public' AND c.table_name=r.tbl AND c.column_name=r.col
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('table',tbl,'column',col,'exists',present,'selectable',selectable)
    ORDER BY tbl,col),'[]'::jsonb) INTO v_detail_cols
  FROM checks WHERE NOT present OR NOT selectable;

  SELECT coalesce(jsonb_agg(jsonb_build_object('name',c.conname,'from',c.conrelid::regclass::text,
       'to',c.confrelid::regclass::text,'definition',pg_get_constraintdef(c.oid))
       ORDER BY c.conname),'[]'::jsonb) INTO v_fks
  FROM pg_constraint c
  WHERE c.contype='f' AND (
    (c.conrelid=to_regclass('public.work_reports') AND c.confrelid IN
      (to_regclass('public.users'),to_regclass('public.projects'))) OR
    (c.confrelid=to_regclass('public.work_reports') AND c.conrelid IN
      (to_regclass('public.documentation_photos'),to_regclass('public.treatment_records'),to_regclass('public.risk_events'))));

  SELECT coalesce(jsonb_agg(jsonb_build_object('name',p.proname,
    'arguments',pg_get_function_identity_arguments(p.oid),'security_definer',p.prosecdef,
    'owner',pg_get_userbyid(p.proowner),
    'search_path',ARRAY(SELECT cfg FROM unnest(p.proconfig) cfg WHERE cfg LIKE 'search_path=%'),
    'public_execute',EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
       WHERE a.grantee=0 AND a.privilege_type='EXECUTE'),
    'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
    'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),
    'service_role_execute',has_function_privilege('service_role',p.oid,'EXECUTE'),
    'mentions_auth_uid',p.prosrc ~* 'auth[[:space:]]*\.[[:space:]]*uid[[:space:]]*\(',
    'mentions_auth_users',p.prosrc ~* 'auth[[:space:]]*\.[[:space:]]*users',
    'mentions_email_confirmation',p.prosrc ~* 'email_confirmed_at|confirmed_at',
    'definition_fingerprint',md5(pg_get_functiondef(p.oid)))
    ORDER BY p.proname,pg_get_function_identity_arguments(p.oid)),'[]'::jsonb) INTO v_legacy
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN
    ('accept_invite','admin_upsert_company_user','complete_invite_registration','repair_pending_invite_user',
     'fn_auto_confirm_invited_auth_user','upsert_demo_account_guci_emas',
     'current_company_id','current_app_role','is_company_admin','is_superadmin','is_master_superadmin','has_company_role');

  -- Inventory enabled states and definition fingerprints only. Do not expose
  -- trigger arguments or function bodies, which may include sensitive literals.
  SELECT coalesce(jsonb_agg(jsonb_build_object('name',t.tgname,'enabled',t.tgenabled,
    'function_schema',n.nspname,'function',p.proname,
    'function_arguments',pg_get_function_identity_arguments(p.oid),
    'security_definer',p.prosecdef,'function_owner',pg_get_userbyid(p.proowner),
    'trigger_type_bits',t.tgtype,'trigger_fingerprint',md5(pg_get_triggerdef(t.oid)),
    'function_fingerprint',md5(pg_get_functiondef(p.oid))) ORDER BY t.tgname),'[]'::jsonb)
    INTO v_auth_triggers
  FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE t.tgrelid=to_regclass('auth.users') AND NOT t.tgisinternal;

  -- Live tracking availability: catalog metadata only, no GPS row reads.
  v_tracking := jsonb_build_object('available',v_tracking_table IS NOT NULL,
    'rls_enabled',NULL,'authenticated_select',NULL,'authenticated_insert',NULL,'policies',NULL);
  IF v_tracking_table IS NOT NULL THEN
    SELECT jsonb_build_object('available',true,'rls_enabled',c.relrowsecurity,
      'authenticated_select',has_table_privilege('authenticated',c.oid,'SELECT'),
      'authenticated_insert',has_table_privilege('authenticated',c.oid,'INSERT'),
      'policies',coalesce((SELECT jsonb_agg(jsonb_build_object('name',p.policyname,
        'command',p.cmd,'roles',p.roles) ORDER BY p.policyname)
        FROM pg_policies p WHERE p.schemaname='public' AND p.tablename='user_locations'),'[]'::jsonb))
      INTO v_tracking FROM pg_class c WHERE c.oid=v_tracking_table;
  END IF;

  v_metadata := jsonb_build_object(
    'read_only_transaction',current_setting('transaction_read_only')='on',
    'fixture_count',v_count,
    'fixture_assigned',v_actor IS NOT NULL,
    'claim_event_table_present',v_claim_table IS NOT NULL,
    'claim_event_columns_valid',v_claim_columns_valid,
    'claim_event_count',v_events,
    'claim_event_total',v_events_total,
    'active_tech_owner',v_active_tech,
    'auth_exists',v_auth_exists,
    'auth_confirmed',v_auth_confirmed,
    'auth_ban_column_present',v_auth_ban_column_present,
    'auth_not_banned',v_auth_not_banned,
    'missing_or_denied_projection_columns',v_cols,
    'missing_or_denied_detail_columns',v_detail_cols,
    'relationships',v_fks,
    'legacy_acl_review',v_legacy,
    'auth_user_trigger_inventory',v_auth_triggers,
    'live_tracking_metadata',v_tracking
  );
  PERFORM set_config('fieldwork.qa_run_n_metadata',v_metadata::text,true);
  IF v_count=1 AND v_active_tech AND v_auth_confirmed AND v_auth_not_banned THEN
    PERFORM set_config('fieldwork.qa_run_n_actor',v_actor::text,true);
    PERFORM set_config('fieldwork.qa_run_n_company',v_company::text,true);
    PERFORM set_config('fieldwork.qa_run_n_fixture',v_fixture::text,true);
    -- Both claim formats are set for compatibility with Supabase auth.uid().
    PERFORM set_config('request.jwt.claim.sub',v_actor::text,true);
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_actor::text,'role','authenticated')::text,true);
  ELSE
    PERFORM set_config('fieldwork.qa_run_n_actor','',true);
  END IF;
END;
$prepare$;

-- Read exactly as authenticated, not as postgres/service_role.
SET LOCAL ROLE authenticated;
DO $runtime$
DECLARE
  v_actor uuid := nullif(current_setting('fieldwork.qa_run_n_actor',true),'')::uuid;
  v_company uuid;
  v_fixture uuid;
  v_tests jsonb := '{}'::jsonb;
  v_stage record;
  v_n bigint;
  v_start timestamptz;
  v_ms integer;
  v_state text;
  -- Mirrors workReports.ts selectList, with a 200-row first page matching the
  -- browser. JSON payloads are never returned; only counts and SQLSTATE.
  v_report_and_embeds text := $shape$
    SELECT jsonb_build_object(
      'report',jsonb_build_object(
        'id',w.id,'company_id',w.company_id,'project_id',w.project_id,'executor_id',w.executor_id,'status',w.status,
        'check_in_at',w.check_in_at,'check_in_latitude',w.check_in_latitude,'check_in_longitude',w.check_in_longitude,
        'check_in_accuracy',w.check_in_accuracy,'check_in_distance',w.check_in_distance,'check_in_valid',w.check_in_valid,
        'check_out_at',w.check_out_at,'check_out_latitude',w.check_out_latitude,'check_out_longitude',w.check_out_longitude,
        'check_out_accuracy',w.check_out_accuracy,'check_out_distance',w.check_out_distance,'check_out_valid',w.check_out_valid,
        'duration_seconds',w.duration_seconds,'risk_score',w.risk_score,'risk_level',w.risk_level,
        'reviewed_by',w.reviewed_by,'reviewed_at',w.reviewed_at,'review_notes',w.review_notes,
        'customer_name',w.customer_name,'customer_phone',w.customer_phone,'notes',w.notes,
        'team_members',w.team_members,'created_at',w.created_at,'updated_at',w.updated_at),
      'projects',to_jsonb(p),
      'users',jsonb_build_object('id',u.id,'name',u.name,'email',u.email,'role',u.role,'is_active',u.is_active,'company_id',u.company_id),
      'treatment_records',(SELECT jsonb_agg(to_jsonb(t)) FROM public.treatment_records t WHERE t.work_report_id=w.id),
      'risk_events',(SELECT jsonb_agg(to_jsonb(r)) FROM public.risk_events r WHERE r.work_report_id=w.id)
  $shape$;
  v_photo_list text := $photos$
      ,'documentation_photos',(SELECT jsonb_agg(jsonb_build_object(
        'id',d.id,'photo_type',d.photo_type,'photo_tag',d.photo_tag,'latitude',d.latitude,'longitude',d.longitude,
        'accuracy',d.accuracy,'distance_to_project',d.distance_to_project,'is_within_radius',d.is_within_radius,
        'captured_at',d.captured_at,'created_at',d.created_at,'purged_at',d.purged_at,'metadata',d.metadata))
        FROM public.documentation_photos d WHERE d.work_report_id=w.id)
  $photos$;
  v_detail_tail text := $detail$
      ,'customer_signature',w.customer_signature,'technician_signature',w.technician_signature,
      'technician_signed_at',w.technician_signed_at,
      'documentation_photos',(SELECT jsonb_agg(to_jsonb(d)) FROM public.documentation_photos d WHERE d.work_report_id=w.id)
  $detail$;
  v_join_and_scope text := $scope$
      ) AS payload FROM public.work_reports w
        LEFT JOIN public.projects p ON p.id=w.project_id
        LEFT JOIN public.users u ON u.id=w.executor_id
      WHERE w.company_id=$1 AND
  $scope$;
  v_list_suffix text := ' ORDER BY w.created_at DESC,w.id DESC LIMIT 200 OFFSET 0) q';
  v_list_query_prefix text;
  v_detail_query_prefix text;
BEGIN
  IF v_actor IS NULL THEN
    PERFORM set_config('fieldwork.qa_run_n_runtime',jsonb_build_object('status','SKIPPED','reason','Fixture missing/not unique or owner lacks active technician profile, confirmed Auth, or non-banned Auth status')::text,true);
    RETURN;
  END IF;
  v_company := current_setting('fieldwork.qa_run_n_company')::uuid;
  v_fixture := current_setting('fieldwork.qa_run_n_fixture')::uuid;
  v_tests := jsonb_build_object('identity_matches',coalesce(auth.uid()=v_actor,false),
    'postgres_role',current_user,
    'read_only_transaction',current_setting('transaction_read_only')='on');
  v_list_query_prefix := 'SELECT count(q.payload) FROM ('||v_report_and_embeds||v_photo_list||v_join_and_scope;
  v_detail_query_prefix := 'SELECT count(q.payload) FROM ('||v_report_and_embeds||v_detail_tail||v_join_and_scope;
  FOR v_stage IN SELECT * FROM (VALUES
      ('00_actor_profile_visible', 'SELECT count(*) FROM public.users WHERE id=$2 AND company_id=$1 AND is_active IS TRUE AND role::text=''TEKNISI_LAPANGAN'''),
      ('01_fixture_report', 'SELECT count(*) FROM public.work_reports w WHERE w.company_id=$1 AND w.id=$3 AND w.executor_id=$2'),
      ('02_owner_reports', 'SELECT count(*) FROM public.work_reports w WHERE w.company_id=$1 AND w.executor_id=$2'),
      ('03_team_reports', 'SELECT count(*) FROM public.work_reports w WHERE w.company_id=$1 AND w.team_members @> jsonb_build_array(jsonb_build_object(''id'',$2::text))'),
      ('04_fixture_project', 'SELECT count(p.*) FROM public.work_reports w JOIN public.projects p ON p.id=w.project_id AND p.company_id=w.company_id WHERE w.company_id=$1 AND w.executor_id=$2 AND w.id=$3'),
      ('05_executor_projection', 'SELECT count(jsonb_build_object(''id'',u.id,''name'',u.name,''email'',u.email,''role'',u.role,''active'',u.is_active,''company'',u.company_id)) FROM public.work_reports w JOIN public.users u ON u.id=w.executor_id WHERE w.company_id=$1 AND w.executor_id=$2 AND w.id=$3'),
      ('06_photos_projection', 'SELECT count(jsonb_build_object(''id'',d.id,''type'',d.photo_type,''tag'',d.photo_tag,''latitude'',d.latitude,''longitude'',d.longitude,''accuracy'',d.accuracy,''distance'',d.distance_to_project,''valid'',d.is_within_radius,''at'',d.captured_at,''created_at'',d.created_at,''purged_at'',d.purged_at,''metadata'',d.metadata)) FROM public.documentation_photos d JOIN public.work_reports w ON w.id=d.work_report_id WHERE w.company_id=$1 AND w.executor_id=$2 AND w.id=$3'),
      ('07_treatment_projection', 'SELECT count(to_jsonb(t)) FROM public.treatment_records t JOIN public.work_reports w ON w.id=t.work_report_id WHERE w.company_id=$1 AND w.executor_id=$2 AND w.id=$3'),
      ('08_risk_projection', 'SELECT count(to_jsonb(r)) FROM public.risk_events r JOIN public.work_reports w ON w.id=r.work_report_id WHERE w.company_id=$1 AND w.executor_id=$2 AND w.id=$3'),
      ('09_unassigned_other_reports_visible', 'SELECT count(*) FROM public.work_reports w WHERE w.company_id=$1 AND (w.executor_id IS NULL OR w.executor_id<>$2) AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(w.team_members)=''array'' THEN w.team_members ELSE ''[]''::jsonb END) m WHERE m->>''id''=$2::text AND coalesce(m->>''isManual'',''false'')=''false'')'),
      ('10_owner_nested_equivalent', v_list_query_prefix||' w.executor_id=$2'||v_list_suffix),
      ('11_team_nested_equivalent', v_list_query_prefix||' w.team_members @> jsonb_build_array(jsonb_build_object(''id'',$2::text))'||v_list_suffix),
      ('12_fixture_detail_equivalent', v_detail_query_prefix||' w.id=$3) q')
    ) AS stages(stage,sql)
  LOOP
    v_start := clock_timestamp();
    BEGIN
      EXECUTE v_stage.sql INTO v_n USING v_company,v_actor,v_fixture;
      v_ms := round(extract(epoch FROM (clock_timestamp()-v_start))*1000)::integer;
      v_tests := v_tests || jsonb_build_object(v_stage.stage,jsonb_build_object('ok',true,'rows',v_n,'ms',v_ms));
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_state=RETURNED_SQLSTATE;
      v_tests := v_tests || jsonb_build_object(v_stage.stage,jsonb_build_object('ok',false,'sqlstate',v_state));
    END;
  END LOOP;
  PERFORM set_config('fieldwork.qa_run_n_runtime',v_tests::text,true);
END;
$runtime$;
RESET ROLE;
SELECT jsonb_build_object(
  'metadata',current_setting('fieldwork.qa_run_n_metadata')::jsonb,
  'runtime',current_setting('fieldwork.qa_run_n_runtime')::jsonb
) AS run_n_sync_diagnostic;
ROLLBACK;
