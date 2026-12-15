import { WorkReport } from '@/entities/types';

/**
 * Generates a deterministic, human-readable Work Order code (e.g. "WO-8492")
 * from a UUID or string identifier without altering backend IDs.
 */
export function formatWoCode(id?: string | null): string {
  const raw = String(id || '').trim();
  if (!raw) return 'WO-0000';
  if (/^WO-\d{4,}$/i.test(raw)) return raw.toUpperCase();

  // Extract digits first if present, otherwise derive stable 4-digit code
  const digits = raw.replace(/\D+/g, '');
  if (digits.length >= 4) {
    return `WO-${digits.slice(-4)}`;
  }

  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) % 10000;
  }
  return `WO-${String(Math.abs(hash)).padStart(4, '0')}`;
}

/**
 * Presentation-only reference. Keep the legacy formatter unchanged for old
 * references and exports so the same report always maps to the same digits.
 */
export function formatTaskDisplayCode(id?: string | null): string {
  return `Tugas #${formatWoCode(id).slice(3)}`;
}

/** Find either the current label or its existing reference (including partial queries). */
export function matchesTaskReference(id: string | null | undefined, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return formatTaskDisplayCode(id).toLowerCase().includes(needle) ||
    formatWoCode(id).toLowerCase().includes(needle);
}

export type DayBucket = 'yesterday' | 'today' | 'tomorrow' | 'archive' | 'other';

/** Resolve date-only input without UTC shifting. Invalid dates do not become today's tasks. */
export function taskDateKey(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const input = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [year, month, day] = input.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? input : null;
  }
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Past work before yesterday is archived; tomorrow includes all future dates. */
export function getDayBucket(dateStr?: string | null, referenceDate: Date = new Date()): DayBucket {
  const key = taskDateKey(dateStr);
  if (!key) return 'other';
  const today = taskDateKey(referenceDate.toISOString())!;
  const previous = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - 1);
  const yesterday = taskDateKey(previous.toISOString())!;
  if (key === today) return 'today';
  if (key === yesterday) return 'yesterday';
  if (key < yesterday) return 'archive';
  return 'tomorrow';
}

/** An explicit date searches all tasks, independent of the active day tab. */
export function selectDayItems<T>(buckets: Record<DayBucket | 'all', T[]>, day: DayBucket | 'all', dateFilter = '', getDate?: (item: T) => string | null | undefined): T[] {
  if (dateFilter && getDate) return buckets.all.filter(item => taskDateKey(getDate(item)) === dateFilter);
  return buckets[day];
}

export function isTermiteService(serviceType?: string | null): boolean {
  return serviceType === 'TERMITE_CONTROL';
}

export function getServiceLabel(serviceType?: string | null): string {
  return isTermiteService(serviceType) ? 'Anti Rayap' : 'Pest Control';
}

/**
 * Strictly locks the Technician Worksheet mode to the assigned Work Order service type.
 * Anti Rayap tasks can only use the AR form; Pest Control tasks can only use the PCO form.
 */
export function resolveLockedWorksheetMode(serviceType?: string | null): 'AR' | 'PCO' {
  return isTermiteService(serviceType) ? 'AR' : 'PCO';
}

export const SAMPLE_COMPLETE_REPORT_ID = 'wr-contoh-lengkap-00';

export function isSampleCompleteReport(reportId?: string | null): boolean {
  return reportId === SAMPLE_COMPLETE_REPORT_ID;
}

export function getInitials(name?: string | null): string {
  const clean = String(name || '').trim();
  if (!clean) return 'TK';
  return clean
    .split(/\s+/)
    .map(part => part[0] || '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function formatTimeWib(isoOrTime?: string | null, fallback = '09.00'): string {
  if (!isoOrTime) return `${fallback} WIB`;
  const trimmed = isoOrTime.trim();
  if (/^\d{1,2}[:.]\d{2}/.test(trimmed)) {
    return `${trimmed.slice(0, 5).replace(':', '.')} WIB`;
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return `${fallback} WIB`;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}.${mm} WIB`;
}

export function formatDurationId(
  durationSeconds?: number | null,
  checkInAt?: string | null,
  checkOutAt?: string | null
): string {
  let seconds = typeof durationSeconds === 'number' && durationSeconds > 0 ? durationSeconds : 0;
  if (!seconds && checkInAt && checkOutAt) {
    const start = new Date(checkInAt).getTime();
    const end = new Date(checkOutAt).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
      seconds = Math.floor((end - start) / 1000);
    }
  }
  if (seconds <= 0) return '-';
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours} Jam ${mins} Menit`;
  if (hours > 0) return `${hours} Jam`;
  return `${mins} Menit`;
}

export function extractSeverityFromFindings(findings: Array<{ notes?: string }>): string | null {
  for (const f of findings) {
    const match = String(f.notes || '').match(/Keparahan:\s*([^|\]]+)/i);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return null;
}

export function extractColonyFromFindings(findings: Array<{ notes?: string }>): string | null {
  for (const f of findings) {
    const match = String(f.notes || '').match(/Koloni:\s*([^|\]]+)/i);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return null;
}

export function getTechnicianTeamList(
  report: Pick<WorkReport, 'teamMembers' | 'executorName'>
): Array<{ name: string; role: string }> {
  if (report.teamMembers && report.teamMembers.length > 0) {
    return report.teamMembers.map((m, idx) => ({
      name: m.name,
      role: m.role || (idx === 0 ? 'Teknisi Utama' : 'Anggota Tim'),
    }));
  }
  return [{ name: report.executorName || 'Teknisi Lapangan', role: 'Teknisi Pelaksana' }];
}

/** Show today's ready work first; keep older unfinished work in its date bucket. */
export function selectHomeSchedule<T extends { id: string; status: string; scheduledStartTime?: string | null }>(
  reports: T[], getDate: (report: T) => string | null | undefined, referenceDate: Date = new Date(),
): { primary?: T; upcoming: T[] } {
  const active = reports.filter(r => ['WORKING', 'READY', 'DRAFT'].includes(r.status));
  const eligible = active.filter(r => ['today', 'tomorrow'].includes(getDayBucket(getDate(r), referenceDate)));
  eligible.sort((a, b) => {
    const dateOrder = (taskDateKey(getDate(a)) || '').localeCompare(taskDateKey(getDate(b)) || '');
    return dateOrder || (a.scheduledStartTime || '').localeCompare(b.scheduledStartTime || '') || a.id.localeCompare(b.id);
  });
  const primary = active.find(r => r.status === 'WORKING') || eligible.find(r => getDayBucket(getDate(r), referenceDate) === 'today');
  return { primary, upcoming: eligible.filter(r => r.id !== primary?.id) };
}
