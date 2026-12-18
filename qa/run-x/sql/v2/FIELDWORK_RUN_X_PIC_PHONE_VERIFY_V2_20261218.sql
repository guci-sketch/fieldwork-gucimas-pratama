-- RUN-X V2 read-only verification. No changes to the database.
BEGIN READ ONLY;
SET LOCAL standard_conforming_strings = on;
SET LOCAL search_path = pg_catalog;
SELECT jsonb_build_object(
 'attendance_exists',p.oid IS NOT NULL,
 'attendance_hash',md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g')),
 'expected_hash','f08d03cc5bb644f618975f54b6721391',
 'hash_matches',coalesce(md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g'))='f08d03cc5bb644f618975f54b6721391',false),
 'security_definer',p.prosecdef,
 'pinned_search_path',coalesce('search_path=""'=ANY(p.proconfig),false),
 'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
 'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),
 'private_feedback_reference',coalesce(strpos(p.prosrc,'fieldwork_run_r_private.pic_feedback')>0,false),
 'phone_guard_installed',coalesce(strpos(p.prosrc,'RUN-X: canonical E.164 PIC')>0,false),
 'private_feedback_rls',(SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid=to_regclass('fieldwork_run_r_private.pic_feedback')),
 'work_reports_rls',(SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid=to_regclass('public.work_reports'))
) AS run_x_v2_verify
FROM (SELECT to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)') AS rpc_oid) q
LEFT JOIN pg_catalog.pg_proc p ON p.oid=q.rpc_oid;
ROLLBACK;
