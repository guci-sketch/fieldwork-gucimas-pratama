import { parseRecordedInstant } from '@/shared/utils/pdfReportHelpers';
import { recordedScheduleTime } from '@/shared/utils/reportEvidenceMapping';

export type PerformanceDays = 7 | 30 | 90;
export const PERFORMANCE_MIN_SAMPLE = 3;
export const PERFORMANCE_GRACE_MINUTES = 15;
// Conservative next WIB calendar day after observed RUN-AF rollout. No retroactive six-photo rule.
export const PERFORMANCE_SIX_PHOTO_SINCE = '2026-12-24';
export const PERFORMANCE_WEIGHTS = {
  completion: 30, satisfaction: 25, punctuality: 20, documentation: 15, procedure: 10,
} as const;
export type MetricKey = keyof typeof PERFORMANCE_WEIGHTS;
export interface PerformanceMetric {
  value: number | null;
  sample: number;
  eligible: number;
  weight: number;
  pointsEarned: number;
  pointsPossible: number;
}
export interface TechnicianPerformance {
  id: string;
  name: string;
  isActive: boolean;
  dueJobs: number;
  completedJobs: number;
  reviewedJobs: number;
  pendingReviewJobs: number;
  invalidReviewJobs: number;
  overdueJobs: number;
  excludedLegacyDocumentation: number;
  score: number | null;
  metrics: Record<MetricKey, PerformanceMetric>;
}
export interface PerformanceResult {
  rows: TechnicianPerformance[];
  days: PerformanceDays;
  startDate: string;
  endDate: string;
  generatedAt: string;
  excludedQaReports: number;
  excludedUnscheduledReports: number | null;
  qaManifestChecked: boolean;
}
export interface PerformanceMember {
  id: string;
  name: string;
  isActive: boolean;
}
export interface PerformanceReport {
  id: string;
  executorId: string | null;
  projectId: string;
  projectName: string;
  clientName: string;
  workDate: string | null;
  scheduledStartTime: string | null;
  status: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}
export interface PerformancePhoto {
  id: string;
  photoType: 'CHECK_IN' | 'PROGRESS' | 'CHECK_OUT';
  photoTag: string | null;
  purgedAt: string | null;
}
export interface PerformanceQaIds {
  reports: ReadonlySet<string>;
  projects: ReadonlySet<string>;
  members: ReadonlySet<string>;
}
export interface PerformanceWindow {
  days: PerformanceDays;
  startDate: string;
  endDate: string;
  generatedAt: string;
}
const DAY_MS = 86_400_000;
export function wibDate(date: Date): string {
  return new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}
export function performanceWindow(days: PerformanceDays, now = new Date()): PerformanceWindow {
  if (![7, 30, 90].includes(days) || !Number.isFinite(now.getTime())) {
    throw new Error('Periode evaluasi tidak valid.');
  }
  return {
    days,
    startDate: wibDate(new Date(now.getTime() - (days - 1) * DAY_MS)),
    endDate: wibDate(now),
    generatedAt: now.toISOString(),
  };
}
function validDate(raw: string | null): raw is string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const d = new Date(raw + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === raw;
}
const terminal = (status: string) => ['COMPLETED', 'FLAGGED', 'REVIEWED'].includes(status);
const isQaLabel = (label: string) => /^QA_/i.test(label.trim());
function actualCheckout(report: PerformanceReport, now: number): Date | null {
  const end = parseRecordedInstant(report.checkOutAt);
  return terminal(report.status) && end && end.getTime() <= now ? end : null;
}
// Only existing, recorded Admin review evidence qualifies. A status by itself is insufficient.
function verifiedReview(report: PerformanceReport, now: number): boolean {
  const end = actualCheckout(report, now);
  const review = parseRecordedInstant(report.reviewedAt);
  return report.status === 'REVIEWED' && !!end && !!review &&
    !!report.reviewedBy && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(report.reviewedBy) &&
    review >= end && review.getTime() <= now;
}
function isOverdue(report: PerformanceReport, window: PerformanceWindow): boolean {
  return !!report.workDate && report.workDate < window.endDate &&
    ['READY', 'WORKING'].includes(report.status) && report.checkOutAt === null;
}
export function preparePerformanceCohort(
  members: readonly PerformanceMember[], reports: readonly PerformanceReport[],
  window: PerformanceWindow, qa: PerformanceQaIds,
) {
  const now = Date.parse(window.generatedAt);
  const memberIds = new Set(members.map(m => m.id));
  const qaMembers = new Set(members.filter(m => qa.members.has(m.id) || isQaLabel(m.name)).map(m => m.id));
  const usableMembers = members.filter(m => !qaMembers.has(m.id));
  const due: PerformanceReport[] = [], completed: PerformanceReport[] = [], reviewed: PerformanceReport[] = [];
  let excludedQaReports = 0, excludedUnscheduledReports = 0;
  for (const report of reports) {
    if (!report.executorId || !memberIds.has(report.executorId)) continue;
    if (!validDate(report.workDate)) { excludedUnscheduledReports++; continue; }
    if (report.workDate < window.startDate || report.workDate > window.endDate) continue;
    if (qa.reports.has(report.id) || qa.projects.has(report.projectId) ||
      qaMembers.has(report.executorId) || isQaLabel(report.projectName) || isQaLabel(report.clientName)) {
      excludedQaReports++;
      continue;
    }
    if (!['READY','WORKING','COMPLETED','FLAGGED','REVIEWED'].includes(report.status)) continue; // draft/unknown not actionable
    const isCompleted = !!actualCheckout(report, now);
    // Today's unfinished tasks are not treated as late/incomplete during the shift.
    if (report.workDate === window.endDate && !isCompleted) continue;
    due.push(report);
    if (isCompleted) completed.push(report);
    if (verifiedReview(report, now)) reviewed.push(report);
  }
  return { members: usableMembers, due, completed, reviewed, excludedQaReports, excludedUnscheduledReports };
}
type Cohort = ReturnType<typeof preparePerformanceCohort>;
interface Evidence {
  ratings: ReadonlyMap<string, number>;
  photos: ReadonlyMap<string, readonly PerformancePhoto[]>;
}
function metric(key: MetricKey, eligible: number, observations: readonly number[], pointsPerSample = 1): PerformanceMetric {
  const sample = observations.length;
  const pointsEarned = observations.reduce((a, b) => a + b, 0);
  const pointsPossible = sample * pointsPerSample;
  return {
    value: sample < PERFORMANCE_MIN_SAMPLE ? null : Math.round(pointsEarned / pointsPossible * 100),
    sample, eligible, weight: PERFORMANCE_WEIGHTS[key], pointsEarned, pointsPossible,
  };
}
/** Retained ID/type/tag evidence represents the historical record, not the current image file. */
function documentationObservation(photos: readonly PerformancePhoto[] | undefined): number | null {
  if (!photos) return null; // evidence query not available
  const work = photos.filter(p => p.photoType === 'PROGRESS');
  const valid = work.length === 6 && new Set(work.map(p => p.id)).size === work.length &&
    work.filter(p => p.photoTag === 'BEFORE').length === 1 &&
    work.filter(p => p.photoTag === null).length === 4 &&
    work.filter(p => p.photoTag === 'AFTER').length === 1;
  if (valid) return 1;
  // Purging should not count against a technician when an evidence set can no longer be established.
  return photos.some(p => p.purgedAt !== null) ? null : 0;
}
function procedureObservation(report: PerformanceReport, photos: readonly PerformancePhoto[] | undefined, now: number): number | null {
  const start = parseRecordedInstant(report.checkInAt), end = actualCheckout(report, now);
  if (!end || !photos) return null;
  // Null is recorded absence on an actual completed report; malformed/non-zoned timestamps
  // are unknown rather than asserted failures.
  if (report.checkInAt === null) return 0;
  if (!start) return null;
  if (start.getTime() > end.getTime()) return 0;
  const checksIn = photos.filter(p => p.photoType === 'CHECK_IN');
  const checksOut = photos.filter(p => p.photoType === 'CHECK_OUT');
  if (checksIn.length === 1 && checksOut.length === 1 && checksIn[0].id !== checksOut[0].id) return 1;
  return photos.some(p => p.purgedAt !== null) ? null : 0;
}
function punctualityObservation(report: PerformanceReport, now: number): number | null {
  const start = parseRecordedInstant(report.checkInAt);
  const time = recordedScheduleTime(report.scheduledStartTime);
  if (!start || !time || !validDate(report.workDate) || start.getTime() > now) return null;
  const end = actualCheckout(report, now);
  if (!end || start > end) return null;
  const schedule = Date.parse(report.workDate + 'T' + time + ':00+07:00');
  return start.getTime() <= schedule + PERFORMANCE_GRACE_MINUTES * 60_000 ? 1 : 0;
}

/** One report is attributed only to its responsible executor. Unknown observations are never zeros.
 * All five weights must have >=3 observations; no reweighting or ranking. */
export function calculatePerformance(
  cohort: Cohort, evidence: Evidence, window: PerformanceWindow, qaManifestChecked: boolean,
): PerformanceResult {
  const now = Date.parse(window.generatedAt);
  const grouped = new Map<string, PerformanceReport[]>();
  for (const r of cohort.due) {
    const rows = grouped.get(r.executorId!) ?? [];
    rows.push(r);
    grouped.set(r.executorId!, rows);
  }
  const completedIds = new Set(cohort.completed.map(r => r.id));
  const reviewedIds = new Set(cohort.reviewed.map(r => r.id));
  const rows: TechnicianPerformance[] = [];
  for (const member of cohort.members) {
    const due = grouped.get(member.id) ?? [];
    if (!member.isActive && !due.length) continue;
    const completed = due.filter(r => completedIds.has(r.id));
    const reviewed = completed.filter(r => reviewedIds.has(r.id));
    const pendingReviewJobs = completed.filter(r => r.status !== 'REVIEWED').length;
    const invalidReviewJobs = due.filter(r => r.status === 'REVIEWED' && !reviewedIds.has(r.id)).length;
    const overdueJobs = due.filter(r => isOverdue(r, window)).length;
    const completion: number[] = [], ratings: number[] = [], punctuality: number[] = [], docs: number[] = [], procedure: number[] = [];
    let eligibleDocs = 0, excludedLegacyDocumentation = 0;
    for (const report of due) {
      if (reviewedIds.has(report.id)) completion.push(1);
      else if (isOverdue(report, window)) completion.push(0);
      // Pending review, missing review evidence or contradictory terminal checkout: no final observation.
    }
    for (const report of reviewed) {
      const rating = evidence.ratings.get(report.id);
      if (typeof rating === 'number' && Number.isInteger(rating) && rating >= 1 && rating <= 5) ratings.push(rating);
      const punctual = punctualityObservation(report, now);
      if (punctual !== null) punctuality.push(punctual);
      const photoRows = evidence.photos.get(report.id);
      if (wibDate(actualCheckout(report, now)!) >= PERFORMANCE_SIX_PHOTO_SINCE) {
        eligibleDocs++;
        const doc = documentationObservation(photoRows);
        if (doc !== null) docs.push(doc);
      } else {
        excludedLegacyDocumentation++;
      }
      const proc = procedureObservation(report, photoRows, now);
      if (proc !== null) procedure.push(proc);
    }
    const metrics: Record<MetricKey, PerformanceMetric> = {
      completion: metric('completion', reviewed.length + overdueJobs, completion),
      satisfaction: metric('satisfaction', reviewed.length, ratings, 5),
      punctuality: metric('punctuality', reviewed.length, punctuality),
      documentation: metric('documentation', eligibleDocs, docs),
      procedure: metric('procedure', reviewed.length, procedure),
    };
    const components = Object.values(metrics);
    const score = components.some(m => m.value === null) ? null :
      // Weight the underlying exact fractions, not pre-rounded component values.
      Math.round(components.reduce((sum, m) => sum + m.weight * m.pointsEarned / m.pointsPossible, 0));
    rows.push({
      ...member, dueJobs: due.length, completedJobs: completed.length,
      reviewedJobs: reviewed.length, pendingReviewJobs, invalidReviewJobs, overdueJobs,
      excludedLegacyDocumentation, score, metrics,
    });
  }
  return {
    rows: rows.sort((a, b) => a.name.localeCompare(b.name, 'id-ID') || a.id.localeCompare(b.id)), ...window,
    excludedQaReports: cohort.excludedQaReports, excludedUnscheduledReports: cohort.excludedUnscheduledReports,
    qaManifestChecked,
  };
}
