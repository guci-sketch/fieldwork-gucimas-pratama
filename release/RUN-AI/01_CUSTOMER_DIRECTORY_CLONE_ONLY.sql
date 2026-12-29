-- RUN-AI: new isolated Fieldwork directory; no updates to projects/quotations/work_reports.
-- QA clone ONLY. Confirm project identity independently, and replace acknowledgement manually.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';
DO $gate$
BEGIN
  IF 'NO' <> 'I_CONFIRM_ISOLATED_FIELDWORK_QA_CLONE' THEN
    RAISE EXCEPTION 'RUN-AI STOP: requires independently verified isolated clone and reviewed backup';
  END IF;
  IF to_regnamespace('fieldwork_run_ai_private') IS NOT NULL
      OR to_regprocedure('public.fieldwork_customer_directory_list(uuid)') IS NOT NULL
      OR to_regprocedure('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'RUN-AI STOP: existing objects; inspect before rerun';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_k_admin(uuid)')
     AND p.prosecdef AND 'search_path=""'=ANY(p.proconfig)
     AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))='36416d3d44a8644ba7a9cccf39001eeb') THEN
    RAISE EXCEPTION 'RUN-AI STOP: admin scope baseline mismatch';
  END IF;
  IF to_regclass('public.projects') IS NULL OR to_regclass('public.quotations') IS NULL
    OR to_regclass('public.companies') IS NULL OR to_regclass('public.quotations_light') IS NULL THEN RAISE EXCEPTION 'RUN-AI STOP: required tables absent'; END IF;
END $gate$;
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
ALTER TABLE fieldwork_run_ai_private.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE fieldwork_run_ai_private.customer_aliases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA fieldwork_run_ai_private FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION fieldwork_run_ai_private.name_key(p_name text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
 SELECT regexp_replace(lower(btrim(p_name)), '\s+', '_', 'g')
$$;
REVOKE ALL ON FUNCTION fieldwork_run_ai_private.name_key(text) FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION public.fieldwork_customer_directory_list(p_company uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id=auth.uid() AND u.company_id=p_company AND u.is_active AND u.role::text='ADMIN') THEN
   RAISE EXCEPTION 'Directory access denied' USING ERRCODE='42501';
 END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(p) || jsonb_build_object('aliases',
   (SELECT jsonb_agg(a.alias_key ORDER BY a.alias_key) FROM fieldwork_run_ai_private.customer_aliases a
    WHERE a.company_id=p.company_id AND a.profile_id=p.id)) ORDER BY p.created_at,p.id)
   FROM fieldwork_run_ai_private.customer_profiles p WHERE p.company_id=p_company),'[]'::jsonb);
END $$;
CREATE FUNCTION public.fieldwork_customer_directory_mutate(p_company uuid,p_action text,p_id uuid,p_revision integer,p_payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r fieldwork_run_ai_private.customer_profiles%ROWTYPE;
 n text; k text; a text; addr text; pic text; ph text; cat text; lat float8; lon float8; result_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id=auth.uid() AND u.company_id=p_company AND u.is_active AND u.role::text='ADMIN') THEN
   RAISE EXCEPTION 'Directory access denied' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('create','adopt','update','archive','restore') THEN
   RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
 END IF;
 -- Serialize the directory namespace per tenant (not ERP writes).
 PERFORM pg_advisory_xact_lock(hashtextextended(p_company::text, 412982));
 IF p_action IN ('update','archive','restore') THEN
   SELECT * INTO r FROM fieldwork_run_ai_private.customer_profiles WHERE company_id=p_company AND id=p_id FOR UPDATE;
   IF NOT FOUND OR r.revision IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Directory version changed' USING ERRCODE='40001'; END IF;
   IF p_action IN ('archive','restore') THEN
     IF (p_action='archive')=(r.archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Directory status changed' USING ERRCODE='40001'; END IF;
     UPDATE fieldwork_run_ai_private.customer_profiles SET archived_at=CASE WHEN p_action='archive' THEN clock_timestamp() ELSE NULL END,
       revision=revision+1,updated_at=clock_timestamp() WHERE id=r.id AND company_id=p_company;
     RETURN r.id;
   END IF;
   IF r.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Restore customer first' USING ERRCODE='55000'; END IF;
 ELSE
   IF p_id IS NOT NULL OR p_revision IS NOT NULL THEN RAISE EXCEPTION 'Unexpected identity' USING ERRCODE='22023'; END IF;
 END IF;
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid profile' USING ERRCODE='22023'; END IF;
 n:=btrim(coalesce(p_payload->>'name','')); k:=fieldwork_run_ai_private.name_key(n); addr:=btrim(coalesce(p_payload->>'address',''));
 pic:=btrim(coalesce(p_payload->>'pic_name','')); ph:=btrim(coalesce(p_payload->>'phone','')); cat:=p_payload->>'category';
 IF length(n) NOT BETWEEN 1 AND 200 OR length(addr) NOT BETWEEN 1 AND 1000 OR length(pic)>160 OR length(ph)>40
   OR cat IS NULL OR cat NOT IN ('PCO','AR') THEN RAISE EXCEPTION 'Invalid customer fields' USING ERRCODE='22023'; END IF;
 IF ph<>'' AND (ph !~ '^[+0-9() .-]+$' OR length(regexp_replace(ph,'[^0-9]','','g')) NOT BETWEEN 7 AND 15) THEN
   RAISE EXCEPTION 'Invalid phone' USING ERRCODE='22023';
 END IF;
 IF p_payload->>'latitude' IS NOT NULL OR p_payload->>'longitude' IS NOT NULL THEN
   lat:=(p_payload->>'latitude')::float8; lon:=(p_payload->>'longitude')::float8;
   IF lat IS NULL OR lon IS NULL OR NOT(lat BETWEEN -90 AND 90 AND lon BETWEEN -180 AND 180) OR (lat=0 AND lon=0) THEN
     RAISE EXCEPTION 'Invalid coordinates' USING ERRCODE='22023';
   END IF;
 END IF;
 a:=CASE WHEN p_action='adopt' THEN p_payload->>'anchor_key' WHEN p_action='update' THEN r.anchor_key ELSE k END;
 IF a IS NULL OR length(a) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid legacy identity' USING ERRCODE='22023'; END IF;
 -- An explicit adoption must refer to an existing same-company source name. Other names cannot be silently merged.
 IF p_action='adopt' AND NOT (
    EXISTS(SELECT 1 FROM public.projects p WHERE p.company_id=p_company AND fieldwork_run_ai_private.name_key(coalesce(nullif(p.client_name,''),p.project_name))=a)
    OR EXISTS(SELECT 1 FROM public.quotations q WHERE q.company_id=p_company AND fieldwork_run_ai_private.name_key(q.payload->>'kepadaNama')=a)
 ) THEN RAISE EXCEPTION 'Legacy record changed; reload' USING ERRCODE='40001'; END IF;
 IF EXISTS(SELECT 1 FROM fieldwork_run_ai_private.customer_aliases x WHERE x.company_id=p_company
    AND x.alias_key IN (a,k) AND (p_action<>'update' OR x.profile_id<>r.id)) THEN
    RAISE EXCEPTION 'Customer name already registered' USING ERRCODE='23505';
 END IF;
 IF NOT (p_action='adopt' AND k=a) AND NOT (p_action='update' AND EXISTS(
   SELECT 1 FROM fieldwork_run_ai_private.customer_aliases x WHERE x.company_id=p_company AND x.profile_id=r.id AND x.alias_key=k))
 AND (EXISTS(SELECT 1 FROM public.projects p WHERE p.company_id=p_company AND fieldwork_run_ai_private.name_key(coalesce(nullif(p.client_name,''),p.project_name))=k)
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
COMMIT;
