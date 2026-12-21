/**
 * Invite Service — token-based user & Superadmin onboarding
 */

import type { UserRole } from '@/entities/types';
import { supabase } from '@/shared/lib/supabase';
import { api, ApiError } from './client';

export type InviteRole = Extract<
    UserRole,
    "SUPERADMIN" | "ADMIN" | "MARKETING" | "INVENTORY" | "TEKNISI_LAPANGAN"
>;

export interface Invite {
    id: string;
    companyId: string;
    companyName: string;
    role: InviteRole;
    createdBy: string;
    createdAt: Date;
    expiresAt: Date;
    used: boolean;
    usedBy: string | null;
}

export interface CreateInviteParams {
    companyId: string;
    companyName: string;
    role: InviteRole;
    createdBy: string;
}

export async function requestInvite(params: CreateInviteParams): Promise<{token:string; expiresAt:Date; role:InviteRole}> {
    if (params.role !== 'ADMIN' && params.role !== 'TEKNISI_LAPANGAN') {
        throw new ApiError(403, 'Fieldwork hanya mendukung undangan Admin dan Teknisi Lapangan.');
    }
    const result=await api.post<{token:string;companyId:string;role:InviteRole;expiresAt:string}>('/admin/invites',{
        companyId:params.companyId,role:params.role,
    });
    const expiresAt=new Date(result.expiresAt);
    if(!result.token || result.companyId!==params.companyId || result.role!==params.role || !(expiresAt.getTime()>Date.now()))
        throw new ApiError(503,'Status pembuatan undangan belum dapat dipastikan.');
    return {token:result.token,role:result.role,expiresAt};
}
export async function createInvite(params: CreateInviteParams): Promise<string> {
    return (await requestInvite(params)).token;
}

/**
 * Mengambil daftar token undangan untuk suatu perusahaan (opsional difilter berdasarkan role, mis. 'SUPERADMIN').
 */
export async function getInvitesByCompany(companyId: string, roleFilter?: InviteRole): Promise<Invite[]> {
    const { data, error } = await supabase
        .from('invites')
        .select('id, company_id, payload, created_at')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

    if (error || !data) return [];

    const list: Invite[] = data.map((row: any) => {
        const p = row.payload || {};
        return {
            id: row.id,
            companyId: row.company_id,
            companyName: p.companyName || '',
            role: (p.role || 'SUPERADMIN') as InviteRole,
            createdBy: p.createdBy || '',
            createdAt: row.created_at ? new Date(row.created_at) : new Date(),
            expiresAt: p.expiresAt ? new Date(p.expiresAt) : new Date(Date.now() + 7 * 86400000),
            used: Boolean(p.used),
            usedBy: p.usedBy || null,
        };
    });

    return roleFilter ? list.filter(i => i.role === roleFilter) : list;
}

/**
 * Menghapus / mencabut token undangan.
 */
export async function revokeInvite(token: string): Promise<void> {
    const { error } = await supabase.from('invites').delete().eq('id', token);
    if (error) throw new Error(error.message);
}

/** Validate opaque bearer invitation by POST body; never put it in an API URL or log it. */
export async function getInviteByToken(token: string): Promise<Invite | null> {
    const clean = token.trim().replace(/^["']|["']$/g, '');
    if (!clean || clean.length>256) return null;
    const res = await fetch('/api/auth/invite/validate', {
        method:'POST', cache:'no-store', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token:clean}),
    });
    if (res.status === 400 || res.status === 404) return null;
    const d = await res.json().catch(() => null);
    if (!res.ok || !d || !['ADMIN','TEKNISI_LAPANGAN'].includes(d.role) || !(Date.parse(d.expiresAt) > Date.now())) {
        throw new Error(res.status===429?'Terlalu banyak percobaan. Coba kembali sebentar lagi.':'Layanan undangan belum dapat digunakan.');
    }
    return { id:clean, companyId:d.companyId, companyName:d.companyName || 'Perusahaan',
      role:d.role, createdBy:'', createdAt:new Date(), expiresAt:new Date(d.expiresAt), used:false, usedBy:null };
}

/** Remove stale legacy onboarding credentials/PII. No retry or repair RPC from browser. */
export function clearLegacyPendingInvite() {
    try { localStorage.removeItem('fw_pending_invite_v1'); } catch { /* storage unavailable */ }
}
