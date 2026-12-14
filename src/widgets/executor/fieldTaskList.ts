import type { Project, WorkReport } from '@/entities/types';
import { getDayBucket, type DayBucket } from './techLiteUtils';

export function fieldTaskDate(report: Pick<WorkReport, 'workDate' | 'createdAt'>, project?: Pick<Project, 'workDate' | 'nextServiceDate' | 'createdAt'>): string | null | undefined {
  return report.workDate || project?.workDate || project?.nextServiceDate || report.createdAt || project?.createdAt;
}

/** Build a task per authorized work report, not a single task per project. */
export function groupAssignedReportTasks(reports: WorkReport[], projects: Project[], referenceDate = new Date()) {
  const buckets: Record<DayBucket | 'all', Array<{ project: Project; report: WorkReport }>> = {
    yesterday: [], today: [], tomorrow: [], archive: [], other: [], all: [],
  };
  const byId = new Map(projects.map(project => [project.id, project]));
  for (const report of reports) {
    const project = byId.get(report.projectId);
    if (!project) continue;
    const item = { project, report };
    buckets.all.push(item);
    buckets[getDayBucket(fieldTaskDate(report, project), referenceDate)].push(item);
  }
  return buckets;
}
