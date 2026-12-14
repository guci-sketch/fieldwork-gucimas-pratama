import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { asyncHandler, HttpError } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { getSupabaseClient, isSupabaseStorageConfigured } from '../../lib/supabase.js';
import { accountSchema, provisionAccount, type AccountProvider } from '../admin/accountProvisioning.js';

export const authRouter = Router();
const inviteSchema = accountSchema.omit({ role: true }).extend({ token: z.string().trim().min(1).max(256) }).strict();
function serverClient() {
  if (!isSupabaseStorageConfigured) throw new HttpError(503, 'Konfigurasi Supabase server belum lengkap.');
  return getSupabaseClient();
}
async function validatedInvite(token: string) {
  const client = serverClient();
  const { data, error } = await client.rpc('fieldwork_m_invite_context', { p_token: token });
  if (error?.message?.includes('FIELDWORK_INVITE_INVALID')) throw new HttpError(400, 'Token undangan tidak valid, sudah digunakan, atau kedaluwarsa.');
  if (error || !data?.company_id || !['ADMIN','TEKNISI_LAPANGAN'].includes(data.role)) throw new HttpError(503, 'Layanan undangan belum dapat digunakan.');
  return data as {company_id:string;role:'ADMIN'|'TEKNISI_LAPANGAN';expiresAt:string;companyName:string};
}

authRouter.get('/invite/:token', asyncHandler(async (req,res)=>{
  res.set('Cache-Control','no-store');
  const token = req.params.token.trim();
  if (!token || token.length>256) throw new HttpError(400,'Token undangan tidak valid.');
  const ctx=await validatedInvite(token);
  res.json({token,companyId:ctx.company_id,companyName:ctx.companyName,role:ctx.role,expiresAt:ctx.expiresAt});
}));

const invitationLimiter=rateLimit({windowMs:60_000,limit:12,standardHeaders:'draft-7',legacyHeaders:false,
  message:{error:'Terlalu banyak percobaan pendaftaran. Coba kembali sebentar lagi.'}});
authRouter.post('/register-invite', invitationLimiter, asyncHandler(async (req,res)=>{
  res.set('Cache-Control','no-store');
  const parsed=inviteSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400,parsed.error.errors[0]?.message || 'Data pendaftaran tidak valid.');
  const {token,...input}=parsed.data;
  const ctx=await validatedInvite(token);
  const client=serverClient();
  const provider:AccountProvider={
    context:async()=>await client.rpc('fieldwork_m_invite_context',{p_token:token}),
    createAuth:async d=>{
      const result=await client.auth.admin.createUser({email:d.email,password:d.password,email_confirm:true});
      return {data:result.data.user ? {id:result.data.user.id} : null,error:result.error};
    },
    createProfile:async(_actor,company,uid,d)=>await client.rpc('fieldwork_m_register_invited_profile',{
      p_token:token,p_company:company,p_uid:uid,p_email:d.email,p_name:d.name,p_role:d.role,p_phone:d.phone||null,p_nip:d.nip||null,
    }),
    lookupProfile:async uid=>await client.from('users').select('id,company_id,email,role').eq('id',uid).maybeSingle(),
    deleteAuth:async uid=>await client.auth.admin.deleteUser(uid),
  };
  const user=await provisionAccount(provider,'invite',ctx.company_id,{...input,role:ctx.role});
  res.status(201).json({success:true,user});
}));

// Legacy email-only activation was unsafe. Do not automatically re-confirm or
// reactivate an unrelated pre-existing account from an unauthenticated request.
authRouter.post('/auto-confirm-email', (_req,res)=>{
  res.status(410).json({error:'Aktivasi otomatis lama sudah dihentikan. Hubungi Admin untuk pemeriksaan akun.'});
});

authRouter.get('/me',requireAuth,asyncHandler(async(req,res)=>{
  const u=req.user!;
  res.json({user:{id:u.id,name:u.name,email:u.email,role:u.role,companyId:u.companyId}});
}));
