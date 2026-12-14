import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '@/shared/lib/supabase';
import { claimAvailableTask, listClaimableTasks, type ClaimableTask, type ClaimRpc } from './claimTasksApi';
import { getServiceLabel } from './techLiteUtils';

interface Props { isOnline: boolean; onClaimed: () => Promise<boolean> }

/** Discovery and claim are RPC-only: never grants direct access to unassigned reports. */
export function ClaimableTasksPanel({ isOnline, onClaimed }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState<string | null>(null);
  const [tasks, setTasks] = useState<ClaimableTask[] | null>(null);
  const [message, setMessage] = useState('');
  const mounted = useRef(true);
  const busy = useRef(false);
  const rpc: ClaimRpc = (name, args) => supabase.rpc(name, args);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const refresh = async () => {
    if (!isOnline) { setMessage('Hubungkan internet untuk melihat dan mengambil tugas.'); return; }
    setLoading(true);
    setMessage('');
    try {
      const result = await listClaimableTasks(rpc);
      if (mounted.current) setTasks(result);
    } catch (error) {
      if (mounted.current) { setTasks(null); setMessage(error instanceof Error ? error.message : 'Daftar tugas belum tersedia.'); }
    } finally { if (mounted.current) setLoading(false); }
  };

  const takeTask = async (reportId: string) => {
    if (!isOnline) { setMessage('Hubungkan internet untuk mengambil tugas.'); return; }
    if (busy.current) return;
    busy.current = true;
    setClaiming(reportId);
    setMessage('');
    try {
      const claimed = await claimAvailableTask(rpc, reportId);
      if (!mounted.current) return;
      if (!claimed) {
        setMessage('Tugas tidak tersedia lagi. Muat ulang daftar untuk melihat tugas lain.');
        setTasks(previous => previous?.filter(task => task.reportId !== reportId) ?? null);
        return;
      }
      setTasks(previous => previous?.filter(task => task.reportId !== reportId) ?? null);
      // A refresh failure after the server committed must not be reported as a failed claim.
      let refreshed = false;
      try { refreshed = await onClaimed(); } catch { /* show the saved-but-not-refreshed state */ }
      if (mounted.current) setMessage(refreshed ? 'Tugas berhasil diambil dan ditambahkan ke jadwal Anda.' : 'Tugas berhasil diambil. Jadwal belum berhasil dimuat ulang; coba sinkronkan kembali.');
    } catch (error) {
      if (mounted.current) setMessage(error instanceof Error ? error.message : 'Tugas belum dapat diambil.');
    } finally {
      busy.current = false;
      if (mounted.current) setClaiming(null);
    }
  };

  return <section className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3 space-y-3">
    <button type="button" aria-expanded={open} onClick={() => { const next = !open; setOpen(next); if (next) void refresh(); }} className="w-full flex items-center justify-between gap-3 text-left text-sm font-bold text-[var(--tl-text)]">
      <span>Tugas belum ditetapkan</span><span aria-hidden="true">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="space-y-2">
      <p className="text-xs text-[var(--tl-text-variant)]">Tugas siap yang belum memiliki penanggung jawab atau anggota tim dapat diambil di sini. Pastikan Anda siap mengerjakannya.</p>
      <button type="button" disabled={loading || claiming !== null} onClick={() => void refresh()} className="text-xs font-bold text-[var(--tl-primary)] disabled:opacity-50">{loading ? 'Memuat...' : 'Muat ulang tugas tersedia'}</button>
      {message && <p role="status" className="text-xs text-[var(--tl-text-variant)]">{message}</p>}
      {!loading && tasks?.length === 0 && <p className="text-xs text-[var(--tl-text-variant)]">Tidak ada tugas yang bisa diambil saat ini.</p>}
      {tasks?.map(task => <div key={task.reportId} className="rounded-xl bg-[var(--tl-low)] p-3 space-y-1">
        <p className="text-sm font-bold text-[var(--tl-text)]">{task.projectName}</p>
        <p className="text-xs text-[var(--tl-text-variant)]">{task.workDate || 'Tanggal belum tersedia'}{task.serviceType ? ` · ${getServiceLabel(task.serviceType)}` : ''}</p>
        {task.address && <p className="text-xs text-[var(--tl-text-variant)]">{task.address}</p>}
        <button type="button" disabled={!isOnline || claiming !== null} onClick={() => void takeTask(task.reportId)} className="mt-2 min-h-10 px-3 rounded-xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-xs font-bold disabled:opacity-50">{claiming === task.reportId ? 'Mengambil...' : 'Ambil tugas'}</button>
      </div>)}
    </div>}
  </section>;
}
