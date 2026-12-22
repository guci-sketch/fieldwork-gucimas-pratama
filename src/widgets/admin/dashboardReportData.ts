import { reportExecutorLabel } from '@/shared/utils/reportPresentation';
import type { WorkReportListItem } from '@/entities/types';
import type { supabase } from '@/shared/lib/supabase';
import { FINISHED_REPORT_STATUSES } from '@/shared/api/adminReportFilters';

export interface DashboardReportData {
  ready: number;
  working: number;
  completed: number;
  flagged: number;
  recent: WorkReportListItem[];
  priority: WorkReportListItem[];
}

const DASHBOARD_REPORT_FIELDS = `
  id, status, check_in_at, check_out_at, duration_seconds, risk_score, risk_level,
  check_in_valid, check_out_valid, check_in_distance, check_out_distance, created_at,
  executor_id, project_id,
  projects(id, project_name, client_name, address, service_type),
  users!work_reports_executor_id_fkey(id, name)
`;

/** Map only fields needed by the dashboard; do not expose customer feedback. */
function toDashboardReport(row: any): WorkReportListItem {
  const project = row.projects || {};
  const executor = row.users || {};
  return {
    id: row.id,
    status: row.status || 'READY',
    checkInAt: row.check_in_at ?? null,
    checkOutAt: row.check_out_at ?? null,
    durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    riskScore: Number(row.risk_score ?? 0),
    riskLevel: row.risk_level || 'NORMAL',
    checkInValid: row.check_in_valid ?? null,
    checkOutValid: row.check_out_valid ?? null,
    checkInDistance: row.check_in_distance == null ? null : Number(row.check_in_distance),
    checkOutDistance: row.check_out_distance == null ? null : Number(row.check_out_distance),
    createdAt: row.created_at,
    project: {
      id: project.id || row.project_id || '',
      name: project.project_name || 'Proyek Lapangan',
      clientName: project.client_name || '',
      address: project.address || '',
      serviceType: project.service_type || 'GENERAL_PEST_CONTROL',
      focusTarget: null,
      targetFocus: [],
    },
    executor: { id: executor.id || row.executor_id || '', name: reportExecutorLabel(row.executor_id, executor.name) },
    treatmentSummary: null,
  };
}

/** Dashboard scope is all accessible reports for a single company, independent of list filters. */
export async function fetchDashboardReportData(
  companyId: string, client: typeof supabase
): Promise<DashboardReportData> {
  if (!companyId) throw new Error('Perusahaan aktif belum tersedia.');
  const countStatus = (statuses: string[]) => client.from('work_reports')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', companyId)
    .in('status', statuses);
  const selectReports = () => client.from('work_reports')
    .select(DASHBOARD_REPORT_FIELDS)
    .eq('company_id', companyId);
  const [ready, working, completed, flagged, recent, priority] = await Promise.all([
    countStatus(['READY']),
    countStatus(['WORKING']),
    countStatus([...FINISHED_REPORT_STATUSES]),
    countStatus(['FLAGGED']),
    selectReports().order('created_at', { ascending: false }).limit(7),
    selectReports().or('status.eq.FLAGGED,status.eq.WORKING,risk_score.gte.40,risk_level.eq.HIGH_RISK,risk_level.eq.CRITICAL')
      .order('created_at', { ascending: false }).limit(4),
  ]);
  for (const result of [ready, working, completed, flagged, recent, priority]) {
    if (result.error) throw new Error('Data dashboard belum dapat dimuat. Periksa koneksi dan akses perusahaan.');
  }
  if ([ready, working, completed, flagged].some(result => result.count == null)) {
    throw new Error('Jumlah laporan dashboard belum dapat dipastikan. Silakan coba lagi.');
  }
  return {
    ready: ready.count!,
    working: working.count!,
    completed: completed.count!,
    flagged: flagged.count!,
    recent: (recent.data ?? []).map(toDashboardReport),
    priority: (priority.data ?? []).map(toDashboardReport),
  };
}
