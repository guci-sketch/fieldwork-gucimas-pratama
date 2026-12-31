import { hasActualCheckout, reportPhotoEntries } from '@/shared/utils/pdfReportHelpers';
import { formatReportDateWib, formatReportClockWib, formatReportDateTimeWib, formatAdminReportDateTimeWib, formatAdminRecordedDuration, formatRecordedMeters, attendanceValidationLabel } from '@/shared/utils/reportPresentation';
import { publicAppOrigin } from '@/shared/lib/publicAppOrigin';
import { motion, AnimatePresence } from 'framer-motion';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ADMIN_TAB_VARIANTS,
  COLLAPSE_PANEL_VARIANTS,
  MODAL_BACKDROP_VARIANTS,
  MODAL_PANEL_VARIANTS,
} from '@/shared/lib/motion';
import {
  WorkReport,
  WorkReportListItem,
  Project,
  ExecutorStats,
  RiskConfig,
  ReportFilters,
  DEFAULT_FILTERS,
  KPIStats,
  WorkReportStatus,
  Quotation,
} from '@/entities/types';
import {
  fetchAdminReports,
  fetchAdminQaVisibility,
  fetchAllAdminReports,
  fetchAdminReportDetail,
  fetchAdminSummary,
  fetchExecutors,
  fetchAdminProjects,
  fetchRiskConfig,
  reviewReport,

  fetchUsers,
  suspendUser,
  activateUser,
  createUser,
  resetUserPassword,
  AdminUser,
} from '@/shared/api/admin';
import { getQuotations } from '@/shared/api/quotationService';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog';
import { Skeleton } from '@/shared/ui/skeleton';
import { ManagedModal, captureDialogFocusTargets } from '@/shared/ui/ManagedModal';
import { fetchTrackingSnapshot } from '@/shared/api/location';
import { trackingClock, trackingFreshness, type TrackingSnapshot } from '@/shared/api/trackingEvidence';
import { ApiError } from '@/shared/api/client';
import { allPeriodReportFilters, FINISHED_STATUS_FILTER, isReviewableStatus, reportDatePreset } from '@/shared/api/adminReportFilters';
import { createReportSelection, isCurrentReportSelection, type ReportSelectionTicket } from './reportSelectionGuard';
import { RiskBadge } from '../common/RiskBadge';
import { AdminLocationAssessment } from './AdminLocationAssessment';
import { hasProvisionalReportAnchor, isReportAnchorUnverified, isUsableLocation } from '@/shared/utils/locationEvidence';
import { MAX_REVIEW_NOTES, normalizedReviewNotes } from '@/shared/api/adminReviewReceipt';
import { RiskConfigPanel } from './RiskConfigPanel';
import { LocationMap } from '../maps/LocationMap';
import { AllProjectsMap } from '../maps/AllProjectsMap';
import { PhotoViewerModal } from '../common/PhotoViewerModal';
import { AuthedImage } from '../common/AuthedImage';
import { RISK_LEVEL_OPTIONS, STATUS_OPTIONS, getWorkReportStatusMeta } from '@/shared/utils/riskMeta';
import { getRiskEventSeverityLabel, formatRiskEventText } from '@/shared/utils/riskEventDisplay';
import { reportExportRows, reportRowsToCsv } from '@/shared/utils/reportExportRows';
import { debugStep, reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { exportTableToExcel, exportTableToPDF } from '@/shared/utils/exportUtils';
import { exportReportToPdf } from '@/shared/utils/pdfExport';
import {
  buildArchivePhotoEntries,
  downloadRawPhotosArchiveAndOffload,
  type ArchivePhotoEntry,
} from '@/shared/utils/photoArchiveExporter';
import { SERVICE_TYPE_OPTIONS, getServiceTypeMeta, APPLICATION_METHOD_LABELS } from '@/shared/utils/serviceMeta';
import {
  LayoutDashboard,
  RefreshCw,
  ShieldAlert,
  Search,
  Download,
  Clock,
  MapPin,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Eye,
  SlidersHorizontal,
  X,
  Check,
  Loader2,
  Settings2,
  Users,
  FlaskConical,
  Briefcase,
  Package,
  FileText,
  ShieldCheck,
  Palette,
  RotateCcw,
  Sun,
  Moon,
  Monitor,
  ArrowLeft,
  Lock,
  Plus,
  Copy,
  LogOut,
} from 'lucide-react';

import { useAuth } from '@/app/providers/AuthContext';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';
import { generateInvite } from '@/shared/api/auth';
import { TemplateSettingsPanel } from '@/widgets/admin/TemplateSettingsPanel';
import { MonthlyRecapBuilderModal } from '@/widgets/admin/MonthlyRecapBuilderModal';
import { canGenerateMonthlyRecap } from '@/shared/lib/permenkesRecapEngine';
import { CompanyPicker } from '@/widgets/admin/CompanyPicker';
import { OperationsAnalyticsBento, ExecutiveQuotationSummary } from '@/widgets/admin/OperationsAnalyticsBento';
import { ClaimEventsPanel } from '@/widgets/admin/ClaimEventsPanel';
import { fetchDashboardReportData, type DashboardReportData } from './dashboardReportData';
import { AdminTaskAssignment } from '@/widgets/admin/AdminTaskAssignment';
import { AdminReportSignatures } from './AdminReportSignatures';
import { AdminPicFeedback } from './AdminPicFeedback';
import { TechnicianPerformancePanel } from './TechnicianPerformancePanel';
import { isDirectorUser } from '@/shared/lib/roles';
import { useAuthStore } from '@/app/store/authStore';
import { supabase } from '@/shared/lib/supabase';
import { useTheme } from '@/shared/hooks/useTheme';
import { InventoryPage } from '../../pages/inventory/InventoryPage';
import { KontrolRayapPage } from '../../pages/customers/KontrolRayapPage';
import { QuotationPage } from '../../pages/quotation/QuotationPage';
import { CustomersPage } from '../../pages/customers/CustomersPage';
import { QaCleanupPage } from '../../pages/qa-cleanup/QaCleanupPage';
import { qaCleanupEnabled } from '../../pages/qa-cleanup/qaCleanupApi';
import { TrackingPage } from '../../pages/tracking/TrackingPage';
import { CashflowPage } from '../../pages/cashflow/CashflowPage';
import { PerformaPage } from '../../pages/performance/PerformaPage';
import { SPKPage } from '../../pages/spk/SPKPage';
import { CompaniesPage } from '../../pages/super-admin/CompaniesPage';
import { Header } from '../common/Header';
import { AppLayout } from '../common/AppLayout';
import { AppGuideTour, type AppGuideMode } from '../common/AppGuideTour';
import { RoleGuidebookModal } from '../common/RoleGuidebookModal';

type Tab =
  | 'dashboard'
  | 'reports'
  | 'anomalies'
  | 'projects'
  | 'executors'
  | 'risk-config'
  | 'tracking'
  | 'approval'
  | 'profile'
  | 'inventory'
  | 'quotation'
  | 'kontrol-rayap'
  | 'templates'
  | 'customers'
  | 'order-tracking'
  | 'cashflow'
  | 'performa'
  | 'spk-cms'
  | 'saas-companies'
  | 'qa-cleanup';

const DATE_PRESETS = [
  { id: 'all', label: 'Semua' },
  { id: 'today', label: 'Hari Ini' },
  { id: 'last7days', label: '7 Hari' },
  { id: 'last30days', label: '30 Hari' },
] as const;

const MotionDiv = motion.div as any;

const EMPTY_KPI: KPIStats = {
  totalJobs: 0,
  completedJobs: 0,
  workingJobs: 0,
  flaggedJobs: 0,
  highRiskCount: 0,
  avgDurationMinutes: null,
  avgRiskScore: 0,
};

export const AdminDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, resolvedTheme, setTheme, options: themeOptions } = useTheme();
  const isAdmin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const isSuper = user?.role === 'SUPERADMIN';
  const isMasterSuper = user?.role === 'MASTER_SUPER_ADMIN';
  const isDirector = isDirectorUser(user);
  const activeCompanyId = useAuthStore(st => st.activeCompanyId) || user?.companyId || null;

  // Tab awal: SUPERADMIN & ADMIN langsung membuka Dashboard Utama ('dashboard') agar ringkasan langsung terlihat
  const [activeTab, setActiveTab] = useState<Tab>(
    user?.role === 'MASTER_SUPER_ADMIN'
      ? 'saas-companies'
      : user?.role === 'INVENTORY'
      ? 'inventory'
      : user?.role === 'SUPERADMIN' || user?.role === 'ADMIN'
      ? 'dashboard'
      : 'quotation'
  );

  const [taskRequest, setTaskRequest] = useState<string|null>(null);
  const canCreateTask = Boolean(isAdmin && user?.isActive && user.companyId && (!isSuper || activeCompanyId === user.companyId));
  const openTaskCreator = () => {
    if (!canCreateTask || !user) return;
    setTaskRequest(`${user.uid}:${user.companyId}`);
    setCameFromDashboard(false);
    setActiveTab('customers');
  };
  useEffect(() => {
    if (activeTab !== 'customers' || taskRequest !== `${user?.uid}:${user?.companyId}` || !canCreateTask) setTaskRequest(null);
  }, [activeTab,taskRequest,user?.uid,user?.companyId,canCreateTask]);

  useEffect(() => {
    if (user?.role === 'MASTER_SUPER_ADMIN' && activeTab !== 'saas-companies' && activeTab !== 'profile') {
      setActiveTab('saas-companies');
    }
  }, [user?.role, activeTab]);

  const [inviteRole, setInviteRole] = useState<AdminUser['role']>('TEKNISI_LAPANGAN');
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'TEKNISI_LAPANGAN' as AdminUser['role'],
    phone: '',
  });
  const [creatingUser, setCreatingUser] = useState(false);
  const [userSearchQ, setUserSearchQ] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [trackingMode, setTrackingMode] = useState<'live' | 'journey'>('live');
  const [trackingMemberSearch, setTrackingMemberSearch] = useState('');
  const [selectedTrackingUserId, setSelectedTrackingUserId] = useState<string | null>(null);
  const [visitTargets, setVisitTargets] = useState<Record<string, number>>({});
  const [masterFeedbackEnabled, setMasterFeedbackEnabled] = useState<boolean>(true);
  const [liveTrackingAreas, setLiveTrackingAreas] = useState<{ id: string; name: string; radiusMeters: number }[]>([
    { id: 'area-1', name: 'Area Operasional Jabodetabek', radiusMeters: 250 },
  ]);
  const [newTrackingAreaName, setNewTrackingAreaName] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [appGuideMode, setAppGuideMode] = useState<AppGuideMode>('idle');
  const [showRoleGuidebook, setShowRoleGuidebook] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [inviteLink, setInviteLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [isGeneratingInvite, setIsGeneratingInvite] = useState(false);
  const [reportListResult, setReportListResult] = useState<{ key: string; reports: WorkReportListItem[]; totalPages: number; totalCount: number } | null>(null);
  const reportsRequestRef = useRef(0);
  const [dashboardData, setDashboardData] = useState<DashboardReportData | null>(null);
  const dashboardRequestRef = useRef(0);
  const initialOverviewRequestRef = useRef(0);
  const refreshOverviewRequestRef = useRef(0);
  const dashboardScope = `${user?.uid ?? ''}:${(isSuper ? activeCompanyId : user?.companyId) ?? ''}`;
  // RUN-AM: the original accounts screen remains the default. Evaluation is
  // read-only and restricted to the active Fieldwork ADMIN's own company.
  const [performanceScope, setPerformanceScope] = useState<string | null>(null);
  const [performanceRefresh, setPerformanceRefresh] = useState(0);
  const canOpenPerformance = user?.role === 'ADMIN' && user.isActive && Boolean(user.companyId);
  const showPerformance = canOpenPerformance && activeTab === 'approval' && performanceScope === dashboardScope;
  useEffect(() => {
    if (!canOpenPerformance || activeTab !== 'approval') setPerformanceScope(null);
    else setPerformanceScope(previous => previous === dashboardScope ? previous : null);
  }, [canOpenPerformance, activeTab, dashboardScope]);
  const dashboardDataScopeRef = useRef('');
  const dashboardScopeRef = useRef(dashboardScope);
  dashboardScopeRef.current = dashboardScope;
  const [isReportsLoading, setReportsLoading] = useState(false);
  const [reportsErrorState, setReportsError] = useState<{ key: string; message: string } | null>(null);

  const [quotationsList, setQuotationsList] = useState<Quotation[]>([]);

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectSearch, setProjectSearch] = useState('');
  const [projectServiceType, setProjectServiceType] = useState('ALL');
  const [projectStatus, setProjectStatus] = useState('ALL');
  const [projectPage, setProjectPage] = useState(1);
  const [overviewProjectCount, setOverviewProjectCount] = useState<number | null>(null);
  const projectListKey = JSON.stringify([dashboardScope, projectSearch, projectServiceType, projectStatus, projectPage]);
  const projectListKeyRef = useRef(projectListKey);
  projectListKeyRef.current = projectListKey;
  const projectRequestRef = useRef(0);
  const [projectListResult, setProjectListResult] = useState<{ key: string; projects: Project[]; totalPages: number; totalCount: number } | null>(null);
  const [projectListError, setProjectListError] = useState<{ key: string; message: string } | null>(null);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const matchedProjects = projectListResult?.key === projectListKey ? projectListResult : null;
  const projectListRows = matchedProjects?.projects ?? [];
  const projectTotalPages = matchedProjects?.totalPages ?? 1;
  const projectTotalCount = matchedProjects?.totalCount ?? 0;
  const projectError = projectListError?.key === projectListKey ? projectListError.message : null;
  const projectBusy = projectsLoading || (!matchedProjects && !projectError);

  const [executorResult, setExecutorResult] = useState<{ scope: string; rows: ExecutorStats[]; error: string | null } | null>(null);
  const [executorRetry, setExecutorRetry] = useState(0);
  const currentExecutorResult = executorResult?.scope === dashboardScope ? executorResult : null;
  const executors = currentExecutorResult?.rows ?? [];
  const executorError = currentExecutorResult?.error;
  const executorLoading = !currentExecutorResult;
  useEffect(() => {
    if (!isAdmin || (isSuper && !activeCompanyId)) return;
    let cancelled = false;
    setExecutorResult(null);
    void fetchExecutors().then(rows => {
      if (!cancelled && dashboardScopeRef.current === dashboardScope) setExecutorResult({ scope: dashboardScope, rows, error: null });
    }).catch(error => {
      if (!cancelled && dashboardScopeRef.current === dashboardScope) setExecutorResult({
        scope: dashboardScope, rows: [], error: reportFailure('EXECUTORS_LOAD', error, 'Daftar teknisi belum dapat dimuat. Silakan coba lagi.').message,
      });
    });
    return () => { cancelled = true; };
  }, [isAdmin, isSuper, activeCompanyId, dashboardScope, executorRetry]);
  // A missing result is pending, not a confirmed empty list. Bind results to the actor and company.
  const [adminUsersResult, setAdminUsersResult] = useState<{ scope: string; rows: AdminUser[]; error: string | null } | null>(null);
  const adminUsersRequestRef = useRef(0);
  const currentAdminUsers = adminUsersResult?.scope === dashboardScope ? adminUsersResult : null;
  const adminUsers = currentAdminUsers?.rows ?? [];
  const adminUsersLoading = !currentAdminUsers;
  const adminUsersError = currentAdminUsers?.error;
  const [riskResult, setRiskResult] = useState<{ scope: string; config: RiskConfig | null; error: string | null } | null>(null);
  const [riskRetry, setRiskRetry] = useState(0);
  const riskConfig = riskResult?.scope === dashboardScope ? riskResult.config : null;
  const riskConfigError = riskResult?.scope === dashboardScope ? riskResult.error : null;
  const trackingKey = JSON.stringify([dashboardScope, trackingMode]);
  const trackingKeyRef = useRef(trackingKey);
  trackingKeyRef.current = trackingKey;
  const trackingRequestRef = useRef(0);
  const [trackingResult, setTrackingResult] = useState<{ key: string; data: TrackingSnapshot } | null>(null);
  const [trackingError, setTrackingError] = useState<{ key: string; message: string } | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const trackingData = trackingResult?.key === trackingKey ? trackingResult.data : null;
  const userLocations = trackingData?.locations ?? [];

  const [summaryData, setSummaryData] = useState<KPIStats | null>(null);
  const kpi = summaryData ?? EMPTY_KPI;

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshingSummary, setIsRefreshingSummary] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [staleRefreshError, setStaleRefreshError] = useState<string | null>(null);

  const [datePreset, setDatePreset] = useState<string>('all');
  const [filters, setFilters] = useState<ReportFilters>(DEFAULT_FILTERS);
  const [dashboardFilterSnapshot, setDashboardFilterSnapshot] = useState<{
    filters: ReportFilters; datePreset: string; searchInput: string;
  } | null>(null);
  const previousStatusFilter = dashboardFilterSnapshot?.filters.status ?? null;
  const [cameFromDashboard, setCameFromDashboard] = useState(false);
  const [previousFiltersSnapshot, setPreviousFiltersSnapshot] = useState<{
    filters: ReportFilters;
    datePreset: string;
    searchInput: string;
  } | null>(null);
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);
  const [showMonthlyRecapModal, setShowMonthlyRecapModal] = useState(false);
  const [recapModalMode, setRecapModalMode] = useState<'PCO' | 'AR'>('PCO');
  const [searchInput, setSearchInput] = useState('');

  const [detailSelection, setDetailSelection] = useState<ReportSelectionTicket | null>(null);
  const detailSelectionRef = useRef<ReportSelectionTicket | null>(null);
  const reportReturnFocusRef = useRef<HTMLElement | null>(null);
  const selectedReportId = detailSelection?.scope === dashboardScope ? detailSelection.id : null;
  const [projectSelection, setProjectSelection] = useState<{ scope: string; project: Project } | null>(null);
  const selectedProject = projectSelection?.scope === dashboardScope ? projectSelection.project : null;
  const setSelectedProject = (project: Project | null) => {
    setProjectHistoryResult(null);
    setProjectSelection(project ? { scope: dashboardScope, project } : null);
  };
  const projectHistoryKey = JSON.stringify([dashboardScope, selectedProject?.id ?? null]);
  const projectHistoryKeyRef = useRef(projectHistoryKey);
  projectHistoryKeyRef.current = projectHistoryKey;
  const [projectHistoryResult, setProjectHistoryResult] = useState<{ key: string; reports: WorkReportListItem[]; error: string | null } | null>(null);
  const [projectHistoryRetry, setProjectHistoryRetry] = useState(0);
  const projectHistory = projectHistoryResult?.key === projectHistoryKey ? projectHistoryResult : null;
  const [detailResult, setDetailResult] = useState<{ ticket: ReportSelectionTicket; report: WorkReport } | null>(null);
  const selectedReport = detailResult && isCurrentReportSelection(detailSelection, detailResult.ticket, dashboardScope, detailResult.report.id)
    ? detailResult.report : null;
  const [detailError, setDetailError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const reportPhotoDisplayEntries = useMemo(() => reportPhotoEntries(selectedReport?.photos ?? []), [selectedReport?.photos]);
  const galleryEntries = useMemo(() => reportPhotoDisplayEntries.map(({ photo, label, isGallery }) => ({
    photo, label, isGallery, section: photo.photoType === 'PROGRESS' ? 'work' : 'attendance',
  })), [reportPhotoDisplayEntries]);
  const [viewingPhotoId, setViewingPhotoId] = useState<string | null>(null);
  const viewingPhoto = reportPhotoDisplayEntries.find(entry => entry.photo.id === viewingPhotoId);
  const [adminReviewNotes, setAdminReviewNotes] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const reviewTriggerRef = useRef<HTMLButtonElement>(null);
  const reviewNotesRef = useRef<HTMLTextAreaElement>(null);
  const returnReviewFocusRef = useRef(false);
  const cancelInlineReview = () => {
    if (isSubmittingReview) return;
    returnReviewFocusRef.current = true;
    setIsReviewing(false);
  };
  useEffect(() => {
    if (isReviewing) reviewNotesRef.current?.focus();
    else if (returnReviewFocusRef.current) {
      returnReviewFocusRef.current = false;
      reviewTriggerRef.current?.focus();
    }
  }, [isReviewing]);
  const [isExporting, setIsExporting] = useState(false);
  const [page, setPage] = useState(1);
  const reviewPendingRef = useRef(new Set<string>());
  const reviewKey = (ticket: ReportSelectionTicket) => JSON.stringify([ticket.scope, ticket.id]);
  const isDetailCurrent = useCallback((ticket: ReportSelectionTicket | null, reportId?: string) =>
    isCurrentReportSelection(detailSelectionRef.current, ticket, dashboardScopeRef.current, reportId), []);
  const setSelectedReportId = useCallback((id: string | null) => {
    // Opening a report from a project detail replaces that project dialog;
    // its original page launcher, not the soon-removed project row button, is the return target.
    if (id && !detailSelectionRef.current && typeof document !== 'undefined') {
      const candidates = captureDialogFocusTargets(document.activeElement);
      reportReturnFocusRef.current = candidates[candidates.length - 1] ?? null;
    }
    const ticket = id ? createReportSelection(dashboardScopeRef.current, id) : null;
    detailSelectionRef.current = ticket;
    setDetailSelection(ticket);
    setDetailResult(null);
    setDetailError(null);
    setDetailLoading(Boolean(ticket));
    setViewingPhotoId(null);
    setAdminReviewNotes('');
    returnReviewFocusRef.current = false;
    setIsReviewing(false);
    setIsSubmittingReview(!!ticket && reviewPendingRef.current.has(reviewKey(ticket)));
  }, []);
  const acceptDetailResult = useCallback((ticket: ReportSelectionTicket, report: WorkReport) => {
    if (!isDetailCurrent(ticket, report.id)) return false;
    setDetailResult({ ticket, report });
    return true;
  }, [isDetailCurrent]);

  // State untuk Unduh Arsip Foto Raw (.ZIP kompatibel WinRAR) & Offload Database
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archiveTargetReports, setArchiveTargetReports] = useState<WorkReport[]>([]);
  const [archivePreviewEntries, setArchivePreviewEntries] = useState<ArchivePhotoEntry[]>([]);
  const [archivePreparing, setArchivePreparing] = useState(false);
  const [archiveDownloading, setArchiveDownloading] = useState(false);
  const archiveTicketRef = useRef<ReportSelectionTicket | null>(null);
  
  const [archiveScopeTitle, setArchiveScopeTitle] = useState('Semua Laporan pada Filter');

  // Feedback banner & reversible undo state
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
    undoLabel?: string;
    onUndo?: () => Promise<void> | void;
  } | null>(null);

  const loadProjects = useCallback(async () => {
    if (!isAdmin || (isSuper && !activeCompanyId) || projectListKeyRef.current !== projectListKey) return;
    const request = ++projectRequestRef.current;
    const current = () => request === projectRequestRef.current && projectListKey === projectListKeyRef.current;
    setProjectsLoading(true);
    setProjectListError(null);
    try {
      const res = await fetchAdminProjects({
        search: projectSearch, serviceType: projectServiceType, status: projectStatus, page: projectPage, limit: 8,
      });
      if (current()) {
        if (projectPage > res.totalPages) { setProjectPage(res.totalPages); return; }
        setProjectListResult({ key: projectListKey, ...res });
      }
    } catch (err) {
      if (current()) setProjectListError({ key: projectListKey, message: reportFailure('PROJECT_LIST', err,
        'Daftar proyek belum dapat dimuat. Periksa koneksi lalu coba kembali.').message });
    } finally {
      if (current()) setProjectsLoading(false);
    }
  }, [isAdmin, isSuper, activeCompanyId, projectListKey, projectSearch, projectServiceType, projectStatus, projectPage]);

  useEffect(() => {
    setProjectPage(1);
  }, [projectSearch, projectServiceType, projectStatus]);

  useEffect(() => {
    if (activeTab === 'projects') {
      const t = setTimeout(loadProjects, 300);
      return () => clearTimeout(t);
    }
  }, [loadProjects, activeTab]);

  useEffect(() => {
    if (!selectedProject || !isAdmin) return;
    let canceled = false;
    const key = projectHistoryKey;
    const current = () => !canceled && key === projectHistoryKeyRef.current;
    setProjectHistoryResult(null);
    void fetchAllAdminReports({ ...DEFAULT_FILTERS, projectId: selectedProject.id }).then(items => {
      if (!current()) return;
      if (items.some(row => row.project.id !== selectedProject.id)) throw new Error('Riwayat proyek tidak sesuai.');
      setProjectHistoryResult({ key, reports: items, error: null });
    }).catch(error => {
      if (current()) setProjectHistoryResult({ key, reports: [], error: reportFailure('PROJECT_HISTORY', error,
        'Riwayat proyek belum dapat dimuat. Coba lagi.').message });
    });
    return () => { canceled = true; };
  }, [selectedProject?.id, isAdmin, projectHistoryKey, projectHistoryRetry]);

  /** Unduh Laporan Kunjungan (PDF) untuk laporan yang sedang dibuka. */
  const handleDownloadVisitReport = async () => {
    if (!selectedReport || !isDetailCurrent(detailSelection, selectedReport.id) || pdfBusy) return;
    setPdfBusy(true);
    try {
      const companyId =
        user?.role === 'MASTER_SUPER_ADMIN' || user?.role === 'SUPERADMIN' ? activeCompanyId : user?.companyId;
      await exportReportToPdf(selectedReport, undefined, {
        companyId,
        createdBy: user?.name ?? selectedReport.executorName,
        isCurrent: () => isDetailCurrent(detailSelection, selectedReport.id),
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        message: reportFailure('VISIT_PDF', err, 'PDF kunjungan belum dapat dibuat. Periksa data laporan lalu coba lagi.').message,
      });
    } finally {
      setPdfBusy(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [filters, datePreset, searchInput]);

  const effectiveFilters = useMemo<ReportFilters>(
    () => ({ ...filters, ...reportDatePreset(datePreset, new Date(), filters), search: searchInput, page, limit: 20 }),
    [filters, datePreset, searchInput, page]
  );

  const reportListKey = JSON.stringify([dashboardScope, effectiveFilters]);
  const reportListKeyRef = useRef(reportListKey);
  reportListKeyRef.current = reportListKey;
  const matchedReportList = reportListResult?.key === reportListKey ? reportListResult : null;
  const reports = matchedReportList?.reports ?? [];
  const totalPages = matchedReportList?.totalPages ?? 1;
  const totalCount = matchedReportList?.totalCount ?? 0;
  const reportsError = reportsErrorState?.key === reportListKey ? reportsErrorState.message : null;
  const reportsLoading = isReportsLoading || (!matchedReportList && !reportsError);

  const loadReports = useCallback(async () => {
    if (!isAdmin || (isSuper && !activeCompanyId) || reportListKeyRef.current !== reportListKey) return;
    const request = ++reportsRequestRef.current;
    const current = () => request === reportsRequestRef.current && reportListKey === reportListKeyRef.current;
    setReportsLoading(true);
    setReportsError(null);
    try {
      const res = await fetchAdminReports(effectiveFilters);
      if (!current()) return;
      setReportListResult({ key: reportListKey, reports: res.reports,
        totalPages: res.totalPages, totalCount: res.totalCount });
    } catch (err) {
      if (!current()) return;
      setReportsError({ key: reportListKey, message:
        reportFailure('REPORT_LIST', err, 'Daftar laporan belum dapat dimuat. Muat ulang lalu coba lagi.').message });
    } finally {
      if (current()) setReportsLoading(false);
    }
  }, [effectiveFilters, isAdmin, isSuper, activeCompanyId, reportListKey]);

  useEffect(() => {
    if (!isAdmin || (isSuper && !activeCompanyId)) return;
    const t = setTimeout(loadReports, 300);
    return () => clearTimeout(t);
  }, [loadReports, isAdmin, isSuper, activeCompanyId]);

  const loadDashboardReports = useCallback(async () => {
    if (!isAdmin) return;
    const companyId = (isSuper ? activeCompanyId : user?.companyId) ?? '';
    const scope = `${user?.uid ?? ''}:${companyId}`;
    if (scope !== dashboardScopeRef.current) return;
    const requestId = ++dashboardRequestRef.current;
    const hidden = await fetchAdminQaVisibility(companyId, user?.uid ?? '');
    const data = await fetchDashboardReportData(companyId, supabase, hidden.report_ids);
    if (requestId === dashboardRequestRef.current && scope === dashboardScopeRef.current) {
      dashboardDataScopeRef.current = scope;
      setDashboardData(data);
    }
  }, [isAdmin, isSuper, activeCompanyId, user?.companyId, user?.uid]);

  const loadInitialDashboard = useCallback(async () => {
    if (!isAdmin || (isSuper && !activeCompanyId)) {
      setIsLoading(false);
      return;
    }
    if (dashboardScope !== dashboardScopeRef.current) return;
    const request = ++initialOverviewRequestRef.current;
    const current = () => request === initialOverviewRequestRef.current && dashboardScope === dashboardScopeRef.current;
    if (!current()) return;
    setIsLoading(true);
    setLoadError(null);
    setStaleRefreshError(null);
    try {
      const targetCompany = (isSuper ? activeCompanyId : user?.companyId) ?? '';
      const [summary, projectRes, quos] = await Promise.all([
        fetchAdminSummary(),
        fetchAdminProjects({ limit: 24, page: 1 }),
        targetCompany ? getQuotations({ companyId: targetCompany }).catch(() => []) : Promise.resolve([]),
      ]);
      if (!current()) return;
      setSummaryData(summary);
      setProjects(projectRes.projects);
      setOverviewProjectCount(projectRes.totalCount);
      setQuotationsList(quos);
      await loadDashboardReports();
    } catch (err) {
      if (current()) setLoadError(
        err instanceof ApiError
          ? err.message
          : 'Ringkasan operasional belum dapat dimuat. Periksa koneksi internet Anda lalu coba lagi.'
      );
    } finally {
      if (current()) setIsLoading(false);
    }
  }, [isAdmin, isSuper, activeCompanyId, user?.companyId, loadDashboardReports, dashboardScope]);

  useEffect(() => {
    if (activeTab !== 'dashboard' || !isAdmin) return;
    void loadDashboardReports().catch(() => {
      setStaleRefreshError('Data dashboard belum dapat dimuat. Silakan coba lagi.');
    });
  }, [activeTab, isAdmin, loadDashboardReports]);

  // Reset state saat SUPERADMIN berpindah perusahaan agar data perusahaan lama tidak pernah ditampilkan sebagai data baru
  useEffect(() => {
    ++dashboardRequestRef.current;
    ++initialOverviewRequestRef.current;
    ++refreshOverviewRequestRef.current;
    setIsRefreshingSummary(false);
    setDashboardData(null);
    setSummaryData(null);
    setQuotationsList([]);
    ++reportsRequestRef.current;
    setReportListResult(null);
    setReportsLoading(false);
    setReportsError(null);
    setProjects([]);
    setOverviewProjectCount(null);
    ++projectRequestRef.current;
    setProjectListResult(null);
    setProjectListError(null);
    setProjectsLoading(false);
    ++trackingRequestRef.current;
    setTrackingResult(null);
    setTrackingError(null);
    setTrackingLoading(false);
    setSelectedTrackingUserId(null);
    setRiskResult(null);
    ++adminUsersRequestRef.current;
    setAdminUsersResult(null);
    setSelectedReportId(null);
    setSelectedProject(null);
    archiveTicketRef.current = null;
    setArchiveModalOpen(false);
    setArchivePreparing(false);
    setArchiveDownloading(false);
    setArchiveTargetReports([]);
    setArchivePreviewEntries([]);
    setLoadError(null);
    setStaleRefreshError(null);
    void loadInitialDashboard();
  }, [isAdmin, isSuper, activeCompanyId, loadInitialDashboard]);

  const refreshSummaryAndReports = useCallback(async () => {
    if (!isAdmin || (isSuper && !activeCompanyId)) return;
    if (dashboardScope !== dashboardScopeRef.current) return;
    const request = ++refreshOverviewRequestRef.current;
    const current = () => request === refreshOverviewRequestRef.current && dashboardScope === dashboardScopeRef.current;
    if (!current()) return;
    setIsRefreshingSummary(true);
    setStaleRefreshError(null);
    try {
      const targetCompany = (isSuper ? activeCompanyId : user?.companyId) ?? '';
      const [summary, quos] = await Promise.all([
        fetchAdminSummary(),
        targetCompany ? getQuotations({ companyId: targetCompany }).catch(() => quotationsList) : Promise.resolve([]),
        loadReports(),
        loadDashboardReports(),
      ]);
      if (!current()) return;
      setSummaryData(summary);
      setQuotationsList(quos);
      setLoadError(null);
    } catch (err) {
      if (!current()) return;
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Pembaruan ringkasan gagal dimuat. Periksa koneksi internet Anda lalu coba lagi.';
      if (summaryData) {
        setStaleRefreshError(msg);
      } else {
        setLoadError(msg);
      }
    } finally {
      if (current()) setIsRefreshingSummary(false);
    }
  }, [isAdmin, isSuper, activeCompanyId, user?.companyId, loadReports, loadDashboardReports, summaryData, quotationsList, dashboardScope]);

  const quotationSummary = useMemo<ExecutiveQuotationSummary | null>(() => {
    if (!isAdmin) return null;
    const totalQuotations = quotationsList.length;
    const draftCount = quotationsList.filter(q => q.status === 'draft' || q.status === 'pending').length;
    const approvedCount = quotationsList.filter(q => q.status === 'approved' || q.status === 'sent_to_client').length;
    const dealCount = quotationsList.filter(q => q.status === 'deal').length;
    return {
      totalQuotations,
      draftCount,
      approvedCount,
      dealCount,
      onOpenQuotations: () => setActiveTab('quotation'),
    };
  }, [isAdmin, quotationsList]);

  const loadTracking = useCallback(async () => {
    const companyId = (isSuper ? activeCompanyId : user?.companyId) ?? '';
    if (!isAdmin || !companyId || trackingKeyRef.current !== trackingKey) return;
    const request = ++trackingRequestRef.current;
    const current = () => request === trackingRequestRef.current && trackingKeyRef.current === trackingKey;
    setTrackingLoading(true);
    setTrackingError(null);
    // Do not present previous data as a successful current fetch on failure.
    setTrackingResult(null);
    try {
      const data = await fetchTrackingSnapshot(companyId, trackingMode);
      if (current()) setTrackingResult({ key: trackingKey, data });
    } catch (error) {
      if (current()) setTrackingError({ key: trackingKey, message: error instanceof Error
        ? error.message : 'Data pelacakan belum dapat dimuat. Silakan coba lagi.' });
    } finally {
      if (current()) setTrackingLoading(false);
    }
  }, [isAdmin, isSuper, activeCompanyId, user?.companyId, trackingMode, trackingKey]);

  useEffect(() => {
    if (activeTab === 'tracking') void loadTracking();
  }, [activeTab, loadTracking]);

  useEffect(() => {
    if (!isAdmin || (isSuper && !activeCompanyId) || activeTab !== 'risk-config') return;
    let canceled = false;
    const scope = dashboardScope;
    const current = () => !canceled && scope === dashboardScopeRef.current;
    setRiskResult(null);
    void fetchRiskConfig().then(config => {
      if (current()) setRiskResult({ scope, config, error: null });
    }).catch(err => {
      if (current()) setRiskResult({ scope, config: null, error: reportFailure(
        'RISK_CONFIG_READ', err, 'Aturan risiko belum dapat dimuat. Periksa koneksi atau hubungi pengelola sistem.'
      ).message });
    });
    return () => { canceled = true; };
  }, [activeTab, isAdmin, isSuper, activeCompanyId, dashboardScope, riskRetry]);

  const loadAdminUsers = useCallback(async () => {
    if (!isAdmin || !(isSuper ? activeCompanyId : user?.companyId) || dashboardScope !== dashboardScopeRef.current) return;
    const request = ++adminUsersRequestRef.current;
    const current = () => request === adminUsersRequestRef.current && dashboardScope === dashboardScopeRef.current;
    setAdminUsersResult(null);
    try {
      const rows = await fetchUsers();
      if (current()) setAdminUsersResult({ scope: dashboardScope, rows, error: null });
    } catch (error) {
      if (current()) setAdminUsersResult({
        scope: dashboardScope, rows: [], error: reportFailure('ADMIN_USERS_LOAD', error, 'Daftar akun belum dapat dimuat. Periksa koneksi lalu coba lagi.').message,
      });
    }
  }, [isAdmin, isSuper, activeCompanyId, user?.companyId, dashboardScope]);

  useEffect(() => {
    if (activeTab === 'approval' || activeTab === 'executors') void loadAdminUsers();
    return () => { ++adminUsersRequestRef.current; };
  }, [activeTab, loadAdminUsers]);


  useEffect(() => {
    const ticket = detailSelection;
    if (!ticket || !isDetailCurrent(ticket)) return;
    let canceled = false;
    setDetailLoading(true);
    fetchAdminReportDetail(ticket.id)
      .then(report => {
        if (canceled || !isDetailCurrent(ticket)) return;
        if (!acceptDetailResult(ticket, report)) throw new Error('Identitas laporan tidak sesuai.');
      })
      .catch(err => {
        if (!canceled && isDetailCurrent(ticket)) setDetailError(
          reportFailure('REPORT_DETAIL', err, 'Detail laporan belum dapat dimuat. Muat ulang lalu coba lagi.').message
        );
      })
      .finally(() => {
        if (!canceled && isDetailCurrent(ticket)) setDetailLoading(false);
      });
    return () => { canceled = true; };
  }, [detailSelection, dashboardScope, isDetailCurrent, acceptDetailResult]);

  const visibleReports = useMemo(() => {
    if (activeTab === 'anomalies') return reports.filter(r => r.status === 'FLAGGED' || r.riskScore >= 40);
    return reports;
  }, [reports, activeTab]);

  const applyAllPeriodStatus = useCallback((nextStatus: string) => {
    setFilters(allPeriodReportFilters(nextStatus));
    setDatePreset('all');
    setSearchInput('');
    setPage(1);
    setActiveTab('reports');
  }, []);

  const handleSelectStatusFromBento = useCallback(
    (nextStatus: string) => {
      setDashboardFilterSnapshot({ filters: { ...filters }, datePreset, searchInput });
      setCameFromDashboard(true);
      applyAllPeriodStatus(nextStatus);
    },
    [filters, datePreset, searchInput, applyAllPeriodStatus]
  );

  const handleUndoStatusFilter = useCallback(() => {
    if (!dashboardFilterSnapshot) return;
    setFilters(dashboardFilterSnapshot.filters);
    setDatePreset(dashboardFilterSnapshot.datePreset);
    setSearchInput(dashboardFilterSnapshot.searchInput);
    setPage(1);
    setDashboardFilterSnapshot(null);
    setCameFromDashboard(false);
    setActiveTab('dashboard');
  }, [dashboardFilterSnapshot]);

  const handleResetAllFilters = useCallback(() => {
    setPreviousFiltersSnapshot({
      filters: { ...filters },
      datePreset,
      searchInput,
    });
    setFilters(DEFAULT_FILTERS);
    setDatePreset('all');
    setSearchInput('');
  }, [filters, datePreset, searchInput]);

  const handleUndoResetAllFilters = useCallback(() => {
    if (!previousFiltersSnapshot) return;
    setFilters(previousFiltersSnapshot.filters);
    setDatePreset(previousFiltersSnapshot.datePreset);
    setSearchInput(previousFiltersSnapshot.searchInput);
    setPreviousFiltersSnapshot(null);
  }, [previousFiltersSnapshot]);

  const hasActiveReportFilters =
    filters.status !== 'ALL' ||
    filters.riskLevel !== 'ALL' ||
    filters.executorId !== 'ALL' ||
    filters.projectId !== 'ALL' ||
    filters.serviceType !== 'ALL' ||
    Boolean(filters.startDate) ||
    Boolean(filters.endDate) ||
    Boolean(filters.timeStart) ||
    Boolean(filters.timeEnd) ||
    datePreset !== 'all' ||
    Boolean(searchInput.trim());

  const handleGenerateInvite = async (role: AdminUser['role']) => {
    const companyId = (isSuper ? activeCompanyId : user?.companyId) ?? null;
    if (!user || !companyId) {
      setActionBanner({ tone: 'error', message: 'Pilih perusahaan terlebih dahulu sebelum membuat tautan undangan.' });
      return;
    }
    try {
      setIsGeneratingInvite(true);
      const res = await generateInvite(role, { companyId, createdBy: user.uid });
      const url = `${publicAppOrigin()}/signup#invite=${encodeURIComponent(res.token)}`;
      setInviteLink({ url, expiresAt: res.expiresAt.toLocaleString('id-ID') });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal membuat tautan undangan. Coba lagi.',
      });
    } finally {
      setIsGeneratingInvite(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingUser) return;
    setCreatingUser(true);
    try {
      const created = await createUser({ ...newUser, phone: newUser.phone || undefined });
      void loadAdminUsers();
      setNewUser({ name: '', email: '', password: '', role: 'TEKNISI_LAPANGAN', phone: '' });
      setActionBanner({
        tone: 'success',
        message: `Akun ${created.email} sudah terkonfirmasi dan dapat langsung login. Sampaikan kata sandi awal secara privat.`,
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal membuat akun pengguna. Periksa kembali data input.',
      });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleResetPasswordToDefault = async (targetUser: AdminUser) => {
    try {
      await resetUserPassword(targetUser.id, targetUser.email);
      setActionBanner({
        tone: 'success',
        message: `Permintaan tautan pemulihan untuk ${targetUser.email} telah dikirim.`,
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal mereset kata sandi pengguna.',
      });
    }
  };

  const handleActivate = async (targetUser: AdminUser) => {
    if (!isDirector && targetUser.role === 'ADMIN') {
      setActionBanner({
        tone: 'error',
        message: 'Hanya Direktur yang dapat mengubah status akun Admin lain.',
      });
      return;
    }
    try {
      await activateUser(targetUser.id);
      void loadAdminUsers();
      setActionBanner({
        tone: 'success',
        message: `Akun ${targetUser.name} telah diaktifkan kembali.`,
        undoLabel: 'Urungkan',
        onUndo: async () => {
          await suspendUser(targetUser.id);
          void loadAdminUsers();
          setActionBanner(null);
        },
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal mengaktifkan akun pengguna.',
      });
    }
  };

  const handleSuspend = async (targetUser: AdminUser) => {
    if (!isDirector && targetUser.role === 'ADMIN') {
      setActionBanner({
        tone: 'error',
        message: 'Hanya Direktur yang dapat menonaktifkan akun Admin lain.',
      });
      return;
    }
    try {
      await suspendUser(targetUser.id);
      void loadAdminUsers();
      setActionBanner({
        tone: 'info',
        message: `Akun ${targetUser.name} dinonaktifkan sementara.`,
        undoLabel: 'Urungkan (Aktifkan Kembali)',
        onUndo: async () => {
          await activateUser(targetUser.id);
          void loadAdminUsers();
          setActionBanner(null);
        },
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal menonaktifkan akun pengguna.',
      });
    }
  };

  const exportBusyRef = useRef(false);
  const exportTabRef = useRef(activeTab);
  exportTabRef.current = activeTab;
  const handleExport = async (format: 'PDF' | 'EXCEL' | 'CSV') => {
    if (exportBusyRef.current || reportsLoading || reportsError) return;
    exportBusyRef.current = true;
    setIsExporting(true);
    const scope = dashboardScopeRef.current, filterKey = reportListKeyRef.current;
    const current = () => dashboardScopeRef.current === scope && reportListKeyRef.current === filterKey && exportTabRef.current === activeTab;
    debugStep('REPORT_EXPORT_' + format, 'start');
    try {
      const fetched = await fetchAllAdminReports(effectiveFilters);
      if (!current()) return;
      const selected = activeTab === 'anomalies' ? fetched.filter(r => r.status === 'FLAGGED' || r.riskScore >= 40) : fetched;
      const rows = reportExportRows(selected);
      if (!rows.length) {
        setActionBanner({ tone: 'info', message: 'Tidak ada laporan sesuai filter untuk diekspor.' });
        return;
      }
      if (format === 'PDF') {
        const cols = ['Tanggal Pembuatan', 'Proyek', 'Klien', 'Teknisi', 'Layanan', 'Status', 'Check-in', 'Check-out', 'Skor Risiko', 'Level Risiko'];
        exportTableToPDF(rows, cols, 'Laporan Lapangan', 'Laporan_FieldWork');
      } else if (format === 'EXCEL') exportTableToExcel(rows, 'Laporan_FieldWork');
      else {
        const url = URL.createObjectURL(new Blob(['\uFEFF', reportRowsToCsv(rows)], { type: 'text/csv;charset=utf-8;' }));
        const a = document.createElement('a');
        a.href = url; a.download = 'Laporan_FieldWork.csv'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      debugStep('REPORT_EXPORT_' + format, 'success', rows.length);
      setActionBanner({ tone: 'success', message: `File ${format} berisi ${rows.length} laporan sesuai filter telah dibuat. Periksa daftar unduhan.` });
    } catch (err) {
      if (current()) setActionBanner({ tone: 'error', message: reportFailure('REPORT_EXPORT_' + format, err, 'Ekspor belum berhasil. Muat ulang laporan lalu coba lagi.').message });
    } finally {
      exportBusyRef.current = false; setIsExporting(false);
    }
  };

  /**
   * Membuka modal Unduh Arsip Foto Raw (.ZIP kompatibel WinRAR) untuk 1 laporan yang sedang dibuka.
   */
  const archiveCurrent = (ticket: ReportSelectionTicket | null) =>
    isCurrentReportSelection(archiveTicketRef.current, ticket, dashboardScopeRef.current);
  const closeArchive = () => {
    if (archiveDownloading) return;
    archiveTicketRef.current = null;
    setArchiveModalOpen(false);
    setArchivePreparing(false);
    setArchiveTargetReports([]);
    setArchivePreviewEntries([]);
  };
  const handleOpenArchiveForSingleReport = (report: WorkReport) => {
    if (archiveDownloading || !isDetailCurrent(detailSelection, report.id)) return;
    archiveTicketRef.current = createReportSelection(dashboardScopeRef.current, report.id);
    const entries = buildArchivePhotoEntries([report]);
    setArchiveScopeTitle(`${report.clientName || report.projectName} — ${report.executorName}`);
    setArchivePreparing(false);
    setArchiveTargetReports([report]);
    setArchivePreviewEntries(entries);
    setArchiveModalOpen(true);
  };

  /** Siapkan foto hanya pada halaman aktif; tiket unik menolak hasil sesudah tutup/buka ulang. */
  const handleOpenArchiveForFilteredReports = async () => {
    if (archivePreparing || archiveDownloading) return;
    const ticket = createReportSelection(dashboardScopeRef.current, 'visible-reports');
    archiveTicketRef.current = ticket;
    setArchivePreparing(true);
    setArchiveModalOpen(true);
    setArchiveScopeTitle(`Halaman Laporan Aktif (${visibleReports.length} laporan)`);
    setArchivePreviewEntries([]); setArchiveTargetReports([]);
    try {
      const fullReports = await Promise.all(visibleReports.map(r => fetchAdminReportDetail(r.id)));
      if (!archiveCurrent(ticket)) return;
      const entries = buildArchivePhotoEntries(fullReports);
      setArchiveTargetReports(fullReports);
      setArchivePreviewEntries(entries);
    } catch (err) {
      if (!archiveCurrent(ticket)) return;
      setArchiveModalOpen(false); setArchivePreviewEntries([]); setArchiveTargetReports([]);
      setActionBanner({ tone: 'error', message: reportFailure('PHOTO_ARCHIVE_PREPARE', err, 'Foto belum dapat dimuat lengkap. Coba lagi.').message });
    } finally {
      if (archiveCurrent(ticket)) setArchivePreparing(false);
    }
  };

  /** Unduhan bersifat baca-saja; hanya tiket yang memulai operasi dapat menyelesaikannya. */
  const handleExecuteArchiveDownload = async () => {
    const archiveTicket = archiveTicketRef.current;
    if (archiveDownloading || archivePreparing || archivePreviewEntries.length === 0 || !archiveCurrent(archiveTicket)) return;
    setArchiveDownloading(true);
    const ticket = detailSelection;
    try {
      const result = await downloadRawPhotosArchiveAndOffload(archiveTargetReports, {
        offloadRawFromDb: false,
        isCurrent: () => archiveCurrent(archiveTicket),
      });
      if (!archiveCurrent(archiveTicket)) return;
      if (ticket && isDetailCurrent(ticket) && archiveTargetReports.some(r => r.id === ticket.id)) {
        const refreshed = await fetchAdminReportDetail(ticket.id).catch(() => null);
        if (archiveCurrent(archiveTicket) && refreshed) acceptDetailResult(ticket, refreshed);
      }
      if (!archiveCurrent(archiveTicket)) return;
      await loadReports();
      if (!archiveCurrent(archiveTicket)) return;
      setArchiveModalOpen(false);
      setActionBanner({
        tone: 'success',
        message: `Arsip ${result.archiveFilename} (${result.totalPhotosArchived} foto) dibuat. Foto asli tetap tersimpan. Periksa unduhan.`,
      });
    } catch (err) {
      if (archiveCurrent(archiveTicket)) setActionBanner({
        tone: 'error',
        message: reportFailure('PHOTO_ARCHIVE', err, 'Arsip belum dapat dibuat lengkap. Coba lagi; foto asli tidak dihapus.').message,
      });
    } finally {
      if (archiveCurrent(archiveTicket)) setArchiveDownloading(false);
    }
  };

  const handleAdminReview = async () => {
    const ticket = detailSelection;
    const notes = normalizedReviewNotes(adminReviewNotes);
    if (!ticket || !selectedReport || !isDetailCurrent(ticket, selectedReport.id) ||
      !isReviewableStatus(selectedReport.status) || !notes || reviewPendingRef.current.has(reviewKey(ticket))) return;
    reviewPendingRef.current.add(reviewKey(ticket));
    setIsSubmittingReview(true);
    try {
      const updated = await reviewReport(ticket.id, notes);
      if (isDetailCurrent(ticket)) {
        if (!acceptDetailResult(ticket, updated)) throw new Error('Identitas laporan tidak sesuai.');
        setIsReviewing(false);
        setAdminReviewNotes('');
      }
      if (ticket.scope === dashboardScopeRef.current) await refreshSummaryAndReports();
    } catch (err) {
      if (isDetailCurrent(ticket)) setActionBanner({
        tone: 'error',
        message: reportFailure('ADMIN_REVIEW', err, 'Verifikasi belum dapat dipastikan tersimpan. Muat ulang laporan sebelum mencoba lagi.').message,
      });
    } finally {
      reviewPendingRef.current.delete(reviewKey(ticket));
      const current = detailSelectionRef.current;
      if (current && current.scope === ticket.scope && current.id === ticket.id &&
          isDetailCurrent(current)) setIsSubmittingReview(false);
    }
  };

  // Menu terkonsolidasi menjadi 10 modul utama yang fokus (tanpa duplikasi halaman di sidebar)
  // dengan tetap mendukung penuh seluruh alias activeTab lama dan grup standar.
  const isMarketingUser = user?.role === 'MARKETING';
  const ALL_ITEMS: {
    id: Tab;
    label: string;
    shortLabel: string;
    group: string;
    icon: React.ReactNode;
    danger?: boolean;
    badge?: number;
    roles: string[];
    keywords?: string[];
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      shortLabel: 'Dashboard',
      group: '',
      icon: <LayoutDashboard size={16} />,
      roles: ['ADMIN', 'SUPERADMIN'],
      keywords: ['dashboard', 'ringkasan', 'kpi'],
    },
    {
      id: 'reports',
      label: 'Laporan Kerja',
      shortLabel: 'Laporan Kerja',
      group: '',
      icon: kpi.flaggedJobs > 0 ? <ShieldAlert size={16} /> : <CheckCircle2 size={16} />,
      danger: kpi.flaggedJobs > 0,
      badge: kpi.flaggedJobs > 0 ? kpi.flaggedJobs : undefined,
      roles: ['ADMIN', 'SUPERADMIN'],
      keywords: ['laporan kerja', 'digital report', 'verifikasi', 'pdf'],
    },
    {
      id: 'tracking',
      label: 'Peta Lokasi',
      shortLabel: 'Peta Lokasi',
      group: '',
      icon: <MapPin size={16} />,
      roles: ['ADMIN', 'SUPERADMIN'],
      keywords: ['lokasi teknisi', 'gps', 'peta'],
    },
    {
      id: 'customers',
      label: 'Pelanggan',
      shortLabel: 'Pelanggan',
      group: '',
      icon: <Users size={16} />,
      roles: ['ADMIN', 'SUPERADMIN'],
      keywords: ['pelanggan', 'klien', 'koordinat', 'radius'],
    },
    {
      id: 'approval',
      label: 'Tim & Akun',
      shortLabel: 'Tim & Akun',
      group: '',
      icon: <UserCheck size={16} />,
      roles: ['ADMIN', 'SUPERADMIN'],
      keywords: ['teknisi', 'anggota', 'akun', 'tim'],
    },
    ...(qaCleanupEnabled ? [{
      id: 'qa-cleanup' as const,
      label: 'Kelola Data Uji',
      shortLabel: 'Data Uji',
      group: '',
      icon: <ShieldCheck size={16} />,
      roles: ['ADMIN'],
      keywords: ['data uji', 'qa', 'arsip', 'pulihkan', 'data dummy'],
    }] : []),
    {
      id: 'templates',
      label: 'Pengaturan',
      shortLabel: 'Pengaturan',
      group: '',
      icon: <Settings2 size={16} />,
      roles: ['ADMIN', 'SUPERADMIN'],
      keywords: ['pengaturan', 'kop', 'radius', 'profil'],
    },
  ];

  // Petakan alias tab lama ke ID menu induk di sidebar agar highlight menu selalu akurat
  const sidebarActiveTabId = useMemo<Tab>(() => {
    if (activeTab === 'kontrol-rayap') return 'customers';
    if (activeTab === 'projects') return 'spk-cms';
    if (activeTab === 'anomalies') return 'reports';
    if (activeTab === 'cashflow' || activeTab === 'performa') return 'order-tracking';
    if (activeTab === 'executors') return 'approval';
    if ((activeTab === 'risk-config' || activeTab === 'profile') && isAdmin) {
      return 'templates';
    }
    return activeTab;
  }, [activeTab, isAdmin]);

  const sidebarItems = ALL_ITEMS.filter(i => user && i.roles.includes(user.role));
  const currentTabMeta = sidebarItems.find(i => i.id === sidebarActiveTabId) ?? sidebarItems[0];

  const handleHeaderRefresh = useCallback(() => {
    if (activeTab === 'projects') {
      void loadProjects();
      return;
    }
    if (activeTab === 'dashboard') {
      void refreshSummaryAndReports();
      return;
    }
    if (activeTab === 'reports' || activeTab === 'anomalies') {
      void loadReports();
      return;
    }
    if (activeTab === 'tracking') {
      void loadTracking();
      return;
    }
    if (showPerformance) {
      setPerformanceRefresh(value => value + 1);
      return;
    }
    if (activeTab === 'approval' || activeTab === 'executors') {
      void loadAdminUsers();
      return;
    }
    void refreshSummaryAndReports();
  }, [activeTab, showPerformance, loadProjects, loadReports, refreshSummaryAndReports, loadTracking, loadAdminUsers]);

  // Konfigurasi kompatibilitas indikator mobile bottom navigation (dipertahankan untuk invariant showFloatingBottom = true)
  const showFloatingBottom = true;

  return (
    <AppLayout
      sidebarItems={sidebarItems}
      activeTab={sidebarActiveTabId}
      onTabChange={id => {
        setCameFromDashboard(false);
        setPerformanceScope(null);
        setActiveTab(id as Tab);
      }}
      isSidebarOpen={mobileMenuOpen}
      onSidebarOpenChange={setMobileMenuOpen}
      header={
        <Header
          currentUser={user!}
          onLogout={logout}
          onMenuToggle={() => setMobileMenuOpen(!mobileMenuOpen)}
          mobileMenuOpen={mobileMenuOpen}
          pageTitle={currentTabMeta?.label ?? 'PT Guci Emas Pratama'}
          pageGroup={currentTabMeta?.group}
          onRefresh={handleHeaderRefresh}
          modules={sidebarItems}
          activeModuleId={sidebarActiveTabId}
          onSelectModule={id => {
            setCameFromDashboard(false);
            setPerformanceScope(null);
            setActiveTab(id as Tab);
          }}
          onOpenAppGuide={() => {
            setMobileMenuOpen(false);
            setAppGuideMode('hub');
          }}
        />
      }
      dynamicIslandItems={showFloatingBottom ? [] : []}
      sidebarHeader={
        <div>
          <strong className="block text-sm leading-tight font-bold text-white">
            Fieldwork
          </strong>
          <p className="text-[11px] text-white/75 mt-0.5">
            PT Guci Emas Pratama
          </p>
          {isSuper && <CompanyPicker />}
        </div>
      }
    >
      <div data-testid="admin-content-shell" className="space-y-6 w-full min-w-0 max-w-none p-3 sm:p-4 lg:px-5 lg:py-4">
        {isSuper && !activeCompanyId && (
          <div
            role="status"
            className="p-4 rounded-xl border border-[var(--status-draft-border)] bg-[var(--status-draft-bg)] text-sm text-[var(--status-draft-text)]"
          >
            Pilih perusahaan untuk melihat ringkasan dan pengaturan.
          </div>
        )}

        {/* Global Action / Undo Feedback Banner */}
        {actionBanner && (
          <div
            role="status"
            aria-live="polite"
            className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm ${
              actionBanner.tone === 'error'
                ? 'bg-[var(--status-flagged-bg)] border-[var(--status-flagged-border)] text-[var(--status-flagged-text)]'
                : actionBanner.tone === 'success'
                ? 'bg-[var(--status-completed-bg)] border-[var(--status-completed-border)] text-[var(--status-completed-text)]'
                : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)]'
            }`}
          >
            <span className="font-medium">{actionBanner.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {actionBanner.onUndo && actionBanner.undoLabel && (
                <button
                  type="button"
                  onClick={() => void actionBanner.onUndo?.()}
                  className="px-3 py-1 rounded-lg bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-semibold hover:bg-[var(--bg-tertiary)] transition-colors inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>{actionBanner.undoLabel}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                aria-label="Tutup pesan status"
                className="p-1 rounded-lg hover:bg-black/5 transition-colors cursor-pointer"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Tab Dashboard: Fokus HANYA pada Data & Visual Penting (Tanpa Tabel Panjang yang Menumpuk di Bawah) */}
        {activeTab === 'dashboard' && (
          <>
          {isAdmin && (isSuper ? activeCompanyId : user?.companyId) && <ClaimEventsPanel key={dashboardScope} companyId={(isSuper ? activeCompanyId : user?.companyId)!} onOpenReport={id => setSelectedReportId(id)} />}
          <OperationsAnalyticsBento
            summary={summaryData}
            quotationSummary={quotationSummary}
            dashboardData={dashboardDataScopeRef.current === dashboardScope ? dashboardData : null}
            projects={projects}
            executors={executors}
            quotations={quotationsList}
            userLocations={userLocations}
            companyDisplayName={user?.name || 'Gucimas Pratama'}
            isLoading={isLoading}
            isRefreshing={isRefreshingSummary}
            error={loadError}
            staleRefreshError={staleRefreshError}
            activeStatusFilter={filters.status}
            previousStatusFilter={previousStatusFilter}
            onRetry={loadInitialDashboard}
            onRefresh={refreshSummaryAndReports}
            onSelectStatusFilter={handleSelectStatusFromBento}
            onUndoStatusFilter={handleUndoStatusFilter}
            onOpenReportsTab={() => handleSelectStatusFromBento('ALL')}
            onCreateTask={canCreateTask ? openTaskCreator : undefined}
            onOpenExecutorsTab={() => {
              setCameFromDashboard(true);
              setActiveTab('executors');
            }}
            onOpenProjectsTab={() => {
              setCameFromDashboard(true);
              setActiveTab('projects');
            }}
            onOpenQuotationsTab={() => {
              setCameFromDashboard(true);
              setActiveTab('quotation');
            }}
            onOpenCustomersTab={() => {
              setCameFromDashboard(true);
              setActiveTab('customers');
            }}
            onOpenReportDetail={id => setSelectedReportId(id)}
          />
          </>
        )}

        {/* Non-dashboard loading & error states */}
        {activeTab !== 'dashboard' && isLoading && (
          <div className="clean-card p-6 space-y-3" aria-busy="true">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        )}

        {activeTab !== 'dashboard' && loadError && !isLoading && (
          <div
            role="alert"
            className="bg-[var(--status-flagged-bg)] border border-[var(--status-flagged-border)] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <p className="text-xs sm:text-sm text-[var(--status-flagged-text)] font-medium">{loadError}</p>
            <button
              type="button"
              onClick={loadInitialDashboard}
              className="self-start sm:self-auto px-3.5 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!isLoading && (
          <AnimatePresence mode="wait" initial={false}>
            <MotionDiv
              key={activeTab}
              variants={ADMIN_TAB_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="space-y-4"
            >
              {(activeTab === 'reports' || activeTab === 'anomalies') && (
                <div className="@container/reports min-w-0 space-y-4">
                  {activeTab === 'reports' && canCreateTask && <div className="flex justify-end"><button type="button" onClick={openTaskCreator} className="min-h-11 inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white px-4 py-2 text-sm font-semibold"><Plus size={16}/> Buat Tugas</button></div>}
                  {/* Navigasi Kembali & Undo jika pengguna masuk dari klik status di Dashboard */}
                  {cameFromDashboard && (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => {
                          setCameFromDashboard(false);
                          setActiveTab('dashboard');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-text)] transition-colors cursor-pointer"
                      >
                        <ArrowLeft size={15} aria-hidden="true" />
                        <span>Kembali ke Dashboard</span>
                      </button>
                      {previousStatusFilter !== null && (
                        <button
                          type="button"
                          onClick={handleUndoStatusFilter}
                          className="px-3 py-1 rounded-lg bg-[var(--bg-tertiary)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Pulihkan Filter Sebelumnya
                        </button>
                      )}
                    </div>
                  )}

                  {/* ── 5 Kartu Ringkasan KPI (Laporan Kerja — Fieldwork Glassmorphism & Micro-Interactions) ── */}
                  <div data-app-tour="reports-kpi" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('reports');
                        setFilters(prev => ({ ...prev, status: 'ALL' }));
                      }}
                      className={`kpi-card neutral group text-left cursor-pointer ${
                        activeTab === 'reports' && filters.status === 'ALL'
                          ? 'ring-2 ring-[var(--accent)]/40 border-[var(--accent)]'
                          : ''
                      }`}
                    >
                      <div>
                        <span>Laporan sesuai filter</span>
                        <span className="text-[11px] font-semibold text-[#1f7a4c] dark:text-emerald-300 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all duration-150 whitespace-nowrap shrink-0">
                          Semua ›
                        </span>
                      </div>
                      <strong className="font-mono tabular-nums tracking-tight">
                        {matchedReportList ? totalCount : '—'}
                      </strong>
                      <small className="group-hover:text-[var(--text-secondary)] transition-colors duration-150">
                        Klik untuk semua status
                      </small>
                    </button>

                    <button
                      type="button"
                      onClick={() => applyAllPeriodStatus(FINISHED_STATUS_FILTER)}
                      className={`kpi-card completed group text-left cursor-pointer ${
                        activeTab === 'reports' && filters.status === FINISHED_STATUS_FILTER
                          ? 'ring-2 ring-emerald-600/35 border-emerald-600'
                          : ''
                      }`}
                    >
                      <div>
                        <span>Selesai</span>
                        <span className="text-[11px] font-semibold text-[#1f7a4c] dark:text-emerald-300 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all duration-150 whitespace-nowrap shrink-0">
                          Filter ›
                        </span>
                      </div>
                      <strong className="font-mono tabular-nums tracking-tight">
                        {dashboardDataScopeRef.current === dashboardScope ? dashboardData?.completed ?? '—' : '—'}
                      </strong>
                      <small className="group-hover:text-[var(--text-secondary)] transition-colors duration-150">
                        Sudah check-out · termasuk perlu ditinjau
                      </small>
                    </button>

                    <button
                      type="button"
                      onClick={() => applyAllPeriodStatus('FLAGGED')}
                      className={`kpi-card flagged group text-left cursor-pointer ${
                        activeTab === 'reports' && filters.status === 'FLAGGED'
                          ? 'ring-2 ring-rose-600/35 border-rose-600'
                          : ''
                      }`}
                    >
                      <div>
                        <span>Perlu Pemeriksaan</span>
                        <span className="text-[11px] font-semibold text-[#b54141] dark:text-rose-300 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all duration-150 whitespace-nowrap shrink-0">
                          Tinjau ›
                        </span>
                      </div>
                      <strong className="font-mono tabular-nums tracking-tight">
                        {dashboardDataScopeRef.current === dashboardScope ? dashboardData?.flagged ?? '—' : '—'}
                      </strong>
                      <small className="group-hover:text-[var(--text-secondary)] transition-colors duration-150">
                        Status perlu ditinjau · semua periode
                      </small>
                    </button>

                    <button
                      type="button"
                      onClick={() => applyAllPeriodStatus('WORKING')}
                      className={`kpi-card working group text-left cursor-pointer ${
                        activeTab === 'reports' && filters.status === 'WORKING'
                          ? 'ring-2 ring-amber-600/35 border-amber-600'
                          : ''
                      }`}
                    >
                      <div>
                        <span>Sedang Dikerjakan</span>
                        <span className="text-[11px] font-semibold text-[#b47818] dark:text-amber-300 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all duration-150 whitespace-nowrap shrink-0">
                          Pantau ›
                        </span>
                      </div>
                      <strong className="font-mono tabular-nums tracking-tight">
                        {dashboardDataScopeRef.current === dashboardScope ? dashboardData?.working ?? '—' : '—'}
                      </strong>
                      <small className="group-hover:text-[var(--text-secondary)] transition-colors duration-150">
                        Sedang berlangsung · semua periode
                      </small>
                    </button>

                    <div className="kpi-card ready col-span-2 sm:col-span-1 cursor-default">
                      <div>
                        <span>Rata-Rata Durasi Selesai</span>
                        <Clock size={13} className="text-[#356c91] dark:text-sky-300 shrink-0" />
                      </div>
                      <strong className="font-mono tabular-nums tracking-tight">
                        {formatAdminRecordedDuration(kpi.avgDurationMinutes == null ? null : kpi.avgDurationMinutes * 60, true)}
                      </strong>
                      <small>
                        Checkout tercatat · 30 hari · Skor Risiko Rata-rata: {kpi.avgRiskScore}
                      </small>
                    </div>
                  </div>

                  {activeTab === 'anomalies' && (
                    <div className="bg-[var(--status-flagged-bg)] border border-[var(--status-flagged-border)] rounded-xl p-4 mb-4">
                      <h3 className="text-sm font-bold text-[var(--status-flagged-text)] mb-1.5">
                        Kriteria Tinjauan
                      </h3>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                        Contoh kondisi yang perlu ditinjau, sesuai data proyek dan konfigurasi perusahaan:
                      </p>
                      <ul className="list-disc list-inside text-xs sm:text-sm text-[var(--text-secondary)] mt-2 space-y-1 ml-1">
                        <li>
                          Lokasi check-in atau check-out berada di luar radius proyek.
                        </li>
                        <li>
                          Durasi kerja terlalu singkat sesuai pengaturan risiko.
                        </li>
                        <li>Dokumentasi atau data tindakan belum lengkap.</li>
                      </ul>
                    </div>
                  )}

                  {/* Filter & Action Toolbar (2 Baris Terstruktur) */}
                  <div data-app-tour="reports-toolbar" className="clean-card p-4 sm:p-5 space-y-3 bg-[var(--bg-card)] rounded-xl border border-[var(--border-subtle)]">
                    {/* Baris 1: Pencarian Lebar di Kiri + Aksi Rekap & Unduh di Kanan */}
                    <div className="flex flex-col @min-[1100px]/reports:flex-row @min-[1100px]/reports:items-center justify-between gap-3">
                      <div className="relative flex-1 min-w-0 w-full">
                        <Search
                          size={15}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          aria-label="Cari pelaksana, nama proyek, atau alamat"
                          placeholder="Cari pelaksana, nama proyek, atau alamat..."
                          value={searchInput}
                          onChange={e => setSearchInput(e.target.value)}
                          className="w-full h-9 pl-9 pr-8 bg-[var(--bg-tertiary)] rounded-lg border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        />
                        {searchInput && (
                          <button
                            type="button"
                            aria-label="Bersihkan pencarian"
                            onClick={() => setSearchInput('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canGenerateMonthlyRecap(user?.role) && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRecapModalMode('PCO');
                                setShowMonthlyRecapModal(true);
                              }}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
                              title="Buat Laporan Rekapitulasi Pest Control & Kalkulator Permenkes No. 2 Tahun 2023"
                            >
                              <FileText size={13} className="text-[var(--text-muted)]" />
                              <span>Rekap Pest Control</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRecapModalMode('AR');
                                setShowMonthlyRecapModal(true);
                              }}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
                              title="Buat Laporan Rekapitulasi Pengendalian & Monitoring Anti Rayap"
                            >
                              <FileText size={13} className="text-[var(--text-muted)]" />
                              <span>Rekap Anti Rayap</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleOpenArchiveForFilteredReports()}
                          disabled={archivePreparing || visibleReports.length === 0}
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                          title="Unduh arsip foto ZIP tanpa menghapus foto asli"
                        >
                          <Download size={13} />
                          <span>{archivePreparing ? 'Menyiapkan Foto...' : 'Arsip Foto (ZIP)'}</span>
                        </button>

                        <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden divide-x divide-[var(--border-subtle)]">
                          <button
                            type="button"
                            onClick={() => void handleExport('PDF')}
                            disabled={isExporting || reportsLoading || !!reportsError}
                            className="inline-flex items-center gap-1.5 h-9 px-3 hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
                            title="Unduh Laporan (PDF)"
                          >
                            <Download size={13} className="text-[var(--text-muted)]" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExport('EXCEL')}
                            disabled={isExporting || reportsLoading || !!reportsError}
                            className="inline-flex items-center gap-1.5 h-9 px-3 hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
                            title="Unduh Laporan (Excel)"
                          >
                            <span>Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExport('CSV')}
                            disabled={isExporting || reportsLoading || !!reportsError}
                            className="inline-flex items-center gap-1.5 h-9 px-3 hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                            title="Unduh Laporan (CSV)"
                          >
                            <span>{isExporting ? 'Mengunduh...' : 'CSV'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Baris 2: Filter Periode + Filter Layanan + Filter Lengkap */}
                    <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] p-0.5 text-xs">
                          {DATE_PRESETS.map(preset => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => { setDatePreset(preset.id); setFilters(prev => ({ ...prev, startDate: undefined, endDate: undefined })); }}
                              aria-pressed={datePreset === preset.id}
                              className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                                datePreset === preset.id
                                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>

                        <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => setFilters(prev => ({ ...prev, serviceType: 'ALL' }))}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                              filters.serviceType === 'ALL'
                                ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Semua Layanan
                          </button>
                          <button
                            type="button"
                            onClick={() => setFilters(prev => ({ ...prev, serviceType: 'GENERAL_PEST_CONTROL' }))}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                              filters.serviceType !== 'ALL' && filters.serviceType !== 'TERMITE_CONTROL'
                                ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Pest Control
                          </button>
                          <button
                            type="button"
                            onClick={() => setFilters(prev => ({ ...prev, serviceType: 'TERMITE_CONTROL' }))}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                              filters.serviceType === 'TERMITE_CONTROL'
                                ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Anti Rayap
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {hasActiveReportFilters && (
                          <button
                            type="button"
                            onClick={handleResetAllFilters}
                            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <RotateCcw size={12} />
                            <span>Reset</span>
                          </button>
                        )}

                        {previousFiltersSnapshot && !hasActiveReportFilters && (
                          <button
                            type="button"
                            onClick={handleUndoResetAllFilters}
                            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border-focus)] bg-[var(--accent-glow)] text-[var(--accent-text)] text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span>Urungkan Reset</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setShowFilterDrawer(!showFilterDrawer)}
                          aria-expanded={showFilterDrawer}
                          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                            showFilterDrawer
                              ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                              : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <SlidersHorizontal size={12} />
                          <span>Filter Lengkap</span>
                        </button>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {showFilterDrawer && (
                        <motion.div
                          key="admin-filter-drawer"
                          variants={COLLAPSE_PANEL_VARIANTS}
                          initial="initial"
                          animate="animate"
                          exit="exit"
                          className="overflow-hidden"
                        >
                          <div className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                            Dibuat dari tanggal (WIB)
                          </label>
                          <input
                            type="date"
                            value={effectiveFilters.startDate ?? ''}
                            onChange={e => {
                              setFilters(prev => ({ ...prev, startDate: e.target.value, endDate: effectiveFilters.endDate }));
                              setDatePreset('custom');
                            }}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                            Dibuat sampai tanggal (WIB)
                          </label>
                          <input
                            type="date"
                            value={effectiveFilters.endDate ?? ''}
                            onChange={e => {
                              setFilters(prev => ({ ...prev, endDate: e.target.value, startDate: effectiveFilters.startDate }));
                              setDatePreset('custom');
                            }}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                            Rentang jam check-in (WIB)
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="time"
                              aria-label="Jam check-in mulai"
                              value={filters.timeStart ?? ''}
                              onChange={e => setFilters(prev => ({ ...prev, timeStart: e.target.value }))}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] font-mono"
                            />
                            <span className="text-[var(--text-muted)] text-xs">-</span>
                            <input
                              type="time"
                              aria-label="Jam check-in selesai"
                              value={filters.timeEnd ?? ''}
                              onChange={e => setFilters(prev => ({ ...prev, timeEnd: e.target.value }))}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] font-mono"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                            Pelaksana
                          </label>
                          <select
                            aria-label="Pelaksana"
                            disabled={executorLoading || Boolean(executorError)}
                            value={filters.executorId}
                            onChange={e => setFilters(prev => ({ ...prev, executorId: e.target.value }))}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                          >
                            <option value="ALL">{executorLoading ? 'Memuat pelaksana...' : executorError ? 'Daftar pelaksana gagal dimuat' : 'Semua Pelaksana'}</option>
                            {executors.map(u => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                              </option>
                            ))}
                          </select>
                          {executorError && <div role="alert" className="mt-1 text-xs text-[var(--status-flagged-text)]">
                            <p>{executorError}</p>
                            <button type="button" onClick={() => setExecutorRetry(v => v + 1)} className="underline font-semibold">Coba lagi</button>
                          </div>}
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                            Proyek
                          </label>
                          <select
                            value={filters.projectId}
                            onChange={e => setFilters(prev => ({ ...prev, projectId: e.target.value }))}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                          >
                            <option value="ALL">Semua Proyek</option>
                            {projects.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.projectName}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                            Level Risiko
                          </label>
                          <select
                            value={filters.riskLevel}
                            onChange={e => setFilters(prev => ({ ...prev, riskLevel: e.target.value }))}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                          >
                            {RISK_LEVEL_OPTIONS.map(o => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                            Status Laporan
                          </label>
                          <select
                            value={filters.status}
                            onChange={e => setFilters(prev => ({ ...prev, status: e.target.value }))}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                          >
                            <option value={FINISHED_STATUS_FILTER}>Sudah check-out (termasuk perlu ditinjau)</option>
                            {STATUS_OPTIONS.map(o => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                            Jenis Layanan
                          </label>
                          <select
                            value={filters.serviceType}
                            onChange={e => setFilters(prev => ({ ...prev, serviceType: e.target.value }))}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                          >
                            {SERVICE_TYPE_OPTIONS.map(o => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Reports Error State */}
                  {reportsError && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-[var(--status-flagged-bg)] border border-[var(--status-flagged-border)] text-[var(--status-flagged-text)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <span>{reportsError}</span>
                      <button
                        type="button"
                        onClick={() => void loadReports()}
                        className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-semibold hover:bg-[var(--bg-tertiary)] transition-colors cursor-pointer"
                      >
                        Coba Lagi
                      </button>
                    </div>
                  )}

                  {/* Render the fixed table only when the report content has enough room
                      (sidebar pinned or collapsed); otherwise use complete adaptive cards. */}
                  <div data-app-tour="reports-table" className="min-w-0">
                    <div data-testid="wide-report-table" className="hidden @min-[1100px]/reports:block clean-card bg-[var(--bg-card)] rounded-xl border border-[var(--border-subtle)]">
                      <table className="w-full table-fixed text-left text-xs text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                        <colgroup>
                          <col style={{width:'9%'}} /><col style={{width:'12%'}} /><col style={{width:'20%'}} />
                          <col style={{width:'10%'}} /><col style={{width:'13%'}} /><col style={{width:'8%'}} />
                          <col style={{width:'8%'}} /><col style={{width:'11%'}} /><col style={{width:'9%'}} />
                        </colgroup>
                        <thead className="bg-[var(--bg-tertiary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-bold uppercase tracking-wider text-[11px]">
                          <tr>
                            <th className="px-2 py-3 align-top">Tanggal</th>
                            <th className="px-2 py-3 align-top">Pelaksana</th>
                            <th className="px-2 py-3 align-top">Proyek</th>
                            <th className="px-2 py-3 align-top">Layanan</th>
                            <th className="px-2 py-3 align-top">Check-in</th>
                            <th className="px-2 py-3 align-top">Check-out</th>
                            <th className="px-2 py-3 align-top">Durasi</th>
                            <th className="px-2 py-3 align-top">Status</th>
                            <th className="px-2 py-3 align-top text-center">Risiko</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {reportsLoading && visibleReports.length === 0 ? (
                            Array.from({ length: 4 }).map((_, idx) => (
                              <tr key={idx}>
                                <td colSpan={9} className="px-2 py-3 align-top">
                                  <Skeleton className="h-8 w-full rounded-lg" />
                                </td>
                              </tr>
                            ))
                          ) : visibleReports.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="text-center py-10 text-[var(--text-muted)]">
                                <div className="space-y-2">
                                  <p className="text-sm font-medium text-[var(--text-secondary)]">
                                    Tidak ada laporan yang sesuai dengan filter.
                                  </p>
                                  {hasActiveReportFilters && (
                                    <button
                                      type="button"
                                      onClick={handleResetAllFilters}
                                      className="px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                                    >
                                      Reset semua filter
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ) : (
                            visibleReports.map(report => {

                              const svcMeta = getServiceTypeMeta(report.project.serviceType);
                              const statusMeta = getWorkReportStatusMeta(report.status as WorkReportStatus);
                              const checkoutMissing = ['COMPLETED', 'REVIEWED'].includes(report.status) && !hasActualCheckout(report);
                              return (
                                <tr
                                  key={report.id}
                                  onClick={() => setSelectedReportId(report.id)}
                                  className={`fw-open-row cursor-pointer row-fade-in hover:bg-[var(--bg-tertiary)]/80 transition-colors ${
                                    report.riskScore >= 40 ? 'bg-[var(--status-flagged-bg)]/30' : ''
                                  }`}
                                >
                                  <td className="px-2 py-3 align-top font-mono tabular-nums font-medium text-[var(--text-secondary)]">
                                    {formatReportDateWib(report.createdAt)}
                                  </td>
                                  <td className="px-2 py-3 align-top">
                                    <span className="font-bold text-[var(--text-primary)] block">
                                      {report.executor.name}
                                    </span>
                                  </td>
                                  <td className="px-2 py-3 align-top">
                                    <button type="button" aria-label={'Buka detail laporan '+report.project.name}
                                      className="fw-row-link font-bold text-left min-h-11 block [overflow-wrap:anywhere]"
                                      onClick={e=>{ e.stopPropagation(); setSelectedReportId(report.id); }}>
                                      {report.project.name}
                                    </button>
                                    <span className="text-xs text-[var(--text-muted)] block">
                                      {report.project.clientName}
                                    </span>
                                  </td>
                                  <td className="px-2 py-3 align-top">
                                    <span
                                      className={`inline-flex max-w-full flex-wrap items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded border ${svcMeta.badgeClass}`}
                                    >
                                      {svcMeta.shortLabel}
                                    </span>
                                    {report.treatmentSummary && (
                                      <span className="block text-xs text-[var(--text-muted)] mt-0.5">
                                        {report.treatmentSummary.chemicalName}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-2 py-3 align-top font-mono tabular-nums">
                                    {report.checkInAt ? (
                                      <div>
                                        <span className="font-semibold text-[var(--text-primary)]">
                                          {formatReportClockWib(report.checkInAt)}
                                        </span>
                                        <span
                                          className={`block text-xs ${
                                            report.checkInValid
                                              ? 'text-[var(--status-completed-text)]'
                                              : 'text-[var(--status-flagged-text)] font-bold'
                                          }`}
                                        >
                                          {attendanceValidationLabel(report.checkInValid)} · {formatRecordedMeters(report.checkInDistance)}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-[var(--text-muted)]">-</span>
                                    )}
                                  </td>
                                  <td className="px-2 py-3 align-top font-mono tabular-nums">
                                    {report.checkOutAt ? (
                                      <span className="font-semibold text-[var(--text-primary)]">
                                        {formatReportClockWib(report.checkOutAt)}
                                      </span>
                                    ) : report.status === 'WORKING' ? (
                                      <span className="text-[var(--status-working-text)] font-bold">Sedang Dikerjakan</span>
                                    ) : (
                                      <span className="text-[var(--text-muted)]">-</span>
                                    )}
                                  </td>
                                  <td className="px-2 py-3 align-top font-mono tabular-nums">
                                    {formatAdminRecordedDuration(report.durationSeconds, true)}
                                  </td>
                                  <td className="px-2 py-3 align-top">
                                    <span
                                      className={`inline-flex max-w-full flex-wrap items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} aria-hidden="true" />
                                      <span>{statusMeta.label}</span>
                                      {checkoutMissing && <span className="text-[var(--status-flagged-text)]"> · Check-out belum tercatat</span>}
                                    </span>
                                  </td>
                                  <td className="px-2 py-3 align-top text-center">
                                    <RiskBadge level={report.riskLevel} score={report.riskScore} status={report.status} size="sm" className="max-w-full flex-wrap [overflow-wrap:anywhere]" />
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                  {/* All report information and actions at smaller content widths. */}
                  <div data-testid="compact-report-cards" className="grid gap-3 @min-[640px]/reports:grid-cols-2 @min-[1100px]/reports:hidden">
                    {reportsLoading && visibleReports.length === 0 ? (
                      Array.from({length: 4}).map((_, idx) => <div key={idx} className="clean-card p-4 rounded-xl"><Skeleton className="h-32 w-full rounded-lg" /></div>)
                    ) : visibleReports.length === 0 ? (
                      <div className="clean-card bg-[var(--bg-card)] p-6 rounded-xl text-center text-xs text-[var(--text-muted)] space-y-2 col-span-full">
                        <p>Tidak ada laporan yang sesuai dengan filter.</p>
                        {hasActiveReportFilters && (
                          <button
                            type="button"
                            onClick={handleResetAllFilters}
                            className="px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold"
                          >
                            Reset semua filter
                          </button>
                        )}
                      </div>
                    ) : (
                      visibleReports.map(report => {

                        const svcMeta = getServiceTypeMeta(report.project.serviceType);
                        const statusMeta = getWorkReportStatusMeta(report.status as WorkReportStatus);
                              const checkoutMissing = ['COMPLETED', 'REVIEWED'].includes(report.status) && !hasActualCheckout(report);
                        return (
                          <div
                            key={report.id}
                            className={`min-w-0 flex flex-col gap-3 clean-card bg-[var(--bg-card)] p-4 rounded-xl border [overflow-wrap:anywhere] ${
                              report.riskScore >= 40
                                ? 'border-[var(--status-flagged-border)]'
                                : 'border-[var(--border-subtle)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.label}
                                </span>
                                {checkoutMissing && <span className="text-xs text-[var(--status-flagged-text)]">Check-out belum tercatat</span>}
                                <RiskBadge level={report.riskLevel} score={report.riskScore} status={report.status} size="sm" className="max-w-full flex-wrap [overflow-wrap:anywhere]" />
                              </div>
                              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                                {formatReportDateWib(report.createdAt)}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded border mb-1 ${svcMeta.badgeClass}`}
                              >
                                {svcMeta.shortLabel}
                              </span>
                              {report.treatmentSummary && <p className="text-xs text-[var(--text-muted)] mb-1">Bahan: {report.treatmentSummary.chemicalName}</p>}
                              <h4 className="font-bold text-sm text-[var(--text-primary)]">{report.executor.name}</h4>
                              <p className="text-xs text-[var(--text-secondary)] font-semibold mt-0.5">
                                {report.project.name}
                              </p>
                              <p className="text-xs text-[var(--text-muted)] mt-0.5">{report.project.clientName}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs bg-[var(--bg-tertiary)] p-2.5 rounded-lg border border-[var(--border-subtle)] font-mono tabular-nums [&>*]:min-w-0">
                              <div>
                                <span className="text-xs text-[var(--text-muted)] block font-sans">CHECK-IN</span>
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {report.checkInAt
                                    ? formatReportClockWib(report.checkInAt)
                                    : '-'}
                                </span>
                                {report.checkInAt && <span className={`block text-xs font-sans ${report.checkInValid === false ? 'text-[var(--status-flagged-text)] font-bold' : 'text-[var(--text-muted)]'}`}>
                                  {attendanceValidationLabel(report.checkInValid)} · {formatRecordedMeters(report.checkInDistance)}
                                </span>}
                              </div>
                              <div>
                                <span className="text-xs text-[var(--text-muted)] block font-sans">CHECK-OUT</span>
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {report.checkOutAt
                                    ? formatReportClockWib(report.checkOutAt)
                                    : report.status === 'WORKING'
                                    ? 'Sedang Dikerjakan'
                                    : '-'}
                                </span>
                              </div>
                              <div className="col-span-2 pt-1 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-1 text-xs">
                                <span className="text-[var(--text-muted)] font-sans">Durasi: {formatAdminRecordedDuration(report.durationSeconds)}</span>
                                {!report.checkInAt && report.checkInValid === false && (
                                  <span className="text-[var(--status-flagged-text)] font-bold font-sans">
                                    Perlu tinjauan GPS
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedReportId(report.id)}
                              className="mt-auto w-full min-h-[44px] py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              Lihat Detail Laporan
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                  </div>

                  {/* Pagination Controls */}
                  {totalPages > 1 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-4 border-t border-[var(--border-subtle)]">
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        Menampilkan halaman {page} dari {totalPages} (Total: {totalCount} Laporan)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPage(p => Math.max(1, p - 1))}
                          disabled={page === 1}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] hover:opacity-90 text-[var(--text-primary)] text-xs font-bold transition-opacity disabled:opacity-50 cursor-pointer"
                        >
                          Sebelumnya
                        </button>
                        <button
                          type="button"
                          onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                          disabled={page === totalPages}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] hover:opacity-90 text-[var(--text-primary)] text-xs font-bold transition-opacity disabled:opacity-50 cursor-pointer"
                        >
                          Selanjutnya
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(activeTab === 'projects' || activeTab === 'spk-cms') && (
                <div data-app-tour="spk-workspace" className="space-y-5">
                  {/* Unified Sub-Tab Bar: SPK | Lokasi & Daftar Proyek | Pengaturan Radius Geofence */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-card)] p-2 rounded-2xl border border-[var(--border-subtle)]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {user?.role !== 'INVENTORY' && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('spk-cms')}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                            activeTab === 'spk-cms'
                              ? 'bg-[var(--accent)] text-white shadow-2xs'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                          }`}
                        >
                          Penugasan &amp; Jadwal SPK
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab('projects')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          activeTab === 'projects'
                            ? 'bg-[var(--accent)] text-white shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                        }`}
                      >
                        Lokasi &amp; Radius Proyek {activeTab === 'projects' ? (matchedProjects ? `(${projectTotalCount})` : '') : (overviewProjectCount !== null ? `(${overviewProjectCount})` : '')}
                      </button>
                    </div>
                  </div>

                  {activeTab === 'spk-cms' && user?.role !== 'INVENTORY' && <SPKPage />}

                  {(activeTab === 'projects' || user?.role === 'INVENTORY') && (
                    <div className="space-y-4">
                      {isAdmin && <div className="clean-card p-4 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">Radius Check-in per Proyek</h3>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">Radius mengikuti lokasi proyek yang tersimpan. Bukti di luar radius masuk tinjauan. Tidak ada pengaturan radius global dari halaman ini.</p>
                      </div>}
                  <div className="flex flex-col md:flex-row gap-3 p-4 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl">
                    <div className="flex-1 relative">
                      <Search
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                        size={16}
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        aria-label="Cari proyek, klien, alamat"
                        placeholder="Cari proyek, pelanggan, atau alamat..."
                        className="w-full pl-9 pr-4 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        value={projectSearch}
                        onChange={e => setProjectSearch(e.target.value)}
                      />
                    </div>
                    <select
                      aria-label="Filter layanan proyek"
                      className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      value={projectServiceType}
                      onChange={e => setProjectServiceType(e.target.value)}
                    >
                      <option value="ALL">Semua Layanan</option>
                      {SERVICE_TYPE_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter status proyek"
                      className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      value={projectStatus}
                      onChange={e => setProjectStatus(e.target.value)}
                    >
                      <option value="ALL">Semua Status</option>
                      <option value="OPEN">Terbuka</option>
                      <option value="LOCKED">Terkunci</option>
                    </select>
                  </div>

                  {projectBusy ? (
                    <div role="status" className="py-10 text-center text-sm text-[var(--text-muted)]">Memuat daftar proyek...</div>
                  ) : projectError ? (
                    <div role="alert" className="p-5 clean-card bg-[var(--bg-card)] text-sm text-[var(--text-secondary)] space-y-3">
                      <p>{projectError}</p>
                      <button type="button" onClick={() => void loadProjects()} className="rounded-lg px-3 py-2 border border-[var(--border-subtle)] font-semibold">Muat Ulang</button>
                    </div>
                  ) : projectListRows.length === 0 ? (
                    <div className="text-center py-10 bg-[var(--bg-card)] rounded-xl border border-[var(--border-subtle)] border-dashed text-[var(--text-muted)] text-sm font-semibold">
                      Proyek tidak ditemukan.
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {projectListRows.map(proj => {
                          const svcMeta = getServiceTypeMeta(proj.serviceType);
                          return (
                            <div
                              key={proj.id}
                              className="clean-card bg-[var(--bg-card)] p-5 rounded-xl border border-[var(--border-subtle)] space-y-3"
                            >
                              <div className="flex items-start justify-between">
                                <div>
                                  <span
                                    className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded border mb-1 ${svcMeta.badgeClass}`}
                                  >
                                    {svcMeta.label}
                                  </span>
                                  <h3 className="font-bold text-base text-[var(--text-primary)]">
                                    {proj.projectName}
                                  </h3>
                                  <p className="text-xs text-[var(--text-muted)] font-medium">{proj.clientName}</p>
                                </div>
                                {proj.lockedAt ? (
                                  <span className="text-xs font-bold text-[var(--text-secondary)] bg-[var(--bg-tertiary)] px-2 py-0.5 rounded border border-[var(--border-subtle)]">
                                    Terkunci
                                  </span>
                                ) : (
                                  <span className="text-xs font-bold text-[var(--status-completed-text)] bg-[var(--status-completed-bg)] px-2 py-0.5 rounded border border-[var(--status-completed-border)]">
                                    Terbuka
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[var(--text-secondary)] flex items-start gap-1.5">
                                <MapPin size={14} className="text-[var(--text-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{proj.address}</span>
                              </p>
                              {proj.targetFocus?.length > 0 && (
                                <p className="text-xs text-[var(--text-muted)]">
                                  Sasaran:{' '}
                                  <span className="font-semibold text-[var(--text-secondary)]">
                                    {proj.targetFocus.join(', ')}
                                  </span>
                                </p>
                              )}
                              {proj.focusTarget && (!proj.targetFocus || proj.targetFocus.length === 0) && (
                                <p className="text-xs text-[var(--text-muted)]">
                                  Sasaran:{' '}
                                  <span className="font-semibold text-[var(--text-secondary)]">{proj.focusTarget}</span>
                                </p>
                              )}
                              <div className="bg-[var(--bg-tertiary)] p-3 rounded-lg border border-[var(--border-subtle)] text-xs grid grid-cols-2 gap-2">
                                <div>
                                  <span className="text-[var(--text-muted)] block text-[11px]">TANGGAL</span>
                                  <span className="font-semibold text-[var(--text-secondary)]">{proj.workDate}</span>
                                </div>
                                <div>
                                  <span className="text-[var(--text-muted)] block text-[11px]">RADIUS</span>
                                  <span className="font-semibold text-[var(--text-secondary)]">
                                    {proj.radius} meter
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--text-muted)] block text-[11px]">LUAS AREA</span>
                                  <span className="font-semibold text-[var(--text-secondary)]">
                                    {proj.buildingAreaSqm ? `${proj.buildingAreaSqm} m²` : '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--text-muted)] block text-[11px]">DIBUAT OLEH</span>
                                  <span className="font-semibold text-[var(--text-secondary)]">
                                    {proj.createdByName || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--text-muted)] block text-[11px]">KONTRAK</span>
                                  <span className="font-semibold text-[var(--text-secondary)]">
                                    {proj.contractType === 'RECURRING' ? 'Berkala' : 'Sekali Layanan'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--text-muted)] block text-[11px]">GARANSI</span>
                                  <span className="font-semibold text-[var(--text-secondary)]">
                                    {proj.warrantyMonths > 0 ? `${proj.warrantyMonths} bulan` : '-'}
                                  </span>
                                </div>
                              </div>
                              {proj.contractType === 'RECURRING' && proj.nextServiceDate && (
                                <p className="text-xs text-[var(--status-working-text)] bg-[var(--status-working-bg)] px-2.5 py-1 rounded border border-[var(--status-working-border)]">
                                  Layanan berikutnya:{' '}
                                  {new Date(proj.nextServiceDate).toLocaleDateString('id-ID', {
                                    day: 'numeric',
                                    month: 'long',
                                    year: 'numeric',
                                  })}
                                </p>
                              )}
                              <div className="pt-2 border-t border-[var(--border-subtle)] mt-2 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => setSelectedProject(proj)}
                                  className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 transition-opacity px-3 py-1.5 rounded-lg hover:bg-[var(--accent-muted)] cursor-pointer"
                                >
                                  Lihat Detail Proyek
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {projectTotalPages > 1 && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-4 border-t border-[var(--border-subtle)]">
                          <span className="text-xs font-semibold text-[var(--text-muted)]">
                            Menampilkan halaman {projectPage} dari {projectTotalPages} (Total: {projectTotalCount}{' '}
                            Proyek)
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setProjectPage(p => Math.max(1, p - 1))}
                              disabled={projectPage === 1}
                              className="px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] text-[var(--text-primary)] text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              Sebelumnya
                            </button>
                            <button
                              type="button"
                              onClick={() => setProjectPage(p => Math.min(projectTotalPages, p + 1))}
                              disabled={projectPage === projectTotalPages}
                              className="px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] text-[var(--text-primary)] text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              Selanjutnya
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

              {activeTab === 'tracking' && (
                <div className="space-y-4">
                  {/* Header Switcher: Posisi Saat Ini vs Riwayat Rute (Tanpa ikon dekoratif) */}
                  <div data-app-tour="tracking-mode-switcher" className="clean-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-card)] rounded-xl border border-[var(--border-subtle)]">
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                        Posisi Teknisi dan Riwayat Lokasi
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {trackingMode === 'live'
                          ? 'Menampilkan titik posisi GPS terakhir teknisi dan lokasi pelanggan saat ini.'
                          : 'Menampilkan urutan check-in yang tercatat hari ini (WIB), bukan rekaman GPS perjalanan kontinu.'}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1 bg-[var(--bg-tertiary)] p-1 rounded-lg border border-[var(--border-subtle)] self-start sm:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => setTrackingMode('live')}
                        className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          trackingMode === 'live'
                            ? 'bg-[var(--accent)] text-white shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Posisi Saat Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrackingMode('journey')}
                        className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          trackingMode === 'journey'
                            ? 'bg-[var(--accent)] text-white shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Riwayat Rute
                      </button>
                    </div>
                  </div>

                  {trackingError?.key === trackingKey ? (
                    <div role="alert" className="clean-card p-4 text-sm text-[var(--text-primary)]">
                      {trackingError.message}
                      <button type="button" onClick={() => void loadTracking()} className="ml-3 font-semibold text-[var(--accent-text)] hover:underline">Coba lagi</button>
                    </div>
                  ) : !trackingData || trackingLoading ? (
                    <div role="status" className="clean-card p-4 text-sm text-[var(--text-secondary)]">Memuat data pelacakan...</div>
                  ) : (
                    <>
                  {trackingMode === 'live' && (
                  <div data-app-tour="tracking-activity-cards" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(() => {
                      const now = new Date();
                      const freshness = trackingData.members.map(member => trackingFreshness(member, userLocations.find(l => l.userId === member.id), now));
                      const active10m = freshness.filter(status => status === 'RECENT').length;
                      const active60m = freshness.filter(status => status === 'WITHIN_HOUR').length;
                      const withoutRecentGps = freshness.length - active10m - active60m;
                      const cards = [
                        { label: 'GPS Terbaru', count: active10m, description: 'Titik valid ≤ 10 menit lalu', dot: 'bg-emerald-500' },
                        { label: 'GPS 10–60 Menit', count: active60m, description: 'Titik valid lebih dari 10 hingga 60 menit lalu', dot: 'bg-blue-500' },
                        { label: 'Tidak Ada GPS Baru', count: withoutRecentGps, description: 'Titik lama, belum ada GPS, atau akun nonaktif', dot: 'bg-amber-500' },
                      ];
                      return cards.map(card => (
                        <div key={card.label} className="clean-card p-4 bg-[var(--bg-card)] rounded-xl border border-[var(--border-subtle)]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{card.label}</span>
                            <span className={`w-2 h-2 rounded-full shrink-0 ${card.dot}`} />
                          </div>
                          <span className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-1.5 block">{card.count}</span>
                          <span className="text-xs text-[var(--text-secondary)] mt-0.5 block">{card.description}</span>
                        </div>
                      ));
                    })()}
                  </div>
                  )}

                  {/* Split Layout: Daftar Teknisi di Kiri + Peta Interaktif di Kanan */}
                  {(() => {
                    const combinedMembers = trackingData.members
                      .map(member => ({ ...member, loc: userLocations.find(l => l.userId === member.id) }))
                      .filter(m => !trackingMemberSearch.trim() || m.name.toLowerCase().includes(trackingMemberSearch.trim().toLowerCase()));
                    const journeyStops = trackingData.journeyStops;
                    const visibleJourneyStops = selectedTrackingUserId
                      ? journeyStops.filter(s => s.userId === selectedTrackingUserId)
                      : journeyStops;
                    const visibleLocations = selectedTrackingUserId
                      ? userLocations.filter(l => l.userId === selectedTrackingUserId)
                      : userLocations;

                    return (
                      <div data-app-tour="tracking-map-panel" className="clean-card bg-[var(--bg-card)] rounded-xl border border-[var(--border-subtle)] overflow-hidden p-4 space-y-4">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                          <div className="lg:col-span-4 flex flex-col gap-2.5 max-h-[420px]">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[var(--text-primary)]">
                                Pilih Teknisi ({combinedMembers.length})
                              </span>
                              {selectedTrackingUserId && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedTrackingUserId(null)}
                                  className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                                >
                                  Tampilkan Semua
                                </button>
                              )}
                            </div>
                            <input
                              type="text"
                              value={trackingMemberSearch}
                              onChange={e => setTrackingMemberSearch(e.target.value)}
                              placeholder="Cari nama teknisi..."
                              className="w-full h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                            />
                            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                              {combinedMembers.length === 0 ? (
                                <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                                  Teknisi tidak ditemukan.
                                </div>
                              ) : (
                                combinedMembers.map(member => {
                                  const loc = member.loc;
                                  const isSel = selectedTrackingUserId === member.id;
                                  const stopCount = journeyStops.filter(s => s.userId === member.id).length;
                                  const freshness = trackingFreshness(member, loc);
                                  const gpsLabel = freshness === 'RECENT' ? 'GPS terbaru'
                                    : freshness === 'WITHIN_HOUR' ? 'GPS 10–60 menit lalu'
                                    : freshness === 'STALE' ? 'GPS lama (>1 jam)'
                                    : freshness === 'INACTIVE' ? 'Akun nonaktif' : 'Belum ada titik GPS yang dapat diakses';
                                  return (
                                    <button
                                      key={member.id}
                                      type="button"
                                      onClick={() => setSelectedTrackingUserId(isSel ? null : member.id)}
                                      className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                        isSel
                                          ? 'border-[var(--accent)] ring-1 ring-[var(--accent)] bg-[var(--accent-glow)]/20'
                                          : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-tertiary)]'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <span className="w-8 h-8 rounded-full bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-bold flex items-center justify-center shrink-0">
                                            {member.name.slice(0, 2).toUpperCase()}
                                          </span>
                                          <div className="min-w-0">
                                            <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                                              {member.name}
                                            </p>
                                            <p className="text-[11px] text-[var(--text-secondary)]">
                                              {trackingMode === 'journey'
                                                ? `${stopCount} titik check-in tercatat${member.isActive ? '' : ' • Akun nonaktif'}`
                                                : loc
                                                  ? `${gpsLabel} • ${loc.accuracy != null ? `±${Math.round(loc.accuracy)}m` : 'Akurasi tidak diketahui'}`
                                                  : gpsLabel}
                                            </p>
                                          </div>
                                        </div>
                                        <span className="px-2 py-0.5 rounded bg-[var(--bg-tertiary)] text-[var(--text-secondary)] text-[10px] font-mono font-semibold shrink-0">
                                          {trackingMode === 'live' ? (loc ? `${trackingClock(loc.trackedAt)} WIB` : '—') : '—'}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <div className="lg:col-span-8">
                            <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-2xs">
                              {trackingMode === 'journey' && visibleJourneyStops.length === 0 ? (
                                <div className="h-[400px] flex items-center justify-center p-4 text-center text-xs text-[var(--text-muted)]">
                                  Belum ada titik check-in tercatat hari ini untuk teknisi yang dipilih.
                                </div>
                              ) : (
                              <AllProjectsMap
                                projects={projects.filter(p => !p.lockedAt)}
                                userLocations={userLocations}
                                height="400px"
                                mode={trackingMode}
                                selectedUserId={selectedTrackingUserId}
                                journeyStops={journeyStops}
                              />
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Tabel Bawah: Menyesuaikan Mode Posisi Saat Ini vs Riwayat Rute */}
                        {trackingMode === 'journey' ? (
                          <div className="pt-2">
                            <div className="flex items-center justify-between mb-3">
                              <div>
                                <h3 className="font-bold text-sm text-[var(--text-primary)]">
                                  Urutan Riwayat Kunjungan &amp; Rute Teknisi
                                </h3>
                                <p className="text-xs text-[var(--text-muted)]">
                                  Check-in dengan koordinat tercatat pada {trackingData.date} (WIB), termasuk laporan yang perlu ditinjau. Garis putus-putus menghubungkan check-in dengan ID pelaku tercatat, bukan jalur GPS aktual.
                                </p>
                              </div>
                            </div>
                            {visibleJourneyStops.length === 0 ? (
                              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                                Belum ada riwayat titik kunjungan untuk teknisi yang dipilih.
                              </div>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs text-[var(--text-secondary)]">
                                  <thead className="bg-[var(--bg-tertiary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-bold uppercase tracking-wider text-[11px]">
                                    <tr>
                                      <th className="px-4 py-3">Urutan</th>
                                      <th className="px-4 py-3">Teknisi / Penanggung jawab</th>
                                      <th className="px-4 py-3">Lokasi Check-in</th>
                                      <th className="px-4 py-3">Jam</th>
                                      <th className="px-4 py-3">Status</th>
                                      <th className="px-4 py-3 text-right">Peta</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[var(--border-subtle)]">
                                    {visibleJourneyStops.map(stop => (
                                      <tr key={stop.id} className="hover:bg-[var(--bg-tertiary)]/50">
                                        <td className="px-4 py-3 font-mono font-bold text-[var(--text-primary)]">
                                          Titik #{stop.order}
                                        </td>
                                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                                          {stop.userName}
                                          {stop.attribution === 'REPORT_OWNER' && (
                                            <span className="block text-[10px] font-normal text-[var(--text-muted)]">Pemilik laporan; pelaku check-in tidak tercatat</span>
                                          )}
                                        </td>
                                        <td className="px-4 py-3">
                                          <span className="font-semibold text-[var(--text-primary)] block">
                                            {stop.projectName}
                                          </span>
                                          <span className="text-[11px] text-[var(--text-muted)]">{stop.clientName}</span>
                                        </td>
                                        <td className="px-4 py-3 font-mono">{stop.timeLabel} WIB</td>
                                        <td className="px-4 py-3">
                                          <span className="px-2 py-0.5 rounded bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)]">
                                            {stop.statusLabel}
                                          </span>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                          <a
                                            href={`https://www.google.com/maps/search/?api=1&query=${stop.latitude},${stop.longitude}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-xs font-semibold text-[var(--text-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-tertiary)] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] transition-colors inline-block"
                                          >
                                            Buka di Maps
                                          </a>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="pt-2">
                            <div className="flex items-center justify-between mb-3">
                              <div>
                                <h3 className="font-bold text-sm text-[var(--text-primary)]">
                                  Daftar Posisi Saat Ini
                                </h3>
                                <p className="text-xs text-[var(--text-muted)]">
                                  Koordinat GPS terakhir yang dikirim dari perangkat masing-masing teknisi
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void loadTracking()}
                                className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] font-semibold cursor-pointer"
                              >
                                <RefreshCw size={13} aria-hidden="true" /> Perbarui Posisi
                              </button>
                            </div>
                            {visibleLocations.length === 0 ? (
                              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                                Belum ada data lokasi teknisi yang dapat ditampilkan.
                              </div>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs text-[var(--text-secondary)]">
                                  <thead className="bg-[var(--bg-tertiary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-bold uppercase tracking-wider text-[11px]">
                                    <tr>
                                      <th className="px-4 py-3">Nama Teknisi</th>
                                      <th className="px-4 py-3">Waktu Pembaruan</th>
                                      <th className="px-4 py-3">Koordinat (Lat, Lng)</th>
                                      <th className="px-4 py-3">Akurasi GPS</th>
                                      <th className="px-4 py-3 text-right">Peta</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[var(--border-subtle)]">
                                    {visibleLocations.map(loc => (
                                      <tr key={loc.userId} className="row-fade-in hover:bg-[var(--bg-tertiary)]/50">
                                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{loc.userName}</td>
                                        <td className="px-4 py-3">{new Date(loc.trackedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB'}</td>
                                        <td className="px-4 py-3 font-mono">
                                          {loc.latitude}, {loc.longitude}
                                        </td>
                                        <td className="px-4 py-3 font-mono">
                                          {loc.accuracy != null ? `±${Math.round(loc.accuracy)} meter` : '-'}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                          <a
                                            href={`https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-xs font-semibold text-[var(--text-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-tertiary)] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] transition-colors inline-block"
                                          >
                                            Buka di Maps
                                          </a>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                    </>
                  )}
                </div>
              )}

              {activeTab === 'approval' && canOpenPerformance && (
                <nav aria-label="Bagian Tim dan Akun" className="flex flex-wrap gap-2">
                  <button type="button" aria-pressed={!showPerformance}
                    onClick={() => setPerformanceScope(null)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${!showPerformance ? 'bg-[var(--accent)] text-white border-[var(--accent)]' : 'bg-[var(--bg-card)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--bg-tertiary)]'}`}>
                    Kelola Akun
                  </button>
                  <button type="button" aria-pressed={showPerformance}
                    onClick={() => setPerformanceScope(dashboardScope)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${showPerformance ? 'bg-[var(--accent)] text-white border-[var(--accent)]' : 'bg-[var(--bg-card)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--bg-tertiary)]'}`}>
                    Evaluasi Kinerja
                  </button>
                </nav>
              )}
              {showPerformance && user?.companyId && (
                <TechnicianPerformancePanel key={dashboardScope} companyId={user.companyId}
                  actorId={user.uid} refreshKey={performanceRefresh} />
              )}
              {activeTab === 'approval' && !showPerformance && (
                <div className="clean-card p-5 sm:p-6 lg:p-7 space-y-6">
                  {/* Header Halaman (Clean tanpa ikon dekoratif) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
                        Kelola Akun Tim &amp; Staf
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Tambahkan akun teknisi atau admin baru, atau bagikan tautan pendaftaran mandiri.
                      </p>
                    </div>
                    <div className="self-start sm:self-center">
                      {isDirector ? (
                        <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-bold text-xs">
                          Akses Penuh Direktur
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-semibold text-xs">
                          Akses Admin Operasional
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 1. Form Tambah Pengguna Langsung */}
                  <form
                    data-app-tour="approval-create-form"
                    onSubmit={handleCreateUser}
                    className="clean-card p-5 sm:p-6 bg-[#faf9f7] border border-[#e8e5e0] space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-extrabold text-sm text-[var(--text-primary)]">
                          Tambah Akun Staf Baru
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Akun aktif setelah berhasil dibuat.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-[var(--text-secondary)]">Nama Lengkap *</label>
                        <input
                          required
                          placeholder="Contoh: Budi Santoso"
                          value={newUser.name}
                          onChange={e => setNewUser({ ...newUser, name: e.target.value })}
                          className="w-full px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm rounded-xl border border-[var(--border)] bg-white text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-[var(--text-secondary)]">Email Perusahaan *</label>
                        <input
                          required
                          type="email"
                          placeholder="nama@perusahaan.com"
                          value={newUser.email}
                          onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                          className="w-full px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm rounded-xl border border-[var(--border)] bg-white text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-[var(--text-secondary)]">Kata Sandi Awal *</label>
                        <input
                          required
                          type="password"
                          minLength={8}
                          placeholder="Min. 8 karakter"
                          value={newUser.password}
                          onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                          className="w-full px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm rounded-xl border border-[var(--border)] bg-white text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-[var(--text-secondary)]">No. WhatsApp / HP</label>
                        <input
                          placeholder="Contoh: 0812-3456-7890"
                          value={newUser.phone}
                          onChange={e => setNewUser({ ...newUser, phone: e.target.value })}
                          className="w-full px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm rounded-xl border border-[var(--border)] bg-white text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-[var(--text-secondary)]">Peran *</label>
                        <select
                          value={newUser.role}
                          onChange={e => setNewUser({ ...newUser, role: e.target.value as AdminUser['role'] })}
                          className="w-full px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm rounded-xl border border-[var(--border)] bg-white text-[var(--text-primary)] font-semibold focus:outline-none focus:border-[var(--accent)]"
                        >
                          <option value="TEKNISI_LAPANGAN">Teknisi Lapangan (Aplikasi Ponsel)</option>
                          <option value="ADMIN">Admin Operasional</option>
                        </select>
                      </div>

                      <div className="flex items-end">
                        <button
                          type="submit"
                          disabled={creatingUser}
                          className="w-full min-h-[44px] px-5 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-bold rounded-xl disabled:opacity-50 transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Plus size={15} />
                          {creatingUser ? 'Membuat...' : 'Buat Akun Sekarang'}
                        </button>
                      </div>
                    </div>
                  </form>

                  {/* 2. Form Buat Link Undangan */}
                  <div data-app-tour="approval-invite-card" className="clean-card p-5 sm:p-6 bg-[var(--bg-tertiary)]/50 border border-[var(--border-subtle)] space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-extrabold text-sm text-[var(--text-primary)]">
                          Undangan Pendaftaran (7 Hari)
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Calon staf dapat mengisi data diri dan kata sandi secara mandiri melalui tautan ini.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5 items-center">
                      <select
                        value={inviteRole}
                        onChange={e => setInviteRole(e.target.value as AdminUser['role'])}
                        className="px-3.5 py-2 min-h-[44px] text-xs sm:text-sm font-semibold rounded-xl border border-emerald-300 bg-white text-[var(--text-primary)]"
                      >
                        <option value="TEKNISI_LAPANGAN">Undangan: Teknisi Lapangan</option>
                        <option value="ADMIN">Undangan: Admin Perusahaan</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleGenerateInvite(inviteRole)}
                        disabled={isGeneratingInvite}
                        className="min-h-[44px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-xs flex items-center gap-1.5"
                      >
                        <Plus size={14} />
                        {isGeneratingInvite ? 'Membuat...' : 'Buat Tautan Undangan'}
                      </button>
                    </div>

                    {inviteLink && (
                      <div className="p-3.5 bg-white rounded-xl border border-emerald-200 shadow-2xs space-y-2">
                        <p className="text-xs font-bold text-slate-700 flex items-center justify-between">
                          <span>Tautan Pendaftaran Resmi</span>
                          <span className="font-normal text-slate-500 font-mono text-[11px]">Kedaluwarsa: {inviteLink.expiresAt}</span>
                        </p>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={inviteLink.url}
                            className="flex-1 text-xs px-3 py-2.5 min-h-[42px] bg-[#faf9f7] border border-slate-200 rounded-xl font-mono text-[var(--text-primary)] select-all"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(inviteLink.url);
                              setActionBanner({
                                tone: 'success',
                                message: 'Tautan undangan disalin.',
                              });
                            }}
                            className="min-h-[42px] px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs shrink-0"
                          >
                            <Copy size={13} /> Salin Tautan
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Daftar Akun Pengguna Terdaftar */}
                  <div data-app-tour="approval-user-list" className="space-y-4 pt-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-extrabold text-[var(--text-primary)]">
                          Daftar Akun Karyawan Terdaftar
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {adminUsersLoading ? 'Memuat daftar akun...' : adminUsersError ? 'Jumlah akun belum tersedia.' : <>Total {adminUsers.filter(u => u.email.toLowerCase() !== 'lieziragroup@gmail.com' && (u.role as string) !== 'MASTER_SUPER_ADMIN').length} akun terdata di perusahaan ini.</>}
                        </p>
                      </div>

                      {/* Tab Aktif / Tidak Aktif & Search Bar Pengguna (Screenshot 10: beta.jarivis.com/member) */}
                      <div className="flex flex-wrap items-center gap-2">
                        {([
                          { id: 'ALL', label: adminUsersLoading || adminUsersError ? 'Semua' : `Semua (${adminUsers.filter(u => (u.role as string) !== 'MASTER_SUPER_ADMIN' && (u.role as string) !== 'SUPERADMIN').length})` },
                          { id: 'ACTIVE', label: adminUsersLoading || adminUsersError ? 'Aktif' : `Aktif (${adminUsers.filter(u => u.is_active && (u.role as string) !== 'MASTER_SUPER_ADMIN' && (u.role as string) !== 'SUPERADMIN').length})` },
                          { id: 'INACTIVE', label: adminUsersLoading || adminUsersError ? 'Tidak Aktif' : `Tidak Aktif (${adminUsers.filter(u => !u.is_active && (u.role as string) !== 'MASTER_SUPER_ADMIN' && (u.role as string) !== 'SUPERADMIN').length})` },
                        ] as const).map(st => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setMemberStatusFilter(st.id)}
                            disabled={adminUsersLoading || Boolean(adminUsersError)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                              memberStatusFilter === st.id
                                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                                : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full sm:w-64">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={userSearchQ}
                          disabled={adminUsersLoading || Boolean(adminUsersError)}
                          onChange={e => setUserSearchQ(e.target.value)}
                          placeholder="Cari nama, email, NIP..."
                          className="w-full pl-8 pr-3 py-2 min-h-[40px] text-xs rounded-xl border border-[var(--border)] bg-white text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                    </div>

                    {adminUsersLoading ? (
                      <div role="status" className="py-12 text-center text-sm text-[var(--text-secondary)] clean-card p-6">
                        <Loader2 size={16} className="inline animate-spin mr-2" aria-hidden="true" /> Memuat daftar akun...
                      </div>
                    ) : adminUsersError ? (
                      <div role="alert" className="clean-card p-4 text-sm text-[var(--status-flagged-text)]">
                        {adminUsersError}
                        <button type="button" onClick={() => void loadAdminUsers()} className="ml-3 font-semibold text-[var(--accent-text)] hover:underline">Coba lagi</button>
                      </div>
                    ) : adminUsers.length === 0 ? (
                      <div className="py-12 text-center text-xs text-[var(--text-muted)] clean-card p-6">
                        Tidak ada data pengguna terdaftar.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {adminUsers
                          .filter(
                            u =>
                              (u.role as string) !== 'MASTER_SUPER_ADMIN' &&
                              (u.role as string) !== 'SUPERADMIN' &&
                              u.email.toLowerCase() !== 'lieziragroup@gmail.com'
                          )
                          .filter(u => {
                            if (memberStatusFilter === 'ACTIVE' && !u.is_active) return false;
                            if (memberStatusFilter === 'INACTIVE' && u.is_active) return false;
                            if (!userSearchQ.trim()) return true;
                            const q = userSearchQ.toLowerCase();
                            return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.nip || '').toLowerCase().includes(q);
                          })
                          .map(u => {
                            const isSelf = u.id === user?.uid || u.id === (user as any)?.id;
                            const isTargetAdmin = u.role === 'ADMIN';
                            const cannotManage = !isDirector && isTargetAdmin;

                            return (
                              <div
                                key={u.id}
                                className={`clean-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                                  u.is_active ? 'hover:border-emerald-300' : 'bg-rose-50/20 border-rose-200'
                                }`}
                              >
                                <div className="space-y-1.5 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-extrabold text-[var(--text-primary)] text-sm sm:text-base">{u.name}</span>
                                    <span
                                      className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border ${
                                        u.is_active
                                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                          : 'bg-rose-50 text-rose-800 border-rose-200'
                                      }`}
                                    >
                                      {u.is_active ? 'AKTIF' : 'DITANGGUHKAN'}
                                    </span>
                                    <span
                                      className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border ${
                                        u.role === 'ADMIN'
                                          ? 'bg-purple-50 text-purple-800 border-purple-200'
                                          : u.role === 'MARKETING'
                                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                                          : u.role === 'INVENTORY'
                                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                                          : 'bg-teal-50 text-teal-800 border-teal-200'
                                      }`}
                                    >
                                      {u.role === 'ADMIN'
                                        ? 'ADMIN'
                                        : u.role === 'MARKETING'
                                        ? 'MARKETING'
                                        : u.role === 'INVENTORY'
                                        ? 'GUDANG'
                                        : 'TEKNISI'}
                                    </span>
                                    {isSelf && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                        Akun Anda
                                      </span>
                                    )}
                                  </div>

                                  <div className="text-xs text-[var(--text-secondary)] font-mono flex items-center gap-2 flex-wrap">
                                    <span>{u.email}</span>
                                    {u.nip && <span>• NIP: {u.nip}</span>}
                                    {u.phone && <span>• WA: {u.phone}</span>}
                                  </div>

                                  {/* Indikator Status Perangkat & Pengaturan Lokasi (Tanpa ikon emoji) */}
                                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10.5px]">
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                                      Aplikasi: {u.is_active ? 'Aktif' : 'Nonaktif'}
                                    </span>
                                    {u.role === 'TEKNISI_LAPANGAN' && (
                                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                                        Di luar radius: Tinjauan Admin
                                      </span>
                                    )}
                                  </div>

                                  <div className="text-[11px] text-[var(--text-muted)]">
                                    Terdaftar: {new Date(u.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </div>
                                </div>

                                {/* Aksi Manajemen Akun */}
                                <div className="flex items-center gap-2 shrink-0 self-start md:self-center flex-wrap">
                                  {isSelf ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setShowChangePassword(true)}
                                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 text-xs font-bold transition-colors cursor-pointer"
                                      >
                                        Ubah Kata Sandi
                                      </button>
                                      <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200">
                                        Sesi Aktif
                                      </span>
                                    </>
                                  ) : cannotManage ? (
                                    <div
                                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-xs font-semibold"
                                      title="Hanya Direktur yang dapat menonaktifkan akun Admin lain."
                                    >
                                      <Lock size={13} className="text-amber-600" />
                                      <span>Khusus Wewenang Direktur</span>
                                    </div>
                                  ) : (
                                    <>
                                      <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                          <button
                                            type="button"
                                            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer"
                                          >
                                            Kirim Tautan Atur Ulang Sandi
                                          </button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                          <AlertDialogHeader>
                                            <AlertDialogTitle>Reset Kata Sandi {u.name}?</AlertDialogTitle>
                                            <AlertDialogDescription>
                                              Tautan pemulihan akan dikirim ke <strong>{u.email}</strong> agar pemilik akun dapat memilih kata sandi baru.
                                            </AlertDialogDescription>
                                          </AlertDialogHeader>
                                          <AlertDialogFooter>
                                            <AlertDialogCancel className="font-medium">Batalkan</AlertDialogCancel>
                                            <AlertDialogAction
                                              onClick={() => void handleResetPasswordToDefault(u)}
                                              className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                                            >
                                              Ya, Kirim Tautan
                                            </AlertDialogAction>
                                          </AlertDialogFooter>
                                        </AlertDialogContent>
                                      </AlertDialog>

                                      {u.is_active ? (
                                        <AlertDialog>
                                          <AlertDialogTrigger asChild>
                                            <button
                                              type="button"
                                              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 text-xs font-bold transition-colors cursor-pointer"
                                            >
                                              Nonaktifkan Akun
                                            </button>
                                          </AlertDialogTrigger>
                                          <AlertDialogContent>
                                            <AlertDialogHeader>
                                              <AlertDialogTitle>Nonaktifkan Akun {u.name}?</AlertDialogTitle>
                                              <AlertDialogDescription>
                                                Akses pengguna dihentikan selama akun nonaktif. Riwayat pekerjaan tetap tersimpan, dan akun dapat diaktifkan kembali.
                                              </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                              <AlertDialogCancel className="font-medium">Batalkan</AlertDialogCancel>
                                              <AlertDialogAction
                                                onClick={() => void handleSuspend(u)}
                                                className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
                                              >
                                                Ya, Nonaktifkan
                                              </AlertDialogAction>
                                            </AlertDialogFooter>
                                          </AlertDialogContent>
                                        </AlertDialog>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => void handleActivate(u)}
                                          className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-colors shadow-xs cursor-pointer"
                                        >
                                          Aktifkan Akun
                                        </button>
                                      )}

                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'qa-cleanup' && qaCleanupEnabled && user?.role === 'ADMIN' && user.companyId && user.isActive && (
                <QaCleanupPage key={dashboardScope} companyId={user.companyId} actorId={user.uid}
                  onChanged={() => { void refreshSummaryAndReports(); void loadProjects(); void loadAdminUsers(); }}
                  onReportDetail={(id) => setSelectedReportId(id)} />
              )}

              {activeTab === 'quotation' && (
                <div data-app-tour="quotation-workspace">
                  <QuotationPage />
                </div>
              )}
              {(activeTab === 'customers' || activeTab === 'kontrol-rayap') && (
                <div data-app-tour="customers-workspace">
                  <CustomersPage initialSubTab={activeTab === 'kontrol-rayap' ? 'garansi' : 'master'} onTaskScheduled={() => void refreshSummaryAndReports()} taskRequest={taskRequest} onTaskRequestHandled={()=>setTaskRequest(null)} />
                </div>
              )}
              {(activeTab === 'order-tracking' || activeTab === 'cashflow' || activeTab === 'performa') && (
                <div data-app-tour="order-tracking-workspace" className="space-y-5">
                  <div className="flex flex-wrap items-center gap-1.5 bg-[var(--bg-card)] p-2 rounded-2xl border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setActiveTab('order-tracking')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        activeTab === 'order-tracking'
                          ? 'bg-[var(--accent)] text-white shadow-2xs'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                      }`}
                    >
                      💳 Tagihan &amp; Cicilan Klien
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('cashflow')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          activeTab === 'cashflow'
                            ? 'bg-[var(--accent)] text-white shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                        }`}
                      >
                        💰 Laporan Pemasukan &amp; Cashflow
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('performa')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        activeTab === 'performa'
                          ? 'bg-[var(--accent)] text-white shadow-2xs'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                      }`}
                    >
                      📈 Performa MoM &amp; Capaian Target
                    </button>
                  </div>
                  {activeTab === 'order-tracking' && <TrackingPage />}
                  {activeTab === 'cashflow' && <CashflowPage />}
                  {activeTab === 'performa' && <PerformaPage />}
                </div>
              )}
              {activeTab === 'inventory' && (
                <div data-app-tour="inventory-workspace">
                  <InventoryPage />
                </div>
              )}
              {activeTab === 'saas-companies' && isMasterSuper && (
                <div data-app-tour="saas-workspace">
                  <CompaniesPage />
                </div>
              )}

              {(activeTab === 'templates' || activeTab === 'risk-config' || (activeTab === 'profile' && isAdmin)) && (
                <div data-app-tour="settings-subtabs" className="flex flex-wrap items-center gap-1.5 bg-[var(--bg-card)] p-1.5 rounded-xl border border-[var(--border-subtle)] mb-4">
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveTab('templates')}
                        className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          activeTab === 'templates'
                            ? 'bg-[var(--accent)] text-white shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                        }`}
                      >
                        Kop Surat &amp; TTD
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('risk-config')}
                        className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          activeTab === 'risk-config'
                            ? 'bg-[var(--accent)] text-white shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                        }`}
                      >
                        Aturan Jarak &amp; Foto
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTab === 'profile'
                        ? 'bg-[var(--accent)] text-white shadow-2xs'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                    }`}
                  >
                    Profil &amp; Tema
                  </button>
                </div>
              )}

              {activeTab === 'templates' && isAdmin && (
                <div data-app-tour="settings-content">
                  <TemplateSettingsPanel />
                </div>
              )}

              {activeTab === 'risk-config' && (
                <div data-app-tour="settings-content" className="space-y-4">
                  <RiskConfigPanel
                    config={riskConfig}
                    error={riskConfigError}
                    onRetry={() => setRiskRetry(value => value + 1)}
                  />
                </div>
              )}

              {activeTab === 'profile' && user && (
                <div className="clean-card bg-[var(--bg-card)] w-full max-w-2xl p-6 space-y-6">
                  <h2 className="text-lg font-bold border-b border-[var(--border-subtle)] pb-3 text-[var(--text-primary)]">
                    Profil &amp; Preferensi Anda
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="block text-xs font-semibold text-[var(--text-muted)]">Nama Lengkap</span>
                      <span className="font-semibold text-sm text-[var(--text-primary)]">{user.name}</span>
                    </div>
                    <div className="overflow-hidden">
                      <span className="block text-xs font-semibold text-[var(--text-muted)]">Email</span>
                      <span className="font-semibold text-sm text-[var(--text-primary)] truncate block" title={user.email}>
                        {user.email}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-[var(--text-muted)]">NIP</span>
                      <span className="font-semibold text-sm text-[var(--text-primary)]">{user.nip || '-'}</span>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-[var(--text-muted)]">Peran</span>
                      <span className="inline-block font-semibold bg-[var(--status-working-bg)] text-[var(--status-working-text)] px-2.5 py-0.5 rounded text-xs border border-[var(--status-working-border)] mt-0.5">
                        {user.role}
                      </span>
                    </div>
                  </div>

                  {/* Pengaturan Tema Tampilan (Light / Dark / System) */}
                  <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">Tema Tampilan</h3>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Pilih tampilan terang, gelap, atau ikuti pengaturan sistem perangkat Anda (saat ini aktif:{' '}
                          <strong>{resolvedTheme === 'dark' ? 'Gelap' : 'Terang'}</strong>).
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Tema tampilan">
                      {themeOptions.map(opt => {
                        const selected = theme === opt.value;
                        const icon =
                          opt.value === 'light' ? (
                            <Sun size={15} aria-hidden="true" />
                          ) : opt.value === 'dark' ? (
                            <Moon size={15} aria-hidden="true" />
                          ) : (
                            <Monitor size={15} aria-hidden="true" />
                          );
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setTheme(opt.value)}
                            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[var(--accent-glow)] border-[var(--accent)] text-[var(--text-primary)]'
                                : 'bg-[var(--bg-primary)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                            }`}
                          >
                            <div className="flex items-center gap-2 font-semibold text-xs text-[var(--text-primary)]">
                              {icon}
                              <span>{opt.label}</span>
                            </div>
                            <p className="text-xs text-[var(--text-muted)] mt-1 leading-snug">{opt.description}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setShowChangePassword(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      <Lock size={15} aria-hidden="true" />
                      <span>Ubah Kata Sandi</span>
                    </button>

                    <button
                      type="button"
                      onClick={logout}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      <LogOut size={15} aria-hidden="true" />
                      <span>Keluar Akun (Logout)</span>
                    </button>
                  </div>
                </div>
              )}
            </MotionDiv>
          </AnimatePresence>
        )}
      </div>

      {/* Report Detail Modal */}
      {selectedReportId && (
        <ManagedModal
          title="Detail Laporan Pekerjaan"
          onClose={() => setSelectedReportId(null)}
          returnFocusTo={reportReturnFocusRef.current}
          dismissBlocked={isSubmittingReview}
          consumeEscape={() => {
            if (!isReviewing) return false;
            cancelInlineReview();
            return true;
          }}
          panelClassName="max-w-3xl clean-card bg-[var(--bg-card)] rounded-2xl shadow-2xl border border-[var(--border-subtle)] flex flex-col overflow-hidden text-[var(--text-primary)]"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 sm:px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-tertiary)] shrink-0">
            <div className="flex flex-1 items-center gap-3 min-w-0">
              {selectedReport && (
                <RiskBadge level={selectedReport.riskLevel} score={selectedReport.riskScore} status={selectedReport.status} size="lg" />
              )}
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                  {selectedReport?.projectName || 'Detail Laporan Pekerjaan'}
                </h2>
                {selectedReport && (
                  <p className="text-xs text-[var(--text-muted)] [overflow-wrap:anywhere]">
                    Pelaksana: <span className="font-semibold text-[var(--text-secondary)]">{selectedReport.executorName}</span>
                    {' '}• {formatReportDateWib(selectedReport.createdAt)}
                  </p>
                )}
              </div>
            </div>
            {!detailLoading && selectedReport && (
              <div className="order-3 sm:order-none flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                {selectedReport.photos.some(p => !p.purgedAt && Boolean(p.url)) && (
                  <button
                    type="button"
                    onClick={() => handleOpenArchiveForSingleReport(selectedReport)}
                    title="Unduh foto ZIP tanpa menghapus foto asli"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 transition-colors cursor-pointer"
                  >
                    <Download size={14} aria-hidden="true" /> Foto (ZIP)
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadVisitReport}
                  disabled={pdfBusy}
                  title={hasActualCheckout(selectedReport) ? 'Unduh Laporan Kunjungan (PDF)' : 'Unduh draf internal; pekerjaan belum memiliki bukti check-out'}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-card)] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Download size={14} aria-hidden="true" /> {pdfBusy ? 'Membuat PDF...' : !hasActualCheckout(selectedReport) ? 'PDF Draf Internal' : selectedReport.serviceType === 'TERMITE_CONTROL' ? 'PDF Anti Rayap' : 'PDF Pest Control'}
                </button>
              </div>
            )}
            <button
              data-dialog-initial-focus=""
              type="button"
              aria-label="Tutup detail laporan"
              disabled={isSubmittingReview}
              onClick={() => setSelectedReportId(null)}
              className="shrink-0 min-w-10 min-h-10 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors cursor-pointer disabled:opacity-50"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
            {detailLoading && (
              <div className="p-8 space-y-4 overflow-y-auto" aria-busy="true">
                <Skeleton className="h-6 w-56" />
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-48 w-full rounded-xl" />
              </div>
            )}
            {!detailLoading && detailError && (
              <div className="p-6 space-y-4 overflow-y-auto" role="alert">
                <h2 className="font-bold">Detail laporan gagal dimuat</h2>
                <p>{detailError}</p>
                <div className="flex items-center gap-3">
                  <button type="button" className="px-3 py-2 rounded-lg bg-[var(--accent)] text-white" onClick={() => setSelectedReportId(selectedReportId)}>Coba lagi</button>
                  <button type="button" className="px-3 py-2 rounded-lg border border-[var(--border-subtle)]" onClick={() => setSelectedReportId(null)}>Tutup</button>
                </div>
              </div>
            )}
            {!detailLoading && selectedReport && (
              <>
                <div className="min-h-0 p-4 sm:p-5 space-y-4 overflow-y-auto">
                  {!hasActualCheckout(selectedReport) && <p role="status" className="p-3 rounded-xl border border-[var(--status-draft-border)] bg-[var(--status-draft-bg)] text-xs text-[var(--status-draft-text)]">Draf internal — belum ada bukti penyelesaian check-out. Jangan gunakan sebagai laporan kunjungan final.</p>}
                  <div data-testid="report-detail-metadata" className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[var(--bg-tertiary)] p-3 sm:p-4 rounded-xl border border-[var(--border-subtle)] text-xs min-w-0 [overflow-wrap:anywhere] [&>*]:min-w-0">
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">KLIEN</span>
                      <span className="block min-w-0 font-bold text-[var(--text-primary)] [overflow-wrap:anywhere]">{selectedReport.clientName}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">LAYANAN</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {getServiceTypeMeta(selectedReport.serviceType).label}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">STATUS</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {getWorkReportStatusMeta(selectedReport.status).label}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">TOTAL DURASI</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {formatAdminRecordedDuration(selectedReport.durationSeconds)}
                      </span>
                    </div>
                    {selectedReport.targetFocus?.length > 0 ? (
                      <div className="col-span-2">
                        <span className="text-[var(--text-muted)] block text-[11px]">FOKUS TARGET</span>
                        <span className="font-bold text-[var(--text-primary)]">
                          {selectedReport.targetFocus.join(', ')}
                        </span>
                      </div>
                    ) : selectedReport.focusTarget ? (
                      <div className="col-span-2">
                        <span className="text-[var(--text-muted)] block text-[11px]">FOKUS TARGET</span>
                        <span className="font-bold text-[var(--text-primary)]">{selectedReport.focusTarget}</span>
                      </div>
                    ) : null}
                    {selectedReport.warrantyMonths > 0 && (
                      <div>
                        <span className="text-[var(--text-muted)] block text-[11px]">GARANSI</span>
                        <span className="font-bold text-[var(--text-primary)]">
                          {selectedReport.warrantyMonths} bulan
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">JADWAL</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {selectedReport.scheduledStartTime ? selectedReport.scheduledStartTime + ' WIB' : 'Jadwal belum tercatat'}
                      </span>
                    </div>
                    {isAdmin && activeCompanyId && <AdminTaskAssignment key={`${selectedReport.id}:${selectedReport.updatedAt}`} report={selectedReport} companyId={activeCompanyId}
                      onSaved={async () => {
                        const ticket = detailSelection;
                        if (ticket && isDetailCurrent(ticket, selectedReport.id)) {
                          const report = await fetchAdminReportDetail(ticket.id);
                          acceptDetailResult(ticket, report);
                        }
                        if (ticket?.scope === dashboardScopeRef.current) await refreshSummaryAndReports();
                      }} />}
                    {selectedReport.teamMembers && selectedReport.teamMembers.length > 0 && (
                      <div className="col-span-2 sm:col-span-4 pt-2 border-t border-[var(--border-subtle)]">
                        <span className="text-[var(--text-muted)] block text-[11px] mb-1">
                          TIM TEKNISI YANG BERTUGAS (1 TIM)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedReport.teamMembers.map((tm, idx) => (
                            <span
                              key={idx}
                              className="inline-flex max-w-full items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--status-completed-bg)] text-[var(--status-completed-text)] border border-[var(--status-completed-border)] text-xs font-bold"
                            >
                              {tm.name} {tm.isManual ? '(Input Manual)' : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-2">
                      Validasi Geografis
                    </h4>
                    {isReportAnchorUnverified(selectedReport) ? (
                      <div className="p-4 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]" role="status">
                        Pin proyek belum terverifikasi atau laporan menggunakan pin sementara. Gunakan catatan jarak dan presensi yang tersimpan untuk tinjauan; peta radius tetap tidak ditampilkan sebagai bukti validasi.
                      </div>
                    ) : <LocationMap
                      projectName={selectedReport.projectName}
                      projectLat={selectedReport.projectLatitude}
                      projectLng={selectedReport.projectLongitude}
                      projectRadius={selectedReport.projectRadius}
                      executorLat={selectedReport.checkInLatitude ?? null}
                      executorLng={selectedReport.checkInLongitude ?? null}
                      executorAccuracy={selectedReport.checkInAccuracy}
                      distanceMeters={selectedReport.checkInDistance}
                      isWithinRadius={selectedReport.checkInValid}
                      checkOutLat={selectedReport.checkOutLatitude}
                      checkOutLng={selectedReport.checkOutLongitude}
                      height="280px"
                    />}
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-3">
                      Kronologi Waktu
                    </h4>
                    <div className="relative pl-6 border-l-2 border-[var(--border-subtle)] space-y-4 text-xs">
                      <div className="relative">
                        <div className="absolute -left-[31px] top-0.5 w-3.5 h-3.5 rounded-full bg-slate-400 border-2 border-[var(--bg-card)]" />
                        <span className="font-bold text-[var(--text-secondary)] font-mono">
                          {selectedReport.scheduledStartTime ? selectedReport.scheduledStartTime + ' WIB' : 'Jadwal belum tercatat'}
                        </span>
                        <p className="text-[var(--text-muted)]">Jadwal target dimulainya pekerjaan</p>
                      </div>
                      {selectedReport.checkInAt && (
                        <div className="relative">
                          <div
                            className={`absolute -left-[31px] top-0.5 w-3.5 h-3.5 rounded-full border-2 border-[var(--bg-card)] ${
                              selectedReport.checkInValid ? 'bg-emerald-500' : 'bg-red-500'
                            }`}
                          />
                          <span className="font-bold text-[var(--text-primary)] font-mono">
                            {formatAdminReportDateTimeWib(selectedReport.checkInAt)} — CHECK-IN
                          </span>
                          <p className="text-[var(--text-secondary)] mt-0.5">
                            {attendanceValidationLabel(selectedReport.checkInValid, hasProvisionalReportAnchor(selectedReport) ? 'provisional' : isReportAnchorUnverified(selectedReport) ? 'unknown' : 'canonical')} · Jarak: {formatRecordedMeters(selectedReport.checkInDistance)}, Akurasi: {formatRecordedMeters(selectedReport.checkInAccuracy)}
                          </p>
                        </div>
                      )}
                      {reportPhotoDisplayEntries
                        .filter(({ photo }) => photo.photoType === 'PROGRESS')
                        .map(({ photo, label, isGallery }) => (
                          <div key={photo.id} className="relative">
                            <div className="absolute -left-[31px] top-0.5 w-3.5 h-3.5 rounded-full bg-amber-500 border-2 border-[var(--bg-card)]" />
                            <span className="font-bold text-[var(--text-primary)] font-mono">
                              {formatAdminReportDateTimeWib(photo.capturedAt)} — {label}{isGallery ? ' · Galeri, waktu unggah' : ''}
                            </span>
                          </div>
                        ))}
                      {selectedReport.checkOutAt && (
                        <div className="relative">
                          <div
                            className={`absolute -left-[31px] top-0.5 w-3.5 h-3.5 rounded-full border-2 border-[var(--bg-card)] ${
                              selectedReport.checkOutValid ? 'bg-blue-500' : 'bg-red-500'
                            }`}
                          />
                          <span className="font-bold text-[var(--text-primary)] font-mono">
                            {formatAdminReportDateTimeWib(selectedReport.checkOutAt)} — CHECK-OUT
                          </span>
                          <p className="text-[var(--text-secondary)] mt-0.5">
                            Total durasi: {formatAdminRecordedDuration(selectedReport.durationSeconds)}.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-2.5">
                      Data Tindakan
                    </h4>
                    {!selectedReport.treatmentRecord ? (
                      <div className="bg-[var(--status-draft-bg)] border border-[var(--status-draft-border)] p-3.5 rounded-xl text-[var(--status-draft-text)] text-xs">
                        Belum ada data bahan, dosis, atau metode aplikasi yang tercatat untuk pekerjaan ini.
                      </div>
                    ) : (
                      <div className="bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] rounded-xl p-4 text-xs space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <span className="text-[var(--text-muted)] block text-[11px]">METODE</span>
                            <span className="font-bold text-[var(--text-primary)]">
                              {APPLICATION_METHOD_LABELS[selectedReport.treatmentRecord.applicationMethod]}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)] block text-[11px]">BAHAN/PRODUK</span>
                            <span className="font-bold text-[var(--text-primary)]">
                              {selectedReport.treatmentRecord.chemicalName}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)] block text-[11px]">BAHAN AKTIF</span>
                            <span className="font-bold text-[var(--text-primary)]">
                              {selectedReport.treatmentRecord.activeIngredient || '-'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)] block text-[11px]">DOSIS</span>
                            <span className="font-bold text-[var(--text-primary)]">
                              {selectedReport.treatmentRecord.dosage}
                            </span>
                          </div>
                          {selectedReport.treatmentRecord.treatmentAreaSqm != null && (
                            <div>
                              <span className="text-[var(--text-muted)] block text-[11px]">LUAS DIRAWAT</span>
                              <span className="font-bold text-[var(--text-primary)]">
                                {selectedReport.treatmentRecord.treatmentAreaSqm} m²
                              </span>
                            </div>
                          )}
                          {selectedReport.treatmentRecord.drillingPointsCount != null && (
                            <div>
                              <span className="text-[var(--text-muted)] block text-[11px]">TITIK BOR/INJEKSI</span>
                              <span className="font-bold text-[var(--text-primary)]">
                                {selectedReport.treatmentRecord.drillingPointsCount} titik
                              </span>
                            </div>
                          )}
                        </div>

                        {selectedReport.serviceType === 'FUMIGATION' && (
                          <div
                            className={`rounded-lg p-3 border ${
                              selectedReport.treatmentRecord.aerationCompletedAt
                                ? 'bg-[var(--status-completed-bg)] border-[var(--status-completed-border)]'
                                : 'bg-[var(--status-flagged-bg)] border-[var(--status-flagged-border)]'
                            }`}
                          >
                            <span
                              className={`text-xs font-bold uppercase block mb-2 ${
                                selectedReport.treatmentRecord.aerationCompletedAt
                                  ? 'text-[var(--status-completed-text)]'
                                  : 'text-[var(--status-flagged-text)]'
                              }`}
                            >
                              Data Keselamatan Fumigasi
                            </span>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <span className="text-[var(--text-muted)] block text-[11px]">FUMIGANT</span>
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {selectedReport.treatmentRecord.fumigantType || '-'}
                                </span>
                              </div>
                              <div>
                                <span className="text-[var(--text-muted)] block text-[11px]">KONSENTRASI</span>
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {selectedReport.treatmentRecord.gasConcentrationPpm != null
                                    ? `${selectedReport.treatmentRecord.gasConcentrationPpm} ppm`
                                    : '-'}
                                </span>
                              </div>
                              <div>
                                <span className="text-[var(--text-muted)] block text-[11px]">MULAI SEALING</span>
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {selectedReport.treatmentRecord.sealingStartedAt
                                    ? formatReportDateTimeWib(selectedReport.treatmentRecord.sealingStartedAt)
                                    : '-'}
                                </span>
                              </div>
                              <div>
                                <span className="text-[var(--text-muted)] block text-[11px]">SELESAI AERASI</span>
                                {selectedReport.treatmentRecord.aerationCompletedAt ? (
                                  <span className="font-semibold text-[var(--status-completed-text)]">
                                    {formatReportDateTimeWib(selectedReport.treatmentRecord.aerationCompletedAt)}
                                  </span>
                                ) : (
                                  <span className="font-bold text-[var(--status-flagged-text)]">Belum tercatat</span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {selectedReport.treatmentRecord.technicianNotes && (
                          <p className="text-[var(--text-secondary)] italic">
                            &quot;{selectedReport.treatmentRecord.technicianNotes}&quot;
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {(selectedReport.customerName || selectedReport.customerPhone || selectedReport.customerFeedback) && (
                    <div className="mt-2 bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] rounded-xl p-4">
                      <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-3">
                        Serah Terima &amp; Ulasan Pelanggan
                      </h4>
                      <div className="grid gap-3">
                        <div className="space-y-3">
                          <div>
                            <span className="text-[var(--text-muted)] block text-[11px] font-bold">
                              NAMA PENANGGUNG JAWAB/PELANGGAN
                            </span>
                            <span className="font-bold text-[var(--text-primary)] text-sm">
                              {selectedReport.customerName || 'Nama belum tercatat'}
                            </span>
                          </div>
                          {selectedReport.customerPhone && (
                            <div>
                              <span className="text-[var(--text-muted)] block text-[11px] font-bold">
                                NOMOR TELEPON
                              </span>
                              <span className="font-semibold text-[var(--text-secondary)] text-sm">
                                {selectedReport.customerPhone}
                              </span>
                            </div>
                          )}
                          <div>
                            <span className="text-[var(--text-muted)] block text-[11px] font-bold">
                              PENILAIAN PELANGGAN
                            </span>
                            <div className="font-medium text-[var(--text-primary)] text-sm mt-0.5 clean-card bg-[var(--bg-card)] border border-[var(--border-subtle)] p-2.5 rounded-lg">
                              <AdminPicFeedback feedback={selectedReport.customerFeedback} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <AdminReportSignatures report={selectedReport} />

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                        Dokumentasi Foto ({selectedReport.photos.length} foto)
                      </h4>
                      {selectedReport.photos.some(p => !p.purgedAt && Boolean(p.url)) ? (
                        <button
                          type="button"
                          onClick={() => handleOpenArchiveForSingleReport(selectedReport)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Download size={12} />
                          <span>Unduh Semua Foto Internal (ZIP)</span>
                        </button>
                      ) : selectedReport.photos.length > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                          Foto asli tidak tersedia untuk diunduh
                        </span>
                      ) : null}
                    </div>
                    {[
                      {id: 'work', title: 'Bukti Foto Pekerjaan', empty: 'Belum ada bukti foto pekerjaan.', entries: galleryEntries.filter(entry => entry.section === 'work')},
                      {id: 'attendance', title: 'Foto Presensi (Internal)', empty: 'Belum ada foto presensi.', entries: galleryEntries.filter(entry => entry.section === 'attendance')},
                    ].map(group => (
                      <section key={group.id} aria-labelledby={`report-photo-heading-${group.id}`} data-testid={`report-photo-group-${group.id}`} className="min-w-0 mt-4">
                        <h5 id={`report-photo-heading-${group.id}`} className="font-semibold text-xs text-[var(--text-primary)] mb-2">{group.title} ({group.entries.length} foto)</h5>
                        {group.entries.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)]">{group.empty}</p>
                        ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {group.entries.map(({ photo, label, isGallery }) => (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => setViewingPhotoId(photo.id)}
                            className="group min-w-0 flex flex-col rounded-xl overflow-hidden border border-[var(--border-subtle)] cursor-pointer hover:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] bg-[var(--bg-tertiary)] text-left"
                          >
                            <div className="w-full aspect-video overflow-hidden bg-black">
                              <AuthedImage
                                path={photo.url}
                                alt={label}
                                purged={!!photo.purgedAt}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                            </div>
                            <div className="flex-1 w-full min-w-0 p-2 text-[var(--text-primary)] [overflow-wrap:anywhere]">
                              <span className="text-xs font-bold block">
                                {label}
                              </span>
                              <span className="text-[11px] text-[var(--text-secondary)] font-mono block mt-1">
                                {isGallery ? 'Unggah galeri · ' : ''}{formatAdminReportDateTimeWib(photo.capturedAt)}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                        )}
                      </section>
                    ))}
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-2.5">
                      Catatan Evaluasi &amp; Anomali
                    </h4>
                    {selectedReport.riskEvents.length === 0 ? (
                      <div className="bg-[var(--status-completed-bg)] border border-[var(--status-completed-border)] p-3.5 rounded-xl text-[var(--status-completed-text)] text-xs">
                        Tidak ada anomali terdeteksi pada laporan ini.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedReport.riskEvents.map(evt => (
                          <div
                            key={evt.id}
                            className="p-3.5 rounded-xl border border-[var(--status-flagged-border)] bg-[var(--status-flagged-bg)] flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-[var(--status-flagged-text)]">{formatRiskEventText(evt.title, evt.eventType)}</span>
                                <span className="text-[11px] font-bold px-1.5 py-0.2 rounded bg-black/10 text-[var(--status-flagged-text)]">
                                  {getRiskEventSeverityLabel(evt.severity)}
                                </span>
                              </div>
                              <p className="text-[var(--text-secondary)]">{formatRiskEventText(evt.description, evt.eventType)}</p>
                              {evt.expectedValue && evt.actualValue && (
                                <div className="text-xs text-[var(--text-muted)] font-mono mt-1">
                                  Standar:{' '}
                                  <span className="text-[var(--text-primary)] font-semibold">{formatRiskEventText(evt.expectedValue, evt.eventType)}</span>{' '}
                                  | Aktual:{' '}
                                  <span className="text-[var(--status-flagged-text)] font-bold">{formatRiskEventText(evt.actualValue, evt.eventType)}</span>
                                </div>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-base font-black text-[var(--status-flagged-text)] font-mono tabular-nums">
                                +{evt.points}
                              </span>
                              <span className="block text-[11px] text-[var(--text-muted)] font-semibold uppercase">
                                Poin
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isAdmin && (isSuper ? activeCompanyId : user?.companyId) && (
                    <AdminLocationAssessment reportId={selectedReport.id} companyId={(isSuper ? activeCompanyId : user?.companyId)!} scope={dashboardScope} revision={selectedReport.updatedAt} />
                  )}

                  {selectedReport.status === 'REVIEWED' && (
                    <div className="bg-[var(--status-reviewed-bg)] border border-[var(--status-reviewed-border)] p-4 rounded-xl text-xs space-y-1">
                      <span className="font-bold text-[var(--status-reviewed-text)] block">
                        Laporan Telah Ditinjau
                      </span>
                      <p className="text-[var(--text-secondary)]">Catatan: &quot;{selectedReport.reviewNotes}&quot;</p>
                    </div>
                  )}

                  {isReviewableStatus(selectedReport.status) && (
                    <div className="pt-4 border-t border-[var(--border-subtle)]">
                      {!isReviewing ? (
                        <button
                          ref={reviewTriggerRef}
                          type="button"
                          onClick={() => setIsReviewing(true)}
                          className="px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all cursor-pointer"
                        >
                          Verifikasi / Tinjau Laporan Ini
                        </button>
                      ) : (
                        <div className="bg-[var(--bg-tertiary)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
                          <label htmlFor="admin-review-notes" className="block text-xs font-bold text-[var(--text-secondary)] uppercase">
                            Catatan Verifikasi Admin *
                          </label>
                          <textarea
                            id="admin-review-notes"
                            ref={reviewNotesRef}
                            maxLength={MAX_REVIEW_NOTES}
                            rows={2}
                            placeholder="Contoh: Telah dikonfirmasi via telepon, GPS bergeser karena berada di ruang bawah tanah..."
                            value={adminReviewNotes}
                            onChange={e => setAdminReviewNotes(e.target.value)}
                            className="w-full p-2.5 rounded-lg border border-[var(--border-subtle)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none bg-[var(--bg-card)] text-[var(--text-primary)]"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={cancelInlineReview}
                              disabled={isSubmittingReview}
                              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] text-xs font-semibold hover:bg-[var(--bg-card)] cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={handleAdminReview}
                              disabled={!normalizedReviewNotes(adminReviewNotes) || isSubmittingReview}
                              className="px-4 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              {isSubmittingReview ? (
                                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                              ) : (
                                <Check size={14} aria-hidden="true" />
                              )}
                              <span>{isSubmittingReview ? 'Menyimpan...' : 'Simpan & Tandai Selesai Ditinjau'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
        </ManagedModal>
      )}

      {/* Project Detail Modal */}
      {selectedProject && (
        <ManagedModal
          title="Detail Proyek"
          onClose={() => setSelectedProject(null)}
          panelClassName="max-w-3xl clean-card bg-[var(--bg-card)] rounded-2xl shadow-2xl border border-[var(--border-subtle)] flex flex-col overflow-hidden text-[var(--text-primary)]"
        >
            <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-tertiary)] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded border shrink-0 ${
                    getServiceTypeMeta(selectedProject.serviceType).badgeClass
                  }`}
                >
                  {getServiceTypeMeta(selectedProject.serviceType).label}
                </span>
                <h2 className="text-lg font-bold text-[var(--text-primary)] truncate">{selectedProject.projectName}</h2>
              </div>
              <button
                type="button"
                data-dialog-initial-focus=""
                aria-label="Tutup detail proyek"
                onClick={() => setSelectedProject(null)}
                className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors cursor-pointer"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto p-4 sm:p-6 space-y-6 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[var(--bg-tertiary)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-3 text-xs">
                  <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-2">
                    Informasi Proyek
                  </h4>
                  <div>
                    <span className="text-[var(--text-muted)] block text-[11px]">KLIEN</span>
                    <span className="font-bold text-[var(--text-primary)]">{selectedProject.clientName}</span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block text-[11px]">ALAMAT</span>
                    <span className="font-bold text-[var(--text-primary)]">{selectedProject.address}</span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block text-[11px]">FOKUS TARGET</span>
                    <span className="font-bold text-[var(--text-primary)]">
                      {selectedProject.targetFocus?.length
                        ? selectedProject.targetFocus.join(', ')
                        : selectedProject.focusTarget || '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">KONTRAK</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {selectedProject.contractType === 'RECURRING' ? 'Berkala' : 'Sekali Layanan'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">TANGGAL / JADWAL</span>
                      <span className="font-bold text-[var(--text-primary)]">{selectedProject.workDate}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">GARANSI</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {selectedProject.warrantyMonths > 0 ? `${selectedProject.warrantyMonths} bln` : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[11px]">LUAS AREA</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {selectedProject.buildingAreaSqm ? `${selectedProject.buildingAreaSqm} m²` : '-'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] h-48 sm:h-auto">
                  {isUsableLocation(selectedProject.latitude, selectedProject.longitude, 1) ? <LocationMap
                    projectName={selectedProject.projectName}
                    projectLat={selectedProject.latitude}
                    projectLng={selectedProject.longitude}
                    projectRadius={selectedProject.radius}
                  /> : <div role="status" className="h-full p-4 grid place-items-center text-xs text-center text-[var(--text-secondary)]">Titik lokasi proyek belum tersedia. Check-in pertama yang memakai titik sementara harus ditinjau.</div>}
                </div>
              </div>
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                  Histori Laporan Pekerjaan
                </h4>
                <div className="space-y-2">
                  {!projectHistory ? (
                    <p role="status" className="text-sm text-[var(--text-muted)] text-center py-6">Memuat riwayat proyek...</p>
                  ) : projectHistory.error ? (
                    <div role="alert" className="p-3 text-xs text-[var(--text-secondary)] rounded-xl border border-[var(--border-subtle)] space-y-2">
                      <p>{projectHistory.error}</p>
                      <button type="button" onClick={() => setProjectHistoryRetry(value => value + 1)} className="px-3 py-2 rounded-lg border border-[var(--border-subtle)]">Muat Ulang</button>
                    </div>
                  ) : projectHistory.reports.length === 0 ? (
                    <div className="text-sm text-[var(--text-muted)] text-center py-6 bg-[var(--bg-tertiary)] rounded-xl border border-[var(--border-subtle)]">
                      Belum ada laporan untuk proyek ini.
                    </div>
                  ) : (
                    projectHistory.reports.map(r => {
                        const statusMeta = getWorkReportStatusMeta(r.status as WorkReportStatus);
                        return (
                          <div
                            key={r.id}
                            className="clean-card bg-[var(--bg-card)] p-3 sm:p-4 rounded-xl border border-[var(--border-subtle)] flex flex-col sm:flex-row gap-3 sm:items-center justify-between transition-colors"
                          >
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded border ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.label}
                                </span>
                                <span className="text-xs font-bold text-[var(--text-secondary)]">
                                  {formatReportDateWib(r.createdAt, true)}
                                </span>
                              </div>
                              <div className="text-sm font-semibold text-[var(--text-primary)]">{r.executor.name}</div>
                              <div className="text-xs text-[var(--text-muted)]">
                                Check-in:{' '}
                                {r.checkInAt
                                  ? formatReportClockWib(r.checkInAt)
                                  : '-'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProject(null);
                                setSelectedReportId(r.id);
                              }}
                              className="text-xs font-bold text-[var(--accent-text)] whitespace-nowrap bg-[var(--accent-muted)] px-3 py-1.5 rounded-lg shrink-0 text-center cursor-pointer"
                            >
                              Buka Detail
                            </button>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            </div>
        </ManagedModal>
      )}
      {showMonthlyRecapModal && (
        <MonthlyRecapBuilderModal
          key={dashboardScope}
          isCurrent={() => dashboardScope === dashboardScopeRef.current}
          isOpen={showMonthlyRecapModal}
          initialCategoryMode={recapModalMode}
          onClose={() => setShowMonthlyRecapModal(false)}
          userRole={user?.role}
          companyId={isSuper ? activeCompanyId : user?.companyId}
          defaultCompilerName={user?.name || 'Admin Operasional'}
          availableCustomers={Array.from(
            new Set([
              ...projects.map(p => p.clientName).filter(Boolean),
              ...quotationsList.map(q => q.kepadaNama).filter(Boolean),
            ])
          )}
        />
      )}
      <AnimatePresence>
        {viewingPhoto && (
          <PhotoViewerModal
            key="admin-photo-viewer"
            photo={viewingPhoto.photo}
            stageLabel={viewingPhoto.label}
            onClose={() => setViewingPhotoId(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showChangePassword && (
          <motion.div
            key="admin-change-password"
            variants={MODAL_BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {archiveModalOpen && (
        <ManagedModal
          title="Unduh Arsip Foto (ZIP)"
          onClose={closeArchive}
          dismissBlocked={archiveDownloading}
          backdropClassName="bg-slate-950/75"
          panelClassName="max-w-xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden flex flex-col"
        >
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                  Unduh Arsip Foto (ZIP)
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Cakupan: <span className="font-semibold text-[var(--text-primary)]">{archiveScopeTitle}</span>
                </p>
              </div>
              <button
                type="button"
                data-dialog-initial-focus=""
                aria-label="Tutup arsip foto"
                disabled={archiveDownloading}
                onClick={closeArchive}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] p-3.5 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">
                  Format Nama Berkas
                </span>
                <code className="block text-xs font-mono font-bold text-[var(--text-primary)] bg-[var(--bg-card)] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] break-all">
                  {'{YYYY-MM-DD}_{Nama-Laporan-Pelanggan}_{Nama-Teknisi}_{Tahap-Foto}_{No}.[format-asli]'}
                </code>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Arsip berformat <strong>.zip</strong>. Ekstensi foto ditentukan dari format file asli saat diunduh (mis. .jpg, .png, .webp).
                </p>
              </div>

              {archivePreparing ? (
                <div className="py-10 text-center space-y-2">
                  <Loader2 size={22} className="animate-spin mx-auto text-[var(--accent)]" />
                  <p className="text-xs text-[var(--text-secondary)]">
                    Memeriksa foto laporan...
                  </p>
                </div>
              ) : archivePreviewEntries.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] p-6 text-center space-y-1.5">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Tidak Ada Foto untuk Diunduh
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Tidak ada foto asli yang tersedia dalam laporan yang dipilih.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-[var(--text-primary)]">
                        Pratinjau Nama Foto ({archivePreviewEntries.length} Foto)
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] font-mono">
                        Format asli ditentukan saat unduh
                      </span>
                    </div>
                    <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] divide-y divide-[var(--border-subtle)]">
                      {archivePreviewEntries.map((item, idx) => (
                        <div key={`${item.photo.id}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] font-semibold text-[var(--text-primary)] truncate" title={item.baseFilename}>
                              {item.baseFilename}
                            </p>
                            <p className="text-[10px] text-[var(--text-muted)] truncate">
                              Laporan: {item.clientName} • Teknisi: {item.executorName} • Tanggal: {item.dateStr}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                            {item.photo.photoType.replace('_', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)]" role="status">Unduhan tidak menghapus foto asli.</p>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-tertiary)] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={archiveDownloading}
                onClick={closeArchive}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-tertiary)] text-xs font-semibold text-[var(--text-secondary)] transition-colors cursor-pointer"
              >
                Tutup
              </button>
              {archivePreviewEntries.length > 0 && (
                <button
                  type="button"
                  disabled={archiveDownloading || archivePreparing}
                  onClick={() => void handleExecuteArchiveDownload()}
                  className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold shadow-2xs transition-colors disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                >
                  {archiveDownloading ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Membuat arsip ZIP...</span>
                    </>
                  ) : (
                    <>
                      <Download size={14} />
                      <span>
                        {`Unduh Arsip (${archivePreviewEntries.length} Foto)`}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
        </ManagedModal>
      )}

      {/* Komponen Panduan Aplikasi — Tur Interaktif Lintas Modul */}
      <AppGuideTour
        mode={appGuideMode}
        userRole={user?.role}
        activeTab={activeTab}
        availableModuleIds={sidebarItems.map(item => item.id)}
        onNavigateTab={tabId => {
          setCameFromDashboard(false);
          setPerformanceScope(null);
          setActiveTab(tabId as Tab);
        }}
        onStartTour={() => {
          setPerformanceScope(null);
          setMobileMenuOpen(false);
          setAppGuideMode('tour');
        }}
        onOpenRoleGuidebook={() => setShowRoleGuidebook(true)}
        onClose={() => setAppGuideMode('idle')}
        onComplete={() => setAppGuideMode('idle')}
      />

      <RoleGuidebookModal
        isOpen={showRoleGuidebook}
        onClose={() => setShowRoleGuidebook(false)}
      />
    </AppLayout>
  );
};

