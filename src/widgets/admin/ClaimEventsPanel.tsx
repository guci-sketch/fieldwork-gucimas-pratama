import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/shared/lib/supabase';
import { listClaimEvents, type ClaimEvent } from './claimEventsApi';

type EventView = ClaimEvent & { technicianName?: string; projectName?: string };

/** Event history is exclusively read through the tenant-authorized RPC.
 * Optional names come from separately tenant-scoped, RLS-protected lookups.
 * A missing name does not mean a missing claim and must never hide the event.
 */
export function ClaimEventsPanel({ companyId, onOpenReport }: { companyId: string; onOpenReport: (id: string) => void }) {
  const [events, setEvents] = useState<EventView[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const requestRef = useRef(0);
  const signalRef = useRef<{alive: boolean} | null>(null);
  const load = useCallback(async (signal: { alive: boolean }) => {
    const request = ++requestRef.current;
    const current = () => signal.alive && requestRef.current === request;
    try {
      if (!companyId) throw new Error('Perusahaan aktif belum tersedia.');
      const next = await listClaimEvents((name, args) => supabase.rpc(name, args));
      if (!current()) return;
      let views: EventView[] = next;
      if (next.length) {
        try {
          const [technicians, reports] = await Promise.all([
            supabase.from('users').select('id,name').eq('company_id', companyId)
              .in('id', [...new Set(next.map(e => e.technicianId))]),
            supabase.from('work_reports').select('id,projects(project_name)').eq('company_id', companyId)
              .in('id', [...new Set(next.map(e => e.reportId))]),
          ]);
          const names = new Map<string,string>((technicians.error ? [] : technicians.data ?? []).map(row => [row.id, row.name]));
          const projects = new Map<string,string>();
          for (const row of reports.error ? [] : reports.data ?? []) {
            const relation = row.projects as unknown;
            const project = Array.isArray(relation) ? relation[0] : relation;
            if (project && typeof project === 'object' && 'project_name' in project &&
                typeof project.project_name === 'string') projects.set(row.id, project.project_name);
          }
          views = next.map(e => ({ ...e, technicianName: names.get(e.technicianId), projectName: projects.get(e.reportId) }));
        } catch { /* The authorized event remains visible if enrichment fails. */ }
      }
      if (current()) { setEvents(views); setError(''); }
    } catch {
      if (current()) { setError('Pemberitahuan pengambilan tugas belum tersedia. Coba muat ulang.'); }
    } finally { if (current()) setLoading(false); }
  }, [companyId]);
  useEffect(() => {
    const signal = { alive: true };
    signalRef.current = signal;
    setEvents([]);
    setError('');
    setLoading(true);
    void load(signal);
    const interval = window.setInterval(() => { void load(signal); }, 60000);
    return () => { signal.alive = false; window.clearInterval(interval); };
  }, [load]);

  return <section className="clean-card p-4 my-4 space-y-3" aria-label="Pemberitahuan pengambilan tugas">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-bold text-sm">Pengambilan tugas oleh teknisi</h2>
      <button type="button" disabled={loading} className="text-xs font-semibold underline disabled:opacity-50"
        onClick={() => { const signal = signalRef.current; if (signal?.alive) { setLoading(true); void load(signal); } }}>
        Muat ulang
      </button>
    </div>
    {loading && <p className="text-xs" role="status">Memuat pemberitahuan…</p>}
    {error && <p role="status" className="text-xs">{error} {events.length > 0 && 'Menampilkan data terakhir yang berhasil dimuat.'}</p>}
    {!loading && !error && events.length === 0 && <p className="text-xs">Belum ada pengambilan tugas.</p>}
    {events.map(event => <div key={event.eventId} className="text-xs flex flex-wrap items-center justify-between gap-2">
      <div className="space-y-1">
        <p className="font-semibold">{event.projectName || <span title={event.reportId}>ID laporan {event.reportId.slice(0, 8)}…</span>}</p>
        <p>{event.technicianName || <span title={event.technicianId}>ID teknisi {event.technicianId.slice(0, 8)}…</span>} mengambil tugas · {new Date(event.occurredAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
      </div>
      <button type="button" onClick={() => onOpenReport(event.reportId)} className="font-semibold underline">Lihat laporan</button>
    </div>)}
  </section>;
}
