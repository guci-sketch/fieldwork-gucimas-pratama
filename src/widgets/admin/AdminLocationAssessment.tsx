import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { assessmentReasons, loadAdminLocationAssessment, type LocationAssessment } from '@/shared/api/locationAssessment';
import { formatAdminReportDateTimeWib } from '@/shared/utils/reportPresentation';

const labels: Record<LocationAssessment['result'], string> = {
  INCONCLUSIVE: 'Bukti belum cukup',
  NO_ANOMALY: 'Tidak ada indikasi perjalanan tidak wajar',
  SUSPECTED_ANOMALY: 'Perlu pemeriksaan Admin/QC',
};

const decimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

export function LocationAssessmentContent({ rows }: { rows: LocationAssessment[] }) {
  if (!rows.length) return null;
  return (
    <section aria-label="Pemeriksaan keaslian lokasi internal" className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] p-3.5 space-y-3">
      <h4 className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
        <ShieldCheck size={15} className="shrink-0" aria-hidden="true" /> Pemeriksaan Keaslian Lokasi (Internal)
      </h4>
      <p className="text-xs text-[var(--text-secondary)]">Keaslian lokasi dari browser dan perangkat belum dapat dipastikan langsung. Indikasi adalah bahan pemeriksaan, bukan bukti kecurangan.</p>
      {rows.map(row => (
        <div key={row.action} className="min-w-0 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3 space-y-1 text-xs [overflow-wrap:anywhere]">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <span className="font-semibold text-[var(--text-primary)]">{row.action === 'CHECK_IN' ? 'Check-in' : 'Check-out'}</span>
            <span className="text-[var(--text-muted)]">{formatAdminReportDateTimeWib(row.assessedAt)}</span>
          </div>
          <p className={`font-bold ${row.result === 'SUSPECTED_ANOMALY' ? 'text-[var(--status-flagged-text)]' : 'text-[var(--text-primary)]'}`}>{labels[row.result]}</p>
          <p className="text-[var(--text-secondary)]">{assessmentReasons[row.reason]}</p>
          {row.distanceLowerBoundM !== null && row.speedLowerBoundKmh !== null && (
            <p className="text-[var(--text-secondary)]">Perkiraan jarak minimum: {decimal.format(row.distanceLowerBoundM / 1000)} km · Kecepatan: {decimal.format(row.speedLowerBoundKmh)} km/jam.</p>
          )}
          <p className="text-[var(--text-muted)]">
            {row.evidenceIntegrity === 'CHALLENGE_BOUND' ? 'Bukti terkait dengan permintaan unik dari server; ini bukan verifikasi sensor GPS.' : 'Hubungan bukti dengan permintaan server belum terverifikasi.'}
          </p>
          <p className="text-[var(--text-muted)]">{row.policyMode === 'OBSERVE' ? 'Mode pengamatan — tidak mengubah status pekerjaan.' : 'Mode tinjauan — ikuti proses pemeriksaan yang berlaku.'} Kebijakan v{row.policyVersion}.</p>
        </div>
      ))}
    </section>
  );
}

/** Scoped private read, isolated from the existing report, PDF, signatures and review pathway. */
export function AdminLocationAssessment({ reportId, companyId, scope, revision }: { reportId: string; companyId: string; scope: string; revision: string }) {
  const [state, setState] = useState<{ key: string; rows: LocationAssessment[] | null; error: boolean } | null>(null);
  const key = JSON.stringify([scope, companyId, reportId, revision]);
  useEffect(() => {
    let current = true;
    void loadAdminLocationAssessment(reportId, companyId).then(
      rows => { if (current) setState({ key, rows, error: false }); },
      () => { if (current) setState({ key, rows: null, error: true }); },
    );
    return () => { current = false; };
  }, [reportId, companyId, key]);
  if (!state || state.key !== key) return null;
  if (state.error) return <p className="text-xs text-[var(--text-muted)]" role="status">Pemeriksaan keaslian lokasi belum dapat dimuat. Muat ulang detail laporan untuk mencoba kembali.</p>;
  // No assessment on RUN-AG / default OFF / legacy: preserve existing layout.
  return state.rows?.length ? <LocationAssessmentContent rows={state.rows} /> : null;
}
