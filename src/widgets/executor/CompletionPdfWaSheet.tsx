import { reportFailure, debugStep } from '@/shared/utils/fieldworkDiagnostics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bug,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CloudOff,
  Copy,
  Download,
  FileText,
  HelpCircle,
  Home,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { DocumentationPhoto, WorkReport } from '@/entities/types';
import { exportReportToPdf } from '@/shared/utils/pdfExport';
import { buildPdfWorkTimes, formatFileSizeKb, formatWibCalendarDate, splitReportPhotoEntries, reportPhotoLocationLabel, hasActualCheckout } from '@/shared/utils/pdfReportHelpers';
import { signatureImageSource } from '@/shared/utils/storedSignatureImage';
import { recordedVisitEvidence, actualWorkLabel, reportObservedPestLabels, reportPlannedTargets, reportRoster } from '@/shared/lib/visitReportPdf';
import { terminalReportLabel } from './taskPerformance';
import { buildCompletionShare } from './completionShare';
import { AuthedImage } from '../common/AuthedImage';
import {
  extractColonyFromFindings,
  extractSeverityFromFindings,
  formatRecordedTimeWib,
  formatTaskDisplayCode,
  getInitials,
  getServiceLabel,
  isSampleCompleteReport,
  isTermiteService,
} from './techLiteUtils';
import { ConfirmActionModal, useConfirmAction } from './ConfirmActionModal';
import { WorkPointMiniMap } from './WorkPointMiniMap';
import {
  resolveReportDisplayLocation,
} from './workPointLocationUtils';

export interface CompletionPdfWaSheetProps {
  report: WorkReport;
  companyId?: string | null;
  technicianName?: string;
  technicianNip?: string | null;
  pendingQueueCount: number;
  isSyncing: boolean;
  isHistoryDetail?: boolean;
  onOpenGuide?: () => void;
  onSyncNow: () => void;
  onViewPhoto: (photo: DocumentationPhoto) => void;
  onBack: () => void;
}

const METHOD_LABELS: Record<string, string> = {
  SPRAYING: 'Spraying Residual',
  BAITING: 'Umpan Rayap / Baiting System',
  DRILLING: 'Injeksi Termitisida & Pengeboran',
  TRENCHING: 'Trenching Barrier Pondasi',
  FOGGING: 'Thermal Fogging',
  MISTING: 'Cold Fogging (ULV) / Mist Blower',
  DUSTING: 'Dusting Celah & Partisi',
  GEL_INJECTION: 'Gel Baiting & Injeksi',
};

export const CompletionPdfWaSheet: React.FC<CompletionPdfWaSheetProps> = ({
  report,
  companyId,
  technicianName,
  technicianNip,
  pendingQueueCount,
  isHistoryDetail = false,
  onOpenGuide,
  onViewPhoto,
  onBack,
}) => {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);
  const { confirmRequest, confirmAction, closeConfirm } = useConfirmAction();
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const isTermite = isTermiteService(report.serviceType);
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const hasOutboxPending = isOffline;

  const woCode = formatTaskDisplayCode(report.id);
  const parsed = useMemo(
    () => recordedVisitEvidence(report),
    [report]
  );

  const findings = parsed.result === 'FOUND' ? parsed.findings : [];
  const severityLabel = extractSeverityFromFindings(findings);
  const colonyLabel = extractColonyFromFindings(findings);
  const teamList = useMemo(() => reportRoster(report), [report]);
  const { work: workPhotoEntries, internal: internalPhotoEntries } = useMemo(() => splitReportPhotoEntries(report.photos), [report.photos]);
  const isCheckedOut = hasActualCheckout(report);
  const statusLabel = terminalReportLabel(report);
  const isSoloTech = teamList.length <= 1;

  // A completed report must use confirmed server evidence, not unsubmitted local signatures/GPS.
  const resolvedTechSig = signatureImageSource(report.technicianSignature);
  const resolvedCustomerSig = signatureImageSource(report.customerSignature);
  const [failedTechSig, setFailedTechSig] = useState<string | null>(null);
  const [failedCustomerSig, setFailedCustomerSig] = useState<string | null>(null);
  const isSampleReport = isSampleCompleteReport(report.id);
  const displayLocation = useMemo(() => resolveReportDisplayLocation(report), [report]);

  const share = useMemo(() => buildCompletionShare(report), [report]);
  const waText = share.message;
  const waPhone = share.phone;
  const waHref = share.href;

  const workTimes = buildPdfWorkTimes(report);
  const workDateLabel = workTimes.tanggal ? formatWibCalendarDate(workTimes.tanggal) : 'Belum tercatat';
  const timeRangeLabel = workTimes.waktuKerja;
  const durationLabel = workTimes.durasi;

  const displayTechName = report.executorName?.trim() || 'Nama belum tercatat';
  const techInitials = getInitials(technicianName || displayTechName);

  const handleDownloadPdf = async () => {
    if (!isCheckedOut) return;
    if (!navigator.onLine) {
      setPdfNotice('Hubungkan internet untuk memeriksa foto pekerjaan dan tanda tangan sebelum mengunduh.');
      return;
    }
    setDownloadingPdf(true);
    setPdfNotice(null);
    try {
      const result = await exportReportToPdf(report, undefined, {
        companyId,
        createdBy: technicianName || displayTechName,
        isCurrent: () => mounted.current,
      });
      setPdfNotice(`Unduhan PDF dimulai (${formatFileSizeKb(result.sizeBytes)}): ${result.filename}`);
      setTimeout(() => setPdfNotice(null), 5000);
    } catch (err) {
      setPdfNotice(reportFailure('TECH_VISIT_PDF',err,'Gagal membuat file PDF. Periksa koneksi dan coba kembali.').message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCopyWaDraft = async () => {
    if (!isCheckedOut) return;
    try {
      await navigator.clipboard.writeText(waText);
      setPdfNotice('Ringkasan tersalin ke clipboard perangkat. Tempel di percakapan yang diinginkan.');
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2500);
    } catch (err) {
      setPdfNotice(reportFailure('WA_COPY',err,'Ringkasan belum tersalin. Salin teks dari pratinjau atau coba kembali.').message);
      throw err;
    }
  };

  const primaryMethodDisplay = parsed.operation === 'MONITORING'
    ? actualWorkLabel(parsed.operation, isTermite)
    : report.treatmentRecord?.applicationMethod
    ? METHOD_LABELS[report.treatmentRecord.applicationMethod] || report.treatmentRecord.applicationMethod
    : 'Metode belum tercatat';
  const pestTags = reportObservedPestLabels(parsed);
  const plannedTargets = reportPlannedTargets(report);

  return (
    <div className="flex flex-col min-h-full bg-[var(--tl-surface)]">
      {/* Frosted Stack Header */}
      <header
        className="sticky top-0 z-30 px-4 h-14 flex items-center justify-between gap-2 backdrop-blur-md shrink-0"
        style={{
          background: 'color-mix(in srgb, var(--tl-surface) 92%, transparent)',
          boxShadow: 'var(--tl-shadow-head)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--tl-text)] hover:bg-[var(--tl-low)] active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <ArrowLeft size={19} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[14.5px] font-bold text-[var(--tl-text)] tracking-tight leading-tight truncate">
              Detail Pekerjaan
            </h1>
            <p className="text-[10.5px] text-[var(--tl-text-variant)] font-mono truncate">
              {woCode} · {workDateLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenGuide && (
            <button
              type="button"
              data-testid="summary-open-guide-btn"
              onClick={onOpenGuide}
              aria-label="Panduan Ringkasan Laporan"
              title="Panduan Ringkasan Laporan"
              className="w-8 h-8 rounded-full bg-[var(--tl-low)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-[var(--tl-text-variant)] hover:text-[var(--tl-text)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <HelpCircle size={15} />
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--tl-text-variant)]">
            <span
              className={`w-2 h-2 rounded-full ${
                isOffline ? 'bg-rose-500' : pendingQueueCount > 0 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
            <span>{isOffline ? 'Offline' : 'Online'}</span>
          </span>
          <div
            aria-hidden="true"
            className="w-8 h-8 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[11px] font-bold flex items-center justify-center shrink-0"
          >
            {techInitials}
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 pt-3.5 pb-40 space-y-3.5">
        {/* Post-checkout completion confirmation banner */}
        {!isHistoryDetail && (
          <div className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 flex items-center gap-3 shadow-[var(--tl-shadow-card)]">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                hasOutboxPending
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)]'
              }`}
            >
              {hasOutboxPending ? <CloudOff size={19} /> : isCheckedOut ? <CheckCircle2 size={19} /> : <FileText size={19} />}
            </div>
            <div className="min-w-0">
              <h2 className="text-[13.5px] font-bold text-[var(--tl-text)]">
                {hasOutboxPending ? 'Salinan Laporan · Offline' : statusLabel}
              </h2>
              <p className="text-[12px] text-[var(--tl-text-variant)] mt-0.5 leading-snug">
                {hasOutboxPending
                  ? 'Salinan terakhir dari server. Sambungkan internet untuk memeriksa data terbaru.'
                  : isCheckedOut ? 'Unduh laporan PDF atau bagikan ringkasannya melalui WhatsApp.' : 'Check-out belum tercatat. Laporan ini bukan bukti pekerjaan selesai.'}
              </p>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* CARD 1 — KARTU PENUGASAN UTAMA                                   */}
        {/* ================================================================ */}
        <section
          data-tour="summary-minimap"
          className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3 shadow-[var(--tl-shadow-card)]"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--tl-border)] text-[11.5px]">
            <span className="font-mono font-bold text-[var(--tl-text-variant)]">
              {woCode} · {getServiceLabel(report.serviceType)}
              {isSampleReport ? ' · Contoh Lengkap' : ''}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-[var(--tl-secondary)] text-right">
              {isCheckedOut ? <CheckCircle2 size={12} className="shrink-0" /> : <FileText size={12} className="shrink-0" />}
              <span>{statusLabel}</span>
            </span>
          </div>

          <div>
            <h2 className="text-[15px] font-bold text-[var(--tl-text)] leading-snug">
              {report.projectName}
            </h2>
            {report.clientName && (
              <p className="text-[11.5px] text-[var(--tl-text-variant)] mt-0.5">{report.clientName}</p>
            )}
          </div>

          {/* Inset Location & Time Metadata */}
          <div className="rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] divide-y divide-[var(--tl-border)] text-xs overflow-hidden">
            <div className="p-3 flex items-start gap-2.5">
              <MapPin size={15} className="text-[var(--tl-secondary)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-[10.5px] font-semibold text-[var(--tl-text-variant)]">
                  Lokasi Pengerjaan
                </span>
                <strong className="block text-[var(--tl-text)] font-bold leading-relaxed">
                  {report.projectAddress || '-'}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-[var(--tl-border)]">
              <div className="p-2.5 flex items-start gap-2">
                <Calendar size={14} className="text-[var(--tl-secondary)] shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[10.5px] text-[var(--tl-text-variant)]">Tanggal mulai aktual</span>
                  <strong className="text-[var(--tl-text)] font-bold">{workDateLabel}</strong>
                </div>
              </div>
              <div className="p-2.5 flex items-start gap-2">
                <Clock size={14} className="text-[var(--tl-secondary)] shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[10.5px] text-[var(--tl-text-variant)]">
                    Waktu aktual
                  </span>
                  <strong className="text-[var(--tl-text)] font-semibold font-mono text-[11.5px] whitespace-pre-line break-words">
                    {timeRangeLabel}
                  </strong>
                  <span className="block mt-1 text-[10.5px] text-[var(--tl-text-variant)]">Durasi: {durationLabel}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Mini-Map Titik Koordinat Pengerjaan */}
          {displayLocation && (
            <WorkPointMiniMap
              location={displayLocation}
              projectName={report.projectName}
            />
          )}

          {/* PIC Contact Bar */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[var(--tl-container)] text-[var(--tl-text)] flex items-center justify-center shrink-0">
                <UserCheck size={16} />
              </div>
              <div className="min-w-0">
                <span className="block text-[10.5px] text-[var(--tl-text-variant)]">Perwakilan Pelanggan</span>
                <strong className="block text-xs font-bold text-[var(--tl-text)] truncate">
                  {report.customerName || 'Nama belum tercatat'}
                </strong>
              </div>
            </div>
            {waPhone && (
              <a
                href={`tel:${waPhone}`}
                aria-label={`Hubungi ${report.customerName || 'PIC'}`}
                className="min-h-[38px] px-3 rounded-xl bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-primary)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <Phone size={14} />
                <span>Hubungi</span>
              </a>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* CARD 2 — DOKUMENTASI & PENGESAHAN PEKERJAAN                      */}
        {/* ================================================================ */}
        <section
          data-tour="summary-docs"
          className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3.5 shadow-[var(--tl-shadow-card)]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera size={15} className="text-[var(--tl-secondary)]" />
              <h3 className="text-[13px] font-bold text-[var(--tl-text)]">Dokumentasi &amp; Pengesahan</h3>
            </div>
            <span className="text-[11px] font-semibold text-[var(--tl-secondary)]">
              {workPhotoEntries.length} pekerjaan · {internalPhotoEntries.length} internal
            </span>
          </div>

          {/* Teknisi Pelaksana Block (Teknisi Tunggal vs Tim Pelaksana) */}
          <div className="rounded-xl bg-[var(--tl-low)] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--tl-text-variant)] flex items-center gap-1.5">
                <Users size={13} className="text-[var(--tl-secondary)]" />
                <span>Tim Tercatat</span>
              </span>
              <span className="text-[10.5px] font-medium text-[var(--tl-text-variant)]">
                {teamList.length === 0 ? 'Belum tercatat' : isSoloTech ? '1 orang' : `${teamList.length} orang`}
              </span>
            </div>

            <div className="space-y-1.5">
              {teamList.map((member, idx) => (
                <div
                  key={`${member.name}-${idx}`}
                  className="flex items-center justify-between gap-2 bg-[var(--tl-card)] rounded-xl p-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[10.5px] font-bold flex items-center justify-center shrink-0">
                      {getInitials(member.name)}
                    </div>
                    <div className="min-w-0">
                      <strong className="block text-[12px] font-semibold text-[var(--tl-text)] truncate">
                        {member.name}
                      </strong>
                      <span className="block text-[10.5px] text-[var(--tl-text-variant)] truncate">
                        {member.role}
                        {member.name === report.executorName?.trim() && member.name === technicianName?.trim() && technicianNip ? ` · NIP ${technicianNip}` : ''}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10.5px] font-semibold text-[var(--tl-secondary)] whitespace-nowrap shrink-0">
                    {member.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Internal attendance is visible here but never included in customer PDF. */}
          {[
            { title: 'Foto Pekerjaan', hint: 'Termuat dalam PDF pelanggan', entries: workPhotoEntries },
            { title: 'Foto Presensi (Internal)', hint: 'Tidak termuat dalam PDF pelanggan', entries: internalPhotoEntries },
          ].map(group => (
            <section key={group.title} className="space-y-2">
              <div>
                <h4 className="text-[12px] font-bold text-[var(--tl-text)]">{group.title} ({group.entries.length})</h4>
                <p className="text-[10.5px] text-[var(--tl-text-variant)]">{group.hint}</p>
              </div>
              {group.entries.length > 0 ? (
              <div className="grid grid-cols-2 gap-2.5">
              {group.entries.map(({ photo, label, isGallery }) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => onViewPhoto(photo)}
                  className="group rounded-xl overflow-hidden bg-[var(--tl-low)] text-left active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--tl-container)]">
                    <AuthedImage
                      path={photo.url}
                      alt={label}
                      purged={!!photo.purgedAt}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-black/65 text-white text-[9.5px] font-mono backdrop-blur-xs">
                        {isGallery ? "Unggah: " : ""}{formatRecordedTimeWib(photo.capturedAt)}
                      </span>
                    </div>
                  </div>
                  <div className="px-2.5 py-2">
                    <strong className="block text-[11px] font-semibold text-[var(--tl-text)] break-words">
                      {label}
                    </strong>
                    <span className="block text-[10px] leading-snug text-[var(--tl-text-variant)]">{isGallery ? "Galeri · " : ""}{reportPhotoLocationLabel(photo)}</span>
                  </div>
                </button>
              ))}
              </div>
              ) : <p className="rounded-xl bg-[var(--tl-low)] p-3 text-center text-xs text-[var(--tl-text-variant)]">Belum ada foto pada bagian ini.</p>}
            </section>
          ))}

          {/* Tanda Tangan (2-Column Paired Signatures) */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--tl-text-variant)] flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[var(--tl-secondary)]" />
                <span>Tanda Tangan</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Left: Teknisi Pelaksana */}
              <div className="rounded-xl bg-[var(--tl-low)] p-3 flex flex-col justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--tl-text-variant)]">
                  Teknisi Pelaksana
                </span>
                <div className="h-16 rounded-lg signature-evidence-surface border border-[var(--tl-container)] flex items-center justify-center p-1.5 overflow-hidden">
                  {resolvedTechSig && resolvedTechSig !== failedTechSig ? (
                    <img
                      src={resolvedTechSig}
                      onError={() => setFailedTechSig(resolvedTechSig)}
                      alt="Tanda tangan teknisi"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-center">{report.technicianSignature?.trim() ? "Tanda tangan belum dapat ditampilkan" : "Tanda tangan tidak tersedia"}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <strong className="block text-[11px] font-bold text-[var(--tl-text)] break-words">
                    {displayTechName}
                  </strong>
                  <span className="block text-[10px] font-mono text-[var(--tl-text-variant)]">
                    {resolvedTechSig && resolvedTechSig !== failedTechSig && report.technicianSignedAt ? formatRecordedTimeWib(report.technicianSignedAt) : "—"}
                  </span>
                </div>
              </div>

              {/* Right: Perwakilan Pelanggan */}
              <div className="rounded-xl bg-[var(--tl-low)] p-3 flex flex-col justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--tl-text-variant)]">
                  Perwakilan Pelanggan
                </span>
                <div className="h-16 rounded-lg signature-evidence-surface border border-[var(--tl-container)] flex items-center justify-center p-1.5 overflow-hidden">
                  {resolvedCustomerSig && resolvedCustomerSig !== failedCustomerSig ? (
                    <img
                      src={resolvedCustomerSig}
                      onError={() => setFailedCustomerSig(resolvedCustomerSig)}
                      alt="Tanda tangan pelanggan"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-center">{report.customerSignature?.trim() ? "Tanda tangan belum dapat ditampilkan" : "Tanda tangan tidak tersedia"}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <strong className="block text-[11px] font-bold text-[var(--tl-text)] break-words">
                    {report.customerName || 'Nama belum tercatat'}
                  </strong>
                  <span className="block text-[10px] font-mono text-[var(--tl-text-variant)]">
                    {resolvedCustomerSig && resolvedCustomerSig !== failedCustomerSig && report.checkOutAt ? `Check-out: ${formatRecordedTimeWib(report.checkOutAt)}` : "—"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Catatan Lapangan Teknisi (NEVER displays confidential client rating!) */}
          {parsed.cleanNotes && (
            <div className="rounded-xl bg-[var(--tl-low)] p-3 border border-[var(--tl-container)]">
              <span className="block text-[10.5px] font-semibold text-[var(--tl-text-variant)] mb-1">
                Catatan Lapangan Teknisi
              </span>
              <p className="text-[11.5px] text-[var(--tl-text)] leading-relaxed">
                &ldquo;{parsed.cleanNotes}&rdquo;
              </p>
            </div>
          )}
        </section>

        {/* ================================================================ */}
        {/* CARD 3 — PELAPORAN KERJA & PENANGANAN HAMA                       */}
        {/* ================================================================ */}
        <section className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3 shadow-[var(--tl-shadow-card)]">
          <div className="flex items-center gap-2">
            <FileText size={15} className="text-[var(--tl-secondary)]" />
            <h3 className="text-[13px] font-bold text-[var(--tl-text)]">Hasil Pekerjaan</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            {/* Kategori Layanan */}
            <div className="rounded-xl bg-[var(--tl-low)] p-3 flex items-center justify-between gap-2">
              <span className="text-[var(--tl-text-variant)] font-medium">Kategori Layanan</span>
              <strong className="text-[var(--tl-text)] font-bold text-right">
                {isTermite ? 'Anti Rayap (Termite Control)' : 'Pest Control (Hama Umum)'}
              </strong>
            </div>

            {/* Observed pests only; a planned target is not a finding. */}
            <div className="rounded-xl bg-[var(--tl-low)] p-3 space-y-2">
              <span className="text-[var(--tl-text-variant)] font-medium flex items-center gap-1.5">
                <Bug size={13} className="text-[var(--tl-secondary)]" />
                <span>Temuan Hama</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {pestTags.map((tag, index) => (
                  <span
                    key={`${tag}-${index}`}
                    className="px-2.5 py-1 rounded-lg bg-[var(--tl-card)] text-[var(--tl-text)] text-[11px] font-semibold"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[var(--tl-low)] p-3 space-y-1">
              <span className="block text-[var(--tl-text-variant)] font-medium">Target Rencana</span>
              <strong className="text-[var(--tl-text)] font-semibold">{plannedTargets.join(', ') || 'Belum tercatat'}</strong>
            </div>

            <div className="rounded-xl bg-[var(--tl-low)] p-3 space-y-1">
              <span className="block text-[var(--tl-text-variant)] font-medium">Jenis Pekerjaan Aktual</span>
              <strong className="text-[var(--tl-text)] font-semibold">{actualWorkLabel(parsed.operation, isTermite)}</strong>
            </div>

            {/* Tingkat Serangan / Infestasi (if recorded) */}
            {(severityLabel || colonyLabel) && (
              <div className="rounded-xl bg-[var(--tl-low)] p-3 grid grid-cols-2 gap-2.5">
                {severityLabel && (
                  <div>
                    <span className="block text-[10.5px] text-[var(--tl-text-variant)]">Tingkat Serangan</span>
                    <strong className="text-[var(--tl-text)] font-bold">{severityLabel}</strong>
                  </div>
                )}
                {colonyLabel && (
                  <div>
                    <span className="block text-[10.5px] text-[var(--tl-text-variant)]">Estimasi Koloni</span>
                    <strong className="text-[var(--tl-text)] font-mono font-bold">{colonyLabel}</strong>
                  </div>
                )}
              </div>
            )}

            {/* Monitoring-only reports have no treatment method, chemical or dosage. */}
            {parsed.operation !== "MONITORING" && <div className="rounded-xl bg-[var(--tl-low)] p-3 space-y-2.5">
              <div className="flex items-start gap-2">
                <Wrench size={14} className="text-[var(--tl-secondary)] shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[10.5px] text-[var(--tl-text-variant)]">Metode Penanganan</span>
                  <strong className="text-[var(--tl-text)] font-semibold">{primaryMethodDisplay}</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--tl-container)]">
                <div>
                  <span className="block text-[10.5px] text-[var(--tl-text-variant)]">Bahan / Obat Terpakai</span>
                  <strong className="text-[var(--tl-text)] font-semibold">
                    {report.treatmentRecord?.chemicalName || 'Belum tercatat'}
                  </strong>
                </div>
                <div>
                  <span className="block text-[10.5px] text-[var(--tl-text-variant)]">Dosis &amp; Luas Area</span>
                  <strong className="text-[var(--tl-text)] font-semibold">
                    {report.treatmentRecord?.dosage || 'Belum tercatat'}
                    {report.treatmentRecord?.treatmentAreaSqm
                      ? ` · ${report.treatmentRecord.treatmentAreaSqm} m²`
                      : ''}
                  </strong>
                </div>
              </div>
            </div>}

            {/* Hasil & Rekomendasi */}
            <div className="rounded-xl bg-[var(--tl-low)] p-3 space-y-1">
              <span className="block text-[10.5px] text-[var(--tl-text-variant)]">Hasil &amp; Rekomendasi Kerja</span>
              <p className="text-[var(--tl-text)] leading-relaxed font-medium">
                {parsed.cleanNotes ||
                  'Belum ada catatan hasil yang tersimpan.'}
              </p>
            </div>
          </div>
        </section>

        {isOffline && (
          <div role="status" className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 text-xs text-amber-900 dark:text-amber-200">
            Koneksi terputus. Sambungkan internet untuk memeriksa status laporan.
          </div>
        )}

        {pdfNotice && (
          <div
            role="status"
            data-testid="pdf-download-notice"
            className="px-4 py-3 rounded-xl bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] text-xs font-semibold flex items-start gap-2"
          >
            <Check size={15} className="shrink-0 mt-0.5" />
            <span className="break-all leading-snug">{pdfNotice}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onBack}
          className="w-full min-h-[44px] rounded-xl bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-text)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {isHistoryDetail ? <ArrowLeft size={15} /> : <Home size={15} />}
          <span>{isHistoryDetail ? 'Kembali ke Riwayat Pekerjaan' : 'Kembali ke Beranda'}</span>
        </button>
      </main>

      {/* Compact 2-Row Floating Footer Action Tray */}
      <div data-tour="summary-actions" className="tech-sticky-tray space-y-2">
        <button
          type="button"
          data-testid="detail-download-pdf-btn"
          disabled={downloadingPdf || isOffline || !isCheckedOut}
          onClick={() =>
            confirmAction({
              tone: 'primary',
              title: 'Unduh PDF?',
              description: 'PDF memuat foto pekerjaan dan tanda tangan yang tersedia. Foto presensi hanya dapat dilihat sebagai bukti internal.',
              details: [
                { label: 'Nomor Tugas', value: woCode },
                { label: 'Lokasi', value: report.projectName },
                { label: 'Dokumentasi', value: `${workPhotoEntries.length} foto pekerjaan dan tanda tangan` },
              ],
              confirmLabel: 'Unduh PDF',
              onConfirm: handleDownloadPdf,
            })
          }
          className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] text-xs font-bold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
        >
          <Download size={16} />
          <span>{downloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
        </button>

        {isCheckedOut ? <>
        <p className="text-[11px] leading-relaxed text-[var(--tl-text-variant)] break-words">
          {waPhone ? `Tujuan WhatsApp: ${share.recipient} · ${waPhone}` : 'Nomor WhatsApp PIC belum tercatat atau tidak valid. WhatsApp tidak dapat dibuka; hubungi Admin. Ringkasan tetap dapat disalin.'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isOffline || !waHref}
            onClick={() => {
              if (!waHref) return;
              confirmAction({
                tone: 'primary',
                title: 'Bagikan Ringkasan via WhatsApp?',
                description: 'Buka draf untuk nomor PIC berikut. Periksa penerima dan tekan Kirim sendiri di WhatsApp. PDF tidak terlampir otomatis.',
                details: [
                  { label: 'Penerima', value: share.recipient },
                  { label: 'Nomor WhatsApp', value: waPhone! },
                  { label: 'Nomor Tugas', value: woCode },
                ],
                confirmLabel: 'Buka WhatsApp',
                previewText: waText,
                confirmHref: waHref,
              });
            }}
            className="min-h-[42px] px-3 rounded-xl bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <MessageCircle size={15} />
            <span className="truncate">Buka WhatsApp</span>
          </button>

          <button
            type="button"
            disabled={isOffline}
            onClick={() => confirmAction({ tone: 'primary', title: 'Salin Ringkasan', description: 'Teks disalin ke clipboard perangkat, bukan dikirim ke pelanggan. Tempel sendiri di percakapan yang sesuai. Jika penyalinan gagal, salin teks dari pratinjau.', previewText: waText, confirmLabel: 'Salin', onConfirm: handleCopyWaDraft })}
            className="min-h-[42px] px-3 rounded-xl bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-text)] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
          >
            {copiedWa ? <Check size={15} className="text-[var(--tl-secondary)]" /> : <Copy size={15} />}
            <span>{copiedWa ? 'Tersalin' : 'Salin Ringkasan'}</span>
          </button>
        </div>
        </> : <p className="text-[11px] text-[var(--tl-text-variant)]">Ringkasan pelanggan tersedia setelah check-out tercatat.</p>}
      </div>

      <ConfirmActionModal request={confirmRequest} onClose={closeConfirm} />
    </div>
  );
};
