/** Missing evidence is never zero. PostgreSQL numeric strings are supported. */
export function nullableRecordedNumber(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function nullableRecordedBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

/** Same time-only contract as the project form. Do not invent a legacy schedule. */
export function recordedScheduleTime(value: unknown): string {
  if (typeof value !== 'string') return '';
  const m = value.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/);
  return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
}

export type ProjectAnchorVerification = 'CANONICAL' | 'PROVISIONAL' | 'UNKNOWN';

/** Creator role is read from the scoped database profile, never a user-editable token. */
export function creatorAnchorVerification(createdBy: unknown, role: unknown): ProjectAnchorVerification {
  // A real SQL null means there is no technician creator; undefined means missing data.
  if (createdBy === null) return 'CANONICAL';
  if (typeof createdBy !== 'string' || !createdBy.trim()) return 'UNKNOWN';
  if (role === 'TEKNISI_LAPANGAN') return 'PROVISIONAL';
  if (typeof role === 'string' && ['ADMIN','SUPERADMIN','MASTER_SUPER_ADMIN','PIC','TEKNISI_KANTOR'].includes(role)) return 'CANONICAL';
  return 'UNKNOWN';
}
