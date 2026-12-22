import type { SupabaseClient } from '@supabase/supabase-js';

export type AccountWorkPreflight = 'CLEAR' | 'OPEN' | 'UNKNOWN';
/** Advisory only. No writes, no substitute for a clone-tested transactional guard.
 * Manual entries matching an account ID are conservatively included for Admin review. */
export async function checkOpenAccountResponsibilities(client: SupabaseClient, companyId: string, userId: string): Promise<AccountWorkPreflight> {
  try {
    const base = () => client.from('work_reports').select('id', { count: 'exact', head: true })
      .eq('company_id', companyId).is('check_out_at', null).in('status', ['DRAFT','READY','WORKING','FLAGGED']);
    const [lead, linked] = await Promise.all([
      base().eq('executor_id', userId),
      base().contains('team_members', [{id: userId}]),
    ]);
    if (lead.error || linked.error || lead.count == null || linked.count == null) return 'UNKNOWN';
    return lead.count > 0 || linked.count > 0 ? 'OPEN' : 'CLEAR';
  } catch { return 'UNKNOWN'; }
}
