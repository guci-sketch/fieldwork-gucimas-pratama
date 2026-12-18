import { useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { fetchWorkReport } from '@/shared/api/workReports';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import type { WorkReport } from '@/entities/types';
import { CompletionPdfWaSheet, type CompletionPdfWaSheetProps } from './CompletionPdfWaSheet';
import { requireCompletionDetail } from './completionReportDetail';
import { withNetworkTimeout } from './offlineSyncUtils';

/** Full evidence is isolated from periodically refreshed lightweight task lists.
 * Parent keys this screen by identity + selected report; no evidence is persisted. */
export function CompletionReportScreen({ reportId, identity, online, ...props }:
  Omit<CompletionPdfWaSheetProps, 'report'> & { reportId: string; identity: string; online: boolean }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ identity: string; id: string; attempt: number; report?: WorkReport; error?: string } | null>(null);
  useEffect(() => {
    let active = true;
    setResult(null);
    if (online && identity && reportId) {
      void withNetworkTimeout(fetchWorkReport(reportId), 12000).then(report => {
        if (active) setResult({ identity, id: reportId, attempt, report: requireCompletionDetail(report, reportId) });
      }).catch(err => {
        if (active) setResult({ identity, id: reportId, attempt,
          error: reportFailure('TECH_COMPLETION_DETAIL', err, 'Detail laporan belum dapat dimuat. Coba lagi.').message });
      });
    }
    return () => { active = false; };
  }, [reportId, identity, online, attempt]);
  const current = result?.id === reportId && result.identity === identity && result.attempt === attempt ? result : null;
  if (online && current?.report) return <CompletionPdfWaSheet {...props} report={current.report} />;

  return <section className="flex flex-col min-h-full bg-[var(--tl-surface)] p-4 gap-3">
    <button type="button" onClick={props.onBack} className="self-start min-h-11 flex items-center gap-2 text-sm font-semibold"><ArrowLeft size={18}/> Kembali</button>
    <div className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-5 space-y-3">
      <h1 className="font-bold text-[var(--tl-text)]">Detail Pekerjaan</h1>
      <p role={current?.error || !online ? 'alert' : 'status'} className="text-sm text-[var(--tl-text-variant)]">
        {!online ? 'Sambungkan internet untuk memuat foto, tanda tangan dan kontak PIC dari server.' : current?.error || 'Memuat laporan lengkap, foto dan tanda tangan…'}
      </p>
      {online && current?.error && <button type="button" onClick={() => setAttempt(n => n+1)}
        className="w-full rounded-xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] min-h-11 flex items-center justify-center gap-2 text-sm font-semibold"><RefreshCw size={16}/> Coba Lagi</button>}
    </div>
  </section>;
}
