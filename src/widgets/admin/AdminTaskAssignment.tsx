import React, { useEffect, useState } from 'react';
import type { WorkReport } from '@/entities/types';
import { supabase } from '@/shared/lib/supabase';
import { teamAfterOwnerChange, validateAssignment, recordedAssignmentLabel } from './assignmentUtils';

type Technician = { id: string; name: string };

/** Admin UI only. The corresponding server-side RLS is still required. */
export function AdminTaskAssignment({ report, companyId, onSaved }: {
  report: WorkReport; companyId: string; onSaved: () => Promise<void>;
}) {
  const [staff, setStaff] = useState<Technician[]>([]);
  const [owner, setOwner] = useState(report.executorId);
  const [teamIds, setTeamIds] = useState<string[]>(() => (report.teamMembers || []).flatMap(m => m.id && !m.isManual ? [m.id] : []));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const editable = ['DRAFT', 'READY', 'WORKING'].includes(report.status);
  const ownerEditable = report.status === 'DRAFT' || report.status === 'READY';

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      const { data, error } = await supabase.from('users').select('id, name')
        .eq('company_id', companyId).eq('role', 'TEKNISI_LAPANGAN').eq('is_active', true).order('name');
      if (!active) return;
      if (error) setMessage('Daftar teknisi tidak dapat dimuat.');
      else setStaff((data || []).map(u => ({ id: String(u.id), name: String(u.name || 'Teknisi') })));
      setLoading(false);
    })();
    return () => { active = false; };
  }, [companyId]);

  const save = async () => {
    const validationError = validateAssignment(owner, teamIds, staff.map(t => t.id));
    if (validationError) {
      setMessage(validationError);
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const namesById = new Map(staff.map(t => [t.id, t.name]));
      const selected = [...new Set(teamIds)].filter(id => id !== owner && namesById.has(id));
      const manual = (report.teamMembers || []).filter(m => !m.id || m.isManual);
      const teamMembers = [{ id: owner, name: namesById.get(owner)!, role: 'Ketua Tim', isManual: false },
        ...selected.map(id => ({ id, name: namesById.get(id)!, isManual: false })), ...manual];
      const { data, error } = await supabase.from('work_reports').update({ executor_id: owner, team_members: teamMembers })
        .eq('id', report.id).eq('company_id', companyId).eq('updated_at', report.updatedAt).select('id').maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error('Laporan berubah atau tidak dapat diakses. Muat ulang dan coba lagi.');
      try {
        await onSaved();
        setMessage('Penugasan berhasil disimpan.');
      } catch {
        setMessage('Penugasan tersimpan, tetapi tampilan belum dapat dimuat ulang. Muat ulang sebelum mengedit lagi.');
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Penugasan belum tersimpan.');
    } finally { setSaving(false); }
  };

  const ownerInRoster = staff.some(t => t.id === owner);
  const formerMembers = (report.teamMembers || []).filter(m => m.id && !m.isManual && !staff.some(t => t.id === m.id));
  return <section className="col-span-2 sm:col-span-4 pt-2 border-t border-[var(--border-subtle)] space-y-2">
    <h4 className="text-xs font-bold text-[var(--text-secondary)]">PENUGASAN TEKNISI</h4>
    {!editable && <p className="text-xs text-[var(--text-muted)]">Laporan selesai tidak dapat diubah dari sini.</p>}
    <label className="block text-xs">Penanggung jawab
      <select value={owner} onChange={e => {
        const nextOwner = e.target.value;
        setTeamIds(ids => teamAfterOwnerChange(ids, owner, nextOwner));
        setOwner(nextOwner);
      }}
        disabled={loading || saving || !ownerEditable} className="mt-1 w-full min-h-11 p-2 border rounded-lg bg-[var(--bg-card)]">
        <option value="">{ownerEditable ? 'Pilih teknisi aktif' : 'Belum ditetapkan'}</option>
        {owner && !ownerInRoster && <option value={owner} disabled>{recordedAssignmentLabel(owner, report.executorId, report.executorName, loading)}</option>}
        {staff.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </label>
    <p className="text-xs text-[var(--text-muted)]">Anggota tim yang memiliki akun dapat mengakses tugas. Nama manual hanya untuk dokumentasi.</p>
    <div className="flex flex-wrap gap-3">
      {[...staff, ...formerMembers.map(m => ({ id: m.id!, name: `${m.name} (tidak aktif)` }))].filter(t => t.id !== owner).map(t =>
        <label key={t.id} className="text-xs flex items-center gap-1">
          <input type="checkbox" checked={teamIds.includes(t.id)} disabled={loading || saving || !editable || (!staff.some(s => s.id === t.id) && !teamIds.includes(t.id))}
            onChange={e => setTeamIds(ids => e.target.checked ? [...ids, t.id] : ids.filter(id => id !== t.id))} />{t.name}
        </label>)}
    </div>
    {(report.teamMembers || []).some(m => !m.id || m.isManual) && <p className="text-xs text-[var(--text-muted)]">Nama manual yang sudah ada tetap disimpan sebagai dokumentasi.</p>}
    {message && <p role="status" className="text-xs">{message}</p>}
    {editable && <button type="button" disabled={loading || saving} onClick={() => void save()} className="min-h-11 px-3 py-2 rounded-lg bg-[var(--accent)] text-white text-xs font-bold disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan Penugasan'}</button>}
  </section>;
}
