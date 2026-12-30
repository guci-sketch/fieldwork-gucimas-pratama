-- QA target vetulrmhalclmfbbzxrb only. All synthetic fixture changes rollback.
BEGIN;
SET LOCAL statement_timeout='60s';
SET LOCAL lock_timeout='5s';
CREATE TEMP TABLE aj_test_result(test text PRIMARY KEY, pass boolean NOT NULL);
CREATE TEMP TABLE aj_vars(k text PRIMARY KEY, v uuid);
GRANT ALL ON aj_test_result,aj_vars TO anon,authenticated,service_role;
INSERT INTO aj_vars VALUES
('c1','00000000-0000-4000-8000-00000000a101'),('c2','00000000-0000-4000-8000-00000000a102'),
('admin','00000000-0000-4000-8000-00000000a103'),('tech','00000000-0000-4000-8000-00000000a104'),
('other','00000000-0000-4000-8000-00000000a105'),('inactive','00000000-0000-4000-8000-00000000a106'),
('idle','00000000-0000-4000-8000-00000000a107'),('project','00000000-0000-4000-8000-00000000a108'),
('report','00000000-0000-4000-8000-00000000a109');
-- Must not run in any populated/production database.
DO $$ BEGIN
IF current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='fieldwork_aj_cleanup_private')
 OR EXISTS(SELECT 1 FROM public.companies) OR EXISTS(SELECT 1 FROM public.users) OR EXISTS(SELECT 1 FROM auth.users)
 OR EXISTS(SELECT 1 FROM public.work_reports) THEN RAISE EXCEPTION 'QA ONLY: test requires empty disposable clone'; END IF;
END $$;
INSERT INTO public.companies(id,company_name,company_slug,status)
VALUES ('00000000-0000-4000-8000-00000000a101','QA synthetic tenant A','qa-aj-synthetic-a','ACTIVE'),
('00000000-0000-4000-8000-00000000a102','QA synthetic tenant B','qa-aj-synthetic-b','ACTIVE');
-- No password/refresh token, emails use reserved invalid domain, transaction never commits.
INSERT INTO auth.users(id,email,email_confirmed_at,aud,role,raw_app_meta_data,raw_user_meta_data)
SELECT v,k||'@run-aj.invalid',now(),'authenticated','authenticated','{}','{}'
FROM aj_vars WHERE k IN('admin','tech','other','inactive','idle');
INSERT INTO public.users(id,company_id,name,email,role,is_active)
SELECT v,CASE WHEN k='other' THEN '00000000-0000-4000-8000-00000000a102'::uuid ELSE '00000000-0000-4000-8000-00000000a101'::uuid END,'QA '||k,k||'@run-aj.invalid',
 CASE WHEN k IN('admin','other','inactive') THEN 'ADMIN'::public.user_role ELSE 'TEKNISI_LAPANGAN'::public.user_role END,k<>'inactive'
FROM aj_vars WHERE k IN('admin','tech','other','inactive','idle');
INSERT INTO public.projects(id,company_id,project_name,client_name,address,latitude,longitude,work_date,created_by)
VALUES ('00000000-0000-4000-8000-00000000a108','00000000-0000-4000-8000-00000000a101','QA synthetic project','QA legacy customer','Synthetic test address',-6.2,106.8,current_date,'00000000-0000-4000-8000-00000000a103');
INSERT INTO public.work_reports(id,company_id,project_id,executor_id)
VALUES ('00000000-0000-4000-8000-00000000a109','00000000-0000-4000-8000-00000000a101','00000000-0000-4000-8000-00000000a108','00000000-0000-4000-8000-00000000a104');
INSERT INTO public.risk_config(id) VALUES (1);
INSERT INTO public.schema_migrations(name,applied_at) VALUES('QA_OWNER_LEDGER_ROLLBACK',now());
INSERT INTO aj_test_result VALUES ('01_ledger_owner_write',EXISTS(SELECT 1 FROM public.schema_migrations WHERE name='QA_OWNER_LEDGER_ROLLBACK'));
SET LOCAL ROLE service_role;
INSERT INTO public.schema_migrations(name,applied_at) VALUES ('QA_SERVICE_LEDGER_ROLLBACK',now());
INSERT INTO aj_test_result VALUES ('02_ledger_service_write',EXISTS(SELECT 1 FROM public.schema_migrations WHERE name='QA_SERVICE_LEDGER_ROLLBACK'));
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM 1 FROM public.schema_migrations; INSERT INTO aj_test_result VALUES('03_anon_ledger_denied',false);
 EXCEPTION WHEN insufficient_privilege THEN INSERT INTO aj_test_result VALUES('03_anon_ledger_denied',true); END;
 BEGIN PERFORM public.fieldwork_customer_directory_list('00000000-0000-4000-8000-00000000a101'); INSERT INTO aj_test_result VALUES('04_anon_directory_denied',false);
 EXCEPTION WHEN insufficient_privilege THEN INSERT INTO aj_test_result VALUES('04_anon_directory_denied',true); END;
 BEGIN PERFORM public.fieldwork_qa_cleanup_hidden('00000000-0000-4000-8000-00000000a101'); INSERT INTO aj_test_result VALUES('05_anon_cleanup_denied',false);
 EXCEPTION WHEN insufficient_privilege THEN INSERT INTO aj_test_result VALUES('05_anon_cleanup_denied',true); END;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000a103',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000a103","role":"authenticated"}',true);
DO $$ DECLARE cid uuid:='00000000-0000-4000-8000-00000000a101'; u uuid; j jsonb;
BEGIN
 BEGIN PERFORM 1 FROM public.schema_migrations; INSERT INTO aj_test_result VALUES('06_auth_ledger_denied',false);
 EXCEPTION WHEN insufficient_privilege THEN INSERT INTO aj_test_result VALUES('06_auth_ledger_denied',true); END;
 u:=public.fieldwork_customer_directory_mutate(cid,'create',NULL,NULL,'{"name":"QA Manual Customer","address":"Synthetic address","category":"PCO","latitude":0,"longitude":106.8}');
 INSERT INTO aj_vars VALUES('customer',u);
 j:=public.fieldwork_customer_directory_list(cid);
 INSERT INTO aj_test_result VALUES('07_admin_manual_customer_create_list',jsonb_array_length(j)=1 AND (j->0->>'id')::uuid=u AND (j->0->>'revision')::int=1);
 PERFORM public.fieldwork_customer_directory_mutate(cid,'update',u,1,'{"name":"QA Renamed Customer","address":"Synthetic address","category":"PCO"}');
 j:=public.fieldwork_customer_directory_list(cid);
 INSERT INTO aj_test_result VALUES('08_update_alias_preserved',j->0->'aliases' @> '["qa_manual_customer","qa_renamed_customer"]'::jsonb AND (j->0->>'revision')::int=2);
 BEGIN PERFORM public.fieldwork_customer_directory_mutate(cid,'update',u,1,'{"name":"Stale","address":"Synthetic address","category":"PCO"}'); INSERT INTO aj_test_result VALUES('09_stale_revision_rejected',false);
 EXCEPTION WHEN serialization_failure THEN INSERT INTO aj_test_result VALUES('09_stale_revision_rejected',true); END;
 BEGIN PERFORM public.fieldwork_customer_directory_mutate(cid,'create',NULL,NULL,'{"name":" QA Renamed Customer ","address":"Synthetic address","category":"PCO"}'); INSERT INTO aj_test_result VALUES('10_duplicate_customer_rejected',false);
 EXCEPTION WHEN unique_violation THEN INSERT INTO aj_test_result VALUES('10_duplicate_customer_rejected',true); END;
 BEGIN PERFORM public.fieldwork_customer_directory_mutate(cid,'create',NULL,NULL,'{"name":"Invalid pin","address":"Synthetic address","category":"PCO","latitude":0,"longitude":0}'); INSERT INTO aj_test_result VALUES('11_zero_pin_rejected',false);
 EXCEPTION WHEN invalid_parameter_value THEN INSERT INTO aj_test_result VALUES('11_zero_pin_rejected',true); END;
 BEGIN PERFORM public.fieldwork_customer_directory_list('00000000-0000-4000-8000-00000000a102'); INSERT INTO aj_test_result VALUES('12_cross_tenant_denied',false);
 EXCEPTION WHEN insufficient_privilege THEN INSERT INTO aj_test_result VALUES('12_cross_tenant_denied',true); END;
END $$;
RESET ROLE;
-- Register owner-verified synthetic fixtures only.
SELECT fieldwork_aj_cleanup_private.enroll((SELECT v FROM aj_vars WHERE k='c1'),'CUSTOMER',(SELECT v FROM aj_vars WHERE k='customer'),'RUN-AJ-CLONE','Synthetic rollback fixture');
SELECT fieldwork_aj_cleanup_private.enroll((SELECT v FROM aj_vars WHERE k='c1'),'USER',(SELECT v FROM aj_vars WHERE k='idle'),'RUN-AJ-CLONE','Synthetic rollback fixture');
SELECT fieldwork_aj_cleanup_private.enroll((SELECT v FROM aj_vars WHERE k='c1'),'USER',(SELECT v FROM aj_vars WHERE k='tech'),'RUN-AJ-CLONE','Synthetic rollback fixture');
SET LOCAL ROLE authenticated;
DO $$ DECLARE cid uuid:='00000000-0000-4000-8000-00000000a101'; customer uuid; idle uuid; tech uuid; sel jsonb; plan jsonb; receipt jsonb; j jsonb;
BEGIN
 SELECT v INTO customer FROM aj_vars WHERE k='customer'; SELECT v INTO idle FROM aj_vars WHERE k='idle'; SELECT v INTO tech FROM aj_vars WHERE k='tech';
 sel:=jsonb_build_array(jsonb_build_object('entityType','CUSTOMER','entityId',customer,'revision',1),jsonb_build_object('entityType','USER','entityId',idle,'revision',1));
 plan:=public.fieldwork_qa_cleanup_preview(cid,'archive',sel);
 receipt:=public.fieldwork_qa_cleanup_apply(cid,(plan->>'token')::uuid);
 INSERT INTO aj_test_result VALUES('13_bulk_archive_two',jsonb_array_length(receipt->'items')=2);
 INSERT INTO aj_test_result VALUES('14_bulk_apply_idempotent',public.fieldwork_qa_cleanup_apply(cid,(plan->>'token')::uuid)=receipt);
 j:=public.fieldwork_customer_directory_list(cid);
 INSERT INTO aj_test_result VALUES('15_archived_customer_retained',jsonb_array_length(j)=1 AND j->0->>'archived_at' IS NOT NULL);
 sel:=jsonb_build_array(jsonb_build_object('entityType','CUSTOMER','entityId',customer,'revision',2),jsonb_build_object('entityType','USER','entityId',idle,'revision',2));
 plan:=public.fieldwork_qa_cleanup_preview(cid,'restore',sel);
 receipt:=public.fieldwork_qa_cleanup_apply(cid,(plan->>'token')::uuid);
 INSERT INTO aj_test_result VALUES('16_bulk_restore_two',jsonb_array_length(receipt->'items')=2 AND (public.fieldwork_customer_directory_list(cid)->0->>'archived_at') IS NULL);
 BEGIN
  PERFORM public.fieldwork_qa_cleanup_preview(cid,'archive',jsonb_build_array(jsonb_build_object('entityType','USER','entityId',tech,'revision',1)));
  INSERT INTO aj_test_result VALUES('17_open_assignment_cleanup_blocked',false);
 EXCEPTION WHEN SQLSTATE '55000' THEN INSERT INTO aj_test_result VALUES('17_open_assignment_cleanup_blocked',true); END;
END $$;
RESET ROLE;
INSERT INTO aj_test_result VALUES ('18_user_restore_preserves_auth', (SELECT is_active FROM public.users WHERE id=(SELECT v FROM aj_vars WHERE k='idle')) AND EXISTS(SELECT 1 FROM auth.users WHERE id=(SELECT v FROM aj_vars WHERE k='idle')));
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000a106',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000a106","role":"authenticated"}',true);
DO $$ BEGIN
 BEGIN PERFORM public.fieldwork_customer_directory_list('00000000-0000-4000-8000-00000000a101'); INSERT INTO aj_test_result VALUES('19_inactive_admin_denied',false);
 EXCEPTION WHEN insufficient_privilege THEN INSERT INTO aj_test_result VALUES('19_inactive_admin_denied',true); END;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000a104',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000a104","role":"authenticated"}',true);
DO $$ DECLARE rid uuid:='00000000-0000-4000-8000-00000000a109'; cid uuid:='00000000-0000-4000-8000-00000000a101';
 img text:='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJvsAAAAASUVORK5CYII=';
 evidence jsonb; co jsonb; i int;
BEGIN
 BEGIN PERFORM public.fieldwork_customer_directory_list(cid); INSERT INTO aj_test_result VALUES('20_technician_directory_denied',false);
 EXCEPTION WHEN insufficient_privilege THEN INSERT INTO aj_test_result VALUES('20_technician_directory_denied',true); END;
 BEGIN PERFORM public.fieldwork_qa_cleanup_hidden(cid); INSERT INTO aj_test_result VALUES('21_technician_cleanup_denied',false);
 EXCEPTION WHEN insufficient_privilege THEN INSERT INTO aj_test_result VALUES('21_technician_cleanup_denied',true); END;
 evidence:=jsonb_build_object('latitude',-6.2,'longitude',106.8,'accuracy',10,'photoDataUrl',img,'photoTag','BEFORE');
 INSERT INTO aj_test_result VALUES('22_gps_off_checkin',public.fieldwork_commit_attendance(rid,'CHECK_IN',evidence)=rid);
 INSERT INTO aj_test_result VALUES('23_checkin_retry',public.fieldwork_commit_attendance(rid,'CHECK_IN',evidence)=rid);
 co:=jsonb_build_object('latitude',-6.2,'longitude',106.8,'accuracy',10,'photoDataUrl',img,'photoTag','AFTER','customerName','QA PIC','customerPhone','+12025550123','customerFeedback','[STRICT_BLIND_PIC_REVIEW] [Rating: 5/5]','customerSignature',img,'technicianSignature',img);
 FOR i IN 1..5 LOOP
  INSERT INTO public.documentation_photos(work_report_id,photo_type,photo_tag,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
   VALUES(rid,'PROGRESS',CASE WHEN i=1 THEN 'BEFORE' ELSE NULL END,img,-6.2,106.8,10,0,true,clock_timestamp());
 END LOOP;
 BEGIN PERFORM public.fieldwork_commit_attendance(rid,'CHECK_OUT',co); INSERT INTO aj_test_result VALUES('24_five_work_photos_rejected',false);
 EXCEPTION WHEN SQLSTATE '55000' THEN INSERT INTO aj_test_result VALUES('24_five_work_photos_rejected',SQLERRM='FIELDWORK_PROGRESS_PHOTOS_REQUIRED'); END;
 INSERT INTO public.documentation_photos(work_report_id,photo_type,photo_tag,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
 VALUES(rid,'PROGRESS','AFTER',img,-6.2,106.8,10,0,true,clock_timestamp());
 BEGIN
  INSERT INTO public.documentation_photos(work_report_id,photo_type,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
  VALUES(rid,'PROGRESS',img,-6.2,106.8,10,0,true,clock_timestamp());
  INSERT INTO aj_test_result VALUES('25_seventh_work_photo_rejected',false);
 EXCEPTION WHEN SQLSTATE '55000' THEN INSERT INTO aj_test_result VALUES('25_seventh_work_photo_rejected',true); END;
 INSERT INTO aj_test_result VALUES('26_six_work_photos_checkout',public.fieldwork_commit_attendance(rid,'CHECK_OUT',co)=rid);
 INSERT INTO aj_test_result VALUES('27_checkout_retry',public.fieldwork_commit_attendance(rid,'CHECK_OUT',co)=rid);
END $$;
RESET ROLE;
INSERT INTO aj_test_result VALUES('28_exact_six_plus_two_photos',(SELECT count(*)=8 AND count(*) FILTER(WHERE photo_type='PROGRESS')=6 AND count(*) FILTER(WHERE photo_type='CHECK_IN')=1 AND count(*) FILTER(WHERE photo_type='CHECK_OUT')=1 FROM public.documentation_photos));
INSERT INTO aj_test_result VALUES('29_private_pic_feedback',(SELECT count(*)=1 FROM fieldwork_run_r_private.pic_feedback) AND (SELECT customer_feedback IS NULL AND check_out_at IS NOT NULL FROM public.work_reports LIMIT 1));
INSERT INTO aj_test_result VALUES('30_gps_off_no_assessment',(SELECT count(*)=0 FROM fieldwork_ah_private.attendance_assessments) AND (SELECT count(*)=0 FROM fieldwork_ah_private.attendance_challenges));
SELECT jsonb_build_object('evidence','SQL_ROLE_SIMULATION_SYNTHETIC_ROLLBACK_NOT_REAL_DEVICE_OR_AUTH_SIGNIN','pass_count',count(*) FILTER(WHERE pass),'total',count(*),'details',jsonb_agg(jsonb_build_object('test',test,'pass',pass) ORDER BY test)) AS run_aj_qa_runtime FROM aj_test_result;
ROLLBACK;
