import { Router, Request } from 'express';
import { getSupabaseClient, isSupabaseStorageConfigured } from '../../lib/supabase.js';
import { asyncHandler, HttpError } from '../../utils/asyncHandler.js';
import { isUuid } from '../../utils/validate.js';
import { AccountProvider, provisionAccount, readAccountContext } from './accountProvisioning.js';

export const accountRouter = Router();

async function getContext(req: Request) {
  if (!isSupabaseStorageConfigured) throw new HttpError(503, 'Konfigurasi Supabase server belum lengkap.');
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Silakan masuk kembali.');
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getUser(header.slice(7));
  if (error || !data.user?.id) throw new HttpError(401, 'Sesi tidak valid. Silakan masuk kembali.');
  const company = req.header('x-company-id') || null;
  if (company && !isUuid(company)) throw new HttpError(400, 'Perusahaan tidak valid.');
  const provider: AccountProvider = {
    context: async (actor, requested) => await client.rpc('fieldwork_m_account_context', { p_actor: actor, p_requested: requested }),
    createAuth: async input => {
      const result = await client.auth.admin.createUser({ email: input.email, password: input.password, email_confirm: true });
      return { data: result.data.user ? { id: result.data.user.id } : null, error: result.error };
    },
    createProfile: async (actor, target, uid, input) => await client.rpc('fieldwork_m_create_account_profile', {
      p_actor: actor, p_company: target, p_uid: uid, p_email: input.email,
      p_name: input.name, p_role: input.role, p_phone: input.phone || null, p_nip: input.nip || null,
    }),
    lookupProfile: async uid => await client.from('users').select('id,company_id,email,role').eq('id', uid).maybeSingle(),
    deleteAuth: async uid => await client.auth.admin.deleteUser(uid),
  };
  return { actor: data.user.id, company, provider };
}

accountRouter.post('/users', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const ctx = await getContext(req);
  const user = await provisionAccount(ctx.provider, ctx.actor, ctx.company, req.body);
  res.status(201).json({ user, confirmed: true });
}));
