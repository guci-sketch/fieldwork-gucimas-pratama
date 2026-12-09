import type { EvidencePayload } from '@/shared/api/workReports';

export type StoredEvidence = Pick<EvidencePayload,
  'photoBlob' | 'latitude' | 'longitude' | 'accuracy' | 'photoTag' | 'notes' |
  'customerName' | 'customerPhone' | 'customerFeedback' | 'customerSignature' | 'technicianSignature'>;

export function storeEvidence(e: EvidencePayload): StoredEvidence {
  const { photoBlob, latitude, longitude, accuracy, photoTag, notes, customerName, customerPhone,
    customerFeedback, customerSignature, technicianSignature } = e;
  return { photoBlob, latitude, longitude, accuracy, photoTag, notes, customerName, customerPhone,
    customerFeedback, customerSignature, technicianSignature };
}

export function replayEvidence(e: StoredEvidence, queuedAt: string): EvidencePayload {
  return { ...e, capturedAt: queuedAt, offlineReplay: true };
}
