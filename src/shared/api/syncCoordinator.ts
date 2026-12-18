/** Coalesce concurrent syncs and only throttle after a successful run, per identity. */
export function createSyncCoordinator(ttlMs: number, clock = () => Date.now()) {
  const completed = new Map<string, number>();
  const inFlight = new Map<string, Promise<void>>();
  return async (key: string, force: boolean, work: () => Promise<void>): Promise<void> => {
    const running = inFlight.get(key);
    if (running) return running;
    const last = completed.get(key);
    if (!force && last !== undefined && clock() - last < ttlMs) return;
    const run = Promise.resolve().then(work).then(() => { completed.set(key, clock()); });
    inFlight.set(key, run);
    try { await run; } finally { inFlight.delete(key); }
  };
}
