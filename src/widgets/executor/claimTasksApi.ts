/** Minimal data exposed by the authorized claimable-tasks RPC. */
export interface ClaimableTask {
  reportId: string;
  projectName: string;
  workDate: string | null;
  address: string;
  serviceType: string;
}

type RpcResult = { data: unknown; error: unknown };
export type ClaimRpc = (name: string, args?: Record<string, unknown>) => PromiseLike<RpcResult>;

/** Never falls back to unrestricted table access when the RPC is absent or rejects. */
export async function listClaimableTasks(rpc: ClaimRpc): Promise<ClaimableTask[]> {
  const { data, error } = await rpc('fieldwork_list_claimable_tasks');
  if (error || !Array.isArray(data)) throw new Error('Daftar tugas tersedia belum dapat dimuat. Periksa koneksi atau hubungi Admin.');
  return data.map((row: unknown) => {
    if (!row || typeof row !== 'object') throw new Error('Data tugas tersedia tidak dapat dibaca.');
    const value = row as Record<string, unknown>;
    if (typeof value.report_id !== 'string' || !value.report_id.trim()) throw new Error('Data tugas tersedia tidak dapat dibaca.');
    return {
      reportId: value.report_id,
      projectName: typeof value.project_name === 'string' && value.project_name.trim() ? value.project_name : 'Tugas lapangan',
      workDate: typeof value.work_date === 'string' ? value.work_date : null,
      address: typeof value.address === 'string' ? value.address : '',
      serviceType: typeof value.service_type === 'string' ? value.service_type : '',
    };
  });
}

/** Server performs the conditional claim and admin event atomically; no optimistic assignment. */
export async function claimAvailableTask(rpc: ClaimRpc, reportId: string): Promise<boolean> {
  if (!reportId.trim()) throw new Error('Tugas tidak valid.');
  const { data, error } = await rpc('fieldwork_claim_task', { p_report_id: reportId });
  if (error) throw new Error('Tugas tidak dapat diambil. Periksa koneksi atau muat ulang daftar tugas.');
  if (!Array.isArray(data) || data.length !== 1 || !data[0] || typeof data[0] !== 'object') {
    throw new Error('Hasil pengambilan tugas belum dapat dipastikan. Muat ulang jadwal Anda.');
  }
  const row = data[0] as Record<string, unknown>;
  if (row.report_id !== reportId || typeof row.claimed !== 'boolean') {
    throw new Error('Hasil pengambilan tugas belum dapat dipastikan. Muat ulang jadwal Anda.');
  }
  return row.claimed;
}
