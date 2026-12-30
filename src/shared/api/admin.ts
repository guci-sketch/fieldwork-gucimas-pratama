import { readQaHiddenIds } from '@/pages/qa-cleanup/qaCleanupApi';
import { withoutArchivedIds } from './qaArchiveVisibility';
import { checkOpenAccountResponsibilities } from '@/shared/utils/accountWorkPreflight';
import { hasActualCheckout } from '@/shared/utils/pdfReportHelpers';
import { reportExecutorLabel } from '@/shared/utils/reportPresentation';
import { reportExportRows, reportRowsToCsv } from '@/shared/utils/reportExportRows';
import { matchesRecapVisit, isRecapMonth } from '@/shared/lib/recapIntegrity';
import type { ReportCategoryMode } from '@/shared/lib/permenkesRecapEngine';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { sendPasswordResetEmail } from './auth';
import { TRACKING_TECHNICIAN_ROLE } from './trackingEvidence';
import { FIELDWORK_ACCOUNT_ROLES, scopeFieldworkAccounts, canManageFieldworkAccount } from './fieldworkAccountScope';
import { supabase, createActorSupabaseClient } from '@/shared/lib/supabase';
import { effectiveRiskConfig, RISK_CONFIG_COLUMNS } from './riskConfigRead';
import { matchesProjectSearch, projectLockFilter } from './adminProjectFilters';
import { hasCommittedReview, normalizedReviewNotes } from './adminReviewReceipt';
import { useAuthStore } from '@/app/store/authStore';
import { mapDbProject } from './projects';
import { fetchWorkReport } from './workReports';
import { api, ApiError } from './client';
import { fetchReportPageRows, FINISHED_STATUS_FILTER, isReviewableStatus, reportCheckInTimeMatches, reportDateBounds, reportStatusesForFilter } from './adminReportFilters';
import {
  aggregateOperationalSummaryFromRows,
  DEFAULT_SUMMARY_WINDOW_DAYS,
  RawOperationalReportRow,
} from '@/shared/utils/operationalSummary';
import {
  ApplicationMethod,
  AuditLogEntry,
  ExecutorStats,
  KPIStats,
  Project,
  ReportFilters,
  RiskConfig,
  RiskLevel,
  ServiceType,
  UserRole,
  WorkReport,
  WorkReportListItem,
  WorkReportStatus,
} from '@/entities/types';


function getTargetCompanyId(): string | null {
  const st = useAuthStore.getState();
  if (st.user?.role === 'MASTER_SUPER_ADMIN' || st.user?.role === 'SUPERADMIN') {
    return st.activeCompanyId || st.user.companyId || null;
  }
  return st.user?.companyId || null;
}

/** Only the Fieldwork ADMIN operational views consume this overlay. Historical details and ERP queries remain unchanged. */
export async function fetchAdminQaVisibility(companyId: string, uid: string) {
  const current = () => getTargetCompanyId() === companyId && useAuthStore.getState().user?.uid === uid;
  if (!current()) throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
  if (useAuthStore.getState().user?.role !== 'ADMIN') return {report_ids: [], project_ids: []} as {report_ids: string[];project_ids: string[]};
  const ids = await readQaHiddenIds(companyId, uid);
  if (!current() || useAuthStore.getState().user?.role !== 'ADMIN')
    throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
  return ids;
}

function toHumanReadableApiError(err: { message?: string; code?: string; status?: number } | null, fallbackMessage: string): ApiError {
  const msg = String(err?.message || '').toLowerCase();
  if (msg.includes('jwt') || msg.includes('token') || msg.includes('expired') || err?.status === 401) {
    return new ApiError(401, 'Sesi masuk Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.');
  }
  if (msg.includes('permission') || msg.includes('policy') || msg.includes('rls') || err?.status === 403) {
    return new ApiError(403, 'Akses ditolak untuk perusahaan atau peran saat ini. Pastikan perusahaan aktif sudah benar.');
  }
  if (msg.includes('fetch') || msg.includes('network') || msg.includes('failed to fetch')) {
    return new ApiError(0, 'Koneksi ke server terputus. Periksa jaringan internet Anda lalu coba lagi.');
  }
  return new ApiError(err?.status || 500, fallbackMessage);
}

export async function fetchAdminReports(filters: Partial<ReportFilters>): Promise<{
  reports: WorkReportListItem[];
  count: number;
  totalCount: number;
  page: number;
  totalPages: number;
}> {
  const companyId = getTargetCompanyId();
  const userId = useAuthStore.getState().user?.uid;
  if (!companyId || !userId) throw new ApiError(403, 'Perusahaan aktif belum tersedia.');
  if (getTargetCompanyId() !== companyId || useAuthStore.getState().user?.uid !== userId)
    throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.max(1, filters.limit ?? 20);
  const hidden = await fetchAdminQaVisibility(companyId, userId);

  const makeQuery = () => {
    let q = supabase
      .from('work_reports')
      .select(
        `
        id,
        status,
        check_in_at,
        check_out_at,
        duration_seconds,
        risk_score,
        risk_level,
        check_in_valid,
        check_out_valid,
        check_in_distance,
        check_out_distance,
        created_at,
        executor_id,
        project_id,
        projects(id, project_name, client_name, address, service_type, focus_target, target_focus),
        users!work_reports_executor_id_fkey(id, name),
        treatment_records(application_method, chemical_name, dosage)
      `, { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    q = withoutArchivedIds(q.eq('company_id', companyId), hidden.report_ids);
    if (filters.executorId && filters.executorId !== 'ALL') q = q.eq('executor_id', filters.executorId);
    if (filters.projectId && filters.projectId !== 'ALL') q = q.eq('project_id', filters.projectId);
    if (filters.riskLevel && filters.riskLevel !== 'ALL') q = q.eq('risk_level', filters.riskLevel);
    const statuses = reportStatusesForFilter(filters.status);
    if (statuses) q = q.in('status', statuses);
    if (filters.status === FINISHED_STATUS_FILTER) q = q.not('check_out_at', 'is', null);
    const dates = reportDateBounds(filters.startDate, filters.endDate);
    if (dates.from) q = q.gte('created_at', dates.from);
    if (dates.before) q = q.lt('created_at', dates.before);

    return q;
  };

  // Paginate on the server for status drill-downs. If a local-search/service
  // filter is active, fetch every matching database page before filtering.
  const localFiltering = Boolean(filters.search?.trim() || filters.timeStart || filters.timeEnd ||
    (filters.serviceType && filters.serviceType !== 'ALL'));
  const { rows: data, totalCount: exactCount } = await fetchReportPageRows(async (from, to) => {
    const { data: rows, error, count } = await makeQuery().range(from, to);
    if (error) {
      const friendly = toHumanReadableApiError(error, 'Daftar laporan lapangan belum dapat dimuat. Periksa koneksi Anda lalu coba lagi.');
      const failure = reportFailure('REPORT_LIST_QUERY', error, friendly.message);
      throw new ApiError(friendly.status, failure.message);
    }
    if (count == null) throw new ApiError(500, 'Jumlah laporan belum dapat dipastikan.');
    if (getTargetCompanyId() !== companyId || useAuthStore.getState().user?.uid !== userId)
      throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
    return { rows: rows ?? [], totalCount: count };
  }, { page, limit, localFiltering });

  let items: WorkReportListItem[] = (data || []).map((row: any) => {
    const p = row.projects || {};
    const u = row.users || {};
    const tr = Array.isArray(row.treatment_records) ? row.treatment_records[0] : row.treatment_records;
    return {
      id: row.id,
      status: (row.status || 'READY') as WorkReportStatus,
      checkInAt: row.check_in_at ?? null,
      checkOutAt: row.check_out_at ?? null,
      durationSeconds: row.duration_seconds != null ? Number(row.duration_seconds) : null,
      riskScore: Number(row.risk_score ?? 0),
      riskLevel: (row.risk_level || 'NORMAL') as RiskLevel,
      checkInValid: row.check_in_valid ?? null,
      checkOutValid: row.check_out_valid ?? null,
      checkInDistance: row.check_in_distance != null ? Number(row.check_in_distance) : null,
      checkOutDistance: row.check_out_distance != null ? Number(row.check_out_distance) : null,
      createdAt: row.created_at,
      project: {
        id: p.id || row.project_id || '',
        name: p.project_name || 'Proyek Lapangan',
        clientName: p.client_name || '',
        address: p.address || '',
        serviceType: (p.service_type || 'GENERAL_PEST_CONTROL') as ServiceType,
        focusTarget: p.focus_target ?? null,
        targetFocus: Array.isArray(p.target_focus) ? p.target_focus : [],
      },
      executor: {
        id: u.id || row.executor_id || '',
        name: reportExecutorLabel(row.executor_id, u.name),
      },
      treatmentSummary: tr
        ? {
            applicationMethod: tr.application_method as ApplicationMethod,
            chemicalName: tr.chemical_name,
            dosage: tr.dosage,
          }
        : null,
    };
  });

  if (filters.serviceType && filters.serviceType !== 'ALL') {
    items = items.filter(i => i.project.serviceType === filters.serviceType);
  }
  if (filters.search && filters.search.trim()) {
    const kw = filters.search.trim().toLowerCase();
    items = items.filter(
      i =>
        i.project.name.toLowerCase().includes(kw) ||
        i.project.clientName.toLowerCase().includes(kw) ||
        i.executor.name.toLowerCase().includes(kw) ||
        i.project.address.toLowerCase().includes(kw)
    );
  }

  if (filters.timeStart || filters.timeEnd) {
    items = items.filter(item => reportCheckInTimeMatches(item.checkInAt, filters.timeStart, filters.timeEnd));
  }

  const totalCount = localFiltering ? items.length : exactCount;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const paged = localFiltering ? items.slice((page - 1) * limit, page * limit) : items;

  return {
    reports: paged,
    count: paged.length,
    totalCount,
    page,
    totalPages,
  };
}

async function requireAdminReportScope(id: string): Promise<{ status: string; isCurrent: () => boolean }> {
  const companyId = getTargetCompanyId();
  const user = useAuthStore.getState().user;
  if (!companyId || !user || !['ADMIN', 'SUPERADMIN', 'MASTER_SUPER_ADMIN'].includes(user.role)) {
    throw new ApiError(403, 'Akses laporan admin tidak tersedia.');
  }
  const isCurrent = () => getTargetCompanyId() === companyId &&
    useAuthStore.getState().user?.uid === user.uid;
  const { data, error } = await supabase.from('work_reports').select('id,status')
    .eq('company_id', companyId).eq('id', id).maybeSingle();
  if (error) throw toHumanReadableApiError(error, 'Detail laporan belum dapat dimuat.');
  if (!data || !isCurrent()) throw new ApiError(403, 'Laporan tidak tersedia di perusahaan aktif.');
  return { status: data.status, isCurrent };
}

export async function fetchAdminReportDetail(id: string): Promise<WorkReport> {
  const scope = await requireAdminReportScope(id);
  const report = await fetchWorkReport(id);
  if (!scope.isCurrent() || report.id !== id) throw new ApiError(403, 'Identitas laporan atau sesi telah berubah.');
  return report;
}

/**
 * Mengambil ringkasan operasional 30 hari terakhir beserta agregasi tren harian,
 * distribusi status laporan, dan daftar prioritas verifikasi yang terisolasi per perusahaan (company_id).
 */
export async function fetchAdminSummary(windowDays = DEFAULT_SUMMARY_WINDOW_DAYS): Promise<KPIStats> {
  const companyId = getTargetCompanyId();
  const uid = useAuthStore.getState().user?.uid;
  if (!companyId || !uid) throw new ApiError(403, 'Perusahaan aktif belum tersedia.');
  const current = () => getTargetCompanyId() === companyId && useAuthStore.getState().user?.uid === uid;
  const now = new Date();
  // Margin satu hari untuk mencakup seluruh tanggal kalender WIB.
  const cutoffDate = new Date(now.getTime() - (windowDays + 1) * 24 * 60 * 60 * 1000);
  const hidden = await fetchAdminQaVisibility(companyId, uid);

  const { rows } = await fetchReportPageRows<RawOperationalReportRow>(async (from, to) => {
    const baseQuery = supabase
      .from('work_reports')
      .select(`
        id, status, check_out_at, risk_score, risk_level, duration_seconds,
        check_in_valid, check_in_distance, created_at, project_id,
        projects(id, project_name, client_name, service_type),
        users!work_reports_executor_id_fkey(id, name)
      `, { count: 'exact' })
      .eq('company_id', companyId)
      .gte('created_at', cutoffDate.toISOString());
    const { data, error, count } = await withoutArchivedIds(baseQuery, hidden.report_ids)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to);
    if (error) throw toHumanReadableApiError(error, 'Ringkasan operasional belum dapat dimuat. Periksa koneksi internet Anda lalu coba lagi.');
    if (!current()) throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
    if (count == null) throw new ApiError(500, 'Jumlah laporan ringkasan belum dapat dipastikan.');
    return { rows: (data ?? []) as unknown as RawOperationalReportRow[], totalCount: count };
  }, { page: 1, limit: 1000, localFiltering: true });

  return aggregateOperationalSummaryFromRows(rows, now, windowDays);
}

export async function fetchExecutors(): Promise<ExecutorStats[]> {
  const companyId = getTargetCompanyId();
  const uid = useAuthStore.getState().user?.uid;
  if (!companyId || !uid) throw new ApiError(403, 'Perusahaan aktif belum tersedia.');
  const current = () => getTargetCompanyId() === companyId && useAuthStore.getState().user?.uid === uid;
  const options = { page: 1, limit: 1000, localFiltering: true };
  const [{ rows: usersData }, { rows: reportsData }] = await Promise.all([
    fetchReportPageRows<any>(async (from, to) => {
      const { data, error, count } = await supabase.from('users')
        .select('id, name, email, nip, phone, is_active, role, company_id', { count: 'exact' })
        .eq('company_id', companyId).eq('role', TRACKING_TECHNICIAN_ROLE)
        .order('name', { ascending: true }).order('id', { ascending: true }).range(from, to);
      if (error) throw toHumanReadableApiError(error, 'Daftar teknisi gagal dimuat. Silakan coba lagi.');
      if (!current()) throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
      if (count == null) throw new ApiError(500, 'Jumlah teknisi belum dapat dipastikan.');
      return { rows: data ?? [], totalCount: count };
    }, options),
    fetchReportPageRows<any>(async (from, to) => {
      const { data, error, count } = await supabase.from('work_reports')
        .select('executor_id, status, check_out_at, risk_level, duration_seconds', { count: 'exact' })
        .eq('company_id', companyId).order('id', { ascending: true }).range(from, to);
      if (error) throw toHumanReadableApiError(error, 'Statistik teknisi gagal dimuat. Silakan coba lagi.');
      if (!current()) throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
      if (count == null) throw new ApiError(500, 'Jumlah laporan teknisi belum dapat dipastikan.');
      return { rows: data ?? [], totalCount: count };
    }, options),
  ]);

  const techs = usersData.filter(u => u.role === TRACKING_TECHNICIAN_ROLE && u.company_id === companyId);

  return techs.map(u => {
    const myReps = reportsData.filter(r => r.executor_id === u.id);
    const durs = myReps.map(r => Number(r.duration_seconds ?? 0)).filter(d => d > 0);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      nip: u.nip ?? null,
      phone: u.phone ?? null,
      isActive: Boolean(u.is_active),
      totalJobs: myReps.length,
      completedJobs: myReps.filter(r => hasActualCheckout({status: r.status, checkOutAt: r.check_out_at})).length,
      highRiskJobs: myReps.filter(r => r.risk_level === 'HIGH_RISK' || r.risk_level === 'CRITICAL').length,
      avgDurationMinutes: durs.length > 0 ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length / 60) : 0,
    };
  });
}

export interface ProjectFilters {
  search?: string;
  serviceType?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export async function fetchAdminProjects(filters?: ProjectFilters): Promise<{
  projects: Project[];
  totalCount: number;
  page: number;
  totalPages: number;
}> {
  const companyId = getTargetCompanyId();
  const uid = useAuthStore.getState().user?.uid;
  const current = () => Boolean(companyId && uid && getTargetCompanyId() === companyId && useAuthStore.getState().user?.uid === uid);
  if (!companyId || !current()) throw new ApiError(403, 'Perusahaan aktif belum tersedia.');
  if (!current()) throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
  const page = Math.max(1, filters?.page ?? 1);
  const limit = Math.max(1, filters?.limit ?? 8);
  const localFiltering = Boolean(filters?.search?.trim());
  const lock = projectLockFilter(filters?.status);
  const hidden = await fetchAdminQaVisibility(companyId, uid!);
  const { rows, totalCount: exactCount } = await fetchReportPageRows(async (from, to) => {
    if (!current()) throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
    let q = supabase.from('projects').select('*', { count: 'exact' })
      .eq('company_id', companyId).order('created_at', { ascending: false }).order('id', { ascending: false });
    q = withoutArchivedIds(q, hidden.project_ids);
    if (filters?.serviceType && filters.serviceType !== 'ALL') q = q.eq('service_type', filters.serviceType);
    if (lock === 'open') q = q.is('locked_at', null);
    if (lock === 'locked') q = q.not('locked_at', 'is', null);
    const { data, error, count } = await q.range(from, to);
    if (!current()) throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
    if (error) throw toHumanReadableApiError(error, 'Daftar proyek belum dapat dimuat.');
    if (count == null) throw new ApiError(500, 'Jumlah proyek belum dapat dipastikan.');
    return { rows: data ?? [], totalCount: count };
  }, { page, limit, localFiltering });
  const mapped = rows.map(mapDbProject).filter(p => matchesProjectSearch(p, filters?.search));
  const totalCount = localFiltering ? mapped.length : exactCount;
  return {
    projects: localFiltering ? mapped.slice((page - 1) * limit, page * limit) : mapped,
    totalCount,
    page,
    totalPages: Math.max(1, Math.ceil(totalCount / limit)),
  };
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  const companyId = getTargetCompanyId();
  let q = supabase
    .from('audit_logs')
    .select('id, user_name, user_role, action, entity_type, entity_id, details, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (companyId) q = q.eq('company_id', companyId);

  const { data, error } = await q;
  if (error || !data) return [];

  return data.map((r: any) => ({
    id: r.id,
    userName: r.user_name || 'System',
    userRole: (r.user_role || 'ADMIN') as UserRole,
    action: r.action || '',
    entityType: r.entity_type || 'system',
    entityId: r.entity_id ?? null,
    details: r.details || '',
    createdAt: r.created_at,
  }));
}

export async function fetchRiskConfig(): Promise<RiskConfig> {
  const companyId = getTargetCompanyId();
  const userId = useAuthStore.getState().user?.uid;
  if (!companyId || !userId) throw new ApiError(403, 'Perusahaan aktif belum tersedia.');
  const [global, settings] = await Promise.all([
    supabase.from('risk_config').select(RISK_CONFIG_COLUMNS).eq('id', 1).maybeSingle(),
    supabase.from('company_settings').select('settings').eq('company_id', companyId).maybeSingle(),
  ]);
  if (getTargetCompanyId() !== companyId || useAuthStore.getState().user?.uid !== userId) {
    throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah.');
  }
  if (global.error || settings.error) {
    throw toHumanReadableApiError(global.error || settings.error, 'Konfigurasi risiko belum dapat dimuat.');
  }
  try {
    return effectiveRiskConfig(global.data, (settings.data?.settings as Record<string, unknown> | null)?.riskConfig);
  } catch {
    throw new ApiError(422, 'Konfigurasi risiko sistem belum lengkap atau tidak valid. Hubungi pengelola sistem.');
  }
}

export async function reviewReport(id: string, notes: string): Promise<WorkReport> {
  const actor = useAuthStore.getState().user;
  const companyId = getTargetCompanyId();
  const normalized = normalizedReviewNotes(notes);
  const scope = await requireAdminReportScope(id);
  if (!isReviewableStatus(scope.status) || !normalized)
    throw new ApiError(400, 'Hanya laporan selesai atau perlu ditinjau yang dapat diverifikasi dengan catatan 1–2000 karakter.');
  const isCurrent = () => Boolean(actor?.uid && companyId) && scope.isCurrent() &&
    getTargetCompanyId() === companyId && useAuthStore.getState().user?.uid === actor?.uid;
  const { data: { session } } = await supabase.auth.getSession();
  if (!actor || !session || session.user.id !== actor.uid || !isCurrent())
    throw new ApiError(403, 'Perusahaan aktif atau sesi telah berubah. Muat ulang laporan.');
  // Bind the write to the actor verified above, even if shared auth changes.
  const client = createActorSupabaseClient(session.access_token);
  const { error } = await client.rpc('process_status_approval', {
    p_report_id: id,
    p_status: 'REVIEWED',
    p_notes: normalized,
  });
  if (error) throw toHumanReadableApiError(error, 'Verifikasi laporan gagal disimpan.');
  if (!isCurrent()) throw new ApiError(403, 'Sesi telah berubah. Muat ulang laporan untuk melihat hasil verifikasi.');
  const report = await fetchAdminReportDetail(id);
  if (!isCurrent() || !hasCommittedReview(report, { id, reviewerId: actor.uid, notes: normalized })) {
    throw new ApiError(409, 'Verifikasi belum dapat dipastikan tersimpan. Muat ulang laporan sebelum mencoba lagi.');
  }
  return report;
}

/** All filtered rows, preserving the same scoped query and detecting changing/partial results. */
export async function fetchAllAdminReports(filters: Partial<ReportFilters>): Promise<WorkReportListItem[]> {
  const companyId = getTargetCompanyId(), uid = useAuthStore.getState().user?.uid;
  const current = () => companyId && uid && getTargetCompanyId() === companyId && useAuthStore.getState().user?.uid === uid;
  if (!current()) throw new ApiError(403, 'Sesi tidak tersedia.');
  const result: WorkReportListItem[] = [];
  const ids = new Set<string>();
  let expected: number | undefined;
  for (let page = 1; ; page++) {
    if (!current()) throw new ApiError(403, 'Sesi berubah. Ulangi ekspor.');
    const data = await fetchAdminReports({ ...filters, page, limit: 1000 });
    if (!current()) throw new ApiError(403, 'Sesi berubah. Ulangi ekspor.');
    expected ??= data.totalCount;
    if (expected !== data.totalCount || data.reports.some(r => ids.has(r.id))) throw new Error('Daftar berubah saat dimuat. Muat ulang lalu coba lagi.');
    for (const r of data.reports) { ids.add(r.id); result.push(r); }
    if (result.length === expected) return result;
    if (!data.reports.length || result.length > expected) throw new Error('Daftar laporan belum lengkap. Muat ulang lalu coba lagi.');
  }
}

export async function fetchRecapVisits(customer: string, month: string, mode: ReportCategoryMode): Promise<WorkReport[]> {
  if (!customer.trim() || !isRecapMonth(month)) throw new Error('Pilih klien dan periode yang benar.');
  const company = getTargetCompanyId(), uid = useAuthStore.getState().user?.uid;
  const current = () => company && uid && getTargetCompanyId() === company && useAuthStore.getState().user?.uid === uid;
  if (!current()) throw new ApiError(403, 'Sesi tidak tersedia.');
  const list = (await fetchAllAdminReports({ status: 'FINISHED', search: customer })).filter(r => matchesRecapVisit(r, customer, month, mode));
  const results: WorkReport[] = [];
  for (const r of list) {
    if (!current()) throw new ApiError(403, 'Sesi berubah.');
    const detail = await fetchAdminReportDetail(r.id);
    if (!current() || detail.id !== r.id || !matchesRecapVisit(detail, customer, month, mode)) throw new Error('Data kunjungan berubah; ulangi penarikan data.');
    results.push(detail);
  }
  return results;
}

export async function downloadReportsCsv(filters: Partial<ReportFilters>): Promise<void> {
  const reports = await fetchAllAdminReports(filters);
  const csv = reportRowsToCsv(reportExportRows(reports));
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `guci-emas-reports-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export interface AdminUser {
  id: string;
  company_id?: string | null;
  name: string;
  email: string;
  nip: string | null;
  phone: string | null;
  role: 'ADMIN' | 'MARKETING' | 'INVENTORY' | 'TEKNISI_LAPANGAN';
  is_active: boolean;
  created_at: string;
}

export async function fetchUsers(): Promise<AdminUser[]> {
  const companyId = getTargetCompanyId();
  if (!companyId) throw new ApiError(403, 'Perusahaan aktif belum tersedia.');
  const { data, error } = await supabase
    .from('users')
    .select('id, company_id, name, email, nip, phone, role, is_active, created_at')
    .eq('company_id', companyId)
    .in('role', [...FIELDWORK_ACCOUNT_ROLES])
    .order('created_at', { ascending: false });
  if (error || !data) throw toHumanReadableApiError(error, 'Daftar akun belum dapat dimuat.');
  return scopeFieldworkAccounts(data as AdminUser[], companyId);
}

// Verify target from the same company before invoking a legacy shared RPC.
// The RPC itself remains subject to the coordinated shared-database audit.
async function verifyFieldworkAccountTarget(id: string) {
  const actor = useAuthStore.getState().user;
  if (!actor?.companyId || !actor.isActive || actor.role !== 'ADMIN')
    throw new ApiError(403, 'Hanya Admin Fieldwork aktif yang dapat mengelola teknisi.');
  const {data:{session}}=await supabase.auth.getSession();
  if(!session || session.user.id!==actor.uid || useAuthStore.getState().user?.uid!==actor.uid)
    throw new ApiError(401,'Sesi telah berubah. Muat ulang daftar pengguna.');
  const client=createActorSupabaseClient(session.access_token);
  const { data, error } = await client.from('users')
    .select('id, company_id, name, email, nip, phone, role, is_active, created_at')
    .eq('id', id).eq('company_id', actor.companyId).maybeSingle();
  const target = data as AdminUser | null;
  if (error || !target || !canManageFieldworkAccount(useAuthStore.getState().user, target) ||
      useAuthStore.getState().user?.uid !== actor.uid)
    throw new ApiError(403, 'Akun tidak dapat dikelola dari Fieldwork.');
  return {target,client};
}

export interface NewUserInput {
  email: string;
  password: string;
  name: string;
  role: AdminUser['role'];
  phone?: string;
  nip?: string;
}

export async function createUser(input: NewUserInput): Promise<AdminUser> {
  const actor=useAuthStore.getState().user;
  if (!actor?.companyId || !actor.isActive || actor.role!=='ADMIN') throw new ApiError(403,'Hanya Admin aktif yang dapat membuat akun.');
  if (!FIELDWORK_ACCOUNT_ROLES.some(role=>role===input.role)) throw new ApiError(403,'Role tidak didukung Fieldwork.');
  const result = await api.post<{ user: AdminUser; confirmed: boolean }>('/admin/users', input);
  if (!result.confirmed || !result.user?.id) throw new Error('Status akun belum dapat dipastikan. Muat ulang daftar pengguna.');
  return result.user;
}

export async function suspendUser(id: string): Promise<void> {
  const {client,target}=await verifyFieldworkAccountTarget(id);
  // Advisory UX preflight, not a transactional guard; clone migration still required.
  const actorId = useAuthStore.getState().user?.uid;
  const preflight = target.company_id ? await checkOpenAccountResponsibilities(client, target.company_id, id) : 'UNKNOWN';
  if(preflight === 'UNKNOWN' || useAuthStore.getState().user?.uid !== actorId)
    throw new ApiError(409,'Status pekerjaan aktif belum dapat dipastikan. Muat ulang daftar pengguna.');
  if(preflight === 'OPEN') throw new ApiError(409,'Teknisi masih memiliki tanggung jawab pada tugas terbuka. Selesaikan atau koordinasikan tugas dahulu.');
  const { error } = await client.rpc('admin_set_user_active', { p_user_id: id, p_active: false });
  if (error) throw toHumanReadableApiError(error, 'Status akun belum dapat diperbarui. Muat ulang daftar pengguna.');
}

export async function activateUser(id: string): Promise<void> {
  const {client}=await verifyFieldworkAccountTarget(id);
  const { error } = await client.rpc('admin_set_user_active', { p_user_id: id, p_active: true });
  if (error) throw toHumanReadableApiError(error, 'Status akun belum dapat diperbarui. Muat ulang daftar pengguna.');
}

export interface PhotoPurgePreview {
  cutoffDate: string;
  eligibleCount: number;
  oldestPhotoDate: string | null;
}

export interface PhotoPurgeResult {
  cutoffDate: string;
  purgedCount: number;
  failedCount: number;
}

export async function fetchPhotoPurgePreview(olderThanMonths = 2): Promise<PhotoPurgePreview> {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - olderThanMonths);
  const cutoffIso = cutoff.toISOString();

  const { data, error } = await supabase
    .from('documentation_photos')
    .select('captured_at')
    .is('purged_at', null)
    .lt('captured_at', cutoffIso)
    .order('captured_at', { ascending: true });

  if (error) {
    throw toHumanReadableApiError(error, 'Perkiraan retensi foto belum dapat dimuat.');
  }

  return {
    cutoffDate: cutoffIso.slice(0, 10),
    eligibleCount: data?.length ?? 0,
    oldestPhotoDate: data && data.length > 0 ? data[0].captured_at : null,
  };
}

export async function purgeOldPhotos(_olderThanMonths = 2): Promise<PhotoPurgeResult> {
  // Retention cannot be simulated by marking the DB row without deleting its
  // object. This client path is disabled; owner must verify backup and policy.
  throw new ApiError(403, 'Pembersihan bukti dinonaktifkan sampai cadangan diverifikasi.');
}

export async function resetUserPassword(id: string, email: string): Promise<string> {
  const {target} = await verifyFieldworkAccountTarget(id);
  if (target.email !== email) throw new ApiError(403, 'Alamat akun sudah berubah. Muat ulang daftar akun.');
  return sendPasswordResetEmail(target.email);
}
