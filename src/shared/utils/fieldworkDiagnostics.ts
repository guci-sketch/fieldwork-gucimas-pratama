/** Diagnostics deliberately never log payloads, raw messages, SQL details, user identifiers,
 * URLs, consented GPS, photos, signatures or PIC answers. Only allowlisted metadata. */
type FailureKind = 'NETWORK' | 'AUTH' | 'ACCESS' | 'DATA' | 'UNKNOWN';
type Diagnostic = { code: string; message: string };
let sequence = 0;
const debugEnabled = () => import.meta.env?.VITE_FIELDWORK_DEBUG === 'true' || import.meta.env?.DEV === true;
function safeStackLocations(error: unknown): string[] {
  if (!error || typeof error !== 'object') return [];
  const stack = (error as {stack?: unknown}).stack;
  if (typeof stack !== 'string') return [];
  return stack.split('\n').slice(1,9).flatMap(line => {
    // Only allow source/bundle basenames and line:column, never full URL or raw stack.
    const m = line.match(/(?:\/|\\)([A-Za-z0-9_.-]+\.(?:js|jsx|tsx?|mjs)):(\d+):(\d+)/);
    return m ? [`${m[1]}:${m[2]}:${m[3]}`] : [];
  });
}
const safeLabel = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(value) ? value : fallback;

export function describeFailure(error: unknown): { kind: FailureKind; dbCode?: string; httpStatus?: number; errorType: string } {
  const e = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const dbCode = typeof e.code === 'string' && /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(e.code) ? e.code : undefined;
  const httpStatus = typeof e.status === 'number' && Number.isInteger(e.status) && e.status >= 0 && e.status <= 599 ? e.status : undefined;
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  const kind: FailureKind = httpStatus === 0 || /failed to fetch|networkerror|network request failed|koneksi terputus|tidak ada koneksi/.test(msg) ? 'NETWORK'
    : httpStatus === 401 || /jwt expired|sesi tidak valid|sesi .*berakhir/.test(msg) ? 'AUTH'
    : httpStatus === 403 || dbCode === '42501' ? 'ACCESS'
    : dbCode?.startsWith('22') || dbCode?.startsWith('23') || httpStatus === 400 ? 'DATA' : 'UNKNOWN';
  return { kind, dbCode, httpStatus, errorType: safeLabel(e.name, 'Error') };
}

export function reportFailure(stage: string, error: unknown, fallback: string): Diagnostic {
  const meta = describeFailure(error);
  const normalizedStage = safeLabel(stage, 'APP').toUpperCase();
  const inherited = typeof (error as {message?:unknown} | null)?.message === 'string' ? (error as {message:string}).message.match(/FW-[A-Z0-9_-]{1,60}-(?:[A-Z0-9]{3,10})-[a-z0-9]+-[a-z0-9]+/)?.[0] : undefined;
  const code = inherited || `FW-${normalizedStage}-${meta.dbCode || meta.kind}-${Date.now().toString(36)}-${(++sequence).toString(36)}`;
  // No raw error object, raw stack/message or arbitrary context: they can include confidential data.
  console.error('[Fieldwork]', { event: 'failure', stage: normalizedStage, reference: code, ...meta,
    ...(debugEnabled() ? { at: new Date().toISOString(), frames: safeStackLocations(error) } : {}) });
  const friendly = meta.kind === 'NETWORK' ? 'Koneksi terputus. Periksa internet dan muat ulang status sebelum mencoba kembali.'
    : meta.kind === 'AUTH' ? 'Sesi masuk berakhir. Silakan masuk kembali.'
    : meta.kind === 'ACCESS' ? 'Akses tidak tersedia. Hubungi Admin untuk memeriksa penugasan atau izin.'
    : fallback;
  return { code, message: `${friendly} (Kode: ${code})` };
}
export function debugStep(stage: string, phase: 'start' | 'success' | 'reconcile' | 'empty', count?: number): void {
  if (!debugEnabled()) return;
  console.info('[Fieldwork]', { event: phase, stage: safeLabel(stage, 'APP'), at: new Date().toISOString(),
    ...(Number.isSafeInteger(count) && count! >= 0 ? { count } : {}) });
}
