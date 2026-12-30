import React from 'react';
import type { RiskConfig } from '@/entities/types';

/** Read-only effective rules until a validated server-side tenant write path exists. */
export function RiskConfigPanel({ config, error, onRetry }: {
  config: RiskConfig | null;
  error: string | null;
  onRetry: () => void;
}) {
  if (error) return (
    <div className="clean-card bg-[var(--bg-card)] p-5 text-sm" role="alert">
      <h3 className="font-semibold text-[var(--text-primary)]">Aturan risiko belum dapat dimuat</h3>
      <p className="text-[var(--text-secondary)] mt-2">{error}</p>
      <button type="button" onClick={onRetry} className="mt-3 px-4 py-2 text-xs rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)]">Muat Ulang</button>
    </div>
  );
  if (!config) return <div role="status" className="py-16 text-center text-sm text-[var(--text-muted)]">Memuat aturan risiko...</div>;
  const field = (key: keyof RiskConfig, label: string, unit = '') => (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-[var(--border-subtle)] last:border-0">
      <dt className="text-xs text-[var(--text-secondary)]">{label}</dt>
      <dd className="shrink-0 text-right text-xs font-semibold text-[var(--text-primary)] tabular-nums">
        {typeof config[key] === 'boolean' ? (config[key] ? 'Ya' : 'Tidak') : `${config[key]} ${unit}`.trim()}
      </dd>
    </div>
  );
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="lg:col-span-2 clean-card bg-[var(--bg-card)] p-4 rounded-xl border border-[var(--border-subtle)]">
        <h3 className="font-semibold text-sm text-[var(--text-primary)]">Aturan Risiko Aktif</h3>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
          Nilai dibaca dari konfigurasi sistem yang berlaku untuk perusahaan ini. Pengaturan hanya dapat dilihat; hubungi pengelola sistem jika diperlukan perubahan.
        </p>
      </div>
      <div className="clean-card bg-[var(--bg-card)] p-5 rounded-xl border border-[var(--border-subtle)]">
        <h3 className="font-bold text-sm text-[var(--text-primary)] mb-3">Presensi dan Durasi Kerja</h3>
        <dl>
          {field('lateCheckinThresholdMinutes', 'Batas keterlambatan check-in', 'menit')}
          {field('lateCheckinPoints', 'Poin check-in terlambat', 'poin')}
          {field('outsideRadiusPoints', 'Poin GPS di luar radius', 'poin')}
          {field('shortDurationCriticalMinutes', 'Batas durasi sangat singkat', 'menit')}
          {field('shortDurationCriticalPoints', 'Poin durasi sangat singkat', 'poin')}
          {field('shortDurationWarningMinutes', 'Batas durasi singkat', 'menit')}
          {field('shortDurationWarningPoints', 'Poin durasi singkat', 'poin')}
        </dl>
      </div>
      <div className="clean-card bg-[var(--bg-card)] p-5 rounded-xl border border-[var(--border-subtle)]">
        <h3 className="font-bold text-sm text-[var(--text-primary)] mb-3">Dokumentasi dan Tingkat Risiko</h3>
        <p className="mb-2 text-xs leading-relaxed text-[var(--text-secondary)]">Aturan penilaian risiko di bawah berbeda dari syarat check-out: tepat 6 foto pekerjaan serta 2 foto presensi internal (check-in dan checkout).</p>
        <dl>
          {field('minTotalPhotos', 'Batas jumlah foto untuk penilaian risiko', 'foto')}
          {field('minTotalPhotosPoints', 'Poin foto kurang', 'poin')}
          {field('requireProgressPhoto', 'Foto progres diperlukan')}
          {field('noProgressPhotoPoints', 'Poin tanpa foto progres', 'poin')}
          {field('locationDriftThresholdMeters', 'Batas pergeseran lokasi', 'meter')}
          {field('locationDriftPoints', 'Poin pergeseran lokasi', 'poin')}
          {field('missingTreatmentRecordPoints', 'Poin catatan tindakan pekerjaan belum diisi', 'poin')}
          {field('fumigationMissingAerationPoints', 'Poin fumigasi tanpa data aerasi', 'poin')}
          {field('lowRiskThreshold', 'Ambang Risiko Rendah', 'skor')}
          {field('reviewThreshold', 'Ambang Perlu Ditinjau', 'skor')}
          {field('highRiskThreshold', 'Ambang Risiko Tinggi', 'skor')}
          {field('criticalThreshold', 'Ambang Kritis', 'skor')}
        </dl>
      </div>
    </div>
  );
}
