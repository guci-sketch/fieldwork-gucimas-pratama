/** Changing the leader must not silently retain either leader as an extra member. */
export function teamAfterOwnerChange(ids: string[], oldOwner: string, nextOwner: string): string[] {
  return ids.filter(id => id !== oldOwner && id !== nextOwner);
}

/** Assignment choices must come from the freshly loaded active technician list. */
export function validateAssignment(owner: string, teamIds: string[], activeTechnicianIds: string[]): string | null {
  const activeIds = new Set(activeTechnicianIds);
  if (!owner || !activeIds.has(owner)) return 'Pilih penanggung jawab yang aktif.';
  if (teamIds.some(id => !activeIds.has(id))) {
    return 'Keluarkan anggota yang tidak aktif atau tidak tersedia sebelum menyimpan.';
  }
  return null;
}


/** Historical report ownership must stay visible even when the active roster is incomplete. */
export function recordedAssignmentLabel(owner: string, reportOwner: string, reportOwnerName: string, loading: boolean): string {
  const name = owner === reportOwner ? reportOwnerName.trim() || 'Penanggung jawab tercatat' : 'Penanggung jawab dipilih';
  return loading ? name : `${name} (tidak tersedia dalam daftar aktif)`;
}
