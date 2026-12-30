import { withoutArchivedIds } from '@/shared/api/qaArchiveVisibility';
import { reportExecutorLabel } from '@/shared/utils/reportPresentation';
import type { WorkReportListItem } from '@/entities/types';
import type { supabase } from '@/shared/lib/supabase';
import { FINISHED_REPORT_STATUSES } from '@/shared/api/adminReportFilters';

const PRIORITY_LIMIT = 4;
const ACTIONABLE_STATUSES = ['READY', 'WORKING', 'COMPLETED', 'FLAGGED'];

/** Priority is determined by actionable risk, not newest normal activity. */
export function dashboardPriorityKind(report: Pick<WorkReportListItem, 'status' | 'riskLevel' | 'riskScore'>) {
  if (!ACTIONABLE_STATUSES.includes(report.status)) return null;
  if (report.riskLevel === 'CRITICAL') return { rank: 5, label: 'Risiko kritis' };
  if (report.riskLevel === 'HIGH_RISK') return { rank: 4, label: 'Risiko tinggi' };
  if (report.status === 'FLAGGED') return { rank: 3, label: 'Perlu pemeriksaan' };
  if (report.riskLevel === 'REVIEW' || report.riskScore >= 40) return { rank: 2, label: 'Risiko perlu diperiksa' };
  if (report.status === 'WORKING') return { rank: 1, label: 'Sedang dikerjakan' };
  return null;
}

function rankDashboardPriority(rows: WorkReportListItem[]): WorkReportListItem[] {
  return Array.from(new Map(rows.map(row => [row.id, row])).values())
    .filter(row => dashboardPriorityKind(row) !== null)
    .sort((a, b) =>
      dashboardPriorityKind(b)!.rank - dashboardPriorityKind(a)!.rank ||
      b.riskScore - a.riskScore ||
      Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
      a.id.localeCompare(b.id)
    )
    .slice(0, PRIORITY_LIMIT);
}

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
  companyId: string, client: typeof supabase, archivedReportIds: readonly string[] = []
): Promise<DashboardReportData> {
  if (!companyId) throw new Error('Perusahaan aktif belum tersedia.');
  const countStatus = (statuses: string[]) => withoutArchivedIds(client.from('work_reports')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', companyId)
    .in('status', statuses), archivedReportIds);
  const selectReports = () => withoutArchivedIds(client.from('work_reports')
    .select(DASHBOARD_REPORT_FIELDS)
    .eq('company_id', companyId), archivedReportIds);
  // Bound each severity tier independently; overlapping hits are deduplicated
  // after fetching, so newer normal work cannot crowd out older high-risk reports.
  const priorityTier = () => selectReports()
    .in('status', ACTIONABLE_STATUSES)
    .order('risk_score', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(PRIORITY_LIMIT);
  const [ready, working, completed, flagged, recent, ...priorityResults] = await Promise.all([
    countStatus(['READY']),
    countStatus(['WORKING']),
    countStatus([...FINISHED_REPORT_STATUSES]).not('check_out_at', 'is', null),
    countStatus(['FLAGGED']),
    selectReports().order('created_at', { ascending: false }).order('id', { ascending: true }).limit(7),
    priorityTier().eq('risk_level', 'CRITICAL'),
    priorityTier().eq('risk_level', 'HIGH_RISK'),
    priorityTier().eq('status', 'FLAGGED'),
    priorityTier().eq('risk_level', 'REVIEW'),
    priorityTier().gte('risk_score', 40),
    priorityTier().eq('status', 'WORKING'),
  ]);
  for (const result of [ready, working, completed, flagged, recent, ...priorityResults]) {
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
    priority: rankDashboardPriority(priorityResults.flatMap(result => (result.data ?? []).map(toDashboardReport))),
  };
}
