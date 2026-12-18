import type { DocumentationPhoto, WorkReport } from '@/entities/types';
import { fetchAuthedBlobUrl } from '@/shared/api/client';
import { buildArchivePhotoEntries, formatArchiveDate, prepareRawPhotoArchive, sanitizeArchiveSegment } from './photoArchiveFiles';

export { buildArchivePhotoEntries, type ArchivePhotoEntry } from './photoArchiveFiles';

export interface ArchiveDownloadResult {
  archiveFilename: string;
  totalPhotosArchived: number;
  totalReportsAffected: number;
  freedBytesEstimate: number;
  offloadedFromDb: boolean;
}

/** Mengambil blob foto asli tanpa mengubah bytes atau formatnya. */
async function fetchRawPhotoBlob(photo: DocumentationPhoto): Promise<Blob | null> {
  if (!photo.url) return null;
  let objectUrl: string | null = null;
  try {
    objectUrl = await fetchAuthedBlobUrl(photo.url);
    const res = await fetch(objectUrl);
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Mengunduh arsip foto raw (.zip kompatibel WinRAR / Explorer), dengan ekstensi
 * aktual sesuai bytes file sumber. Ekspor baca-saja; penghapusan ditolak.
 */
export async function downloadRawPhotosArchiveAndOffload(
  reports: WorkReport[],
  options: {
    offloadRawFromDb?: boolean;
    customArchiveLabel?: string;
    isCurrent?: () => boolean;
  } = {}
): Promise<ArchiveDownloadResult> {
  const { offloadRawFromDb = false, customArchiveLabel, isCurrent = () => true } = options;
  if (!isCurrent()) throw new Error('Sesi atau perusahaan aktif berubah.');
  if (offloadRawFromDb) throw new Error('Penghapusan foto saat ekspor dinonaktifkan. Gunakan prosedur backup terverifikasi.');
  const entries = buildArchivePhotoEntries(reports);
  const archive = await prepareRawPhotoArchive(entries, fetchRawPhotoBlob, isCurrent);

  const todayStr = formatArchiveDate(new Date().toISOString());
  const singleReport = reports.length === 1 ? reports[0] : null;
  const labelSegment = customArchiveLabel
    ? sanitizeArchiveSegment(customArchiveLabel, 'Laporan-Kerja')
    : singleReport
    ? `${sanitizeArchiveSegment(singleReport.clientName || singleReport.projectName, 'Laporan')}_${sanitizeArchiveSegment(singleReport.executorName, 'Teknisi')}`
    : `${archive.totalReports}-Laporan-Kunjungan`;
  const archiveFilename = `Arsip_Foto_Raw_${todayStr}_${labelSegment}.zip`;

  // Trigger unduhan hanya setelah semua foto dan manifest berhasil disiapkan.
  if (!isCurrent()) throw new Error('Sesi atau perusahaan aktif berubah.');
  const blobUrl = URL.createObjectURL(archive.blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = archiveFilename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);

  return {
    archiveFilename,
    totalPhotosArchived: archive.totalPhotos,
    totalReportsAffected: archive.totalReports,
    freedBytesEstimate: 0,
    offloadedFromDb: false,
  };
}
