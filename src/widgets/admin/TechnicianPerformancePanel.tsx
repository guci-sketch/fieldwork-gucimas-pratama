import React, { useEffect, useId, useState } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import {
  PERFORMANCE_GRACE_MINUTES, PERFORMANCE_MIN_SAMPLE, PERFORMANCE_SIX_PHOTO_SINCE, PERFORMANCE_WEIGHTS,
  type MetricKey,
  type PerformanceResult,
  type TechnicianPerformance,
} from '@/shared/lib/technicianPerformance';
import { formatReportDateTimeWib } from '@/shared/utils/reportPresentation';

type Period = 7 | 30 | 90;
type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message?: string }
  | { kind: 'ready'; result: PerformanceResult };

const METRICS: ReadonlyArray<{ key: MetricKey; label: string; unit: string }> = [
  { key: 'completion', label: 'Penyelesaian tugas', unit: 'tugas selesai' },
  { key: 'satisfaction', label: 'Kepuasan PIC', unit: 'total bintang' },
  { key: 'punctuality', label: 'Ketepatan waktu', unit: 'tugas tepat waktu' },
  { key: 'documentation', label: 'Dokumentasi kerja', unit: 'laporan dengan foto lengkap' },
  { key: 'procedure', label: 'Kepatuhan prosedur', unit: 'laporan dengan bukti presensi lengkap' },
];
const number = (value: number) => value.toLocaleString('id-ID', { maximumFractionDigits: 1 });
const dateLabel = (date: string, month: 'short' | 'long' = 'short') => new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month, year: 'numeric', timeZone: 'Asia/Jakarta',
}).format(new Date(date + 'T12:00:00+07:00'));
const PAGE_SIZE = 20;
const rowGrid = 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_1.25rem] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1.25rem] items-center gap-x-3 gap-y-2';
const buttonClass = 'min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50';

export function filterPerformanceRows(rows: TechnicianPerformance[], query: string): TechnicianPerformance[] {
  const keyword = query.trim().toLocaleLowerCase('id-ID');
  return rows
    .filter(row => row.name.toLocaleLowerCase('id-ID').includes(keyword))
    .sort((a, b) => a.name.localeCompare(b.name, 'id-ID') || a.id.localeCompare(b.id));
}

function ScoreDetails({ row }: { row: TechnicianPerformance }) {
  return (
    <div className="px-3.5 sm:px-4 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-3">
      {row.score === null && (
        <p className="text-sm text-[var(--text-secondary)]">Skor final belum dihitung. Setiap komponen membutuhkan minimal {PERFORMANCE_MIN_SAMPLE} bukti yang dapat dinilai. Laporan baru berkontribusi setelah tinjauan Admin tercatat sah.</p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
        <span>Sudah ditinjau: {number(row.reviewedJobs)}</span>
        <span>Menunggu pemeriksaan: {number(row.pendingReviewJobs)}</span>
        <span>Belum selesai lewat hari jadwal: {number(row.overdueJobs)}</span>
        {row.invalidReviewJobs > 0 && <span>Catatan tinjauan belum valid: {number(row.invalidReviewJobs)} (tidak dinilai)</span>}
      </div>
      <dl className="divide-y divide-[var(--border-subtle)]">
        {METRICS.map(({ key, label, unit }) => {
          const metric = row.metrics[key];
          return (
            <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-4 gap-y-1 items-start py-3">
              <dt className="text-sm font-semibold text-[var(--text-primary)] min-w-0 [overflow-wrap:anywhere]">{label} <span className="font-normal text-[var(--text-secondary)]">· {PERFORMANCE_WEIGHTS[key]}%</span></dt>
              <dd className="text-right md:col-start-3 md:row-start-1 text-sm font-semibold tabular-nums">
                {metric.value === null ? 'Belum dapat dinilai' : `${number(metric.value)}/100`}
              </dd>
              <dd className="col-span-2 md:col-span-1 md:col-start-2 md:row-start-1 text-sm leading-relaxed text-[var(--text-secondary)] min-w-0 [overflow-wrap:anywhere]">
                {metric.pointsPossible > 0 && <span className="block tabular-nums">{unit[0].toUpperCase() + unit.slice(1)}: {number(metric.pointsEarned)} dari {number(metric.pointsPossible)}</span>}
                <span className="block tabular-nums">Bukti tersedia: {number(metric.sample)} dari {number(metric.eligible)} {key === 'satisfaction' ? 'laporan' : 'tugas'}</span>
                {metric.sample < PERFORMANCE_MIN_SAMPLE && <span className="block">Belum mencapai minimum {PERFORMANCE_MIN_SAMPLE}.</span>}
              </dd>
            </div>
          );
        })}
      </dl>
      {row.excludedLegacyDocumentation > 0 && (
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {number(row.excludedLegacyDocumentation)} laporan lama tidak dinilai untuk komponen dokumentasi, karena aturan 6 foto kerja belum berlaku.
        </p>
      )}
    </div>
  );
}

function ScoreRow({ row }: { row: TechnicianPerformance }) {
  const sufficient = METRICS.filter(({ key }) => row.metrics[key].sample >= PERFORMANCE_MIN_SAMPLE && row.metrics[key].value !== null).length;
  return (
    <li className="min-w-0">
      <details className="group">
        <summary className={`grid ${rowGrid} list-none [&::-webkit-details-marker]:hidden min-h-[60px] px-3.5 sm:px-4 py-3 cursor-pointer hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]`}>
          <span className="col-span-2 lg:col-span-1 min-w-0 [overflow-wrap:anywhere]">
            <span className="sr-only">Teknisi: </span>
            <span className="block text-sm font-semibold text-[var(--text-primary)]">{row.name}</span>
            {!row.isActive && <span className="text-xs text-[var(--text-secondary)]">Akun nonaktif</span>}
          </span>
          <span className="row-start-2 lg:row-start-auto min-w-0">
            <span className="block text-xs text-[var(--text-secondary)] lg:sr-only">Skor final</span>
            <span className={row.score === null ? 'text-sm text-[var(--text-secondary)]' : 'text-lg font-bold tabular-nums text-[var(--text-primary)]'}>
              {row.score === null ? 'Belum cukup data' : <>{number(row.score)}<span className="font-normal text-xs text-[var(--text-secondary)]">/100</span></>}
            </span>
          </span>
          <span className="row-start-2 lg:row-start-auto min-w-0">
            <span className="block text-xs text-[var(--text-secondary)] lg:sr-only">Tugas selesai</span>
            {row.dueJobs ? <span className="text-sm font-semibold tabular-nums">{number(row.completedJobs)} dari {number(row.dueJobs)}</span> : <span className="text-sm text-[var(--text-secondary)]">Belum ada tugas</span>}
            {row.dueJobs > 0 && <span className="block text-xs text-[var(--text-secondary)] [overflow-wrap:anywhere]">{number(row.reviewedJobs)} ditinjau · {number(row.pendingReviewJobs)} menunggu</span>}
          </span>
          <span className="row-start-3 col-span-2 lg:row-start-auto lg:col-span-1 min-w-0">
            <span className="text-xs text-[var(--text-secondary)] lg:sr-only">Komponen cukup data: </span>
            <span className="text-sm font-semibold tabular-nums">{sufficient} dari {METRICS.length}</span>
          </span>
          <ChevronDown size={18} className="col-start-3 row-start-1 lg:col-start-5 lg:row-start-auto shrink-0 group-open:rotate-180 text-[var(--text-secondary)]" aria-hidden="true" />
          <span className="sr-only">Buka atau tutup rincian penilaian</span>
        </summary>
        <ScoreDetails row={row} />
      </details>
    </li>
  );
}

/** Testable read-only rendering: no session access, mutation, export or raw PIC text. */
export function TechnicianPerformanceContent({
  state, query, page, onPageChange, onRetry,
}: {
  state: LoadState;
  query: string;
  page: number;
  onPageChange: (page: number) => void;
  onRetry: () => void;
}) {
  if (state.kind === 'loading') {
    return <p role="status" className="py-10 text-center text-sm text-[var(--text-secondary)]">Memuat evaluasi kinerja...</p>;
  }
  if (state.kind === 'error') {
    return (
      <div role="alert" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
        <p className="text-sm font-semibold">Evaluasi kinerja belum dapat dimuat.</p>
        <p className="text-sm text-[var(--text-secondary)]">{state.message || "Periksa koneksi dan sesi masuk, lalu coba kembali. Jika laporan terlalu banyak, pilih periode lebih singkat."} Skor tidak ditampilkan jika data gagal dimuat.</p>
        <button type="button" className={buttonClass} onClick={onRetry}>Coba lagi</button>
      </div>
    );
  }
  const { result } = state;
  const rows = filterPerformanceRows(result.rows, query);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(start, start + PAGE_SIZE);

  return (
    <div className="space-y-3">
      <div role="status" className="flex flex-wrap items-center justify-between gap-1.5 text-sm text-[var(--text-secondary)]">
        <span>Periode {dateLabel(result.startDate)} – {dateLabel(result.endDate)} (WIB)</span>
        <span>{result.rows.filter(row => row.score !== null).length} dari {result.rows.length} teknisi memiliki skor final</span>
      </div>
      <div className="bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] rounded-xl p-3 sm:p-3.5 text-sm text-[var(--text-secondary)] space-y-1 leading-relaxed">
        <p>Data uji yang belum ditandai dapat ikut terbaca. Pastikan data operasional sudah bersih sebelum memakai skor untuk evaluasi nyata.</p>
        {!result.qaManifestChecked && <p>Daftar data uji belum diperiksa; hanya penanda nama data uji yang dikenali dapat disaring.</p>}
        <p className="tabular-nums">{number(result.excludedQaReports)} laporan data uji dikenali dan tidak dinilai dalam periode ini. Laporan tanpa jadwal yang valid tidak dinilai.</p>
      </div>
      {result.rows.length === 0 ? <p className="py-8 text-center text-sm text-[var(--text-secondary)]">Belum ada akun teknisi yang dapat ditampilkan.</p> :
        rows.length === 0 ? <p className="py-8 text-center text-sm text-[var(--text-secondary)]">Tidak ada teknisi yang sesuai dengan pencarian.</p> : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
            <div aria-hidden="true" className={`hidden lg:grid ${rowGrid} bg-[var(--bg-tertiary)] border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)]`}>
              <span>Teknisi</span><span>Skor final</span><span>Tugas selesai</span><span>Komponen cukup data</span><span />
            </div>
            <ul aria-label="Evaluasi setiap teknisi" className="divide-y divide-[var(--border-subtle)]">
              {visibleRows.map(row => <ScoreRow key={row.id} row={row} />)}
            </ul>
          </div>
        )}
      {rows.length > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-[var(--text-secondary)] tabular-nums">{start + 1}–{Math.min(start + PAGE_SIZE, rows.length)} dari {rows.length} teknisi</p>
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" className={buttonClass} disabled={currentPage === 1} onClick={() => onPageChange(currentPage - 1)}>Sebelumnya</button>
            <span className="text-sm text-[var(--text-secondary)] tabular-nums">Hal. {currentPage}/{pageCount}</span>
            <button type="button" className={buttonClass} disabled={currentPage >= pageCount} onClick={() => onPageChange(currentPage + 1)}>Berikutnya</button>
          </div>
        </div>
      )}
      <p className="text-xs text-[var(--text-secondary)]">Data dimuat: {formatReportDateTimeWib(result.generatedAt)}</p>
    </div>
  );
}

function PerformancePanelScoped({ companyId, actorId, refreshKey = 0 }: {
  companyId: string; actorId: string; refreshKey?: number;
}) {
  const [days, setDays] = useState<Period>(30);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<{ key: string; state: LoadState } | null>(null);
  const periodLabelId = useId();
  const queryLabelId = useId();
  const requestKey = JSON.stringify([companyId, actorId, days, attempt, refreshKey]);
  const state = snapshot?.key === requestKey ? snapshot.state : { kind: 'loading' as const };

  // The key gates display synchronously; stale results are also ignored on cleanup.
  // Import only when this view is opened, to avoid additional reads on other Admin pages.
  useEffect(() => {
    let current = true;
    const controller = new AbortController();
    void import('@/shared/api/technicianPerformance').then(async ({ fetchTechnicianPerformance, PerformanceReadError }) => {
      if (!current) return;
      try {
        const result = await fetchTechnicianPerformance({ companyId, actorId, days, signal: controller.signal });
        if (current) setSnapshot({ key: requestKey, state: { kind: 'ready', result } });
      } catch (error) {
        if (current) setSnapshot({
          key: requestKey,
          state: { kind: 'error', message: error instanceof PerformanceReadError ? error.message : undefined },
        });
      }
    }).catch(() => {
      // A failed module import is not a trusted API explanation.
      if (current) setSnapshot({ key: requestKey, state: { kind: 'error' } });
    });
    return () => { current = false; controller.abort(); };
  }, [companyId, actorId, days, requestKey]);

  const retry = () => { setPage(1); setAttempt(n => n + 1); };
  return (
    <section aria-label="Evaluasi kinerja teknisi" className="clean-card p-3.5 sm:p-5 lg:p-6 space-y-4 min-w-0">
      <div>
        <h3 className="text-base sm:text-lg font-extrabold">Evaluasi Kinerja Teknisi</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">Skor final 0–100 untuk evaluasi internal, bukan keputusan otomatis terhadap anggota tim. Laporan selesai dinilai setelah tinjauan Admin tercatat. Hanya berdasarkan tugas penanggung jawab yang tercatat, bukan seluruh kontribusi anggota tim.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="flex-1 min-w-[min(100%,13rem)]">
          <label htmlFor={queryLabelId} className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Cari teknisi</label>
          <input id={queryLabelId} value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder="Nama teknisi..." className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]" type="search" />
        </div>
        <div className="min-w-0">
          <label htmlFor={periodLabelId} className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Periode (WIB)</label>
          <select id={periodLabelId} value={days} onChange={event => {
            const value = Number(event.target.value);
            if (value === 7 || value === 30 || value === 90) { setDays(value); setPage(1); }
          }} className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
            <option value={7}>7 hari</option><option value={30}>30 hari</option><option value={90}>90 hari</option>
          </select>
        </div>
        <div className="self-end">
          <button type="button" onClick={retry} disabled={state.kind === 'loading'} className={`inline-flex items-center gap-2 ${buttonClass}`}>
            <RefreshCw size={15} aria-hidden="true" /> Muat ulang
          </button>
        </div>
      </div>
      <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <summary className="min-h-[44px] px-3.5 py-3 cursor-pointer font-semibold text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] rounded-xl">Cara menghitung skor</summary>
        <div className="px-3.5 pb-3.5 text-sm leading-relaxed text-[var(--text-secondary)] space-y-2">
          <p>Skor final merupakan jumlah nilai setiap komponen dikalikan bobotnya. Setiap komponen wajib memiliki minimal {PERFORMANCE_MIN_SAMPLE} bukti yang dapat dinilai. Data yang tidak tersedia tidak dianggap bernilai nol; bobot tidak dibagi ulang. Laporan selesai masuk penilaian setelah Admin meninjau dan catatan tinjauan valid. Laporan yang masih menunggu pemeriksaan tidak mengurangi skor.</p>
          <ul className="space-y-1.5">
            <li><strong>Penyelesaian tugas ({PERFORMANCE_WEIGHTS.completion}%)</strong> — jumlah laporan yang sudah ditinjau dibagi jumlah laporan yang sudah ditinjau ditambah tugas belum selesai dari hari sebelumnya. Tugas yang belum selesai hari ini tidak dihitung; laporan selesai menunggu pemeriksaan atau catatan tinjauan belum valid dikecualikan. Jumlah tugas pada daftar adalah indikator progres, bukan skor final.</li>
            <li><strong>Kepuasan PIC ({PERFORMANCE_WEIGHTS.satisfaction}%)</strong> — nilai bintang yang sah dari penilaian penanggung jawab di lokasi, dibandingkan bintang maksimal. Catatan pribadi tidak ditampilkan.</li>
            <li><strong>Ketepatan waktu ({PERFORMANCE_WEIGHTS.punctuality}%)</strong> — check-in sesuai jadwal, dengan toleransi {PERFORMANCE_GRACE_MINUTES} menit. Bukti waktu yang tidak tersedia tidak diberi nilai.</li>
            <li><strong>Dokumentasi kerja ({PERFORMANCE_WEIGHTS.documentation}%)</strong> — catatan jenis dan kelengkapan 6 foto kerja yang tersimpan untuk laporan yang selesai sejak {dateLabel(PERFORMANCE_SIX_PHOTO_SINCE, "long")} (WIB). Laporan sebelum tanggal tersebut dikecualikan untuk komponen ini. Isi atau kualitas foto belum diperiksa.</li>
            <li><strong>Kepatuhan prosedur ({PERFORMANCE_WEIGHTS.procedure}%)</strong> — indikator kelengkapan catatan waktu serta bukti foto check-in dan check-out, bukan penilaian seluruh prosedur kerja. Penanda risiko atau indikasi GPS bukan bukti pelanggaran.</li>
          </ul>
          <p>Urutan teknisi berdasarkan nama, bukan peringkat. Periksa bukti dan konteks setiap tugas sebelum menilai kinerja.</p>
        </div>
      </details>
      <TechnicianPerformanceContent state={state} query={query} page={page} onPageChange={setPage} onRetry={retry} />
    </section>
  );
}

/** Remount on actor/tenant change; the data loader separately enforces Admin scope. */
export function TechnicianPerformancePanel(props: { companyId: string; actorId: string; refreshKey?: number }) {
  return <PerformancePanelScoped key={JSON.stringify([props.companyId, props.actorId])} {...props} />;
}
