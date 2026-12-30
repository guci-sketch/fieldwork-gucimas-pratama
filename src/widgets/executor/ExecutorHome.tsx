import { calculateTechnicianCompletionStats, formatTaskElapsedTime, hasActualCheckout, isTerminalReport, terminalReportLabel } from './taskPerformance';
import { gpsFailureKind, gpsHelp, readFreshDeviceLocation } from '@/shared/utils/deviceGps';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { hasRequiredWorkPhotos, REQUIRED_WORK_PHOTOS_MESSAGE } from '@/shared/utils/galleryPhoto';
import { isUsableLocation, requireUsableLocation } from '@/shared/utils/locationEvidence';
import { attendanceSavedMessage, resolveAttendanceAnchor, resolveFieldSyncStatus } from './fieldAttendanceUi';
import { fieldTaskDate, groupAssignedReportTasks } from './fieldTaskList';
import { technicianDraftKey } from '@/shared/utils/offlineQueuePolicy';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { WorkReport, Project, DocumentationPhoto, PhotoType, PhotoTag } from '@/entities/types';
import { scopeTechnicianData, resolveSelectedTask } from '@/shared/utils/taskAccess';
import { useAuth } from '@/app/providers/AuthContext';
import { useTheme } from '@/shared/hooks/useTheme';
import {
  COLLAPSE_PANEL_VARIANTS,
  MODAL_BACKDROP_VARIANTS,
  MODAL_PANEL_VARIANTS,
  MOTION_EASE,
  MOTION_SPRING,
  createExecutorPageVariants,
  createTabContentVariants,
  getExecutorPageDirection,
  getSegmentDirection,
  getStaggerDelay,
} from '@/shared/lib/motion';
import {
  fetchMyTasksBundle,
  fetchWorkReport,
  checkIn,
  addProgressPhoto,
  checkOut,
  submitTreatment,
  TreatmentInput,
  EvidencePayload,
  AttendanceStateUnknownError,
  reportFieldIssueToDb,
} from '@/shared/api/workReports';
import { AttendanceChallengeUnavailableError } from '@/shared/api/attendanceChallenge';
import { createProject, CreateProjectInput } from '@/shared/api/projects';
import { taskSyncError } from '@/shared/api/taskSync';
import {
  getDeadLetters,
  QueuedAction,
} from '@/shared/utils/offlineQueue';
import { CameraCaptureModal } from '../camera/CameraCaptureModal';
import { CreateProjectModal } from './CreateProjectModal';
import { PhotoViewerModal } from '../common/PhotoViewerModal';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';
import { CustomerReviewFormModal } from './CustomerReviewFormModal';
import { CheckoutHandoffModal } from './CheckoutHandoffModal';
import { buildCheckoutEvidence, matchesPendingCheckout, prepareCheckout, isCheckoutPrepared, sameCheckoutContent, CHECKOUT_STAGE, type CheckoutReviewData, type PendingCheckout } from './checkoutFlow';
import { ClaimableTasksPanel } from './ClaimableTasksPanel';
import { TechnicianWorksheet, WorksheetClientPrefill } from './TechnicianWorksheet';
import { CompletionReportScreen } from './CompletionReportScreen';
import { NotificationsSheet, TechNotificationItem } from './NotificationsSheet';
import { ConfirmActionModal, useConfirmAction } from './ConfirmActionModal';
import { TechnicianSpotlightGuide, TECH_GUIDE_STORAGE_KEY } from './TechnicianSpotlightGuide';
import { WorkHistoryPanel } from './WorkHistoryPanel';
import { groupHistoryReportsByDate } from './workHistoryUtils';
import {
  isConnectionSnapshotUnstable,
  isNetworkOfflineError,
  loadTechnicianDataCache,
  readBrowserConnectionSnapshot,
  saveTechnicianDataCache,
  withNetworkTimeout,
} from './offlineSyncUtils';
import { formatDistance, calculateDistanceMeters } from '@/shared/utils/geo';
import { exportReportToPdf } from '@/shared/utils/pdfExport';
import { formatFileSizeKb } from '@/shared/utils/pdfReportHelpers';
import { postLocation } from '@/shared/api/location';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Clock,
  CloudOff,
  Download,
  ExternalLink,
  HelpCircle,
  History,
  Home,
  LocateFixed,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Navigation,
  Phone,
  PlusCircle,
  RefreshCw,
  Search,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  formatDurationId,
  formatTimeWib,
  formatRecordedTimeWib,
  FIELDWORK_TIMEZONE,
  taskDateKey,
  formatTaskDisplayCode,
  matchesTaskReference,
  selectDayItems,
  selectHomeSchedule,
  getInitials,
  getServiceLabel,
  isSampleCompleteReport,
  isTermiteService,
} from './techLiteUtils';

type TechPage =
  | 'home'
  | 'jobs'
  | 'task-detail'
  | 'gps'
  | 'worksheet'
  | 'completion'
  | 'history'
  | 'profile';

function ServiceLabel({ serviceType }: { serviceType?: string | null }) {
  const isTermite = isTermiteService(serviceType);
  return (
    <span
      className={`text-[11px] font-semibold whitespace-nowrap ${
        isTermite ? 'text-[var(--tl-secondary)]' : 'text-[var(--tl-text-variant)]'
      }`}
    >
      {getServiceLabel(serviceType)}
    </span>
  );
}

function StatusPill({ status, checkOutAt }: Pick<WorkReport, 'status' | 'checkOutAt'>) {
  if (status === 'DRAFT') {
    return <span className="text-[10.5px] font-semibold text-[var(--tl-text-variant)]">Menunggu Admin</span>;
  }
  if (status === 'WORKING') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100/85 text-amber-800 dark:bg-amber-950/45 dark:text-amber-300 text-[10.5px] font-semibold whitespace-nowrap">
        <span>Berlangsung</span>
      </span>
    );
  }
  if (isTerminalReport({status}) && hasActualCheckout({status, checkOutAt}) && status !== 'FLAGGED') {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--tl-secondary)] whitespace-nowrap">
        <CheckCircle2 size={11} />
        <span>{terminalReportLabel({status, checkOutAt})}</span>
      </span>
    );
  }
  if (isTerminalReport({status})) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--tl-error-container)] text-[var(--tl-on-error-container)] text-[10.5px] font-semibold whitespace-nowrap">
        {terminalReportLabel({status, checkOutAt})}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-[10.5px] font-semibold text-[var(--tl-text-variant)] whitespace-nowrap">
      Siap
    </span>
  );
}

function FieldworkBrandLockup() {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div aria-hidden="true" className="brand-mark emerald-bg">
        <span />
        <span />
        <span />
      </div>
      <div className="min-w-0 leading-tight">
        <strong className="block text-[14px] font-bold tracking-tight text-[var(--tl-text)] truncate">
          Fieldwork
        </strong>
        <span className="block text-[10.5px] font-medium text-[var(--tl-text-variant)] truncate">
          PT Guci Emas Pratama
        </span>
      </div>
    </div>
  );
}

function getTimeGreeting(): string {
  const hour = Number(new Intl.DateTimeFormat('en', { hour: '2-digit', hourCycle: 'h23', timeZone: FIELDWORK_TIMEZONE }).format(new Date()));
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

function formatFullDateId(date: Date = new Date()): string {
  return date.toLocaleDateString('id-ID', {
    timeZone: FIELDWORK_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatShortDateId(dateStr?: string | null): string {
  if (!dateStr) return 'Tanggal belum ditetapkan';
  const key = taskDateKey(dateStr);
  if (!key) return 'Tanggal belum ditetapkan';
  return new Date(key + 'T00:00:00Z').toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
}

export const ExecutorHome: React.FC = () => {
  const { user } = useAuth();
  if (!user) return null;
  // Remount when the active technician or company changes; don't flash the prior session.
  return <ExecutorHomeSession key={`${user.uid}:${user.companyId}`} />;
};

const ExecutorHomeSession: React.FC = () => {
  const { user, logout } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();

  const [navState, setNavState] = useState<{ current: TechPage; history: TechPage[] }>({
    current: 'home',
    history: [],
  });
  const page = navState.current;
  const pageRef = useRef(page);
  pageRef.current = page;
  const [guideMode, setGuideMode] = useState<'idle' | 'prompt' | 'tour'>('idle');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isNetworkUnstable, setIsNetworkUnstable] = useState<boolean>(() =>
    isConnectionSnapshotUnstable(readBrowserConnectionSnapshot())
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);

  // Menu Tugas filters (3-Day Temporal Switcher + All fallback)
  const TASK_DAY_ORDER = ['yesterday', 'today', 'tomorrow', 'archive', 'all'] as const;
  const [taskDayTab, setTaskDayTab] = useState<'yesterday' | 'today' | 'tomorrow' | 'archive' | 'all'>('today');
  const [taskDateFilter, setTaskDateFilter] = useState('');
  const [taskDayDir, setTaskDayDir] = useState<-1 | 0 | 1>(0);
  const [expandedJobIds, setExpandedJobIds] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');

  const selectTaskDayTab = useCallback(
    (nextTab: 'yesterday' | 'today' | 'tomorrow' | 'archive' | 'all') => {
      setTaskDateFilter('');
      setTaskDayTab(prev => {
        if (prev === nextTab) return prev;
        setTaskDayDir(getSegmentDirection(TASK_DAY_ORDER, prev, nextTab));
        return nextTab;
      });
    },
    []
  );

  const toggleJobDetails = useCallback((projectId: string) => {
    setExpandedJobIds(prev => ({ ...prev, [projectId]: !prev[projectId] }));
  }, []);

  // Data state
  const [reports, setReports] = useState<WorkReport[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [freshness, setFreshness] = useState<'loading' | 'fresh' | 'stale'>('loading');
  const loadSequence = useRef(0);
  const identity = user ? `${user.companyId}:${user.uid}` : '';
  const identityRef = useRef(identity);
  identityRef.current = identity;
  useEffect(() => { identityRef.current = identity; return () => { identityRef.current = ''; }; }, [identity]);

  // Offline Queue & Storage
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingItems, setPendingItems] = useState<
    Array<{ id: string; action: QueuedAction; reportId: string; queuedAt: string }>
  >([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const attendanceNeedsRefresh = useRef(false);

  // Modals & Interactive States
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [activeCameraAction, setActiveCameraAction] = useState<{
    type: PhotoType;
    report: WorkReport;
    photoTag?: PhotoTag;
  } | null>(null);
  // Only the non-sensitive handoff stage is rendered. PIC answers remain in this ref,
  // scoped by identity + task and never written to local/session storage or offline queues.
  const [checkoutHandoff, setCheckoutHandoff] = useState<
    | { stage: 'PIC'; report: WorkReport; prefill: WorksheetClientPrefill }
    | { stage: 'SIGNED' | 'CHECKOUT'; report: WorkReport }
    | null
  >(null);
  const pendingCheckoutRef = useRef<PendingCheckout | null>(null);
  const checkoutCommitLock = useRef<symbol | null>(null);
  const handoffRevision = useRef(0);
  const savedTreatmentRef = useRef<WorkReport | null>(null);
  const [issueDraft, setIssueDraft] = useState<{reportId: string; kind: string; note: string} | null>(null);
  const issueCommitLock = useRef<symbol | null>(null);
  const [issueSubmitting, setIssueSubmitting] = useState(false);
  useEffect(() => {
    try { sessionStorage.removeItem('fw_checkout'); } catch { /* storage unavailable */ }
    ++handoffRevision.current;
    pendingCheckoutRef.current = null;
    savedTreatmentRef.current = null;
    issueCommitLock.current = null;
    setIssueDraft(null);
    setIssueSubmitting(false);
    checkoutCommitLock.current = null;
    setCheckoutHandoff(null);
    setActiveCameraAction(null);
    return () => { pendingCheckoutRef.current = null; checkoutCommitLock.current = null; };
  }, [identity]);

  const [viewingPhoto, setViewingPhoto] = useState<DocumentationPhoto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showTeamPicker, setShowTeamPicker] = useState(false);

  // Selected items
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const selectedReportIdRef = useRef(selectedReportId);
  selectedReportIdRef.current = selectedReportId;
  // On-demand hydration: hanya unduh payload Base64 foto & tanda tangan saat teknisi membuka 1 laporan spesifik (hemat ~85% Supabase Egress)
  useEffect(() => {
    if (!selectedReportId || !identity || page === 'completion') return;
    const target = reports.find(r => r.id === selectedReportId);
    if (!target) return;
    const needsPhotoHydration = target.photos.some(p => p.url.startsWith('/api/photos/'));
    if (!needsPhotoHydration) return;
    let cancelled = false;
    fetchWorkReport(selectedReportId)
      .then(full => {
        if (!cancelled && identityRef.current === identity) {
          setReports(prev => prev.map(r => (r.id === full.id ? full : r)));
        }
      })
      .catch(err => { if (!cancelled && identityRef.current === identity) reportFailure('TECH_DETAIL_REFRESH',err,'Detail laporan belum dapat dimuat.'); });
    return () => { cancelled = true; };
  }, [selectedReportId, identity, page]);

  const [selectedProjectDetailId, setSelectedProjectDetailId] = useState<string | null>(null);
  const [isViewingHistoryDetail, setIsViewingHistoryDetail] = useState(false);
  const { confirmRequest, confirmAction, closeConfirm } = useConfirmAction();

  const [pageDirection, setPageDirection] = useState<-1 | 0 | 1>(0);

  // Consistent atomic navigation stack & scroll reset across pages/subpages
  const navigateTo = useCallback((nextPage: TechPage, options?: { reset?: boolean }) => {
    setNavState(prev => {
      setPageDirection(getExecutorPageDirection(prev.current, nextPage));
      if (options?.reset) {
        return { current: nextPage, history: [] };
      }
      if (prev.current === nextPage) return prev;
      return {
        current: nextPage,
        history: [...prev.history.slice(-8), prev.current],
      };
    });
  }, []);

  const goBack = useCallback((fallback: TechPage = 'home') => {
    setNavState(prev => {
      if (prev.history.length === 0) {
        setPageDirection(getExecutorPageDirection(prev.current, fallback));
        return { current: fallback, history: [] };
      }
      const prevPage = prev.history[prev.history.length - 1];
      setPageDirection(getExecutorPageDirection(prev.current, prevPage));
      return {
        current: prevPage,
        history: prev.history.slice(0, -1),
      };
    });
  }, []);

  const pageMotionVariants = useMemo(() => createExecutorPageVariants(pageDirection), [pageDirection]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [page]);

  // Gently offer opt-in interactive spotlight tour on first visit once Beranda is clear
  useEffect(() => {
    if (isLoading || page !== 'home' || guideMode !== 'idle') return;
    if (
      showNotifications ||
      showCreateProject ||
      activeCameraAction ||
      checkoutHandoff ||
      viewingPhoto ||
      showChangePassword ||
      confirmRequest
    ) {
      return;
    }
    try {
      if (localStorage.getItem(TECH_GUIDE_STORAGE_KEY)) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setGuideMode('prompt');
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    isLoading,
    page,
    guideMode,
    showNotifications,
    showCreateProject,
    activeCameraAction,
    checkoutHandoff,
    viewingPhoto,
    showChangePassword,
    confirmRequest,
  ]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const refreshQueueState = useCallback(async (): Promise<number> => {
    const owner = identityRef.current;
    // Count only quarantined records demonstrably belonging to this account/company.
    const list = await getDeadLetters().catch(() => []);
    if (owner !== identityRef.current) return 0;
    setPendingCount(list.length);
    setPendingItems(list);
    return list.length;
  }, []);

  const lastLocationRef = useRef<{ latitude: number; longitude: number; timestamp: number } | null>(null);

  const trackLocation = useCallback(() => {
    if (!navigator.geolocation || !navigator.onLine || !identity) return;
    void readFreshDeviceLocation().then(pos => {
        if (!navigator.onLine || identityRef.current !== identity) return;
        const { latitude, longitude, accuracy } = pos.coords;
        if (!isUsableLocation(latitude, longitude, accuracy) || accuracy > 150) return;
        if (lastLocationRef.current) {
          const dist = calculateDistanceMeters(lastLocationRef.current, { latitude, longitude });
          if (dist > 50000) return;
        }
        lastLocationRef.current = { latitude, longitude, timestamp: Date.now() };
        postLocation({ latitude, longitude, accuracy }).catch(err => {
          if (isNetworkOfflineError(err) && navigator.onLine) setIsNetworkUnstable(true);
        });
      }).catch(err => { if (identityRef.current === identity) {
        const kind = gpsFailureKind(err);
        reportFailure('GPS_BACKGROUND_'+kind,err,gpsHelp(kind));
      } });
  }, [identity]);

  useEffect(() => {
    lastLocationRef.current = null;
    trackLocation();
    const interval = setInterval(trackLocation, 45 * 60 * 1000);
    return () => clearInterval(interval);
  }, [trackLocation]);

  const loadData = useCallback(async (): Promise<boolean> => {
    const sequence = ++loadSequence.current;
    const current = () => sequence === loadSequence.current && identityRef.current === identity;
    const uid = user?.uid;
    if (!uid || !user?.companyId || !identity) return false;
    setLoadError(null);
    setFreshness('loading');

    if (!navigator.onLine) {
      setIsOnline(false);
      setFreshness('stale');
      setLoadError('Offline. Jadwal terbaru belum dapat diperiksa.');
      setIsLoading(false);
      return false;
    }

    try {
      const bundle = await withNetworkTimeout(fetchMyTasksBundle(), 8000);
      if (!current()) return false;
      const scoped = scopeTechnicianData(bundle.reports, bundle.projects, uid);
      setReports(scoped.reports);
      setProjects(scoped.projects);
      setIsNetworkUnstable(isConnectionSnapshotUnstable(readBrowserConnectionSnapshot()));
      setLastSyncedAt(new Date().toISOString());
      setFreshness('fresh');
      attendanceNeedsRefresh.current = false;
      saveTechnicianDataCache(uid, user.companyId, scoped.reports, scoped.projects);
      return true;
    } catch (err) {
      if (!current()) return false;
      const failure = taskSyncError('sync', err);
      reportFailure('TASK_SYNC',err,'Sinkronisasi tugas gagal.');
      if (isNetworkOfflineError(failure)) {
        if (!navigator.onLine) setIsOnline(false);
        else setIsNetworkUnstable(true);
      }
      // Keep the last known same-account view. Never replace a just-committed report with an old cache.
      setFreshness('stale');
      setLoadError(failure.message);
      return false;
    } finally {
      if (current()) setIsLoading(false);
    }
  }, [identity, user?.uid]);

  useEffect(() => {
    // Render only this identity's last-known data, never another account's state.
    setReports([]);
    setProjects([]);
    setLastSyncedAt(null);
    setSelectedReportId(null);
    setSelectedProjectDetailId(null);
    setPendingCount(0);
    setPendingItems([]);
    setIsLoading(true);
    if (user?.uid) {
      const cached = loadTechnicianDataCache(user.uid, user.companyId);
      if (cached) {
        const scoped = scopeTechnicianData(cached.reports, cached.projects, user.uid);
        setReports(scoped.reports);
        setProjects(scoped.projects);
        setLastSyncedAt(cached.savedAt);
        setIsLoading(false);
      }
    }
    void loadData();
    void refreshQueueState();
    return () => { loadSequence.current++; };
  }, [loadData, refreshQueueState, identity]);

  const attemptSync = useCallback(async (opts?: { silentOnUnstable?: boolean }) => {
    if (!navigator.onLine) {
      setIsOnline(false);
      if (!opts?.silentOnUnstable) showToast('Offline. Muat ulang saat internet tersedia; kehadiran tidak dikirim offline.');
      return;
    }

    setIsSyncing(true);
    try {
      const count = await refreshQueueState();
      const refreshed = await loadData();
      if (!opts?.silentOnUnstable) {
        showToast(count > 0
          ? `${refreshed ? 'Jadwal terbaru dimuat.' : 'Jadwal belum dimuat ulang.'} ${count} antrean lama perlu ditangani bersama Admin, tidak dikirim otomatis.`
          : refreshed ? 'Jadwal dan laporan terbaru dimuat.' : 'Gagal memuat data terbaru. Menampilkan data terakhir jika tersedia.');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [loadData, refreshQueueState, showToast]);

  useEffect(() => {
    const updateConnectionQuality = () => {
      setIsNetworkUnstable(isConnectionSnapshotUnstable(readBrowserConnectionSnapshot()));
    };
    const onOnline = () => {
      setIsOnline(true);
      updateConnectionQuality();
      attemptSync({ silentOnUnstable: true });
    };
    const onOffline = () => { setIsOnline(false); setFreshness('stale'); };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const nav = navigator as Navigator & {
      connection?: EventTarget;
      mozConnection?: EventTarget;
      webkitConnection?: EventTarget;
    };
    const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
    conn?.addEventListener?.('change', updateConnectionQuality);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      conn?.removeEventListener?.('change', updateConnectionQuality);
    };
  }, [attemptSync]);

  // Each view derives elapsed time from its own report, using a shared clock.
  const hasWorkingTask = reports.some(r => r.status === 'WORKING' && r.checkInAt);
  const [clockNow, setClockNow] = useState(Date.now);
  useEffect(() => {
    if (!hasWorkingTask) return;
    const tick = () => setClockNow(Date.now());
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [hasWorkingTask]);

  const activeTaskReport = resolveSelectedTask(reports, selectedReportId);
  // Background refresh or task navigation can invalidate the handoff; never carry a PIC
  // signature or rating over to a different task or to an obsolete/non-working report.
  useEffect(() => {
    if (!checkoutHandoff || checkoutCommitLock.current) return;
    if (page === 'worksheet' && activeTaskReport?.id === checkoutHandoff.report.id &&
        activeTaskReport.status === 'WORKING' && hasRequiredWorkPhotos(activeTaskReport.photos) && sameCheckoutContent(checkoutHandoff.report, activeTaskReport)) return;
    ++handoffRevision.current;
    pendingCheckoutRef.current = null;
    setCheckoutHandoff(null);
    setActiveCameraAction(null);
    setActionError('Status atau isi laporan berubah. Periksa kembali daftar tugas.');
  }, [checkoutHandoff, page, activeTaskReport]);


  if (!user) return null;

  const activeQueueJobs = reports.filter(r => r.status === 'WORKING' || r.status === 'READY');
  const completedJobs = reports.filter(hasActualCheckout);
  const terminalJobs = reports.filter(isTerminalReport);
  const openTerminalReport = (rep: WorkReport) => {
    setSelectedProjectDetailId(rep.projectId);
    setSelectedReportId(rep.id);
    setIsViewingHistoryDetail(hasActualCheckout(rep));
    navigateTo(hasActualCheckout(rep) ? 'completion' : 'task-detail');
  };

  // Prioritise an ongoing job, then today's scheduled tasks. Archived work remains in the task list.
  const projectsById = new Map(projects.map(project => [project.id, project]));
  const homeDate = (job: WorkReport) => fieldTaskDate(job, projectsById.get(job.projectId));
  const { primary: homePrimaryTask, upcoming: upcomingHomeJobs } = selectHomeSchedule(activeQueueJobs, homeDate);

  const categorizedProjects = useMemo(() => groupAssignedReportTasks(reports, projects), [projects, reports]);

  // Filtered Projects for "Tugas" tab
  const filteredDayTasks = useMemo(() => {
    const source =
      selectDayItems(categorizedProjects, taskDayTab, taskDateFilter, ({ project, report }) => fieldTaskDate(report, project));

    const q = searchQuery.trim().toLowerCase();
    if (!q) return source;
    return source.filter(({ project, report }) => {
      return (
        project.projectName.toLowerCase().includes(q) ||
        (project.clientName && project.clientName.toLowerCase().includes(q)) ||
        project.address.toLowerCase().includes(q) ||
        matchesTaskReference(report?.id || project.id, q)
      );
    });
  }, [categorizedProjects, taskDayTab, taskDateFilter, searchQuery]);

  // Recent completed reports categorized by date for Beranda quick tracking
  const recentHistoryGroups = useMemo(() => {
    const groups = groupHistoryReportsByDate(terminalJobs);
    const preview: typeof groups = [];
    let count = 0;
    for (const g of groups) {
      if (count >= 3) break;
      const take = g.reports.slice(0, 3 - count);
      if (take.length > 0) {
        preview.push({ ...g, reports: take, count: g.count });
        count += take.length;
      }
    }
    return preview;
  }, [terminalJobs]);

  // Count finished work by the recorded check-out month in WIB, not when scheduled.
  const monthlyStats = calculateTechnicianCompletionStats(reports, new Date());

  // Interactive Notifications
  const notificationItems: TechNotificationItem[] = useMemo(() => {
    const list: TechNotificationItem[] = [];
    if (pendingCount > 0) {
      list.push({
        id: 'notif-offline-queue',
        category: 'system',
        title: `${pendingCount} antrean lama perlu ditangani`,
        subtitle: 'Tidak dikirim ulang otomatis. Koordinasikan dengan Admin.',
        timeLabel: 'Antrean',
        unread: true,
        onPress: () => {
          if (isOnline) handleRequestSync();
          else navigateTo('profile', { reset: true });
        },
      });
    }
    activeQueueJobs.slice(0, 4).forEach(job => {
      list.push({
        id: `notif-task-${job.id}`,
        category: 'task',
        title: job.status === 'WORKING' ? `Lanjutkan: ${job.projectName}` : `Tugas baru: ${job.projectName}`,
        subtitle: `${job.clientName || 'Pelanggan'} · ${formatShortDateId(homeDate(job))} · ${(job.scheduledStartTime ? formatTimeWib(job.scheduledStartTime) : 'Jadwal belum tercatat')}`,
        timeLabel: job.status === 'WORKING' ? 'Aktif' : 'Hari ini',
        unread: true,
        onPress: () => {
          setSelectedReportId(job.id);
          setSelectedProjectDetailId(job.projectId);
          setIsViewingHistoryDetail(false);
          navigateTo(job.status === 'WORKING' ? 'worksheet' : 'task-detail');
        },
      });
    });
    terminalJobs.slice(0, 3).forEach(rep => {
      list.push({
        id: `notif-done-${rep.id}`,
        category: 'system',
        title: `${terminalReportLabel(rep)}: ${rep.projectName}`,
        subtitle: hasActualCheckout(rep) ? `${rep.photos.length} foto bukti · Lihat detail pekerjaan` : 'Lihat detail status tugas',
        timeLabel: formatShortDateId(rep.checkOutAt),
        unread: false,
        onPress: () => openTerminalReport(rep),
      });
    });
    return list;
  }, [pendingCount, isOnline, activeQueueJobs, terminalJobs, navigateTo]);

  const unreadNotifCount = notificationItems.filter(n => n.unread).length;

  // Handlers
  const openIssue = (report: WorkReport) => {
    if (!['READY','WORKING'].includes(report.status) || issueCommitLock.current || checkoutHandoff || activeCameraAction) return;
    setIssueDraft({reportId: report.id, kind: 'Akses lokasi', note: ''});
    setActionError(null);
  };
  const submitIssue = async () => {
    if (!issueDraft || !issueDraft.note.trim() || issueCommitLock.current) return;
    const issue = issueDraft;
    if (!navigator.onLine || attendanceNeedsRefresh.current || freshness !== 'fresh') {
      setIssueDraft(null);
      setActionError('Sambungkan internet dan muat ulang status tugas sebelum melaporkan kendala.');
      return;
    }
    const lock = Symbol('field-issue');
    issueCommitLock.current = lock;
    setIssueSubmitting(true);
    try {
      const latest = await fetchWorkReport(issue.reportId);
      if (identityRef.current !== identity || issueCommitLock.current !== lock) return;
      if (!['READY','WORKING'].includes(latest.status)) {
        setReports(prev => prev.map(r => r.id === latest.id ? latest : r));
        setActionError('Status tugas telah berubah. Periksa kembali detail tugas.');
        setIssueDraft(null);
        return;
      }
      await reportFieldIssueToDb(issue.reportId, issue.kind, issue.note);
      const receipt = await fetchWorkReport(issue.reportId);
      if (identityRef.current !== identity || issueCommitLock.current !== lock) return;
      if (receipt.status !== 'FLAGGED' || !receipt.riskEvents.some(e => e.eventType === 'FIELD_ISSUE_ESCALATION' && e.actualValue === issue.kind && e.description === issue.note.trim())) {
        throw new Error('Receipt not confirmed');
      }
      setIssueDraft(null);
      ++loadSequence.current;
      setIsLoading(false);
      setReports(prev => prev.map(r => r.id === receipt.id ? receipt : r));
      openTerminalReport(receipt);
      showToast('Kendala tercatat. Admin dapat meninjau tugas ini.');
      await loadData();
    } catch (error) {
      if (identityRef.current !== identity || issueCommitLock.current !== lock) return;
      setIssueDraft(null);
      attendanceNeedsRefresh.current = true;
      setFreshness('stale');
      navigateTo('jobs', {reset: true});
      setActionError(reportFailure('FIELD_ISSUE_RECEIPT', error,
        'Pengiriman kendala belum terkonfirmasi. Muat ulang status tugas sebelum mencoba kembali.').message);
      await loadData();
    } finally {
      if (issueCommitLock.current === lock) {
        issueCommitLock.current = null;
        setIssueSubmitting(false);
      }
    }
  };

  const handleCreateProjectSubmit = async (data: CreateProjectInput) => {
    await createProject(data);
    setShowCreateProject(false);
    const refreshed = await loadData();
    showToast(refreshed ? 'Lokasi tugas baru berhasil ditambahkan.' : 'Lokasi tugas tersimpan. Daftar terbaru belum dapat dimuat.');
  };

  const handleCaptureComplete = async (capturedData: {
    photoBlob: Blob;
    photoSource?: 'GALLERY';
    latitude: number;
    longitude: number;
    accuracy: number;
  }) => {
    if (identityRef.current !== identity || !identity || !activeCameraAction) throw new Error('Tugas tidak tersedia. Buka kembali tugas.');
    const { type, report, photoTag } = activeCameraAction;
    if (capturedData.photoSource === 'GALLERY' && type !== 'PROGRESS') throw new Error('Presensi memerlukan foto baru dari kamera.');
    setActionError(null);
    if (!navigator.onLine) throw new Error('Internet wajib untuk menyimpan bukti GPS dan foto. Sambungkan internet lalu ambil ulang.');
    if (attendanceNeedsRefresh.current) throw new Error('Hasil sebelumnya belum terkonfirmasi. Tutup kamera lalu muat ulang tugas.');
    requireUsableLocation(capturedData);

    const evidence: EvidencePayload = {
      ...capturedData,
      capturedAt: new Date().toISOString(),
      photoTag,
    };
    try {
      if (type === 'CHECK_IN') {
        const updated = await checkIn(report.id, evidence);
        const refreshed = await loadData();
        if (identityRef.current !== identity) return;
        if (!refreshed) setReports(prev => prev.map(r => r.id === updated.id ? updated : r));
        setActiveCameraAction(null);
        setSelectedReportId(updated.id);
        setSelectedProjectDetailId(updated.projectId);
        navigateTo('worksheet', { reset: true });
        showToast(attendanceSavedMessage(type, refreshed,
          updated.checkInValid !== true || resolveAttendanceAnchor(updated).provisional));
      } else if (type === 'PROGRESS') {
        const updated = await addProgressPhoto(report.id, evidence);
        const refreshed = await loadData();
        if (identityRef.current !== identity) return;
        if (!refreshed) setReports(prev => prev.map(r => r.id === updated.id ? updated : r));
        setActiveCameraAction(null);
        showToast(attendanceSavedMessage(type, refreshed, false));
      } else {
        // Checkout is the last capture; the PIC form must be complete and bound to this task.
        if (checkoutCommitLock.current) return;
        if (!matchesPendingCheckout(pendingCheckoutRef.current, identityRef.current, report.id)) {
          throw new Error('Data pengesahan tidak tersedia. Kembali ke lembar kerja.');
        }
        const fullEvidence = buildCheckoutEvidence(pendingCheckoutRef.current, identity, report.id, evidence);
        const lock = Symbol('checkout');
        checkoutCommitLock.current = lock;
        try {
          const latest = await fetchWorkReport(report.id);
          if (identityRef.current !== identity || selectedReportIdRef.current !== report.id || pageRef.current !== 'worksheet') return;
          if (!checkoutHandoff || !hasRequiredWorkPhotos(latest.photos) || !sameCheckoutContent(checkoutHandoff.report, latest)) {
            pendingCheckoutRef.current = null;
            setCheckoutHandoff(null);
            setActiveCameraAction(null);
            setReports(prev => prev.map(r => r.id === latest.id ? latest : r));
            setActionError(!hasRequiredWorkPhotos(latest.photos) ? REQUIRED_WORK_PHOTOS_MESSAGE : 'Isi laporan telah berubah. Periksa ulang lembar kerja dan minta tanda tangan pelanggan kembali.');
            return;
          }
          const completed = await checkOut(report.id, fullEvidence);
          if (identityRef.current !== identity) return;
          pendingCheckoutRef.current = null;
          setCheckoutHandoff(null);
          setActiveCameraAction(null);
          try { localStorage.removeItem(technicianDraftKey(user.uid, user.companyId, report.id)); } catch { /* storage unavailable */ }
          // The mutation has committed; leave the worksheet before refreshing so it cannot
          // be submitted again and a later list-fetch failure never looks like a failed check-out.
          setReports(prev => prev.map(r => r.id === completed.id ? completed : r));
          setSelectedReportId(completed.id);
          setIsViewingHistoryDetail(false);
          navigateTo('completion', { reset: true });
          let refreshed = false;
          try { refreshed = await loadData(); } catch { /* acknowledged data already rendered */ }
          if (identityRef.current !== identity) return;
          showToast(attendanceSavedMessage(type, refreshed, completed.status === 'FLAGGED'));
        } finally {
          if (checkoutCommitLock.current === lock) checkoutCommitLock.current = null;
        }
      }
    } catch (err) {
      // Challenge preparation failed before any attendance mutation. Keep the
      // signed worksheet and existing handoff; CameraCaptureModal can recapture.
      if (err instanceof AttendanceChallengeUnavailableError) {
        if (identityRef.current !== identity) return;
        throw err;
      }
      if (err instanceof AttendanceStateUnknownError || isNetworkOfflineError(err)) {
        if (identityRef.current !== identity) return;
        reportFailure('ATTENDANCE_RECONCILE',err,'Presensi belum dapat dipastikan.');
        attendanceNeedsRefresh.current = true;
        setFreshness('stale');
        setActiveCameraAction(null);
        if (type === 'CHECK_OUT') {
          pendingCheckoutRef.current = null;
          setCheckoutHandoff(null);
        }
        if (type !== 'PROGRESS') navigateTo('jobs', { reset: true });
        setActionError(err instanceof AttendanceStateUnknownError
          ? err.message
          : 'Koneksi terputus. Bukti belum dapat dipastikan tersimpan. Muat ulang status tugas sebelum mengambil bukti baru.');
        await loadData();
        return;
      }
      throw new Error(reportFailure('FIELD_CAPTURE_' + type,err,'Foto belum dapat disimpan. Periksa koneksi dan coba lagi.').message);
    }
  };

  const handleSaveTreatmentFromWorksheet = async (input: TreatmentInput) => {
    if (!activeTaskReport) throw new Error('Tugas tidak tersedia.');
    if (!navigator.onLine) throw new Error('Internet wajib untuk mengirim laporan. Draf lembar kerja tetap lokal dan belum terkirim.');
    try {
      const updated = await submitTreatment(activeTaskReport.id, input);
      if (identityRef.current === identity) savedTreatmentRef.current = updated;
      const refreshed = await loadData();
      if (identityRef.current !== identity) return;
      if (!refreshed) {
        setReports(prev => prev.map(r => r.id === updated.id ? updated : r));
        showToast('Data laporan tersimpan. Daftar terbaru belum dapat dimuat.');
      }
      setSelectedReportId(updated.id);
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        throw new Error('Koneksi terputus. Laporan belum dapat dipastikan terkirim; periksa status sebelum mencoba lagi.');
      }
      throw err;
    }
  };

  const handleProceedToClientSign = async (prefill: WorksheetClientPrefill) => {
    if (identityRef.current !== identity || checkoutHandoff || activeCameraAction || checkoutCommitLock.current) return;
    if (!activeTaskReport || activeTaskReport.status !== 'WORKING') {
      setActionError('Status tugas telah berubah. Periksa kembali daftar tugas.');
      return;
    }
    if (attendanceNeedsRefresh.current) {
      setActionError('Hasil presensi sebelumnya belum terkonfirmasi. Muat ulang tugas sebelum melanjutkan.');
      return;
    }
    if (!navigator.onLine) {
      setActionError('Sambungkan internet untuk melanjutkan pengesahan laporan.');
      return;
    }
    pendingCheckoutRef.current = null;
    setActionError(null);
    setGuideMode('idle');
    const saved = savedTreatmentRef.current;
    savedTreatmentRef.current = null;
    const basis = saved?.id === activeTaskReport.id ? saved : activeTaskReport;
    const revision = ++handoffRevision.current;
    const latest = await fetchWorkReport(basis.id);
    if (identityRef.current !== identity || selectedReportIdRef.current !== basis.id || pageRef.current !== 'worksheet' || handoffRevision.current !== revision) return;
    setReports(prev => prev.map(r => r.id === latest.id ? latest : r));
    if (!hasRequiredWorkPhotos(latest.photos)) {
      setActionError(REQUIRED_WORK_PHOTOS_MESSAGE);
      return;
    }
    if (!sameCheckoutContent(basis, latest)) {
      setActionError('Isi laporan telah berubah. Periksa lembar kerja sebelum meminta tanda tangan pelanggan.');
      return;
    }
    setCheckoutHandoff({ stage: 'PIC', report: latest, prefill });
  };

  const handleCustomerReviewSubmit = async (review: CheckoutReviewData) => {
    if (identityRef.current !== identity || checkoutHandoff?.stage !== 'PIC' ||
        activeTaskReport?.id !== checkoutHandoff.report.id || activeTaskReport.status !== 'WORKING') {
      throw new Error('Tugas telah berubah. Buka kembali lembar kerja.');
    }
    if (attendanceNeedsRefresh.current) throw new Error('Muat ulang tugas sebelum menyelesaikan laporan.');
    if (!navigator.onLine) throw new Error('Sambungkan internet untuk melanjutkan.');
    const { report, prefill } = checkoutHandoff;
    const revision = handoffRevision.current;
    const latest = await fetchWorkReport(report.id);
    if (identityRef.current !== identity || selectedReportIdRef.current !== report.id || pageRef.current !== 'worksheet' || handoffRevision.current !== revision) throw new Error('Tugas telah berubah.');
    if (!hasRequiredWorkPhotos(latest.photos) || !sameCheckoutContent(report, latest)) {
      pendingCheckoutRef.current = null;
      setCheckoutHandoff(null);
      setReports(prev => prev.map(r => r.id === latest.id ? latest : r));
      setActionError(!hasRequiredWorkPhotos(latest.photos) ? REQUIRED_WORK_PHOTOS_MESSAGE : 'Isi laporan telah berubah. Periksa ulang lembar kerja dan minta tanda tangan pelanggan kembali.');
      throw new Error('Isi laporan telah berubah.');
    }
    pendingCheckoutRef.current = prepareCheckout({ identity, reportId: report.id, prefill, review });
    // Unmount the PIC modal immediately. No review is displayed while the technician captures.
    setCheckoutHandoff({ stage: CHECKOUT_STAGE.afterPicConfirmed, report });
  };

  const handleShowCheckout = () => {
    if (checkoutHandoff?.stage !== 'SIGNED' || checkoutCommitLock.current || activeCameraAction || !navigator.onLine) return;
    const { report } = checkoutHandoff;
    if (!matchesPendingCheckout(pendingCheckoutRef.current, identity, report.id) ||
        activeTaskReport?.id !== report.id || activeTaskReport.status !== 'WORKING' || !hasRequiredWorkPhotos(activeTaskReport.photos) || attendanceNeedsRefresh.current) {
      pendingCheckoutRef.current = null; setCheckoutHandoff(null);
      setActionError('Status tugas telah berubah. Muat ulang tugas sebelum melanjutkan.');
      return;
    }
    setCheckoutHandoff({ stage: CHECKOUT_STAGE.afterDocumentationRequested, report });
  };

  const handleOpenCheckoutCamera = () => {
    if (checkoutHandoff?.stage !== 'CHECKOUT' || checkoutCommitLock.current || activeCameraAction || !navigator.onLine) return;
    const { report } = checkoutHandoff;
    if (!matchesPendingCheckout(pendingCheckoutRef.current, identity, report.id) ||
        activeTaskReport?.id !== report.id || activeTaskReport.status !== 'WORKING' || !hasRequiredWorkPhotos(activeTaskReport.photos) || attendanceNeedsRefresh.current) {
      pendingCheckoutRef.current = null;
      setCheckoutHandoff(null);
      setActionError('Status tugas telah berubah. Muat ulang tugas sebelum melanjutkan.');
      return;
    }
    setActiveCameraAction({ type: 'CHECK_OUT', report: activeTaskReport });
  };

  const handleReturnToWorksheet = () => {
    if (checkoutCommitLock.current || checkoutHandoff?.stage !== 'CHECKOUT') return;
    setCheckoutHandoff({ stage: CHECKOUT_STAGE.afterDocumentationDismissed, report: checkoutHandoff.report });
    setActiveCameraAction(null);
  };
  const handleInvalidateCheckout = () => {
    if (checkoutCommitLock.current || checkoutHandoff?.stage !== 'SIGNED') return;
    ++handoffRevision.current;
    pendingCheckoutRef.current = null;
    setCheckoutHandoff(null);
  };

  const handleRequestSync = () => {
    if (isSyncing) return;
    if (pendingCount > 0) {
      confirmAction({
        tone: 'warning',
        title: 'Muat Ulang Jadwal?',
        description:
          'Antrean lama tidak dikirim otomatis untuk mencegah data ganda. Koordinasikan penanganannya dengan Admin.',
        details: [
          { label: 'Data Tertunda', value: `${pendingCount} antrean` },
          { label: 'Koneksi', value: isOnline ? 'Online' : 'Offline' },
        ],
        confirmLabel: 'Ya, Muat Ulang',
        cancelLabel: 'Nanti Saja',
        onConfirm: () => attemptSync(),
      });
      return;
    }
    confirmAction({
      tone: 'primary',
      title: 'Sinkronkan Data Lapangan?',
      description: 'Memuat ulang jadwal tugas dan status laporan terbaru dari server.',
      details: [{ label: 'Status Koneksi', value: isOnline ? 'Online' : 'Offline' }],
      confirmLabel: 'Ya, Muat Ulang',
      cancelLabel: 'Batal',
      onConfirm: () => attemptSync(),
    });
  };

  const handleRequestLogout = () => {
    confirmAction({
      tone: 'danger',
      title: 'Keluar dari Akun Teknisi?',
      description:
        pendingCount > 0
          ? `Masih ada ${pendingCount} data antrean offline yang belum terkirim. Anda dapat keluar sekarang, namun antrean lama tidak dikirim otomatis; koordinasikan dengan Admin.`
          : 'Sesi Anda pada perangkat ini akan diakhiri dan diarahkan kembali ke halaman masuk.',
      details: [
        { label: 'Akun Teknisi', value: user.name },
        {
          label: 'Antrean Offline',
          value: pendingCount > 0 ? `${pendingCount} belum terkirim` : 'Tidak ada antrean akun yang terdeteksi',
        },
      ],
      confirmLabel: 'Ya, Keluar',
      cancelLabel: 'Batal',
      onConfirm: logout,
    });
  };

  const handleRequestCheckInCamera = (report: WorkReport) => {
    if (report.status !== 'READY') {
      setActionError('Check-in hanya tersedia untuk tugas siap dikerjakan.');
      return;
    }
    if (attendanceNeedsRefresh.current) {
      setActionError('Hasil presensi sebelumnya belum terkonfirmasi. Muat ulang tugas sebelum melanjutkan.');
      return;
    }
    if (!navigator.onLine) {
      setActionError('Internet wajib untuk check-in. Sambungkan internet lalu coba lagi.');
      return;
    }
    const anchor = resolveAttendanceAnchor(report);
    confirmAction({
      tone: 'primary',
      title: 'Mulai Check-in & Buka Kamera?',
      description:
        anchor.provisional
          ? 'Pin proyek belum ditetapkan. GPS check-in pertama menjadi pin sementara untuk laporan ini saja. Wajib tinjauan Admin.'
          : 'Kamera dan GPS akan mencatat kehadiran. Di luar radius tetap boleh bekerja, tetapi wajib tinjauan Admin.',
      details: [
        { label: 'Nomor Tugas', value: formatTaskDisplayCode(report.id) },
        { label: 'Lokasi', value: report.projectName },
        { label: 'Radius GPS', value: `${report.projectRadius || 100} meter` },
      ],
      confirmLabel: 'Ya, Buka Kamera',
      cancelLabel: 'Batal',
      onConfirm: () => {
        if (!navigator.onLine) throw new Error('Koneksi terputus. Internet wajib untuk check-in.');
        setActiveCameraAction({ type: 'CHECK_IN', report });
      },
    });
  };

  const handleOpenGuidePrompt = () => {
    setGuideMode('prompt');
  };

  const handleStartSpotlightTour = (topic?: string) => {
    const mainTabs = ['home', 'jobs', 'history', 'profile'] as const;
    const isContextual = page === 'worksheet' || page === 'completion';
    let targetPage: TechPage = page;

    if (!isContextual) {
      if (topic && mainTabs.includes(topic as (typeof mainTabs)[number])) {
        targetPage = topic as TechPage;
      } else {
        targetPage = 'home';
      }
    }

    const willNavigate = page !== targetPage;
    if (willNavigate) {
      navigateTo(targetPage, { reset: true });
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    window.setTimeout(() => {
      setGuideMode('tour');
    }, willNavigate ? 120 : 20);
  };

  const markGuideDone = () => {
    try {
      localStorage.setItem(TECH_GUIDE_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleDismissGuide = () => {
    markGuideDone();
    setGuideMode('idle');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCompleteGuide = () => {
    markGuideDone();
    setGuideMode('idle');
    if (!['worksheet', 'completion'].includes(page)) {
      navigateTo('home', { reset: true });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Panduan selesai! Buka lagi kapan saja lewat tombol ? atau menu Profil.');
  };

  const initials = getInitials(user.name);
  const firstName = user.name.split(' ')[0] || 'Teknisi';
  const currentMonthLabel = new Date().toLocaleDateString('id-ID', { timeZone: FIELDWORK_TIMEZONE, month: 'long', year: 'numeric' });

  const activeBottomTabId =
    page === 'jobs' ? 'jobs' : page === 'history' ? 'history' : page === 'profile' ? 'profile' : 'home';

  const isWorkflowSubpage = ['task-detail', 'gps', 'worksheet', 'completion'].includes(page);
  const isAnyModalOpen = Boolean(
    isWorkflowSubpage ||
      activeCameraAction ||
      checkoutHandoff ||
      showCreateProject ||
      viewingPhoto ||
      showChangePassword ||
      showNotifications
  );

  const syncStatus = resolveFieldSyncStatus({
    isOnline,
    isSyncing,
    isNetworkUnstable,
    pendingCount,
    lastSyncedAt,
    freshness,
  });

  // Reusable Frosted Fieldwork Top Header + Sync Status Bar
  const renderLiteHeader = () => (
    <div className="sticky top-0 z-30 shrink-0">
      <header
        className="px-4 h-14 flex items-center justify-between gap-2 backdrop-blur-md"
        style={{
          background: 'color-mix(in srgb, var(--tl-surface) 92%, transparent)',
          boxShadow: 'var(--tl-shadow-head)',
        }}
      >
        <FieldworkBrandLockup />

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="open-guide-btn"
            onClick={handleOpenGuidePrompt}
            aria-label="Buka Panduan Aplikasi"
            title="Panduan Aplikasi"
            className="w-8 h-8 rounded-full bg-[var(--tl-low)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-[var(--tl-text-variant)] hover:text-[var(--tl-text)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            <HelpCircle size={15} />
          </button>

          <button
            type="button"
            data-tour="header-status"
            data-testid="header-sync-status"
            data-sync-state={syncStatus.state}
            onClick={() =>
              syncStatus.state === 'unstable' || pendingCount > 0
                ? attemptSync()
                : setShowNotifications(true)
            }
            aria-label={`Status Sinkronisasi: ${syncStatus.label}`}
            title={syncStatus.detail}
            className={`inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-full border text-[11.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              syncStatus.state === 'offline'
                ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
                : syncStatus.state === 'unstable'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                  : syncStatus.state === 'syncing'
                    ? 'bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
            }`}
          >
            {syncStatus.state === 'syncing' ? (
              <RefreshCw size={12} className="animate-spin shrink-0" />
            ) : (
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  syncStatus.state === 'offline'
                    ? 'bg-rose-500'
                    : syncStatus.state === 'unstable'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
              />
            )}
            <span>{syncStatus.label}</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('profile', { reset: true })}
            aria-label="Buka Profil Teknisi"
            className="w-8 h-8 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[11px] font-bold flex items-center justify-center shadow-xs active:scale-95 transition-transform cursor-pointer"
          >
            {initials}
          </button>
        </div>
      </header>

      {(syncStatus.state === 'unstable' || syncStatus.state === 'offline') && (
        <div
          data-testid="header-sync-bar"
          className={`px-4 py-2 border-b flex items-center justify-between gap-2.5 text-[11.5px] ${
            syncStatus.state === 'offline'
              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
              : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/60 text-amber-950 dark:text-amber-200'
          }`}
        >
          <span className="font-medium leading-snug min-w-0">{syncStatus.detail}</span>
          {syncStatus.showManualSync && (
            <button
              type="button"
              data-testid="header-manual-sync-btn"
              onClick={() => attemptSync()}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--tl-primary)] hover:opacity-95 text-[var(--tl-on-primary)] text-[11px] font-semibold shrink-0 whitespace-nowrap active:scale-95 transition-transform cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={12} className={isSyncing ? 'animate-spin' : ''} />
              <span>Sinkron Data</span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="technician-stage tech-lite-shell">
      {/* Subtle Comforting Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.18, ease: MOTION_EASE.enter }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[110] w-[calc(100%-2rem)] max-w-[400px]"
          >
            <div className="px-4 py-3 rounded-2xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] shadow-xl flex items-center justify-between gap-2 text-xs font-semibold">
              <span className="flex items-center gap-2 min-w-0">
                <Check size={15} className="text-[var(--tl-secondary-container)] shrink-0" />
                <span className="leading-snug">{toastMsg}</span>
              </span>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => setToastMsg(null)}
                className="opacity-80 hover:opacity-100 p-1 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile-First Phone Shell */}
      <div inert={Boolean(issueDraft || (checkoutHandoff && checkoutHandoff.stage !== 'SIGNED'))} className={`phone-app ${isWorkflowSubpage ? 'workflow-mode' : ''}`}>
        <AnimatePresence initial={false}>
          {actionError && (
            <motion.div
              key="action-error-banner"
              variants={COLLAPSE_PANEL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="overflow-hidden px-4 pt-3"
            >
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--tl-error-container)] text-[var(--tl-on-error-container)] text-xs font-semibold flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{actionError}</span>
                </span>
                <button
                  type="button"
                  aria-label="Tutup pesan error"
                  onClick={() => setActionError(null)}
                  className="p-1 cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {!isWorkflowSubpage && renderLiteHeader()}

        <div className="flex-1 flex flex-col overflow-x-clip">
          <motion.div
            key={page}
            initial={pageMotionVariants.initial}
            animate={pageMotionVariants.animate}
            className="flex-1 flex flex-col min-w-0"
          >
        {/* ================================================================= */}
        {/* BERANDA - GUCIMAS FIELD LITE (COLLAPSED + PROGRESSIVE DISCLOSURE) */}
        {/* ================================================================= */}
        {page === 'home' && (
          <>
            <main className="flex-1 px-4 pt-3.5 pb-24 space-y-3.5">
              {/* Greeting + Date + Circular Notification Bell */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-[17px] font-bold tracking-tight text-[var(--tl-text)] leading-snug truncate">
                    {getTimeGreeting()}, {firstName}
                  </h1>
                  <p className="text-[11.5px] font-medium text-[var(--tl-text-variant)] mt-0.5">
                    {formatFullDateId()}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowNotifications(true)}
                  aria-label="Pusat Notifikasi"
                  className="relative w-9 h-9 rounded-full bg-[var(--tl-card)] text-[var(--tl-text)] shadow-[var(--tl-shadow-card)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer shrink-0"
                >
                  <Bell size={17} />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-[var(--tl-surface)]">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>
              </div>

              {/* 3-Column Divided Compact KPI Strip */}
              <section
                data-tour="kpi-strip"
                aria-label="Ringkasan Tugas"
                className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] grid grid-cols-3 divide-x divide-[var(--tl-border)] py-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    selectTaskDayTab('today');
                    navigateTo('jobs', { reset: true });
                  }}
                  className="px-2 text-center cursor-pointer"
                >
                  <strong className="block text-[18px] font-bold font-mono tabular-nums text-[var(--tl-text)] leading-none">
                    {categorizedProjects.today.length}
                  </strong>
                  <span className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mt-1">
                    Hari Ini
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('history', { reset: true })}
                  className="px-2 text-center cursor-pointer"
                >
                  <strong className="block text-[18px] font-bold font-mono tabular-nums text-[var(--tl-secondary)] leading-none">
                    {completedJobs.length}
                  </strong>
                  <span className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mt-1">
                    Selesai (semua)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    selectTaskDayTab('all');
                    navigateTo('jobs', { reset: true });
                  }}
                  className="px-2 text-center cursor-pointer"
                >
                  <strong className="block text-[18px] font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 leading-none">
                    {activeQueueJobs.length}
                  </strong>
                  <span className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mt-1">
                    Aktif (semua)
                  </span>
                </button>
              </section>

              {isLoading && (
                <div className="py-10 rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] text-center text-xs font-medium text-[var(--tl-text-variant)] shadow-[var(--tl-shadow-card)]">
                  Memuat jadwal lapangan hari ini...
                </div>
              )}

              {!isLoading && loadError && (
                <div className="p-4 rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] text-center space-y-2.5">
                  <p className="text-xs text-[var(--tl-text-variant)]">{loadError}</p>
                  <button
                    type="button"
                    onClick={loadData}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-xs font-semibold cursor-pointer"
                  >
                    Muat Ulang
                  </button>
                </div>
              )}

              {/* Primary Active Task Card (Tugas Utama) with Progressive Disclosure */}
              {!isLoading && !loadError && homePrimaryTask && (
                <article
                  data-tour="primary-task"
                  className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] overflow-hidden"
                >
                  {/* Top Soft Header Strip */}
                  <div className="px-4 py-2 bg-[var(--tl-low)] border-b border-[var(--tl-border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-[var(--tl-primary)]">
                        Tugas Utama
                      </span>
                      <span className="text-[var(--tl-outline)]">·</span>
                      <span className="font-mono font-semibold text-[var(--tl-text-variant)]">
                        {formatTaskDisplayCode(homePrimaryTask.id)}
                      </span>
                    </div>
                    <ServiceLabel serviceType={homePrimaryTask.serviceType} />
                  </div>

                  <div className="p-3.5 space-y-3">
                    {/* Structured 2-Cell Status & Geofence Strip */}
                    <div className="grid grid-cols-2 divide-x divide-[var(--tl-border)] rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] text-[11.5px] overflow-hidden">
                      <div className="px-2.5 py-2 flex items-center gap-1.5 min-w-0">
                        <StatusPill status={homePrimaryTask.status} checkOutAt={homePrimaryTask.checkOutAt} />
                        <span className="font-mono font-semibold tabular-nums text-[var(--tl-text-variant)] truncate">
                          {homePrimaryTask.status === 'WORKING'
                            ? formatTaskElapsedTime(homePrimaryTask, clockNow)
                            : (homePrimaryTask.scheduledStartTime ? formatTimeWib(homePrimaryTask.scheduledStartTime) : 'Jadwal belum tercatat')}
                        </span>
                      </div>
                      <div className="px-2.5 py-2 flex items-center justify-end gap-1.5 text-[var(--tl-text-variant)] font-semibold">
                        <LocateFixed size={12.5} className="text-[var(--tl-secondary)] shrink-0" />
                        <span>Radius {homePrimaryTask.projectRadius || 100}m</span>
                      </div>
                    </div>

                    {/* Title */}
                    <div>
                      <h2 className="text-[16px] font-bold text-[var(--tl-text)] leading-snug">
                        {homePrimaryTask.projectName}
                      </h2>
                    </div>

                    {/* Inset Location & Time Card */}
                    <div className="rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] p-3 text-xs">
                      <div className="flex items-start gap-2">
                        <MapPin size={14} className="text-[var(--tl-secondary)] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <strong className="block text-[12.5px] text-[var(--tl-text)] font-bold truncate">
                            {homePrimaryTask.clientName || 'Lokasi Klien'}
                          </strong>
                          <span className="block text-[11.5px] text-[var(--tl-text-variant)] line-clamp-2 mt-0.5 leading-relaxed">
                            {homePrimaryTask.projectAddress}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Progressive Disclosure Accordion (Collapsed by Default) */}
                    <details className="group rounded-xl bg-[var(--tl-low)]/75 border border-[var(--tl-border)] overflow-hidden">
                      <summary className="min-h-[42px] px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[var(--tl-primary)] cursor-pointer select-none list-none">
                        <span>Lihat Detail Rute &amp; Scope</span>
                        <ChevronDown
                          size={16}
                          className="transition-transform duration-200 group-open:rotate-180 text-[var(--tl-secondary)]"
                        />
                      </summary>

                      <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-[var(--tl-container)] text-xs">
                        {/* Clean Styled Route & Geofence Panel (Zero external placeholder images) */}
                        <div className="rounded-xl bg-[var(--tl-card)] p-3 flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] flex items-center justify-center shrink-0">
                              <Navigation size={16} />
                            </div>
                            <div className="min-w-0">
                              <strong className="block text-[11.5px] font-bold text-[var(--tl-text)]">
                                Titik GPS Lokasi
                              </strong>
                              <span className="block text-[10.5px] font-mono text-[var(--tl-text-variant)] truncate">
                                {homePrimaryTask.projectLatitude.toFixed(5)}, {homePrimaryTask.projectLongitude.toFixed(5)}
                              </span>
                            </div>
                          </div>
                          <a
                            href={`https://maps.google.com/?q=${homePrimaryTask.projectLatitude},${homePrimaryTask.projectLongitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-2.5 rounded-lg bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-primary)] text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                          >
                            <span>Peta</span>
                            <ExternalLink size={12} />
                          </a>
                        </div>

                        {/* Scope / Focus Target */}
                        {(homePrimaryTask.targetFocus?.length > 0 || homePrimaryTask.focusTarget) && (
                          <div className="space-y-1.5">
                            <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--tl-text-variant)]">
                              Target Pengendalian
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {(homePrimaryTask.targetFocus?.length > 0
                                ? homePrimaryTask.targetFocus
                                : [homePrimaryTask.focusTarget!]
                              ).map(target => (
                                <span
                                  key={target}
                                  className="px-2.5 py-1 rounded-lg bg-[var(--tl-card)] text-[var(--tl-text)] text-[11px] font-semibold"
                                >
                                  {target}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Team Assignment Toggle */}
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setShowTeamPicker(v => !v)}
                            className="w-full min-h-[38px] px-3 rounded-lg bg-[var(--tl-card)] flex items-center justify-between text-xs font-semibold text-[var(--tl-text)] cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5">
                              <Users size={14} className="text-[var(--tl-secondary)]" />
                              <span>
                                Tim Pelaksana (
                                {(homePrimaryTask.teamMembers?.length
                                  ? homePrimaryTask.teamMembers
                                  : [{ name: homePrimaryTask.executorName }]
                                ).length}{' '}
                                Orang)
                              </span>
                            </span>
                            {showTeamPicker ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </button>

                          {showTeamPicker && (
                            <div className="mt-2 text-xs text-[var(--tl-text)]">
                              {(homePrimaryTask.teamMembers || []).map((member, index) => <div key={member.id || index}>{member.name}</div>)}
                              <p className="mt-1 text-[var(--tl-text-variant)]">Perubahan anggota tim dilakukan oleh Admin.</p>
                            </div>
                          )}
                        </div>

                        {/* PIC Quick Call if available */}
                        {homePrimaryTask.customerPhone && (
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[11px] text-[var(--tl-text-variant)]">
                              PIC: <strong className="text-[var(--tl-text)]">{homePrimaryTask.customerName || 'Klien'}</strong>
                            </span>
                            <a
                              href={`tel:${homePrimaryTask.customerPhone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--tl-secondary)]"
                            >
                              <Phone size={12} />
                              <span>{homePrimaryTask.customerPhone}</span>
                            </a>
                          </div>
                        )}
                      </div>
                    </details>

                    {/* Dominant Primary Forest CTA */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReportId(homePrimaryTask.id);
                        setSelectedProjectDetailId(homePrimaryTask.projectId);
                        setIsViewingHistoryDetail(false);
                        navigateTo(homePrimaryTask.status === 'WORKING' ? 'worksheet' : 'gps');
                      }}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] text-[12.5px] font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <span>
                        {homePrimaryTask.status === 'WORKING'
                          ? 'Lanjutkan Lembar Kerja'
                          : 'Mulai Perjalanan & Check-in'}
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              )}

              {/* Empty Active State */}
              {!isLoading && !loadError && !homePrimaryTask && (
                <article
                  data-tour="primary-task"
                  className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] p-5 text-center space-y-3"
                >
                  <div className="w-11 h-11 rounded-2xl bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] flex items-center justify-center mx-auto">
                    <CheckCircle2 size={22} />
                  </div>
                  <div>
                    <h2 className="text-[14.5px] font-bold text-[var(--tl-text)]">Tidak Ada Tugas Aktif Hari Ini</h2>
                    <p className="text-[12px] text-[var(--tl-text-variant)] mt-1 leading-relaxed">
                      Buka menu Tugas untuk memeriksa jadwal lain atau tambahkan lokasi lapangan baru.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      selectTaskDayTab('all');
                      navigateTo('jobs', { reset: true });
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[12.5px] font-semibold cursor-pointer"
                  >
                    Lihat Semua Tugas
                  </button>
                </article>
              )}

              {/* 2-Column Functional Operational Shortcuts (Zero Dead Clicks) */}
              <div data-tour="quick-actions" className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateProject(true)}
                  className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] p-3 flex items-center gap-2.5 text-left active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] text-[var(--tl-primary)] flex items-center justify-center shrink-0">
                    <PlusCircle size={18} />
                  </div>
                  <div className="min-w-0">
                    <strong className="block text-[12.5px] font-bold text-[var(--tl-text)] truncate">
                      Tugas Baru
                    </strong>
                    <span className="block text-[11px] text-[var(--tl-text-variant)] truncate">
                      Tambah Lokasi
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handleRequestSync}
                  className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] p-3 flex items-center gap-2.5 text-left active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] text-[var(--tl-secondary)] flex items-center justify-center shrink-0">
                    <RefreshCw size={17} className={isSyncing ? 'animate-spin' : ''} />
                  </div>
                  <div className="min-w-0">
                    <strong className="block text-[12.5px] font-bold text-[var(--tl-text)] truncate">
                      Sinkron Data
                    </strong>
                    <span className="block text-[11px] text-[var(--tl-text-variant)] truncate">
                      {isSyncing
                        ? 'Menyinkronkan...'
                        : pendingCount > 0
                        ? `${pendingCount} Antrean`
                        : freshness === 'fresh' ? 'Data terbaru dimuat' : 'Belum dimuat ulang'}
                    </span>
                  </div>
                </button>
              </div>

              {/* Jadwal Berikutnya */}
              <section data-tour="upcoming-jobs" className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-[14px] font-bold text-[var(--tl-text)]">
                    Jadwal Berikutnya ({upcomingHomeJobs.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigateTo('jobs', { reset: true })}
                    className="text-[12px] font-semibold text-[var(--tl-secondary)] hover:underline cursor-pointer"
                  >
                    Lihat Semua
                  </button>
                </div>

                {upcomingHomeJobs.length > 0 ? (
                  <div className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] divide-y divide-[var(--tl-border)] overflow-hidden">
                    {upcomingHomeJobs.map(job => (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => {
                          setSelectedReportId(job.id);
                          setSelectedProjectDetailId(job.projectId);
                          setIsViewingHistoryDetail(false);
                          navigateTo(job.status === 'WORKING' ? 'worksheet' : 'task-detail');
                        }}
                        className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--tl-low)]/50 active:scale-[0.99] transition-all cursor-pointer"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-mono font-semibold text-[var(--tl-text-variant)] tabular-nums">
                              {(job.scheduledStartTime ? formatTimeWib(job.scheduledStartTime) : 'Jadwal belum tercatat')}
                            </span>
                            <span className="text-[10.5px] text-[var(--tl-outline)]">·</span>
                            <ServiceLabel serviceType={job.serviceType} />
                          </div>
                          <strong className="block text-[13.5px] font-bold text-[var(--tl-text)] truncate">
                            {job.projectName}
                          </strong>
                          <p className="text-[11.5px] text-[var(--tl-text-variant)] truncate">
                            {job.clientName || job.projectAddress}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <StatusPill status={job.status} checkOutAt={job.checkOutAt} />
                          <ChevronRight size={15} className="text-[var(--tl-outline)]" />
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] p-4 text-center text-xs text-[var(--tl-text-variant)]">
                    Tidak ada jadwal antrean tambahan hari ini.
                  </div>
                )}
              </section>

              {/* Riwayat Pekerjaan Terbaru — Date-Categorized Quick Tracking Panel */}
              <section
                data-testid="home-history-preview"
                data-tour="home-history-preview"
                className="space-y-2"
              >
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-[14px] font-bold text-[var(--tl-text)]">
                    Riwayat Pekerjaan ({terminalJobs.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigateTo('history', { reset: true })}
                    className="text-[12px] font-semibold text-[var(--tl-secondary)] hover:underline cursor-pointer"
                  >
                    Lihat Semua
                  </button>
                </div>

                {recentHistoryGroups.length > 0 ? (
                  <div className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] overflow-hidden divide-y divide-[var(--tl-border)]">
                    {recentHistoryGroups.map(group => (
                      <div key={group.dateKey}>
                        <div className="px-3.5 py-2 bg-[var(--tl-low)] border-b border-[var(--tl-border)] flex items-center justify-between text-[11px]">
                          <span className="font-bold text-[var(--tl-text)]">{group.title}</span>
                          <span className="text-[var(--tl-text-variant)]">{group.subtitle}</span>
                        </div>
                        <div className="divide-y divide-[var(--tl-border)]">
                          {group.reports.map(rep => (
                            <button
                              key={rep.id}
                              type="button"
                              onClick={() => openTerminalReport(rep)}
                              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--tl-low)]/50 active:scale-[0.99] transition-all cursor-pointer"
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-1.5 text-[11px]">
                                  <span className="font-mono font-semibold text-[var(--tl-text-variant)]">
                                    {formatTaskDisplayCode(rep.id)}
                                  </span>
                                  <span className="text-[var(--tl-outline)]">·</span>
                                  <ServiceLabel serviceType={rep.serviceType} />
                                </div>
                                <strong className="block text-[13px] font-bold text-[var(--tl-text)] truncate">
                                  {rep.projectName}
                                </strong>
                                <p className="text-[11px] text-[var(--tl-text-variant)] truncate">
                                  {rep.clientName || rep.projectAddress}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[11px] font-mono text-[var(--tl-text-variant)] tabular-nums">
                                  {hasActualCheckout(rep) ? formatRecordedTimeWib(rep.checkOutAt) : terminalReportLabel(rep)}
                                </span>
                                <ChevronRight size={14} className="text-[var(--tl-outline)]" />
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] p-4 text-center text-xs text-[var(--tl-text-variant)]">
                    Laporan pekerjaan yang telah selesai akan tercatat di sini berdasarkan tanggal.
                  </div>
                )}
              </section>
            </main>
          </>
        )}

        {/* ================================================================= */}
        {/* MENU TUGAS — 3-DAY TEMPORAL SWITCHER + COLLAPSIBLE ACCORDIONS     */}
        {/* ================================================================= */}
        {page === 'jobs' && (
          <>
            <main className="flex-1 px-4 pt-3.5 pb-24 space-y-3.5">
              {/* Page Title & Month Label */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-[17px] font-bold tracking-tight text-[var(--tl-text)]">
                    Daftar Tugas
                  </h1>
                  <p className="text-[11.5px] text-[var(--tl-text-variant)] mt-0.5">
                    {filteredDayTasks.length} jadwal ditampilkan · {activeQueueJobs.length} aktif
                  </p>
                </div>
                <span className="text-[11px] font-medium text-[var(--tl-text-variant)] pt-1 shrink-0">
                  {currentMonthLabel}
                </span>
              </div>

              <ClaimableTasksPanel key={`${user?.companyId || ''}:${user?.uid || ''}`} isOnline={isOnline} onClaimed={loadData} />

              {/* 3-Day Temporal Segmented Switcher (+ Semua when tasks exist outside 3-day window) */}
              <LayoutGroup id="jobs-day-tabs-group">
                <div
                  data-tour="jobs-day-tabs"
                  role="tablist"
                  aria-label="Filter Hari Tugas"
                  className="grid grid-cols-2 sm:grid-cols-5 gap-1 p-1 rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)]"
                >
                  {(
                    [
                      { id: 'yesterday', label: 'Kemarin', count: categorizedProjects.yesterday.length },
                      { id: 'today', label: 'Hari Ini', count: categorizedProjects.today.length },
                      { id: 'tomorrow', label: 'Mendatang', count: categorizedProjects.tomorrow.length },
                      { id: 'archive', label: 'Arsip', count: categorizedProjects.archive.length },
                      { id: 'all', label: 'Semua', count: categorizedProjects.all.length },
                    ] as const
                  ).map(tab => {
                    const active = taskDayTab === tab.id && !taskDateFilter;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        id={`task-day-${tab.id}`}
                        aria-controls="task-list-panel"
                        aria-selected={active}
                        tabIndex={taskDayTab === tab.id ? 0 : -1}
                        onKeyDown={e => {
                          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                          e.preventDefault();
                          const at = TASK_DAY_ORDER.indexOf(tab.id);
                          const index = e.key === 'Home' ? 0 : e.key === 'End' ? TASK_DAY_ORDER.length - 1
                            : (at + (e.key === 'ArrowLeft' ? -1 : 1) + TASK_DAY_ORDER.length) % TASK_DAY_ORDER.length;
                          const next = TASK_DAY_ORDER[index];
                          selectTaskDayTab(next);
                          document.getElementById(`task-day-${next}`)?.focus();
                        }}
                        onClick={() => selectTaskDayTab(tab.id)}
                        className={`relative min-h-[38px] px-1.5 rounded-xl text-[12px] font-bold transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1 select-none ${
                          active
                            ? 'text-[var(--tl-on-primary)]'
                            : 'text-[var(--tl-text-variant)] hover:text-[var(--tl-text)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="jobs-day-tab-indicator"
                            transition={MOTION_SPRING.indicator}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-xl bg-[var(--tl-primary)] shadow-xs"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                        {tab.count > 0 && (
                          <span
                            className={`relative z-10 text-[10px] font-mono px-1.5 py-0.5 rounded-full transition-colors duration-150 ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-[var(--tl-low)] text-[var(--tl-text-variant)]'
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>

              <div className="flex items-end gap-2">
                <label className="flex-1 text-xs font-semibold text-[var(--tl-text-variant)]">
                  Filter tanggal tugas
                  <input type="date" aria-label="Filter tanggal tugas" value={taskDateFilter} onChange={e => setTaskDateFilter(e.target.value)} className="mt-1 block w-full h-11 px-3 rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] text-[var(--tl-text)]" />
                </label>
                {taskDateFilter && <button type="button" onClick={() => setTaskDateFilter('')} className="h-11 px-3 rounded-xl bg-[var(--tl-low)] text-[var(--tl-primary)] text-xs font-bold">Hapus tanggal</button>}
              </div>

              {/* Search Input */}
              <div data-tour="jobs-search" className="relative flex items-center">
                <Search size={16} className="absolute left-3.5 text-[var(--tl-outline)]" />
                <input
                  type="text"
                  aria-label="Cari tugas"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Cari tugas, lokasi, atau pelanggan…"
                  className="w-full h-11 pl-10 pr-9 rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] text-[12.5px] text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)] transition-shadow"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Hapus pencarian tugas"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 p-1 text-[var(--tl-outline)] hover:text-[var(--tl-text)] cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              {/* Task Cards Stream */}
              <div data-tour="jobs-list" id="task-list-panel" role="tabpanel" aria-labelledby={`task-day-${taskDayTab}`} className="overflow-x-clip">
                {(() => {
                  const tabMotion = createTabContentVariants(taskDayDir);
                  return (
                    <motion.div
                      key={taskDayTab}
                      initial={tabMotion.initial}
                      animate={tabMotion.animate}
                      className="space-y-3"
                    >
                    {filteredDayTasks.map(({ project, report }, idx) => {
                      const status = report?.status || (project.lockedAt ? 'COMPLETED' : 'READY');
                      const isDone = isTerminalReport(report);
                      const isWorking = status === 'WORKING';
                      const woCode = formatTaskDisplayCode(report?.id || project.id);
                      const isDetailsOpen = Boolean(expandedJobIds[report.id]);

                      return (
                        <motion.article
                          key={report.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.16,
                            delay: getStaggerDelay(idx, 0.02, 5),
                            ease: MOTION_EASE.enter,
                          }}
                          className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] p-3.5 space-y-2.5"
                        >
                          {/* Top Meta Row */}
                          <div className="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-[var(--tl-border)]">
                            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                              <span className="font-mono font-bold text-[var(--tl-text)]">
                                {woCode}
                              </span>
                              <span className="text-[var(--tl-outline)]">·</span>
                              <span className="font-mono font-medium text-[var(--tl-text-variant)]">
                                {(report.scheduledStartTime ? formatTimeWib(report.scheduledStartTime) : 'Jadwal belum tercatat')}
                              </span>
                              <span className="text-[var(--tl-outline)]">·</span>
                              <ServiceLabel serviceType={project.serviceType} />
                            </div>
                            <StatusPill status={status} checkOutAt={report.checkOutAt} />
                          </div>

                          {/* Title & Location */}
                          <div>
                            <h2 className="text-[14.5px] font-bold text-[var(--tl-text)] leading-snug">
                              {project.projectName}
                            </h2>
                            <p className="text-[12px] text-[var(--tl-text-variant)] mt-0.5 flex items-start gap-1">
                              <MapPin size={12.5} className="text-[var(--tl-secondary)] shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{project.clientName ? `${project.clientName} · ` : ''}{project.address}</span>
                            </p>
                          </div>

                          {/* Smooth Collapsible Accordion: Rincian Tugas & Lokasi (Collapsed by default) */}
                          <div className="rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] overflow-hidden">
                            <button
                              type="button"
                              aria-expanded={isDetailsOpen}
                              onClick={() => toggleJobDetails(report.id)}
                              className="w-full min-h-[40px] px-3 py-2 flex items-center justify-between text-[11.5px] font-bold text-[var(--tl-primary)] cursor-pointer select-none transition-colors hover:bg-[var(--tl-container)]/40"
                            >
                              <span>Rincian Tugas &amp; Lokasi</span>
                              <ChevronDown
                                size={15}
                                className={`transition-transform duration-200 ease-out text-[var(--tl-secondary)] ${
                                  isDetailsOpen ? 'rotate-180' : 'rotate-0'
                                }`}
                              />
                            </button>
                            <AnimatePresence initial={false}>
                              {isDetailsOpen && (
                                <motion.div
                                  key={`job-details-${report.id}`}
                                  variants={COLLAPSE_PANEL_VARIANTS}
                                  initial="initial"
                                  animate="animate"
                                  exit="exit"
                                  className="overflow-hidden"
                                >
                                  <div className="px-3 pb-3 pt-2 space-y-2 border-t border-[var(--tl-container)] text-[11.5px]">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[var(--tl-text-variant)]">Tanggal Kerja</span>
                                      <strong className="text-[var(--tl-text)]">{formatShortDateId(fieldTaskDate(report, project))}</strong>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span className="text-[var(--tl-text-variant)]">Radius GPS</span>
                                      <strong className="text-[var(--tl-text)] font-mono">{project.radius || 100} meter</strong>
                                    </div>
                                    {project.focusTarget && (
                                      <div>
                                        <span className="block text-[var(--tl-text-variant)]">Fokus Target</span>
                                        <strong className="text-[var(--tl-text)]">{project.focusTarget}</strong>
                                      </div>
                                    )}
                                    {project.notes && (
                                      <p className="text-[var(--tl-text-variant)] bg-[var(--tl-card)] rounded-lg p-2">
                                        {project.notes}
                                      </p>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Action CTA */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProjectDetailId(project.id);
                              if (!report) {
                                setSelectedReportId(null);
                                showToast('Tugas belum ditetapkan kepada Anda.');
                                return;
                              }
                              setSelectedReportId(report.id);
                              if (isDone && report) {
                                openTerminalReport(report);
                              } else if (isWorking && report) {
                                setIsViewingHistoryDetail(false);
                                navigateTo('worksheet');
                              } else {
                                setIsViewingHistoryDetail(false);
                                navigateTo('task-detail');
                              }
                            }}
                            className={`w-full min-h-[42px] px-4 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
                              isDone
                                ? 'bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-text)]'
                                : 'bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)]'
                            }`}
                          >
                            <span>
                              {isDone
                                ? (hasActualCheckout(report) ? 'Lihat Bukti Selesai' : 'Lihat Detail Status')
                                : isWorking
                                ? 'Lanjutkan Kerja'
                                : status === 'DRAFT' ? 'Lihat Detail' : 'Mulai Kerjakan'}
                            </span>
                            <ArrowRight size={14} />
                          </button>
                        </motion.article>
                      );
                    })}

                    {filteredDayTasks.length === 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, ease: MOTION_EASE.enter }}
                        className="p-8 rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] text-center space-y-2.5"
                      >
                        <p className="text-xs font-medium text-[var(--tl-text-variant)]">
                          Tidak ada jadwal tugas yang sesuai dengan filter.
                        </p>
                        {taskDayTab !== 'all' && categorizedProjects.all.length > 0 && (
                          <button
                            type="button"
                            onClick={() => selectTaskDayTab('all')}
                            className="min-h-[38px] px-4 rounded-xl bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-primary)] text-xs font-bold cursor-pointer transition-colors"
                          >
                            Tampilkan Semua ({categorizedProjects.all.length})
                          </button>
                        )}
                      </motion.div>
                    )}
                    </motion.div>
                  );
                })()}
              </div>
            </main>
          </>
        )}

        {/* ================================================================= */}
        {/* DETAIL TUGAS (RINGKAS & SIAP CHECK-IN)                            */}
        {/* ================================================================= */}
        {page === 'task-detail' &&
          (() => {
            const projObj = projects.find(p => p.id === selectedProjectDetailId);
            const repObj = resolveSelectedTask(reports, selectedReportId, selectedProjectDetailId);
            if (!repObj) return (
              <div className="p-4 space-y-4">
                <p role="alert">Tugas tidak tersedia atau belum ditetapkan kepada Anda.</p>
                <button type="button" onClick={() => navigateTo('jobs', { reset: true })}>Kembali ke daftar tugas</button>
              </div>
            );

            const titleText = repObj?.projectName || projObj?.projectName || 'Detail Tugas';
            const clientText = repObj?.clientName || projObj?.clientName || 'Pelanggan Operasional';
            const addressText = repObj?.projectAddress || projObj?.address || '-';
            const radiusMeters = repObj?.projectRadius || projObj?.radius || 100;
            const serviceType = repObj?.serviceType || projObj?.serviceType || 'GENERAL_PEST_CONTROL';
            const lat = repObj?.projectLatitude ?? projObj?.latitude;
            const lng = repObj?.projectLongitude ?? projObj?.longitude;
            const schedStr = `${formatShortDateId(fieldTaskDate(repObj, projObj))} · ${(repObj.scheduledStartTime ? formatTimeWib(repObj.scheduledStartTime) : 'Jadwal belum tercatat')}`;

            return (
              <div className="flex flex-col min-h-full bg-[var(--tl-surface)]">
                <header
                  className="sticky top-0 z-30 px-4 h-14 flex items-center justify-between gap-2 backdrop-blur-md shrink-0"
                  style={{
                    background: 'color-mix(in srgb, var(--tl-surface) 90%, transparent)',
                    boxShadow: 'var(--tl-shadow-head)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => goBack('jobs')}
                    aria-label="Kembali"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--tl-text)] hover:bg-[var(--tl-low)] cursor-pointer"
                  >
                    <ArrowLeft size={19} />
                  </button>
                  <strong className="text-[14.5px] font-bold text-[var(--tl-text)]">Detail Tugas</strong>
                  <span className="w-9" />
                </header>

                <main className="flex-1 px-4 pt-3.5 pb-28 space-y-3.5">
                  <div className="rounded-2xl bg-[var(--tl-card)] shadow-[var(--tl-shadow-card)] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-[var(--tl-text-variant)]">
                        {formatTaskDisplayCode(repObj?.id || projObj?.id)}
                      </span>
                      <ServiceLabel serviceType={serviceType} />
                    </div>
                    <div>
                      <h1 className="text-[16px] font-bold text-[var(--tl-text)] leading-snug">{titleText}</h1>
                      <p className="text-[11.5px] text-[var(--tl-text-variant)] mt-0.5">{clientText}</p>
                    </div>

                    <div className="rounded-xl bg-[var(--tl-low)] p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--tl-text-variant)]">Jadwal</span>
                        <strong className="text-[var(--tl-text)] font-bold tabular-nums">{schedStr}</strong>
                      </div>
                      <div className="pt-2 border-t border-[var(--tl-container)] space-y-1">
                        <span className="text-[var(--tl-text-variant)] block">Alamat Lokasi</span>
                        <strong className="text-[var(--tl-text)] font-semibold block leading-relaxed">
                          {addressText}
                        </strong>
                        <div className="flex items-center justify-between pt-1">
                          <small className="text-[11px] text-[var(--tl-text-variant)]">
                            Radius validasi GPS: {radiusMeters} meter
                          </small>
                          {isUsableLocation(lat, lng, 1) && (
                            <a
                              href={`https://maps.google.com/?q=${lat},${lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--tl-secondary)]"
                            >
                              <span>Buka Peta</span>
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {repObj && (
                      <div className="rounded-xl bg-[var(--tl-low)] p-3.5">
                        <button
                          type="button"
                          onClick={() => setShowTeamPicker(v => !v)}
                          className="w-full flex items-center justify-between text-xs font-bold text-[var(--tl-text)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Users size={15} className="text-[var(--tl-secondary)]" />
                            <span>
                              Tim Bertugas (
                              {(repObj.teamMembers?.length ? repObj.teamMembers : [{ name: repObj.executorName }]).length} Orang)
                            </span>
                          </span>
                          {showTeamPicker ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </button>

                        {showTeamPicker && (
                          <div className="mt-2 text-xs text-[var(--tl-text)]">
                            {(repObj.teamMembers || []).map((member, index) => <div key={member.id || index}>{member.name}</div>)}
                            <p className="mt-1 text-[var(--tl-text-variant)]">Perubahan anggota tim dilakukan oleh Admin.</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {isTerminalReport(repObj) && !hasActualCheckout(repObj) && (
                    <section className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-4 space-y-2 text-xs">
                      <strong className="block text-sm text-[var(--tl-text)]">{terminalReportLabel(repObj)}</strong>
                      <p>Check-out belum tercatat. Tugas ini bukan laporan pekerjaan selesai.</p>
                      {repObj.riskEvents.filter(e => e.eventType === 'FIELD_ISSUE_ESCALATION').map(e => (
                        <div className="rounded-xl bg-[var(--tl-low)] p-3 break-words" key={e.id}>
                          <strong>{e.actualValue || 'Kendala lapangan'}</strong><p className="whitespace-pre-wrap">{e.description}</p>
                        </div>
                      ))}
                      {repObj.reviewNotes && <p className="break-words whitespace-pre-wrap">Catatan Admin: {repObj.reviewNotes}</p>}
                      <p>Hubungi Admin untuk tindak lanjut.</p>
                    </section>
                  )}
                </main>

                <div className="tech-sticky-tray">
                  {repObj.status === 'DRAFT' ? (
                    <p role="status" className="w-full rounded-xl p-3 bg-[var(--tl-low)] text-xs font-semibold text-[var(--tl-text-variant)] text-center">Menunggu Admin menyiapkan tugas.</p>
                  ) : repObj.status === 'READY' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReportId(repObj.id);
                        navigateTo('gps');
                      }}
                      className="w-full min-h-[46px] rounded-xl bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] text-[12.5px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer"
                    >
                      <LocateFixed size={16} />
                      <span>Mulai Pekerjaan &amp; Check-in GPS</span>
                    </button>
                  ) : repObj && repObj.status === 'WORKING' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReportId(repObj.id);
                        navigateTo('worksheet');
                      }}
                      className="w-full min-h-[46px] rounded-xl bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] text-[12.5px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer"
                    >
                      <span>Buka Form Laporan Pekerjaan</span>
                      <ArrowRight size={16} />
                    </button>
                  ) : hasActualCheckout(repObj) ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReportId(repObj.id);
                        setIsViewingHistoryDetail(true);
                        navigateTo('completion');
                      }}
                      className="w-full min-h-[46px] rounded-xl bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-text)] text-[12.5px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Lihat Detail Pekerjaan &amp; PDF</span>
                      <ArrowRight size={15} />
                    </button>
                  ) : <button type="button" onClick={() => goBack('jobs')} className="w-full min-h-[46px] rounded-xl bg-[var(--tl-low)] text-xs font-semibold">Kembali</button>}
                  {['READY','WORKING'].includes(repObj.status) && <button type="button" onClick={() => openIssue(repObj)} disabled={!isOnline || freshness !== 'fresh'} className="w-full min-h-[44px] mt-2 rounded-xl border border-[var(--tl-border)] text-xs font-semibold disabled:opacity-50">Laporkan Kendala</button>}
                </div>
              </div>
            );
          })()}

        {/* ================================================================= */}
        {/* CHECK-IN GPS (SATU LAYAR TENANG)                                  */}
        {/* ================================================================= */}
        {['gps', 'worksheet', 'completion'].includes(page) && !activeTaskReport && (
          <div className="p-4 space-y-4">
            <p role="alert">Tugas tidak tersedia atau belum ditetapkan kepada Anda.</p>
            <button type="button" onClick={() => navigateTo('jobs', { reset: true })}>Kembali ke daftar tugas</button>
          </div>
        )}
        {page === 'gps' && activeTaskReport && (
          <div className="flex flex-col min-h-full bg-[var(--tl-surface)]">
            <header
              className="sticky top-0 z-30 px-4 h-14 flex items-center justify-between gap-2 backdrop-blur-md shrink-0"
              style={{
                background: 'color-mix(in srgb, var(--tl-surface) 90%, transparent)',
                boxShadow: 'var(--tl-shadow-head)',
              }}
            >
              <button
                type="button"
                onClick={() => goBack('home')}
                aria-label="Kembali"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--tl-text)] hover:bg-[var(--tl-low)] cursor-pointer"
              >
                <ArrowLeft size={19} />
              </button>
              <strong className="text-[14.5px] font-bold text-[var(--tl-text)]">Check-in Lokasi</strong>
              <span className="w-9" />
            </header>

            <main className="flex-1 px-4 py-6 flex flex-col justify-center">
              <div className="rounded-3xl bg-[var(--tl-card)] shadow-[var(--tl-shadow-card)] p-5 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] flex items-center justify-center mx-auto">
                  <Navigation size={23} />
                </div>
                <span className="block text-[11px] font-mono font-semibold text-[var(--tl-text-variant)]">
                  {formatTaskDisplayCode(activeTaskReport.id)}
                </span>
                <h1 className="text-[15.5px] font-bold text-[var(--tl-text)] leading-snug">
                  {activeTaskReport.projectName}
                </h1>
                <p className="text-[12px] text-[var(--tl-text-variant)] leading-relaxed">
                  {resolveAttendanceAnchor(activeTaskReport).provisional
                    ? 'Pin proyek belum ditetapkan. GPS check-in pertama digunakan sebagai pin sementara untuk laporan ini, bukan pin proyek. Wajib tinjauan Admin.'
                    : `Ambil foto kehadiran dengan GPS aktif (radius ${resolveAttendanceAnchor(activeTaskReport).radius}m). Di luar radius tetap boleh bekerja dan wajib tinjauan Admin.`}
                </p>
              </div>
            </main>

            <div className="tech-sticky-tray">
              {!isOnline && <p role="status" className="text-xs text-[var(--tl-error)] pb-2">Internet wajib untuk check-in.</p>}
              {activeTaskReport.status !== 'READY' && <p role="status" className="text-xs pb-2">Status tugas telah berubah. Buka kembali daftar tugas.</p>}
              <button
                type="button"
                onClick={() => handleRequestCheckInCamera(activeTaskReport)}
                disabled={!isOnline || activeTaskReport.status !== 'READY'}
                className="w-full min-h-[46px] rounded-xl bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] text-[12.5px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer"
              >
                <Camera size={16} />
                <span>Ambil Foto &amp; Check-in</span>
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* FORM INPUT LAPORAN PEKERJAAN (ANTI RAYAP & PEST CONTROL)          */}
        {/* ================================================================= */}
        {page === 'worksheet' && activeTaskReport && activeTaskReport.status !== 'WORKING' && (
          <div className="p-4 space-y-4"><p role="alert">Status tugas telah berubah. Lembar kerja tidak dapat diubah.</p><button type="button" onClick={() => { setSelectedProjectDetailId(activeTaskReport.projectId); navigateTo('task-detail', {reset:true}); }}>Lihat detail tugas</button></div>
        )}
        {page === 'worksheet' && activeTaskReport && activeTaskReport.status === 'WORKING' && (
          <TechnicianWorksheet
            report={activeTaskReport}
            elapsedTime={formatTaskElapsedTime(activeTaskReport, clockNow)}
            technicianName={user.name}
            technicianNip={user.nip}
            isOnline={isOnline}
            syncState={syncStatus.state}
            pendingCount={pendingCount}
            isSyncing={isSyncing}
            onManualSync={() => attemptSync()}
            onBack={() => goBack('home')}
            onOpenGuide={handleOpenGuidePrompt}
            onCapturePhoto={tag => {
              if (!navigator.onLine) setActionError('Internet wajib untuk unggah foto progres.');
              else if (attendanceNeedsRefresh.current) setActionError('Muat ulang tugas sebelum mengambil bukti baru.');
              else setActiveCameraAction({ type: 'PROGRESS', report: activeTaskReport, photoTag: tag });
            }}
            onViewPhoto={photo => setViewingPhoto(photo)}
            onSaveTreatment={handleSaveTreatmentFromWorksheet}
            onReportIssue={() => openIssue(activeTaskReport)}
            onProceedToClientSign={handleProceedToClientSign}
            checkoutPrepared={Boolean(checkoutHandoff && activeTaskReport.id === checkoutHandoff.report.id && hasRequiredWorkPhotos(activeTaskReport.photos) &&
              isCheckoutPrepared(pendingCheckoutRef.current, identity, activeTaskReport.id, activeTaskReport.status,
                checkoutHandoff.stage, attendanceNeedsRefresh.current))}
            onOpenCheckout={handleShowCheckout}
            onInvalidateCheckout={handleInvalidateCheckout}
          />
        )}

        {/* ================================================================= */}
        {/* DETAIL PEKERJAAN TERPADU & PDF / WHATSAPP                         */}
        {/* ================================================================= */}
        {page === 'completion' && activeTaskReport && !hasActualCheckout(activeTaskReport) && (
          <div className="p-4 space-y-4"><p role="alert">Check-out belum tercatat. Lihat detail status tugas.</p><button type="button" onClick={() => openTerminalReport(activeTaskReport)}>Lihat detail tugas</button></div>
        )}
        {page === 'completion' && activeTaskReport && hasActualCheckout(activeTaskReport) && (
          <CompletionReportScreen
            key={`${identity}:${activeTaskReport.id}`}
            reportId={activeTaskReport.id}
            identity={identity}
            online={isOnline}
            companyId={user.companyId}
            technicianName={user.name}
            technicianNip={user.nip}
            pendingQueueCount={pendingCount}
            isSyncing={isSyncing}
            isHistoryDetail={isViewingHistoryDetail}
            onOpenGuide={handleOpenGuidePrompt}
            onSyncNow={handleRequestSync}
            onViewPhoto={photo => setViewingPhoto(photo)}
            onBack={() => goBack(isViewingHistoryDetail ? 'history' : 'home')}
          />
        )}

        {/* ================================================================= */}
        {/* RIWAYAT PEKERJAAN — SEARCH + DATE RANGE + CATEGORY PILLS          */}
        {/* ================================================================= */}
        {page === 'history' && (
          <>
            <WorkHistoryPanel
              completedJobs={terminalJobs}
              downloadingPdfId={downloadingPdfId}
              onOpenDetail={openTerminalReport}
              onRequestDownloadPdf={rep => {
                if (!hasActualCheckout(rep)) { setActionError('Check-out belum tercatat. PDF penyelesaian belum tersedia.'); return; }
                if (!navigator.onLine) {
                  setActionError('Internet wajib untuk memuat foto dan pengesahan PDF lengkap. Sambungkan internet lalu coba lagi.');
                  return;
                }
                confirmAction({
                  tone: 'primary',
                  title: 'Unduh Salinan PDF?',
                  description:
                    'Muat laporan dan bukti dari server, lalu simpan PDF yang dapat Anda buka tanpa internet.',
                  details: [
                    { label: 'Nomor Tugas', value: formatTaskDisplayCode(rep.id) },
                    { label: 'Lokasi', value: rep.projectName },
                    { label: 'Dokumentasi', value: `${rep.photos.length} Foto & Pengesahan` },
                  ],
                  confirmLabel: 'Ya, Unduh PDF',
                  onConfirm: async () => {
                    if (!navigator.onLine) throw new Error('Internet wajib memuat laporan PDF.');
                    setDownloadingPdfId(rep.id);
                    try {
                      const latest = await fetchWorkReport(rep.id);
                      if (identityRef.current !== identity) return;
                      if (!hasActualCheckout(latest)) throw new Error('Check-out belum tercatat.');
                      const res = await exportReportToPdf(latest, undefined, {
                        companyId: user?.companyId,
                        createdBy: latest.executorName || user?.name || 'Teknisi Lapangan',
                      });
                      setToastMsg(`PDF tersimpan (${formatFileSizeKb(res.sizeBytes)}): ${res.filename}`);
                    } catch {
                      setActionError('Gagal mengunduh file PDF. Silakan coba lagi.');
                    } finally {
                      setDownloadingPdfId(null);
                    }
                  },
                });
              }}
            />
          </>
        )}

        {/* ================================================================= */}
        {/* PROFIL TEKNISI, METRIK RINGKAS & THEME SWITCHER                   */}
        {/* ================================================================= */}
        {page === 'profile' && (
          <>
            <main className="flex-1 px-4 pt-3.5 pb-24 space-y-3.5">
              {/* Profile Identity Card */}
              <div className="p-4 rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] text-center space-y-1">
                <div className="w-14 h-14 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] font-bold text-base flex items-center justify-center mx-auto shadow-sm">
                  {initials}
                </div>
                <h1 className="text-[16px] font-bold text-[var(--tl-text)] pt-1">{user.name}</h1>
                <p className="text-[11.5px] font-semibold text-[var(--tl-secondary)]">Teknisi Lapangan</p>
                <p className="text-[11.5px] font-mono text-[var(--tl-text-variant)] pt-0.5">
                  NIP: {user.nip || '-'} · {user.email}
                </p>
              </div>

              {/* 3 Core Monthly Metrics */}
              <div
                data-tour="profile-metrics"
                className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] grid grid-cols-3 divide-x divide-[var(--tl-border)] py-3"
              >
                <div className="px-2 text-center">
                  <strong className="block text-[17.5px] font-mono font-bold tabular-nums text-[var(--tl-text)]">
                    {monthlyStats.monthlyTasks}
                  </strong>
                  <span className="text-[11px] font-semibold text-[var(--tl-text-variant)]">Selesai Bulan Ini</span>
                </div>
                <div className="px-2 text-center">
                  <strong className="block text-[17.5px] font-mono font-bold tabular-nums text-[var(--tl-secondary)]">
                    {monthlyStats.totalCompleted}
                  </strong>
                  <span className="text-[11px] font-semibold text-[var(--tl-text-variant)]">Selesai (semua)</span>
                </div>
                <div className="px-2 text-center">
                  <strong className="block text-[17.5px] font-mono font-bold tabular-nums text-[var(--tl-text)]">
                    {pendingCount}
                  </strong>
                  <span className="text-[11px] font-semibold text-[var(--tl-text-variant)]">Antrean lama (akun)</span>
                </div>
              </div>

              {/* Light / Dark Mode Switcher */}
              <div
                data-tour="profile-theme"
                className="p-4 rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] space-y-2.5"
              >
                <div>
                  <strong className="block text-[13px] font-bold text-[var(--tl-text)]">Tampilan Layar</strong>
                  <small className="text-[11.5px] text-[var(--tl-text-variant)]">
                    Gunakan Mode Gelap saat bekerja di basement atau area minim cahaya.
                  </small>
                </div>
                <LayoutGroup id="profile-theme-group">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)]">
                    <button
                      type="button"
                      aria-pressed={resolvedTheme === 'light'}
                      onClick={() => setTheme('light')}
                      className={`relative min-h-[40px] rounded-lg text-[12.5px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 ${
                        resolvedTheme === 'light'
                          ? 'text-[var(--tl-on-primary)]'
                          : 'text-[var(--tl-text)] hover:text-[var(--tl-primary)]'
                      }`}
                    >
                      {resolvedTheme === 'light' && (
                        <motion.span
                          layoutId="profile-theme-indicator"
                          transition={MOTION_SPRING.indicator}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-lg bg-[var(--tl-primary)] shadow-xs"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-2">
                        <Sun size={15} /> Mode Terang
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={resolvedTheme === 'dark'}
                      onClick={() => setTheme('dark')}
                      className={`relative min-h-[40px] rounded-lg text-[12.5px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 ${
                        resolvedTheme === 'dark'
                          ? 'text-[var(--tl-on-primary)]'
                          : 'text-[var(--tl-text)] hover:text-[var(--tl-primary)]'
                      }`}
                    >
                      {resolvedTheme === 'dark' && (
                        <motion.span
                          layoutId="profile-theme-indicator"
                          transition={MOTION_SPRING.indicator}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-lg bg-[var(--tl-primary)] shadow-xs"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-2">
                        <Moon size={15} /> Mode Gelap
                      </span>
                    </button>
                  </div>
                </LayoutGroup>
              </div>

              {/* Account & Maintenance Actions */}
              <div
                data-tour="profile-actions"
                className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] shadow-[var(--tl-shadow-card)] divide-y divide-[var(--tl-border)] overflow-hidden"
              >
                {pendingCount > 0 && (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={handleRequestSync}
                    className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-[var(--tl-low)]/60"
                  >
                    <span className="flex items-center gap-3">
                      <CloudOff size={18} className="text-amber-600" />
                      <span>
                        <strong className="block text-xs font-bold text-[var(--tl-text)]">
                          Antrean Lama ({pendingItems.length})
                        </strong>
                        <small className="text-[11px] text-[var(--tl-text-variant)]">
                          {isSyncing ? 'Memuat jadwal...' : 'Tidak dikirim otomatis; hubungi Admin'}
                        </small>
                      </span>
                    </span>
                    <RefreshCw size={15} className={`text-[var(--tl-outline)] ${isSyncing ? 'animate-spin' : ''}`} />
                  </button>
                )}

                <div className="px-4 py-3 text-left text-xs text-[var(--tl-text-variant)]">
                  Draf lokal dan antrean lama tidak dikirim ulang atau dihapus otomatis. Hubungi Admin jika perlu penanganan bukti yang belum terkirim.
                </div>

                <button
                  type="button"
                  onClick={handleOpenGuidePrompt}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-[var(--tl-low)]/60"
                >
                  <span className="flex items-center gap-3">
                    <HelpCircle size={17} className="text-[var(--tl-secondary)]" />
                    <span>
                      <strong className="block text-[12.5px] font-semibold text-[var(--tl-text)]">
                        Panduan Aplikasi
                      </strong>
                      <small className="text-[11px] text-[var(--tl-text-variant)]">
                        Putar ulang tur fitur singkat
                      </small>
                    </span>
                  </span>
                  <ChevronRight size={15} className="text-[var(--tl-outline)]" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowChangePassword(true)}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-[var(--tl-low)]/60"
                >
                  <span className="flex items-center gap-3">
                    <Lock size={17} className="text-[var(--tl-text-variant)]" />
                    <span>
                      <strong className="block text-[12.5px] font-semibold text-[var(--tl-text)]">
                        Ubah Kata Sandi
                      </strong>
                      <small className="text-[11px] text-[var(--tl-text-variant)]">Keamanan akun teknisi</small>
                    </span>
                  </span>
                  <ChevronRight size={15} className="text-[var(--tl-outline)]" />
                </button>

                <button
                  type="button"
                  onClick={handleRequestLogout}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-rose-50/60 dark:hover:bg-rose-950/20"
                >
                  <span className="flex items-center gap-3 text-[var(--tl-error)]">
                    <LogOut size={17} />
                    <span>
                      <strong className="block text-[12.5px] font-semibold">Keluar Akun</strong>
                      <small className="text-[11px] text-[var(--tl-text-variant)]">Kembali ke halaman masuk</small>
                    </span>
                  </span>
                </button>
              </div>
            </main>
          </>
        )}
          </motion.div>
        </div>

        {/* Dedicated 4-Column Frosted Bottom Navigation (GuciMas Field Lite) */}
        {!isAnyModalOpen && (
          <nav
            aria-label="Navigasi Teknisi"
            className="tech-bottom-nav px-2 py-1.5 grid grid-cols-4 gap-1"
          >
            {/* Tab 1: Beranda */}
            {(() => {
              const active = activeBottomTabId === 'home';
              return (
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setSelectedProjectDetailId(null);
                    setIsViewingHistoryDetail(false);
                    navigateTo('home', { reset: true });
                  }}
                  className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--tl-primary)] font-semibold'
                      : 'text-[var(--tl-text-variant)] hover:text-[var(--tl-text)] font-medium'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="tech-bottom-nav-indicator"
                      transition={MOTION_SPRING.indicator}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-[var(--tl-low)] pointer-events-none"
                    />
                  )}
                  <Home size={18} strokeWidth={active ? 2.3 : 1.9} className="relative z-10" />
                  <span className="relative z-10 text-[10px] leading-none mt-0.5">Beranda</span>
                </button>
              );
            })()}

            {/* Tabs 2 & 3 grouped for Spotlight Tour target */}
            <div data-tour="nav-jobs-history" className="col-span-2 grid grid-cols-2 gap-1">
              {(() => {
                const active = activeBottomTabId === 'jobs';
                return (
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      setSelectedProjectDetailId(null);
                      setIsViewingHistoryDetail(false);
                      navigateTo('jobs', { reset: true });
                    }}
                    className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                      active
                        ? 'text-[var(--tl-primary)] font-semibold'
                        : 'text-[var(--tl-text-variant)] hover:text-[var(--tl-text)] font-medium'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="tech-bottom-nav-indicator"
                        transition={MOTION_SPRING.indicator}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl bg-[var(--tl-low)] pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">
                      <ClipboardList size={18} strokeWidth={active ? 2.3 : 1.9} />
                      {activeQueueJobs.length > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--tl-secondary)] text-white text-[9px] font-bold flex items-center justify-center">
                          {activeQueueJobs.length}
                        </span>
                      )}
                    </span>
                    <span className="relative z-10 text-[10px] leading-none mt-0.5">Tugas</span>
                  </button>
                );
              })()}

              {(() => {
                const active = activeBottomTabId === 'history';
                return (
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      setSelectedProjectDetailId(null);
                      setIsViewingHistoryDetail(false);
                      navigateTo('history', { reset: true });
                    }}
                    className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                      active
                        ? 'text-[var(--tl-primary)] font-semibold'
                        : 'text-[var(--tl-text-variant)] hover:text-[var(--tl-text)] font-medium'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="tech-bottom-nav-indicator"
                        transition={MOTION_SPRING.indicator}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl bg-[var(--tl-low)] pointer-events-none"
                      />
                    )}
                    <History size={18} strokeWidth={active ? 2.3 : 1.9} className="relative z-10" />
                    <span className="relative z-10 text-[10px] leading-none mt-0.5">Riwayat</span>
                  </button>
                );
              })()}
            </div>

            {/* Tab 4: Profil */}
            {(() => {
              const active = activeBottomTabId === 'profile';
              return (
                <button
                  type="button"
                  data-tour="nav-profile"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setSelectedProjectDetailId(null);
                    setIsViewingHistoryDetail(false);
                    navigateTo('profile', { reset: true });
                  }}
                  className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--tl-primary)] font-semibold'
                      : 'text-[var(--tl-text-variant)] hover:text-[var(--tl-text)] font-medium'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="tech-bottom-nav-indicator"
                      transition={MOTION_SPRING.indicator}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-[var(--tl-low)] pointer-events-none"
                    />
                  )}
                  <UserIcon size={18} strokeWidth={active ? 2.3 : 1.9} className="relative z-10" />
                  <span className="relative z-10 text-[10px] leading-none mt-0.5">Profil</span>
                </button>
              );
            })()}
          </nav>
        )}

      </div>

      {/* Modals & Sheets */}
      {issueDraft && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 p-3">
          <section role="dialog" aria-modal="true" aria-labelledby="field-issue-title"
            className="w-full max-w-md rounded-2xl bg-[var(--tl-card)] text-[var(--tl-text)] p-4 space-y-3 shadow-lg">
            <h2 id="field-issue-title" className="font-bold text-base">Laporkan Kendala</h2>
            <p className="text-xs leading-relaxed">Tugas akan ditandai untuk tinjauan Admin. Ini bukan penyelesaian pekerjaan atau check-out.</p>
            <label className="block text-xs font-semibold">Jenis kendala
              <select value={issueDraft.kind} disabled={issueSubmitting} onChange={e => setIssueDraft({...issueDraft, kind: e.target.value})} className="block w-full mt-1 p-3 rounded-xl bg-[var(--tl-low)]">
                {['Akses lokasi','Gangguan perangkat','Kondisi lokasi','Keselamatan kerja','Lainnya'].map(k => <option key={k}>{k}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold">Catatan kendala (wajib)
              <textarea autoFocus value={issueDraft.note} disabled={issueSubmitting} rows={4} maxLength={1000}
                onChange={e => setIssueDraft({...issueDraft, note: e.target.value})}
                className="block w-full mt-1 p-3 rounded-xl bg-[var(--tl-low)] resize-y" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={issueSubmitting} onClick={() => setIssueDraft(null)} className="min-h-[44px] rounded-xl bg-[var(--tl-low)] text-xs font-semibold">Batal</button>
              <button type="button" disabled={issueSubmitting || !issueDraft.note.trim() || !isOnline} onClick={() => void submitIssue()} className="min-h-[44px] rounded-xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-xs font-semibold disabled:opacity-50">{issueSubmitting ? 'Memeriksa status…' : 'Kirim Kendala'}</button>
            </div>
          </section>
        </div>
      )}
      <AnimatePresence>
        {showNotifications && (
          <NotificationsSheet items={notificationItems} onClose={() => setShowNotifications(false)} />
        )}
      </AnimatePresence>

      {activeCameraAction && (
        <CameraCaptureModal
          photoType={activeCameraAction.type}
          projectName={activeCameraAction.report.projectName}
          projectLat={resolveAttendanceAnchor(activeCameraAction.report).latitude}
          projectLng={resolveAttendanceAnchor(activeCameraAction.report).longitude}
          projectRadius={resolveAttendanceAnchor(activeCameraAction.report).radius}
          provisionalPin={resolveAttendanceAnchor(activeCameraAction.report).provisional}
          executorName={user.name}
          onCaptureComplete={handleCaptureComplete}
          onClose={() => {
            if (activeCameraAction.type === 'CHECK_OUT') handleReturnToWorksheet();
            else setActiveCameraAction(null);
          }}
        />
      )}

      {checkoutHandoff?.stage === 'PIC' && !activeCameraAction && (
        <CustomerReviewFormModal
          key={checkoutHandoff.report.id}
          initialName={checkoutHandoff.prefill.customerName || checkoutHandoff.report.customerName || ''}
          initialRole={checkoutHandoff.prefill.customerRole || 'PIC Utama'}
          initialPhone={checkoutHandoff.prefill.customerPhone || checkoutHandoff.report.customerPhone || ''}
          projectName={checkoutHandoff.report.projectName}
          onClose={() => {
            ++handoffRevision.current;
            pendingCheckoutRef.current = null;
            setCheckoutHandoff(null);
          }}
          onSubmit={handleCustomerReviewSubmit}
        />
      )}

      {checkoutHandoff?.stage === 'CHECKOUT' && !activeCameraAction && (
        <CheckoutHandoffModal
          isOnline={isOnline}
          onCapture={handleOpenCheckoutCamera}
          onReturn={handleReturnToWorksheet}
        />
      )}

      <AnimatePresence>
        {showCreateProject && (
          <CreateProjectModal
            key="create-project-modal"
            onClose={() => setShowCreateProject(false)}
            onSubmit={handleCreateProjectSubmit}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {viewingPhoto && (
          <PhotoViewerModal
            key="photo-viewer-modal"
            photo={viewingPhoto}
            onClose={() => setViewingPhoto(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showChangePassword && (
          <motion.div
            key="change-password-wrapper"
            variants={MODAL_BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmActionModal request={confirmRequest} onClose={closeConfirm} />
      <TechnicianSpotlightGuide
        mode={guideMode}
        currentPage={page}
        onNavigatePage={nextPage => {
          setSelectedProjectDetailId(null);
          setIsViewingHistoryDetail(false);
          navigateTo(nextPage as TechPage, { reset: true });
        }}
        onAcceptTour={handleStartSpotlightTour}
        onDismiss={handleDismissGuide}
        onComplete={handleCompleteGuide}
      />
    </div>
  );
};
