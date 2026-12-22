import type { WorkReport } from '@/entities/types';
import { hasActualCheckout } from '@/shared/utils/pdfReportHelpers';

export interface CustomerVisitEvidence {
  source: 'quotation' | 'project';
  reportId?: string;
  reportStatus?: WorkReport['status'] | null;
  checkOutAt?: string | null;
}

/** Merge read-only visit rows by report identity, not label, project, or quotation. */
export function mergeCustomerServices<T extends CustomerVisitEvidence>(
  current: readonly T[],
  incoming: readonly T[],
): T[] {
  const seenReportIds = new Set<string>();
  return [...current, ...incoming].filter(service => {
    if (service.source !== 'project' || !service.reportId) return true;
    if (seenReportIds.has(service.reportId)) return false;
    seenReportIds.add(service.reportId);
    return true;
  });
}

/** A completed visit is independent of its status badge and any quotation deal. */
export function countCompletedCustomerVisits(services: readonly CustomerVisitEvidence[]): number {
  return mergeCustomerServices([], services).filter(service =>
    service.source === 'project' && Boolean(service.reportId) && service.reportStatus != null &&
    hasActualCheckout({ status: service.reportStatus, checkOutAt: service.checkOutAt ?? null })
  ).length;
}

/** A project is not a completed visit merely because a schedule exists. */
export function customerWorkStatus(status?: string | null): 'deal' | 'pending' | 'working' | 'flagged' | 'unknown' {
  switch (status) {
    case 'COMPLETED':
    case 'REVIEWED': return 'deal';
    case 'READY':
    case 'DRAFT': return 'pending';
    case 'WORKING': return 'working';
    case 'FLAGGED': return 'flagged';
    default: return 'unknown';
  }
}

export function parseScheduleCoordinates(lat: string, lng: string): { latitude: number; longitude: number } | null {
  const hasLat = lat.trim() !== '';
  const hasLng = lng.trim() !== '';
  if (!hasLat && !hasLng) return { latitude: 0, longitude: 0 };
  if (!hasLat || !hasLng) return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) return null;
  return { latitude, longitude };
}

/** Quotation status describes the sale; it is not proof that work was completed. */
export function customerQuotationStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    draft: 'Draf Penawaran', pending: 'Menunggu Penawaran', approved: 'Penawaran Disetujui',
    rejected: 'Penawaran Ditolak', sent_to_client: 'Penawaran Dikirim', deal: 'Penawaran Disepakati',
    cancelled: 'Penawaran Dibatalkan',
  };
  return labels[status] || 'Status Penawaran Belum Diketahui';
}
