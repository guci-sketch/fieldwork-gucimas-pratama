-- RUN-Z / AGGREGATE ONLY. OWNER: confirm correct shared dummy/staging project.
-- No row IDs, company names, customer/employee data, invite contents, media,
-- location values, rating values, function bodies or actual storage paths.
-- Exact counts are for the owner snapshot, NOT API role visibility. Tenant
-- aliases are ordinal numbers within this transaction, not persistent IDs.
-- Missing/incompatible table or required column => explicit SKIPPED.
-- Static SELECT-only query_to_xml is a catalog-guarded read mechanism; it
-- receives only constants authored below (no row/caller-supplied SQL).
-- Returns one aggregated JSON result. Run as a whole, no changes or grants.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL standard_conforming_strings = on;
SET LOCAL statement_timeout = '45s';
SET LOCAL lock_timeout = '3s';
WITH specs(label,requirements,query_sql) AS (
 VALUES
 ('total_public.companies','{"public.companies":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.companies
$q$),
 ('total_public.users','{"public.users":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.users
$q$),
 ('total_public.invites','{"public.invites":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.invites
$q$),
 ('total_public.projects','{"public.projects":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.projects
$q$),
 ('total_public.work_reports','{"public.work_reports":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.work_reports
$q$),
 ('total_public.spk','{"public.spk":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.spk
$q$),
 ('total_public.risk_events','{"public.risk_events":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.risk_events
$q$),
 ('total_public.risk_config','{"public.risk_config":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.risk_config
$q$),
 ('total_public.treatment_records','{"public.treatment_records":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.treatment_records
$q$),
 ('total_public.documentation_photos','{"public.documentation_photos":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.documentation_photos
$q$),
 ('total_public.audit_logs','{"public.audit_logs":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.audit_logs
$q$),
 ('total_public.user_locations','{"public.user_locations":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM public.user_locations
$q$),
 ('total_fieldwork_claim_internal.claim_events','{"fieldwork_claim_internal.claim_events":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM fieldwork_claim_internal.claim_events
$q$),
 ('total_fieldwork_run_r_private.pic_feedback','{"fieldwork_run_r_private.pic_feedback":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM fieldwork_run_r_private.pic_feedback
$q$),
 ('total_fieldwork_run_r_private.migration_checkpoint','{"fieldwork_run_r_private.migration_checkpoint":{}}'::jsonb,$q$
SELECT jsonb_build_object('rows',count(*)) AS result FROM fieldwork_run_r_private.migration_checkpoint
$q$),
 ('tenant_actor_coverage','{"public.companies":{"id":"uuid"},"public.users":{"company_id":"uuid","role":"txt","is_active":"bool"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (
SELECT company_id,jsonb_build_object(
'profiles',count(*),
'active_admins',count(*) FILTER (WHERE is_active IS TRUE AND role::text IN ('ADMIN','SUPERADMIN')),
'active_technicians',count(*) FILTER (WHERE is_active IS TRUE AND role::text='TEKNISI_LAPANGAN'),
'inactive_profiles',count(*) FILTER (WHERE is_active IS NOT TRUE),
'active_other_roles',count(*) FILTER (WHERE is_active IS TRUE AND role::text NOT IN ('ADMIN','SUPERADMIN','TEKNISI_LAPANGAN'))
) metrics FROM public.users GROUP BY company_id
)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb) ,'tenants_with_active_admin',(SELECT count(*) FROM group_counts g JOIN public.companies c ON c.id=g.company_id WHERE (g.metrics->>'active_admins')::bigint>=1),
'tenants_with_admin_and_two_techs',(SELECT count(*) FROM group_counts g JOIN public.companies c ON c.id=g.company_id WHERE (g.metrics->>'active_admins')::bigint>=1 AND (g.metrics->>'active_technicians')::bigint>=2),
'profiles_without_known_tenant',(SELECT count(*) FROM public.users u WHERE NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=u.company_id))
) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_projects','{"public.companies":{"id":"uuid"},"public.projects":{"company_id":"uuid"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT company_id company_id,jsonb_build_object('rows',count(*)) metrics FROM public.projects GROUP BY company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'projects_without_known_tenant',(SELECT count(*) FROM public.projects r WHERE NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=r.company_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_invites','{"public.companies":{"id":"uuid"},"public.invites":{"company_id":"uuid"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT company_id company_id,jsonb_build_object('rows',count(*)) metrics FROM public.invites GROUP BY company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'invites_without_known_tenant',(SELECT count(*) FROM public.invites r WHERE NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=r.company_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_spk','{"public.companies":{"id":"uuid"},"public.spk":{"company_id":"uuid"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT company_id company_id,jsonb_build_object('rows',count(*)) metrics FROM public.spk GROUP BY company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'spk_without_known_tenant',(SELECT count(*) FROM public.spk r WHERE NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=r.company_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_audit_logs','{"public.companies":{"id":"uuid"},"public.audit_logs":{"company_id":"uuid"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT company_id company_id,jsonb_build_object('rows',count(*)) metrics FROM public.audit_logs GROUP BY company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'audit_logs_without_known_tenant',(SELECT count(*) FROM public.audit_logs r WHERE NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=r.company_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_work_reports_and_risk','{"public.companies":{"id":"uuid"},"public.work_reports":{"company_id":"uuid","status":"txt","risk_level":"txt","risk_score":"int"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (
SELECT company_id,jsonb_build_object('reports',count(*),
'draft',count(*) FILTER(WHERE status::text='DRAFT'),
'ready',count(*) FILTER(WHERE status::text='READY'),
'working',count(*) FILTER(WHERE status::text='WORKING'),
'completed',count(*) FILTER(WHERE status::text='COMPLETED'),
'flagged',count(*) FILTER(WHERE status::text='FLAGGED'),
'reviewed',count(*) FILTER(WHERE status::text='REVIEWED'),
'other_status',count(*) FILTER(WHERE status IS NULL OR status::text NOT IN ('DRAFT','READY','WORKING','COMPLETED','FLAGGED','REVIEWED')),
'risk_normal',count(*) FILTER(WHERE risk_level::text='NORMAL'),
'risk_low',count(*) FILTER(WHERE risk_level::text='LOW_RISK'),
'risk_review',count(*) FILTER(WHERE risk_level::text='REVIEW'),
'risk_high',count(*) FILTER(WHERE risk_level::text='HIGH_RISK'),
'risk_critical',count(*) FILTER(WHERE risk_level::text='CRITICAL'),
'risk_other',count(*) FILTER(WHERE risk_level IS NULL OR risk_level::text NOT IN ('NORMAL','LOW_RISK','REVIEW','HIGH_RISK','CRITICAL')),
'risk_score_negative_or_null',count(*) FILTER (WHERE risk_score IS NULL OR risk_score<0),
'risk_score_over_100_observation',count(*) FILTER (WHERE risk_score>100))
 metrics FROM public.work_reports GROUP BY company_id
)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'reports_without_known_tenant',(SELECT count(*) FROM public.work_reports r WHERE NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=r.company_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_risk_events','{"public.companies":{"id":"uuid"},"public.work_reports":{"id":"uuid","company_id":"uuid"},"public.risk_events":{"work_report_id":"uuid"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT w.company_id,jsonb_build_object('rows',count(*)) metrics
 FROM public.risk_events ch JOIN public.work_reports w ON w.id=ch.work_report_id GROUP BY w.company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'risk_events_without_known_report_or_tenant',(SELECT count(*) FROM public.risk_events ch
 WHERE NOT EXISTS(SELECT 1 FROM public.work_reports w JOIN public.companies c ON c.id=w.company_id WHERE w.id=ch.work_report_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_documentation_photos','{"public.companies":{"id":"uuid"},"public.work_reports":{"id":"uuid","company_id":"uuid"},"public.documentation_photos":{"work_report_id":"uuid"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT w.company_id,jsonb_build_object('rows',count(*)) metrics
 FROM public.documentation_photos ch JOIN public.work_reports w ON w.id=ch.work_report_id GROUP BY w.company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'documentation_photos_without_known_report_or_tenant',(SELECT count(*) FROM public.documentation_photos ch
 WHERE NOT EXISTS(SELECT 1 FROM public.work_reports w JOIN public.companies c ON c.id=w.company_id WHERE w.id=ch.work_report_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_treatment_records','{"public.companies":{"id":"uuid"},"public.work_reports":{"id":"uuid","company_id":"uuid"},"public.treatment_records":{"work_report_id":"uuid"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT w.company_id,jsonb_build_object('rows',count(*)) metrics
 FROM public.treatment_records ch JOIN public.work_reports w ON w.id=ch.work_report_id GROUP BY w.company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'treatment_records_without_known_report_or_tenant',(SELECT count(*) FROM public.treatment_records ch
 WHERE NOT EXISTS(SELECT 1 FROM public.work_reports w JOIN public.companies c ON c.id=w.company_id WHERE w.id=ch.work_report_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_private_reviews','{"public.companies":{"id":"uuid"},"public.work_reports":{"id":"uuid","company_id":"uuid"},"fieldwork_run_r_private.pic_feedback":{"report_id":"uuid","source":"txt"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT w.company_id,jsonb_build_object('reviews',count(*),
'legacy',count(*) FILTER(WHERE p.source::text='LEGACY'),
'signed_checkout',count(*) FILTER(WHERE p.source::text='SIGNED_CHECKOUT'),
'other_source',count(*) FILTER(WHERE p.source IS NULL OR p.source::text NOT IN ('LEGACY','SIGNED_CHECKOUT'))) metrics
FROM fieldwork_run_r_private.pic_feedback p JOIN public.work_reports w ON w.id=p.report_id GROUP BY w.company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'reviews_without_known_report_or_tenant',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback p
WHERE NOT EXISTS(SELECT 1 FROM public.work_reports w JOIN public.companies c ON c.id=w.company_id WHERE w.id=p.report_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_claim_events','{"public.companies":{"id":"uuid"},"public.work_reports":{"id":"uuid","company_id":"uuid"},"fieldwork_claim_internal.claim_events":{"company_id":"uuid","report_id":"uuid"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT e.company_id,jsonb_build_object('events',count(*),
'no_matching_report_or_wrong_tenant',count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM public.work_reports w WHERE w.id=e.report_id AND w.company_id=e.company_id))) metrics
 FROM fieldwork_claim_internal.claim_events e GROUP BY e.company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'claims_without_known_tenant',(SELECT count(*) FROM fieldwork_claim_internal.claim_events e
 WHERE NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=e.company_id))) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_legacy_feedback','{"public.companies":{"id":"uuid"},"public.work_reports":{"company_id":"uuid","customer_feedback":"txt"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT company_id,jsonb_build_object('legacy_nonnull',count(*) FILTER(WHERE customer_feedback IS NOT NULL)) metrics FROM public.work_reports GROUP BY company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb),'legacy_nonnull_global',(SELECT count(*) FROM public.work_reports WHERE customer_feedback IS NOT NULL)) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('tenant_missing_private_feedback','{"public.companies":{"id":"uuid"},"public.work_reports":{"id":"uuid","company_id":"uuid","status":"txt","check_out_at":"any"},"fieldwork_run_r_private.pic_feedback":{"report_id":"uuid","feedback":"txt"}}'::jsonb,$q$
WITH tenant_labels AS (SELECT id,row_number() OVER (ORDER BY id) AS tenant FROM public.companies),
 group_counts AS (SELECT w.company_id,jsonb_build_object('checked_out_missing_private_feedback',count(*) FILTER(
 WHERE NOT EXISTS (SELECT 1 FROM fieldwork_run_r_private.pic_feedback p WHERE p.report_id=w.id AND nullif(btrim(p.feedback::text),'') IS NOT NULL))) metrics
FROM public.work_reports w WHERE w.status::text IN ('COMPLETED','FLAGGED','REVIEWED') AND w.check_out_at IS NOT NULL GROUP BY w.company_id)
SELECT jsonb_build_object('tenants',coalesce(jsonb_agg(jsonb_build_object('tenant_alias',tenant_labels.tenant)
 || coalesce(group_counts.metrics,'{}'::jsonb) ORDER BY tenant_labels.tenant),'[]'::jsonb)) AS result 
FROM tenant_labels LEFT JOIN group_counts ON group_counts.company_id=tenant_labels.id
$q$),
 ('report_project_and_executor_tenant_integrity','{"public.work_reports":{"project_id":"uuid","executor_id":"uuid","company_id":"uuid"},"public.projects":{"id":"uuid","company_id":"uuid"},"public.users":{"id":"uuid","company_id":"uuid"}}'::jsonb,$q$
SELECT jsonb_build_object(
'report_missing_or_wrong_tenant_project',count(*) FILTER(WHERE NOT EXISTS(
  SELECT 1 FROM public.projects p WHERE p.id=w.project_id AND p.company_id=w.company_id)),
'report_executor_missing_or_wrong_tenant',count(*) FILTER(WHERE w.executor_id IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM public.users u WHERE u.id=w.executor_id AND u.company_id=w.company_id))
) AS result FROM public.work_reports w
$q$),
 ('ready_claim_and_team_shape','{"public.work_reports":{"status":"txt","executor_id":"uuid","team_members":"jsonb","check_in_at":"any","check_out_at":"any"}}'::jsonb,$q$
SELECT jsonb_build_object(
 'ready_unassigned_pristine',count(*) FILTER(WHERE status::text='READY' AND executor_id IS NULL
  AND team_members='[]'::jsonb AND check_in_at IS NULL AND check_out_at IS NULL),
 'team_missing_or_not_array',count(*) FILTER(WHERE team_members IS NULL OR jsonb_typeof(team_members)<>'array')
 ) AS result FROM public.work_reports
$q$),
 ('storage_bucket_metadata','{"storage.buckets":{"id":"txt","public":"bool"}}'::jsonb,$q$
SELECT jsonb_build_object('target_bucket_count',count(*),'public_or_unknown',count(*) FILTER(WHERE "public" IS NOT FALSE))
 AS result FROM storage.buckets WHERE id::text='evidence-photos'
$q$),
 ('storage_target_object_count','{"storage.objects":{"bucket_id":"txt"}}'::jsonb,$q$
SELECT jsonb_build_object('object_rows',count(*)) AS result FROM storage.objects WHERE bucket_id::text='evidence-photos'
$q$),
 ('account_profile_integrity','{"public.users":{"id":"uuid","is_active":"bool"},"auth.users":{"id":"uuid","email_confirmed_at":"any"}}'::jsonb,$q$
SELECT jsonb_build_object(
 'profiles_without_auth',count(*) FILTER (WHERE NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u.id)),
 'active_profiles_without_confirmed_auth',count(*) FILTER (WHERE u.is_active IS TRUE AND NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u.id AND a.email_confirmed_at IS NOT NULL)),
 'auth_without_profile',(SELECT count(*) FROM auth.users a WHERE NOT EXISTS(SELECT 1 FROM public.users u2 WHERE u2.id=a.id))
) AS result FROM public.users u
$q$),
 ('fixture_residue_counts','{"public.projects":{"project_name":"txt"}}'::jsonb,$q$
SELECT jsonb_build_object(
 'run_k_temp_projects',count(*) FILTER(WHERE project_name::text LIKE 'QA_RUN_K_%_TEMP'),
 'run_r_temp_projects',count(*) FILTER(WHERE project_name::text IN ('QA_RUN_R_PIC_TEMP','QA_RUN_R_EMPTY_TEMP'))
) AS result FROM public.projects
$q$)
), relations AS (
 SELECT s.label,t.key AS relation_name,t.value AS required_columns,
        c.oid,c.relkind
 FROM specs s CROSS JOIN LATERAL jsonb_each(s.requirements) t
 LEFT JOIN pg_class c ON c.oid=to_regclass(t.key)
), incompatible AS (
 SELECT r.label,r.relation_name AS item FROM relations r
 WHERE r.oid IS NULL OR r.relkind NOT IN ('r','p')
 UNION ALL
 SELECT r.label,r.relation_name||'.'||req.key AS item
 FROM relations r CROSS JOIN LATERAL jsonb_each_text(r.required_columns) req
 WHERE NOT EXISTS(
 SELECT 1 FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid
 WHERE a.attrelid=r.oid AND a.attname=req.key AND a.attnum>0 AND NOT a.attisdropped
 AND CASE req.value
 WHEN 'uuid' THEN a.atttypid='uuid'::regtype
 WHEN 'bool' THEN a.atttypid='bool'::regtype
 WHEN 'int' THEN a.atttypid IN ('int2'::regtype,'int4'::regtype,'int8'::regtype)
 WHEN 'jsonb' THEN a.atttypid='jsonb'::regtype
 WHEN 'txt' THEN a.atttypid IN ('text'::regtype,'varchar'::regtype,'bpchar'::regtype) OR t.typtype='e'
 WHEN 'any' THEN true
 ELSE false END
 )
), checked AS MATERIALIZED (
 SELECT s.label,s.query_sql,(SELECT jsonb_agg(i.item ORDER BY i.item) FROM incompatible i WHERE i.label=s.label) AS missing_or_incompatible
 FROM specs s
), results AS MATERIALIZED (
 SELECT label,missing_or_incompatible,
 CASE WHEN missing_or_incompatible IS NULL THEN query_to_xml(query_sql,true,false,'') END AS aggregate_xml
 FROM checked
)
SELECT jsonb_build_object(
 'evidence_class','owner_aggregate_snapshot_not_role_runtime',
 'observer_privileged',(SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user),
 'snapshot_note','Tenant labels are ordinals for matching results only within this snapshot. A tenant row with no metrics has no matching group; check totals. No tenant ID is returned.',
 'metrics',jsonb_object_agg(label, CASE WHEN missing_or_incompatible IS NOT NULL
 THEN jsonb_build_object('state','SKIPPED_MISSING_OR_INCOMPATIBLE','items',missing_or_incompatible)
 WHEN cardinality(xpath('/table/row/result/text()',aggregate_xml)) IS DISTINCT FROM 1
 THEN jsonb_build_object('state','UNEXPECTED_RESULT_SHAPE')
 ELSE jsonb_build_object('state','READ','result',((xpath('/table/row/result/text()',aggregate_xml))[1]::text)::jsonb)
 END)
) AS run_z_security_counts
FROM results;
ROLLBACK;
