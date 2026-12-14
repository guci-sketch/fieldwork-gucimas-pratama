/** Use the actual shared-schema technician assignment before legacy fallbacks. */
export function resolveSpkAssignee(spk: { technician_id?: string | null; assigned_to?: string | null }, actorId: string): string {
  return spk.technician_id || spk.assigned_to || actorId;
}
