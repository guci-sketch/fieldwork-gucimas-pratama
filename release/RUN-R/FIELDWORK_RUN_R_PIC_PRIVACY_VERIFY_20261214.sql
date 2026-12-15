-- Read-only aggregate verification on the correct project AFTER APPLY. No customer text returned.
SELECT jsonb_build_object(
 'storage_installed',to_regclass('fieldwork_run_r_private.pic_feedback') IS NOT NULL,
 'rls_enabled',(SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('fieldwork_run_r_private.pic_feedback')),
 'legacy_nonnull',(SELECT count(*) FROM public.work_reports WHERE customer_feedback IS NOT NULL),
 'legacy_null_guard',EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.work_reports'::regclass AND conname='fieldwork_r_feedback_private' AND convalidated),
 'read_rpc',to_regprocedure('public.fieldwork_read_pic_feedback(uuid)') IS NOT NULL,
 'anon_rpc_execute',has_function_privilege('anon','public.fieldwork_read_pic_feedback(uuid)','EXECUTE'),
 'authenticated_rpc_execute',has_function_privilege('authenticated','public.fieldwork_read_pic_feedback(uuid)','EXECUTE'),
 'anon_private_schema',has_schema_privilege('anon','fieldwork_run_r_private','USAGE'),
 'authenticated_private_schema',has_schema_privilege('authenticated','fieldwork_run_r_private','USAGE'),
 'authenticated_private_read',has_table_privilege('authenticated','fieldwork_run_r_private.pic_feedback','SELECT'),
 'authenticated_private_write',has_table_privilege('authenticated','fieldwork_run_r_private.pic_feedback','INSERT,UPDATE,DELETE'),
 'service_role_private_schema',has_schema_privilege('service_role','fieldwork_run_r_private','USAGE'),
 'anon_private_table',has_table_privilege('anon','fieldwork_run_r_private.pic_feedback','SELECT,INSERT,UPDATE,DELETE'),
 'private_realtime',EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='fieldwork_run_r_private'),
 'attendance_has_rating_marker',position('STRICT_BLIND_PIC_REVIEW' in pg_get_functiondef('public.fieldwork_commit_attendance(uuid,text,jsonb)'::regprocedure))>0,
 'stored_reviews',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback),
 'legacy_reviews_migrated',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback WHERE source='LEGACY'),
 'new_signed_reviews',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback WHERE source='SIGNED_CHECKOUT'),
 'fixtures_remaining',(SELECT count(*) FROM public.projects WHERE project_name IN ('QA_RUN_R_PIC_TEMP','QA_RUN_R_EMPTY_TEMP')),
 'multiple_admin_tenants',(SELECT count(DISTINCT company_id)>1 FROM public.users WHERE is_active AND role::text IN('ADMIN','SUPERADMIN')),
 'completed_missing_private_feedback',(SELECT count(*) FROM public.work_reports w WHERE status::text IN('COMPLETED','FLAGGED','REVIEWED') AND check_out_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM fieldwork_run_r_private.pic_feedback p WHERE p.report_id=w.id AND nullif(btrim(p.feedback),'') IS NOT NULL))
) AS run_r_verify;
