export const QA_TYPES = ['USER', 'CUSTOMER', 'REPORT', 'PROJECT'] as const;
export type QaEntityType = typeof QA_TYPES[number];
export type QaState = 'ACTIVE' | 'ARCHIVED';
export type QaAction = 'archive' | 'restore';
export interface QaSelection { entityType: QaEntityType; entityId: string; revision: number }
export interface QaRow extends QaSelection {
  label: string;
  state: QaState;
  runLabel: string;
  eligible: boolean;
  reason: string | null;
  dependencies: Record<string, number>;
}
export interface QaPreview { token: string; expiresAt: string; action: QaAction; items: QaRow[] }
export interface QaReceipt { token: string; action: QaAction; items: { entityType: QaEntityType; entityId: string; state: QaState }[]; appliedAt: string }
export interface QaHiddenIds { report_ids: string[]; project_ids: string[] }
export const QA_BATCH_LIMIT = 20;
export const QA_PAGE_SIZE = 50;

const invalid = () => new Error('Respons QA tidak lengkap atau tidak sesuai. Muat ulang sebelum melanjutkan.');
const plain = (x: unknown): Record<string, unknown> => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw invalid();
  return x as Record<string, unknown>;
};
export const isQaUuid = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const typeOf = (x: unknown): QaEntityType => {
  if (!QA_TYPES.some(v => v === x)) throw invalid();
  return x as QaEntityType;
};
const stateOf = (x: unknown): QaState => {
  if (x !== 'ACTIVE' && x !== 'ARCHIVED') throw invalid();
  return x;
};
const actionOf = (x: unknown): QaAction => {
  if (x !== 'archive' && x !== 'restore') throw invalid();
  return x;
};
const timestamp = (x: unknown): string => {
  if (typeof x !== 'string' || !Number.isFinite(Date.parse(x))) throw invalid();
  return x;
};
export const qaIdentity = (row: Pick<QaSelection,'entityType'|'entityId'>) => row.entityType + ':' + row.entityId;

function rowOf(x: unknown): QaRow {
  const r = plain(x);
  if (!isQaUuid(r.entityId) || !Number.isSafeInteger(r.revision) || Number(r.revision) < 1 ||
      typeof r.label !== 'string' || r.label.length < 1 || typeof r.runLabel !== 'string' ||
      typeof r.eligible !== 'boolean' || !(r.reason === null || typeof r.reason === 'string')) throw invalid();
  const dependencies: Record<string, number> = {};
  for (const [key, v] of Object.entries(plain(r.dependencies))) {
    if (!['reports','photos','treatment','riskEvents','openReports','unverifiedResponsibilities','unverifiedOrOpenReports','directoryOnly'].includes(key)
      || typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw invalid();
    dependencies[key] = v;
  }
  return {entityType:typeOf(r.entityType),entityId:r.entityId,revision:Number(r.revision),label:r.label,state:stateOf(r.state),
    runLabel:r.runLabel,eligible:r.eligible,reason:typeof r.reason === 'string' ? r.reason : null,dependencies};
}
function rowsOf(x: unknown,limit: number): QaRow[] {
  if (!Array.isArray(x) || x.length > limit) throw invalid();
  const rows = x.map(rowOf);
  if (new Set(rows.map(qaIdentity)).size !== rows.length) throw invalid();
  return rows;
}
export function parseQaList(raw: unknown,state: QaState,filter: QaEntityType|'ALL'): {items: QaRow[];total:number} {
  const r=plain(raw), items=rowsOf(r.items,QA_PAGE_SIZE);
  if (typeof r.total !== 'number' || !Number.isSafeInteger(r.total) || r.total < items.length ||
      items.some(item=>item.state!==state || (filter!=='ALL'&&item.entityType!==filter))) throw invalid();
  return {items,total:r.total};
}
export function buildQaSelection(rows: QaRow[], selected: ReadonlySet<string>,state: QaState): QaSelection[] {
  const matched=rows.filter(r=>selected.has(qaIdentity(r)));
  if (selected.size<1 || selected.size>QA_BATCH_LIMIT || matched.length!==selected.size ||
      matched.some(r=>!r.eligible || r.state!==state)) throw new Error('Pilihan QA sudah berubah atau diblokir. Pilih ulang.');
  return matched.map(({entityType,entityId,revision})=>({entityType,entityId,revision}));
}
export function parseQaPreview(raw: unknown,action: QaAction,selection: QaSelection[]): QaPreview {
  const r=plain(raw), items=rowsOf(r.items,QA_BATCH_LIMIT);
  const expected=selection.map(x=>qaIdentity(x)+':'+x.revision).sort();
  const received=items.map(x=>qaIdentity(x)+':'+x.revision).sort();
  if (!isQaUuid(r.token) || r.action!==action || !items.length ||
      expected.join(',')!==received.join(',') || items.some(x=>!x.eligible || x.state!==(action==='archive'?'ACTIVE':'ARCHIVED'))) throw invalid();
  return {token:r.token,expiresAt:timestamp(r.expiresAt),action,items};
}
export function parseQaReceipt(raw: unknown,preview: QaPreview): QaReceipt {
  const r=plain(raw);
  if (r.token!==preview.token || actionOf(r.action)!==preview.action || !Array.isArray(r.items) || r.items.length!==preview.items.length) throw invalid();
  const items=r.items.map(x=>{
    const item=plain(x);
    if (!isQaUuid(item.entityId) || item.state!==(preview.action==='archive'?'ARCHIVED':'ACTIVE')) throw invalid();
    return {entityType:typeOf(item.entityType),entityId:item.entityId,state:stateOf(item.state)};
  });
  if (items.map(qaIdentity).sort().join(',')!==preview.items.map(qaIdentity).sort().join(',')) throw invalid();
  return {token:preview.token,action:preview.action,items,appliedAt:timestamp(r.appliedAt)};
}
export function parseQaHiddenIds(raw: unknown): QaHiddenIds {
  const r=plain(raw);
  const ids=(v:unknown): string[]=>{
    if(!Array.isArray(v)||v.length>100||!v.every(isQaUuid)||new Set(v).size!==v.length)throw invalid();
    return v;
  };
  return {report_ids:ids(r.report_ids),project_ids:ids(r.project_ids)};
}
export const qaTypeLabel: Record<QaEntityType,string> = {USER:'Teknisi',CUSTOMER:'Pelanggan master',REPORT:'Laporan',PROJECT:'Proyek'};
export function qaImpact(type: QaEntityType,action: QaAction): string {
  if(type==='USER')return action==='archive'?'Nonaktifkan akun teknisi QA (status shared ERP juga berubah).':'Aktifkan kembali akun teknisi QA.';
  if(type==='CUSTOMER')return action==='archive'?'Arsipkan profil master Fieldwork; penawaran dan histori tetap.':'Pulihkan profil master Fieldwork.';
  if(type==='PROJECT')return action==='archive'?'Arsip tampilan Admin Fieldwork: proyek dan laporan QA terminal terkait. Data sumber tetap.':'Pulihkan overlay proyek; laporan yang juga diarsipkan terpisah tetap tersembunyi.';
  return action==='archive'?'Arsip tampilan Admin Fieldwork: laporan terminal tetap tersimpan.':'Pulihkan overlay laporan; proyek yang masih diarsipkan dapat tetap menyembunyikannya.';
}
