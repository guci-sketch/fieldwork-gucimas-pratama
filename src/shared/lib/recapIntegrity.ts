import type { WorkReport, WorkReportListItem } from '@/entities/types';
import { resolveReportCategoryMode, type RoomPestEntry, type ReportCategoryMode, type EditableRecapNarratives, type FilteredRecapMatrix, type PermenkesCalculationInput, type PermenkesToggleConfig, type PermenkesMetricResult } from './permenkesRecapEngine';

export const EMPTY_CALC_INPUT: PermenkesCalculationInput = {
  workDaysInMonth: 0, ratTrapsPerDay: 0, cockroachTrapsPerDay: 0,
  mosquitoCatchersCount: 0, mosquitoCatchDurationHours: 0, mosquitoMonthlyMultiplier: 0,
  totalBaitStationsInstalled: 0, totalStructureZonesInspected: 0, plannedDrillingPoints: 0,
};
export const EMPTY_RECAP_TOGGLES: PermenkesToggleConfig = {
  enableRatSuccessTrap: false, enableCockroachIndex: false, enableMosquitoMbr: false,
  enableFlyIndex: false, enableLarvaFreeIndex: false, enableTermiteBaitInfestation: false,
  enableTermiteStructureProtection: false, enableTermiteDrillingRealization: false, showSbmklComplianceBadge: false,
};
export const EMPTY_NARRATIVES: EditableRecapNarratives = {
  analisaTikusDanKucing: '', analisaKecoaDanSemut: '', analisaLalatDanNyamuk: '',
  analisaHamaLainnya: '', saranRekomendasi: '', rencanaTindakLanjut: '',
};
export function isRecapMonth(value: string) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(value); }
export function currentWibMonth(now = new Date()) {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0,7);
}
export function formatRecapMonth(month: string) {
  return isRecapMonth(month) ? new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-01T00:00:00Z')) : '';
}
const normalize = (x: string) => x.trim().toLocaleLowerCase('id-ID');
export function matchesRecapVisit(report: WorkReportListItem | WorkReport, customer: string, month: string, mode: ReportCategoryMode) {
  const client = 'project' in report ? report.project.clientName : report.clientName;
  const service = 'project' in report ? report.project.serviceType : report.serviceType;
  const time = report.checkOutAt ? Date.parse(report.checkOutAt) : NaN;
  return Boolean(customer.trim()) && isRecapMonth(month) && ['COMPLETED','REVIEWED'].includes(report.status) &&
    Number.isFinite(time) && currentWibMonth(new Date(time)) === month &&
    normalize(client || '') === normalize(customer) && resolveReportCategoryMode(service) === mode;
}

export function replacePulledRows(previous: RoomPestEntry[], pulled: RoomPestEntry[]) {
  return [...pulled, ...previous.filter(row => row.source === 'manual')];
}
/** Neutral factual draft only; recommendations/actual treatment remain explicit human inputs. */
export function evidenceNarratives(matrix: FilteredRecapMatrix, metrics: PermenkesMetricResult[], period: string, mode: ReportCategoryMode): EditableRecapNarratives {
  const text = (names: string[]) => names.filter(n => (matrix.totalsByPest[n] || 0) > 0)
    .map(n => `${n}: ${matrix.totalsByPest[n]}`).join('; ') || 'Belum ada temuan positif tercatat pada kategori ini; bukan bukti tidak adanya hama.';
  const summary = matrix.summaryRows.map(r => `${r.pestName}: ${r.totalQuantity} (${r.roomsSummary})`).join('; ');
  return {
    ...EMPTY_NARRATIVES,
    analisaTikusDanKucing: mode === 'AR' ? text(['Rayap Tanah (Coptotermes sp.)','Rayap Subterranean (Macrotermes sp.)','Jalur Kembara / Mud Tubes Aktif']) : text(['Tikus','Kucing']),
    analisaKecoaDanSemut: mode === 'AR' ? text(['Rayap Kayu Kering (Cryptotermes sp.)']) : text(['Kecoa','Semut']),
    analisaLalatDanNyamuk: mode === 'AR' ? text(['Titik Drilling & Injeksi Pondasi','Bait Station In-Ground (IG) Positif','Bait Station Above-Ground (AG) Positif']) : text(['Lalat','Nyamuk']),
    analisaHamaLainnya: summary ? `Data tercatat periode ${period}: ${summary}.` : 'Belum ada data pemeriksaan tercatat.',
  };
}
const positive = (x?: number) => typeof x === 'number' && Number.isFinite(x) && x > 0;
const nonnegative = (x?: number) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
/** Disable metrics unless their actual denominators and explicit sampling values are supplied.
 * Existing formula engine is unchanged; these gates prevent its example fallbacks entering reports. */
export function verifiedMetricToggles(input: PermenkesCalculationInput, toggles: PermenkesToggleConfig): PermenkesToggleConfig {
  return {
    ...toggles,
    enableRatSuccessTrap: toggles.enableRatSuccessTrap && positive(input.workDaysInMonth) && positive(input.ratTrapsPerDay) && nonnegative(input.ratCaughtCount) && input.ratCaughtCount! <= input.workDaysInMonth * input.ratTrapsPerDay,
    enableCockroachIndex: toggles.enableCockroachIndex && positive(input.workDaysInMonth) && positive(input.cockroachTrapsPerDay) && nonnegative(input.cockroachCaughtCount),
    enableMosquitoMbr: toggles.enableMosquitoMbr && positive(input.mosquitoCatchersCount) && positive(input.mosquitoCatchDurationHours) && positive(input.mosquitoMonthlyMultiplier) && nonnegative(input.mosquitoCaughtCount),
    enableFlyIndex: toggles.enableFlyIndex && input.flygrillTop5Readings?.length === 5 && input.flygrillTop5Readings.every(nonnegative),
    enableLarvaFreeIndex: toggles.enableLarvaFreeIndex && positive(input.totalInspectedRoomsForLarva) && nonnegative(input.positiveLarvaRoomsCount) && input.positiveLarvaRoomsCount! <= input.totalInspectedRoomsForLarva!,
    enableTermiteBaitInfestation: !!toggles.enableTermiteBaitInfestation && positive(input.totalBaitStationsInstalled) && nonnegative(input.positiveBaitStationsCount) && input.positiveBaitStationsCount! <= input.totalBaitStationsInstalled!,
    enableTermiteStructureProtection: !!toggles.enableTermiteStructureProtection && positive(input.totalStructureZonesInspected) && nonnegative(input.activeTermiteStructureZonesCount) && input.activeTermiteStructureZonesCount! <= input.totalStructureZonesInspected!,
    enableTermiteDrillingRealization: !!toggles.enableTermiteDrillingRealization && positive(input.plannedDrillingPoints) && nonnegative(input.completedDrillingPoints) && nonnegative(input.termiticideLitersUsed),
  };
}
