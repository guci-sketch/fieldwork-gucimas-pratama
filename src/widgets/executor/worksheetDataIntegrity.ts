import type { ApplicationMethod } from '@/entities/types';
import type { TreatmentInput } from '@/shared/api/workReports';
import { serializePestFindingsToNotes } from '@/shared/lib/permenkesRecapEngine';

export type FindingsMode = 'UNSET' | 'FOUND' | 'NONE';
export type OperationMode = 'UNSET' | 'TREATMENT' | 'MONITORING';

export interface FindingEntry {
  name: string;
  selected: boolean;
  quantity: number;
  locationNote: string;
  conditions?: string[];
  hasNest?: boolean;
  hasMudTube?: boolean;
  severity?: string;
  colonyEstimate?: string;
}

export interface ActualWorksheetInput {
  serviceMode: 'AR' | 'PCO';
  findingsMode: FindingsMode;
  operationMode: OperationMode;
  termiteEntries: FindingEntry[];
  pestEntries: FindingEntry[];
  methods: string[];
  customMethods: string[];
  chemicalName: string;
  dosage: string;
  treatmentAreaSqm: string;
  selectedAreas: string[];
  priorityAreas: string[];
  recommendations: string;
}

export interface WorksheetMethod {
  label: string;
  apiMethod: ApplicationMethod;
  mode: 'AR' | 'PCO' | 'BOTH';
}

function selectedFindings(input: ActualWorksheetInput): FindingEntry[] {
  if (input.findingsMode !== 'FOUND') return [];
  return (input.serviceMode === 'AR' ? input.termiteEntries : input.pestEntries).filter(entry => entry.selected);
}

export function validateActualWorksheet(
  input: ActualWorksheetInput,
  methodOptions: WorksheetMethod[],
  hasExistingTreatment = false
): string | null {
  if (input.findingsMode === 'UNSET') return 'Pilih hasil inspeksi: ada temuan atau tidak ditemukan hama.';
  const findings = selectedFindings(input);
  if (input.findingsMode === 'FOUND' && findings.length === 0) return 'Pilih minimal satu hama yang benar-benar ditemukan.';
  if (findings.some(entry => !entry.name.trim() || !Number.isSafeInteger(entry.quantity) || entry.quantity <= 0)) {
    return 'Isi jumlah titik/ekor yang benar-benar ditemukan (bilangan bulat positif).';
  }
  if (input.operationMode === 'UNSET') return 'Pilih pekerjaan yang dilakukan: monitoring saja atau treatment.';
  if (!input.selectedAreas.some(area => area.trim().length > 0)) return 'Pilih minimal satu area yang benar-benar diperiksa.';
  if (input.operationMode === 'MONITORING') {
    if (hasExistingTreatment) return 'Treatment sudah tercatat pada server. Tidak dapat menggantinya dengan monitoring saja tanpa peninjauan Admin.';
    return null;
  }
  if (!methodOptions.some(method => (method.mode === 'BOTH' || method.mode === input.serviceMode) && input.methods.includes(method.label))) {
    return 'Pilih satu metode treatment terdaftar yang benar-benar dilakukan. Metode khusus dapat ditambahkan sebagai catatan.';
  }
  if (!input.chemicalName.trim() || !input.dosage.trim()) {
    return 'Isi bahan dan dosis aktual. Jika tanpa bahan kimia, tuliskan secara eksplisit.';
  }
  const area = Number(input.treatmentAreaSqm);
  if (!input.treatmentAreaSqm.trim() || !Number.isFinite(area) || area <= 0) return 'Isi luas treatment aktual (m²) yang positif.';
  return null;
}

/** Only teacher/user-observed measurements are serialized; no synthetic fallback pest or treatment. */
export function buildActualWorksheetSubmission(
  input: ActualWorksheetInput,
  methods: WorksheetMethod[],
  hasExistingTreatment = false
): { treatment?: TreatmentInput; monitoringNotes?: string } {
  const error = validateActualWorksheet(input, methods, hasExistingTreatment);
  if (error) throw new Error(error);
  const areaSummary = input.selectedAreas.map(area => input.priorityAreas.includes(area) ? `${area} (Prioritas)` : area).join(', ');
  const monitoring = input.operationMode === 'MONITORING';
  const allMethods = monitoring ? ['Monitoring saja (tanpa treatment)'] : [...input.methods, ...input.customMethods];
  const findings = selectedFindings(input).map(entry => {
    const details = input.serviceMode === 'AR'
      ? [entry.severity && `Keparahan: ${entry.severity}`, entry.colonyEstimate && `Koloni: ${entry.colonyEstimate}`,
          entry.hasNest && 'Sarang Terdeteksi', entry.hasMudTube && 'Jalur Mud Tube'].filter(Boolean).join(' | ')
      : (entry.conditions || []).join(', ');
    return {
      pestName: entry.name.trim(),
      quantity: entry.quantity,
      treatmentMethod: allMethods.join(', '),
      location: entry.locationNote.trim() || areaSummary,
      notes: details,
    };
  });

  const notes = [
    monitoring ? 'Monitoring saja (tanpa treatment).' : '',
    `Area: ${areaSummary}.`,
    input.findingsMode === 'NONE' ? 'Hasil inspeksi: tidak ditemukan hama.' : 'Hasil inspeksi: ada temuan hama.',
    !monitoring ? `Metode: ${allMethods.join(', ')}.` : '',
    input.recommendations.trim() ? `Saran: ${input.recommendations.trim()}` : '',
  ].filter(Boolean).join(' ');
  const serialized = serializePestFindingsToNotes(notes, findings);
  if (monitoring) return { monitoringNotes: serialized };

  const primary = methods.find(method => (method.mode === 'BOTH' || method.mode === input.serviceMode) && input.methods.includes(method.label))!;
  return { treatment: {
    applicationMethod: primary.apiMethod,
    chemicalName: input.chemicalName.trim(),
    dosage: input.dosage.trim(),
    treatmentAreaSqm: Number(input.treatmentAreaSqm),
    technicianNotes: serialized,
  } };
}
