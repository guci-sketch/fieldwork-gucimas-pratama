/** Only an authorized report-detail view needs the review. The DB RPC is the authority. */
export const canRequestPicFeedback = (role: string): boolean =>
  ['ADMIN', 'SUPERADMIN', 'MASTER_SUPER_ADMIN'].includes(role);

type PicReadDeps = {
  ensureActor: () => void;
  read: () => PromiseLike<{ data: unknown; error: unknown }>;
};

export async function loadScopedPicFeedback(role: string, deps: PicReadDeps): Promise<string | null> {
  deps.ensureActor();
  if (!canRequestPicFeedback(role)) return null;
  const result = await deps.read();
  deps.ensureActor();
  if (result.error) throw result.error;
  if (result.data === null) return null; // authoritative no review, including legacy
  if (typeof result.data !== 'string') throw new Error('Invalid PIC feedback response');
  return result.data;
}
