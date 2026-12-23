import { restoreWorksheetDraft } from './worksheetDraftRestore';
import { normalizePicPhone, PIC_PHONE_ERROR, validPicRole, PIC_ROLE_ERROR, requirePicPhone } from '@/shared/utils/picContact';
import { useGpsRequest } from '@/shared/hooks/useGpsRequest';
import { GpsPermissionRecoveryAlert } from '@/shared/ui/GpsPermissionRecoveryAlert';
import { WorksheetCheckoutActions } from './WorksheetCheckoutActions';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bug,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eraser,
  HelpCircle,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  PenTool,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  ApplicationMethod,
  DocumentationPhoto,
  PhotoTag,
  WorkReport,
} from '@/entities/types';
import { useAuthStore } from '@/app/store/authStore';
import { technicianDraftKey, technicianScope, sameTechnicianScope, type TechnicianScope, OFFLINE_TREATMENT_ERROR } from '@/shared/utils/offlineQueuePolicy';
import { TreatmentInput } from '@/shared/api/workReports';
import { MAX_PHOTOS_PER_REPORT, MAX_PROGRESS_PHOTOS_PER_REPORT, hasRequiredWorkPhotos, REQUIRED_WORK_PHOTOS_MESSAGE } from '@/shared/utils/galleryPhoto';
import { splitReportPhotoEntries } from '@/shared/utils/pdfReportHelpers';
import { parsePestFindingsFromNotes } from '@/shared/lib/permenkesRecapEngine';
import { AuthedImage } from '../common/AuthedImage';
import {
  formatRecordedTimeWib,
  formatTaskDisplayCode,
  getInitials,
  isTermiteService,
  resolveLockedWorksheetMode,
} from './techLiteUtils';
import { ConfirmActionModal, useConfirmAction } from './ConfirmActionModal';
import { MIN_SIGNED_STROKE_PX, canOpenPicEvaluation } from './picReviewIntegrity';
import { ReportNotesVoiceControl } from './ReportNotesVoiceControl';
import {
  formatAccuracyLabel,
  formatWorkPointCoordinates,
  WorkPointLocation,
} from './workPointLocationUtils';
import type { SyncConnectivityState } from './offlineSyncUtils';
import { resolveAttendanceAnchor } from './fieldAttendanceUi';
import { validateActualWorksheet, buildActualWorksheetSubmission, type FindingsMode, type OperationMode } from './worksheetDataIntegrity';
import { resolveWorksheetProgressPhotos } from './worksheetProgressPhotos';
import { worksheetValidationTarget } from './worksheetValidationTarget';
import { initializeSignatureCanvas, signaturePointFromRect, type SignatureGeometry } from './signatureCanvas';

export interface WorksheetClientPrefill {
  customerName: string;
  customerRole: string;
  customerPhone: string;
  technicianSignature: string;
  monitoringNotes?: string;
}

interface TechnicianWorksheetProps {
  report: WorkReport;
  elapsedTime: string;
  technicianName: string;
  technicianNip?: string | null;
  isOnline?: boolean;
  syncState?: SyncConnectivityState;
  pendingCount?: number;
  isSyncing?: boolean;
  onManualSync?: () => void;
  onBack: () => void;
  onOpenGuide?: () => void;
  onCapturePhoto: (tag: PhotoTag) => void;
  onViewPhoto: (photo: DocumentationPhoto) => void;
  onSaveTreatment: (input: TreatmentInput) => Promise<void>;
  onProceedToClientSign: (prefill: WorksheetClientPrefill) => void | Promise<void>;
  checkoutPrepared?: boolean;
  onOpenCheckout: () => void;
  onInvalidateCheckout: () => void;
  onReportIssue?: () => void;
}

export interface TermiteSpeciesEntry {
  id: string;
  name: string;
  selected: boolean;
  quantity: number;
  hasNest: boolean;
  hasMudTube: boolean;
  severity: '' | 'Ringan' | 'Sedang' | 'Kritis';
  colonyEstimate: '' | '< 500' | '1rb - 3rb' | '> 5.000';
  locationNote: string;
}

export interface PestControlEntry {
  id: string;
  name: string;
  selected: boolean;
  quantity: number;
  conditions: string[];
  locationNote: string;
}

export interface WorksheetDraft {
  serviceMode: 'AR' | 'PCO';
  findingsMode: FindingsMode;
  operationMode: OperationMode;
  // Bagian 1 — Anti Rayap per-species cards
  termiteEntries: TermiteSpeciesEntry[];
  // Bagian 1 — Pest Control per-pest cards
  pestEntries: PestControlEntry[];
  // Bagian 2 — Metode Treatment
  methods: string[];
  customMethods: string[];
  chemicalName: string;
  dosage: string;
  treatmentAreaSqm: string;
  // Bagian 3 — Area Tindakan
  selectedAreas: string[];
  priorityAreas: string[];
  customAreas: string[];
  // Bagian 4 — Saran & Rekomendasi
  recommendations: string;
  // Bagian 5 — Pengesahan
  technicianSignature: string;
  clientName: string;
  clientRole: string;
  clientPhone: string;
  // Koordinat titik pengerjaan (GPS)
  workPointLocation?: WorkPointLocation | null;
}

const DEFAULT_TERMITE_ENTRIES: TermiteSpeciesEntry[] = [
  {
    id: 'ar-kayu-kering',
    name: 'Rayap Kayu Kering (Cryptotermes)',
    selected: false,
    hasNest: false,
    quantity: 0,
    hasMudTube: false,
    severity: '',
    colonyEstimate: '',
    locationNote: '',
  },
  {
    id: 'ar-tanah',
    name: 'Rayap Tanah (Coptotermes formosanus)',
    selected: false,
    hasNest: false,
    quantity: 0,
    hasMudTube: false,
    severity: '',
    colonyEstimate: '',
    locationNote: '',
  },
];

const DEFAULT_PEST_ENTRIES: PestControlEntry[] = [
  {
    id: 'pco-kecoa',
    name: 'Kecoa Jerman',
    selected: false,
    quantity: 0,
    conditions: [],
    locationNote: '',
  },
  {
    id: 'pco-tikus',
    name: 'Tikus Got / Atap',
    selected: false,
    quantity: 0,
    conditions: [],
    locationNote: '',
  },
  {
    id: 'pco-semut',
    name: 'Semut Api / Merah',
    selected: false,
    quantity: 0,
    conditions: [],
    locationNote: '',
  },
  {
    id: 'pco-lalat-nyamuk',
    name: 'Lalat & Nyamuk',
    selected: false,
    quantity: 0,
    conditions: [],
    locationNote: '',
  },
];

const PEST_CONDITION_OPTIONS = ['Hidup', 'Mati/Bangkai', 'Telur/Jejak'];

const TREATMENT_METHODS: Array<{
  label: string;
  subtitle: string;
  apiMethod: ApplicationMethod;
  mode: 'AR' | 'PCO' | 'BOTH';
}> = [
  {
    label: 'Injeksi Termitisida Cair',
    subtitle: 'Pengeboran & injeksi barrier pondasi serta kusen',
    apiMethod: 'DRILLING',
    mode: 'AR',
  },
  {
    label: 'Umpan Rayap (Baiting System)',
    subtitle: 'Pemasangan stasiun umpan eliminasi koloni',
    apiMethod: 'BAITING',
    mode: 'AR',
  },
  {
    label: 'Spraying Residual',
    subtitle: 'Penyemprotan dinding, celah & perimeter bangunan',
    apiMethod: 'SPRAYING',
    mode: 'BOTH',
  },
  {
    label: 'Cold Fogging (ULV)',
    subtitle: 'Pengembunan halus area indoor & ruang tertutup',
    apiMethod: 'MISTING',
    mode: 'PCO',
  },
  {
    label: 'Pengasapan Thermal Fogging',
    subtitle: 'Pengasapan area outdoor, saluran & taman',
    apiMethod: 'FOGGING',
    mode: 'PCO',
  },
  {
    label: 'Gel Baiting & Perangkap',
    subtitle: 'Aplikasi gel kecoa/semut dan trap monitoring',
    apiMethod: 'GEL_INJECTION',
    mode: 'PCO',
  },
  {
    label: 'Dusting Celah & Partisi',
    subtitle: 'Penaburan serbuk anti hama di jalur tersembunyi',
    apiMethod: 'DUSTING',
    mode: 'BOTH',
  },
];

const DEFAULT_AREAS: Array<{ name: string; zone: string }> = [
  { name: 'Basement & Pondasi', zone: 'Struktur Bawah' },
  { name: 'Ruang Arsip & Dokumen', zone: 'Area Kering' },
  { name: 'Plafon & Partisi', zone: 'Area Atas' },
  { name: 'Pantry / Dapur', zone: 'Zona Pangan' },
  { name: 'Perimeter Luar', zone: 'Eksterior' },
  { name: 'Area Lobi & Koridor', zone: 'Zona Umum' },
];

const RECOMMENDATION_CHIPS_AR = [
  'Perbaiki Sirkulasi Udara',
  'Jadwal Kontrol 14 Hari',
  'Jauhkan Kardus/Kayu Lembap',
  'Periksa Kebocoran Pipa',
];

const RECOMMENDATION_CHIPS_PCO = [
  'Jaga Sanitasi Area Pangan',
  'Tutup Celah Pipa & Saluran',
  'Jadwal Kontrol 14 Hari',
  'Kelola Tempat Sampah Tertutup',
];

const CLIENT_ROLES = ['PIC Utama', 'Supervisor GA', 'Pengelola Gedung', 'Pemilik / Perwakilan'];

function buildDefaultDraft(report: WorkReport): WorksheetDraft {
  const isTermite = isTermiteService(report.serviceType);
  const existing = report.treatmentRecord;
  const parsed = parsePestFindingsFromNotes(existing?.technicianNotes || report.notes);
  const termiteEntries = DEFAULT_TERMITE_ENTRIES.map(e => ({ ...e }));
  const pestEntries = DEFAULT_PEST_ENTRIES.map(e => ({ ...e, conditions: [...e.conditions] }));
  // Restore server-recorded findings (including custom species) without inventing quantities.
  parsed.findings.forEach((f, index) => {
    if (isTermite) {
      const found = termiteEntries.find(entry => entry.name.toLowerCase() === f.pestName.toLowerCase());
      const actual: TermiteSpeciesEntry = {
        id: found?.id || `ar-existing-${index}`, name: f.pestName, quantity: f.quantity, selected: true,
        hasNest: f.notes.includes('Sarang Terdeteksi'), hasMudTube: f.notes.includes('Jalur Mud Tube'),
        severity: (['Ringan', 'Sedang', 'Kritis'] as const).find(level => f.notes.includes(`Keparahan: ${level}`)) || '',
        colonyEstimate: (['< 500', '1rb - 3rb', '> 5.000'] as const).find(est => f.notes.includes(`Koloni: ${est}`)) || '',
        locationNote: f.location,
      };
      if (found) Object.assign(found, actual); else termiteEntries.push(actual);
    } else {
      const found = pestEntries.find(entry => entry.name.toLowerCase() === f.pestName.toLowerCase());
      const actual: PestControlEntry = {
        id: found?.id || `pco-existing-${index}`, name: f.pestName, quantity: f.quantity, selected: true,
        conditions: PEST_CONDITION_OPTIONS.filter(condition => f.notes.includes(condition)), locationNote: f.location,
      };
      if (found) Object.assign(found, actual); else pestEntries.push(actual);
    }
  });
  const existingMethod = existing && TREATMENT_METHODS.find(method => method.apiMethod === existing.applicationMethod && (method.mode === 'BOTH' || method.mode === (isTermite ? 'AR' : 'PCO')));
  return {
    serviceMode: isTermite ? 'AR' : 'PCO',
    findingsMode: parsed.findings.length ? 'FOUND' : 'UNSET',
    operationMode: existing ? 'TREATMENT' : 'UNSET',
    termiteEntries,
    pestEntries,
    methods: existingMethod ? [existingMethod.label] : [],
    customMethods: [],
    chemicalName: existing?.chemicalName || '',
    dosage: existing?.dosage || '',
    treatmentAreaSqm: existing?.treatmentAreaSqm != null ? String(existing.treatmentAreaSqm) : '',
    selectedAreas: [],
    priorityAreas: [],
    customAreas: [],
    recommendations: parsed.cleanNotes || '',
    technicianSignature: '',
    clientName: report.customerName || '',
    clientRole: 'PIC Utama',
    clientPhone: report.customerPhone || '',
    workPointLocation: null,
  };
}

export const TechnicianWorksheet: React.FC<TechnicianWorksheetProps> = (props) => {
  const user = useAuthStore(state => state.user);
  const loading = useAuthStore(state => state.loading);
  const scope = loading ? null : technicianScope(user);
  if (!scope) return null;
  return <ScopedTechnicianWorksheet key={technicianDraftKey(scope.ownerUid, scope.companyId, props.report.id)} {...props} scope={scope} />;
};

const ScopedTechnicianWorksheet: React.FC<TechnicianWorksheetProps & { scope: TechnicianScope }> = ({
  scope,
  report,
  elapsedTime,
  technicianName,
  technicianNip,
  isOnline = true,
  syncState,
  pendingCount = 0,
  isSyncing = false,
  onManualSync,
  onBack,
  onOpenGuide,
  onCapturePhoto,
  onViewPhoto,
  onSaveTreatment,
  onProceedToClientSign,
  checkoutPrepared = false,
  onOpenCheckout,
  onInvalidateCheckout,
  onReportIssue,
}) => {
  const effectiveSyncState: SyncConnectivityState =
    syncState ?? (!isOnline ? 'offline' : isSyncing ? 'syncing' : pendingCount > 0 ? 'unstable' : 'online');
  const draftKey = technicianDraftKey(scope.ownerUid, scope.companyId, report.id);
  const lockedServiceMode = resolveLockedWorksheetMode(report.serviceType);

  const [initialDraft] = useState(() => {
    const defaults = buildDefaultDraft(report);
    try {
      return restoreWorksheetDraft(defaults, localStorage.getItem(draftKey));
    } catch {
      return { ...restoreWorksheetDraft(defaults), repaired: true };
    }
  });
  const [draft, setDraft] = useState<WorksheetDraft>(initialDraft.draft);
  const [draftRecoveryNotice, setDraftRecoveryNotice] = useState(initialDraft.repaired);

  const [customPicRole, setCustomPicRole] = useState(() => !CLIENT_ROLES.includes(draft.clientRole));
  const [newSpeciesInput, setNewSpeciesInput] = useState('');
  const [newPestInput, setNewPestInput] = useState('');
  const [newMethodInput, setNewMethodInput] = useState('');
  const [newAreaInput, setNewAreaInput] = useState('');
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const proceedLock = useRef(false);
  const dictationActiveRef = useRef(false);
  const [dictationActive, setDictationActive] = useState(false);
  const handleDictationActivity = useCallback((active: boolean) => {
    dictationActiveRef.current = active;
    setDictationActive(active);
  }, []);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const sessionCurrent = () => {
    const state = useAuthStore.getState();
    return mounted.current && !state.loading && sameTechnicianScope(scope, technicianScope(state.user));
  };
  const { confirmRequest, confirmAction, closeConfirm } = useConfirmAction();
  const validationSummaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (validationMsg && !confirmRequest) {
      const frame = requestAnimationFrame(() => validationSummaryRef.current?.focus({ preventScroll: true }));
      return () => cancelAnimationFrame(frame);
    }
  }, [validationMsg, confirmRequest]);

  // Live signature canvas (Tahap 1 — Teknisi Utama)
  const techCanvasRef = useRef<HTMLCanvasElement>(null);
  const techDrawingRef = useRef<number | null>(null);
  const techGeometry = useRef<SignatureGeometry | null>(null);
  const techStrokeRef = useRef(0);
  const techPreviousPoint = useRef<{ x: number; y: number } | null>(null);

  // Autosave draft locally for offline resilience
  useEffect(() => {
    if (!sessionCurrent()) return;
    try {
      // No signature, geolocation, customer review or field evidence persisted.
      const { technicianSignature: _signature, workPointLocation: _gps, ...form } = draft;
      localStorage.setItem(draftKey, JSON.stringify(form));
      setDraftSaved(true);
    } catch {
      setDraftSaved(false);
    }
  }, [draft, draftKey]);

  // Initialize signature canvas once on mount
  useEffect(() => {
    const canvas = techCanvasRef.current;
    if (!canvas) return;
    if (!techGeometry.current) techGeometry.current = initializeSignatureCanvas(canvas, 2.4);
  }, []);

  const isTermite = lockedServiceMode === 'AR';
  const woCode = formatTaskDisplayCode(report.id);
  const provisionalPin = resolveAttendanceAnchor(report).provisional;
  const requiresLocationReview = provisionalPin || report.checkInValid === false;
  const progressPhotos = report.photos.filter(p => p.photoType === 'PROGRESS');
  const { internal: attendancePhotoEntries } = splitReportPhotoEntries(report.photos);
  const { slots: photoSlots, legacyUnslottedPhotos } = resolveWorksheetProgressPhotos(progressPhotos);
  const totalPhotos = report.photos.length;
  const workPhotosComplete = hasRequiredWorkPhotos(report.photos);
  const canTakeMoreProgress = totalPhotos < MAX_PHOTOS_PER_REPORT && progressPhotos.length < MAX_PROGRESS_PHOTOS_PER_REPORT;

  const updateDraft = <K extends keyof WorksheetDraft>(key: K, value: WorksheetDraft[K]) => {
    if (key === 'serviceMode') return;
    setValidationMsg(null);
    setDraft(prev => ({ ...prev, [key]: value }));
  };

  const toggleStringItem = (list: string[], item: string): string[] =>
    list.includes(item) ? list.filter(x => x !== item) : [...list, item];

  // Pointer coordinates remain tied to the original drawing surface when the device rotates.
  const getCanvasPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = techCanvasRef.current;
    if (!canvas || !techGeometry.current) return null;
    return signaturePointFromRect(canvas.getBoundingClientRect(), techGeometry.current, e.clientX, e.clientY);
  };

  const startTechSign = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = techCanvasRef.current;
    if (!canvas || techDrawingRef.current !== null || e.button !== 0) return;
    if (!techGeometry.current) techGeometry.current = initializeSignatureCanvas(canvas, 2.4);
    const ctx = canvas.getContext('2d');
    const point = getCanvasPos(e);
    if (!ctx || !point) return;
    techDrawingRef.current = e.pointerId;
    techPreviousPoint.current = point;
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    canvas.setPointerCapture(e.pointerId);
  };

  const drawTechSign = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (techDrawingRef.current !== e.pointerId) return;
    const ctx = techCanvasRef.current?.getContext('2d');
    const point = getCanvasPos(e);
    if (!ctx || !point) return;
    const previous = techPreviousPoint.current;
    if (previous) techStrokeRef.current += Math.hypot(point.x - previous.x, point.y - previous.y);
    techPreviousPoint.current = point;
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  };

  const endTechSign = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (techDrawingRef.current !== e.pointerId) return;
    techDrawingRef.current = null;
    techPreviousPoint.current = null;
    const canvas = techCanvasRef.current;
    if (canvas?.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    const sigUrl = canvas?.toDataURL('image/png') || '';
    updateDraft('technicianSignature', techStrokeRef.current >= MIN_SIGNED_STROKE_PX ? sigUrl : '');
  };

  const clearTechSign = () => {
    const canvas = techCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    const geometry = techGeometry.current;
    if (canvas && ctx && geometry) ctx.clearRect(0, 0, geometry.width, geometry.height);
    techStrokeRef.current = 0;
    techPreviousPoint.current = null;
    const activePointer = techDrawingRef.current;
    techDrawingRef.current = null;
    if (activePointer !== null && canvas?.hasPointerCapture(activePointer)) canvas.releasePointerCapture(activePointer);
    updateDraft('technicianSignature', '');
  };

  const handleRequestClearTechSign = () => {
    confirmAction({
      tone: 'danger',
      title: 'Hapus Tanda Tangan Teknisi?',
      description:
        'Goresan tanda tangan teknisi saat ini akan dihapus dan Anda perlu menandatangani ulang sebelum melanjutkan.',
      confirmLabel: 'Ya, Hapus TTD',
      cancelLabel: 'Batal',
      onConfirm: clearTechSign,
    });
  };

  const handleRequestBack = () => {
    confirmAction({
      tone: 'warning',
      title: 'Keluar dari Form Laporan?',
      description:
        draftSaved ? 'Isian formulir tersimpan sebagai draf lokal untuk akun ini, tetapi belum terkirim. Jika keluar, tanda tangan dan GPS perlu diisi ulang.' : 'Draf belum dapat disimpan pada perangkat. Perubahan bisa hilang bila Anda keluar.',
      details: [
        { label: 'Nomor Tugas', value: woCode },
        { label: 'Lokasi', value: report.projectName },
      ],
      confirmLabel: 'Ya, Keluar',
      cancelLabel: 'Tetap di Form',
      onConfirm: onBack,
    });
  };

  const handleRequestRemoveCustomMethod = (methodName: string) => {
    confirmAction({
      tone: 'danger',
      title: 'Hapus Treatment Khusus?',
      description: 'Tindakan treatment kustom ini akan dihapus dari daftar laporan pekerjaan.',
      details: [{ label: 'Treatment', value: methodName }],
      confirmLabel: 'Ya, Hapus',
      cancelLabel: 'Batal',
      onConfirm: () =>
        updateDraft(
          'customMethods',
          draft.customMethods.filter(x => x !== methodName)
        ),
    });
  };

  const executeProceed = async () => {
    if (!sessionCurrent() || proceedLock.current || checkoutPrepared) return;
    if (!workPhotosComplete) { setValidationMsg(REQUIRED_WORK_PHOTOS_MESSAGE); return; }
    if (dictationActiveRef.current) {
      setValidationMsg('Lepas tombol bicara dan tunggu hingga dikte selesai.');
      return;
    }
    if (!isOnline || !navigator.onLine) {
      setValidationMsg(OFFLINE_TREATMENT_ERROR);
      return;
    }
    if (!validPicRole(draft.clientRole)) { setValidationMsg(PIC_ROLE_ERROR); return; }
    if (!normalizePicPhone(draft.clientPhone)) { setValidationMsg(PIC_PHONE_ERROR); return; }
    proceedLock.current = true;
    setIsSaving(true);
    try {
      const submission = buildActualWorksheetSubmission(draft, TREATMENT_METHODS, Boolean(report.treatmentRecord));
      if (submission.treatment) await onSaveTreatment(submission.treatment);
      if (!sessionCurrent()) return;
      await onProceedToClientSign({
        customerName: draft.clientName.trim(),
        customerRole: draft.clientRole.trim(),
        customerPhone: requirePicPhone(draft.clientPhone),
        technicianSignature: draft.technicianSignature,
        monitoringNotes: submission.monitoringNotes,
      });
    } catch (err) {
      if (sessionCurrent()) setValidationMsg(
        reportFailure('WORKSHEET_SUBMIT',err,'Laporan belum dapat dipastikan tersimpan. Periksa status tugas sebelum mencoba kembali.').message
      );
      return;
    } finally {
      proceedLock.current = false;
      if (sessionCurrent()) setIsSaving(false);
    }
  };

  const previewGps = useGpsRequest('GPS_PREVIEW', pos => {
    if (!sessionCurrent() || checkoutPrepared) return;
    updateDraft('workPointLocation', {
      latitude: pos.coords.latitude, longitude: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy), capturedAt: new Date(pos.timestamp).toISOString(),
      source: 'MANUAL_GPS',
    });
  });
  useEffect(() => { if (checkoutPrepared) previewGps.cancel(); }, [checkoutPrepared, previewGps.cancel]);
  const handleSaveCurrentLocation = () => {
    if (sessionCurrent() && !checkoutPrepared) previewGps.request();
  };

  const handleProceed = () => {
    if (!sessionCurrent() || proceedLock.current || checkoutPrepared) return;
    if (!workPhotosComplete) { setValidationMsg(REQUIRED_WORK_PHOTOS_MESSAGE); return; }
    previewGps.cancel();
    if (dictationActiveRef.current) {
      setValidationMsg('Lepas tombol bicara dan tunggu hingga dikte selesai.');
      return;
    }
    if (!isOnline || !navigator.onLine) {
      setValidationMsg(OFFLINE_TREATMENT_ERROR);
      return;
    }
    setValidationMsg(null);
    const validation = validateActualWorksheet(draft, TREATMENT_METHODS, Boolean(report.treatmentRecord));
    if (validation) {
      setValidationMsg(validation);
      if (draft.operationMode === 'TREATMENT') setShowTechDetails(true);
      return;
    }
    const allMethods = [...draft.methods, ...draft.customMethods];
    if (!canOpenPicEvaluation(technicianName, techStrokeRef.current, draft.technicianSignature)) {
      setValidationMsg('Isi tanda tangan teknisi terlebih dahulu.');
      return;
    }
    if (!draft.clientName.trim()) {
      setValidationMsg('Isi nama perwakilan pelanggan (PIC).');
      return;
    }

    if (!validPicRole(draft.clientRole)) { setValidationMsg(PIC_ROLE_ERROR); return; }
    const phone = normalizePicPhone(draft.clientPhone);
    if (!phone) { setValidationMsg(PIC_PHONE_ERROR); return; }

    confirmAction({
      tone: 'primary',
      title: 'Simpan dan lanjutkan?',
      description:
        draft.operationMode === 'MONITORING' ? 'Laporan monitoring tanpa tindakan dikirim saat check-out dan perlu ditinjau Admin. Minta tanda tangan pelanggan terlebih dahulu.' : 'Periksa kembali data laporan sebelum meminta tanda tangan pelanggan.',
      details: [
        { label: 'Layanan', value: isTermite ? 'Anti Rayap' : 'Pest Control' },
        { label: 'Pekerjaan', value: draft.operationMode === 'MONITORING' ? 'Monitoring saja' : `${allMethods.length} tindakan` },
        { label: 'Area Tindakan', value: `${draft.selectedAreas.length} area` },
        { label: 'Penerima / PIC', value: `${draft.clientName.trim()} (${draft.clientRole.trim()})` },
        { label: 'Nomor WhatsApp PIC', value: phone },
      ],
      confirmLabel: 'Simpan dan Lanjut',
      cancelLabel: 'Periksa Kembali',
      onConfirm: executeProceed,
    });
  };

  const availableMethods = TREATMENT_METHODS.filter(
    m => m.mode === 'BOTH' || m.mode === lockedServiceMode
  );
  const suggestionChips = isTermite ? RECOMMENDATION_CHIPS_AR : RECOMMENDATION_CHIPS_PCO;

  const allAreaRows = [
    ...DEFAULT_AREAS,
    ...draft.customAreas.map(name => ({ name, zone: 'Area Tambahan' })),
  ];

  return (
    <div className="flex flex-col min-h-full bg-[var(--tl-surface)]">
      {/* Frosted Sticky Header */}
      <header
        inert={!!confirmRequest}
        className="sticky top-0 z-30 px-3 sm:px-4 py-1.5 min-h-14 grid grid-cols-1 min-[400px]:grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 backdrop-blur-md shrink-0"
        style={{
          background: 'color-mix(in srgb, var(--tl-surface) 92%, transparent)',
          boxShadow: 'var(--tl-shadow-head)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleRequestBack}
            aria-label="Kembali"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--tl-text)] hover:bg-[var(--tl-low)] active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <ArrowLeft size={19} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[13px] sm:text-[14px] font-bold text-[var(--tl-text)] leading-tight break-words">
              Laporan Pekerjaan
            </h1>
            <span className="block text-[10.5px] font-medium text-[var(--tl-text-variant)] truncate">
              {woCode} · {isTermite ? 'Anti Rayap' : 'Pest Control'}
            </span>
          </div>
        </div>

        <div className="flex justify-between min-[400px]:justify-end items-center gap-1.5 shrink-0">
          {onOpenGuide && (
            <button
              type="button"
              data-testid="worksheet-open-guide-btn"
              onClick={onOpenGuide}
              aria-label="Panduan Form Laporan"
              title="Panduan Form Laporan"
              className="w-11 h-11 rounded-full bg-[var(--tl-low)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-[var(--tl-text-variant)] hover:text-[var(--tl-text)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <HelpCircle size={15} />
            </button>
          )}
          <span className="inline-flex items-center gap-1 text-[11.5px] font-mono font-semibold tabular-nums text-[var(--tl-text)]">
            <Clock size={12} className="text-[var(--tl-secondary)]" />
            <span>{elapsedTime}</span>
          </span>
          <span
            data-testid="worksheet-sync-indicator"
            data-sync-state={effectiveSyncState}
            aria-label={
              effectiveSyncState === 'offline'
                ? 'Status Offline'
                : effectiveSyncState === 'unstable'
                  ? 'Koneksi Tidak Stabil'
                  : effectiveSyncState === 'syncing'
                    ? 'Menyinkronkan Data'
                    : 'Status Online'
            }
            className={`inline-flex items-center gap-1 px-2 h-7 rounded-full border text-[11px] font-semibold whitespace-nowrap ${
              effectiveSyncState === 'offline'
                ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
                : effectiveSyncState === 'unstable'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                  : effectiveSyncState === 'syncing'
                    ? 'bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300'
                    : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-300'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                effectiveSyncState === 'offline'
                  ? 'bg-rose-500'
                  : effectiveSyncState === 'unstable'
                    ? 'bg-amber-500'
                    : effectiveSyncState === 'syncing'
                      ? 'bg-sky-500'
                      : 'bg-emerald-500'
              }`}
            />
            <span>
              {effectiveSyncState === 'offline'
                ? 'Offline'
                : effectiveSyncState === 'unstable'
                  ? 'Tidak Stabil'
                  : effectiveSyncState === 'syncing'
                    ? 'Sinkron...'
                    : 'Online'}
            </span>
          </span>
        </div>
      </header>

      {(effectiveSyncState === 'unstable' || effectiveSyncState === 'offline') && (
        <div
          data-testid="worksheet-sync-banner"
          className={`px-4 py-2 border-b flex items-center justify-between gap-2 text-[11.5px] ${
            effectiveSyncState === 'offline'
              ? 'bg-rose-500/10 border-rose-500/25 text-rose-900 dark:text-rose-200'
              : 'bg-amber-500/12 border-amber-500/30 text-amber-950 dark:text-amber-200'
          }`}
        >
          <span className="font-medium leading-snug min-w-0">
            {effectiveSyncState === 'offline' ? 'Offline · ' : 'Koneksi tidak stabil · '}
            {draftSaved
              ? 'Draf formulir lokal belum terkirim. Foto, GPS dan pengiriman memerlukan internet.'
              : 'Draf belum tersimpan. Jangan tutup formulir sebelum memeriksa koneksi.'}
          </span>
          {effectiveSyncState === 'unstable' && onManualSync && (
            <button
              type="button"
              data-testid="worksheet-manual-sync-btn"
              onClick={onManualSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 min-h-11 px-2.5 rounded-lg bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[11px] font-semibold shrink-0 whitespace-nowrap active:scale-95 transition-transform cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={12} className={isSyncing ? 'animate-spin' : ''} />
              <span>Muat ulang</span>
            </button>
          )}
        </div>
      )}

      {!draftSaved && (
        <p role="status" className="px-4 py-2 text-xs text-amber-800 dark:text-amber-200">
          Draf belum tersimpan di perangkat. Pastikan isian dikirim saat online sebelum keluar.
        </p>
      )}
      {draftRecoveryNotice && (
        <div role="status" className="px-4 py-2 text-xs text-amber-800 dark:text-amber-200 flex justify-between gap-2">
          <span>Sebagian draf lama tidak dapat dipulihkan. Periksa kembali isian sebelum menandatangani.</span>
          <button type="button" className="font-semibold shrink-0" onClick={() => setDraftRecoveryNotice(false)}>Mengerti</button>
        </div>
      )}
      <main inert={checkoutPrepared || !!confirmRequest} className="flex-1 px-4 pt-3.5 pb-64 sm:pb-12 space-y-3.5">
        {/* ================================================================ */}
        {/* TOP WORK ORDER CONTEXT CARD + LOCKED SERVICE BANNER              */}
        {/* ================================================================ */}
        <section className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3 shadow-[var(--tl-shadow-card)]">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--tl-border)] text-[11.5px] text-[var(--tl-text-variant)]">
            <span className="font-mono font-bold text-[var(--tl-text)]">
              {woCode} · {report.scheduledStartTime ? report.scheduledStartTime.replace(':', '.') + ' WIB' : 'Jadwal belum tercatat'}
            </span>
            <span className="font-bold text-[var(--tl-secondary)]">
              {isTermite ? 'Anti Rayap' : 'Pest Control'}
            </span>
          </div>

          {/* Locked Service Scope Indicator — strictly follows assigned task type */}
          <div
            data-testid="locked-service-banner"
            data-tour="worksheet-locked"
            className="rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] px-3 py-2.5 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[var(--tl-primary)] text-[var(--tl-on-primary)] flex items-center justify-center shrink-0">
                <Lock size={13} />
              </div>
              <div className="min-w-0">
                <strong className="block text-[12.5px] font-bold text-[var(--tl-text)] truncate">
                  {isTermite ? 'Form Khusus Anti Rayap' : 'Form Khusus Pest Control'}
                </strong>
                <span className="block text-[11px] text-[var(--tl-text-variant)] truncate">
                  Terkunci otomatis sesuai jenis tugas
                </span>
              </div>
            </div>
            <span className="text-[11px] font-mono font-bold text-[var(--tl-secondary)] shrink-0">
              {isTermite ? 'AR' : 'PCO'}
            </span>
          </div>

          {/* Inset Client & Address Summary */}
          <div className="rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] p-3 flex items-start gap-2.5">
            <MapPin size={15} className="text-[var(--tl-secondary)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <strong className="block text-[12.5px] font-bold text-[var(--tl-text)] leading-snug">
                {report.projectName}
              </strong>
              <p className="text-[11.5px] text-[var(--tl-text-variant)] mt-0.5 leading-snug">
                {report.clientName ? `${report.clientName} · ` : ''}
                {report.projectAddress}
              </p>
            </div>
          </div>

          {requiresLocationReview && (
            <div role="status" data-testid="worksheet-location-review" className="rounded-xl border border-amber-400/50 bg-amber-100 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 p-3 flex items-start gap-2">
              <AlertTriangle size={17} aria-hidden="true" className="shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-xs">{provisionalPin ? 'Pin sementara · Wajib tinjauan Admin' : 'Check-in di luar radius / tidak tervalidasi'}</p>
                <p className="text-[11px] mt-0.5">Pekerjaan boleh dilanjutkan. Bukti lokasi wajib ditinjau Admin saat laporan selesai.</p>
              </div>
            </div>
          )}
          {/* GPS Work-Point Tagging Control */}
          <div
            data-tour="worksheet-gps"
            className="rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[var(--tl-text)]">
                Koordinat Titik Pengerjaan
              </span>
              {draft.workPointLocation ? (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--tl-secondary)]">
                  <CheckCircle2 size={12} />
                  <span>Pratinjau lokal</span>
                </span>
              ) : (
                <span className="text-[10.5px] text-[var(--tl-text-variant)]">
                  Belum dibaca
                </span>
              )}
            </div>

            {draft.workPointLocation && (
              <div
                data-testid="saved-workpoint-coords"
                className="rounded-lg bg-[var(--tl-card)] px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="block font-mono text-[11.5px] font-semibold text-[var(--tl-text)] truncate">
                    {formatWorkPointCoordinates(
                      draft.workPointLocation.latitude,
                      draft.workPointLocation.longitude
                    )}
                  </span>
                  <span className="block text-[10.5px] text-[var(--tl-text-variant)] mt-0.5">
                    {formatAccuracyLabel(draft.workPointLocation.accuracy)
                      ? `Akurasi ${formatAccuracyLabel(draft.workPointLocation.accuracy)}`
                      : 'GPS aktif'}
                    {draft.workPointLocation.capturedAt
                      ? ` · ${formatRecordedTimeWib(draft.workPointLocation.capturedAt)}`
                      : ''}
                  </span>
                </div>
                <MapPin size={14} className="text-[var(--tl-secondary)] shrink-0" />
              </div>
            )}

            <p className="text-[10.5px] text-[var(--tl-text-variant)]">Pratinjau ini tidak mengubah pin proyek atau bukti check-in/check-out di server.</p>
            {previewGps.status !== 'idle' ? (
              <GpsPermissionRecoveryAlert status={previewGps.status} onRetry={handleSaveCurrentLocation}
                onCancel={previewGps.cancel} cancelLabel="Tutup" />
            ) : (
              <button type="button" data-testid="save-current-location-btn" onClick={handleSaveCurrentLocation} disabled={!isOnline}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--tl-card)] hover:bg-[var(--tl-container)] text-[var(--tl-primary)] border border-[var(--tl-primary)]/15 text-[12px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
                <LocateFixed size={14} /><span>Baca GPS untuk Pratinjau</span>
              </button>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* BAGIAN 1 — DETAIL TEMUAN PER HAMA                                */}
        {/* ================================================================ */}
        <section
          data-tour="worksheet-findings"
          className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3 shadow-[var(--tl-shadow-card)]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[10.5px] font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <div>
                <h2 id="worksheet-findings-title" tabIndex={-1} className="text-[13px] font-bold text-[var(--tl-text)]">Temuan Hama</h2>
                <p className="text-[10.5px] text-[var(--tl-text-variant)]">
                  {isTermite
                    ? 'Centang spesies rayap & tandai estimasi keparahan'
                    : 'Pilih hama yang ditemukan & atur jumlah titik/ekor'}
                </p>
              </div>
            </div>
            <Bug size={15} className="text-[var(--tl-secondary)] shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-2" aria-label="Hasil inspeksi">
            {([{ value: 'FOUND', label: 'Ada temuan' }, { value: 'NONE', label: 'Tidak ditemukan hama' }] as const).map(option => (
              <button key={option.value} type="button" aria-pressed={draft.findingsMode === option.value}
                onClick={() => updateDraft('findingsMode', option.value)}
                className={`min-h-11 rounded-xl text-xs font-semibold px-2 border ${draft.findingsMode === option.value ? 'bg-[var(--tl-primary)] text-[var(--tl-on-primary)]' : 'bg-[var(--tl-low)] border-[var(--tl-border)] text-[var(--tl-text)]'}`}>
                {option.label}
              </button>
            ))}
          </div>
          {draft.findingsMode === 'FOUND' && (isTermite ? (
            /* ANTI RAYAP — Per-Species Structured Cards */
            <div className="space-y-2.5">
              {draft.termiteEntries.map(sp => (
                <div
                  key={sp.id}
                  className={`rounded-xl p-3.5 transition-colors space-y-3 ${
                    sp.selected ? 'bg-[var(--tl-low)] ring-1 ring-[var(--tl-secondary)]/40' : 'bg-[var(--tl-low)]/55'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft(
                        'termiteEntries',
                        draft.termiteEntries.map(item =>
                          item.id === sp.id ? { ...item, selected: !item.selected } : item
                        )
                      )
                    }
                    className="w-full min-h-11 flex items-center justify-between gap-2.5 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                          sp.selected
                            ? 'bg-[var(--tl-primary)] text-[var(--tl-on-primary)]'
                            : 'bg-[var(--tl-card)] border border-[var(--tl-outline-variant)]'
                        }`}
                      >
                        {sp.selected && <Check size={13} />}
                      </span>
                      <strong className="text-xs font-bold text-[var(--tl-text)] leading-snug">
                        {sp.name}
                      </strong>
                    </div>
                    {sp.selected && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] text-[10px] font-bold shrink-0">
                        Aktif
                      </span>
                    )}
                  </button>

                  {sp.selected && (
                    <div className="space-y-3 pt-2 border-t border-[var(--tl-container)]">
                      <label className="block text-[11px] font-semibold text-[var(--tl-text-variant)]">
                        Jumlah titik temuan teramati
                        <input type="number" min="1" step="1" value={sp.quantity || ''}
                          onChange={e => updateDraft('termiteEntries', draft.termiteEntries.map(item => item.id === sp.id ? { ...item, quantity: Number(e.target.value) } : item))}
                          className="mt-1 w-full min-w-0 h-11 px-3 rounded-lg bg-[var(--tl-card)] text-xs text-[var(--tl-text)]" />
                      </label>
                      {/* Indicator Chips */}
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(
                              'termiteEntries',
                              draft.termiteEntries.map(item =>
                                item.id === sp.id ? { ...item, hasNest: !item.hasNest } : item
                              )
                            )
                          }
                          className={`min-h-[34px] px-3 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                            sp.hasNest
                              ? 'bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)]'
                              : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'
                          }`}
                        >
                          {sp.hasNest ? '✓ ' : ''}Sarang Terdeteksi
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(
                              'termiteEntries',
                              draft.termiteEntries.map(item =>
                                item.id === sp.id ? { ...item, hasMudTube: !item.hasMudTube } : item
                              )
                            )
                          }
                          className={`min-h-[34px] px-3 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                            sp.hasMudTube
                              ? 'bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)]'
                              : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'
                          }`}
                        >
                          {sp.hasMudTube ? '✓ ' : ''}Jalur Mud Tube
                        </button>
                      </div>

                      {/* Estimasi Keparahan */}
                      <div className="space-y-1">
                        <span className="block text-[10.5px] font-semibold text-[var(--tl-text-variant)]">
                          Estimasi Keparahan
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['Ringan', 'Sedang', 'Kritis'] as const).map(level => {
                            const active = sp.severity === level;
                            return (
                              <button
                                key={level}
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    'termiteEntries',
                                    draft.termiteEntries.map(item =>
                                      item.id === sp.id ? { ...item, severity: level } : item
                                    )
                                  )
                                }
                                className={`min-h-[38px] rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                  active
                                    ? level === 'Kritis'
                                      ? 'bg-[var(--tl-error)] text-white'
                                      : 'bg-[var(--tl-primary)] text-[var(--tl-on-primary)]'
                                    : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'
                                }`}
                              >
                                {level}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Estimasi Populasi Koloni */}
                      <div className="space-y-1">
                        <span className="block text-[10.5px] font-semibold text-[var(--tl-text-variant)]">
                          Estimasi Populasi Koloni
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['< 500', '1rb - 3rb', '> 5.000'] as const).map(est => {
                            const active = sp.colonyEstimate === est;
                            return (
                              <button
                                key={est}
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    'termiteEntries',
                                    draft.termiteEntries.map(item =>
                                      item.id === sp.id ? { ...item, colonyEstimate: est } : item
                                    )
                                  )
                                }
                                className={`min-h-[38px] rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[var(--tl-secondary)] text-white'
                                    : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'
                                }`}
                              >
                                {est}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Infestation Location Note */}
                      <input
                        type="text"
                        value={sp.locationNote}
                        onChange={e =>
                          updateDraft(
                            'termiteEntries',
                            draft.termiteEntries.map(item =>
                              item.id === sp.id ? { ...item, locationNote: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Titik serangan (cth: Kusen & plafon)"
                        className="w-full min-w-0 h-11 px-3 rounded-lg bg-[var(--tl-card)] text-xs text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                      />
                    </div>
                  )}
                </div>
              ))}

              {/* + Tambah Spesies Rayap Kustom */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newSpeciesInput}
                  onChange={e => setNewSpeciesInput(e.target.value)}
                  placeholder="Tambah spesies rayap kustom..."
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[var(--tl-low)] text-xs text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newSpeciesInput.trim();
                    if (!clean) return;
                    updateDraft('termiteEntries', [
                      ...draft.termiteEntries,
                      {
                        id: `ar-custom-${Date.now()}`,
                        name: clean,
                        selected: true,
                        hasNest: false,
                        hasMudTube: false,
                        quantity: 0,
                        severity: '',
                        colonyEstimate: '',
                        locationNote: '',
                      },
                    ]);
                    setNewSpeciesInput('');
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[var(--tl-container)] hover:bg-[var(--tl-high)] text-[var(--tl-text)] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Tambah</span>
                </button>
              </div>
            </div>
          ) : (
            /* PEST CONTROL — Per-Pest Counter & Condition Cards */
            <div className="space-y-2.5">
              {draft.pestEntries.map(pest => (
                <div
                  key={pest.id}
                  className={`rounded-xl p-3.5 transition-colors space-y-3 ${
                    pest.selected ? 'bg-[var(--tl-low)] ring-1 ring-[var(--tl-secondary)]/40' : 'bg-[var(--tl-low)]/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft(
                          'pestEntries',
                          draft.pestEntries.map(item =>
                            item.id === pest.id
                              ? { ...item, selected: !item.selected, quantity: item.quantity }
                              : item
                          )
                        )
                      }
                      className="flex min-h-11 items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                          pest.selected
                            ? 'bg-[var(--tl-primary)] text-[var(--tl-on-primary)]'
                            : 'bg-[var(--tl-card)] border border-[var(--tl-outline-variant)]'
                        }`}
                      >
                        {pest.selected && <Check size={13} />}
                      </span>
                      <div className="min-w-0">
                        <strong className="block text-xs font-bold text-[var(--tl-text)] break-words">
                          {pest.name}
                        </strong>
                        <span className="block text-[10.5px] text-[var(--tl-text-variant)]">
                          {pest.selected ? `${pest.quantity} ekor / titik ditemukan` : 'Ketuk untuk mencatat temuan'}
                        </span>
                      </div>
                    </button>

                    {pest.selected && (
                      <div className="flex justify-between min-[400px]:justify-end items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Kurangi ${pest.name}`}
                          onClick={() =>
                            updateDraft(
                              'pestEntries',
                              draft.pestEntries.map(item =>
                                item.id === pest.id
                                  ? { ...item, quantity: Math.max(0, item.quantity - 1) }
                                  : item
                              )
                            )
                          }
                          className="w-11 h-11 rounded-lg bg-[var(--tl-card)] text-[var(--tl-text)] flex items-center justify-center active:scale-95 cursor-pointer"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-7 text-center font-mono text-xs font-bold tabular-nums text-[var(--tl-text)]">
                          {pest.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tambah ${pest.name}`}
                          onClick={() =>
                            updateDraft(
                              'pestEntries',
                              draft.pestEntries.map(item =>
                                item.id === pest.id ? { ...item, quantity: item.quantity + 1 } : item
                              )
                            )
                          }
                          className="w-11 h-11 rounded-lg bg-[var(--tl-primary)] text-[var(--tl-on-primary)] flex items-center justify-center active:scale-95 cursor-pointer"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  {pest.selected && (
                    <div className="space-y-2.5 pt-2 border-t border-[var(--tl-container)]">
                      {/* Quick quantity presets */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10.5px] font-semibold text-[var(--tl-text-variant)] mr-1">
                          Cepat:
                        </span>
                        {[
                          { label: '1', val: 1 },
                          { label: '5', val: 5 },
                          { label: '10', val: 10 },
                          { label: '20', val: 20 },
                        ].map(preset => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              updateDraft(
                                'pestEntries',
                                draft.pestEntries.map(item =>
                                  item.id === pest.id ? { ...item, quantity: preset.val } : item
                                )
                              )
                            }
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-mono font-bold cursor-pointer ${
                              pest.quantity === preset.val
                                ? 'bg-[var(--tl-secondary)] text-white'
                                : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      {/* Condition tags */}
                      <div className="flex flex-wrap gap-1.5">
                        {PEST_CONDITION_OPTIONS.map(cond => {
                          const active = pest.conditions.includes(cond);
                          return (
                            <button
                              key={cond}
                              type="button"
                              onClick={() =>
                                updateDraft(
                                  'pestEntries',
                                  draft.pestEntries.map(item =>
                                    item.id === pest.id
                                      ? { ...item, conditions: toggleStringItem(item.conditions, cond) }
                                      : item
                                  )
                                )
                              }
                              className={`min-h-11 px-2.5 rounded-full text-[10.5px] font-semibold cursor-pointer ${
                                active
                                  ? 'bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)]'
                                  : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'
                              }`}
                            >
                              {active ? '✓ ' : ''}
                              {cond}
                            </button>
                          );
                        })}
                      </div>

                      {/* Location note */}
                      <input
                        type="text"
                        value={pest.locationNote}
                        onChange={e =>
                          updateDraft(
                            'pestEntries',
                            draft.pestEntries.map(item =>
                              item.id === pest.id ? { ...item, locationNote: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Lokasi temuan (cth: Pantry & saluran)"
                        className="w-full min-w-0 h-11 px-3 rounded-lg bg-[var(--tl-card)] text-xs text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                      />
                    </div>
                  )}
                </div>
              ))}

              {/* + Tambah Jenis Hama Kustom */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newPestInput}
                  onChange={e => setNewPestInput(e.target.value)}
                  placeholder="Tambah jenis hama kustom..."
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[var(--tl-low)] text-xs text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newPestInput.trim();
                    if (!clean) return;
                    updateDraft('pestEntries', [
                      ...draft.pestEntries,
                      {
                        id: `pco-custom-${Date.now()}`,
                        name: clean,
                        selected: true,
                        quantity: 0,
                        conditions: [],
                        locationNote: '',
                      },
                    ]);
                    setNewPestInput('');
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[var(--tl-container)] hover:bg-[var(--tl-high)] text-[var(--tl-text)] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Tambah</span>
                </button>
              </div>
            </div>
          ))}
        </section>

        {/* ================================================================ */}
        {/* BAGIAN 2 — TINDAKAN TREATMENT / METODE                           */}
        {/* ================================================================ */}
        <section className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3 shadow-[var(--tl-shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[10.5px] font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <div>
                <h2 id="worksheet-treatment-title" tabIndex={-1} className="text-[13px] font-bold text-[var(--tl-text)]">Metode Penanganan</h2>
                <p className="text-[10.5px] text-[var(--tl-text-variant)]">
                  Pilih metode penanganan yang diterapkan di lokasi
                </p>
              </div>
            </div>
            <Wrench size={15} className="text-[var(--tl-secondary)] shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-2" aria-label="Pekerjaan yang dilakukan">
            {([{ value: 'MONITORING', label: 'Monitoring saja' }, { value: 'TREATMENT', label: 'Treatment' }] as const).map(option => (
              <button key={option.value} type="button" aria-pressed={draft.operationMode === option.value}
                disabled={option.value === 'MONITORING' && Boolean(report.treatmentRecord)}
                onClick={() => updateDraft('operationMode', option.value)}
                className={`min-h-11 rounded-xl text-xs font-semibold px-2 border disabled:opacity-50 ${draft.operationMode === option.value ? 'bg-[var(--tl-primary)] text-[var(--tl-on-primary)]' : 'bg-[var(--tl-low)] border-[var(--tl-border)] text-[var(--tl-text)]'}`}>
                {option.label}
              </button>
            ))}
          </div>
          {draft.operationMode === 'MONITORING' && <p className="text-[11px] text-[var(--tl-text-variant)]">Catat hasil inspeksi aktual. Tidak perlu mencatat pestisida. Laporan akan ditinjau Admin.</p>}
          {draft.operationMode === 'TREATMENT' && <>
          <div className="space-y-2">
            {availableMethods.map(m => {
              const selected = draft.methods.includes(m.label);
              return (
                <button
                  key={m.label}
                  type="button" aria-pressed={selected}
                  onClick={() => updateDraft('methods', toggleStringItem(draft.methods, m.label))}
                  className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-all active:scale-[0.99] cursor-pointer ${
                    selected
                      ? 'bg-[var(--tl-low)] ring-1 ring-[var(--tl-secondary)]/50'
                      : 'bg-[var(--tl-low)]/55'
                  }`}
                >
                  <div className="min-w-0">
                    <strong className="block text-xs font-bold text-[var(--tl-text)]">{m.label}</strong>
                    <small className="block text-[11px] text-[var(--tl-text-variant)] mt-0.5">
                      {m.subtitle}
                    </small>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-[var(--tl-primary)] text-[var(--tl-on-primary)]'
                        : 'bg-[var(--tl-card)] border border-[var(--tl-outline-variant)]'
                    }`}
                  >
                    {selected && <Check size={13} />}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Custom Treatment Tags */}
          {draft.customMethods.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {draft.customMethods.map(cm => (
                <span
                  key={cm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] text-[11px] font-bold"
                >
                  <span>{cm}</span>
                  <button
                    type="button"
                    aria-label={`Hapus ${cm}`}
                    onClick={() => handleRequestRemoveCustomMethod(cm)}
                    className="p-0.5 rounded-full hover:bg-black/10 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newMethodInput}
              onChange={e => setNewMethodInput(e.target.value)}
              placeholder="Tambah treatment khusus..."
              className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[var(--tl-low)] text-xs text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
            />
            <button
              type="button"
              onClick={() => {
                const clean = newMethodInput.trim();
                if (!clean) return;
                if (!draft.customMethods.includes(clean)) {
                  updateDraft('customMethods', [...draft.customMethods, clean]);
                }
                setNewMethodInput('');
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--tl-container)] hover:bg-[var(--tl-high)] text-[var(--tl-text)] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus size={14} />
              <span>Tambah</span>
            </button>
          </div>

          {/* Collapsible Detail Obat & Dosis */}
          <div className="rounded-xl bg-[var(--tl-low)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowTechDetails(v => !v)}
              className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--tl-text-variant)] cursor-pointer"
            >
              <span>Detail Bahan, Dosis &amp; Luas Aktual (Wajib)</span>
              {showTechDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showTechDetails && (
              <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-[var(--tl-container)]">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">
                    Nama Bahan / Termitisida
                  </label>
                  <input
                    id="worksheet-chemical-name" aria-label="Bahan atau obat aktual"
                    type="text"
                    value={draft.chemicalName}
                    onChange={e => updateDraft('chemicalName', e.target.value)}
                    className="w-full min-w-0 h-11 px-3 rounded-lg bg-[var(--tl-card)] text-xs text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">
                      Dosis Campuran
                    </label>
                    <input
                      type="text"
                      value={draft.dosage}
                      onChange={e => updateDraft('dosage', e.target.value)}
                      className="w-full min-w-0 h-11 px-3 rounded-lg bg-[var(--tl-card)] text-xs text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">
                      Estimasi Luas (m²)
                    </label>
                    <input
                      id="worksheet-treatment-area" aria-label="Luas treatment aktual dalam meter persegi"
                      type="number"
                      min="0.01"
                      step="any"
                      value={draft.treatmentAreaSqm}
                      onChange={e => updateDraft('treatmentAreaSqm', e.target.value)}
                      className="w-full min-w-0 h-11 px-3 rounded-lg bg-[var(--tl-card)] text-xs font-mono text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
          </>}
        </section>

        {/* ================================================================ */}
        {/* BAGIAN 3 — AREA TINDAKAN & PERLINDUNGAN                          */}
        {/* ================================================================ */}
        <section className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3 shadow-[var(--tl-shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[10.5px] font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <div>
                <h2 id="worksheet-area-title" tabIndex={-1} className="text-[13px] font-bold text-[var(--tl-text)]">Area Penanganan</h2>
                <p className="text-[10.5px] text-[var(--tl-text-variant)]">
                  Tandai area pengerjaan &amp; titik prioritas tinggi
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[var(--tl-secondary)] shrink-0">
              {draft.selectedAreas.length} Area
            </span>
          </div>

          <div className="space-y-2">
            {allAreaRows.map(area => {
              const selected = draft.selectedAreas.includes(area.name);
              const isPriority = draft.priorityAreas.includes(area.name);
              return (
                <div
                  key={area.name}
                  className={`min-h-[50px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                    selected
                      ? 'bg-[var(--tl-low)] ring-1 ring-[var(--tl-secondary)]/45'
                      : 'bg-[var(--tl-low)]/55'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const nextAreas = toggleStringItem(draft.selectedAreas, area.name);
                      updateDraft('selectedAreas', nextAreas);
                      if (!nextAreas.includes(area.name) && isPriority) {
                        updateDraft(
                          'priorityAreas',
                          draft.priorityAreas.filter(p => p !== area.name)
                        );
                      }
                    }}
                    className="flex min-h-11 items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[var(--tl-primary)] text-[var(--tl-on-primary)]'
                          : 'bg-[var(--tl-card)] border border-[var(--tl-outline-variant)]'
                      }`}
                    >
                      {selected && <Check size={13} />}
                    </span>
                    <div className="min-w-0">
                      <strong className="block text-xs font-bold text-[var(--tl-text)] break-words">
                        {area.name}
                      </strong>
                      <span className="block text-[10.5px] text-[var(--tl-text-variant)]">
                        {area.zone}
                      </span>
                    </div>
                  </button>

                  {selected ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft('priorityAreas', toggleStringItem(draft.priorityAreas, area.name))
                      }
                      className={`min-h-11 px-2.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                        isPriority
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'
                      }`}
                    >
                      <Star size={12} className={isPriority ? 'fill-amber-500 text-amber-500' : ''} />
                      <span>{isPriority ? 'Prioritas Tinggi' : 'Standar'}</span>
                    </button>
                  ) : (
                    <span className="text-[10.5px] text-[var(--tl-outline)] shrink-0">Ketuk pilih</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newAreaInput}
              onChange={e => setNewAreaInput(e.target.value)}
              placeholder="Tambah area (cth: Gudang Lt. 3)..."
              className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[var(--tl-low)] text-xs text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
            />
            <button
              type="button"
              onClick={() => {
                const clean = newAreaInput.trim();
                if (!clean) return;
                if (!allAreaRows.some(a => a.name.toLowerCase() === clean.toLowerCase())) {
                  updateDraft('customAreas', [...draft.customAreas, clean]);
                }
                if (!draft.selectedAreas.includes(clean)) {
                  updateDraft('selectedAreas', [...draft.selectedAreas, clean]);
                }
                setNewAreaInput('');
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--tl-container)] hover:bg-[var(--tl-high)] text-[var(--tl-text)] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus size={14} />
              <span>Tambah</span>
            </button>
          </div>
        </section>

        {/* ================================================================ */}
        {/* BAGIAN 4 — SARAN, REKOMENDASI & DOKUMENTASI FOTO (MAKS 6 FOTO)   */}
        {/* ================================================================ */}
        <section className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3 shadow-[var(--tl-shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[10.5px] font-bold flex items-center justify-center shrink-0">
                4
              </span>
              <div>
                <h2 className="text-[13px] font-bold text-[var(--tl-text)]">Saran &amp; Dokumentasi Foto</h2>
                <p className="text-[10.5px] text-[var(--tl-text-variant)]">
                  Rekomendasi sanitasi &amp; bukti lapangan terkompresi
                </p>
              </div>
            </div>
            <Sparkles size={15} className="text-[var(--tl-secondary)] shrink-0" />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {suggestionChips.map(chip => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  const cur = draft.recommendations.trim();
                  if (cur.includes(chip)) return;
                  updateDraft('recommendations', cur ? `${cur}. ${chip}` : chip);
                }}
                className="min-h-[34px] px-3 rounded-full bg-[var(--tl-low)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-[11px] font-semibold text-[var(--tl-text)] active:scale-[0.98] cursor-pointer"
              >
                + {chip}
              </button>
            ))}
          </div>

          <div data-tour="worksheet-voice" className="space-y-2">
            <ReportNotesVoiceControl
              value={draft.recommendations}
              onChange={next => updateDraft('recommendations', next)}
              fieldLabel="catatan observasi dan saran lapangan"
              variant="lite"
              onActivityChange={handleDictationActivity}
            />
            <textarea
              id="worksheet-observations-textarea"
              aria-label="Catatan observasi lapangan dan saran untuk klien"
              data-testid="worksheet-observations-textarea"
              rows={4}
              value={draft.recommendations}
              onChange={e => updateDraft('recommendations', e.target.value)}
              placeholder="Tulis temuan lapangan dan saran untuk pelanggan."
              className="w-full p-3 rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] text-xs leading-relaxed text-[var(--tl-text)] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
            />
          </div>

          {/* Six work photos; attendance evidence is separate. */}
          <div id="worksheet-work-photos" tabIndex={-1} className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--tl-text)]">
                Foto pekerjaan ({progressPhotos.length}/{MAX_PROGRESS_PHOTOS_PER_REPORT})
              </span>
              <span className="text-[10.5px] font-medium text-[var(--tl-text-variant)]">
                Kamera atau galeri
              </span>
            </div>

            <p className="text-[11px] leading-relaxed text-[var(--tl-text-variant)]">Wajib 6 foto pekerjaan sebelum tanda tangan; tidak termasuk foto presensi.</p>
            <div className="grid grid-cols-2 gap-2.5">
              {photoSlots.map(slot => {
                const matchedPhoto = slot.photo;
                const captureDisabled = !canTakeMoreProgress || !isOnline || slot.blockedByPrevious;
                const captureLabel = !canTakeMoreProgress ? 'Batas foto tercapai' : !isOnline ? 'Offline' :
                  slot.blockedByPrevious ? `Isi ${slot.previousLabel} dahulu` : 'Tambah Foto';

                return (
                  <div
                    key={slot.label}
                    className="rounded-xl bg-[var(--tl-low)] p-2 flex flex-col gap-1.5"
                  >
                    {matchedPhoto ? (
                      <button
                        type="button"
                        onClick={() => onViewPhoto(matchedPhoto)}
                        className="relative w-full h-24 rounded-lg overflow-hidden cursor-pointer"
                      >
                        <AuthedImage
                          path={matchedPhoto.url}
                          alt={slot.label}
                          purged={!!matchedPhoto.purgedAt}
                          className="w-full h-full object-cover"
                        />
                        {matchedPhoto.metadata.source === 'GALLERY' && <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-2 py-1 text-[10px] font-semibold text-white">Galeri</span>}
                        <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                          <Check size={13} />
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={captureDisabled}
                        onClick={() => onCapturePhoto(slot.tag)}
                        aria-label={`${slot.label}: ${captureLabel}`}
                        className="w-full h-24 rounded-lg border border-dashed border-[var(--tl-outline-variant)] bg-[var(--tl-card)] flex flex-col items-center justify-center gap-1 text-[var(--tl-text-variant)] disabled:opacity-45 active:scale-[0.98] cursor-pointer"
                      >
                        <Camera size={18} className="text-[var(--tl-secondary)]" />
                        <span className="text-[10.5px] font-semibold text-center px-1">{captureLabel}</span>
                      </button>
                    )}
                    <div className="px-0.5">
                      <strong className="block text-[11px] font-bold text-[var(--tl-text)]">
                        {slot.label}
                      </strong>
                      <span className="block text-[10px] text-[var(--tl-text-variant)]">
                        {slot.hint}
                      </span>
                    </div>
                  </div>
                );
              })}
              {legacyUnslottedPhotos.map((photo, i) => (
                <div key={photo.id} className="rounded-xl bg-[var(--tl-low)] p-2 flex flex-col gap-1.5">
                  <button type="button" onClick={() => onViewPhoto(photo)} className="relative w-full h-24 rounded-lg overflow-hidden cursor-pointer">
                    <AuthedImage path={photo.url} alt={`Dokumentasi tambahan ${i + 1}`} purged={!!photo.purgedAt} className="w-full h-full object-cover" />
                    {photo.metadata.source === 'GALLERY' && <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-2 py-1 text-[10px] font-semibold text-white">Galeri</span>}
                  </button>
                  <span className="text-[11px] font-semibold text-[var(--tl-text)]">Dokumentasi tambahan</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--tl-border)]">
            <h3 className="text-xs font-bold text-[var(--tl-text)]">Foto Presensi (Internal) ({attendancePhotoEntries.length})</h3>
            <p className="text-[11px] text-[var(--tl-text-variant)] leading-relaxed">Terpisah dari foto pekerjaan dan tidak disertakan dalam PDF pelanggan.</p>
            {attendancePhotoEntries.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5">
                {attendancePhotoEntries.map(({ photo, label }) => (
                  <div key={photo.id} className="rounded-xl bg-[var(--tl-low)] p-2 space-y-1.5">
                    <button type="button" onClick={() => onViewPhoto(photo)} className="w-full h-24 rounded-lg overflow-hidden cursor-pointer">
                      <AuthedImage path={photo.url} alt={label} purged={!!photo.purgedAt} className="w-full h-full object-cover" />
                    </button>
                    <strong className="block text-[11px] font-bold text-[var(--tl-text)] break-words">{label}</strong>
                    <span className="block text-[10px] text-[var(--tl-text-variant)]">{formatRecordedTimeWib(photo.capturedAt)}</span>
                  </div>
                ))}
              </div>
            )}
            {!report.photos.some(p => p.photoType === 'CHECK_IN') && <p className="text-[11px] text-[var(--tl-text-variant)]">Foto check-in tidak tersedia pada laporan ini.</p>}
            {!report.photos.some(p => p.photoType === 'CHECK_OUT') && <p className="text-[11px] text-[var(--tl-text-variant)]">Foto check-out diambil melalui kamera pada tahap akhir.</p>}
          </div>
        </section>

        {/* ================================================================ */}
        {/* BAGIAN 5 — PENGESAHAN LAPANGAN (2 TAHAP VALIDASI)                */}
        {/* ================================================================ */}
        <section
          data-tour="worksheet-sign"
          className="rounded-2xl bg-[var(--tl-card)] border border-[var(--tl-border)] p-3.5 space-y-3.5 shadow-[var(--tl-shadow-card)]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[10.5px] font-bold flex items-center justify-center shrink-0">
                5
              </span>
              <div>
                <h2 className="text-[13px] font-bold text-[var(--tl-text)]">Tanda Tangan</h2>
                <p className="text-[10.5px] text-[var(--tl-text-variant)]">
                  Tanda tangan teknisi dan pelanggan
                </p>
              </div>
            </div>
            <ShieldCheck size={15} className="text-[var(--tl-secondary)] shrink-0" />
          </div>

          {/* Tahap 1: Teknisi Utama */}
          <div className="rounded-xl bg-[var(--tl-low)] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-xs font-bold flex items-center justify-center shrink-0">
                  {getInitials(technicianName)}
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--tl-text-variant)]">
                    Tahap 1 · Teknisi Utama
                  </span>
                  <strong className="block text-xs font-bold text-[var(--tl-text)] break-words">
                    {technicianName}
                    {technicianNip ? ` (${technicianNip})` : ''}
                  </strong>
                </div>
              </div>
              {draft.technicianSignature ? (
                <span className="px-2 py-0.5 rounded-full bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                  <CheckCircle2 size={11} />
                  <span>Tersimpan</span>
                </span>
              ) : (
                <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                  Wajib diisi
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span id="worksheet-tech-signature" tabIndex={-1} className="text-[11px] text-[var(--tl-text-variant)]">
                  Tanda tangan teknisi:
                </span>
                {draft.technicianSignature && (
                  <button
                    type="button"
                    onClick={handleRequestClearTechSign}
                    className="min-h-11 px-2 text-xs font-semibold text-[var(--tl-error)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eraser size={12} /> Bersihkan
                  </button>
                )}
              </div>
              <div className="h-40 rounded-xl bg-white border border-[var(--tl-container)] relative overflow-hidden touch-none">
                {!draft.technicianSignature && (
                  <div className="absolute inset-0 flex items-center justify-center gap-1.5 text-slate-600 pointer-events-none text-xs">
                    <PenTool size={14} />
                    <span>Goreskan tanda tangan teknisi</span>
                  </div>
                )}
                <canvas
                  ref={techCanvasRef}
                  data-testid="tech-signature-canvas"
                  onPointerDown={startTechSign}
                  onPointerMove={drawTechSign}
                  onPointerUp={endTechSign}
                  onPointerCancel={endTechSign}
                  onLostPointerCapture={endTechSign}
                  aria-label="Bidang tanda tangan teknisi"
                  className="w-full h-full cursor-crosshair relative z-10"
                  style={{ touchAction: 'none' }}
                />
              </div>
            </div>
          </div>

          {/* Tahap 2: Customer / Pihak Lokasi */}
          <div className="rounded-xl bg-[var(--tl-low)] p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <UserCheck size={15} className="text-[var(--tl-secondary)] shrink-0" />
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--tl-text-variant)]">
                  Tahap 2 · Pelanggan
                </span>
                <strong className="block text-xs font-bold text-[var(--tl-text)]">
                  Tanda Tangan Pelanggan
                </strong>
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <label htmlFor="worksheet-pic-name" className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">
                  Nama Perwakilan Pelanggan (PIC) *
                </label>
                <input
                  id="worksheet-pic-name"
                  aria-invalid={validationMsg === 'Isi nama perwakilan pelanggan (PIC).'}
                  type="text"
                  aria-required="true"
                  value={draft.clientName}
                  onChange={e => updateDraft('clientName', e.target.value)}
                  placeholder="cth: Bapak Hendra Wijaya"
                  className="w-full min-w-0 h-11 px-3 rounded-xl bg-[var(--tl-card)] text-base sm:text-sm font-medium text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">
                  Jabatan / Peran *
                </label>
                <div className="grid grid-cols-2 gap-2 mb-2" role="group" aria-label="Jabatan perwakilan pelanggan">
                  {CLIENT_ROLES.map(role => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => { setCustomPicRole(false); updateDraft('clientRole', role); }} aria-pressed={!customPicRole && draft.clientRole === role}
                      className={`min-h-11 px-2.5 py-2 rounded-xl text-[11px] font-semibold cursor-pointer ${
                        !customPicRole && draft.clientRole === role
                          ? 'bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)]'
                          : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                  <button type="button" aria-pressed={customPicRole}
                    onClick={() => { if (!customPicRole) updateDraft('clientRole', ''); setCustomPicRole(true); }}
                    className={`col-span-2 min-h-11 px-3 rounded-xl text-xs font-semibold ${customPicRole ? 'bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)]' : 'bg-[var(--tl-card)] text-[var(--tl-text-variant)]'}`}>
                    Jabatan Lainnya
                  </button>
                </div>
                {customPicRole && <input id="worksheet-pic-role-custom" aria-label="Jabatan lainnya" aria-required="true" aria-invalid={validationMsg === PIC_ROLE_ERROR}
                  type="text" maxLength={150} value={draft.clientRole} onChange={e => updateDraft('clientRole', e.target.value)}
                  placeholder="Tulis jabatan PIC"
                  className="w-full min-w-0 h-11 px-3 rounded-xl bg-[var(--tl-card)] text-base sm:text-sm text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]" />}
              </div>

              <div>
                <label htmlFor="worksheet-pic-phone" className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">
                  Nomor WhatsApp PIC *
                </label>
                <input
                  id="worksheet-pic-phone"
                  aria-invalid={validationMsg === PIC_PHONE_ERROR}
                  type="tel" inputMode="tel" autoComplete="tel" aria-required="true" maxLength={40}
                  value={draft.clientPhone}
                  onChange={e => updateDraft('clientPhone', e.target.value)}
                  placeholder="cth: 081234567890" aria-describedby={validationMsg === PIC_PHONE_ERROR ? "worksheet-pic-phone-hint worksheet-validation-summary" : "worksheet-pic-phone-hint"}
                  className="w-full min-w-0 h-11 px-3 rounded-xl bg-[var(--tl-card)] text-base sm:text-sm font-mono text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                />
              </div>

              <p id="worksheet-pic-phone-hint" className="text-[11px] text-[var(--tl-text-variant)]">Nomor ini digunakan untuk membagikan ringkasan laporan kepada PIC.</p>
              <p className="text-[11px] text-[var(--tl-text-variant)] leading-relaxed">
                Serahkan perangkat kepada perwakilan pelanggan untuk tanda tangan.
              </p>
            </div>
          </div>
        </section>
        {onReportIssue && report.status === 'WORKING' && !checkoutPrepared && <button type="button"
          disabled={isSaving || dictationActive} onClick={onReportIssue}
          className="w-full min-h-11 rounded-xl border border-[var(--tl-border-strong)] text-[var(--tl-text)] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
          <AlertTriangle size={16} aria-hidden="true" /> Laporkan Kendala
        </button>}
      </main>

      {/* Sticky Bottom Action Tray */}
      <div inert={!!confirmRequest} className="tech-sticky-tray space-y-2">
        {validationMsg && <div id="worksheet-validation-summary" ref={validationSummaryRef} role="alert" tabIndex={-1}
          className="px-3.5 py-2.5 rounded-xl bg-[var(--tl-error-container)] text-[var(--tl-on-error-container)] text-xs font-semibold max-h-[25dvh] overflow-y-auto">
          <p>{validationMsg}</p>
          {worksheetValidationTarget(validationMsg) && <button type="button"
            className="min-h-11 underline text-left"
            onClick={() => {
              const targetId = worksheetValidationTarget(validationMsg);
              const target = targetId ? document.getElementById(targetId) : null;
              target?.focus({ preventScroll: true });
              target?.scrollIntoView({ block: 'center' });
            }}>Periksa isian</button>}
        </div>}
        <WorksheetCheckoutActions prepared={checkoutPrepared} isOnline={isOnline} busy={isSaving || dictationActive}
          onSign={handleProceed} onCheckout={() => { if (!workPhotosComplete) { setValidationMsg(REQUIRED_WORK_PHOTOS_MESSAGE); return; } onOpenCheckout(); }} onEdit={() => confirmAction({
            tone: 'warning', title: 'Ubah laporan?',
            description: 'Pengesahan sebelumnya akan dihapus. Setelah mengubah laporan, minta tanda tangan ulang.',
            confirmLabel: 'Ubah Laporan', cancelLabel: 'Batal',
            onConfirm: () => { clearTechSign(); onInvalidateCheckout(); },
          })} />
        {dictationActive && <p role="status" className="text-center text-[11px] text-[var(--tl-text-variant)]">Lepas tombol bicara dan tunggu hingga dikte selesai.</p>}
      </div>

      <ConfirmActionModal request={confirmRequest} onClose={closeConfirm} />
    </div>
  );
};
