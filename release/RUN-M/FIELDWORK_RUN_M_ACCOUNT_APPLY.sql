-- RUN-M revised: NO account limit (SaaS deferred). Does not change existing users or RLS.
-- These functions are server-only, not callable by anon/authenticated.
BEGIN;
CREATE OR REPLACE FUNCTION public.fieldwork_m_account_context(p_actor uuid, p_requested uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $actor$
DECLARE actor public.users%ROWTYPE;
BEGIN
  SELECT * INTO actor FROM public.users WHERE id = p_actor AND is_active = true FOR SHARE;
  IF NOT FOUND OR actor.role::text <> 'ADMIN' OR actor.company_id IS NULL
     OR (p_requested IS NOT NULL AND p_requested IS DISTINCT FROM actor.company_id)
     OR NOT EXISTS (SELECT 1 FROM public.companies WHERE id=actor.company_id AND status::text IN ('ACTIVE','TRIAL')) THEN
    RAISE EXCEPTION 'FIELDWORK_ACCOUNT_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN pg_catalog.jsonb_build_object('company_id',actor.company_id);
END;
$actor$;
REVOKE ALL ON FUNCTION public.fieldwork_m_account_context(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldwork_m_account_context(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.fieldwork_m_create_account_profile(
  p_actor uuid, p_company uuid, p_uid uuid, p_email text, p_name text,
  p_role text, p_phone text, p_nip text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $profile$
DECLARE target uuid; new_user public.users%ROWTYPE;
BEGIN
  target := (public.fieldwork_m_account_context(p_actor,p_company)->>'company_id')::uuid;
  IF p_role NOT IN ('ADMIN','TEKNISI_LAPANGAN') OR p_role IS NULL THEN
    RAISE EXCEPTION 'FIELDWORK_ACCOUNT_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id=p_uid
    AND lower(email)=lower(p_email) AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'FIELDWORK_AUTH_NOT_CONFIRMED' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.users(id,company_id,name,email,role,phone,nip,password_hash,is_active)
  VALUES(p_uid,target,btrim(p_name),lower(btrim(p_email)),p_role::public.user_role,
    nullif(btrim(p_phone),''),nullif(btrim(p_nip),''),'managed-by-supabase-auth',true)
  RETURNING * INTO new_user;
  RETURN pg_catalog.jsonb_build_object('id',new_user.id,'name',new_user.name,
    'email',new_user.email,'role',new_user.role,'phone',new_user.phone,'nip',new_user.nip,
    'is_active',new_user.is_active,'created_at',new_user.created_at);
END;
$profile$;
REVOKE ALL ON FUNCTION public.fieldwork_m_create_account_profile(uuid,uuid,uuid,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldwork_m_create_account_profile(uuid,uuid,uuid,text,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.fieldwork_m_invite_context(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $invite$
DECLARE inv public.invites%ROWTYPE; expires timestamptz;
BEGIN
  SELECT * INTO inv FROM public.invites WHERE id=btrim(p_token) FOR UPDATE;
  IF NOT FOUND OR coalesce(inv.payload->>'used','false') <> 'false'
     OR inv.payload->>'role' IS NULL OR inv.payload->>'role' NOT IN ('ADMIN','TEKNISI_LAPANGAN')
     OR NOT EXISTS (SELECT 1 FROM public.companies WHERE id=inv.company_id AND status::text IN ('ACTIVE','TRIAL')) THEN
    RAISE EXCEPTION 'FIELDWORK_INVITE_INVALID' USING ERRCODE = '22023';
  END IF;
  BEGIN
    expires := (inv.payload->>'expiresAt')::timestamptz;
  EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
    RAISE EXCEPTION 'FIELDWORK_INVITE_INVALID' USING ERRCODE = '22023';
  END;
  IF expires IS NULL OR expires <= pg_catalog.clock_timestamp() THEN
    RAISE EXCEPTION 'FIELDWORK_INVITE_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN pg_catalog.jsonb_build_object('company_id',inv.company_id,'role',inv.payload->>'role',
    'expiresAt',expires,'companyName',inv.payload->>'companyName');
END;
$invite$;
REVOKE ALL ON FUNCTION public.fieldwork_m_invite_context(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldwork_m_invite_context(text) TO service_role;

CREATE OR REPLACE FUNCTION public.fieldwork_m_register_invited_profile(
  p_token text,p_company uuid,p_uid uuid,p_email text,p_name text,p_role text,p_phone text,p_nip text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $register$
DECLARE ctx jsonb; new_user public.users%ROWTYPE;
BEGIN
  -- The row lock in invite_context lasts through profile insertion and token consumption.
  ctx := public.fieldwork_m_invite_context(p_token);
  IF (ctx->>'company_id')::uuid IS DISTINCT FROM p_company
     OR ctx->>'role' IS DISTINCT FROM p_role THEN
    RAISE EXCEPTION 'FIELDWORK_INVITE_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id=p_uid AND lower(email)=lower(p_email)
      AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'FIELDWORK_AUTH_NOT_CONFIRMED' USING ERRCODE = '23514';
  END IF;
  -- Strict insert, NOT an upsert. Never move or reactivate an existing account.
  INSERT INTO public.users(id,company_id,name,email,role,phone,nip,password_hash,is_active)
  VALUES(p_uid,p_company,btrim(p_name),lower(btrim(p_email)),p_role::public.user_role,
    nullif(btrim(p_phone),''),nullif(btrim(p_nip),''),'managed-by-supabase-auth',true)
  RETURNING * INTO new_user;
  UPDATE public.invites SET payload=payload || pg_catalog.jsonb_build_object(
    'used',true,'usedBy',p_uid,'usedByEmail',new_user.email,'usedByName',new_user.name,'usedAt',pg_catalog.now())
  WHERE id=btrim(p_token);
  RETURN pg_catalog.jsonb_build_object('id',new_user.id,'name',new_user.name,'email',new_user.email,
    'role',new_user.role,'phone',new_user.phone,'nip',new_user.nip,'is_active',new_user.is_active,'created_at',new_user.created_at);
END;
$register$;
REVOKE ALL ON FUNCTION public.fieldwork_m_register_invited_profile(text,uuid,uuid,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldwork_m_register_invited_profile(text,uuid,uuid,text,text,text,text,text) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
