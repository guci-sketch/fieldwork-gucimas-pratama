import type { Project } from '@/entities/types';

export function projectLockFilter(status?: string): 'open' | 'locked' | null {
  return status === 'OPEN' ? 'open' : status === 'LOCKED' ? 'locked' : null;
}

/** The project search only promises fields stored directly on the project. */
export function matchesProjectSearch(project: Pick<Project, 'projectName' | 'clientName' | 'address'>, search?: string): boolean {
  const keyword = search?.trim().toLowerCase();
  return !keyword || [project.projectName, project.clientName, project.address]
    .some(value => value.toLowerCase().includes(keyword));
}
