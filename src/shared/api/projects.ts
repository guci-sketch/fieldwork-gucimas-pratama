import { recordedScheduleTime } from '@/shared/utils/reportEvidenceMapping';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { supabase } from '@/shared/lib/supabase';
import { useAuthStore } from '@/app/store/authStore';
import { ContractType, Project, ServiceType } from '@/entities/types';
import { PartialProjectCreationError, requireCreatedWorkReport } from './projectCreationOutcome';
import { isActiveTechnicianForCompany, readyReportAssignment, resolveNewReportExecutor, resolveProjectCompanyId } from '@/shared/utils/reportAssignment';
export { PartialProjectCreationError } from './projectCreationOutcome';

export interface CreateProjectInput {
  projectName: string;
  clientName?: string;
  address: string;
  latitude: number;
  longitude: number;
  radius?: number;
  workDate: string;
  workType?: string;
  serviceType: ServiceType;
  targetFocus?: string[];
  focusTarget?: string;
  buildingAreaSqm?: number;
  contractType: ContractType;
  warrantyMonths: number;
  nextServiceDate?: string;
  scheduledStartTime?: string;
  notes?: string;
  /** Admin must explicitly pass a technician ID or null; omitted only for technician self-creation. */
  executorId?: string | null;
  expectedCompanyId?: string;
  quotationId?: string | null;
  contractValue?: number;
}

export function resolveActiveCompanyId(): string | null {
  const st = useAuthStore.getState();
  return resolveProjectCompanyId(st.user, st.activeCompanyId);
}

function normalizeDbServiceType(raw?: string | null): ServiceType {
  const upper = String(raw || '').toUpperCase().trim();
  const valid: ServiceType[] = [
    'GENERAL_PEST_CONTROL',
    'TERMITE_CONTROL',
    'FUMIGATION',
    'RODENT_CONTROL',
    'MOSQUITO_CONTROL',
    'BIRD_CONTROL',
    'BED_BUG_CONTROL',
    'DISINFECTION',
  ];
  if (valid.includes(upper as ServiceType)) return upper as ServiceType;
  if (upper.includes('RAYAP') || upper.includes('TERMITE') || upper.includes('AR')) return 'TERMITE_CONTROL';
  if (upper.includes('RODENT') || upper.includes('TIKUS')) return 'RODENT_CONTROL';
  if (upper.includes('FOGGING') || upper.includes('NYAMUK') || upper.includes('MOSQUITO')) return 'MOSQUITO_CONTROL';
  if (upper.includes('FUMIG')) return 'FUMIGATION';
  return 'GENERAL_PEST_CONTROL';
}

export function mapDbProject(row: any): Project {
  return {
    id: row.id,
    projectName: row.project_name || '',
    clientName: row.client_name || '',
    address: row.address || '',
    latitude: Number(row.latitude ?? 0),
    longitude: Number(row.longitude ?? 0),
    radius: Number(row.radius ?? 100),
    workDate: typeof row.work_date === 'string' ? row.work_date.slice(0, 10) : new Date().toISOString().slice(0, 10),
    workType: row.work_type || '',
    serviceType: normalizeDbServiceType(row.service_type),
    focusTarget: row.focus_target ?? null,
    targetFocus: Array.isArray(row.target_focus) ? row.target_focus : [],
    buildingAreaSqm: row.building_area_sqm != null ? Number(row.building_area_sqm) : null,
    contractType: (row.contract_type || 'ONE_TIME') as ContractType,
    warrantyMonths: Number(row.warranty_months ?? 0),
    nextServiceDate: row.next_service_date ?? null,
    scheduledStartTime: recordedScheduleTime(row.scheduled_start_time),
    notes: row.notes ?? null,
    contractValue: row.contract_value != null ? Number(row.contract_value) : 0,
    quotationId: row.quotation_id ?? null,
    createdBy: row.created_by || '',
    createdByName: row.users?.name ?? undefined,
    createdAt: row.created_at || new Date().toISOString(),
    lockedAt: row.locked_at ?? null,
  };
}

// No automatic ERP reconciliation: these read APIs must never create projects
// or reports. Any future import is an explicit, separately authorized workflow.
export async function createProject(input: CreateProjectInput): Promise<{ project: Project; workReportId: string }> {
  const st = useAuthStore.getState();
  const companyId = resolveActiveCompanyId();
  const actor = st.user;
  if (!companyId || !actor?.isActive || (input.expectedCompanyId !== undefined && input.expectedCompanyId !== companyId)) {
    throw new Error('Sesi perusahaan tidak ditemukan. Silakan muat ulang halaman.');
  }

  const assignedExecutorId = resolveNewReportExecutor(input.executorId, actor);
  const sessionStillCurrent = () => {
    const current = useAuthStore.getState();
    return current.user?.uid === actor.uid && current.user?.role === actor.role && current.user?.isActive === true && resolveProjectCompanyId(current.user, current.activeCompanyId) === companyId;
  };
  const { data: actorRow, error: actorError } = await supabase.from('users')
    .select('id, company_id, role, is_active').eq('id', actor.uid).maybeSingle();
  if (actorError || !actorRow || actorRow.id !== actor.uid || actorRow.role !== actor.role || actorRow.is_active !== true || (actor.role !== 'MASTER_SUPER_ADMIN' && actorRow.company_id !== companyId)) {
    throw new Error('Akses sesi perusahaan berubah atau tidak dapat diverifikasi. Silakan muat ulang halaman.');
  }
  if (assignedExecutorId !== null) {
    // Revalidate against the database immediately before creation, not just the
    // potentially stale dropdown. DB policies remain the authorization boundary.
    const { data: technicianRow, error: technicianError } = await supabase.from('users')
      .select('id, company_id, role, is_active').eq('id', assignedExecutorId).eq('company_id', companyId)
      .eq('role', 'TEKNISI_LAPANGAN').eq('is_active', true).maybeSingle();
    if (technicianError || !isActiveTechnicianForCompany(technicianRow, assignedExecutorId, companyId)) {
      throw new Error('Teknisi yang dipilih tidak aktif, tidak ditemukan, atau tidak berada di perusahaan ini.');
    }
  }
  if (!sessionStillCurrent()) throw new Error('Sesi perusahaan berubah. Buka ulang penjadwalan.');

  const { data: projRow, error: projErr } = await supabase
    .from('projects')
    .insert({
      company_id: companyId,
      project_name: input.projectName,
      client_name: input.clientName || input.projectName,
      address: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
      radius: input.radius ?? 100,
      work_date: input.workDate,
      work_type: input.workType || input.projectName,
      service_type: input.serviceType,
      focus_target: input.focusTarget ?? (input.targetFocus?.join(', ') || null),
      target_focus: input.targetFocus ?? [],
      building_area_sqm: input.buildingAreaSqm ?? null,
      contract_type: input.contractType,
      warranty_months: input.warrantyMonths ?? 0,
      next_service_date: input.nextServiceDate || null,
      scheduled_start_time: input.scheduledStartTime || '08:00',
      notes: input.notes ?? null,
      quotation_id: input.quotationId ?? null,
      contract_value: input.contractValue ?? 0,
      created_by: actor.uid,
    })
    .select('*')
    .single();

  if (projErr || !projRow) {
    throw new Error(reportFailure('PROJECT_CREATE', projErr, 'Gagal membuat proyek lapangan.').message);
  }
  if (!sessionStillCurrent()) throw new PartialProjectCreationError(projRow.id);

  const { data: wrRow, error: wrErr } = await supabase
    .from('work_reports')
    .insert({
      company_id: companyId,
      project_id: projRow.id,
      ...readyReportAssignment(assignedExecutorId),
      customer_name: input.clientName || input.projectName,
      notes: input.notes ?? null,
    })
    .select('id')
    .single();

  const workReportId = requireCreatedWorkReport(projRow.id, wrRow, wrErr);
  return {
    project: mapDbProject(projRow),
    workReportId,
  };
}

export async function fetchMyProjects(projectIds?: string[]): Promise<Project[]> {
  if (projectIds && projectIds.length === 0) return [];
  const companyId = resolveActiveCompanyId();
  let q = supabase
    .from('projects')
    .select('*')
    .order('work_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(120);
  if (companyId) q = q.eq('company_id', companyId);
  if (projectIds) q = q.in('id', [...new Set(projectIds)]);
  const { data, error } = await q;
  if (error) throw new Error(reportFailure('PROJECT_LIST', error, 'Daftar proyek gagal dimuat.').message);
  return (data || []).map(mapDbProject);
}

export async function fetchProject(id: string): Promise<Project> {
  const { data, error } = await supabase.from('projects').select('*').eq('id', id).single();
  if (error || !data) throw new Error(reportFailure('PROJECT_DETAIL', error, 'Proyek tidak ditemukan atau gagal dimuat.').message);
  return mapDbProject(data);
}
