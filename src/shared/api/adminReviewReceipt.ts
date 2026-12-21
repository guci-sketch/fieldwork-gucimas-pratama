import type { WorkReport } from '@/entities/types';

/** Same note bound enforced by the database review guard in RUN-AB. */
export const MAX_REVIEW_NOTES = 2000;
export function normalizedReviewNotes(value: string): string | null {
  const notes = value.trim();
  return notes.length > 0 && notes.length <= MAX_REVIEW_NOTES ? notes : null;
}

/** A successful transport response alone is not evidence of a committed review. */
export function hasCommittedReview(
  report: Pick<WorkReport, 'id' | 'status' | 'reviewedBy' | 'reviewedAt' | 'reviewNotes'>,
  expected: { id: string; reviewerId: string; notes: string },
): boolean {
  return report.id === expected.id && report.status === 'REVIEWED' &&
    report.reviewedBy === expected.reviewerId && Boolean(report.reviewedAt) &&
    Number.isFinite(Date.parse(report.reviewedAt!)) && report.reviewNotes === expected.notes;
}
