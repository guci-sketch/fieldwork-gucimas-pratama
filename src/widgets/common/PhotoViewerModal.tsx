import React, { useEffect, useRef, useState } from 'react';
import { DocumentationPhoto } from '@/entities/types';
import { X, MapPin, Calendar, User, ShieldCheck, AlertTriangle, Download, Loader2 } from 'lucide-react';
import { formatWIBDate } from '@/shared/utils/watermark';
import { fetchAuthedBlobUrl } from '@/shared/api/client';
import { ManagedModal } from '@/shared/ui/ManagedModal';
import { AuthedImage } from './AuthedImage';
import { useTechnicianGpsGateBlocked } from '@/app/providers/technicianGpsGateContext';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { photoLocationPresentation } from '@/shared/utils/photoLocationPresentation';
import { parseRecordedInstant } from '@/shared/utils/pdfReportHelpers';

interface PhotoViewerModalProps {
  photo: DocumentationPhoto | null;
  /** Optional stage/ordinal shared with the Admin report thumbnail and PDF. */
  stageLabel?: string;
  onClose: () => void;
}

export const PhotoViewerModal: React.FC<PhotoViewerModalProps> = ({ photo, stageLabel, onClose }) => {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const downloadSequence = useRef(0);
  const downloadLock = useRef(false);
  const blocked = useTechnicianGpsGateBlocked();
  useEffect(() => {
    setDownloadError(''); setDownloading(false); downloadLock.current = false;
    return () => { ++downloadSequence.current; downloadLock.current = false; };
  }, [photo?.id, blocked]);
  useEffect(() => { if (blocked && photo) onClose(); }, [blocked, photo, onClose]);
  if (!photo || blocked) return null;

  const recordedAt = stageLabel ? parseRecordedInstant(photo.capturedAt) : new Date(photo.capturedAt);
  const validTime = Boolean(photo.capturedAt) && recordedAt !== null && Number.isFinite(recordedAt.getTime());
  const { dateStr, timeStr } = validTime && recordedAt ? formatWIBDate(recordedAt) : { dateStr: 'Waktu belum tercatat', timeStr: '' };
  const location = photoLocationPresentation(photo);
  const fromGallery = photo.photoType === 'PROGRESS' && photo.metadata.source === 'GALLERY';

  const handleDownload = async () => {
    if (downloadLock.current) return;
    downloadLock.current = true;
    const sequence = ++downloadSequence.current;
    setDownloading(true);
    setDownloadError('');
    let url: string | undefined;
    try {
      url = await fetchAuthedBlobUrl(photo.url);
      if (sequence !== downloadSequence.current) return;
      const a = document.createElement('a');
      a.href = url;
      a.download = `FIELDWORK_${(photo.metadata.projectName || 'evidence').replace(/\s+/g, '_')}_${photo.photoType}_${Date.now()}.jpg`;
      a.click();
    } catch (err) {
      if (sequence === downloadSequence.current) setDownloadError(reportFailure('PHOTO_DOWNLOAD', err, 'Foto belum dapat diunduh. Periksa koneksi lalu coba lagi.').message);
    } finally {
      if (url) {
        const objectUrl = url;
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
      if (sequence === downloadSequence.current) {
        downloadLock.current = false;
        setDownloading(false);
      }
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
              {stageLabel ?? (fromGallery ? 'Foto galeri' : photo.photoType.replace('_', ' '))}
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
          {downloadError && <p role="alert" className="bg-red-950 text-red-100 px-4 py-3 text-sm">{downloadError}</p>}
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
                    {location.coordinates}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className={`inline-flex items-center text-[11px] font-semibold ${location.kind === 'inside' ? 'text-emerald-400' : location.kind === 'outside' ? 'text-red-400' : 'text-amber-200'}`}>
                      {location.kind === 'inside' ? <ShieldCheck size={12} className="mr-0.5" aria-hidden="true" /> : <AlertTriangle size={12} className="mr-0.5" aria-hidden="true" />}
                      {location.label}
                    </span>
                    {location.distance && <span className="text-slate-300 text-[11px]">{location.distance}</span>}
                    {location.accuracy && <span className="text-slate-300 text-[11px]">{location.accuracy}</span>}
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
