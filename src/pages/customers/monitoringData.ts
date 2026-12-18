/** Rules shared by the warranty monitor; project records must be proven completed. */
export interface WarrantyProject {
  id: string;
  quotation_id?: string | null;
  client_name?: string | null;
  project_name?: string | null;
  address?: string | null;
  service_type?: string | null;
  warranty_months?: number | null;
  work_date?: string | null;
  created_at?: string | null;
  work_reports?: { status?: string | null }[] | { status?: string | null } | null;
}

export function eligibleWarrantyProjects(projects: WarrantyProject[], quotationIds: Set<string>): WarrantyProject[] {
  return projects.filter(p => {
    const reports = Array.isArray(p.work_reports) ? p.work_reports : p.work_reports ? [p.work_reports] : [];
    const start = p.work_date || p.created_at;
    return Number(p.warranty_months) > 0 &&
      Number.isFinite(Number(p.warranty_months)) && !!(p.client_name || p.project_name)?.trim() &&
      !!start && Number.isFinite(new Date(start).getTime()) &&
      reports.some(r => r.status === 'COMPLETED' || r.status === 'REVIEWED') &&
      !(p.quotation_id && quotationIds.has(p.quotation_id));
  });
}

export function validCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return year >= 100 && d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function readControlHistory(payload: Record<string, unknown>, createdAt: string | null) {
  const dateValue = String(payload.tanggal || payload.handledAt || createdAt || '');
  const date = new Date(dateValue);
  const actionOnly = Boolean(payload.nextControlDate) && !payload.hasilKontrol;
  return {
    tanggal: Number.isNaN(date.getTime()) ? null : date,
    teknisi: String(payload.teknisi || payload.handledBy || 'Tim Lapangan'),
    catatan: String(payload.catatan || payload.note || ''),
    hasilKontrol: actionOnly ? 'perlu_tindak_lanjut' as const :
      (['baik', 'perlu_tindak_lanjut', 'darurat'].includes(String(payload.hasilKontrol)) ? payload.hasilKontrol as 'baik' | 'perlu_tindak_lanjut' | 'darurat' : 'perlu_tindak_lanjut' as const),
    actionOnly,
  };
}

/** Month arithmetic keeps the day when possible and clamps at the end of shorter months. */
export function addCalendarMonths(start: Date, months: number): Date {
  const result = new Date(start);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const last = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, last));
  return result;
}

export function eligibleWarrantyQuotations<T extends {status: string; garansiNilai?: number | null; garansiTahun?: number | null; dealAt?: Date | string | null}>(quotes: T[]): T[] {
  return quotes.filter(q => q.status === 'deal' && Number.isFinite(Number(q.garansiNilai ?? q.garansiTahun ?? 0)) &&
    Number(q.garansiNilai ?? q.garansiTahun ?? 0) > 0 && !!q.dealAt && Number.isFinite(new Date(q.dealAt).getTime()));
}
