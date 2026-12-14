-- RUN-Q read-only, run on correct shared dummy Supabase project. No schema/data mutation.
-- Review effective privileges, not just RLS ON. Do not share account secrets or feedback text.
SELECT jsonb_build_object(
  'work_reports_rls_enabled', (SELECT relrowsecurity FROM pg_class WHERE oid='public.work_reports'::regclass),
  'acl', (SELECT jsonb_agg(jsonb_build_object(
    'role', r, 'table_select', has_table_privilege(r,'public.work_reports','SELECT'),
    'feedback_column_select', has_column_privilege(r,'public.work_reports','customer_feedback','SELECT'),
    'feedback_column_update', has_column_privilege(r,'public.work_reports','customer_feedback','UPDATE')
  )) FROM unnest(ARRAY['anon','authenticated','service_role']::text[]) r),
  'attendance_rpc', (SELECT jsonb_build_object(
    'installed', true, 'security_definer', p.prosecdef,
    'authenticated_execute', has_function_privilege('authenticated',p.oid,'EXECUTE'),
    'anon_execute', has_function_privilege('anon',p.oid,'EXECUTE'),
    'contains_pic_rating_marker', position('STRICT_BLIND_PIC_REVIEW' in pg_get_functiondef(p.oid))>0,
    'contains_feedback_field', position('customerFeedback' in pg_get_functiondef(p.oid))>0
  ) FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)')),
  'completed_aggregate', (SELECT jsonb_build_object(
    'total',count(*),
    'missing_client_signature',count(*) FILTER (WHERE coalesce(customer_signature,'')=''),
    'missing_technician_signature',count(*) FILTER (WHERE coalesce(technician_signature,'')=''),
    'missing_pic_feedback',count(*) FILTER (WHERE coalesce(customer_feedback,'')=''),
    'strict_marker_and_rating',count(*) FILTER (WHERE customer_feedback ~ '^\[STRICT_BLIND_PIC_REVIEW\] \[Rating: [1-5]/5\]($| )')
  ) FROM public.work_reports WHERE status::text IN ('COMPLETED','FLAGGED','REVIEWED'))
) AS run_q_pic_privacy;
