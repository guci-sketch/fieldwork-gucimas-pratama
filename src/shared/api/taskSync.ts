import type { Project, WorkReport } from '@/entities/types';
import { isAssignedTechnician } from '@/shared/utils/taskAccess';

export type TaskSyncStage = 'session' | 'owner' | 'team' | 'reports' | 'validation' | 'sync';

const stageLabels: Record<TaskSyncStage, string> = {
  session: 'sesi', owner: 'tugas sendiri', team: 'tugas tim', reports: 'laporan',
  validation: 'validasi tugas', sync: 'sinkronisasi',
};

const localCodes = new Set([
  'UNKNOWN', 'NETWORK', 'TIMEOUT', 'SESSION_CHANGED', 'PROJECT_UNAVAILABLE',
  'EXECUTOR_UNAVAILABLE', 'INVALID_SCOPE',
]);

function safeCode(code: unknown): string | undefined {
  // SQLSTATE and PostgREST codes are opaque identifiers, not error descriptions.
  if (typeof code !== 'string') return undefined;
  return localCodes.has(code) || /^(?:[0-9A-Z]{5}|PGRST[0-9]{3}|HTTP_[1-5][0-9]{2})$/.test(code)
    ? code : undefined;
}

export class TaskSyncError extends Error {
  readonly code: string;
  readonly reference: string;
  constructor(readonly stage: TaskSyncStage, code: string, readonly status?: number) {
    const sanitized = safeCode(code) ?? 'UNKNOWN';
    const reference = `FW-SYNC-${stage.toUpperCase()}-${sanitized}`;
    super(`Data terbaru gagal dimuat (${stageLabels[stage]}). Kode: ${reference}. Coba muat ulang.`);
    this.name = 'TaskSyncError';
    this.code = sanitized;
    this.reference = reference;
  }
}

/** Never show raw PostgREST error messages/details, URLs, JWTs or row values to technicians. */
export function taskSyncError(stage: TaskSyncStage, error: unknown, status?: number): TaskSyncError {
  if (error instanceof TaskSyncError) return error;
  const err = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const rawStatus = status ?? err.status;
  const httpStatus = typeof rawStatus === 'number' && Number.isInteger(rawStatus) && rawStatus >= 0 && rawStatus <= 599
    ? rawStatus : undefined;
  const code = safeCode(err.code);
  if (code) return new TaskSyncError(stage, code, httpStatus);
  const signal = `${typeof err.name === 'string' ? err.name : ''} ${typeof err.message === 'string' ? err.message : ''}`;
  if (httpStatus === 408 || /timeout|timed out/i.test(signal)) return new TaskSyncError(stage, 'TIMEOUT', 408);
  if ([0, 502, 503, 504].includes(httpStatus ?? -1) || /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_(?:internet_disconnected|network)|aborterror|offline|tidak ada koneksi|connection refused|socket hang up/i.test(signal)) {
    return new TaskSyncError(stage, 'NETWORK', httpStatus ?? 0);
  }
  return new TaskSyncError(stage, httpStatus && httpStatus >= 400 ? `HTTP_${httpStatus}` : 'UNKNOWN', httpStatus);
}

/**
 * team_members is JSONB, not a PostgreSQL array. Supabase's contains() array
 * overload builds a PG array literal; JSON objects become [object Object].
 * Pass a JSON string to preserve the JSONB containment operand.
 */
export function teamMemberContainment(uid: string): string {
  return JSON.stringify([{ id: uid }]);
}

export interface TaskBundle { reports: WorkReport[]; projects: Project[] }

type EmbeddedTaskRow = {
  id: string;
  company_id: string;
  project_id: string;
  executor_id: string | null;
  projects?: { id: string; company_id: string } | null;
  users?: { id: string; company_id: string; is_active: boolean; role: string } | null;
};

/** Pair each report with the embedded project from the same authenticated read. */
export function collectTechnicianTaskBundle<Row extends EmbeddedTaskRow>(
  rows: Row[], uid: string, companyId: string,
  mapReport: (row: Row) => WorkReport,
  mapProject: (row: NonNullable<Row['projects']>) => Project,
): TaskBundle {
  const reports = new Map<string, WorkReport>();
  const projects = new Map<string, Project>();
  for (const row of rows) {
    const report = mapReport(row);
    const own = row.executor_id === uid;
    const teamAssigned = Array.isArray(report.teamMembers) && report.teamMembers.some(member =>
      member && typeof member === 'object' && member.id === uid && !member.isManual);
    if (!own && !teamAssigned) continue;
    if (row.company_id !== companyId) throw new TaskSyncError('validation', 'INVALID_SCOPE');
    const executor = row.users;
    // A legacy admin-owned or unassigned task is not available through team membership.
    // It must first be assigned to an active technician or explicitly claimed.
    if (!own && (row.executor_id === null || (executor && executor.role !== 'TEKNISI_LAPANGAN'))) continue;
    if (!executor || executor.id !== row.executor_id || executor.company_id !== companyId ||
        executor.is_active !== true || executor.role !== 'TEKNISI_LAPANGAN') {
      throw new TaskSyncError('validation', 'EXECUTOR_UNAVAILABLE');
    }
    if (!isAssignedTechnician(report, uid)) throw new TaskSyncError('validation', 'INVALID_SCOPE');
    const projectRow = row.projects;
    // A missing/hidden project isn't an empty schedule: report the failed validation,
    // so the UI keeps its last-known same-account data marked as stale.
    if (!projectRow || projectRow.company_id !== companyId || projectRow.id !== row.project_id) {
      throw new TaskSyncError('validation', 'PROJECT_UNAVAILABLE');
    }
    const project = mapProject(projectRow);
    if (report.id !== row.id || report.projectId !== project.id || project.id !== row.project_id) {
      throw new TaskSyncError('validation', 'INVALID_SCOPE');
    }
    reports.set(report.id, report);
    projects.set(project.id, project);
  }
  return { reports: [...reports.values()], projects: [...projects.values()] };
}
