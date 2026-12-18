import { useState } from 'react';
import type { WorkReport } from '@/entities/types';

type SignatureReport = Pick<WorkReport,
  'id' | 'status' | 'checkOutAt' | 'executorName' | 'customerName' |
  'technicianSignature' | 'customerSignature' | 'technicianSignedAt'>;

const closedStatuses = new Set<WorkReport['status']>(['COMPLETED', 'FLAGGED', 'REVIEWED']);

/** Stored image data only. Historical SVG image data is supported; external URLs are not fetched. */
export function signatureImageSource(value?: string | null): string | null {
  const source = value?.trim();
  if (!source || !/^data:image\/(?:png|jpeg|webp|svg\+xml)(?:;[^,\r\n]*)?,.+$/i.test(source)) return null;
  return source;
}

export function signatureDateWib(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date) + ' WIB';
}

function SignatureCard({ title, alt, value, name, timestamp, timestampLabel }:
  { title: string; alt: string; value?: string | null; name?: string | null;
    timestamp?: string | null; timestampLabel: string }) {
  const source = signatureImageSource(value);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const failed = source !== null && failedSource === source;
  const time = signatureDateWib(timestamp);
  return (
    <div className="min-w-0 flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
      <h5 className="text-xs font-semibold text-[var(--text-secondary)]">{title}</h5>
      <div className="h-28 sm:h-32 flex items-center justify-center bg-white border border-[var(--border-subtle)] rounded-lg p-2 overflow-hidden">
        {source && !failed ? (
          <img src={source} alt={alt} onError={() => setFailedSource(source)}
            className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-xs text-slate-600 text-center">
            {value?.trim() ? 'Tanda tangan belum dapat ditampilkan' : 'Tanda tangan belum tersedia'}
          </span>
        )}
      </div>
      <strong className="text-sm text-[var(--text-primary)] break-words">{name?.trim() || 'Nama belum tercatat'}</strong>
      {source && !failed && (
        <span className="text-xs text-[var(--text-muted)]">
          {time ? `${timestampLabel}: ${time}` : 'Waktu belum tercatat'}
        </span>
      )}
    </div>
  );
}

/** Use the same authoritative report detail as PDF export, never list rows or a local draft. */
export function AdminReportSignatures({ report }: { report: SignatureReport }) {
  if (!report.checkOutAt && !closedStatuses.has(report.status) &&
      !report.technicianSignature?.trim() && !report.customerSignature?.trim()) return null;
  return (
    <section aria-label="Tanda tangan pekerjaan" className="mt-2 bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] rounded-xl p-4">
      <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-3">
        Tanda Tangan Pekerjaan
      </h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SignatureCard key={`${report.id}:technician`} title="Teknisi Pelaksana" alt="Tanda Tangan Teknisi"
          value={report.technicianSignature} name={report.executorName}
          timestamp={report.technicianSignedAt} timestampLabel="Ditandatangani" />
        <SignatureCard key={`${report.id}:customer`} title="Perwakilan Pelanggan" alt="Tanda Tangan Pelanggan"
          value={report.customerSignature} name={report.customerName}
          timestamp={report.checkOutAt} timestampLabel="Check-out tercatat" />
      </div>
    </section>
  );
}
