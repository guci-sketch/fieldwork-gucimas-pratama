/** NULL is an explicit Admin decision, never the default of an empty form. */
export function resolveNewReportExecutor(explicit: string | null | undefined, actor: { uid: string; role: string }): string | null {
  if (actor.role === 'TEKNISI_LAPANGAN') {
    if (explicit !== undefined && explicit !== actor.uid) throw new Error('Teknisi hanya dapat membuat tugas untuk dirinya sendiri.');
    return actor.uid;
  }
  const isAdmin = ['ADMIN', 'SUPERADMIN', 'MASTER_SUPER_ADMIN'].includes(actor.role);
  if (!isAdmin && actor.role !== 'MARKETING') throw new Error('Anda tidak berhak membuat tugas lapangan.');
  if (explicit === null && isAdmin) return null;
  if (typeof explicit !== 'string' || !explicit.trim() || explicit !== explicit.trim()) {
    throw new Error('Pilih teknisi aktif atau, sebagai Admin, pilih belum ditetapkan secara eksplisit.');
  }
  return explicit;
}

export function resolveProjectCompanyId(actor: { role: string; companyId: string } | null, activeCompanyId: string | null): string | null {
  if (!actor) return null;
  return (actor.role === 'MASTER_SUPER_ADMIN' ? activeCompanyId || actor.companyId : actor.companyId) || null;
}

export const UNASSIGNED_TASK_OPTION = '__unassigned__';

export function isActiveTechnicianForCompany(row: { id: string; company_id: string | null; role: string; is_active: boolean } | null, executorId: string, companyId: string): boolean {
  return Boolean(row && row.id === executorId && row.company_id === companyId && row.role === 'TEKNISI_LAPANGAN' && row.is_active === true);
}

export function readyReportAssignment(executorId: string | null) {
  return { executor_id: executorId, status: 'READY' as const, team_members: [] };
}

/** Reject an incomplete or stale roster even when the explicit choice is unassigned. */
export function resolveScheduledExecutor(selection: string, currentScope: string | null, loadedScope: string | null, activeIds: ReadonlySet<string>): string | null {
  if (!currentScope || currentScope !== loadedScope) throw new Error('Daftar teknisi belum dimuat untuk sesi perusahaan ini.');
  if (selection === UNASSIGNED_TASK_OPTION) return null;
  if (!selection || !activeIds.has(selection)) throw new Error('Pilih teknisi aktif atau pilih belum ditetapkan.');
  return selection;
}

/** Reconciliation only treats a known active technician as a report owner. */
export function resolveReconciledExecutor(creator: string | null | undefined, activeTechnicianIds: ReadonlySet<string>): string | null {
  return creator && activeTechnicianIds.has(creator) ? creator : null;
}
