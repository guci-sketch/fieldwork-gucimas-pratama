import type { Project, WorkReport } from '@/entities/types';

/** Display guard only: authoritative access must be enforced by RLS. */
export function isAssignedTechnician(report: Pick<WorkReport, 'executorId' | 'executorRole' | 'teamMembers'>, uid: string): boolean {
  if (!uid) return false;
  return report.executorId === uid || (report.executorRole === 'TEKNISI_LAPANGAN' &&
    Boolean(report.teamMembers?.some(member => member.id === uid && !member.isManual)));
}

export function scopeTechnicianData(reports: WorkReport[], projects: Project[], uid: string) {
  const permittedReports = reports.filter(report => isAssignedTechnician(report, uid));
  const permittedProjects = new Set(permittedReports.map(report => report.projectId));
  return { reports: permittedReports, projects: projects.filter(project => permittedProjects.has(project.id)) };
}

/** A selected task must never fall back to another report when hidden or missing. */
export function resolveSelectedTask(reports: WorkReport[], reportId: string | null, projectId?: string | null): WorkReport | undefined {
  if (!reportId) return undefined;
  return reports.find(report => report.id === reportId && (!projectId || report.projectId === projectId));
}
