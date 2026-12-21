-- RUN-AB role-runtime QA only. NEVER run in shared staging/ERP/production.
-- Read FIELDWORK_RUN_AB_CLONE_RUNTIME_RUNBOOK_20261221.md first.
-- Execute WHOLE file, including BEGIN and ROLLBACK; never select fragments.
-- Default hard stop: replace ONLY the acknowledgement literal on next SET
-- with 'SCHEMA_ONLY_QA_CLONE_CONFIRMED' after verifying isolated dummy clone.
-- Two exact dummy companies, eight exact Auth-backed profiles, empty business
-- tables are additionally REQUIRED. No Auth identities or real data are written.
-- Database role/JWT claim simulation, not actual HTTP/Auth/Storage/camera test.
BEGIN;
SET LOCAL fieldwork.qa_clone_ack = 'NOT_CONFIRMED';
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '90s';
SET LOCAL standard_conforming_strings = on;
DO $ab_preflight$
DECLARE n integer;
BEGIN
 IF current_setting('fieldwork.qa_clone_ack',true) IS DISTINCT FROM 'SCHEMA_ONLY_QA_CLONE_CONFIRMED'
 THEN RAISE EXCEPTION 'AB BLOCKED: isolated schema-only QA clone acknowledgement missing'; END IF;
 IF current_user IN('anon','authenticated','service_role') THEN
  RAISE EXCEPTION 'AB BLOCKED: run as clone SQL editor owner only';
 END IF;
 IF (SELECT count(*) FROM public.companies)<>2 OR
    (SELECT count(*) FROM public.companies WHERE (company_slug,company_name) IN (
       ('qa-run-ab-a','QA RUN AB ISOLATED A'),('qa-run-ab-b','QA RUN AB ISOLATED B')) )<>2
 THEN RAISE EXCEPTION 'AB BLOCKED: exact two QA-only clone companies required'; END IF;
 IF (SELECT count(*) FROM public.users)<>8 OR (SELECT count(*) FROM auth.users)<>8
 THEN RAISE EXCEPTION 'AB BLOCKED: exact eight QA-only Auth/profile records required'; END IF;
 SELECT count(*) INTO n FROM (VALUES
 ('a-admin','qa-run-ab-a','ADMIN',true),
 ('a-owner','qa-run-ab-a','TEKNISI_LAPANGAN',true),
 ('a-member','qa-run-ab-a','TEKNISI_LAPANGAN',true),
 ('a-nonmember','qa-run-ab-a','TEKNISI_LAPANGAN',true),
 ('a-inactive','qa-run-ab-a','TEKNISI_LAPANGAN',false),
 ('a-superadmin','qa-run-ab-a','SUPERADMIN',true),
 ('b-admin','qa-run-ab-b','ADMIN',true),
 ('b-tech','qa-run-ab-b','TEKNISI_LAPANGAN',true)
 ) q(label,slug,app_role,active)
 JOIN public.users u ON lower(u.email)='qa-ab-'||q.label||'@example.com'
 JOIN public.companies c ON c.id=u.company_id AND c.company_slug=q.slug
 JOIN auth.users au ON au.id=u.id AND lower(au.email)=lower(u.email)
 WHERE u.role::text=q.app_role AND u.is_active=q.active AND au.email_confirmed_at IS NOT NULL;
 IF n<>8 THEN RAISE EXCEPTION 'AB BLOCKED: fixture roles/tenants/Auth-confirmation mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.projects) OR EXISTS(SELECT 1 FROM public.work_reports)
 OR EXISTS(SELECT 1 FROM public.documentation_photos) OR EXISTS(SELECT 1 FROM public.treatment_records)
 OR EXISTS(SELECT 1 FROM public.risk_events) OR EXISTS(SELECT 1 FROM public.spk)
 OR EXISTS(SELECT 1 FROM public.invites) THEN
   RAISE EXCEPTION 'AB BLOCKED: QA clone business tables must start empty';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.risk_config WHERE id=1)
 THEN RAISE EXCEPTION 'AB BLOCKED: canonical global risk configuration missing'; END IF;
 -- Refuse unknown attendance/photo/read contracts instead of silently testing an older deployment.
 IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)')
  AND prosecdef AND 'search_path=""'=ANY(proconfig)
  AND md5(regexp_replace(replace(prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g'))='f08d03cc5bb644f618975f54b6721391')
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE oid=to_regprocedure('public.fieldwork_k_guard_child()')
  AND NOT prosecdef AND 'search_path=""'=ANY(proconfig)
  AND md5(regexp_replace(replace(prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g'))='2a198e4e3fe0e8f23e68345880b9c320')
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE oid=to_regprocedure('public.fieldwork_read_pic_feedback(uuid)')
  AND prosecdef AND 'search_path=""'=ANY(proconfig)
  AND md5(regexp_replace(replace(prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g'))='3e6760ce581b9bbe09fba2a89815bab0')
 OR to_regprocedure('public.fieldwork_claim_task(uuid)') IS NULL
 OR to_regprocedure('public.fieldwork_list_claimable_tasks()') IS NULL
 OR to_regprocedure('public.fieldwork_list_claim_events(integer)') IS NULL
 THEN RAISE EXCEPTION 'AB BLOCKED: prerequisite Stage G/K/R/T/X contract mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM fieldwork_run_r_private.pic_feedback)
 OR EXISTS(SELECT 1 FROM fieldwork_claim_internal.claim_events)
 THEN RAISE EXCEPTION 'AB BLOCKED: private QA clone tables must start empty'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class WHERE oid IN (
   'public.projects'::regclass,'public.work_reports'::regclass,'public.documentation_photos'::regclass,
   'public.treatment_records'::regclass,'public.risk_events'::regclass,'public.users'::regclass,
   'public.user_locations'::regclass,'public.spk'::regclass,'public.invites'::regclass,
   'public.audit_logs'::regclass,'public.risk_config'::regclass,'public.companies'::regclass,
   'fieldwork_run_r_private.pic_feedback'::regclass,'fieldwork_claim_internal.claim_events'::regclass)
   AND NOT relrowsecurity)
 THEN RAISE EXCEPTION 'AB FAIL: RLS disabled'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.work_reports'::regclass
  AND conname='fieldwork_r_feedback_private' AND convalidated)
 THEN RAISE EXCEPTION 'AB FAIL: private feedback legacy-null guard missing'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls))
 THEN RAISE EXCEPTION 'AB FAIL: API role bypasses RLS'; END IF;
 IF EXISTS(SELECT 1 FROM (VALUES
 ('public.fieldwork_commit_attendance(uuid,text,jsonb)'),('public.fieldwork_report_field_issue(uuid,text,text)'),
 ('public.fieldwork_claim_task(uuid)'),('public.fieldwork_list_claimable_tasks()'),
 ('public.fieldwork_list_claim_events(integer)'),('public.fieldwork_read_pic_feedback(uuid)'),
 ('public.process_status_approval(uuid,text,text)'),('public.admin_set_user_active(uuid,boolean)')
 ) f(sig) WHERE to_regprocedure(sig) IS NULL OR has_function_privilege('anon',to_regprocedure(sig),'EXECUTE')
 OR NOT has_function_privilege('authenticated',to_regprocedure(sig),'EXECUTE'))
 THEN RAISE EXCEPTION 'AB FAIL: operational RPC ACL'; END IF;
 IF EXISTS(SELECT 1 FROM (VALUES
 ('public.fieldwork_m_account_context(uuid,uuid)'),('public.fieldwork_m_create_account_profile(uuid,uuid,uuid,text,text,text,text,text)'),
 ('public.fieldwork_m_invite_context(text)'),('public.fieldwork_m_register_invited_profile(text,uuid,uuid,text,text,text,text,text)'),
 ('public.fieldwork_ab_create_invite(uuid,uuid,text)')
 ) f(sig) WHERE to_regprocedure(sig) IS NULL OR has_function_privilege('anon',to_regprocedure(sig),'EXECUTE')
 OR has_function_privilege('authenticated',to_regprocedure(sig),'EXECUTE')
 OR NOT has_function_privilege('service_role',to_regprocedure(sig),'EXECUTE'))
 THEN RAISE EXCEPTION 'AB FAIL: RUN-M service-only ACL'; END IF;
 IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass
 AND tgname IN ('trg_auto_confirm_invited_auth_user','trg_sync_auth_user_guci_emas') AND tgenabled<>'D')
 THEN RAISE EXCEPTION 'AB FAIL: legacy Auth trigger enabled'; END IF;
 IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace
   WHERE ns.nspname='public' AND p.proname IN (
    'complete_invite_registration','repair_pending_invite_user','accept_invite','get_invite_public','admin_upsert_company_user')
   AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE')))
 THEN RAISE EXCEPTION 'AB FAIL: retired Auth RPC still exposed; apply verified AB migration on clone first'; END IF;
 IF EXISTS(SELECT 1 FROM (VALUES('public.projects'),('public.work_reports'),('public.documentation_photos'),
 ('public.treatment_records'),('public.risk_events'),('public.spk'),('public.invites'),('public.companies'),
 ('public.audit_logs'),('public.user_locations'),('public.risk_config')) t(rel)
 WHERE has_table_privilege('anon',rel,'TRUNCATE') OR has_table_privilege('authenticated',rel,'TRUNCATE'))
 THEN RAISE EXCEPTION 'AB FAIL: browser TRUNCATE grant remains'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) AS rr(role_name)
   WHERE has_schema_privilege(role_name,'fieldwork_run_r_private','USAGE')
   OR has_table_privilege(role_name,'fieldwork_run_r_private.pic_feedback','SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
 THEN RAISE EXCEPTION 'AB FAIL: direct private feedback ACL'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) AS rr(role_name)
   WHERE has_schema_privilege(role_name,'fieldwork_claim_internal','USAGE')
   OR has_table_privilege(role_name,'fieldwork_claim_internal.claim_events','SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
 THEN RAISE EXCEPTION 'AB FAIL: direct private claim ACL'; END IF;
 RAISE NOTICE 'AB-00 PASS: clone fixtures and contract/ACL preflight (metadata)';
END;
$ab_preflight$;

DO $ab_runtime$
DECLARE
 ca uuid; cb uuid; adma uuid; admb uuid; tech_a uuid; member_a uuid; other_a uuid; inactive_a uuid; owner_a uuid; tech_b uuid;
 pa uuid; pb uuid; pca uuid; pcb uuid; pp uuid; pm uuid; ra uuid; rb uuid; rca uuid; rcb uuid; rp uuid; rm uuid;
 spkb uuid; invb text; inva text; n integer; ts timestamptz; actual text; change jsonb;
 im text:='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/7hcAAAAASUVORK5CYII=';
 rating text:='[STRICT_BLIND_PIC_REVIEW] [Rating: 4/5] [Catatan PIC: QA synthetic]';
 ein jsonb; eout jsonb;
BEGIN
 -- Duplicate the hard stop in this DO as defense against accidentally running
 -- only the runtime block rather than the complete script.
 IF current_setting('fieldwork.qa_clone_ack',true) IS DISTINCT FROM 'SCHEMA_ONLY_QA_CLONE_CONFIRMED'
 OR (SELECT count(*) FROM public.companies)<>2 OR (SELECT count(*) FROM public.companies
    WHERE (company_slug,company_name) IN (('qa-run-ab-a','QA RUN AB ISOLATED A'),('qa-run-ab-b','QA RUN AB ISOLATED B')))<>2
 OR (SELECT count(*) FROM public.users)<>8 OR (SELECT count(*) FROM auth.users)<>8
 OR EXISTS(SELECT 1 FROM public.projects) OR EXISTS(SELECT 1 FROM public.work_reports)
 THEN RAISE EXCEPTION 'AB BLOCKED: run full clone-only script, not selected runtime block'; END IF;
 BEGIN
 SELECT id INTO ca FROM public.companies WHERE company_slug='qa-run-ab-a';
 SELECT id INTO cb FROM public.companies WHERE company_slug='qa-run-ab-b';
 SELECT id INTO adma FROM public.users WHERE email='qa-ab-a-admin@example.com';
 SELECT id INTO tech_a FROM public.users WHERE email='qa-ab-a-owner@example.com';
 SELECT id INTO member_a FROM public.users WHERE email='qa-ab-a-member@example.com';
 SELECT id INTO other_a FROM public.users WHERE email='qa-ab-a-nonmember@example.com';
 SELECT id INTO inactive_a FROM public.users WHERE email='qa-ab-a-inactive@example.com';
 SELECT id INTO owner_a FROM public.users WHERE email='qa-ab-a-superadmin@example.com';
 SELECT id INTO admb FROM public.users WHERE email='qa-ab-b-admin@example.com';
 SELECT id INTO tech_b FROM public.users WHERE email='qa-ab-b-tech@example.com';
 IF tech_a IS NULL OR member_a IS NULL OR other_a IS NULL OR inactive_a IS NULL OR owner_a IS NULL OR adma IS NULL OR admb IS NULL OR tech_b IS NULL
 THEN RAISE EXCEPTION 'AB BLOCKED: fixture profile labels must be lowercase exact'; END IF;
 INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
 VALUES(ca,'QA_RUN_AB_ASSIGNED_A','QA synthetic',-6.2,106.8,100,current_date,adma) RETURNING id INTO pa;
 INSERT INTO public.work_reports(company_id,project_id,executor_id,status,team_members)
 VALUES(ca,pa,tech_a,'READY',jsonb_build_array(jsonb_build_object('id',member_a,'isManual',false))) RETURNING id INTO ra;
 INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
 VALUES(cb,'QA_RUN_AB_ASSIGNED_B','QA synthetic',-6.2,106.8,100,current_date,admb) RETURNING id INTO pb;
 INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
 VALUES(cb,pb,tech_b,'READY') RETURNING id INTO rb;
 INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
 VALUES(ca,'QA_RUN_AB_CLAIM_A','QA synthetic',-6.2,106.8,100,current_date,adma) RETURNING id INTO pca;
 INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
 VALUES(ca,pca,NULL,'READY') RETURNING id INTO rca;
 INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
 VALUES(cb,'QA_RUN_AB_CLAIM_B','QA synthetic',-6.2,106.8,100,current_date,admb) RETURNING id INTO pcb;
 INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
 VALUES(cb,pcb,NULL,'READY') RETURNING id INTO rcb;
 INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
 VALUES(ca,'QA_RUN_AB_PROVISIONAL','QA synthetic',0,0,100,current_date,adma) RETURNING id INTO pp;
 INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
 VALUES(ca,pp,tech_a,'READY') RETURNING id INTO rp;
 INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
 VALUES(ca,'QA_RUN_AB_MANUAL_MEMBER','QA synthetic',-6.2,106.8,100,current_date,adma) RETURNING id INTO pm;
 INSERT INTO public.work_reports(company_id,project_id,executor_id,status,team_members)
 VALUES(ca,pm,tech_a,'READY',jsonb_build_array(jsonb_build_object('id',other_a,'isManual',true))) RETURNING id INTO rm;
 INSERT INTO public.spk(company_id,technician_id,schedule_date) VALUES(cb,tech_b,clock_timestamp()) RETURNING id INTO spkb;
 INSERT INTO public.invites(company_id,payload) VALUES(cb,'{}') RETURNING id INTO invb;
 INSERT INTO public.user_locations(user_id,latitude,longitude,accuracy) VALUES(tech_b,-6.2,106.8,5);
 -- Exercise service-only invite RPC without returning its token or sending mail.
 EXECUTE 'SET LOCAL ROLE service_role';
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 IF current_user<>'service_role' OR auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'AB FAIL service simulation'; END IF;
 inva:=public.fieldwork_ab_create_invite(adma,ca,'TEKNISI_LAPANGAN')->>'token';
 IF nullif(inva,'') IS NULL THEN RAISE EXCEPTION 'AB-00 FAIL service invite receipt'; END IF;
 IF (public.fieldwork_m_invite_context(inva)->>'company_id')::uuid IS DISTINCT FROM ca
 THEN RAISE EXCEPTION 'AB-00 FAIL service invite context'; END IF;
 BEGIN PERFORM public.fieldwork_ab_create_invite(adma,cb,'TEKNISI_LAPANGAN');
  RAISE EXCEPTION 'AB-00 FAIL cross-tenant service invite';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.fieldwork_ab_create_invite(adma,ca,'SUPERADMIN');
  RAISE EXCEPTION 'AB-00 FAIL role service invite';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.fieldwork_m_invite_context(invb);
  RAISE EXCEPTION 'AB-00 FAIL malformed invite accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 EXECUTE 'RESET ROLE';
 RAISE NOTICE 'AB-00 PASS service-only invite provisioning/scope; actual Auth registration not tested';
 ein:=jsonb_build_object('latitude',-6.2,'longitude',106.8,'accuracy',5,'photoDataUrl',im);
 -- Synthetic E.164 syntax fixture only; never call or send WhatsApp to this value.
 eout:=ein||jsonb_build_object('customerName','QA PIC synthetic','customerPhone','+12025550100','customerSignature',im,
  'technicianSignature',im,'customerFeedback',rating,'notes','QA synthetic monitoring');
 -- API roles below use SQL JWT simulation; no access token is created.
 EXECUTE 'SET LOCAL ROLE anon';
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claims','{}',true);
 IF current_user<>'anon' OR auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'AB FAIL anon simulation'; END IF;
 BEGIN
  IF EXISTS(SELECT 1 FROM public.work_reports WHERE id=ra) THEN RAISE EXCEPTION 'AB-01 FAIL anon report'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  IF EXISTS(SELECT 1 FROM public.projects WHERE id=pa) THEN RAISE EXCEPTION 'AB-01 FAIL anon project'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.fieldwork_claim_task(rca); RAISE EXCEPTION 'AB-01 FAIL anon claim';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 RAISE NOTICE 'AB-01 PASS: anon report/project/claim denied';

 EXECUTE 'SET LOCAL ROLE authenticated';
 -- Unassigned tech sees only claimable listing; not report, manual-membership or other tenant.
 PERFORM set_config('request.jwt.claim.sub',other_a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_a,'role','authenticated')::text,true);
 IF current_user<>'authenticated' OR auth.uid() IS DISTINCT FROM other_a THEN RAISE EXCEPTION 'AB FAIL authenticated simulation'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_reports WHERE id IN (ra,rb,rca,rcb,rm))
 OR EXISTS(SELECT 1 FROM public.projects WHERE id=pb)
 OR NOT EXISTS(SELECT 1 FROM public.fieldwork_list_claimable_tasks() t WHERE t.report_id=rca)
 OR EXISTS(SELECT 1 FROM public.fieldwork_list_claimable_tasks() t WHERE t.report_id IN(ra,rb,rcb,rm))
 THEN RAISE EXCEPTION 'AB-02 FAIL assignment/claimable isolation'; END IF;
 BEGIN
  PERFORM public.fieldwork_commit_attendance(ra,'CHECK_IN',ein); RAISE EXCEPTION 'AB-02 FAIL unassigned attendance';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.fieldwork_report_field_issue(rb,'QA','QA synthetic'); RAISE EXCEPTION 'AB-02 FAIL cross-tenant issue';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF NOT EXISTS(SELECT 1 FROM public.fieldwork_claim_task(rca) t WHERE claimed) THEN RAISE EXCEPTION 'AB-03 FAIL initial claim'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.fieldwork_claim_task(rca) t WHERE claimed) THEN RAISE EXCEPTION 'AB-03 FAIL exact claim retry'; END IF;
 IF EXISTS(SELECT 1 FROM public.fieldwork_claim_task(rcb) t WHERE claimed) THEN RAISE EXCEPTION 'AB-03 FAIL cross-tenant claim'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=rca AND executor_id=other_a)
 OR EXISTS(SELECT 1 FROM public.fieldwork_list_claimable_tasks() t WHERE t.report_id=rca)
 THEN RAISE EXCEPTION 'AB-03 FAIL claim or replay'; END IF;
 RAISE NOTICE 'AB-02/03 PASS: claim list, no manual membership, assignment denial, own claim/replay, cross claim denial';

 -- Designated team member reads and writes notes; cannot steal assignment/review fields.
 PERFORM set_config('request.jwt.claim.sub',member_a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',member_a,'role','authenticated')::text,true);
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=ra)
 OR EXISTS(SELECT 1 FROM public.work_reports WHERE id=rca)
 THEN RAISE EXCEPTION 'AB-04 FAIL member scope'; END IF;
 IF EXISTS(SELECT 1 FROM public.fieldwork_claim_task(rca) t WHERE claimed)
 THEN RAISE EXCEPTION 'AB-04 FAIL sequential competing claim'; END IF;
 UPDATE public.work_reports SET notes='QA member note' WHERE id=ra;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'AB-04 FAIL member notes write'; END IF;
 BEGIN
  UPDATE public.work_reports SET team_members='[]'::jsonb WHERE id=ra;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-04 FAIL team mutation'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  UPDATE public.work_reports SET reviewed_by=member_a,reviewed_at=clock_timestamp(),status='REVIEWED' WHERE id=ra;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-04 FAIL review mutation'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'AB-04 PASS: selected member can read/write notes, assignment/review denied, sequential competing claim denied';

 -- Inactive account with residual JWT cannot read/claim/attend/track or change role.
 PERFORM set_config('request.jwt.claim.sub',inactive_a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',inactive_a,'role','authenticated')::text,true);
 IF EXISTS(SELECT 1 FROM public.work_reports WHERE id=ra) OR EXISTS(SELECT 1 FROM public.projects WHERE id=pa)
 THEN RAISE EXCEPTION 'AB-05 FAIL inactive reads'; END IF;
 BEGIN PERFORM public.fieldwork_list_claimable_tasks(); RAISE EXCEPTION 'AB-05 FAIL inactive list';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.fieldwork_claim_task(rca); RAISE EXCEPTION 'AB-05 FAIL inactive claim';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.fieldwork_commit_attendance(ra,'CHECK_IN',ein); RAISE EXCEPTION 'AB-05 FAIL inactive attendance';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.user_locations(user_id,latitude,longitude,accuracy) VALUES(inactive_a,-6.2,106.8,5);
  RAISE EXCEPTION 'AB-05 FAIL inactive location insert';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'AB-05 PASS: residual inactive-profile JWT denied operational access';

 -- Owner technician: attendance must go through server RPC, progress photos after check-in only.
 PERFORM set_config('request.jwt.claim.sub',tech_a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',tech_a,'role','authenticated')::text,true);
 BEGIN UPDATE public.users SET role='ADMIN' WHERE id=tech_a;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-06 FAIL role escalation'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.work_reports SET status='WORKING',check_in_at=clock_timestamp() WHERE id=ra;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-06 FAIL direct check-in'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.projects SET latitude=-6.201 WHERE id=pa;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-06 FAIL direct pin edit'; END IF;
 BEGIN
  INSERT INTO public.documentation_photos(work_report_id,photo_type,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
  VALUES(ra,'PROGRESS',im,-6.2,106.8,5,0,true,clock_timestamp());
  RAISE EXCEPTION 'AB-06 FAIL progress before check-in';
 EXCEPTION WHEN insufficient_privilege OR object_not_in_prerequisite_state THEN NULL; END;
 IF public.fieldwork_commit_attendance(ra,'CHECK_IN',ein) IS DISTINCT FROM ra THEN RAISE EXCEPTION 'AB-06 FAIL check-in receipt'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=ra AND status::text='WORKING' AND check_in_valid AND check_in_distance=0)
 THEN RAISE EXCEPTION 'AB-06 FAIL check-in state'; END IF;
 SELECT check_in_at INTO ts FROM public.work_reports WHERE id=ra;
 IF public.fieldwork_commit_attendance(ra,'CHECK_IN',ein) IS DISTINCT FROM ra THEN RAISE EXCEPTION 'AB-06 FAIL check-in retry receipt'; END IF;
 IF (SELECT check_in_at FROM public.work_reports WHERE id=ra) IS DISTINCT FROM ts
 OR (SELECT count(*) FROM public.documentation_photos WHERE work_report_id=ra AND photo_type::text='CHECK_IN')<>1
 THEN RAISE EXCEPTION 'AB-06 FAIL duplicate check-in'; END IF;
 BEGIN PERFORM public.fieldwork_commit_attendance(ra,'CHECK_IN',ein||jsonb_build_object('accuracy',6));
  RAISE EXCEPTION 'AB-06 FAIL modified check-in replay';
 EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
 INSERT INTO public.user_locations(user_id,latitude,longitude,accuracy) VALUES(tech_a,-6.2,106.8,5);
 RAISE NOTICE 'AB-06 PASS: role/pin/direct attendance guards, canonical radius, exact retry, location own write';

 INSERT INTO public.documentation_photos(work_report_id,photo_type,photo_tag,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at,metadata)
 VALUES(ra,'PROGRESS',NULL,im,-6.205,106.8,5,0,true,'2000-01-01T00:00:00Z',jsonb_build_object('source','GALLERY'));
 IF NOT EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=ra AND photo_type::text='PROGRESS' AND photo_tag IS NULL
   AND distance_to_project>100 AND NOT is_within_radius AND captured_at>ts
   AND metadata->>'source'='GALLERY' AND metadata->>'locationBasis'='UPLOAD_DEVICE'
   AND metadata->>'timestampBasis'='UPLOAD_TIME' AND metadata->>'sourceTrust'='CLIENT_DECLARED')
 THEN RAISE EXCEPTION 'AB-07 FAIL server progress fields/gallery provenance'; END IF;
 INSERT INTO public.documentation_photos(work_report_id,photo_type,photo_tag,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
 VALUES(ra,'PROGRESS',NULL,im,-6.2,106.8,5,0,true,clock_timestamp());
 BEGIN
  INSERT INTO public.documentation_photos(work_report_id,photo_type,photo_tag,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
  VALUES(ra,'PROGRESS',NULL,im,-6.2,106.8,5,0,true,clock_timestamp());
  RAISE EXCEPTION 'AB-07 FAIL third process-photo slot';
 EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
 BEGIN
  INSERT INTO public.documentation_photos(work_report_id,photo_type,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
  VALUES(ra,'CHECK_OUT',im,-6.2,106.8,5,0,true,clock_timestamp());
  RAISE EXCEPTION 'AB-07 FAIL direct checkout photo';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 INSERT INTO public.treatment_records(work_report_id,application_method,chemical_name,dosage)
 VALUES(ra,'BAITING','QA synthetic','QA synthetic');
 RAISE NOTICE 'AB-07 PASS: gallery provenance, server distance/time, slot cap, direct checkout photo denied, treatment write';

 -- Required PIC info and signatures. Invalid calls must leave no checkout photo.
 FOR change IN SELECT v FROM (VALUES(eout-'customerPhone'),(eout||jsonb_build_object('customerPhone','081234')),
  (eout||jsonb_build_object('customerPhone','+620123456789')), (eout-'customerFeedback'),
  (eout||jsonb_build_object('customerFeedback','[STRICT_BLIND_PIC_REVIEW] [Rating: 6/5]')),
  (eout-'customerSignature'),(eout-'technicianSignature'),(eout||jsonb_build_object('customerName',' '))) b(v)
 LOOP
  BEGIN PERFORM public.fieldwork_commit_attendance(ra,'CHECK_OUT',change);
   RAISE EXCEPTION 'AB-08 FAIL invalid checkout accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=ra AND photo_type::text='CHECK_OUT')
 OR EXISTS(SELECT 1 FROM public.work_reports WHERE id=ra AND check_out_at IS NOT NULL)
 THEN RAISE EXCEPTION 'AB-08 FAIL checkout not atomic'; END IF;
 IF public.fieldwork_commit_attendance(ra,'CHECK_OUT',eout) IS DISTINCT FROM ra THEN RAISE EXCEPTION 'AB-08 FAIL checkout receipt'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=ra AND check_out_valid AND check_out_at IS NOT NULL
  AND customer_feedback IS NULL AND customer_signature=im AND technician_signature=im AND customer_phone='+12025550100'
  AND status::text IN ('COMPLETED','FLAGGED'))
 THEN RAISE EXCEPTION 'AB-08 FAIL checkout state'; END IF;
 IF public.fieldwork_commit_attendance(ra,'CHECK_OUT',eout) IS DISTINCT FROM ra THEN RAISE EXCEPTION 'AB-08 FAIL checkout retry receipt'; END IF;
 IF (SELECT count(*) FROM public.documentation_photos WHERE work_report_id=ra AND photo_type::text='CHECK_OUT')<>1
 THEN RAISE EXCEPTION 'AB-08 FAIL checkout duplicate'; END IF;
 BEGIN PERFORM public.fieldwork_commit_attendance(ra,'CHECK_OUT',eout||jsonb_build_object('customerFeedback','[STRICT_BLIND_PIC_REVIEW] [Rating: 2/5]'));
  RAISE EXCEPTION 'AB-08 FAIL rating replay mutation';
 EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
 BEGIN PERFORM public.fieldwork_read_pic_feedback(ra); RAISE EXCEPTION 'AB-09 FAIL assigned technician PIC read';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN EXECUTE 'SELECT feedback FROM fieldwork_run_r_private.pic_feedback WHERE report_id=$1' INTO actual USING ra;
  RAISE EXCEPTION 'AB-09 FAIL direct private rating read';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.work_reports SET customer_feedback='QA direct mutation' WHERE id=ra;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-09 FAIL legacy rating write'; END IF;
 EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;
 BEGIN
  INSERT INTO public.documentation_photos(work_report_id,photo_type,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
  VALUES(ra,'PROGRESS',im,-6.2,106.8,5,0,true,clock_timestamp());
  RAISE EXCEPTION 'AB-09 FAIL closed report progress write';
 EXCEPTION WHEN insufficient_privilege OR object_not_in_prerequisite_state THEN NULL; END;
 BEGIN UPDATE public.work_reports SET notes='QA closed note mutation' WHERE id=ra;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-09 FAIL closed report notes write'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'AB-08/09 PASS: required PIC/dual signatures, atomic checkout, exact replay, changed rating denied, assigned tech private denial, closed writes denied';

 -- Provisional pin and outside radius use non-hardware synthetic coordinates.
 PERFORM public.fieldwork_commit_attendance(rp,'CHECK_IN',ein);
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=rp AND check_in_valid=false AND status::text='WORKING')
 OR NOT EXISTS(SELECT 1 FROM public.risk_events WHERE work_report_id=rp AND event_type='PROVISIONAL_PIN')
 OR NOT EXISTS(SELECT 1 FROM public.projects WHERE id=pp AND latitude=0 AND longitude=0 AND locked_at IS NULL)
 THEN RAISE EXCEPTION 'AB-10 FAIL provisional pin'; END IF;
 PERFORM public.fieldwork_commit_attendance(rp,'CHECK_OUT',eout);
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=rp AND status::text='FLAGGED' AND check_out_valid=false)
 THEN RAISE EXCEPTION 'AB-10 FAIL mandatory review'; END IF;
 IF public.fieldwork_report_field_issue(rm,'QA synthetic','QA synthetic field issue') IS DISTINCT FROM rm
 THEN RAISE EXCEPTION 'AB-10 FAIL field issue receipt'; END IF;
 IF public.fieldwork_report_field_issue(rm,'QA synthetic','QA synthetic field issue') IS DISTINCT FROM rm
 THEN RAISE EXCEPTION 'AB-10 FAIL field issue retry receipt'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=rm AND status::text='FLAGGED')
 OR (SELECT count(*) FROM public.risk_events WHERE work_report_id=rm AND event_type='FIELD_ISSUE_ESCALATION')<>1
 THEN RAISE EXCEPTION 'AB-10 FAIL field issue persistence'; END IF;
 RAISE NOTICE 'AB-10 PASS: provisional pin stays report-only, forces review; issue retry persists once';

 -- B tech: independent claim and attendance give cross-tenant child fixtures.
 PERFORM set_config('request.jwt.claim.sub',tech_b::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',tech_b,'role','authenticated')::text,true);
 IF EXISTS(SELECT 1 FROM public.work_reports WHERE id=ra) OR EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=ra)
 OR EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=ra) OR EXISTS(SELECT 1 FROM public.risk_events WHERE work_report_id=rp)
 THEN RAISE EXCEPTION 'AB-11 FAIL B isolation'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.fieldwork_claim_task(rcb) t WHERE claimed) THEN RAISE EXCEPTION 'AB-11 FAIL B claim'; END IF;
 PERFORM public.fieldwork_commit_attendance(rb,'CHECK_IN',ein);
 INSERT INTO public.treatment_records(work_report_id,application_method,chemical_name,dosage)
 VALUES(rb,'BAITING','QA synthetic','QA synthetic');
 PERFORM public.fieldwork_commit_attendance(rb,'CHECK_OUT',eout||jsonb_build_object('longitude',106.805,'accuracy',1000));
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=rb AND status::text='FLAGGED' AND check_out_valid=false)
 THEN RAISE EXCEPTION 'AB-11 FAIL strict radius/accuracy independence'; END IF;
 -- Same-tenant authorized member sees child media/treatment but not private feedback.
 PERFORM set_config('request.jwt.claim.sub',member_a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',member_a,'role','authenticated')::text,true);
 IF NOT EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=ra)
 OR NOT EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=ra)
 THEN RAISE EXCEPTION 'AB-11 FAIL member positive child access'; END IF;
 BEGIN PERFORM public.fieldwork_read_pic_feedback(ra); RAISE EXCEPTION 'AB-11 FAIL team member PIC read';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',other_a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_a,'role','authenticated')::text,true);
 IF EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=ra)
 OR EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=ra)
 OR EXISTS(SELECT 1 FROM public.risk_events WHERE work_report_id=rp)
 THEN RAISE EXCEPTION 'AB-11 FAIL nonmember child access'; END IF;
 BEGIN PERFORM public.fieldwork_read_pic_feedback(ra); RAISE EXCEPTION 'AB-11 FAIL nonmember PIC read';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'AB-11 PASS: cross-tenant and nonmember child denial, designated member child access, strict radius, no member rating';

 -- Admin A reads own rating, only own claim event, cannot read B data/forge B tracking.
 PERFORM set_config('request.jwt.claim.sub',adma::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',adma,'role','authenticated')::text,true);
 IF public.fieldwork_read_pic_feedback(ra) IS DISTINCT FROM rating
 OR NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=ra)
 OR (SELECT count(*) FROM public.fieldwork_list_claim_events(100) t WHERE t.report_id=rca)<>1
 OR EXISTS(SELECT 1 FROM public.fieldwork_list_claim_events(100) t WHERE t.report_id=rcb)
 OR EXISTS(SELECT 1 FROM public.work_reports WHERE id=rb)
 OR EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=rb)
 OR EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=rb)
 OR EXISTS(SELECT 1 FROM public.risk_events WHERE work_report_id=rb)
 OR EXISTS(SELECT 1 FROM public.projects WHERE id=pb)
 OR EXISTS(SELECT 1 FROM public.spk WHERE id=spkb)
 OR EXISTS(SELECT 1 FROM public.invites WHERE id=invb)
 OR EXISTS(SELECT 1 FROM public.user_locations WHERE user_id=tech_b)
 OR EXISTS(SELECT 1 FROM public.audit_logs WHERE company_id=cb)
 THEN RAISE EXCEPTION 'AB-12 FAIL Admin A tenant access/claim event count'; END IF;
 BEGIN PERFORM public.fieldwork_read_pic_feedback(rb); RAISE EXCEPTION 'AB-12 FAIL cross-tenant admin rating';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.user_locations(user_id,latitude,longitude,accuracy) VALUES(tech_b,-6.2,106.8,5);
  RAISE EXCEPTION 'AB-12 FAIL cross-tenant location forgery';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.audit_logs(company_id,user_id,user_name,user_role,action,entity_type,details)
  VALUES(ca,tech_a,'QA synthetic','TEKNISI_LAPANGAN','QA','QA','QA forged actor');
  RAISE EXCEPTION 'AB-12 FAIL audit actor forgery';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.risk_config SET review_threshold=review_threshold WHERE id=1;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-12 FAIL tenant admin updated global risk config'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.work_reports SET status='REVIEWED',reviewed_by=adma,reviewed_at=clock_timestamp(),review_notes='QA synthetic review' WHERE id=rp;
  GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-12 FAIL Admin direct review bypass'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.process_status_approval(rp,'REVIEWED',' ');
  RAISE EXCEPTION 'AB-12 FAIL blank review note accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.process_status_approval(rb,'REVIEWED','QA synthetic cross-tenant');
  RAISE EXCEPTION 'AB-12 FAIL cross-tenant review RPC';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.process_status_approval(rp,'REVIEWED','QA synthetic review');
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=rp AND status::text='REVIEWED' AND reviewed_by=adma AND reviewed_at IS NOT NULL AND review_notes='QA synthetic review')
 THEN RAISE EXCEPTION 'AB-12 FAIL Admin review persistence'; END IF;
 BEGIN PERFORM public.process_status_approval(rp,'REVIEWED','QA duplicate review');
  RAISE EXCEPTION 'AB-12 FAIL duplicate review accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.admin_set_user_active(tech_b,false); RAISE EXCEPTION 'AB-12 FAIL cross-tenant disable';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.admin_set_user_active(adma,false); RAISE EXCEPTION 'AB-12 FAIL self-disable';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.admin_set_user_active(inactive_a,true);
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=inactive_a AND is_active)
 THEN RAISE EXCEPTION 'AB-12 FAIL confirmed fixture reactivation'; END IF;
 PERFORM public.admin_set_user_active(inactive_a,false);
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=inactive_a AND NOT is_active)
 THEN RAISE EXCEPTION 'AB-12 FAIL fixture deactivation'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.invites WHERE id=inva AND company_id=ca)
 THEN RAISE EXCEPTION 'AB-12 FAIL Admin own invite read'; END IF;
 BEGIN INSERT INTO public.invites(company_id,payload) VALUES(ca,'{}'); RAISE EXCEPTION 'AB-12 FAIL direct invite creation';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.work_reports SET notes='QA cross-tenant mutation' WHERE id=rb;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'AB-12 FAIL Admin cross-tenant report update'; END IF;
 RAISE NOTICE 'AB-12 PASS: Admin same-tenant PIC/claim/review; cross-tenant rows/RPC/tracking and audit spoof/global config mutation denied';

 -- ERP Owner is tenant-scoped, not system MASTER.
 PERFORM set_config('request.jwt.claim.sub',owner_a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_a,'role','authenticated')::text,true);
 IF public.fieldwork_read_pic_feedback(ra) IS DISTINCT FROM rating
 OR EXISTS(SELECT 1 FROM public.work_reports WHERE id=rb)
 OR EXISTS(SELECT 1 FROM public.projects WHERE id=pb)
 OR EXISTS(SELECT 1 FROM public.spk WHERE id=spkb)
 OR EXISTS(SELECT 1 FROM public.invites WHERE id=invb)
 OR EXISTS(SELECT 1 FROM public.user_locations WHERE user_id=tech_b)
 OR EXISTS(SELECT 1 FROM public.audit_logs WHERE company_id=cb)
 THEN RAISE EXCEPTION 'AB-13 FAIL ERP Owner tenant isolation'; END IF;
 BEGIN PERFORM public.fieldwork_read_pic_feedback(rb); RAISE EXCEPTION 'AB-13 FAIL ERP Owner cross-tenant PIC';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',admb::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admb,'role','authenticated')::text,true);
 IF public.fieldwork_read_pic_feedback(rb) IS DISTINCT FROM rating
 OR (SELECT count(*) FROM public.fieldwork_list_claim_events(100) t WHERE t.report_id=rcb)<>1
 OR EXISTS(SELECT 1 FROM public.fieldwork_list_claim_events(100) t WHERE t.report_id=rca)
 THEN RAISE EXCEPTION 'AB-13 FAIL B Admin positive control / isolation'; END IF;
 RAISE NOTICE 'AB-13 PASS: ERP Owner tenant scope; B Admin positive control';
 EXECUTE 'RESET ROLE';
 -- Check exact owner-visible postconditions only, never return data or evidence text.
 IF (SELECT count(*) FROM fieldwork_run_r_private.pic_feedback q WHERE q.report_id=ra AND q.feedback=rating AND q.source='SIGNED_CHECKOUT')<>1
 OR (SELECT count(*) FROM fieldwork_claim_internal.claim_events WHERE report_id=rca)<>1
 OR (SELECT count(*) FROM fieldwork_claim_internal.claim_events WHERE report_id=rcb)<>1
 OR EXISTS(SELECT 1 FROM public.work_reports WHERE id IN(ra,rb,rp) AND customer_feedback IS NOT NULL)
 THEN RAISE EXCEPTION 'AB-14 FAIL private persistence or duplicate event'; END IF;
 -- Inner subtransaction always rolls back all synthetic fixture writes on success.
 RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='AB_SYNTHETIC_ROLLBACK_OK';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
  IF SQLERRM<>'AB_SYNTHETIC_ROLLBACK_OK' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM public.projects) OR EXISTS(SELECT 1 FROM public.work_reports)
 OR EXISTS(SELECT 1 FROM public.invites) OR EXISTS(SELECT 1 FROM public.spk)
 OR EXISTS(SELECT 1 FROM fieldwork_run_r_private.pic_feedback)
 OR EXISTS(SELECT 1 FROM fieldwork_claim_internal.claim_events)
 THEN RAISE EXCEPTION 'AB-14 FAIL fixture rollback'; END IF;
 RAISE NOTICE 'AB-14 PASS: private row/event cardinality and no synthetic report/claim/PIC residue';
END;
$ab_runtime$;
SELECT jsonb_build_object('status','PASS_SQL_ROLE_RUNTIME_ONLY','groups_passed',15,
 'fixtures_rolled_back',true,'actual_http_auth_storage_concurrency_device_uat','NOT_RUN',
 'business_projects_remaining',(SELECT count(*) FROM public.projects),
 'reports_remaining',(SELECT count(*) FROM public.work_reports),
 'private_reviews_remaining',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback),
 'claim_events_remaining',(SELECT count(*) FROM fieldwork_claim_internal.claim_events)) AS run_ab_clone_runtime;
ROLLBACK;
