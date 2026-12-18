import { useCallback, useEffect, useRef, useState } from 'react';
import { gpsFailureKind, gpsHelp, readFreshDeviceLocation, type GpsFailureKind } from '@/shared/utils/deviceGps';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { watchGpsPermissionRecovery } from '@/shared/utils/gpsPermissionRecovery';

/** Optional, explicit GPS read; never blocks non-GPS controls or writes attendance. */
export function useGpsRequest(stage: string, onSuccess: (value: GeolocationPosition) => void) {
  const [status, setStatus] = useState<'idle' | 'checking' | GpsFailureKind>('idle');
  const pending = useRef<AbortController | null>(null);
  const recoveryAllowed = useRef(false);
  const success = useRef(onSuccess);
  success.current = onSuccess;
  const cancel = useCallback(() => {
    recoveryAllowed.current = false;
    pending.current?.abort();
    pending.current = null;
    setStatus('idle');
  }, []);
  useEffect(() => () => { recoveryAllowed.current = false; pending.current?.abort(); pending.current = null; }, []);
  const request = useCallback(() => {
    if (pending.current) return;
    recoveryAllowed.current = false;
    const controller = new AbortController(); pending.current = controller;
    setStatus('checking');
    void readFreshDeviceLocation({ signal: controller.signal }).then(pos => {
      if (controller.signal.aborted || pending.current !== controller) return;
      success.current(pos);
      setStatus('idle');
    }).catch(err => {
      if (controller.signal.aborted || pending.current !== controller) return;
      const kind = gpsFailureKind(err);
      recoveryAllowed.current = kind === 'permission';
      reportFailure(stage + '_' + kind, err, gpsHelp(kind));
      setStatus(kind);
    }).finally(() => { if (pending.current === controller) pending.current = null; });
  }, [stage]);
  // Only watch while permission recovery is actually needed. No unsolicited prompts.
  useEffect(() => {
    if (status === 'permission') return watchGpsPermissionRecovery(() => { if (recoveryAllowed.current) request(); });
  }, [status, request]);

  return { status, request, cancel };
}
