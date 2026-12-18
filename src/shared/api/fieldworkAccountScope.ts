/** Fieldwork is the two-role thesis app; other roles remain ERP managed.
 * These are client-side presentation/defence-in-depth checks, not database authorization.
 */
export const FIELDWORK_ACCOUNT_ROLES = ['ADMIN', 'TEKNISI_LAPANGAN'] as const;
export function isFieldworkAccountRole(role: unknown): boolean {
  return role === 'ADMIN' || role === 'TEKNISI_LAPANGAN';
}
export function scopeFieldworkAccounts<T extends { role: unknown; company_id?: string | null }>(
  rows: T[], companyId: string,
): T[] {
  return rows.filter(row => row.company_id === companyId && isFieldworkAccountRole(row.role));
}
export function canManageFieldworkAccount(
  actor: { role?: string; uid?: string; companyId?: string | null; isActive?: boolean } | null | undefined,
  target: { id: string; role: unknown; company_id?: string | null },
): boolean {
  return Boolean(actor?.role === 'ADMIN' && actor.isActive && actor.companyId &&
    target.id !== actor.uid && target.company_id === actor.companyId && target.role === 'TEKNISI_LAPANGAN');
}
