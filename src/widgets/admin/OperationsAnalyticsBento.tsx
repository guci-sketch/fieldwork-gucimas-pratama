import { hasActualCheckout } from '@/shared/utils/pdfReportHelpers';
import { formatReportDateWib, formatReportClockWib } from '@/shared/utils/reportPresentation';
import { FINISHED_STATUS_FILTER } from '@/shared/api/adminReportFilters';
import React, { useMemo } from 'react';
import {
  ExecutorStats,
  KPIStats,
  Project,
  Quotation,
  UserLocation,
  WorkReportListItem,
  WorkReportStatus,
} from '@/entities/types';
import {
  BentoErrorState,
  BentoSkeleton,
  formatNumberId,
} from '@/shared/ui/analytics-bento';
import {
  getIndonesianTimeGreeting,
  toLocalDateKey,
} from '@/shared/utils/operationalSummary';
import { getWorkReportStatusMeta } from '@/shared/utils/riskMeta';
import { getServiceTypeMeta } from '@/shared/utils/serviceMeta';
import { dashboardPriorityKind, type DashboardReportData } from './dashboardReportData';

export interface ExecutiveQuotationSummary {
  totalQuotations: number;
  draftCount: number;
  approvedCount: number;
  dealCount: number;
  onOpenQuotations: () => void;
}

export interface OperationsAnalyticsBentoProps {
  summary: KPIStats | null;
  quotationSummary?: ExecutiveQuotationSummary | null;
  reports?: WorkReportListItem[];
  dashboardData: DashboardReportData | null;
  projects?: Project[];
  executors?: ExecutorStats[];
  quotations?: Quotation[];
  userLocations?: UserLocation[];
  companyDisplayName?: string;
  isLoading: boolean;
  isRefreshing?: boolean;
  error: string | null;
  staleRefreshError?: string | null;
  activeStatusFilter: string;
  previousStatusFilter?: string | null;
  onRetry: () => void;
  onRefresh: () => void;
  onSelectStatusFilter: (status: string) => void;
  onUndoStatusFilter?: () => void;
  onOpenReportsTab?: () => void;
  onOpenExecutorsTab?: () => void;
  onOpenProjectsTab?: () => void;
  onOpenQuotationsTab?: () => void;
  onOpenCustomersTab?: () => void;
  onOpenReportDetail: (reportId: string) => void;
}

const fullDateFmt = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export const OperationsAnalyticsBento: React.FC<OperationsAnalyticsBentoProps> = ({
  summary,
  dashboardData,
  companyDisplayName = 'PT Guci Emas Pratama',
  isLoading,
  isRefreshing = false,
  error,
  staleRefreshError,
  onRetry,
  onRefresh,
  onSelectStatusFilter,
  onOpenReportsTab,
  onOpenReportDetail,
}) => {
  const greetingText = useMemo(() => getIndonesianTimeGreeting(new Date()), []);
  const todayFormatted = useMemo(() => {
    const key = toLocalDateKey(new Date());
    const [y, m, d] = key.split('-').map(Number);
    if (!y || !m || !d) return fullDateFmt.format(new Date());
    return fullDateFmt.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
  }, []);

  if (isLoading && (!summary || !dashboardData)) {
    return <BentoSkeleton />;
  }

  if (error && (!summary || !dashboardData)) {
    return <BentoErrorState message={error} onRetry={onRetry} isRetrying={isRefreshing} />;
  }

  if (!summary || !dashboardData) {
    return null;
  }

  const { ready: readyCount, working: workingCount, completed: completedCount,
    flagged: flaggedCount, recent: recentReports, priority: priorityReports } = dashboardData;

  const kpiItems = [
    {
      code: 'READY',
      label: 'Siap Dikerjakan',
      count: readyCount,
      sub: 'Menunggu check-in teknisi',
      onClick: () => {
        onSelectStatusFilter('READY');
      },
    },
    {
      code: 'WORKING',
      label: 'Sedang Berlangsung',
      count: workingCount,
      sub: 'Aktif dikerjakan di lokasi',
      onClick: () => {
        onSelectStatusFilter('WORKING');
      },
    },
    {
      code: 'COMPLETED',
      label: 'Selesai',
      count: completedCount,
      sub: 'Sudah check-out, termasuk yang perlu ditinjau',
      onClick: () => {
        onSelectStatusFilter(FINISHED_STATUS_FILTER);
      },
    },
    {
      code: 'FLAGGED',
      label: 'Perlu Ditinjau',
      count: flaggedCount,
      sub: 'Butuh verifikasi Admin',
      onClick: () => onSelectStatusFilter('FLAGGED'),
    },
  ];

  return (
    <div className="space-y-6">
      <p className="text-xs text-[var(--text-secondary)]">Ringkasan semua periode, perusahaan aktif.</p>
      {staleRefreshError && (
        <div
          role="status"
          className="p-3.5 rounded-xl border border-[var(--status-draft-border)] bg-[var(--status-draft-bg)] text-[var(--status-draft-text)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <span>
            <strong>Data terbaru belum berhasil dimuat:</strong> {staleRefreshError}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="self-start sm:self-auto min-h-10 px-1.5 py-1.5 rounded-lg bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-semibold hover:bg-[var(--bg-tertiary)] transition-colors shrink-0 cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Minimalist Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {greetingText} · {todayFormatted}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] mt-0.5">
            {companyDisplayName}
          </h1>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onOpenReportsTab?.()}
            className="min-h-11 px-4 py-2 rounded-[10px] bg-[#1A5C38] hover:bg-[#13462A] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Lihat Semua Laporan
          </button>
        </div>
      </div>

      {/* 4 Focused KPI Summary Cards with Fieldwork Glassmorphism & Hover Micro-Interactions */}
      <div data-app-tour="dashboard-kpi" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {kpiItems.map(item => (
          <button
            key={item.code}
            type="button"
            onClick={item.onClick}
            className={`kpi-card operations-kpi-card ${item.code.toLowerCase()} group text-left cursor-pointer`}
          >
            <div>
              <span>{item.label}</span>
            </div>
            <strong className="font-mono tabular-nums tracking-tight">
              {formatNumberId(item.count)}
            </strong>
            <small className="group-hover:text-[var(--text-secondary)] transition-colors duration-150">
              {item.sub}
            </small>
          </button>
        ))}
      </div>

      {/* Main Content Split: Recent Work Reports Table + Priority Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Tabel Laporan Kerja Terbaru */}
        <section
          data-app-tour="dashboard-recent-reports"
          className="xl:col-span-8 min-w-0 fw-recent-container clean-card bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden"
        >
          <div className="px-3 sm:px-5 py-3 sm:py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                Laporan Kerja Terbaru
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Kunjungan terakhir untuk perusahaan aktif.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenReportsTab?.()}
              className="min-h-11 px-2 text-xs font-semibold text-[#1A5C38] dark:text-emerald-300 hover:underline shrink-0 cursor-pointer"
            >
              Buka Semua
            </button>
          </div>

          {recentReports.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              Belum ada laporan kerja.
            </div>
          ) : (
            <div>
              <table className="fw-recent-table w-full table-fixed text-left border-collapse">
                <colgroup><col className="w-[31%]" /><col className="w-[21%]" /><col className="w-[19%]" /><col className="w-[18%]" /><col className="w-[11%]" /></colgroup>
                <thead>
                  <tr className="bg-[var(--bg-tertiary)] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                    <th className="py-2.5 px-2 fw-data-cell">Proyek &amp; Pelanggan</th>
                    <th className="py-2.5 px-2 fw-data-cell">Teknisi</th>
                    <th className="py-2.5 px-2 fw-data-cell">Tanggal dibuat / Check-in</th>
                    <th className="py-2.5 px-2 fw-data-cell">Status</th>
                    <th className="py-2.5 px-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {recentReports.map(rep => {
                    const statusMeta = getWorkReportStatusMeta(rep.status as WorkReportStatus);
                    const serviceMeta = getServiceTypeMeta(rep.project.serviceType);
                    const dateStr = formatReportDateWib(rep.createdAt, true);
                    const timeStr = rep.checkInAt ? formatReportClockWib(rep.checkInAt) : null;
                    const checkoutMissing = ['COMPLETED', 'REVIEWED'].includes(rep.status) && !hasActualCheckout(rep);

                    return (
                      <tr
                        key={rep.id}
                        onClick={() => onOpenReportDetail(rep.id)}
                        className="hover:bg-[var(--bg-tertiary)]/60 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-2 align-top fw-data-cell">
                          <div className="font-semibold text-[var(--text-primary)] break-words [overflow-wrap:anywhere]">
                            {rep.project.name}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] break-words [overflow-wrap:anywhere]">
                            {rep.project.clientName || serviceMeta.label}
                          </div>
                        </td>
                        <td className="py-3 px-2 align-top font-medium text-[var(--text-primary)] fw-data-cell">
                          {rep.executor.name}
                        </td>
                        <td className="py-3 px-2 align-top text-[var(--text-secondary)] fw-data-cell tabular-nums">
                          <span>{dateStr}</span>
                          {timeStr && (
                            <span className="text-[var(--text-muted)]"> · {timeStr}</span>
                          )}
                        </td>
                        <td className="py-3 px-2 align-top fw-data-cell">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {statusMeta.label}
                          </span>
                          {checkoutMissing && <span className="block text-[11px] text-[var(--status-flagged-text)]">Check-out belum tercatat</span>}
                        </td>
                        <td className="py-2 px-1 align-top text-right">
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              onOpenReportDetail(rep.id);
                            }}
                            className="min-h-11 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] font-semibold text-xs transition-colors cursor-pointer"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="fw-recent-compact divide-y divide-[var(--border-subtle)]">
                {recentReports.map(rep => (
                  <div key={rep.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-3 items-center">
                    <div className="min-w-0 fw-data-cell text-xs space-y-1">
                      <p className="font-semibold text-[var(--text-primary)]">{rep.project.name}</p>
                      <p className="text-[var(--text-secondary)]">{rep.project.clientName || getServiceTypeMeta(rep.project.serviceType).label}</p>
                      <p className="text-[var(--text-secondary)]">{rep.executor.name} · {formatReportDateWib(rep.createdAt, true)}{rep.checkInAt ? ' · '+formatReportClockWib(rep.checkInAt) : ''}</p>
                      <p className="font-medium">{getWorkReportStatusMeta(rep.status as WorkReportStatus).label}</p>
                      {['COMPLETED','REVIEWED'].includes(rep.status) && !hasActualCheckout(rep) && <p className="text-[var(--status-flagged-text)]">Check-out belum tercatat</p>}
                    </div>
                    <button type="button" onClick={() => onOpenReportDetail(rep.id)} className="min-h-11 px-3 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold">Detail</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right 4 Columns: Panel Perlu Tindakan & Aktivitas */}
        <section
          data-app-tour="dashboard-priority"
          className="xl:col-span-4 clean-card bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                Perlu Tindakan
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Maksimal 4 laporan, risiko tertinggi dahulu.
              </p>
            </div>
            {flaggedCount > 0 && (
              <button
                type="button"
                onClick={() => onSelectStatusFilter('FLAGGED')}
                className="text-xs font-semibold text-[#943838] hover:underline cursor-pointer"
              >
                {flaggedCount} Perlu Ditinjau
              </button>
            )}
          </div>

          {priorityReports.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">
              Tidak ada laporan prioritas atau yang sedang dikerjakan.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {priorityReports.map(rep => {
                const priority = dashboardPriorityKind(rep);
                if (!priority) return null;
                const needsAttention = priority.rank > 1;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => onOpenReportDetail(rep.id)}
                    className="w-full py-3 first:pt-0 last:pb-0 text-left flex items-start justify-between gap-3 hover:opacity-85 transition-opacity cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {rep.project.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                        {rep.executor.name} · {priority.label}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        needsAttention ? 'text-[#943838]' : 'text-[#1A5C38]'
                      }`}
                    >
                      Buka detail ›
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
