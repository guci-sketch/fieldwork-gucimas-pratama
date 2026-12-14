import { z } from 'zod';
import { HttpError } from '../../utils/asyncHandler.js';

export const accountSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email tidak valid.').max(254),
  password: z.string().min(8, 'Password minimal 8 karakter.').max(72).refine(v => Buffer.byteLength(v, 'utf8') <= 72, 'Password terlalu panjang.'),
  name: z.string().trim().min(2, 'Nama wajib diisi.').max(120),
  role: z.enum(['ADMIN', 'TEKNISI_LAPANGAN']),
  phone: z.string().trim().max(30).optional(),
  nip: z.string().trim().max(40).optional(),
}).strict();

export type NewAccount = z.infer<typeof accountSchema>;
export type AccountContext = { company_id: string; role?: string };
type Failure = { code?: string; message?: string; status?: number };
type Result<T> = { data: T | null; error: Failure | null };
export type AccountProfile = { id: string; email: string; name: string; role: string; phone: string | null; nip: string | null; is_active: boolean; created_at: string };
export interface AccountProvider {
  context(actor: string, company: string | null): Promise<Result<AccountContext>>;
  createAuth(input: NewAccount): Promise<Result<{ id: string }>>;
  createProfile(actor: string, company: string, uid: string, input: NewAccount): Promise<Result<AccountProfile>>;
  lookupProfile(uid: string): Promise<Result<{id: string; company_id: string; email: string; role: string}>>;
  deleteAuth(uid: string): Promise<{error: Failure | null}>;
}

function databaseError(error: Failure | null): HttpError {
  if (error?.message?.includes('FIELDWORK_INVITE_INVALID')) return new HttpError(400, 'Token undangan tidak valid, sudah digunakan, atau kedaluwarsa.');
  if (error?.code === '42501') return new HttpError(403, 'Anda tidak memiliki akses untuk mengelola akun perusahaan ini.');
  if (error?.code === '23505') return new HttpError(409, 'Email atau NIP sudah terdaftar.');
  return new HttpError(503, 'Layanan pengelolaan akun belum dapat digunakan. Hubungi pengelola sistem.');
}

export async function readAccountContext(provider: AccountProvider, actor: string, company: string | null): Promise<AccountContext> {
  const { data, error } = await provider.context(actor, company);
  if (error || !data || !data.company_id) {
    throw databaseError(error);
  }
  return data;
}

export async function provisionAccount(provider: AccountProvider, actor: string, company: string | null, payload: unknown): Promise<AccountProfile> {
  const parsed = accountSchema.safeParse(payload);
  if (!parsed.success) throw new HttpError(400, parsed.error.errors[0]?.message || 'Data akun tidak valid.');
  const input = parsed.data;
  const context = await readAccountContext(provider, actor, company);
  if (company && context.company_id.toLowerCase() !== company.toLowerCase()) throw new HttpError(403, 'Perusahaan tidak sesuai dengan sesi atau undangan.');
  if (context.role && context.role !== input.role) throw new HttpError(400, 'Role undangan berubah. Buka kembali tautan undangan.');
  const auth = await provider.createAuth(input);
  if (auth.error || !auth.data?.id) {
    const duplicate = ['email_exists', 'user_already_exists'].includes(auth.error?.code || '') ||
      /already|registered|exists/i.test(auth.error?.message || '');
    throw new HttpError(duplicate ? 409 : (auth.error?.status && auth.error.status < 500 ? 400 : 503), duplicate ? 'Email sudah terdaftar.' : 'Akun login belum dapat dibuat. Periksa email dan ketentuan kata sandi, atau coba lagi nanti.');
  }
  const uid = auth.data.id;
  let profile: Result<AccountProfile>;
  try {
    profile = await provider.createProfile(actor, context.company_id, uid, input);
  } catch {
    profile = { data: null, error: null };
  }
  if (!profile.error && profile.data?.id === uid) return profile.data;
  // Auth and PostgreSQL are separate operations. Never delete an existing account,
  // or an account whose profile may have committed despite a network failure.
  // Only compensate on a definite PostgreSQL rejection. Transport/unknown failures
  // could still be committing; deleting during that window risks orphaning the profile.
  if (!profile.error?.code || !/^[0-9A-Z]{5}$/.test(profile.error.code) || profile.error.code.startsWith('PGRST')) {
    console.error('[RUN-M] provisioning outcome uncertain; inspect newly created auth uid', uid);
    throw new HttpError(503, 'Status pembuatan akun belum dapat dipastikan. Muat ulang daftar pengguna dan hubungi Admin sistem bila belum terlihat.');
  }
  try {
    const lookup = await provider.lookupProfile(uid);
    if (lookup.error || lookup.data) {
      console.error('[RUN-M] provisioning outcome uncertain; inspect newly created auth uid', uid);
      throw new HttpError(503, 'Status pembuatan akun belum dapat dipastikan. Muat ulang daftar pengguna dan hubungi Admin sistem bila belum terlihat.');
    }
    const deletion = await provider.deleteAuth(uid);
    if (deletion.error) throw new Error('compensation_failed');
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('[RUN-M] account compensation requires manual review', uid);
    throw new HttpError(503, 'Penyimpanan akun gagal dan memerlukan pemeriksaan Admin sistem. Jangan ulangi pembuatan sebelum diperiksa.');
  }
  throw databaseError(profile.error);
}
