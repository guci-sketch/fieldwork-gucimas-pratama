import { create } from 'zustand';

interface OfflineState {
  isOnline: boolean;
  initNetworkListeners: () => () => void;
}

/** Connectivity only: legacy localStorage queue is quarantined, not read or deleted. */
export const useOfflineStore = create<OfflineState>((set) => ({
  isOnline: typeof navigator === 'undefined' || navigator.onLine,
  initNetworkListeners: () => {
    const update = () => set({ isOnline: navigator.onLine });
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  },
}));
