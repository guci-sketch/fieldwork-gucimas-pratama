SELECT jsonb_build_object(
 'attendance_hash',md5(regexp_replace(replace(prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g')),
 'expected_hash','f08d03cc5bb644f618975f54b6721391',
 'phone_guard_installed',strpos(prosrc,'RUN-X: canonical E.164 PIC')>0,
 'security_definer',prosecdef,
 'pinned_search_path',coalesce('search_path=""'=ANY(proconfig),false),
 'anon_execute',has_function_privilege('anon',oid,'EXECUTE'),
 'authenticated_execute',has_function_privilege('authenticated',oid,'EXECUTE'),
 'private_feedback_reference',strpos(prosrc,'fieldwork_run_r_private.pic_feedback')>0
) AS run_x_verify FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');
