import { Router, Request } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { getSupabaseClient, isSupabaseStorageConfigured } from '../../lib/supabase.js';
import { asyncHandler, HttpError } from '../../utils/asyncHandler.js';
import { isUuid } from '../../utils/validate.js';
import { AccountProvider, provisionAccount, readAccountContext } from './accountProvisioning.js';

export const accountRouter = Router();

async function getContext(req: Request) {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ') || !header.slice(7).trim()) throw new HttpError(401, 'Silakan masuk kembali.');
  if (!isSupabaseStorageConfigured) throw new HttpError(503, 'Konfigurasi Supabase server belum lengkap.');
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getUser(header.slice(7));
  if (error || !data.user?.id || !data.user.email_confirmed_at || data.user.is_anonymous) throw new HttpError(401, 'Sesi tidak valid. Silakan masuk kembali.');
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
  return { actor: data.user.id, company, provider, client };
}

// In-process limiter is defence in depth; deployment edge rate limiting is also
// needed across serverless instances. No user payload or token is logged.
const provisioningLimiter = rateLimit({windowMs:60_000,limit:20,standardHeaders:'draft-7',legacyHeaders:false,
  message:{error:'Terlalu banyak permintaan. Coba kembali sebentar lagi.'}});
accountRouter.use(['/users','/invites'], (_req,res,next)=>{res.set('Cache-Control','no-store');next();});
accountRouter.post('/users', provisioningLimiter, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const ctx = await getContext(req);
  const user = await provisionAccount(ctx.provider, ctx.actor, ctx.company, req.body);
  res.status(201).json({ user, confirmed: true });
}));

const createInviteSchema = z.object({
  role: z.enum(['ADMIN','TEKNISI_LAPANGAN']),
  companyId: z.string().uuid().optional(),
}).strict();

accountRouter.post('/invites', provisioningLimiter, asyncHandler(async(req,res)=>{
  const parsed=createInviteSchema.safeParse(req.body);
  if(!parsed.success) throw new HttpError(400,'Data undangan tidak valid.');
  const {actor,company,client}=await getContext(req);
  const requested=parsed.data.companyId ?? company;
  if(company && parsed.data.companyId && company.toLowerCase()!==parsed.data.companyId.toLowerCase())
    throw new HttpError(403,'Perusahaan tidak sesuai dengan sesi.');
  const {data,error}=await client.rpc('fieldwork_ab_create_invite',{
    p_actor:actor,p_company:requested,p_role:parsed.data.role,
  });
  if(error?.code==='42501') throw new HttpError(403,'Hanya Admin aktif perusahaan ini yang dapat membuat undangan.');
  if(error || !data || typeof data.token!=='string' || data.role!==parsed.data.role ||
    !isUuid(data.companyId) || !(Date.parse(data.expiresAt)>Date.now()) ||
    (requested && requested.toLowerCase()!==data.companyId.toLowerCase()))
    throw new HttpError(503,'Undangan belum dapat dibuat. Coba lagi atau hubungi Admin.');
  res.status(201).json({token:data.token,companyId:data.companyId,companyName:data.companyName,role:data.role,expiresAt:data.expiresAt});
}));
