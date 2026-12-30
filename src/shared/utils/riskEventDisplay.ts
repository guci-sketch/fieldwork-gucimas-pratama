/** Display-only labels: never use these values for scoring or persistence. */
const SEVERITY_LABELS = new Map<string, string>([
  ['LOW', 'Rendah'],
  ['MEDIUM', 'Sedang'],
  ['HIGH', 'Tinggi'],
  ['CRITICAL', 'Kritis'],
]);

export function getRiskEventSeverityLabel(value: string): string {
  return SEVERITY_LABELS.get(value) ?? value;
}

// Exact known system phrases from legacy staging reports and riskEngine.
// Do not replace individual words in free-form notes or unknown event text.
const SYSTEM_PHRASES = new Map<string, string>([
  ['catatan treatment belum ada', 'Catatan tindakan pekerjaan belum ada'],
  ['data perlakuan (treatment) belum diisi', 'Catatan tindakan pekerjaan belum diisi'],
  ['formulir treatment terisi', 'Formulir tindakan pekerjaan terisi'],
]);

export function formatRiskEventText(value: string, eventType?: string): string {
  if (eventType === 'FIELD_ISSUE_ESCALATION') return value;
  return SYSTEM_PHRASES.get(value.toLowerCase()) ?? value;
}
