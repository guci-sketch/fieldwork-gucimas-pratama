-- RUN-X V2 / REVERT: mandatory PIC phone. Run the entire file.
-- Never run if database identity is uncertain. No rows or RLS/policies modified.
BEGIN;
SET LOCAL standard_conforming_strings = on;
SET LOCAL search_path = pg_catalog;

DO $run_x_v2$
DECLARE
  v_before pg_catalog.pg_proc%ROWTYPE;
  v_after pg_catalog.pg_proc%ROWTYPE;
  v_body text;
  v_target text;
  v_hash text;
  v_guard text := repeat(' ',3) || $line$-- RUN-X: canonical E.164 PIC destination is mandatory on new checkout.$line$ || chr(10) ||
   repeat(' ',3) || $line$OR NOT coalesce((p_evidence->>'customerPhone') ~ '^\+[1-9][0-9]{7,14}$',false)$line$ || chr(10) ||
   repeat(' ',3) || $line$OR (coalesce((p_evidence->>'customerPhone') LIKE '+62%',false)$line$ || chr(10) ||
   repeat(' ',7) || $line$AND NOT coalesce((p_evidence->>'customerPhone') ~ '^\+628[1-9][0-9]{7,10}$',false))$line$ || chr(10);
  v_position integer := 3580;
  v_old_hash CONSTANT text := 'f08d03cc5bb644f618975f54b6721391';
  v_new_hash CONSTANT text := '0e073625ce0fa4606f34b1feb26df798';
BEGIN
  SELECT * INTO v_before FROM pg_catalog.pg_proc
  WHERE oid = to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');
  IF NOT FOUND THEN RAISE EXCEPTION 'RUN-X V2: attendance RPC not found'; END IF;
  IF v_before.prokind <> 'f' OR NOT v_before.prosecdef
     OR v_before.prorettype <> 'uuid'::regtype
     OR v_before.prolang <> (SELECT oid FROM pg_catalog.pg_language WHERE lanname='plpgsql')
     OR v_before.proargnames IS DISTINCT FROM ARRAY['p_report_id','p_action','p_evidence']::text[]
     OR NOT coalesce('search_path=""'=ANY(v_before.proconfig),false)
     OR has_function_privilege('anon',v_before.oid,'EXECUTE')
     OR NOT has_function_privilege('authenticated',v_before.oid,'EXECUTE')
     OR to_regclass('fieldwork_run_r_private.pic_feedback') IS NULL
  THEN RAISE EXCEPTION 'RUN-X V2: existing RPC contract differs; no change'; END IF;

  -- Canonicalize exactly as RUN-R VERIFY. Position is valid only for the known body hash.
  v_body := regexp_replace(replace(v_before.prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g');
  v_hash := md5(v_body);
  IF v_hash = v_new_hash THEN
     RAISE NOTICE 'RUN-X V2: target already installed';
     RETURN;
  END IF;
  IF v_hash <> v_old_hash THEN
     RAISE EXCEPTION 'RUN-X V2: source hash mismatch: expected %, observed %',v_old_hash,v_hash;
  END IF;
  v_target := overlay(v_body placing '' from v_position for length(v_guard));
  IF md5(v_target) <> v_new_hash THEN
     RAISE EXCEPTION 'RUN-X V2: pre-DDL target hash mismatch: expected %, observed %',v_new_hash,md5(v_target);
  END IF;
  -- Explicit known signature and safely quoted body. No pg_get_functiondef text matching.
  EXECUTE format(
    'CREATE OR REPLACE FUNCTION public.fieldwork_commit_attendance(p_report_id uuid,p_action text,p_evidence jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO %L AS %L',
    '',v_target
  );
  SELECT * INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_before.oid;
  IF NOT FOUND THEN RAISE EXCEPTION 'RUN-X V2: RPC identity changed'; END IF;
  -- Preserve every catalog attribute except the intentionally replaced function body.
  IF (to_jsonb(v_after)-'prosrc') IS DISTINCT FROM (to_jsonb(v_before)-'prosrc')
     OR md5(regexp_replace(replace(v_after.prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g')) <> v_new_hash
     OR has_function_privilege('anon',v_after.oid,'EXECUTE')
     OR NOT has_function_privilege('authenticated',v_after.oid,'EXECUTE')
  THEN RAISE EXCEPTION 'RUN-X V2: post-DDL contract mismatch; rollback'; END IF;
END;
$run_x_v2$;

SELECT jsonb_build_object(
 'attendance_hash',md5(regexp_replace(replace(prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g')),
 'expected_hash','0e073625ce0fa4606f34b1feb26df798',
 'hash_matches',md5(regexp_replace(replace(prosrc,chr(13)||chr(10),chr(10)), '^\s+|\s+$','','g'))='0e073625ce0fa4606f34b1feb26df798',
 'security_definer',prosecdef,
 'anon_execute',has_function_privilege('anon',oid,'EXECUTE'),
 'authenticated_execute',has_function_privilege('authenticated',oid,'EXECUTE'),
 'private_feedback_reference',strpos(prosrc,'fieldwork_run_r_private.pic_feedback')>0,
 'phone_guard_installed',strpos(prosrc,'RUN-X: canonical E.164 PIC')>0,
 'transaction','COMMIT'
) AS run_x_v2_verify
FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');

COMMIT;
