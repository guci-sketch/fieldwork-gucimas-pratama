import type { SupabaseClient } from '@supabase/supabase-js';
import { useAuthStore } from '@/app/store/authStore';
import { parseAdminPicFeedback } from '@/widgets/admin/AdminPicFeedback';
import { parseQaList, QA_PAGE_SIZE, type QaEntityType, type QaState, isQaUuid } from '@/pages/qa-cleanup/qaCleanupModel';
import {
  preparePerformanceCohort, calculatePerformance, performanceWindow,
  type PerformanceDays, type PerformanceResult, type PerformanceMember, type PerformanceReport, type PerformancePhoto,
} from '@/shared/lib/technicianPerformance';

export interface PerformanceScope { companyId: string; actorId: string; days: PerformanceDays; signal?: AbortSignal }
export interface PerformanceActor {
  user: { uid: string; companyId: string | null; role: string; isActive: boolean };
  companyId: string;
  ensureActor: () => void;
  client: Pick<SupabaseClient, 'from' | 'rpc'>;
}
const PAGE_SIZE = 200;
const MAX_MEMBERS = 1000;
const MAX_REPORTS = 2000;
const MAX_REVIEWED = 400;
const MAX_PHOTOS = 8000;
const MAX_MANIFEST_PER_TYPE = 250;
const PHOTO_SCOPE_SIZE = 50;
const PIC_CONCURRENCY = 4;

export class PerformanceReadError extends Error {
  constructor(message:string, readonly kind:'INVALID'|'FAILED'|'LIMIT'|'DENIED'|'ABORTED') { super(message); }
}
const invalid = () => new PerformanceReadError('Data evaluasi tidak lengkap atau tidak konsisten. Muat ulang sebelum menilai.','INVALID');
const failed = () => new PerformanceReadError('Data evaluasi belum dapat dimuat. Periksa koneksi dan akses Admin, lalu muat ulang.','FAILED');
const exceeded = () => new PerformanceReadError('Data evaluasi melebihi batas pembacaan aman. Pilih periode yang lebih singkat.','LIMIT');
const denied = () => new PerformanceReadError('Evaluasi hanya tersedia bagi Admin aktif di perusahaan sendiri.','DENIED');
function validateScope(scope: PerformanceScope, user: PerformanceActor['user'] | null | undefined) {
  if (scope.signal?.aborted) throw new PerformanceReadError('Pembacaan evaluasi dibatalkan.','ABORTED');
  if (!isQaUuid(scope.companyId) || !isQaUuid(scope.actorId) || !user || user.role !== 'ADMIN' ||
      user.isActive !== true || user.uid !== scope.actorId || user.companyId !== scope.companyId) throw denied();
}
type PageResponse = { data: unknown; error: unknown; count: number | null };
type RecordRow = Record<string, unknown>;
function plain(raw: unknown): RecordRow {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
  return raw as RecordRow;
}
function id(raw: unknown): string {
  if (!isQaUuid(raw)) throw invalid();
  return raw;
}
function str(raw: unknown): string {
  if (typeof raw !== 'string') throw invalid();
  return raw;
}
function nullableStr(raw: unknown): string | null {
  return raw === null ? null : str(raw);
}
function unique<T>(seen: Set<T>, value: T): void {
  if (seen.has(value)) throw invalid();
  seen.add(value);
}
async function pages<T>(
  ensure: () => void, read: (from: number, to: number) => PromiseLike<PageResponse>,
  parse: (row: RecordRow) => T, key: (row: T) => string, limit: number,
): Promise<T[]> {
  const out: T[] = [], seen = new Set<string>();
  let expected: number | undefined;
  do {
    ensure();
    const response = await read(out.length, out.length + PAGE_SIZE - 1);
    ensure();
    if (response.error) throw failed();
    const { count, data } = response;
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || !Array.isArray(data)) throw invalid();
    if (count > limit) throw exceeded();
    if (expected !== undefined && count !== expected) throw invalid();
    expected = count;
    if (data.length !== Math.min(PAGE_SIZE, count - out.length)) throw invalid();
    for (const raw of data) {
      const parsed = parse(plain(raw));
      unique(seen, key(parsed));
      out.push(parsed);
    }
  } while (out.length < expected!);
  return out;
}

async function qaIds(actor: PerformanceActor, ensure: () => void, enabled: boolean) {
  const reports = new Set<string>(), projects = new Set<string>(), members = new Set<string>();
  if (!enabled) return { reports, projects, members };
  // Only report/project/user manifest IDs are linkable in this schema; never request unrelated customer labels.
  const types: readonly [QaEntityType, Set<string>][] = [['REPORT', reports], ['PROJECT', projects], ['USER', members]];
  for (const [type, target] of types) {
    for (const state of ['ACTIVE', 'ARCHIVED'] as QaState[]) {
      let expected: number | undefined, offset = 0;
      do {
        ensure();
        const { data, error } = await actor.client.rpc('fieldwork_qa_cleanup_list', {
          p_company: actor.companyId, p_state: state, p_type: type, p_offset: offset, p_limit: QA_PAGE_SIZE,
        });
        ensure();
        if (error) throw failed();
        const {items,total} = parseQaList(data,state,type);
        if (total > MAX_MANIFEST_PER_TYPE || target.size + items.length > MAX_MANIFEST_PER_TYPE) throw exceeded();
        if ((expected !== undefined && expected !== total) || items.length !== Math.min(QA_PAGE_SIZE,total-offset)) throw invalid();
        expected = total;
        for (const item of items) unique(target,item.entityId);
        offset += items.length;
      } while (offset < expected!);
    }
  }
  return { reports, projects, members };
}
function parseMember(row: RecordRow, companyId: string): PerformanceMember {
  if (row.company_id !== companyId || row.role !== 'TEKNISI_LAPANGAN' || typeof row.is_active !== 'boolean') throw invalid();
  return { id: id(row.id), name: str(row.name), isActive: row.is_active };
}
function parseReport(row: RecordRow, companyId: string): PerformanceReport {
  const project = plain(row.projects);
  if (row.company_id !== companyId || project.company_id !== companyId || project.id !== row.project_id) throw invalid();
  return {
    id: id(row.id), projectId: id(row.project_id), executorId: row.executor_id === null ? null : id(row.executor_id),
    status: str(row.status), checkInAt: nullableStr(row.check_in_at), checkOutAt: nullableStr(row.check_out_at),
    reviewedBy: nullableStr(row.reviewed_by), reviewedAt: nullableStr(row.reviewed_at),
    workDate: nullableStr(project.work_date), scheduledStartTime: nullableStr(project.scheduled_start_time),
    projectName: str(project.project_name), clientName: str(project.client_name),
  };
}
function parsePhoto(row: RecordRow, allowed: ReadonlySet<string>): PerformancePhoto & {reportId:string} {
  const reportId = id(row.work_report_id);
  const photoType = row.photo_type;
  if (!allowed.has(reportId) || (photoType !== 'CHECK_IN' && photoType !== 'CHECK_OUT' && photoType !== 'PROGRESS')) throw invalid();
  return { id: id(row.id), reportId, photoType, photoTag: nullableStr(row.photo_tag), purgedAt: nullableStr(row.purged_at) };
}

/** Injectable read path for local contract tests. The production caller is bound to the already-authenticated session.
 * Database RLS and the existing scoped Admin RPC remain the authorization boundary. No write or new grant.
 */
export async function readTechnicianPerformance(
  scope: PerformanceScope, actor: PerformanceActor, qaManifestEnabled: boolean, now = new Date(),
): Promise<PerformanceResult> {
  const ensure = () => {
    actor.ensureActor();
    validateScope(scope,actor.user);
    if (actor.companyId !== scope.companyId) throw denied();
  };
  try {
    ensure();
    const window = performanceWindow(scope.days,now);
    const [members, reports] = await Promise.all([
      pages(ensure, (from,to) => actor.client.from('users')
        .select('id,name,role,is_active,company_id',{count:'exact'})
        .eq('company_id',scope.companyId).eq('role','TEKNISI_LAPANGAN').order('id',{ascending:true}).range(from,to),
        row => parseMember(row,scope.companyId), row => row.id, MAX_MEMBERS),
      pages(ensure, (from,to) => actor.client.from('work_reports')
        .select('id,company_id,project_id,executor_id,status,check_in_at,check_out_at,reviewed_by,reviewed_at,projects!inner(id,company_id,project_name,client_name,work_date,scheduled_start_time)',{count:'exact'})
        .eq('company_id',scope.companyId).eq('projects.company_id',scope.companyId)
        .gte('projects.work_date',window.startDate).lte('projects.work_date',window.endDate)
        .order('id',{ascending:true}).range(from,to),
        row => parseReport(row,scope.companyId), row => row.id, MAX_REPORTS),
    ]);
    ensure();
    const qa = await qaIds(actor,ensure,qaManifestEnabled);
    const cohort = preparePerformanceCohort(members,reports,window,qa);
    if (cohort.reviewed.length > MAX_REVIEWED) throw exceeded();
    const photos = new Map<string, PerformancePhoto[]>(), allPhotoIds = new Set<string>();
    const reportIds = cohort.reviewed.map(r=>r.id);
    for (const reportId of reportIds) photos.set(reportId,[]); // authoritative empty after all exact reads succeed
    for (let i=0;i<reportIds.length;i+=PHOTO_SCOPE_SIZE) {
      const chunk=reportIds.slice(i,i+PHOTO_SCOPE_SIZE), allowed=new Set(chunk);
      const records = await pages(ensure, (from,to) => actor.client.from('documentation_photos')
        .select('id,work_report_id,photo_type,photo_tag,purged_at',{count:'exact'})
        .in('work_report_id',chunk).order('id',{ascending:true}).range(from,to),
        row=>parsePhoto(row,allowed), row=>row.id, MAX_PHOTOS-allPhotoIds.size);
      for (const {reportId,...photo} of records) {
        unique(allPhotoIds,photo.id);
        photos.get(reportId)!.push(photo);
      }
    }
    const ratings = new Map<string,number>();
    for (let i=0;i<reportIds.length;i+=PIC_CONCURRENCY) {
      await Promise.all(reportIds.slice(i,i+PIC_CONCURRENCY).map(async reportId=>{
        ensure();
        const { data, error } = await actor.client.rpc('fieldwork_read_pic_feedback',{p_report_id:reportId});
        ensure();
        if (error) throw failed();
        if (data !== null && typeof data !== 'string') throw invalid();
        // The existing parser validates the strict canonical payload. Raw comments, role and tags never leave here.
        const parsed = parseAdminPicFeedback(data);
        if (parsed.kind === 'structured') ratings.set(reportId,parsed.rating);
      }));
    }
    ensure();
    // The database filters by a valid in-period project date. Do not claim to have counted
    // reports with dates/relations excluded by that server-side filter.
    return {...calculatePerformance(cohort,{ratings,photos},window,qaManifestEnabled),excludedUnscheduledReports:null};
  } catch (error) {
    if (error instanceof PerformanceReadError) throw error;
    throw failed();
  }
}

export async function fetchTechnicianPerformance(scope: PerformanceScope): Promise<PerformanceResult> {
  // Check role and identity before even obtaining a session/client.
  validateScope(scope,useAuthStore.getState().user);
  try {
    // Existing session-pinned actor checks the auth-store epoch throughout asynchronous reads.
    const { getActor } = await import('./workReports');
    const actor = await getActor();
    validateScope(scope,useAuthStore.getState().user);
    return await readTechnicianPerformance(scope,actor,import.meta.env?.VITE_FIELDWORK_QA_CLEANUP_V1 === 'true');
  } catch (error) {
    if (error instanceof PerformanceReadError) throw error;
    throw failed();
  }
}
