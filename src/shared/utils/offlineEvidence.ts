import type { EvidencePayload } from '@/shared/api/workReports';

export type StoredEvidence = Pick<EvidencePayload,
  'photoBlob' | 'latitude' | 'longitude' | 'accuracy' | 'photoTag' | 'notes' |
  'customerName' | 'customerPhone' | 'customerSignature' | 'technicianSignature' | 'capturedAt'>;

export function storeEvidence(e: EvidencePayload): StoredEvidence {
  const { photoBlob, latitude, longitude, accuracy, photoTag, notes, customerName, customerPhone,
    customerSignature, technicianSignature, capturedAt } = e;
  return { photoBlob, latitude, longitude, accuracy, photoTag, notes, customerName, customerPhone,
    customerSignature, technicianSignature, capturedAt };
}

export function replayEvidence(e: StoredEvidence, queuedAt: string): EvidencePayload {
  return { ...storeEvidence(e), capturedAt: e.capturedAt ?? queuedAt, offlineReplay: true };
}
