-- Run only AFTER 05_SHARED_VERIFY_READONLY reports all_catalog_checks_match=true.
-- Owner metadata/aggregate counts, not runtime/role proof; no identifiers or sensitive values returned.
BEGIN READ ONLY;
SET LOCAL search_path=pg_catalog;
SELECT jsonb_build_object(
 'checkpoint_matches',coalesce((SELECT baseline_oid=to_regprocedure('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)')::oid
  AND baseline_owner=(SELECT proowner FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)'))
  AND baseline_hash='3316d969e68d5198e3eacba1c0397222'
  AND wrapper_hash='315279c97398f930742f18772f9c2b01' AND reverted_at IS NULL
  FROM fieldwork_ah_private.migration_checkpoint WHERE id=1),false),
 'policy_rows',(SELECT count(*) FROM fieldwork_ah_private.policy),
 'observe_rows',(SELECT count(*) FROM fieldwork_ah_private.policy WHERE mode='OBSERVE'),
 'review_rows',(SELECT count(*) FROM fieldwork_ah_private.policy WHERE mode='REVIEW'),
 'enforced_rows',(SELECT count(*) FROM fieldwork_ah_private.policy WHERE challenge_enforced),
 'challenge_rows',(SELECT count(*) FROM fieldwork_ah_private.attendance_challenges),
 'unconsumed_expired_rows',(SELECT count(*) FROM fieldwork_ah_private.attendance_challenges WHERE consumed_at IS NULL AND expires_at<clock_timestamp()),
 'assessment_rows',(SELECT count(*) FROM fieldwork_ah_private.attendance_assessments),
 'bound_assessment_rows',(SELECT count(*) FROM fieldwork_ah_private.attendance_assessments WHERE evidence_integrity='CHALLENGE_BOUND'),
 'unbound_assessment_rows',(SELECT count(*) FROM fieldwork_ah_private.attendance_assessments WHERE evidence_integrity='UNBOUND'),
 'runtime_proved',false
) AS run_ah_owner_status;
COMMIT;
