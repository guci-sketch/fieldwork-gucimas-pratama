-- Fieldwork Skripsi RUN-X: PIC phone required, existing RUN-R privacy retained.
-- Execute the entire file, not a selected fragment. No historical rows are updated.
-- Requires RUN-R V2 installed. Abort safely if installed function differs.
BEGIN;
DO $run_x$
DECLARE d text; old_piece text := $anchor$   nullif(btrim(p_evidence->>'customerName'),'') IS NULL
$anchor$;
 new_piece text := $replace$   nullif(btrim(p_evidence->>'customerName'),'') IS NULL
   -- RUN-X: canonical E.164 PIC destination is mandatory on new checkout.
   OR NOT coalesce((p_evidence->>'customerPhone') ~ '^\+[1-9][0-9]{7,14}$',false)
   OR (coalesce((p_evidence->>'customerPhone') LIKE '+62%',false)
       AND NOT coalesce((p_evidence->>'customerPhone') ~ '^\+628[1-9][0-9]{7,10}$',false))
$replace$;
 old_hash text := '0e073625ce0fa4606f34b1feb26df798'; new_hash text := 'f08d03cc5bb644f618975f54b6721391';
 p record; q record; current_hash text;
BEGIN
 SELECT oid,prosrc,proowner,proacl,prosecdef,proconfig,prorettype INTO p
 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');
 IF NOT FOUND OR NOT p.prosecdef OR p.prorettype<>'uuid'::regtype OR
 NOT coalesce('search_path=""'=ANY(p.proconfig),false) OR
 has_function_privilege('anon',p.oid,'EXECUTE') OR
 NOT has_function_privilege('authenticated',p.oid,'EXECUTE') OR
 to_regclass('fieldwork_run_r_private.pic_feedback') IS NULL THEN
   RAISE EXCEPTION 'RUN-X requires intact RUN-R V2 contract'; END IF;
 current_hash:=md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g'));
 IF current_hash=new_hash THEN RAISE NOTICE 'Target attendance version already installed'; RETURN; END IF;
 IF current_hash<>old_hash THEN RAISE EXCEPTION 'RUN-X unexpected attendance hash: %',current_hash; END IF;
 d:=replace(pg_get_functiondef(p.oid),chr(13)||chr(10),chr(10));
 IF (length(d)-length(replace(d,old_piece,'')))/length(old_piece)<>1 THEN
   RAISE EXCEPTION 'RUN-X patch anchor mismatch'; END IF;
 EXECUTE replace(d,old_piece,new_piece);
 SELECT prosrc,proowner,proacl,prosecdef,proconfig,prorettype INTO q
 FROM pg_catalog.pg_proc WHERE oid=p.oid;
 IF NOT FOUND OR q.proowner<>p.proowner OR q.proacl IS DISTINCT FROM p.proacl
 OR q.prosecdef IS DISTINCT FROM p.prosecdef OR q.proconfig IS DISTINCT FROM p.proconfig
 OR q.prorettype<>p.prorettype OR
 md5(regexp_replace(replace(q.prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g'))<>new_hash
 THEN RAISE EXCEPTION 'RUN-X post-patch contract verification failed'; END IF;
END;
$run_x$;
SELECT jsonb_build_object(
 'attendance_hash',md5(regexp_replace(replace(prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g')),
 'expected_hash','f08d03cc5bb644f618975f54b6721391',
 'security_definer',prosecdef,
 'anon_execute',has_function_privilege('anon',oid,'EXECUTE'),
 'authenticated_execute',has_function_privilege('authenticated',oid,'EXECUTE'),
 'private_feedback_reference',strpos(prosrc,'fieldwork_run_r_private.pic_feedback')>0,
 'phone_guard_installed',strpos(prosrc,'RUN-X: canonical E.164 PIC')>0
) AS run_x_verify FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');
ROLLBACK;
