import type { AppUser } from '@/entities/types';

export interface TechnicianScope {
  ownerUid: string;
  companyId: string;
}

/** Cache keys must include both account and company; never infer ownership of legacy keys. */
export function technicianScope(user: AppUser | null): TechnicianScope | null {
  if (!user?.isActive || user.role !== 'TEKNISI_LAPANGAN' || !user.uid || !user.companyId) return null;
  return { ownerUid: user.uid, companyId: user.companyId };
}

export function sameTechnicianScope(a: TechnicianScope | null, b: TechnicianScope | null): boolean {
  return a !== null && b !== null && a.ownerUid === b.ownerUid && a.companyId === b.companyId;
}

export function technicianNamespace(uid: string, companyId: string): string {
  if (!uid || !companyId) throw new Error('Sesi teknisi/perusahaan belum tersedia.');
  return `${encodeURIComponent(uid)}:${encodeURIComponent(companyId)}`;
}

export function technicianDraftKey(uid: string, companyId: string, reportId: string): string {
  return `fw_tech_draft_v2:${technicianNamespace(uid, companyId)}:${encodeURIComponent(reportId)}`;
}

export function scopedReportStorageKey(prefix: string, uid: string, companyId: string, reportId: string): string {
  return `${prefix}_v2:${technicianNamespace(uid, companyId)}:${encodeURIComponent(reportId)}`;
}

export interface QueueOwnership {
  ownerUid?: string;
  companyId?: string;
}

/** Ownerless or foreign records remain on disk, but never enter this account's view. */
export function ownedQueueItems<T extends QueueOwnership>(items: readonly T[], scope: TechnicianScope | null): T[] {
  if (!scope) return [];
  return items.filter(item => sameTechnicianScope(
    { ownerUid: item.ownerUid || '', companyId: item.companyId || '' }, scope
  ));
}

export const OFFLINE_FIELD_EVIDENCE_ERROR =
  'Check-in, check-out, GPS dan foto lapangan memerlukan internet. Ambil ulang bukti saat online.';
export const OFFLINE_TREATMENT_ERROR =
  'Treatment belum dikirim. Simpan sebagai draf formulir lokal, lalu kirim secara manual saat online.';
export const OFFLINE_REPLAY_DISABLED =
  'Data antrean lama tidak dikirim otomatis. Periksa laporan di server dan hubungi Admin bila perlu.';
