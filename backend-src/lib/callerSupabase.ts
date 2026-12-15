import { createClient } from '@supabase/supabase-js';
import type { Request } from 'express';
import { getSupabaseUrl, getSupabaseAnonKey } from './supabase.js';
import { HttpError } from '../utils/asyncHandler.js';

export function getCallerClient(req: Request) {
  const token = req.headers.authorization?.startsWith('Bearer ') && req.headers.authorization.slice(7);
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!token || !req.user) throw new HttpError(401, 'Sesi tidak valid.');
  if (!url || !anonKey) throw new HttpError(503, 'Konfigurasi RPC autentikasi belum tersedia. Hubungi Admin.');
  return createClient(url, anonKey, { accessToken: async () => token });
}

/** Never read through a service-role path or return legacy data on RPC failure. */
export async function readPicFeedbackForCaller(req: Request, reportId: string): Promise<string | null> {
  if (!req.user || !['ADMIN','SUPERADMIN','MASTER_SUPER_ADMIN'].includes(req.user.role)) return null;
  const {data,error}=await getCallerClient(req).rpc('fieldwork_read_pic_feedback',{p_report_id:reportId});
  if(error || (data!==null && typeof data!=='string')) {
    throw new HttpError(error?.code==='42501'?403:503,
      error?.code==='42501'?'Anda tidak memiliki akses penilaian pelanggan.':'Penilaian pelanggan belum dapat dimuat. Coba lagi atau hubungi Admin.');
  }
  return data;
}
