import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { GpsPermissionRecoveryAlert } from '@/shared/ui/GpsPermissionRecoveryAlert';
import { gpsFailureKind, gpsHelp, queryLocationPermission, readFreshDeviceLocation, type GpsFailureKind } from '@/shared/utils/deviceGps';
import { TechnicianGpsGateBlockedContext } from "./technicianGpsGateContext";
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';

type GateState = 'checking' | 'prompt' | 'ready' | GpsFailureKind;

/** Entry gate is UX enforcement, not an authorization or GPS authenticity boundary.
 * Keep an admitted worksheet mounted if permissions change so the in-tab handoff survives.
 */
export function TechnicianGpsGate({ children, onLogout }: { children: ReactNode; onLogout: () => Promise<void> }) {
  const [state, setState] = useState<GateState>('checking');
  const [admitted, setAdmitted] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const stateRef = useRef<GateState>('checking');
  const request = useRef<AbortController | null>(null);
  const alive = useRef(false);
  const permission = useRef<PermissionStatus | null>(null);
  const logoutButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const update = useCallback((next: GateState) => { stateRef.current = next; setState(next); }, []);
  const verify = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    update('checking'); setLogoutError('');
    try {
      // Called from the user's button for prompt/unknown browsers, so Chrome can request permission.
      await readFreshDeviceLocation({ signal: controller.signal });
      if (!alive.current || controller.signal.aborted) return;
      setAdmitted(true); update('ready');
    } catch (err) {
      if (!alive.current || controller.signal.aborted) return;
      const kind = gpsFailureKind(err); update(kind);
      reportFailure('GPS_ENTRY_'+kind, err, gpsHelp(kind));
    } finally { if (request.current === controller) request.current = null; }
  }, [update]);

  useEffect(() => {
    alive.current = true;
    let sequence = 0;
    const block = (kind: GateState) => { request.current?.abort(); request.current = null; update(kind); };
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

  const blocked = state !== 'ready';
  useEffect(() => {
    if (!blocked) return;
    const focusGate = () => (dialog.current?.querySelector<HTMLButtonElement>('[data-testid="gps-recovery-action"]:not(:disabled)') || logoutButton.current)?.focus({ preventScroll: true });
    focusGate();
    // A portalled dialog may restore focus during its close cleanup. Keep focus in
    // this recovery screen while blocked, including programmatic focus.
    const guard = (event: FocusEvent) => {
      if (dialog.current && !dialog.current.contains(event.target as Node)) focusGate();
    };
    document.addEventListener('focusin', guard);
    const frame = requestAnimationFrame(focusGate);
    return () => { document.removeEventListener('focusin', guard); cancelAnimationFrame(frame); };
  }, [blocked, state]);
  return <>
    {admitted && <TechnicianGpsGateBlockedContext.Provider value={blocked}><div inert={blocked}>{children}</div></TechnicianGpsGateBlockedContext.Provider>}
    {blocked && <section ref={dialog} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); }
      if (event.key !== 'Tab') return;
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || []);
      const first = controls[0], last = controls[controls.length - 1];
      if (!first) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }} role="dialog" aria-modal="true" aria-labelledby="gps-gate-title" className="fixed inset-0 z-[10000] overflow-y-auto bg-[var(--bg-primary)] text-[var(--text-primary)] grid place-items-center p-5">
      <div className="w-full max-w-sm space-y-3">
        <GpsPermissionRecoveryAlert status={state} titleId="gps-gate-title" onRetry={() => void verify()} />
        {logoutError && <p role="alert" className="text-sm text-red-600">{logoutError}</p>}
        <button ref={logoutButton} type="button" onClick={() => void onLogout().catch(err => setLogoutError(reportFailure('GPS_LOGOUT',err,'Belum dapat keluar akun. Coba lagi.').message))} className="w-full min-h-12 rounded-xl border border-[var(--border-subtle)] flex items-center justify-center gap-2"><LogOut size={18} aria-hidden="true"/>Keluar akun</button>
      </div>
    </section>}
  </>;
}
