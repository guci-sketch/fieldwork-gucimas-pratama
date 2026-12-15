import type { DocumentationPhoto, WorkReport } from '@/entities/types';
import { fetchAuthedBlobUrl } from '@/shared/api/client';
import { createZipArchiveBlob, type ZipFileRecord } from './zipArchive';


export interface ArchivePhotoEntry {
  reportId: string;
  reportTitle: string;
  clientName: string;
  executorName: string;
  dateStr: string;
  photo: DocumentationPhoto;
  filename: string;
}

export interface ArchiveDownloadResult {
  archiveFilename: string;
  totalPhotosArchived: number;
  totalReportsAffected: number;
  freedBytesEstimate: number;
  offloadedFromDb: boolean;
}

/**
 * Membersihkan teks menjadi segmen nama file yang rapi dan aman untuk WinRAR / Windows / macOS.
 */
function sanitizeSegment(input: string, fallback: string): string {
  const cleaned = (input || '')
    .trim()
    .replace(/[^\p{L}\p{N}\s-]+/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned.slice(0, 48) || fallback;
}

function formatPhotoStageLabel(photo: DocumentationPhoto): string {
  if (photo.photoType === 'CHECK_IN') return 'CHECK-IN';
  if (photo.photoType === 'CHECK_OUT') return 'CHECK-OUT';
  const stage = photo.photoTag === 'BEFORE' ? 'PROGRES-AWAL' : photo.photoTag === 'AFTER' ? 'PROGRES-HASIL' : 'PROGRES';
  return photo.metadata?.source === 'GALLERY' ? `${stage}-GALERI` : stage;
}

function formatDateYMD(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return new Date(d.getTime()+7*3600000).toISOString().slice(0,10);
}

/**
 * Menyusun daftar foto raw yang siap diunduh ke dalam arsip (.zip / kompatibel WinRAR)
 * dengan format nama file:
 * {YYYY-MM-DD}_{Nama_Laporan_Pelanggan}_{Nama_Teknisi}_{Tahap_Foto}_{No}.jpg
 */
export function buildArchivePhotoEntries(reports: WorkReport[]): ArchivePhotoEntry[] {
  const entries: ArchivePhotoEntry[] = [];
  const usedFilenames = new Set<string>();

  for (const report of reports) {
    const activePhotos = (report.photos || []).filter(p => !p.purgedAt);
    if (activePhotos.length === 0) continue;

    const order = { CHECK_IN: 0, PROGRESS: 1, CHECK_OUT: 2 } as const;
    const sorted = [...activePhotos].sort(
      (a, b) => order[a.photoType] - order[b.photoType] || +new Date(a.capturedAt) - +new Date(b.capturedAt)
    );

    const reportLabel = sanitizeSegment(report.clientName || report.projectName, 'Laporan-Kunjungan');
    const techLabel = sanitizeSegment(report.executorName || 'Teknisi', 'Teknisi');

    sorted.forEach((photo, idx) => {
      const dateStr = formatDateYMD(photo.capturedAt || report.createdAt);
      const stageLabel = formatPhotoStageLabel(photo);
      const seq = String(idx + 1).padStart(2, '0');

      let baseName = `${dateStr}_${reportLabel}_${techLabel}_${stageLabel}_${seq}`;
      let candidate = `${baseName}.jpg`;
      let dupCounter = 2;
      while (usedFilenames.has(candidate.toLowerCase())) {
        candidate = `${baseName}_${dupCounter}.jpg`;
        dupCounter++;
      }
      usedFilenames.add(candidate.toLowerCase());

      entries.push({
        reportId: report.id,
        reportTitle: report.projectName,
        clientName: report.clientName || report.projectName,
        executorName: report.executorName,
        dateStr,
        photo,
        filename: candidate,
      });
    });
  }

  return entries;
}

/**
 * Mengambil bytes JPEG raw dari foto bukti untuk dimasukkan ke dalam file arsip.
 */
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

// ---------------------------------------------------------------------------
// Zero-Dependency Standard ZIP Builder (Kompatibel penuh dengan WinRAR / 7-Zip / Explorer)
// ---------------------------------------------------------------------------

/**
 * Mengunduh arsip foto raw (.zip yang langsung bisa dibuka di WinRAR / Explorer)
 * dengan penamaan otomatis:
 * {Tanggal}_{Nama_Laporan_Pelanggan}_{Nama_Teknisi}_{Tahap_Foto}_{No}.jpg
 *
 * Ekspor baca-saja. Offload/penghapusan ditolak sampai backup terverifikasi.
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

  if (entries.length === 0) {
    throw new Error('Tidak ada foto raw aktif di database yang dapat diunduh untuk laporan yang dipilih.');
  }

  const zipFiles: ZipFileRecord[] = [];
  const affectedReportIds = new Set<string>();

  for (const entry of entries) {
    if (!isCurrent()) throw new Error('Sesi atau perusahaan aktif berubah.');
    const blob = await fetchRawPhotoBlob(entry.photo);
    if (!blob || !blob.size || !blob.type.startsWith('image/')) throw new Error('Satu atau lebih foto gagal dibaca. Arsip tidak dibuat.');

    const arrayBuf = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);

    const ext = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'} as Record<string,string>)[blob.type];
    if (!ext) throw new Error('Format salah satu foto tidak didukung. Arsip tidak dibuat.');
    entry.filename = entry.filename.replace(/\.jpg$/, '.' + ext);
    zipFiles.push({
      filename: entry.filename,
      data: bytes,
      modifiedAt: new Date(entry.photo.capturedAt || Date.now()),
    });

    affectedReportIds.add(entry.reportId);
  }

  if (zipFiles.length === 0) {
    throw new Error('Gagal membaca file foto dari penyimpanan. Pastikan foto belum dihapus sebelumnya.');
  }

  // Buat manifest ringkasan TXT di dalam arsip agar mudah diaudit saat dibuka di WinRAR
  const nowIso = new Date().toISOString();
  const manifestLines = [
    '========================================================================',
    'ARSIP DOKUMENTASI FOTO RAW LAPANGAN — PEST CONTROL & ANTI RAYAP',
    '========================================================================',
    `Waktu Unduh Arsip : ${new Date().toLocaleString('id-ID')} WIB`,
    `Total Foto Raw    : ${zipFiles.length} file`,
    `Total Laporan     : ${affectedReportIds.size} laporan kunjungan`,
    'Status Database   : Foto asli tetap disimpan di database',
    '------------------------------------------------------------------------',
    'DAFTAR FILE FOTO:',
    ...entries.map(
      (e, i) =>
        `${String(i + 1).padStart(2, '0')}. ${e.filename} | Pelanggan: ${e.clientName} | Teknisi: ${e.executorName} | Tanggal: ${e.dateStr}`
    ),
    '========================================================================',
  ];
  const manifestBytes = new TextEncoder().encode(manifestLines.join('\r\n'));
  zipFiles.push({
    filename: '_DAFTAR_FOTO_LAPORAN.txt',
    data: manifestBytes,
    modifiedAt: new Date(),
  });

  // Trigger browser download file arsip (.zip kompatibel WinRAR)
  const archiveBlob = createZipArchiveBlob(zipFiles);
  const todayStr = formatDateYMD(nowIso);
  const singleReport = reports.length === 1 ? reports[0] : null;
  const labelSegment = customArchiveLabel
    ? sanitizeSegment(customArchiveLabel, 'Laporan-Kerja')
    : singleReport
    ? `${sanitizeSegment(singleReport.clientName || singleReport.projectName, 'Laporan')}_${sanitizeSegment(singleReport.executorName, 'Teknisi')}`
    : `${affectedReportIds.size}-Laporan-Kunjungan`;

  const archiveFilename = `Arsip_Foto_Raw_${todayStr}_${labelSegment}.zip`;

  if (!isCurrent()) throw new Error('Sesi atau perusahaan aktif berubah.');
  const blobUrl = URL.createObjectURL(archiveBlob);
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
    totalPhotosArchived: zipFiles.length - 1, // kurangi file manifest txt
    totalReportsAffected: affectedReportIds.size,
    freedBytesEstimate: 0,
    offloadedFromDb: false,
  };
}
