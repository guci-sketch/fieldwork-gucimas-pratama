import type { WorksheetDraft, TermiteSpeciesEntry, PestControlEntry } from './TechnicianWorksheet';

const isRecord = (input: unknown): input is Record<string, unknown> => Boolean(input && typeof input === 'object' && !Array.isArray(input));
const isString = (value: unknown): value is string => typeof value === 'string';
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);
const isBaseEntry = (value: unknown): value is Record<string, unknown> => isRecord(value) &&
  isString(value.id) && !!value.id.trim() && isString(value.name) && !!value.name.trim() &&
  typeof value.selected === 'boolean' && typeof value.quantity === 'number' &&
  Number.isSafeInteger(value.quantity) && value.quantity >= 0 && isString(value.locationNote);
const isTermiteEntry = (value: unknown): value is TermiteSpeciesEntry => isBaseEntry(value) &&
  typeof value.hasNest === 'boolean' && typeof value.hasMudTube === 'boolean' &&
  ['', 'Ringan', 'Sedang', 'Kritis'].includes(value.severity as string) &&
  ['', '< 500', '1rb - 3rb', '> 5.000'].includes(value.colonyEstimate as string);
const isPestEntry = (value: unknown): value is PestControlEntry => isBaseEntry(value) && isStringArray(value.conditions);
function validEntries<T extends { id: string }>(value: unknown, validator: (v: unknown) => v is T): value is T[] {
  return Array.isArray(value) && value.every(validator) && new Set(value.map(v => v.id)).size === value.length;
}

/** Restore only known typed fields, preserving usable portions and never restoring signatures/GPS.
 * Corrupt historical draft fragments fall back to the server-derived defaults; report recovery explicitly.
 */
export function restoreWorksheetDraft(defaults: WorksheetDraft, raw?: string | null): { draft: WorksheetDraft; repaired: boolean } {
  const draft = { ...defaults, technicianSignature: '', workPointLocation: null };
  if (raw == null) return { draft, repaired: false };
  let decoded: unknown;
  try { decoded = JSON.parse(raw); } catch { return { draft, repaired: true }; }
  if (!isRecord(decoded)) return { draft, repaired: true };
  let repaired = false;
  const has = (key: keyof WorksheetDraft) => Object.prototype.hasOwnProperty.call(decoded, key);
  for (const key of ['chemicalName','dosage','treatmentAreaSqm','recommendations','clientName','clientRole','clientPhone'] as const) {
    if (!has(key)) continue;
    const value = decoded[key];
    if (isString(value)) draft[key] = value;
    else repaired = true;
  }
  for (const key of ['methods','customMethods','selectedAreas','priorityAreas','customAreas'] as const) {
    if (!has(key)) continue;
    const value = decoded[key];
    if (isStringArray(value)) draft[key] = value;
    else repaired = true;
  }

  if (has('findingsMode')) {
    const value = decoded.findingsMode;
    if (value === 'UNSET' || value === 'FOUND' || value === 'NONE') draft.findingsMode = value;
    else { draft.findingsMode = 'UNSET'; repaired = true; }
  }
  if (has('operationMode')) {
    const value = decoded.operationMode;
    if (value === 'UNSET' || value === 'TREATMENT' || value === 'MONITORING') draft.operationMode = value;
    else { draft.operationMode = 'UNSET'; repaired = true; }
  }
  if (has('termiteEntries')) {
    if (validEntries(decoded.termiteEntries, isTermiteEntry)) draft.termiteEntries = decoded.termiteEntries.map(({id,name,selected,quantity,hasNest,hasMudTube,severity,colonyEstimate,locationNote}) => ({id,name,selected,quantity,hasNest,hasMudTube,severity,colonyEstimate,locationNote}));
    else { repaired = true; if (defaults.serviceMode === 'AR') draft.findingsMode = 'UNSET'; }
  }
  if (has('pestEntries')) {
    if (validEntries(decoded.pestEntries, isPestEntry)) draft.pestEntries = decoded.pestEntries.map(({id,name,selected,quantity,conditions,locationNote}) => ({id,name,selected,quantity,conditions,locationNote}));
    else { repaired = true; if (defaults.serviceMode === 'PCO') draft.findingsMode = 'UNSET'; }
  }
  // The task's locked category is authoritative; a different cached category
  // cannot turn unrelated cached findings/treatment into actual work.
  if (has('serviceMode') && decoded.serviceMode !== defaults.serviceMode) {
    draft.termiteEntries = defaults.termiteEntries;
    draft.pestEntries = defaults.pestEntries;
    draft.findingsMode = 'UNSET';
    draft.operationMode = 'UNSET';
    draft.methods = defaults.methods;
    draft.customMethods = defaults.customMethods;
    draft.chemicalName = defaults.chemicalName;
    draft.dosage = defaults.dosage;
    draft.treatmentAreaSqm = defaults.treatmentAreaSqm;
    repaired = true;
  }
  return { draft, repaired };
}
