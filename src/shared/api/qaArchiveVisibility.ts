/**
 * RUN-AJ: presentation-only exclusions for verified archived QA fixtures.
 * Never add an authorization policy, mutate report status, or hide source history.
 * Cap IDs before passing them into PostgREST filter syntax.
 */
export const QA_ARCHIVE_VISIBILITY_LIMIT = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function archivedIdFilter(ids: readonly string[]): string | null {
  if (!Array.isArray(ids) || ids.length > QA_ARCHIVE_VISIBILITY_LIMIT ||
    ids.some(id => typeof id !== 'string' || !UUID.test(id))) {
    throw new Error('Daftar arsip QA tidak valid. Muat ulang data.');
  }
  return ids.length ? '(' + [...new Set(ids.map(id => id.toLowerCase()))].join(',') + ')' : null;
}
export function withoutArchivedIds<T extends {not: (column: string, operator: string, value: string) => T}>(
  query: T, ids: readonly string[]
): T {
  const filter = archivedIdFilter(ids);
  return filter ? query.not('id', 'in', filter) : query;
}
