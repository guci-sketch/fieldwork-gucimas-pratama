/** Minimal event data from a tenant-authorized server RPC. */
export type ClaimEvent = { eventId: string; reportId: string; technicianId: string; occurredAt: string };
type Rpc = (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

export async function listClaimEvents(rpc: Rpc): Promise<ClaimEvent[]> {
  const { data, error } = await rpc('fieldwork_list_claim_events', { p_limit: 30 });
  if (error || !Array.isArray(data)) throw new Error('Pemberitahuan pengambilan tugas belum tersedia.');
  return data.map((value: unknown) => {
    if (!value || typeof value !== 'object') throw new Error('Pemberitahuan tidak dapat dibaca.');
    const row = value as Record<string, unknown>;
    if (typeof row.event_id !== 'string' || typeof row.report_id !== 'string' ||
        typeof row.technician_id !== 'string' || typeof row.occurred_at !== 'string' ||
        !row.event_id || !row.report_id || !row.technician_id || !Number.isFinite(Date.parse(row.occurred_at))) {
      throw new Error('Pemberitahuan tidak dapat dibaca.');
    }
    return { eventId: row.event_id, reportId: row.report_id, technicianId: row.technician_id, occurredAt: row.occurred_at };
  });
}
