import type { DocumentationPhoto, WorkReport } from '@/entities/types';
import { createZipArchiveBlob, type ZipFileRecord } from './zipArchive';

export interface ArchivePhotoEntry {
  reportId: string;
  reportTitle: string;
  clientName: string;
  executorName: string;
  dateStr: string;
  photo: DocumentationPhoto;
  /** Nama dasar pratinjau; format raw belum diketahui hingga file dibaca. */
  baseFilename: string;
}

/** Segmen aman tanpa pemisah direktori dan cukup pendek untuk nama berkas ZIP. */
export function sanitizeArchiveSegment(input: string, fallback: string): string {
  const cleaned = (input || '')
    .normalize('NFC')
    .trim()
    .replace(/[^\p{L}\p{N}\s-]+/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  // Batasi panjang UTF-8, bukan hanya jumlah karakter, untuk nama Unicode.
  const encoder = new TextEncoder();
  let size = 0;
  let segment = '';
  for (const char of cleaned) {
    size += encoder.encode(char).length;
    if (size > 48) break;
    segment += char;
  }
  return segment.replace(/-$/, '') || fallback;
}

function formatPhotoStageLabel(photo: DocumentationPhoto): string {
  if (photo.photoType === 'CHECK_IN') return 'CHECK-IN';
  if (photo.photoType === 'CHECK_OUT') return 'CHECK-OUT';
  const stage = photo.photoTag === 'BEFORE' ? 'PROGRES-AWAL' : photo.photoTag === 'AFTER' ? 'PROGRES-HASIL' : 'PROGRES';
  return photo.metadata?.source === 'GALLERY' ? `${stage}-GALERI` : stage;
}

export function formatArchiveDate(isoStr: string): string | null {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}

/**
 * Menyusun pratinjau nama dasar foto aktif, tanpa menebak ekstensi pada URL API.
 * Nama dasar tetap sama saat ekspor; ekstensi ditetapkan dari bytes foto asli.
 */
export function buildArchivePhotoEntries(reports: WorkReport[]): ArchivePhotoEntry[] {
  const entries: ArchivePhotoEntry[] = [];
  const usedBaseNames = new Set<string>();

  for (const report of reports) {
    const activePhotos = (report.photos || []).filter(p => !p.purgedAt);
    if (activePhotos.length === 0) continue;

    const order = { CHECK_IN: 0, PROGRESS: 1, CHECK_OUT: 2 } as const;
    const sorted = [...activePhotos].sort(
      (a, b) => order[a.photoType] - order[b.photoType] || +new Date(a.capturedAt) - +new Date(b.capturedAt)
    );

    const reportLabel = sanitizeArchiveSegment(report.clientName || report.projectName, 'Laporan-Kunjungan');
    const techLabel = sanitizeArchiveSegment(report.executorName || 'Teknisi', 'Teknisi');

    sorted.forEach((photo, idx) => {
      const dateStr = formatArchiveDate(photo.capturedAt) || formatArchiveDate(report.createdAt) || 'Tanggal-Tidak-Diketahui';
      const stageLabel = formatPhotoStageLabel(photo);
      const seq = String(idx + 1).padStart(2, '0');

      const baseName = `${dateStr}_${reportLabel}_${techLabel}_${stageLabel}_${seq}`;
      let candidate = baseName;
      let dupCounter = 2;
      while (usedBaseNames.has(candidate.toLowerCase())) {
        candidate = `${baseName}_${dupCounter}`;
        dupCounter++;
      }
      usedBaseNames.add(candidate.toLowerCase());

      entries.push({
        reportId: report.id,
        reportTitle: report.projectName,
        clientName: report.clientName || report.projectName,
        executorName: report.executorName,
        dateStr,
        photo,
        baseFilename: candidate,
      });
    });
  }

  return entries;
}

/** Identifikasi format dari signature biner, bukan ekstensi URL atau MIME yang mungkin keliru. */
export function detectArchivePhotoExtension(bytes: Uint8Array): 'jpg' | 'png' | 'webp' | 'gif' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => bytes[i] === v)) return 'png';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') return 'webp';
  const gifHeader = String.fromCharCode(...bytes.subarray(0, 6));
  if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') return 'gif';
  return null;
}

export interface PreparedPhotoArchive {
  blob: Blob;
  totalPhotos: number;
  totalReports: number;
}

/** Membuat ZIP utuh dengan bytes asli tanpa re-encoding atau penghapusan. */
export async function prepareRawPhotoArchive(
  entries: ArchivePhotoEntry[],
  fetchPhotoBlob: (photo: DocumentationPhoto) => Promise<Blob | null>,
  isCurrent: () => boolean = () => true,
): Promise<PreparedPhotoArchive> {
  if (!isCurrent()) throw new Error('Sesi atau perusahaan aktif berubah.');
  if (!entries.length) throw new Error('Tidak ada foto raw aktif di database yang dapat diunduh untuk laporan yang dipilih.');

  const zipFiles: ZipFileRecord[] = [];
  const affectedReportIds = new Set<string>();
  const manifestFiles: string[] = [];

  for (const entry of entries) {
    if (!isCurrent()) throw new Error('Sesi atau perusahaan aktif berubah.');
    const blob = await fetchPhotoBlob(entry.photo);
    if (!isCurrent()) throw new Error('Sesi atau perusahaan aktif berubah.');
    if (!blob || !blob.size) throw new Error('Satu atau lebih foto gagal dibaca. Arsip tidak dibuat.');

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const ext = detectArchivePhotoExtension(bytes);
    if (!ext) throw new Error('Format salah satu foto tidak didukung atau tidak dapat dikenali. Arsip tidak dibuat.');
    const filename = `${entry.baseFilename}.${ext}`;
    const modifiedAt = new Date(entry.photo.capturedAt);
    zipFiles.push({
      filename,
      data: bytes,
      modifiedAt: Number.isNaN(modifiedAt.getTime()) ? new Date() : modifiedAt,
    });
    affectedReportIds.add(entry.reportId);
    manifestFiles.push(`${String(zipFiles.length).padStart(2, '0')}. ${filename} | Pelanggan: ${entry.clientName} | Teknisi: ${entry.executorName} | Tanggal: ${entry.dateStr}`);
  }

  if (!isCurrent()) throw new Error('Sesi atau perusahaan aktif berubah.');
  // Gunakan nama file yang benar-benar ada di ZIP untuk manifest (bukan nama pratinjau).
  const manifestLines = [
    '========================================================================',
    'ARSIP DOKUMENTASI FOTO RAW LAPANGAN — PEST CONTROL & ANTI RAYAP',
    '========================================================================',
    `Waktu Unduh Arsip : ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`,
    `Total Foto Raw    : ${zipFiles.length} file`,
    `Total Laporan     : ${affectedReportIds.size} laporan kunjungan`,
    'Status Database   : Foto asli tetap disimpan di database',
    '------------------------------------------------------------------------',
    'DAFTAR FILE FOTO:',
    ...manifestFiles,
    '========================================================================',
  ];
  const manifestBytes = new TextEncoder().encode(manifestLines.join('\r\n'));
  zipFiles.push({
    filename: '_DAFTAR_FOTO_LAPORAN.txt',
    data: manifestBytes,
    modifiedAt: new Date(),
  });

  return {
    blob: createZipArchiveBlob(zipFiles),
    totalPhotos: zipFiles.length - 1,
    totalReports: affectedReportIds.size,
  };
}
