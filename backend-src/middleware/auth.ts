import { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';
import { HttpError, asyncHandler } from '../utils/asyncHandler.js';
import { query } from '../db/pool.js';
import { UserRole, ADMIN_ROLES } from '../types.js';
import { isUuid } from '../utils/validate.js';
import { getSupabaseClient, getSupabaseUrl, isSupabaseStorageConfigured } from '../lib/supabase.js';

export interface AuthUser {
  id: string;
  /** Perusahaan tempat user bekerja; hanya MASTER_SUPER_ADMIN dapat memilih tenant lain. */
  companyId: string | null;
  name: string;
  email: string;
  role: UserRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// ─── Verifikasi token Supabase (Tanpa perlu konfigurasi SUPABASE_JWT_SECRET di .env) ──────────────
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

async function verifyAccessToken(token: string): Promise<{ sub: string }> {
  let alg: string | undefined;
  try {
    alg = decodeProtectedHeader(token).alg;
  } catch {
    throw new HttpError(401, 'Sesi tidak valid. Silakan masuk kembali.');
  }

  try {
    // Prefer the Auth server over locally decoded claims whenever configured.
    // It validates the token against the actual Supabase project/user.
    if (isSupabaseStorageConfigured) {
      const { data,error }=await getSupabaseClient().auth.getUser(token);
      if (error || !data.user?.id || !data.user.email_confirmed_at || data.user.is_anonymous) {
        throw new HttpError(401,'Sesi tidak valid. Silakan masuk kembali.');
      }
      return {sub:data.user.id};
    }
    const base=getSupabaseUrl();
    if (!base) throw new HttpError(503,'Layanan autentikasi belum dikonfigurasi.');
    const issuer=`${base.replace(/\/$/, '')}/auth/v1`;
    if (alg === 'HS256') {
      const secret = process.env.SUPABASE_JWT_SECRET;
      if (secret) {
        const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
          algorithms: ['HS256'],
          audience: 'authenticated',
          issuer,
          requiredClaims: ['sub','exp'],
        });
        if (!payload.sub || payload.role !== 'authenticated' || payload.is_anonymous === true) throw new Error('invalid identity');
        return { sub: payload.sub };
      }
      throw new HttpError(503, 'Layanan autentikasi belum dikonfigurasi.');
    }

    if (alg === 'ES256' || alg === 'RS256') {
      jwks ??= createRemoteJWKSet(new URL(`${base.replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`));
      const { payload } = await jwtVerify(token, jwks, {
        algorithms: ['ES256', 'RS256'],
        audience: 'authenticated',
        issuer,
        requiredClaims: ['sub','exp'],
      });
      if (!payload.sub || payload.role !== 'authenticated' || payload.is_anonymous === true) throw new Error('invalid identity');
      return { sub: payload.sub };
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
  }
  throw new HttpError(401, 'Sesi telah berakhir. Silakan masuk kembali.');
}

type LiveProfile = { id:string;company_id:string|null;name:string;email:string;role:UserRole;is_active:boolean;confirmed:boolean;company_status:string|null };
export function createAuthMiddleware(
  verify: (token:string)=>Promise<{sub:string}> = verifyAccessToken,
  loadProfile: (uid:string)=>Promise<LiveProfile|undefined> = async uid => {
    const rows=await query<LiveProfile>(`select u.id, u.company_id, u.name, u.email, u.role, u.is_active,
      (a.email_confirmed_at is not null) as confirmed, c.status::text as company_status
      from public.users u left join auth.users a on a.id=u.id
      left join public.companies c on c.id=u.company_id where u.id=$1`,[uid]);
    return rows[0];
  },
) {
return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Sesi tidak ditemukan. Silakan masuk kembali.');
  const { sub } = await verify(header.slice('Bearer '.length));
  if (!isUuid(sub)) throw new HttpError(401, 'Sesi tidak valid.');

  const u=await loadProfile(sub);
  if (!u) throw new HttpError(401, 'Akun tidak terdaftar di sistem.');
  if (u.id!==sub || !u.is_active || !u.confirmed) throw new HttpError(401, 'Akun tidak aktif atau belum terkonfirmasi. Hubungi administrator.');
  if (u.role!=='ADMIN' && u.role!=='TEKNISI_LAPANGAN') throw new HttpError(403,'Peran akun ini dikelola melalui ERP.');
  if(!u.company_id || !['ACTIVE','TRIAL'].includes(u.company_status??'')) throw new HttpError(403,'Perusahaan belum aktif.');
  req.user = { id: u.id, companyId: u.company_id, name: u.name, email: u.email, role: u.role };
  next();
});
}
export const requireAuth=createAuthMiddleware();

type CompanyExists = (companyId: string) => Promise<boolean>;

/** Membatasi tenant pada perusahaan akun, kecuali pemilik sistem yang memilih tenant. */
export function createTenantMiddleware(companyExists: CompanyExists = async companyId => {
  const rows = await query('select 1 from companies where id = $1', [companyId]);
  return rows.length > 0;
}) {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) throw new HttpError(401, 'Sesi tidak ditemukan. Silakan masuk kembali.');
    const requestedCompany = req.header('x-company-id');
    if (requestedCompany && !isUuid(requestedCompany)) {
      throw new HttpError(400, 'Perusahaan yang dipilih tidak valid.');
    }

    if (user.role === 'MASTER_SUPER_ADMIN' && requestedCompany) {
      if (!(await companyExists(requestedCompany))) throw new HttpError(404, 'Perusahaan tidak ditemukan.');
      req.user = { ...user, companyId: requestedCompany };
    } else {
      if (!user.companyId) throw new HttpError(403, 'Akun Anda belum terhubung ke perusahaan manapun.');
      if (requestedCompany && requestedCompany.toLowerCase() !== user.companyId.toLowerCase()) {
        throw new HttpError(403, 'Anda tidak memiliki akses ke perusahaan tersebut.');
      }
    }
    next();
  });
}

export const withTenant = createTenantMiddleware();

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new HttpError(403, 'Anda tidak memiliki akses untuk aksi ini.');
    }
    next();
  };
}

export const isAdminRole = (role: UserRole) => ADMIN_ROLES.includes(role);

export function tenant(req: Request): string {
  const id = req.user?.companyId;
  if (!id) throw new HttpError(403, 'Perusahaan tidak ditentukan.');
  return id;
}
