import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/shared/lib/supabase';
import { listClaimEvents, type ClaimEvent } from './claimEventsApi';

/** No direct-table fallback: the server RPC must check account, role and tenant. */
export function ClaimEventsPanel({ onOpenReport }: { onOpenReport: (id: string) => void }) {
  const [events, setEvents] = useState<ClaimEvent[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (signal: { alive: boolean }) => {
    try {
      const next = await listClaimEvents((name, args) => supabase.rpc(name, args));
      if (signal.alive) { setEvents(next); setError(''); }
    } catch {
      if (signal.alive) { setEvents([]); setError('Pemberitahuan pengambilan tugas belum tersedia.'); }
    } finally { if (signal.alive) setLoading(false); }
  }, []);
  useEffect(() => {
    const signal = { alive: true };
    void load(signal);
    const interval = window.setInterval(() => { void load(signal); }, 60000);
    return () => { signal.alive = false; window.clearInterval(interval); };
  }, [load]);

  return <section className="clean-card p-4 my-4 space-y-2" aria-label="Pemberitahuan pengambilan tugas">
    <h2 className="font-bold text-sm">Pengambilan tugas oleh teknisi</h2>
    {loading && <p className="text-xs">Memuat pemberitahuan…</p>}
    {error && <p role="status" className="text-xs">{error}</p>}
    {!loading && !error && events.length === 0 && <p className="text-xs">Belum ada pengambilan tugas.</p>}
    {!error && events.map(event => <div key={event.eventId} className="text-xs flex flex-wrap items-center justify-between gap-2">
      <span>Teknisi {event.technicianId.slice(0, 8)} mengambil tugas {event.reportId.slice(0, 8)} · {new Date(event.occurredAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</span>
      <button type="button" onClick={() => onOpenReport(event.reportId)} className="font-semibold underline">Lihat laporan</button>
    </div>)}
  </section>;
}
