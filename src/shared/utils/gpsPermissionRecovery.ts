import { queryLocationPermission } from './deviceGps';

/** Watch an explicitly failed GPS action. Never trigger a browser prompt on its own. */
export function watchGpsPermissionRecovery(
  retry: () => void,
  options: {
    query?: () => Promise<PermissionStatus | null>;
    page?: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
    win?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  } = {},
) {
  const { query = queryLocationPermission, page = document, win = window } = options;
  let active = true;
  let permission: PermissionStatus | null = null;
  let revision = 0;
  let retried = false;
  const inspect = async (resume: boolean) => {
    const token = ++revision;
    const value = await query();
    if (!active || token !== revision) return;
    permission?.removeEventListener('change', changed);
    permission = value;
    permission?.addEventListener('change', changed);
    // Multiple focus/visibility/change events for one recovery must produce at most one retry.
    if (resume && !retried && page.visibilityState === 'visible' && value?.state === 'granted') {
      retried = true;
      retry();
    }
  };
  const changed = () => { void inspect(true); };
  const resume = () => { if (page.visibilityState === 'visible') void inspect(true); };
  void inspect(false);
  win.addEventListener('focus', resume);
  page.addEventListener('visibilitychange', resume);
  return () => {
    active = false; revision++;
    permission?.removeEventListener('change', changed);
    win.removeEventListener('focus', resume);
    page.removeEventListener('visibilitychange', resume);
  };
}
