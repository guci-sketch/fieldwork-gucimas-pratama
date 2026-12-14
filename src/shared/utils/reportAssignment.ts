/** Creator identity is not an assignment. Only an explicit choice or technician
 * creating their own field task should be stored as executor. */
export function resolveNewReportExecutor(explicit: string | undefined, actor: { uid: string; role: string }): string | null {
  return explicit || (actor.role === 'TEKNISI_LAPANGAN' ? actor.uid : null);
}

/** Reconciliation only treats a known active technician as a report owner. */
export function resolveReconciledExecutor(creator: string | null | undefined, activeTechnicianIds: ReadonlySet<string>): string | null {
  return creator && activeTechnicianIds.has(creator) ? creator : null;
}
