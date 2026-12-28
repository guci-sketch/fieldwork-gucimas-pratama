/** RUN-AH web request binding. No browser-provided value attests the physical GPS.
 * The server independently binds/consumes challenges in its attendance transaction. */
export type ChallengeAction = 'CHECK_IN' | 'CHECK_OUT';
type ChallengeError = { code?: string; message?: string };
export type AttendanceChallengeRpc = (args: {
  p_report_id: string;
  p_action: ChallengeAction;
  p_payload_sha256: string;
}) => PromiseLike<{ data: unknown; error: ChallengeError | null }>;

const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const CHALLENGE_RPC = '(?:"?public"?\\.)?"?fieldwork_ah_issue_challenge"?\\([^\\r\\n]*\\)';
const MISSING_POSTGREST = new RegExp(`^Could not find the function ${CHALLENGE_RPC} in the schema cache\\.?$`, 'i');
const MISSING_POSTGRES = new RegExp(`^function ${CHALLENGE_RPC} does not exist\\.?$`, 'i');

/** Compatibility only for the specific uninstalled RPC, never auth, permission,
 * network, app/SQL errors, or a different undefined function inside the RPC. */
export function isMissingAttendanceChallenge(error: ChallengeError): boolean {
  const message = error.message ?? '';
  return (error.code === 'PGRST202' && MISSING_POSTGREST.test(message)) ||
    (error.code === '42883' && MISSING_POSTGRES.test(message));
}

/** Stable lower-case hexadecimal SHA-256 of the exact UTF-8 serialized payload. */
export async function hashAttendancePayload(serialized: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto tidak tersedia.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** No mutation has been attempted if preparation fails. Avoid retaining or passing
 * raw error messages, challenge identifiers, hash or evidence into diagnostics. */
export class AttendanceChallengeUnavailableError extends Error {
  constructor() {
    super('Pemeriksaan keamanan presensi belum tersedia. Periksa koneksi, ambil bukti baru, atau hubungi Admin. Draf laporan tidak dihapus.');
    this.name = 'AttendanceChallengeUnavailableError';
  }
}

export async function prepareAttendancePayload(
  reportId: string, action: ChallengeAction, evidence: Record<string, unknown>,
  challenge?: AttendanceChallengeRpc, ensureActor: () => void = () => undefined,
): Promise<Record<string, unknown>> {
  if (!challenge) return evidence;
  // Serialize once, before asynchronous hashing/issuance. No later reading of
  // the caller's mutable evidence can change what we submit under this digest.
  let serialized: string;
  let hash: string;
  try {
    serialized = JSON.stringify(evidence);
    hash = await hashAttendancePayload(serialized);
  } catch {
    throw new AttendanceChallengeUnavailableError();
  }
  ensureActor();
  let receipt: Awaited<ReturnType<AttendanceChallengeRpc>>;
  try {
    receipt = await challenge({ p_report_id: reportId, p_action: action, p_payload_sha256: hash });
  } catch {
    throw new AttendanceChallengeUnavailableError();
  }
  ensureActor();
  if (!receipt || typeof receipt !== 'object') throw new AttendanceChallengeUnavailableError();
  if (receipt.error) {
    if (isMissingAttendanceChallenge(receipt.error)) return JSON.parse(serialized);
    throw new AttendanceChallengeUnavailableError();
  }
  if (!receipt.data || typeof receipt.data !== 'object' || Array.isArray(receipt.data)) {
    throw new AttendanceChallengeUnavailableError();
  }
  const result = receipt.data as Record<string, unknown>;
  if (result.mode === 'OFF' && result.challengeId == null) return JSON.parse(serialized);
  if ((result.mode === 'OBSERVE' || result.mode === 'REVIEW') &&
      typeof result.challengeId === 'string' && UUID.test(result.challengeId)) {
    return { ahChallengeId: result.challengeId, ahPayload: serialized };
  }
  throw new AttendanceChallengeUnavailableError();
}
