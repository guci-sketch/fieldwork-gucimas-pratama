import { requirePicPhone } from '@/shared/utils/picContact';
import { isEvidenceImage, MAX_SIGNATURE_DATA_URL } from '@/shared/api/attendanceCommit';
import type { EvidencePayload } from '@/shared/api/workReports';
import { hasValidPicFeedback } from './picReviewIntegrity';
import type { WorksheetClientPrefill } from './TechnicianWorksheet';

export interface CheckoutReviewData {
  customerName: string;
  customerPhone: string;
  customerFeedback: string;
  customerSignature: string;
}

/** Only hold a prepared checkout in component-owned memory (never in draft/cache/queue). */
export interface PendingCheckout {
  identity: string;
  reportId: string;
  prefill: WorksheetClientPrefill;
  review: CheckoutReviewData;
}

export function prepareCheckout(pending: PendingCheckout): PendingCheckout {
  const { identity, reportId, prefill, review } = pending;
  if (!identity || !reportId || !review.customerName.trim() ||
      !isEvidenceImage(prefill.technicianSignature, MAX_SIGNATURE_DATA_URL) ||
      !isEvidenceImage(review.customerSignature, MAX_SIGNATURE_DATA_URL) ||
      !hasValidPicFeedback(review.customerFeedback)) {
    throw new Error('Data pengesahan belum lengkap. Periksa formulir sebelum melanjutkan.');
  }
  return {
    identity, reportId,
    prefill: { ...prefill },
    review: { ...review, customerPhone: requirePicPhone(review.customerPhone) },
  };
}

export function matchesPendingCheckout(
  pending: PendingCheckout | null, identity: string, reportId: string,
): pending is PendingCheckout {
  return Boolean(pending && pending.identity === identity && pending.reportId === reportId);
}

/** Bind final camera evidence to the exact account + report that the PIC signed. */
export function buildCheckoutEvidence(
  pending: PendingCheckout | null,
  identity: string,
  reportId: string,
  evidence: EvidencePayload,
): EvidencePayload {
  if (!matchesPendingCheckout(pending, identity, reportId)) {
    throw new Error('Data pengesahan tugas ini tidak tersedia. Kembali ke lembar kerja.');
  }
  const { prefill, review } = pending;
  return {
    ...evidence, ...review, customerPhone: requirePicPhone(review.customerPhone),
    technicianSignature: prefill.technicianSignature,
    ...(prefill.monitoringNotes ? { notes: prefill.monitoringNotes } : {}),
  };
}

/** Only an in-scope WORKING report with an in-tab signed handoff can unlock final documentation. */
export function isCheckoutPrepared(
  pending: PendingCheckout | null, identity: string, reportId: string,
  reportStatus: string, stage: 'PIC' | 'SIGNED' | 'CHECKOUT' | undefined, needsRefresh: boolean,
): boolean {
  return (stage === 'SIGNED' || stage === 'CHECKOUT') && reportStatus === 'WORKING' &&
    !needsRefresh && matchesPendingCheckout(pending, identity, reportId);
}

/** Stage transitions distinguish closure of the PIC modal from explicit opening of documentation. */
export const CHECKOUT_STAGE = {
  afterPicConfirmed: 'SIGNED',
  afterDocumentationRequested: 'CHECKOUT',
  afterDocumentationDismissed: 'SIGNED',
} as const;

/** Advisory client-only comparison. It does not replace atomic database version binding.
 * Exclude image URLs, credentials, signatures and private ratings. */
export function sameCheckoutContent(
  before: import('@/entities/types').WorkReport,
  after: import('@/entities/types').WorkReport,
): boolean {
  if (before.status !== 'WORKING' || after.status !== 'WORKING') return false;
  const normalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(normalize);
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k,v]) => [k, normalize(v)]));
    }
    return value;
  };
  const content = (r: import('@/entities/types').WorkReport) => normalize({
    id: r.id, projectId: r.projectId, projectName: r.projectName, clientName: r.clientName,
    projectAddress: r.projectAddress, executorId: r.executorId, team: r.teamMembers,
    status: r.status, updatedAt: r.updatedAt, notes: r.notes, workNotes: r.workNotes,
    treatment: r.treatmentRecord, workDate: r.workDate, serviceType: r.serviceType,
    targetFocus: r.targetFocus, checkInAt: r.checkInAt,
    photos: r.photos.map(p => ({
      id: p.id, type: p.photoType, tag: p.photoTag, capturedAt: p.capturedAt,
      caption: p.metadata?.caption, latitude: p.latitude, longitude: p.longitude,
      accuracy: p.accuracy, source: p.metadata?.source, purgedAt: p.purgedAt,
    })).sort((a,b) => a.id.localeCompare(b.id)),
  });
  return JSON.stringify(content(before)) === JSON.stringify(content(after));
}
