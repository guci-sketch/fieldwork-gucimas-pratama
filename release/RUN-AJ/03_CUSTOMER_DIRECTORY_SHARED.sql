-- RUN-AJ AJ-02/06: shared-target master without modifying existing project/quotation/report rows.
-- Prepared new schema, never replace an existing directory; read/mutate contract preserved.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL standard_conforming_strings=on;
SET LOCAL check_function_bodies=on;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='45s';
-- Deliberately STOP by default. Change both placeholders ONLY after independent identity/backup/restore/maintenance verification.
-- For an independently verified disposable restore use the rehearsal pair stated in SHARED_SQL_RUNBOOK.md.
SET LOCAL fieldwork.run_aj_ack = 'NO';
SET LOCAL fieldwork.run_aj_target = 'NO';
DO $aj_gate$
BEGIN
 IF NOT coalesce(
  (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_SHARED_ERP_BACKUP_RESTORE_APPROVED_MAINTENANCE'
    AND current_setting('fieldwork.run_aj_target',true)='hdvrncdhxdlgmnhfzfwu'
    AND current_database()='postgres' AND current_user='postgres')
  OR (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_DISPOSABLE_REHEARSAL_NOT_SHARED'
      AND current_setting('fieldwork.run_aj_target',true)='DISPOSABLE_RESTORE'
      AND current_user='postgres'),false) THEN
   RAISE EXCEPTION 'RUN-AJ STOP: shared target or isolated rehearsal acknowledgement missing';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls))
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))<>3
 OR current_user IN ('anon','authenticated','service_role') THEN
   RAISE EXCEPTION 'RUN-AJ STOP: unsafe owner/API role contract';
 END IF;
END $aj_gate$;
DO $customer_gate$
BEGIN
  IF to_regnamespace('fieldwork_run_ai_private') IS NOT NULL
      OR to_regprocedure('public.fieldwork_customer_directory_list(uuid)') IS NOT NULL
      OR to_regprocedure('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'RUN-AJ STOP: existing objects; inspect before rerun';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_k_admin(uuid)')
     AND p.prosecdef AND 'search_path=""'=ANY(p.proconfig)
     AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))='36416d3d44a8644ba7a9cccf39001eeb') THEN
    RAISE EXCEPTION 'RUN-AJ STOP: admin scope baseline mismatch';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_enum WHERE enumtypid=to_regtype('public.company_status') AND enumlabel='ACTIVE')
    OR NOT EXISTS(SELECT 1 FROM pg_enum WHERE enumtypid=to_regtype('public.company_status') AND enumlabel='TRIAL')
    OR EXISTS(SELECT 1 FROM pg_publication WHERE puballtables) THEN RAISE EXCEPTION 'RUN-AJ STOP: company status/publication drift'; END IF;
  IF to_regclass('public.projects') IS NULL OR to_regclass('public.quotations') IS NULL
    OR to_regclass('public.companies') IS NULL OR to_regclass('public.quotations_light') IS NULL THEN RAISE EXCEPTION 'RUN-AJ STOP: required tables absent'; END IF;
END $customer_gate$;
CREATE SCHEMA fieldwork_run_ai_private;
REVOKE ALL ON SCHEMA fieldwork_run_ai_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE fieldwork_run_ai_private.customer_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES public.companies(id),
 anchor_key text NOT NULL CHECK (length(anchor_key) BETWEEN 1 AND 200),
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
 address text NOT NULL CHECK (length(address) <= 1000),
 pic_name text NOT NULL DEFAULT '' CHECK (length(pic_name) <= 160),
 phone text NOT NULL DEFAULT '' CHECK (length(phone) <= 40),
 category text NOT NULL CHECK (category IN ('PCO','AR')),
 latitude double precision,
 longitude double precision,
 archived_at timestamptz,
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(company_id,id), UNIQUE(company_id,anchor_key),
 CHECK ((latitude IS NULL AND longitude IS NULL) OR
 (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90
 AND longitude BETWEEN -180 AND 180 AND NOT (latitude=0 AND longitude=0)))
);
CREATE TABLE fieldwork_run_ai_private.customer_aliases (
 company_id uuid NOT NULL,
 alias_key text NOT NULL CHECK(length(alias_key) BETWEEN 1 AND 200),
 profile_id uuid NOT NULL,
 PRIMARY KEY(company_id,alias_key),
 FOREIGN KEY(company_id,profile_id) REFERENCES fieldwork_run_ai_private.customer_profiles(company_id,id)
);
CREATE INDEX customer_aliases_profile_lookup ON fieldwork_run_ai_private.customer_aliases(company_id,profile_id);
ALTER TABLE fieldwork_run_ai_private.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE fieldwork_run_ai_private.customer_aliases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA fieldwork_run_ai_private FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION fieldwork_run_ai_private.trim_js(p_value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $trim$
 SELECT btrim(p_value,U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
$trim$;
CREATE FUNCTION fieldwork_run_ai_private.name_key(p_name text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $key$
 SELECT regexp_replace(lower(fieldwork_run_ai_private.trim_js(p_name)), '['||U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'||']+', '_', 'g')
$key$;
REVOKE ALL ON FUNCTION fieldwork_run_ai_private.trim_js(text),fieldwork_run_ai_private.name_key(text) FROM PUBLIC, anon, authenticated, service_role;
-- Keep legacy read API as JSON array; bounded cardinality, never silently truncate a tenant's directory.
CREATE FUNCTION public.fieldwork_customer_directory_list(p_company uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $list$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.companies c JOIN public.users u ON u.company_id=c.id
 WHERE c.id=p_company AND c.status::text IN ('ACTIVE','TRIAL') AND u.id=auth.uid() AND u.is_active AND u.role::text='ADMIN') THEN
   RAISE EXCEPTION 'Directory access denied' USING ERRCODE='42501';
 END IF;
 -- Serialize namespace readers/writers so count and result cannot drift. Authorization rechecked under row locks.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_company::text,412982));
 PERFORM 1 FROM public.companies c WHERE c.id=p_company AND c.status::text IN ('ACTIVE','TRIAL') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Directory access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.users u WHERE u.id=auth.uid() AND u.company_id=p_company AND u.is_active AND u.role::text='ADMIN' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Directory access denied' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM (SELECT 1 FROM fieldwork_run_ai_private.customer_profiles WHERE company_id=p_company LIMIT 1001) bounded)>1000 THEN
   RAISE EXCEPTION 'Directory exceeds supported cardinality; contact administrator' USING ERRCODE='54000';
 END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(p) || jsonb_build_object('aliases',
   (SELECT jsonb_agg(a.alias_key ORDER BY a.alias_key) FROM fieldwork_run_ai_private.customer_aliases a
   WHERE a.company_id=p.company_id AND a.profile_id=p.id)) ORDER BY p.created_at,p.id)
   FROM fieldwork_run_ai_private.customer_profiles p WHERE p.company_id=p_company),'[]'::jsonb);
END $list$;
CREATE FUNCTION public.fieldwork_customer_directory_mutate(p_company uuid,p_action text,p_id uuid,p_revision integer,p_payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r fieldwork_run_ai_private.customer_profiles%ROWTYPE;
 n text; k text; a text; addr text; pic text; ph text; cat text; lat float8; lon float8; result_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.companies c JOIN public.users u ON u.company_id=c.id WHERE c.id=p_company AND c.status::text IN ('ACTIVE','TRIAL') AND u.id=auth.uid() AND u.is_active AND u.role::text='ADMIN') THEN
   RAISE EXCEPTION 'Directory access denied' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('create','adopt','update','archive','restore') THEN
   RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
 END IF;
 -- Serialize the directory namespace per tenant (not ERP writes).
 PERFORM pg_advisory_xact_lock(hashtextextended(p_company::text, 412982));
 -- Revalidate after acquiring tenant lock; hold company/user rows until commit against suspension/deactivation.
 PERFORM 1 FROM public.companies c WHERE c.id=p_company AND c.status::text IN ('ACTIVE','TRIAL') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Directory access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.users u WHERE u.id=auth.uid() AND u.company_id=p_company AND u.is_active AND u.role::text='ADMIN' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Directory access denied' USING ERRCODE='42501'; END IF;
 IF p_action IN ('update','archive','restore') THEN
   SELECT * INTO r FROM fieldwork_run_ai_private.customer_profiles WHERE company_id=p_company AND id=p_id FOR UPDATE;
   IF NOT FOUND OR r.revision IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Directory version changed' USING ERRCODE='40001'; END IF;
   IF p_action IN ('archive','restore') THEN
     IF p_payload IS NULL OR p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'Unexpected archive data' USING ERRCODE='22023'; END IF;
     IF (p_action='archive')=(r.archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Directory status changed' USING ERRCODE='40001'; END IF;
     UPDATE fieldwork_run_ai_private.customer_profiles SET archived_at=CASE WHEN p_action='archive' THEN clock_timestamp() ELSE NULL END,
       revision=revision+1,updated_at=clock_timestamp() WHERE id=r.id AND company_id=p_company;
     RETURN r.id;
   END IF;
   IF r.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Restore customer first' USING ERRCODE='55000'; END IF;
 ELSE
   IF p_id IS NOT NULL OR p_revision IS NOT NULL THEN RAISE EXCEPTION 'Unexpected identity' USING ERRCODE='22023'; END IF;
   IF (SELECT count(*) FROM (SELECT 1 FROM fieldwork_run_ai_private.customer_profiles WHERE company_id=p_company LIMIT 1000) bounded)>=1000 THEN
    RAISE EXCEPTION 'Directory capacity reached; contact administrator' USING ERRCODE='54000';
   END IF;
 END IF;
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>16000
  OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x(k) WHERE x.k NOT IN ('name','address','pic_name','phone','category','latitude','longitude','anchor_key'))
  OR (p_action<>'adopt' AND p_payload ? 'anchor_key')
  OR jsonb_typeof(p_payload->'name') IS DISTINCT FROM 'string'
  OR jsonb_typeof(p_payload->'address') IS DISTINCT FROM 'string'
  OR jsonb_typeof(p_payload->'category') IS DISTINCT FROM 'string'
  OR (p_payload ? 'pic_name' AND jsonb_typeof(p_payload->'pic_name') IS DISTINCT FROM 'string')
  OR (p_payload ? 'phone' AND jsonb_typeof(p_payload->'phone') IS DISTINCT FROM 'string')
  OR (p_action='adopt' AND jsonb_typeof(p_payload->'anchor_key') IS DISTINCT FROM 'string')
 THEN RAISE EXCEPTION 'Invalid profile' USING ERRCODE='22023'; END IF;
 n:=fieldwork_run_ai_private.trim_js(coalesce(p_payload->>'name','')); k:=fieldwork_run_ai_private.name_key(n); addr:=fieldwork_run_ai_private.trim_js(coalesce(p_payload->>'address',''));
 pic:=fieldwork_run_ai_private.trim_js(coalesce(p_payload->>'pic_name','')); ph:=fieldwork_run_ai_private.trim_js(coalesce(p_payload->>'phone','')); cat:=p_payload->>'category';
 IF length(n) NOT BETWEEN 1 AND 200 OR length(k) NOT BETWEEN 1 AND 200 OR length(addr) NOT BETWEEN 1 AND 1000 OR length(pic)>160 OR length(ph)>40
   OR regexp_replace(n, '['||U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'||']', '', 'g') ~ '[[:cntrl:]]'
   OR regexp_replace(addr, '['||U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'||']', '', 'g') ~ '[[:cntrl:]]'
   OR regexp_replace(pic, '['||U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'||']', '', 'g') ~ '[[:cntrl:]]'
   OR cat IS NULL OR cat NOT IN ('PCO','AR') THEN RAISE EXCEPTION 'Invalid customer fields' USING ERRCODE='22023'; END IF;
 IF ph<>'' AND (ph !~ '^[+0-9() .-]+$' OR length(regexp_replace(ph,'[^0-9]','','g')) NOT BETWEEN 7 AND 15) THEN
   RAISE EXCEPTION 'Invalid phone' USING ERRCODE='22023';
 END IF;
 IF p_payload->>'latitude' IS NOT NULL OR p_payload->>'longitude' IS NOT NULL THEN
   IF jsonb_typeof(p_payload->'latitude') IS DISTINCT FROM 'number' OR jsonb_typeof(p_payload->'longitude') IS DISTINCT FROM 'number' THEN
    RAISE EXCEPTION 'Invalid coordinate types' USING ERRCODE='22023';
   END IF;
   lat:=(p_payload->>'latitude')::float8; lon:=(p_payload->>'longitude')::float8;
   IF lat IS NULL OR lon IS NULL OR NOT(lat BETWEEN -90 AND 90 AND lon BETWEEN -180 AND 180) OR (lat=0 AND lon=0) THEN
     RAISE EXCEPTION 'Invalid coordinates' USING ERRCODE='22023';
   END IF;
 END IF;
 a:=CASE WHEN p_action='adopt' THEN p_payload->>'anchor_key' WHEN p_action='update' THEN r.anchor_key ELSE k END;
 IF a IS NULL OR length(a) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid legacy identity' USING ERRCODE='22023'; END IF;
 -- An explicit adoption must refer to an existing same-company source name. Other names cannot be silently merged.
 IF p_action='adopt' AND NOT (
    EXISTS(SELECT 1 FROM public.projects p WHERE p.company_id=p_company AND fieldwork_run_ai_private.name_key(coalesce(nullif(fieldwork_run_ai_private.trim_js(p.client_name),''),p.project_name))=a)
    OR EXISTS(SELECT 1 FROM public.quotations q WHERE q.company_id=p_company AND fieldwork_run_ai_private.name_key(q.payload->>'kepadaNama')=a)
 ) THEN RAISE EXCEPTION 'Legacy record changed; reload' USING ERRCODE='40001'; END IF;
 -- Legacy names are not stable record identifiers when multiple addresses exist. Reject ambiguous adoption.
 IF p_action='adopt' AND (SELECT count(*) FROM (
  SELECT DISTINCT addr_key FROM (
    SELECT fieldwork_run_ai_private.name_key(p.address) AS addr_key FROM public.projects p
    WHERE p.company_id=p_company AND fieldwork_run_ai_private.name_key(coalesce(nullif(fieldwork_run_ai_private.trim_js(p.client_name),''),p.project_name))=a
    UNION ALL
    SELECT fieldwork_run_ai_private.name_key(coalesce(nullif(q.payload->>'kepadaAlamat',''),
     CASE WHEN jsonb_typeof(q.payload->'kepadaAlamatLines')='array' THEN
      (SELECT string_agg(x.line,', ' ORDER BY x.ord) FROM jsonb_array_elements_text(q.payload->'kepadaAlamatLines') WITH ORDINALITY x(line,ord)) END))
    FROM public.quotations q WHERE q.company_id=p_company AND fieldwork_run_ai_private.name_key(q.payload->>'kepadaNama')=a
  ) source_sites WHERE addr_key IS NOT NULL AND addr_key<>'' LIMIT 2
 ) distinct_sites)>1 THEN RAISE EXCEPTION 'Ambiguous legacy name; verify site identity' USING ERRCODE='22023'; END IF;
 -- Existing names remain aliases; prevent unbounded rename history.
 IF p_action='update' AND NOT EXISTS(SELECT 1 FROM fieldwork_run_ai_private.customer_aliases x WHERE x.company_id=p_company AND x.profile_id=r.id AND x.alias_key=k)
 AND (SELECT count(*) FROM fieldwork_run_ai_private.customer_aliases x WHERE x.company_id=p_company AND x.profile_id=r.id)>=32 THEN
   RAISE EXCEPTION 'Customer alias capacity reached' USING ERRCODE='54000';
 END IF;
 IF EXISTS(SELECT 1 FROM fieldwork_run_ai_private.customer_aliases x WHERE x.company_id=p_company
    AND x.alias_key IN (a,k) AND (p_action<>'update' OR x.profile_id<>r.id)) THEN
    RAISE EXCEPTION 'Customer name already registered' USING ERRCODE='23505';
 END IF;
 IF NOT (p_action='adopt' AND k=a) AND NOT (p_action='update' AND EXISTS(
   SELECT 1 FROM fieldwork_run_ai_private.customer_aliases x WHERE x.company_id=p_company AND x.profile_id=r.id AND x.alias_key=k))
 AND (EXISTS(SELECT 1 FROM public.projects p WHERE p.company_id=p_company AND fieldwork_run_ai_private.name_key(coalesce(nullif(fieldwork_run_ai_private.trim_js(p.client_name),''),p.project_name))=k)
 OR EXISTS(SELECT 1 FROM public.quotations q WHERE q.company_id=p_company AND fieldwork_run_ai_private.name_key(q.payload->>'kepadaNama')=k)) THEN
   RAISE EXCEPTION 'Existing customer name; use existing record' USING ERRCODE='23505';
 END IF;
 IF p_action='update' THEN
   UPDATE fieldwork_run_ai_private.customer_profiles SET name=n,address=addr,pic_name=pic,phone=ph,category=cat,latitude=lat,longitude=lon,
     revision=revision+1,updated_at=clock_timestamp() WHERE id=r.id AND company_id=p_company RETURNING id INTO result_id;
 ELSE
   INSERT INTO fieldwork_run_ai_private.customer_profiles(company_id,anchor_key,name,address,pic_name,phone,category,latitude,longitude)
   VALUES(p_company,a,n,addr,pic,ph,cat,lat,lon) RETURNING id INTO result_id;
 END IF;
 INSERT INTO fieldwork_run_ai_private.customer_aliases(company_id,alias_key,profile_id)
 SELECT p_company,x,result_id FROM (SELECT DISTINCT unnest(ARRAY[a,k]) AS x) names
 ON CONFLICT(company_id,alias_key) DO NOTHING;
 RETURN result_id;
END $$;
REVOKE ALL ON FUNCTION public.fieldwork_customer_directory_list(uuid), public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fieldwork_customer_directory_list(uuid), public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb) TO authenticated;
DO $verify_customer$
DECLARE x record;
BEGIN
 FOR x IN SELECT * FROM (VALUES
 ('fieldwork_run_ai_private.trim_js(text)','ada2e43a188adab4d9c02ba612b69878'),
 ('fieldwork_run_ai_private.name_key(text)','6ce2dce42db2bc686156e3086710c0d8'),
 ('public.fieldwork_customer_directory_list(uuid)','00b589ff7a71afd999a2f00721feb860'),
 ('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)','6b669e5c1d48772df4ab147a4aba8346')
 ) e(signature,expected_hash) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(x.signature)
   AND p.proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)
   AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))=x.expected_hash
   AND coalesce('search_path=""'=ANY(p.proconfig),false))
  THEN RAISE EXCEPTION 'RUN-AJ customer function/hash mismatch: %',x.signature; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles rr WHERE rr.rolname IN ('anon','authenticated','service_role') AND
 (has_schema_privilege(rr.oid,'fieldwork_run_ai_private'::regnamespace::oid,'USAGE') OR has_schema_privilege(rr.oid,'fieldwork_run_ai_private'::regnamespace::oid,'CREATE')))
 OR EXISTS(SELECT 1 FROM pg_class c CROSS JOIN pg_roles rr WHERE c.relnamespace='fieldwork_run_ai_private'::regnamespace
 AND c.relkind='r' AND rr.rolname IN ('anon','authenticated','service_role')
 AND (NOT c.relrowsecurity OR has_table_privilege(rr.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') OR has_any_column_privilege(rr.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
 OR EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid IN (to_regprocedure('public.fieldwork_customer_directory_list(uuid)'),to_regprocedure('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)')) AND
 (NOT p.prosecdef OR NOT coalesce('search_path=""'=ANY(p.proconfig),false) OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE') OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE')))
 OR EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN pg_roles rr WHERE p.pronamespace='fieldwork_run_ai_private'::regnamespace
 AND rr.rolname IN ('anon','authenticated','service_role') AND has_function_privilege(rr.oid,p.oid,'EXECUTE'))
 OR EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
  WHERE n.nspname='fieldwork_run_ai_private' AND a.grantee<>n.nspowner)
 OR EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
  WHERE c.relnamespace='fieldwork_run_ai_private'::regnamespace AND c.relkind='r' AND a.grantee<>c.relowner)
 OR EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
  WHERE p.pronamespace='fieldwork_run_ai_private'::regnamespace AND a.grantee<>p.proowner)
 OR EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
  WHERE p.oid IN (to_regprocedure('public.fieldwork_customer_directory_list(uuid)'),to_regprocedure('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)'))
   AND a.grantee<>p.proowner AND (a.grantee<>'authenticated'::regrole::oid OR a.grantor<>p.proowner OR a.is_grantable))
 OR EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='fieldwork_run_ai_private')
 THEN RAISE EXCEPTION 'RUN-AJ customer directory postcondition failed'; END IF;
 IF fieldwork_run_ai_private.trim_js(U&'\0009\00A0\FEFF')<>'' OR fieldwork_run_ai_private.name_key(U&'\0009A\00A0B\FEFF')<>'a_b'
 THEN RAISE EXCEPTION 'RUN-AJ customer whitespace invariant failed'; END IF;
END $verify_customer$;
NOTIFY pgrst,'reload schema';
COMMIT;
