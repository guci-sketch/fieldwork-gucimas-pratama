import { useEffect } from 'react';
import { useOfflineStore } from '../../store/offlineStore';
import { WifiOff } from 'lucide-react';

export function OfflineStatusBar() {
  const { isOnline, initNetworkListeners } = useOfflineStore();
  useEffect(() => initNetworkListeners(), [initNetworkListeners]);
  if (isOnline) return null;
  return (
    <div role="status" className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-sm">
      <div className="rounded-xl p-3 shadow-lg border border-slate-800 bg-slate-900 text-slate-200 text-xs flex items-center gap-3">
        <WifiOff size={18} className="text-amber-400 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-medium">Koneksi terputus</p>
          <p className="text-slate-300">Presensi, foto dan pengiriman laporan memerlukan internet. Draf formulir lokal belum terkirim.</p>
        </div>
      </div>
    </div>
  );
}
