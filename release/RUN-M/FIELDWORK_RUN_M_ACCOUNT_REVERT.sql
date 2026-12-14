-- Removes RUN-M functions only; no created user/profile changes. Revert app first.
BEGIN;
DROP FUNCTION IF EXISTS public.fieldwork_m_register_invited_profile(text,uuid,uuid,text,text,text,text,text);
DROP FUNCTION IF EXISTS public.fieldwork_m_invite_context(text);
DROP FUNCTION IF EXISTS public.fieldwork_m_create_account_profile(uuid,uuid,uuid,text,text,text,text,text);
DROP FUNCTION IF EXISTS public.fieldwork_m_account_context(uuid,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
