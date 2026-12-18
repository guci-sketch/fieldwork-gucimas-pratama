import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { MapPin, RefreshCw, LogOut } from 'lucide-react';
import { gpsFailureKind, gpsHelp, queryLocationPermission, readFreshDeviceLocation, type GpsFailureKind } from '@/shared/utils/deviceGps';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';

type GateState = 'checking' | 'prompt' | 'ready' | GpsFailureKind;

/** Entry gate is UX enforcement, not an authorization or GPS authenticity boundary.
 * Keep an admitted worksheet mounted if permissions change so the in-tab handoff survives.
 */
export function TechnicianGpsGate({ children, onLogout }: { children: ReactNode; onLogout: () => Promise<void> }) {
  const [state, setState] = useState<GateState>('checking');
  const [admitted, setAdmitted] = useState(false);
  const [error, setError] = useState('');
  const stateRef = useRef<GateState>('checking');
  const request = useRef<AbortController | null>(null);
  const alive = useRef(false);
  const permission = useRef<PermissionStatus | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const logoutButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const update = useCallback((next: GateState) => { stateRef.current = next; setState(next); }, []);
  const verify = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    update('checking'); setError('');
    try {
      // Called from the user's button for prompt/unknown browsers, so Chrome can request permission.
      await readFreshDeviceLocation({ signal: controller.signal });
      if (!alive.current || controller.signal.aborted) return;
      setAdmitted(true); update('ready');
    } catch (err) {
      if (!alive.current || controller.signal.aborted) return;
      const kind = gpsFailureKind(err); update(kind);
      setError(reportFailure('GPS_ENTRY_'+kind, err, gpsHelp(kind)).message);
    } finally { if (request.current === controller) request.current = null; }
  }, [update]);

  useEffect(() => {
    alive.current = true;
    let sequence = 0;
    const block = (kind: GateState) => { request.current?.abort(); request.current = null; setError(''); update(kind); };
    const onPermissionChange = () => { void inspect(); };
    const inspect = async (initial = false) => {
      const token = ++sequence;
      const status = await queryLocationPermission();
      if (!alive.current || token !== sequence) return;
      if (permission.current) permission.current.removeEventListener('change', onPermissionChange);
      permission.current = status;
      if (status) status.addEventListener('change', onPermissionChange);
      if (status?.state === 'denied') { block('permission'); return; }
      // Do not interrupt the browser's own permission prompt while a probe is ongoing.
      if (request.current) return;
      if (status?.state === 'granted') {
        if (stateRef.current !== 'ready') void verify();
        return;
      }
      if (status?.state === 'prompt') { block('prompt'); return; }
      // Unsupported Permissions API: validate via actual geolocation on entry and resume.
      if (initial) { block('prompt'); return; }
      if (stateRef.current === 'ready') void verify();
      else if (stateRef.current === 'permission') block('prompt');
    };
    const resume = () => { if (document.visibilityState === 'visible') void inspect(); };
    void inspect(true);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      alive.current = false; sequence++; request.current?.abort(); request.current = null;
      if (permission.current) permission.current.removeEventListener('change', onPermissionChange);
      permission.current = null;
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [update, verify]);

  useEffect(() => { if (state !== 'ready') (button.current?.disabled ? logoutButton.current : button.current)?.focus(); }, [state]);
  const blocked = state !== 'ready';
  return <>
    {admitted && <div inert={blocked}>{children}</div>}
    {blocked && <section ref={dialog} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); }
      if (event.key !== 'Tab') return;
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || []);
      const first = controls[0], last = controls[controls.length - 1];
      if (!first) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }} role="dialog" aria-modal="true" aria-labelledby="gps-gate-title" className="fixed inset-0 z-[10000] overflow-y-auto bg-[var(--bg-primary)] text-[var(--text-primary)] grid place-items-center p-5">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-[var(--border-subtle)] p-6 bg-[var(--bg-primary)] shadow-lg">
        <MapPin size={32} className="text-[#1A5C38]" aria-hidden="true"/>
        <h1 id="gps-gate-title" className="text-xl font-bold">{state === 'checking' ? 'Memeriksa lokasi' : 'Izinkan Akses Lokasi'}</h1>
        <p role="status" className="text-sm leading-relaxed">{state === 'checking' ? 'Memastikan izin lokasi dan membaca GPS perangkat.' : state === 'prompt' ? 'Akses lokasi diperlukan untuk tugas lapangan. Izinkan lokasi situs untuk melanjutkan.' : error || gpsHelp(state)}</p>
        {state !== 'checking' && <p className="text-xs leading-relaxed">Setelah mengubah izin di pengaturan browser atau HP, kembali ke halaman ini dan tekan Coba Lagi. Jika sedang mengisi laporan, jangan muat ulang halaman.</p>}
        <button ref={button} type="button" disabled={state === 'checking'} onClick={() => void verify()} className="w-full min-h-12 rounded-xl bg-[#1A5C38] text-white font-semibold disabled:opacity-60 flex items-center justify-center gap-2"><RefreshCw size={18} aria-hidden="true"/>{state === 'checking' ? 'Memeriksa GPS...' : state === 'prompt' ? 'Izinkan GPS' : 'Coba Lagi'}</button>
        <button ref={logoutButton} type="button" onClick={() => void onLogout().catch(err => setError(reportFailure('GPS_LOGOUT',err,'Belum dapat keluar akun. Coba lagi.').message))} className="w-full min-h-12 rounded-xl border border-[var(--border-subtle)] flex items-center justify-center gap-2"><LogOut size={18} aria-hidden="true"/>Keluar akun</button>
      </div>
    </section>}
  </>;
}
