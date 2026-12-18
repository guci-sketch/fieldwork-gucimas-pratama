import React, { useState } from 'react';
import { DocumentationPhoto } from '@/entities/types';
import { X, MapPin, Calendar, User, ShieldCheck, AlertTriangle, Download, Loader2 } from 'lucide-react';
import { formatWIBDate } from '@/shared/utils/watermark';
import { fetchAuthedBlobUrl } from '@/shared/api/client';
import { ManagedModal } from '@/shared/ui/ManagedModal';
import { AuthedImage } from './AuthedImage';

interface PhotoViewerModalProps {
  photo: DocumentationPhoto | null;
  onClose: () => void;
}

export const PhotoViewerModal: React.FC<PhotoViewerModalProps> = ({ photo, onClose }) => {
  const [downloading, setDownloading] = useState(false);
  if (!photo) return null;

  const { dateStr, timeStr } = formatWIBDate(new Date(photo.capturedAt));
  const isWithin = photo.isWithinRadius;
  const fromGallery = photo.photoType === 'PROGRESS' && photo.metadata.source === 'GALLERY';

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const url = await fetchAuthedBlobUrl(photo.url);
      const a = document.createElement('a');
      a.href = url;
      a.download = `FIELDWORK_${(photo.metadata.projectName || 'evidence').replace(/\s+/g, '_')}_${photo.photoType}_${Date.now()}.jpg`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ManagedModal
      title="Penampil Foto Dokumentasi"
      onClose={onClose}
      backdropClassName="bg-slate-950/85"
      panelClassName="max-w-4xl flex flex-col bg-slate-900 border border-slate-700 rounded-xl overflow-hidden shadow-2xl text-slate-100"
    >
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-slate-800 bg-slate-900 shrink-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            <span
              className={`text-xs px-2.5 py-1 rounded font-bold uppercase shrink-0 ${
                photo.photoType === 'CHECK_IN'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : photo.photoType === 'CHECK_OUT'
                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              }`}
            >
              {fromGallery ? 'Foto galeri' : photo.photoType.replace('_', ' ')}
            </span>
            <h3 className="text-sm font-semibold text-white max-w-full min-w-0 truncate" title={photo.metadata.projectName}>{photo.metadata.projectName}</h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || !!photo.purgedAt || !photo.url}
              aria-label="Unduh foto dokumentasi"
              title="Unduh foto dokumentasi"
              className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-200 hover:text-white hover:bg-slate-700 transition-colors disabled:opacity-50"
            >
              {downloading ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
            </button>
            <button
              type="button"
              data-dialog-initial-focus=""
              aria-label="Tutup penampil foto"
              onClick={onClose}
              className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-200 hover:text-white hover:bg-slate-700 transition-colors"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="min-h-0 overflow-y-auto overflow-x-hidden">
          <div className="relative h-[clamp(10rem,48dvh,28rem)] sm:h-[clamp(12rem,50dvh,36rem)] bg-black flex items-center justify-center p-2">
            <AuthedImage path={photo.url} alt="Dokumentasi Pekerjaan Lapangan" purged={!!photo.purgedAt} className="max-h-full max-w-full object-contain rounded shadow-lg" />
          </div>

          <div className="p-3 sm:p-4 bg-slate-900 border-t border-slate-800 text-xs sm:text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex items-start gap-2 bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
                <Calendar size={16} className="text-slate-300 shrink-0 mt-0.5" />
                <div className="min-w-0 break-words">
                  <span className="block text-slate-300 text-[11px] font-medium">{fromGallery ? 'WAKTU UNGGAH (WIB)' : 'WAKTU TERCATAT (WIB)'}</span>
                  <span className="font-semibold text-slate-200">{dateStr}</span>
                  <span className="block font-mono text-slate-300 text-xs">{timeStr}</span>
                </div>
              </div>

              <div className="flex items-start gap-2 bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
                <MapPin size={16} className="text-slate-300 shrink-0 mt-0.5" />
                <div className="min-w-0 break-words">
                  <span className="block text-slate-300 text-[11px] font-medium">{fromGallery ? 'LOKASI SAAT UNGGAH' : 'KOORDINAT & JARAK'}</span>
                  <span className="font-mono font-semibold text-slate-200 break-all">
                    {photo.latitude.toFixed(6)}, {photo.longitude.toFixed(6)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    {isWithin ? (
                      <span className="inline-flex items-center text-[11px] font-semibold text-emerald-400">
                        <ShieldCheck size={12} className="mr-0.5" /> Valid ({photo.distanceToProject}m)
                      </span>
                    ) : (
                      <span className="inline-flex items-center text-[11px] font-semibold text-red-400">
                        <AlertTriangle size={12} className="mr-0.5" /> Di luar radius ({photo.distanceToProject}m)
                      </span>
                    )}
                    <span className="text-slate-300 text-[11px]">• ±{Math.round(photo.accuracy)}m</span>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
                <User size={16} className="text-slate-300 shrink-0 mt-0.5" />
                <div className="min-w-0 break-words">
                  <span className="block text-slate-300 text-[11px] font-medium">PELAKSANA LAPANGAN</span>
                  <span className="font-semibold text-sky-400">{photo.metadata.executorName}</span>
                  <span className="block text-[10px] text-slate-300 font-mono mt-0.5">ID: {photo.id.substring(0, 16)}...</span>
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-300 pt-2 border-t border-slate-800/80">
              <span>{fromGallery ? 'Foto berasal dari galeri; waktu dan lokasi menunjukkan saat unggah. Asal foto tidak diverifikasi.' : 'Waktu dan lokasi ditampilkan sesuai data yang tercatat pada foto.'}</span>
            </div>
          </div>
        </div>
    </ManagedModal>
  );
};
