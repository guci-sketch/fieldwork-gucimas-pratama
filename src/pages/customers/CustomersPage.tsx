import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { useGpsRequest } from '@/shared/hooks/useGpsRequest';
import { GpsPermissionRecoveryAlert } from '@/shared/ui/GpsPermissionRecoveryAlert';
import { Fragment, useState, useEffect, useMemo, useRef } from "react";
import { hasCustomerPin, optionalCustomerPin, readCustomerPin } from '@/shared/utils/customerPin';
import { buildLegacyIdentity, canLinkDirectoryHistory, directoryCustomerViewKey, type LegacyLocation } from './customerIdentity';
import { effectiveCustomerViewMode, customerListState } from './customerListPresentation';
import { customerWorkStatus, customerQuotationStatusLabel, parseScheduleCoordinates, mergeCustomerServices, countCompletedCustomerVisits, type CustomerVisitEvidence } from './customerWorkStatus';
import { parseControlDate, todayInJakarta } from './controlDate';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { Pagination } from '@/shared/ui/Pagination';
import {
    Users, Search, X, RefreshCw, Loader2, FileText,
    ChevronDown, ChevronUp, CheckCircle2, MessageCircle,
    Shield, Clock, AlertTriangle, CalendarCheck,
    MapPin, ClipboardCheck, Phone, Building2, Wrench,
    Navigation, ExternalLink, Eye, AlertCircle, CheckSquare,
    Edit3, Crosshair, Compass, Map as MapIcon,
} from "lucide-react";
import { collection, query, where, getDocs, doc, setDoc, Timestamp } from '@/shared/lib/firebase';
import { db } from '@/shared/lib/firebase';
import { supabase } from '@/shared/lib/supabase';
import { useAuthStore } from '@/app/store/authStore';
import { getQuotations, updateCustomerProfileQuotations } from '@/shared/api/quotationService';
import * as XLSX from "xlsx";
import { UploadCloud, Download, Plus, Send } from "lucide-react";
import { getCustomerRecapPermission, setCustomerRecapPermission } from '@/shared/lib/permenkesRecapEngine';
import { formatDate } from '@/shared/lib/utils';
import { addCalendarMonths, readControlHistory } from "./monitoringData";
import { warrantyToTotalMonths } from '@/shared/lib/warrantyPricingEngine';
import { LAYANAN_CONFIG } from '@/shared/lib/quotationConfig';
import type { Quotation, ServiceType } from '@/entities/types';
import { MapPicker } from '@/widgets/common/MapPicker';
import { KontrolRayapPage } from './KontrolRayapPage';
import { searchAddressSuggestions, type AddressSuggestion } from '@/shared/utils/geocoding';
import { fetchMyProjects, createProject, PartialProjectCreationError } from '@/shared/api/projects';
import { resolveProjectCompanyId, resolveScheduledExecutor, UNASSIGNED_TASK_OPTION } from '@/shared/utils/reportAssignment';

import { customerDirectoryEnabled, readCustomerDirectory } from './customerDirectoryApi';
import { customerNameKey, directoryAliases, groupDirectoryAliases, type DirectoryProfile } from './customerDirectoryModel';
import { CustomerDirectoryModal, CustomerArchiveModal, type DirectoryEditorTarget } from './CustomerDirectoryModal';

interface ControlChecklist {
    id: string; tanggal: Date; teknisi: string; catatan: string;
    hasilKontrol: "baik" | "perlu_tindak_lanjut" | "darurat";
    actionOnly?: boolean;
}
interface WarrantyInfo {
    quotationId: string; noSurat: string; garansiTahun: number; garansiBulan: number; jenisGaransi?: string;
    dealAt: Date; expiredAt: Date; isActive: boolean; daysRemaining: number;
}
interface ServiceRecord extends CustomerVisitEvidence {
    noSurat: string; kategori: "AR" | "PCO"; jenisLayanan: string;
    tanggal: Date; status: string; marketingNama: string;
    garansiTahun?: number; jenisGaransi?: string;
}
// ─── WILAYAH CLASSIFIER ──────────────────────────────────────────────────────

function extractWilayah(alamat: string): string {
    if (!alamat) return "Tidak Diketahui";
    const l = alamat.toLowerCase();
    if (l.includes("jakarta utara")  || l.includes("jakut"))           return "Jakarta Utara";
    if (l.includes("jakarta selatan")|| l.includes("jaksel"))          return "Jakarta Selatan";
    if (l.includes("jakarta barat")  || l.includes("jakbar"))          return "Jakarta Barat";
    if (l.includes("jakarta timur")  || l.includes("jaktim"))          return "Jakarta Timur";
    if (l.includes("jakarta pusat")  || l.includes("jakpus"))          return "Jakarta Pusat";
    if (l.includes("jakarta"))                                           return "Jakarta";
    if (l.includes("tangerang selatan") || l.includes("tangsel"))      return "Tangerang Selatan";
    if (l.includes("tangerang"))                                         return "Tangerang";
    if (l.includes("pamulang"))                                          return "Tangerang Selatan";
    if (l.includes("bogor"))                                             return "Bogor";
    if (l.includes("depok"))                                             return "Depok";
    if (l.includes("bekasi"))                                            return "Bekasi";
    if (l.includes("bandung"))                                           return "Bandung";
    if (l.includes("surabaya"))                                          return "Surabaya";
    if (l.includes("semarang"))                                          return "Semarang";
    if (l.includes("medan"))                                             return "Medan";
    if (l.includes("yogyakarta") || l.includes("jogja"))               return "Yogyakarta";
    if (l.includes("bali"))                                              return "Bali";
    const words = alamat.split(/[\s,./]+/).filter(w => w.length > 3);
    return words[0] ? words[0].charAt(0).toUpperCase() + words[0].slice(1).toLowerCase() : "Lainnya";
}

interface DerivedCustomer {
    id: string; name: string; address: string; addressFull: string[];
    up?: string; wa: string;
    wilayah: string;
    latitude?: number;
    longitude?: number;
    services: ServiceRecord[]; totalQuotations: number; totalDeal: number;
    lastServiceDate: Date | null; jasaDigunakan: string[];
    warranties: WarrantyInfo[]; activeWarranty: WarrantyInfo | null;
    needsAdminDetails?: boolean;
    directoryProfile?: DirectoryProfile;
    legacyAmbiguous?: boolean;
    historyNeedsReconciliation?: boolean;
    checklists: ControlChecklist[];
}

const STATUS_COLOR: Record<string, string> = {
    draft: "bg-slate-100 text-slate-600", pending: "bg-amber-100 text-amber-700",
    approved: "bg-blue-100 text-blue-700", rejected: "bg-red-100 text-red-600",
    sent_to_client: "bg-cyan-100 text-cyan-700", deal: "bg-emerald-100 text-emerald-700",
    cancelled: "bg-slate-100 text-slate-400", working: "bg-blue-100 text-blue-700", flagged: "bg-red-100 text-red-700", unknown: "bg-slate-100 text-slate-600",
};
const STATUS_LABEL: Record<string, string> = {
    draft: "Terdaftar", pending: "Terjadwal", approved: "Terverifikasi",
    rejected: "Dibatalkan", sent_to_client: "Dilaporkan", deal: "Selesai Dilaporkan", cancelled: "Batal", working: "Sedang Dikerjakan", flagged: "Perlu Ditinjau", unknown: "Status Belum Diketahui",
};

function getSmartCustomerInitials(rawName: string): string {
    const cleaned = rawName
        .replace(/\([^)]*\)/g, " ")
        .replace(/\b(PT\.?|CV\.?|UD\.?|RS\.?|RSUD|Bpk\.?|Bapak|Ibu|Dr\.?|Prof\.?|Persero|Tbk\.?|KC|UP3)\b/gi, " ")
        .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    if (parts.length === 1 && parts[0].length >= 2) {
        return parts[0].slice(0, 2).toUpperCase();
    }
    return rawName.trim().slice(0, 2).toUpperCase() || "PL";
}

function WarrantyBadge({ w }: { w: WarrantyInfo | null }) {
    if (!w) return null;
    const expiring = w.isActive && w.daysRemaining <= 60;
    const cls = !w.isActive
        ? "bg-red-50 border-red-200 text-red-700"
        : expiring
        ? "bg-amber-50 border-amber-200 text-amber-700"
        : "bg-emerald-50 border-emerald-200 text-emerald-700";
    const dotCls = !w.isActive
        ? "bg-red-500"
        : expiring
        ? "bg-amber-500"
        : "bg-emerald-500";
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[10.5px] font-semibold border ${cls}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
            {!w.isActive
                ? "Garansi Habis"
                : expiring
                ? `Segera Kontrol (${w.daysRemaining} hr)`
                : `Garansi Aktif (${w.daysRemaining} hr)`}
        </span>
    );
}

function ChecklistModal({ customer, onClose, onSaved }: {
    customer: DerivedCustomer; onClose: () => void; onSaved: (c: ControlChecklist) => void;
}) {
    const { user } = useAuthStore();
    const [tanggal, setTanggal] = useState(() => todayInJakarta());
    const [catatan, setCatatan] = useState("");
    const [hasil, setHasil] = useState<ControlChecklist["hasilKontrol"]>("baik");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const savingRef = useRef(false);
    const operationId = useRef<string | null>(null);
    const operationCreatedAt = useRef<Date | null>(null);
    const dateInput = useRef<HTMLInputElement>(null);
    const opts = [
        { val: "baik" as const, label: "Baik", cls: "bg-emerald-50 border-emerald-300 text-emerald-700" },
        { val: "perlu_tindak_lanjut" as const, label: "Perlu Tindak Lanjut", cls: "bg-amber-50 border-amber-300 text-amber-700" },
        { val: "darurat" as const, label: "Darurat", cls: "bg-red-50 border-red-300 text-red-700" },
    ];
    const handleSave = async () => {
        if (savingRef.current) return;
        const controlDate = parseControlDate(tanggal);
        if (!controlDate) {
            setError('Pilih tanggal kontrol yang valid.');
            dateInput.current?.focus();
            return;
        }
        if (!user?.companyId) {
            setError('Sesi atau perusahaan tidak tersedia. Masuk kembali lalu coba lagi.');
            return;
        }
        // Preserve the same key on retry, including when the first response was lost.
        operationId.current ??= `${customer.id}_${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
        operationCreatedAt.current ??= new Date();
        const id = operationId.current;
        const entry: ControlChecklist = { id, tanggal: controlDate, teknisi: user.name, catatan, hasilKontrol: hasil };
        savingRef.current = true;
        setSaving(true);
        setError(null);
        try {
            await setDoc(doc(db, "customerChecklists", id), {
                customerId: customer.id, customerName: customer.name, companyId: user.companyId,
                tanggal: Timestamp.fromDate(entry.tanggal), teknisi: entry.teknisi,
                catatan: entry.catatan, hasilKontrol: entry.hasilKontrol,
                createdAt: Timestamp.fromDate(operationCreatedAt.current),
            });
            onSaved(entry); onClose();
        } catch {
            setError('Kontrol belum dapat dipastikan tersimpan. Periksa koneksi lalu coba lagi.');
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => { if (!saving) onClose(); }} />
            <div className="relative bg-white rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                    <ClipboardCheck size={18} className="text-blue-600" />
                    <h3 className="font-bold text-slate-900">Tambah Kontrol Berkala</h3>
                    <button onClick={onClose} disabled={saving} aria-label="Tutup" className="ml-auto text-slate-400 hover:text-slate-600 disabled:opacity-50"><X size={16} /></button>
                </div>
                <p className="text-xs text-slate-500">Pelanggan: <strong>{customer.name}</strong></p>
                <div className="space-y-3">
                    <div>
                        <label htmlFor="control-date" className="block text-xs font-bold text-slate-500 mb-1">Tanggal Kontrol</label>
                        <input id="control-date" ref={dateInput} type="date" required value={tanggal} aria-invalid={error && !parseControlDate(tanggal) ? true : undefined} aria-describedby={error ? 'control-error' : undefined} onChange={e => { setTanggal(e.target.value); setError(null); }}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300" />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">Hasil Kontrol</label>
                        <div className="grid grid-cols-3 gap-2">
                            {opts.map(o => (
                                <button key={o.val} type="button" onClick={() => setHasil(o.val)}
                                    className={`px-2 py-2 text-xs font-semibold border rounded-xl transition-all ${hasil === o.val ? o.cls + " ring-2 ring-offset-1" : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"}`}>
                                    {o.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 mb-1">Catatan</label>
                        <textarea rows={3} value={catatan} onChange={e => setCatatan(e.target.value)}
                            placeholder="Kondisi lapangan, temuan, tindakan..."
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none" />
                    </div>
                </div>
                {error && <p id="control-error" role="alert" className="text-xs text-red-700">{error}</p>}
                <div className="flex gap-2">
                    <button onClick={onClose} disabled={saving} className="flex-1 py-2.5 text-sm rounded-xl bg-slate-100 text-slate-600 font-medium hover:bg-slate-200 disabled:opacity-50">Batal</button>
                    <button onClick={handleSave} disabled={saving}
                        className="flex-1 py-2.5 text-sm rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2">
                        {saving ? <Loader2 size={14} className="animate-spin" /> : <CalendarCheck size={14} />} Simpan
                    </button>
                </div>
            </div>
        </div>
    );
}

function EditCustomerProfileModal({
    customer,
    companyId,
    onClose,
    onSaved,
}: {
    customer: DerivedCustomer;
    companyId: string;
    onClose: () => void;
    onSaved: () => void;
}) {
    const [name, setName] = useState(customer.name);
    const [wa, setWa] = useState(customer.wa || "");
    const [up, setUp] = useState(customer.up || "");
    const [address, setAddress] = useState(customer.address || "");
    const [wilayah, setWilayah] = useState(
        customer.wilayah && customer.wilayah !== "Tidak Diketahui"
            ? customer.wilayah
            : extractWilayah(customer.address || "")
    );
    const initialPin = readCustomerPin(customer.latitude, customer.longitude);
    const [lat, setLat] = useState<number>(initialPin?.latitude ?? -6.200000);
    const [lng, setLng] = useState<number>(initialPin?.longitude ?? 106.816666);
    const [hasCoords, setHasCoords] = useState<boolean>(initialPin !== null);

    // Address search state (Google Maps style autocomplete)
    const [searchQuery, setSearchQuery] = useState("");
    const [isSearching, setIsSearching] = useState(false);
    const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");

    const debouncedSearchQ = useDebouncedValue(searchQuery, 350);

    useEffect(() => {
        if (!debouncedSearchQ || debouncedSearchQ.trim().length < 3) {
            setSuggestions([]);
            setShowSuggestions(false);
            return;
        }
        let active = true;
        setIsSearching(true);
        searchAddressSuggestions(debouncedSearchQ)
            .then(res => {
                if (active) {
                    setSuggestions(res);
                    setShowSuggestions(res.length > 0);
                }
            })
            .catch(() => {
                if (active) setSuggestions([]);
            })
            .finally(() => {
                if (active) setIsSearching(false);
            });

        return () => { active = false; };
    }, [debouncedSearchQ]);

    const customerGps = useGpsRequest('GPS_CUSTOMER', pos => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setHasCoords(true);
    });

    const handleSelectSuggestion = (s: AddressSuggestion) => {
        customerGps.cancel();
        setAddress(s.displayName);
        setLat(s.lat);
        setLng(s.lng);
        setHasCoords(true);
        const detectedWil = extractWilayah(s.displayName);
        if (detectedWil && detectedWil !== "Tidak Diketahui") {
            setWilayah(detectedWil);
        }
        setShowSuggestions(false);
        setSearchQuery("");
    };

    const handleSave = async () => {
        customerGps.cancel();
        if (!name.trim()) {
            setSaveError("Nama pelanggan wajib diisi.");
            return;
        }
        if (hasCoords && !readCustomerPin(lat, lng)) {
            setSaveError("Isi pasangan koordinat yang valid atau kosongkan pin.");
            return;
        }
        setSaving(true);
        setSaveError("");
        try {
            await updateCustomerProfileQuotations({
                companyId,
                originalName: customer.name,
                newName: name.trim(),
                wa: wa.trim(),
                up: up.trim(),
                address: address.trim(),
                addressFull: address.trim() ? [address.trim()] : [],
                latitude: hasCoords ? lat : undefined,
                longitude: hasCoords ? lng : undefined,
            });
            onSaved();
            onClose();
        } catch (e) {
            setSaveError(reportFailure("CUSTOMER_PROFILE", e, "Gagal menyimpan perubahan profil klien.").message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-white rounded-2xl w-full max-w-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-800">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
                    <div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <MapPin size={18} className="text-blue-600" /> Edit Profil &amp; Titik Lokasi Klien
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Perbarui kontak, alamat, dan koordinat lokasi pekerjaan.
                        </p>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors">
                        <X size={18} />
                    </button>
                </div>

                {/* Form Content */}
                <div className="overflow-y-auto flex-1 p-5 space-y-4">
                    {saveError && (
                        <div className="flex items-center gap-2 p-3 text-xs bg-red-50 text-red-700 border border-red-200 rounded-xl">
                            <AlertCircle size={14} className="shrink-0" /> {saveError}
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Kolom Kiri: Data Klien */}
                        <div className="space-y-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Building2 size={13} className="text-slate-500" /> Informasi Utama
                            </h4>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Klien / Perusahaan *</label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    placeholder="Contoh: PT Bank Victoria Tbk"
                                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-200"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kontak WhatsApp</label>
                                    <input
                                        type="text"
                                        value={wa}
                                        onChange={e => setWa(e.target.value)}
                                        placeholder="0812-3456-7890"
                                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-200"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">U.P. / PIC</label>
                                    <input
                                        type="text"
                                        value={up}
                                        onChange={e => setUp(e.target.value)}
                                        placeholder="Bpk. Hendra"
                                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-200"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Wilayah Operasional</label>
                                <input
                                    type="text"
                                    value={wilayah}
                                    onChange={e => setWilayah(e.target.value)}
                                    placeholder="Jakarta Selatan, Tangerang, dll"
                                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-200"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap Lokasi</label>
                                <textarea
                                    rows={3}
                                    value={address}
                                    onChange={e => {
                                        setAddress(e.target.value);
                                        const autoW = extractWilayah(e.target.value);
                                        if (autoW && autoW !== "Tidak Diketahui") setWilayah(autoW);
                                    }}
                                    placeholder="Jl. RS Fatmawati No. 85, Cilandak, Jakarta Selatan..."
                                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none leading-relaxed"
                                />
                            </div>
                        </div>

                        {/* Kolom Kanan: Rekomendasi Alamat & Peta Interaktif */}
                        <div className="space-y-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Compass size={13} className="text-slate-500" /> Peta &amp; Rekomendasi Lokasi
                            </h4>

                            {/* Autocomplete Search Bar ala Google Maps */}
                            <div className="relative">
                                <div className="relative">
                                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={e => {
                                            setSearchQuery(e.target.value);
                                            setShowSuggestions(true);
                                        }}
                                        onFocus={() => {
                                            if (suggestions.length > 0) setShowSuggestions(true);
                                        }}
                                        placeholder="Cari gedung atau lokasi..."
                                        className="w-full pl-9 pr-8 py-2 text-xs border border-blue-200 rounded-xl bg-blue-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-300"
                                    />
                                    {isSearching && (
                                        <Loader2 size={13} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-blue-500" />
                                    )}
                                    {searchQuery && !isSearching && (
                                        <button
                                            type="button"
                                            onClick={() => { setSearchQuery(""); setShowSuggestions(false); }}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                                        >
                                            <X size={12} />
                                        </button>
                                    )}
                                </div>

                                {/* Dropdown Rekomendasi Alamat */}
                                {showSuggestions && suggestions.length > 0 && (
                                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-[500] max-h-52 overflow-y-auto divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-150">
                                        {suggestions.map((item, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => handleSelectSuggestion(item)}
                                                className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50/80 transition-colors flex items-start gap-2.5 cursor-pointer"
                                            >
                                                <div className="w-6 h-6 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600 shrink-0 mt-0.5">
                                                    <MapPin size={13} />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-xs font-bold text-slate-900 truncate">{item.mainText}</p>
                                                    <p className="text-[10.5px] text-slate-500 line-clamp-1">{item.secondaryText}</p>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Peta Interaktif Leaflet MapPicker */}
                            <div className="rounded-xl overflow-hidden border border-slate-200 shadow-2xs">
                                <MapPicker
                                    latitude={lat}
                                    longitude={lng}
                                    onChange={(newLat, newLng) => {
                                        customerGps.cancel();
                                        setLat(newLat);
                                        setLng(newLng);
                                        setHasCoords(true);
                                    }}
                                    className="h-44 w-full"
                                />
                            </div>

                            {/* Quick Tools & Koordinat */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    {customerGps.status === 'idle' && <button
                                        type="button"
                                        onClick={customerGps.request}
                                        className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                        title="Gunakan posisi GPS perangkat saat ini"
                                    >
                                        <Crosshair size={13} className="text-emerald-700" />
                                        Posisi GPS Saya Saat Ini
                                    </button>}

                                    {hasCoords && (
                                        <a
                                            href={`https://www.google.com/maps?q=${lat},${lng}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-[11px] text-blue-600 hover:underline font-semibold flex items-center gap-1"
                                        >
                                            <ExternalLink size={11} /> Cek di Google Maps
                                        </a>
                                    )}
                                </div>

                                {customerGps.status !== 'idle' && <GpsPermissionRecoveryAlert status={customerGps.status} onRetry={customerGps.request} onCancel={customerGps.cancel} cancelLabel="Tutup" />}
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div>
                                        <label className="block text-[10.5px] font-semibold text-slate-500 mb-0.5">Latitude</label>
                                        <input
                                            type="number"
                                            step="any"
                                            value={lat}
                                            onChange={e => {
                                                const v = parseFloat(e.target.value);
                                                if (!isNaN(v)) { customerGps.cancel(); setLat(v); setHasCoords(true); }
                                            }}
                                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10.5px] font-semibold text-slate-500 mb-0.5">Longitude</label>
                                        <input
                                            type="number"
                                            step="any"
                                            value={lng}
                                            onChange={e => {
                                                const v = parseFloat(e.target.value);
                                                if (!isNaN(v)) { customerGps.cancel(); setLng(v); setHasCoords(true); }
                                            }}
                                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
                    <p className="text-[11px] text-slate-500">
                        {hasCoords ? `Koordinat aktif: ${lat.toFixed(6)}, ${lng.toFixed(6)}` : "Belum ada koordinat tersimpan"}
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                        >
                            Batal
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={saving}
                            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                        >
                            {saving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                            Simpan Perubahan
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

function CustomerCard({ customer, indexNumber, expanded, onToggle, onAddChecklist, onEditProfile, onScheduleTechnician, onArchive }: {
    customer: DerivedCustomer; indexNumber: number; expanded: boolean; onToggle: () => void; onAddChecklist: () => void; onEditProfile: () => void; onScheduleTechnician: () => void; onArchive?: () => void;
}) {
    const archived = Boolean(customer.directoryProfile?.archived_at);
    const editBlocked = archived || Boolean(customer.legacyAmbiguous);
    const pin = readCustomerPin(customer.latitude, customer.longitude);
    const lastCl = [...customer.checklists].sort((a, b) => b.tanggal.getTime() - a.tanggal.getTime())[0];
    const latestW = customer.activeWarranty ?? customer.warranties[0] ?? null;
    const isOverdue = (latestW && !latestW.isActive) || lastCl?.hasilKontrol === "darurat";
    const isExpiring = (latestW && latestW.isActive && latestW.daysRemaining <= 60) || lastCl?.hasilKontrol === "perlu_tindak_lanjut";
    const initials = getSmartCustomerInitials(customer.name);

    const hasTermite = customer.jasaDigunakan.some(j => j.toLowerCase().includes("rayap")) || customer.services.some(s => s.kategori === "AR");
    const hasPest = customer.jasaDigunakan.some(j => j.toLowerCase().includes("pest") || j.toLowerCase().includes("hama")) || customer.services.some(s => s.kategori === "PCO");

    const avatarToneCls = hasTermite
        ? "fw-customer-tone-warn"
        : "fw-customer-tone-info";

    const cardBorderCls = isOverdue
        ? "border-red-200/90 bg-white hover:border-red-300"
        : isExpiring
        ? "border-amber-200/90 bg-white hover:border-amber-300"
        : "border-slate-200/85 bg-white hover:border-slate-300";

    const warrantyStatusDot = !latestW
        ? "bg-slate-400"
        : !latestW.isActive
        ? "bg-red-500"
        : latestW.daysRemaining <= 60
        ? "bg-amber-500"
        : "bg-emerald-500";

    const warrantyHeadline = !latestW
        ? "Standar"
        : !latestW.isActive
        ? "Garansi Habis"
        : latestW.daysRemaining <= 60
        ? "Segera Kontrol"
        : "Garansi Aktif";

    const warrantySubtext = !latestW
        ? "Kunjungan reguler"
        : !latestW.isActive
        ? "Perlu jadwal ulang"
        : latestW.daysRemaining >= 365
        ? `Sisa ~${(latestW.daysRemaining / 365).toFixed(1)} tahun (${latestW.daysRemaining} hr)`
        : `Sisa ${latestW.daysRemaining} hari lagi`;

    return (
        <div className={`border rounded-2xl overflow-hidden transition-all duration-150 shadow-2xs ${cardBorderCls}`}>
            <div
                onClick={onToggle}
                className="w-full p-3 sm:px-4 sm:py-3 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
            >
                {/* ZONA 1: Identitas & Alamat Pelanggan */}
                <div className="flex items-start gap-3.5 min-w-0 2xl:w-[36%]">
                    <div className={`w-11 h-11 rounded-xl border flex flex-col items-center justify-center shrink-0 ${avatarToneCls}`}>
                        <span className="text-xs font-extrabold tracking-tight leading-none">
                            {initials}
                        </span>
                        <span className="text-[9px] font-mono opacity-75 mt-0.5 leading-none">
                            No. {indexNumber}
                        </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold text-slate-900 leading-snug [overflow-wrap:anywhere]">
                                {customer.name}
                            </p>
                            {customer.wilayah && customer.wilayah !== "Tidak Diketahui" && (
                                <span className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/80 shrink-0">
                                    {customer.wilayah}
                                </span>
                            )}
                        </div>

                        <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">
                            {customer.address || "Alamat lokasi belum dilengkapi"}
                        </p>
                        {(customer.legacyAmbiguous || customer.historyNeedsReconciliation) && (
                            <p className="text-xs font-medium fw-customer-warning-text">Riwayat nama/lokasi perlu direkonsiliasi; tidak digabung otomatis.</p>
                        )}

                        <div className="flex items-center gap-3 flex-wrap pt-0.5">
                            {customer.wa ? (
                                <a
                                    href={`https://wa.me/${customer.wa.replace(/^0/, "62").replace(/\D/g, "")}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={e => e.stopPropagation()}
                                    className="text-[11px] font-mono font-semibold text-emerald-700 hover:underline"
                                >
                                    WA: {customer.wa}
                                </a>
                            ) : (
                                <span className="text-[11px] text-slate-400">
                                    Kontak belum diisi
                                </span>
                            )}
                            {customer.up && (
                                <span className="text-[11px] text-slate-500">
                                    · PIC: {customer.up}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* ZONA 2: Ringkasan Operasional & Pelaporan (3 Kolom Rapi dengan Tone Lembut) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 2xl:flex-1 bg-slate-50/90 border border-slate-200/75 rounded-xl px-3.5 py-2.5">
                    {/* Kolom Layanan & Kunjungan */}
                    <div className="min-w-0">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Layanan
                        </span>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                            {hasTermite && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-bold fw-customer-tone-warn border">
                                    Anti Rayap
                                </span>
                            )}
                            {(hasPest || !hasTermite) && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-bold fw-customer-tone-info border">
                                    Pest Control
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] font-mono font-semibold text-slate-600 mt-1">
                            {customer.totalDeal}x laporan selesai
                        </p>
                    </div>

                    {/* Kolom Status Pin Peta GPS */}
                    <div className="min-w-0 border-l border-slate-200/80 pl-2.5 sm:pl-3">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Titik Lokasi
                        </span>
                        <div className="flex items-center gap-1.5 mt-1">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${pin ? "bg-emerald-500" : "bg-amber-500"}`} />
                            <p className="text-xs font-bold text-slate-800 truncate">
                                {pin ? "Pin GPS Aktif" : "Belum Ada Pin"}
                            </p>
                        </div>
                        <p className="text-[10.5px] font-mono text-slate-500 truncate mt-0.5">
                            {pin
                                ? `${pin.latitude.toFixed(4)}, ${pin.longitude.toFixed(4)}`
                                : "Perlu ditandai"}
                        </p>
                    </div>

                    {/* Kolom Status Garansi & Kontrol */}
                    <div className="min-w-0 border-l border-slate-200/80 pl-2.5 sm:pl-3">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Masa Garansi
                        </span>
                        <div className="flex items-center gap-1.5 mt-1">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${warrantyStatusDot}`} />
                            <p className="text-xs font-bold text-slate-800 truncate">
                                {warrantyHeadline}
                            </p>
                        </div>
                        <p className="text-[10.5px] text-slate-500 truncate mt-0.5">
                            {lastCl ? `Kontrol: ${formatDate(lastCl.tanggal)}` : warrantySubtext}
                        </p>
                    </div>
                </div>

                {/* ZONA 3: Tombol Aksi Cepat */}
                <div className="shrink-0 flex flex-wrap items-center justify-end gap-2 pt-1 2xl:pt-0 border-t 2xl:border-t-0 border-slate-200/60">
                    <button
                        type="button"
                        disabled={editBlocked} onClick={e => { e.stopPropagation(); if (!editBlocked) onEditProfile(); }}
                        className="min-h-10 px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                        title="Ubah profil dan lokasi pelanggan"
                    >
                        Ubah Data
                    </button>
                    <button
                        type="button"
                        disabled={archived} onClick={e => { e.stopPropagation(); if (!archived) onScheduleTechnician(); }}
                        className="min-h-10 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs inline-flex items-center gap-1"
                        title="Jadwalkan kunjungan teknisi"
                    >
                        <Send size={12} /> Jadwalkan
                    </button>
                    <button
                        type="button"
                        disabled={editBlocked} onClick={e => { e.stopPropagation(); if (!editBlocked) onAddChecklist(); }}
                        className="min-h-10 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
                        title="Catat tindak lanjut kontrol"
                    >
                        Catat Kontrol
                    </button>
                    {onArchive && <button type="button" onClick={e => { e.stopPropagation(); onArchive(); }}
                      className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100">{archived ? 'Pulihkan' : 'Arsipkan'}</button>}
                    <button type="button" aria-label={expanded?'Tutup detail pelanggan':'Buka detail pelanggan'} aria-expanded={expanded}
                        onClick={e=>{e.stopPropagation();onToggle();}} className="min-w-10 min-h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600">
                        {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                </div>
            </div>

            {expanded && (
                <div className="border-t border-slate-100">
                    {/* Info Klien */}
                    <div className="px-5 py-4 bg-slate-50 border-b border-slate-100 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2 flex items-center gap-1">
                            <Building2 size={10} /> Informasi Klien
                        </p>
                        {customer.wilayah && customer.wilayah !== "Tidak Diketahui" && (
                            <div className="flex items-center gap-2 text-xs mb-1">
                                <MapPin size={12} className="text-blue-400 shrink-0" />
                                <span className="text-slate-600">Wilayah: <strong className="text-blue-600">{customer.wilayah}</strong></span>
                            </div>
                        )}
                        {customer.address && (
                            <div className="flex items-center gap-2 text-xs">
                                <Navigation size={12} className="text-blue-500 shrink-0" />
                                <div className="flex items-center gap-2 flex-wrap">
                                    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(customer.addressFull.filter(Boolean).join(", "))}`}
                                        target="_blank" rel="noopener noreferrer"
                                        className="text-blue-600 hover:underline font-semibold text-[10px] flex items-center gap-0.5">
                                        <ExternalLink size={10}/> Lihat di Maps
                                    </a>
                                    <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(customer.addressFull.filter(Boolean).join(", "))}`}
                                        target="_blank" rel="noopener noreferrer"
                                        className="text-emerald-600 hover:underline font-semibold text-[10px] flex items-center gap-0.5">
                                        <Navigation size={10}/> Navigasi
                                    </a>
                                </div>
                            </div>
                        )}
                        {pin ? (
                            <div className="flex items-center gap-2 text-xs">
                                <Crosshair size={12} className="text-emerald-600 shrink-0" />
                                <span className="text-slate-600">
                                    Titik Koordinat: <strong className="font-mono text-emerald-700">{pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)}</strong>
                                </span>
                                <a href={`https://www.google.com/maps?q=${pin.latitude},${pin.longitude}`}
                                    target="_blank" rel="noopener noreferrer"
                                    className="text-emerald-600 hover:underline font-semibold text-[10px] flex items-center gap-0.5 ml-1">
                                    <ExternalLink size={10} /> Google Maps
                                </a>
                                <button
                                    type="button"
                                    disabled={editBlocked} onClick={e => { e.stopPropagation(); if (!editBlocked) onEditProfile(); }}
                                    className="text-blue-600 hover:underline font-semibold text-[10px] flex items-center gap-0.5 ml-1 cursor-pointer"
                                >
                                    <Edit3 size={10} /> Ubah Pin
                                </button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2 text-xs">
                                <Crosshair size={12} className="text-amber-500 shrink-0" />
                                <span className="text-slate-400 italic">Titik GPS belum ditandai</span>
                                <button
                                    type="button"
                                    disabled={editBlocked} onClick={e => { e.stopPropagation(); if (!editBlocked) onEditProfile(); }}
                                    className="text-blue-600 hover:underline font-semibold text-[10px] flex items-center gap-0.5 ml-1 cursor-pointer"
                                >
                                    + Tandai di Peta
                                </button>
                            </div>
                        )}
                        {customer.addressFull.filter(Boolean).length > 0 && (
                            <div className="flex items-start gap-2 text-xs">
                                <MapPin size={12} className="text-slate-400 shrink-0 mt-0.5" />
                                <div>{customer.addressFull.filter(Boolean).map((l, i) => <p key={i} className="text-slate-700">{l}</p>)}</div>
                            </div>
                        )}
                        {customer.up && (
                            <div className="flex items-center gap-2 text-xs">
                                <Phone size={12} className="text-slate-400 shrink-0" />
                                <span className="text-slate-700">U.p. {customer.up}</span>
                            </div>
                        )}
                        {customer.wa && (
                            <div className="flex items-center gap-2 text-xs">
                                <MessageCircle size={12} className="text-green-500 shrink-0" />
                                <a href={`https://wa.me/${customer.wa.replace(/^0/, "62").replace(/\D/g, "")}`}
                                    target="_blank" rel="noopener noreferrer"
                                    className="text-green-600 hover:underline font-medium">{customer.wa}</a>
                            </div>
                        )}
                        {customer.lastServiceDate && (
                            <div className="flex items-center gap-2 text-xs">
                                <Wrench size={12} className="text-slate-400 shrink-0" />
                                <span className="text-slate-600">Terakhir dikerjakan: <strong>{formatDate(customer.lastServiceDate)}</strong></span>
                            </div>
                        )}
                    </div>

                    {/* Garansi */}
                    {customer.warranties.length > 0 && (
                        <div className="px-5 py-4 bg-purple-50 border-b border-purple-100">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-purple-500 mb-3 flex items-center gap-1">
                                <Shield size={10} /> Status Garansi
                            </p>
                            <div className="space-y-2">
                                {customer.warranties.map(w => (
                                    <div key={w.quotationId} className={`p-3 rounded-xl border text-xs ${w.isActive ? "bg-white border-purple-200" : "bg-slate-50 border-slate-200 opacity-60"}`}>
                                        <div className="flex items-center justify-between mb-1">
                                            <code className="font-mono font-bold text-purple-700">{w.noSurat}</code>
                                            {w.isActive
                                                ? <span className="font-bold text-emerald-600">{w.daysRemaining} hari lagi</span>
                                                : <span className="text-slate-400">Kadaluarsa</span>}
                                        </div>
                                        <p className="text-slate-600">{w.jenisGaransi ?? "Garansi Layanan"} · {w.garansiBulan % 12 === 0 ? `${w.garansiBulan / 12} tahun` : `${w.garansiBulan} bulan`}</p>
                                        <p className="text-slate-400 mt-0.5">{formatDate(w.dealAt)} — {formatDate(w.expiredAt)}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Kontrol Berkala */}
                    <div className="px-5 py-4 border-b border-slate-100">
                        <div className="flex items-center justify-between mb-3">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1">
                                <ClipboardCheck size={10} /> Kontrol Berkala
                            </p>
                            <button disabled={editBlocked} onClick={e => { e.stopPropagation(); if (!editBlocked) onAddChecklist(); }}
                                className="text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                                + Tambah
                            </button>
                        </div>
                        {customer.checklists.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Belum ada riwayat kontrol.</p>
                        ) : (
                            <div className="space-y-2 max-h-44 overflow-y-auto">
                                {[...customer.checklists].sort((a, b) => b.tanggal.getTime() - a.tanggal.getTime()).map(c => (
                                    <div key={c.id} className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs
                                        ${c.hasilKontrol === "baik" ? "bg-emerald-50 border-emerald-100"
                                        : c.hasilKontrol === "darurat" ? "bg-red-50 border-red-100"
                                        : "bg-amber-50 border-amber-100"}`}>
                                        <div className="shrink-0 mt-0.5">
                                            {c.hasilKontrol === "baik" ? <CheckCircle2 size={13} className="text-emerald-600" />
                                            : c.hasilKontrol === "darurat" ? <AlertTriangle size={13} className="text-red-600" />
                                            : <Clock size={13} className="text-amber-600" />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold text-slate-700">{formatDate(c.tanggal)}</span>
                                                <span className="text-slate-400 text-[10px] shrink-0">{c.teknisi}</span>
                                            </div>
                                            {c.actionOnly && <p className="text-amber-700 mt-0.5">Tindak lanjut tercatat. Hasil kontrol belum ditetapkan.</p>}
                                            {c.catatan && <p className="text-slate-500 mt-0.5">{c.catatan}</p>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Riwayat Kunjungan & Pelaporan Kerja */}
                    <div className="px-5 py-4">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-1">
                            <FileText size={10} /> Riwayat Penawaran &amp; Pekerjaan
                        </p>
                        <div className="space-y-2">
                            {customer.services.sort((a, b) => b.tanggal.getTime() - a.tanggal.getTime()).map(s => (
                                <div key={s.reportId ? `report:${s.reportId}` : s.noSurat} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                        <code className={`text-xs font-bold font-mono px-1.5 py-0.5 rounded ${s.kategori === "AR" ? "bg-purple-100 text-purple-700" : "bg-cyan-100 text-cyan-700"}`}>
                                            {s.noSurat}
                                        </code>
                                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${STATUS_COLOR[s.status] ?? "bg-slate-100 text-slate-500"}`}>
                                            {s.source === "quotation" ? customerQuotationStatusLabel(s.status) : (STATUS_LABEL[s.status] ?? "Terdata")}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-700 font-medium">{s.jenisLayanan}</p>
                                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                        <span className="text-[10px] text-slate-400">{formatDate(s.tanggal)}</span>
                                        <span className="text-[10px] text-slate-400">· {s.source === "quotation" ? "Marketing" : "Pelaksana"}: {s.marketingNama}</span>
                                        {s.garansiTahun && s.garansiTahun > 0 && (
                                            <span className="text-[10px] text-purple-600 font-semibold">
                                                · Garansi {s.garansiTahun}thn ({s.jenisGaransi ?? "Anti Rayap"})
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

// ─── SCHEDULE TO TECHNICIAN MODAL ────────────────────────────────────────────

function ScheduleToTechnicianModal({
    customer,
    customerCompanyId,
    customerActorId,
    onClose,
    onScheduled,
}: {
    customer: DerivedCustomer;
    customerCompanyId: string;
    customerActorId: string;
    onClose: () => void;
    onScheduled: () => void;
}) {
    const hasTermite = customer.jasaDigunakan.some(j => j.toLowerCase().includes("rayap")) ||
        customer.services.some(s => s.kategori === "AR");
    const todayStr = todayInJakarta();
    const defaultWarrantyMonths = customer.activeWarranty?.garansiBulan ?? customer.warranties[0]?.garansiBulan ?? 0;
    const fullAddr = customer.addressFull.filter(Boolean).join(", ") || customer.address || "";
    const latestCl = [...customer.checklists].sort((a, b) => b.tanggal.getTime() - a.tanggal.getTime())[0];

    const [projectName, setProjectName] = useState(
        `${hasTermite ? "Kontrol / Treatment Rayap" : "Layanan Pest Control"} — ${customer.name}`
    );
    const [serviceType, setServiceType] = useState<ServiceType>(
        hasTermite ? "TERMITE_CONTROL" : "GENERAL_PEST_CONTROL"
    );
    const [workDate, setWorkDate] = useState(todayStr);
    const [startTime, setStartTime] = useState("09:00");
    const [radius, setRadius] = useState(100);
    const [address, setAddress] = useState(fullAddr);
    const pin = readCustomerPin(customer.latitude, customer.longitude);
    const [latitude, setLatitude] = useState(pin ? String(pin.latitude) : "");
    const [longitude, setLongitude] = useState(pin ? String(pin.longitude) : "");
    const [notes, setNotes] = useState(
        [
            customer.wa ? `Kontak PIC/WA: ${customer.wa}` : "",
            latestCl?.catatan ? `Riwayat terakhir: ${latestCl.catatan.slice(0, 200)}` : "",
        ].filter(Boolean).join(" | ")
    );
    const [saving, setSaving] = useState(false);
    const submitInFlight = useRef(false);
    const [err, setErr] = useState("");
    const [partialFailure, setPartialFailure] = useState(false);
    const [technicians, setTechnicians] = useState<Array<{ id: string; name: string }>>([]);
    const [techniciansLoading, setTechniciansLoading] = useState(true);
    const [techniciansError, setTechniciansError] = useState("");
    const [loadedScope, setLoadedScope] = useState<string | null>(null);
    const [executorId, setExecutorId] = useState("");
    const currentUser = useAuthStore(st => st.user);
    const activeCompanyId = useAuthStore(st => st.activeCompanyId);
    const companyId = resolveProjectCompanyId(currentUser, activeCompanyId);
    const canSchedule = !!currentUser?.isActive && ['ADMIN', 'SUPERADMIN', 'MASTER_SUPER_ADMIN'].includes(currentUser.role);
    const currentScope = canSchedule && companyId && companyId === customerCompanyId && currentUser.uid === customerActorId
        ? `${currentUser.uid}:${companyId}` : null;

    useEffect(() => {
        let active = true;
        setTechnicians([]);
        setLoadedScope(null);
        setExecutorId("");
        setTechniciansError("");
        setTechniciansLoading(true);
        if (!companyId || !currentScope) {
            setTechniciansLoading(false);
            setTechniciansError("Sesi atau perusahaan berubah. Buka ulang daftar pelanggan untuk menjadwalkan tugas.");
            return () => { active = false; };
        }
        void (async () => {
            const { data, error } = await supabase.from("users").select("id, name")
                .eq("company_id", companyId).eq("role", "TEKNISI_LAPANGAN").eq("is_active", true).order("name");
            if (!active) return;
            if (error) setTechniciansError("Daftar teknisi tidak dapat dimuat. Periksa koneksi atau akses pengguna.");
            else {
                setTechnicians((data || []).map(user => ({ id: String(user.id), name: String(user.name || "Teknisi") })));
                setLoadedScope(currentScope);
            }
            setTechniciansLoading(false);
        })().catch(() => {
            if (active) {
                setTechniciansLoading(false);
                setTechniciansError("Daftar teknisi tidak dapat dimuat. Periksa koneksi atau akses pengguna.");
            }
        });
        return () => { active = false; };
    }, [companyId, currentScope]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (partialFailure || submitInFlight.current) return;
        const current = useAuthStore.getState();
        if (!currentScope || !companyId || current.user?.uid !== customerActorId || current.user?.isActive !== true
            || current.user?.role !== currentUser?.role || resolveProjectCompanyId(current.user, current.activeCompanyId) !== customerCompanyId
            || techniciansLoading || techniciansError) {
            setErr("Penjadwalan belum tersedia. Periksa sesi perusahaan dan daftar teknisi.");
            return;
        }
        let assignedExecutor: string | null;
        try {
            assignedExecutor = resolveScheduledExecutor(executorId, currentScope, loadedScope, new Set(technicians.map(t => t.id)));
        } catch (error) {
            setErr(error instanceof Error ? error.message : "Pilih penugasan tugas.");
            return;
        }
        if (!projectName.trim() || !address.trim()) {
            setErr("Nama proyek dan alamat wajib diisi.");
            return;
        }
        const coordinates = parseScheduleCoordinates(latitude, longitude);
        if (!coordinates) {
            setErr("Isi kedua koordinat yang valid, atau kosongkan keduanya untuk penentuan lokasi saat check-in.");
            return;
        }
        submitInFlight.current = true;
        setSaving(true);
        setErr("");
        try {
            await createProject({
                projectName: projectName.trim(),
                clientName: customer.name,
                address: address.trim(),
                latitude: coordinates.latitude,
                longitude: coordinates.longitude,
                radius: Math.max(25, Number(radius) || 100),
                workDate,
                workType: projectName.trim(),
                serviceType,
                contractType: "ONE_TIME",
                warrantyMonths: defaultWarrantyMonths,
                scheduledStartTime: startTime || "09:00",
                executorId: assignedExecutor,
                expectedCompanyId: customerCompanyId,
                notes: notes.trim() || undefined,
            });
            alert(assignedExecutor === null
                ? `Jadwal tugas untuk "${customer.name}" (${workDate}) berhasil dibuat sebagai tugas belum ditetapkan. Teknisi aktif perusahaan ini dapat mengambilnya.`
                : `Jadwal tugas untuk "${customer.name}" berhasil dikirim ke Daftar Tugas Teknisi (${workDate}).`);
            onScheduled();
            onClose();
        } catch (error) {
            if (error instanceof PartialProjectCreationError) setPartialFailure(true);
            setErr(error instanceof Error ? error.message : "Gagal menjadwalkan ke teknisi.");
        } finally {
            submitInFlight.current = false;
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!submitInFlight.current) onClose(); }} />
            <div className="relative bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                    <div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <Send size={16} className="text-blue-600" /> Jadwalkan ke Teknisi
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Kirim penugasan lapangan untuk <strong>{customer.name}</strong> ke aplikasi Teknisi
                        </p>
                    </div>
                    <button type="button" aria-label="Tutup penjadwalan" disabled={saving} onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 disabled:opacity-50">
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
                    {err && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                            {err}
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Judul Tugas / Pekerjaan</label>
                        <input
                            type="text"
                            value={projectName}
                            onChange={e => setProjectName(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            required
                        />
                    </div>

                    <div>
                        <label htmlFor="assigned-technician" className="block text-xs font-bold text-slate-700 mb-1">Penugasan Teknisi *</label>
                        <select id="assigned-technician" value={executorId} onChange={e => setExecutorId(e.target.value)}
                            disabled={saving || techniciansLoading || partialFailure || Boolean(techniciansError) || !currentScope || currentScope !== loadedScope} required
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                            <option value="">{techniciansLoading ? "Memuat teknisi..." : "Pilih penugasan"}</option>
                            <option value={UNASSIGNED_TASK_OPTION}>Belum ditetapkan. Teknisi dapat mengambil tugas.</option>
                            {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                        {techniciansError && <p role="alert" className="mt-1 text-xs text-red-700">{techniciansError}</p>}
                        {!techniciansLoading && !techniciansError && technicians.length === 0 && <p className="mt-1 text-xs text-amber-700">Tidak ada teknisi aktif saat ini. Tugas belum ditetapkan dapat diambil setelah teknisi aktif tersedia.</p>}
                        {executorId === UNASSIGNED_TASK_OPTION && <p className="mt-1 text-xs text-slate-600">Tugas disimpan tanpa penanggung jawab. Teknisi aktif di perusahaan ini dapat mengambil dan mulai mengerjakannya.</p>}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Jenis Layanan</label>
                            <select
                                value={serviceType}
                                onChange={e => setServiceType(e.target.value as ServiceType)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            >
                                <option value="TERMITE_CONTROL">Anti Rayap (Termite Control)</option>
                                <option value="GENERAL_PEST_CONTROL">General Pest Control</option>
                                <option value="RODENT_CONTROL">Rodent Control (Tikus)</option>
                                <option value="MOSQUITO_CONTROL">Fogging / Nyamuk</option>
                                <option value="FUMIGATION">Fumigasi</option>
                                <option value="DISINFECTION">Disinfeksi</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Kunjungan</label>
                            <input
                                type="date"
                                value={workDate}
                                onChange={e => setWorkDate(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                required
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Jam Mulai</label>
                            <input
                                type="time"
                                value={startTime}
                                onChange={e => setStartTime(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Radius Haversine (meter)</label>
                            <input
                                type="number"
                                min={25}
                                max={5000}
                                value={radius}
                                onChange={e => setRadius(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Alamat Lokasi</label>
                        <textarea
                            rows={2}
                            value={address}
                            onChange={e => setAddress(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            required
                        />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                                Koordinat GPS Check-In
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                pin
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-700"
                            }`}>
                                {pin ? "Dari Pin Pelanggan" : "Belum ada pin — lokasi ditentukan saat check-in"}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                value={latitude}
                                onChange={e => setLatitude(e.target.value)}
                                placeholder="Latitude"
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                            />
                            <input
                                type="text"
                                value={longitude}
                                onChange={e => setLongitude(e.target.value)}
                                placeholder="Longitude"
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Catatan untuk Teknisi</label>
                        <textarea
                            rows={2}
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            placeholder="Instruksi lapangan, nama PIC, riwayat garansi, dsb."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                    </div>

                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={saving}
                            className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-sm font-semibold hover:bg-slate-200 cursor-pointer"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={saving || partialFailure || techniciansLoading || Boolean(techniciansError) || !currentScope || currentScope !== loadedScope || !executorId}
                            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                        >
                            {saving ? <><Loader2 size={14} className="animate-spin" /> Menjadwalkan...</> : <><Send size={14} /> {executorId === UNASSIGNED_TASK_OPTION ? "Buat Tugas Belum Ditetapkan" : "Kirim ke Teknisi"}</>}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ─── BULK IMPORT PREVIEW MODAL ───────────────────────────────────────────────

interface ImportRow {
    nama: string;
    kontak: string;
    alamat: string;
    wilayah: string;
    kategoriProyek: "AR" | "PCO";
    jenisLayanan: string;
    proyek: string;
    garansiTahun: number;
    tanggalMulai: string;
    noPH: string;
    noSPK: string;
    pestisida: string;
    marketing: string;
    riwayatKerjaKontrol: string;
    sumberSheet: string;
    _status: "ok" | "duplicate" | "error";
    _reason?: string;
}

interface ImportProgressState {
    current: number;
    total: number;
    phase: string;
}

function BulkImportPreviewModal({
    rows,
    existingNames,
    onConfirm,
    onClose,
    importing,
    progress,
}: {
    rows: ImportRow[];
    existingNames: Set<string>;
    onConfirm: (validRows: ImportRow[]) => void;
    onClose: () => void;
    importing: boolean;
    progress: ImportProgressState | null;
}) {
    const tagged = useMemo<ImportRow[]>(() => {
        const seenInFile = new Set<string>();
        return rows.map(r => {
            if (!r.nama.trim()) return { ...r, _status: "error", _reason: "Nama kosong" };
            const key = r.nama.trim().toLowerCase().replace(/\s+/g, "_");
            if (existingNames.has(key)) return { ...r, _status: "duplicate", _reason: "Sudah ada di database" };
            if (seenInFile.has(key)) return { ...r, _status: "duplicate", _reason: "Duplikat di dalam file" };
            seenInFile.add(key);
            return { ...r, _status: "ok" };
        });
    }, [rows, existingNames]);

    const okRows = useMemo(() => tagged.filter(r => r._status === "ok"), [tagged]);
    const dupRows = useMemo(() => tagged.filter(r => r._status === "duplicate"), [tagged]);
    const errRows = useMemo(() => tagged.filter(r => r._status === "error"), [tagged]);
    const withHistoryCount = useMemo(() => okRows.filter(r => Boolean(r.riwayatKerjaKontrol.trim())).length, [okRows]);
    const previewSlice = useMemo(() => tagged.slice(0, 100), [tagged]);
    const progressPct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={importing ? undefined : onClose} />
            <div className="relative bg-white rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[88vh]">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                    <div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <Eye size={16} className="text-blue-600" /> Pratinjau Impor Pelanggan dan Garansi
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Total {rows.length.toLocaleString("id-ID")} baris terbaca. Impor diproses bertahap, 100 baris per tahap.
                        </p>
                    </div>
                    <button onClick={onClose} disabled={importing} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 disabled:opacity-40">
                        <X size={18} />
                    </button>
                </div>

                {/* Ringkasan */}
                <div className="px-6 py-3 border-b border-slate-100 flex items-center gap-2.5 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                        <CheckSquare size={13} /> {okRows.length.toLocaleString("id-ID")} siap diimpor
                    </span>
                    {withHistoryCount > 0 && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700">
                            <ClipboardCheck size={13} /> {withHistoryCount.toLocaleString("id-ID")} dengan riwayat kerja/kontrol
                        </span>
                    )}
                    {dupRows.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-bold text-amber-700">
                            <AlertTriangle size={13} /> {dupRows.length.toLocaleString("id-ID")} duplikat (dilewati)
                        </span>
                    )}
                    {errRows.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                            <AlertCircle size={13} /> {errRows.length.toLocaleString("id-ID")} tidak valid (dilewati)
                        </span>
                    )}
                </div>

                {/* Progress Bar saat importing */}
                {importing && progress && (
                    <div className="px-6 py-3 bg-blue-50/70 border-b border-blue-100 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold text-blue-800">
                            <span className="flex items-center gap-1.5">
                                <Loader2 size={13} className="animate-spin" /> {progress.phase}
                            </span>
                            <span className="font-mono">{progress.current.toLocaleString("id-ID")} / {progress.total.toLocaleString("id-ID")} ({progressPct}%)</span>
                        </div>
                        <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-blue-600 transition-all duration-200"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                    </div>
                )}

                {/* Tabel Preview (maks 100 baris agar tetap ringan) */}
                <div className="overflow-auto flex-1 px-6 py-3">
                    {tagged.length > 100 && (
                        <p className="text-[11px] text-slate-500 mb-2">
                            Menampilkan 100 baris pertama sebagai pratinjau. Seluruh <strong>{okRows.length.toLocaleString("id-ID")}</strong> baris valid akan diimpor setelah konfirmasi.
                        </p>
                    )}
                    <table className="w-full text-left text-xs border-collapse min-w-[760px]">
                        <thead className="sticky top-0 bg-white">
                            <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wide text-[10px]">
                                <th className="px-3 py-2 rounded-l-lg">Status</th>
                                <th className="px-3 py-2">Nama Pelanggan</th>
                                <th className="px-3 py-2">Kontak WA</th>
                                <th className="px-3 py-2">Alamat</th>
                                <th className="px-3 py-2">Garansi</th>
                                <th className="px-3 py-2">Tgl Mulai</th>
                                <th className="px-3 py-2 rounded-r-lg">Kat.</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {previewSlice.map((r, i) => (
                                <tr key={i} className={
                                    r._status === "ok" ? "bg-white" :
                                    r._status === "duplicate" ? "bg-amber-50/60" : "bg-red-50/60"
                                }>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        {r._status === "ok" ? (
                                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                                <CheckCircle2 size={11} /> OK
                                            </span>
                                        ) : r._status === "duplicate" ? (
                                            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold" title={r._reason}>
                                                <AlertTriangle size={11} /> Duplikat
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 text-red-700 font-semibold" title={r._reason}>
                                                <AlertCircle size={11} /> Error
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-3 py-2 font-medium text-slate-800 max-w-[160px] truncate" title={r.nama}>{r.nama || "—"}</td>
                                    <td className="px-3 py-2 text-slate-600 max-w-[110px] truncate font-mono text-[11px]">{r.kontak || "—"}</td>
                                    <td className="px-3 py-2 text-slate-500 max-w-[190px] truncate" title={r.alamat}>{r.alamat || "—"}</td>
                                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap font-mono">{r.garansiTahun > 0 ? `${r.garansiTahun} Thn` : "—"}</td>
                                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap font-mono text-[11px]">{r.tanggalMulai || "—"}</td>
                                    <td className="px-3 py-2">
                                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                            r.kategoriProyek === "AR"
                                                ? "bg-purple-100 text-purple-700"
                                                : "bg-cyan-100 text-cyan-700"
                                        }`}>{r.kategoriProyek}</span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-slate-100 flex gap-3">
                    <button onClick={onClose} disabled={importing} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-sm font-medium hover:bg-slate-200 disabled:opacity-40 cursor-pointer">
                        Batal
                    </button>
                    <button
                        onClick={() => onConfirm(okRows)}
                        disabled={okRows.length === 0 || importing}
                        className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                    >
                        {importing
                            ? <><Loader2 size={13} className="animate-spin" /> Menyimpan data...</>
                            : <><CheckSquare size={13} /> Impor {okRows.length.toLocaleString("id-ID")} Pelanggan</>}
                    </button>
                </div>
            </div>
        </div>
    );
}

const CUSTOMER_PAGE_SIZE = 10;


function ManualCustomerModal({
    companyId,
    marketingUid,
    marketingNama,
    onClose,
    onSaved,
}: {
    companyId: string;
    marketingUid: string;
    marketingNama: string;
    onClose: () => void;
    onSaved: () => void;
}) {
    const [name, setName] = useState("");
    const [wa, setWa] = useState("");
    const [up, setUp] = useState("");
    const [address, setAddress] = useState("");
    const [kategori, setKategori] = useState<"PCO" | "AR">("PCO");
    const [allowMonthlyRecap, setAllowMonthlyRecap] = useState(false);
    const [buildingsText, setBuildingsText] = useState("GEDUNG A, GEDUNG B, AREA LUAR");
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState("");

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            setErr("Nama pelanggan wajib diisi.");
            return;
        }
        setSaving(true);
        setErr("");
        try {
            setCustomerRecapPermission(name.trim(), {
                allowMonthlyRecap,
                defaultBuildings: buildingsText.split(",").map(s => s.trim()).filter(Boolean),
            });
            const nowIso = new Date().toISOString();
            const { error } = await supabase.from("quotations").insert({
                company_id: companyId,
                marketing_uid: marketingUid,
                status: "draft",
                payload: {
                    noSurat: `CUST-MANUAL/${Date.now().toString().slice(-5)}`,
                    kepadaNama: name.trim(),
                    kepadaUp: up.trim() || undefined,
                    kepadaWa: wa.trim() || undefined,
                    kepadaKontak: wa.trim() || undefined,
                    kepadaAlamat: address.trim(),
                    kepadaAlamatLines: address.trim() ? [address.trim()] : [],
                    perihal: "Registrasi Master Pelanggan Manual",
                    kategori,
                    jenisLayanan: kategori === "AR" ? "anti_rayap_injeksi" : "pest_umum",
                    tipeKontrak: "U",
                    tanggal: nowIso,
                    companyId,
                    marketingUid,
                    marketingNama,
                    status: "draft",
                    allowMonthlyRecap,
                },
            });
            if (error) throw error;
            onSaved();
            onClose();
        } catch (ex) {
            setErr(reportFailure("CUSTOMER_CREATE", ex, "Gagal menyimpan pelanggan baru.").message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-white rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4 text-slate-800">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-base font-bold text-slate-900">Tambah Pelanggan Manual</h3>
                    <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg">
                        <X size={18} />
                    </button>
                </div>
                {err && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                        {err}
                    </div>
                )}
                <form onSubmit={handleSave} className="space-y-3 text-xs">
                    <div>
                        <label className="block font-semibold text-slate-700 mb-1">Nama Pelanggan / Instansi *</label>
                        <input
                            type="text"
                            required
                            value={name}
                            onChange={e => setName(e.target.value)}
                            placeholder="Contoh: Rumah Sakit Sehat"
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block font-semibold text-slate-700 mb-1">Kategori Layanan</label>
                            <select
                                value={kategori}
                                onChange={e => setKategori(e.target.value as "PCO" | "AR")}
                                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                            >
                                <option value="PCO">Pest &amp; Rodent Control (PCO)</option>
                                <option value="AR">Anti Rayap (AR)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-semibold text-slate-700 mb-1">PIC / U.P.</label>
                            <input
                                type="text"
                                value={up}
                                onChange={e => setUp(e.target.value)}
                                placeholder="Nama PIC"
                                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block font-semibold text-slate-700 mb-1">Nomor Telepon / WhatsApp</label>
                        <input
                            type="text"
                            value={wa}
                            onChange={e => setWa(e.target.value)}
                            placeholder="0812-xxxx-xxxx"
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                        />
                    </div>
                    <div>
                        <label className="block font-semibold text-slate-700 mb-1">Alamat Lengkap</label>
                        <textarea
                            rows={2}
                            value={address}
                            onChange={e => setAddress(e.target.value)}
                            placeholder="Alamat lokasi pelanggan..."
                            className="w-full px-3 py-2 border border-slate-200 rounded-xl resize-none"
                        />
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                        <label className="flex items-center justify-between font-bold text-slate-800 cursor-pointer">
                            <span>Izinkan Laporan Rekapitulasi Bulanan (Permenkes)</span>
                            <input
                                type="checkbox"
                                checked={allowMonthlyRecap}
                                onChange={e => setAllowMonthlyRecap(e.target.checked)}
                            />
                        </label>
                        {allowMonthlyRecap && (
                            <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                    Daftar Gedung / Zona Standar (pisahkan dengan koma)
                                </label>
                                <input
                                    type="text"
                                    value={buildingsText}
                                    onChange={e => setBuildingsText(e.target.value)}
                                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                                />
                            </div>
                        )}
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white font-bold disabled:opacity-50"
                        >
                            {saving ? "Menyimpan..." : "Simpan Pelanggan"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export type CustomerHubTab = "master" | "garansi" | "analisis" | "pengaturan";

export function CustomersPage({ initialSubTab = "master", onTaskScheduled }: { initialSubTab?: CustomerHubTab; onTaskScheduled?: () => void } = {}) {
    const { user } = useAuthStore();
    const [hubTab, setHubTab] = useState<CustomerHubTab>(
        initialSubTab === "analisis" ? "master" : initialSubTab === "pengaturan" ? "garansi" : initialSubTab
    );
    const [onlyMissingPin, setOnlyMissingPin] = useState(false);
    const [serviceFilter, setServiceFilter] = useState<"ALL" | "AR" | "PCO">("ALL");
    const [showReminderSettings, setShowReminderSettings] = useState(false);
    const [preferredCustomerView, setCustomerViewMode] = useState<'card' | 'table'>('table');
    const customerPageRef = useRef<HTMLDivElement>(null);
    const [customerPageWidth, setCustomerPageWidth] = useState(0);
    useEffect(() => {
        const el = customerPageRef.current;
        if (!el) return;
        const measure = () => setCustomerPageWidth(el.clientWidth);
        measure();
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(measure);
            ro.observe(el);
            return () => ro.disconnect();
        }
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, []);
    const customerViewMode = effectiveCustomerViewMode(preferredCustomerView,customerPageWidth);
    const tableAvailable = customerPageWidth > 760;
    const [contractReminderEnabled, setContractReminderEnabled] = useState(true);
    const [reminderDays1, setReminderDays1] = useState(14);
    const [reminderDays2, setReminderDays2] = useState(30);
    const [reminderSaved, setReminderSaved] = useState(false);

    useEffect(() => {
        if (initialSubTab === "analisis") {
            setHubTab("master");
        } else if (initialSubTab === "pengaturan") {
            setHubTab("garansi");
            setShowReminderSettings(true);
        } else {
            setHubTab(initialSubTab);
        }
    }, [initialSubTab]);
    const [quotations, setQuotations] = useState<Quotation[]>([]);
    const [fieldProjects, setFieldProjects] = useState<any[]>([]);
    const [projectLoadError, setProjectLoadError] = useState<string | null>(null);
    const [checklists, setChecklists] = useState<(ControlChecklist & { customerId: string })[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQ, setSearchQ] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(10);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [sortBy, setSortBy] = useState<"date" | "name" | "deal" | "area">("date");
    const [filterWarranty, setFilterWarranty] = useState(false);
    const [checklistTarget, setChecklistTarget] = useState<DerivedCustomer | null>(null);
    const [editCustomerTarget, setEditCustomerTarget] = useState<DerivedCustomer | null>(null);
    const [scheduleTarget, setScheduleTarget] = useState<{customer: DerivedCustomer; companyId: string; actorId: string} | null>(null);
    const directoryActive = customerDirectoryEnabled && user?.role === 'ADMIN';
    const [directoryProfiles, setDirectoryProfiles] = useState<DirectoryProfile[]>([]);
    const [showArchived, setShowArchived] = useState(false);
    const [directoryEditor, setDirectoryEditor] = useState<{ target:DirectoryEditorTarget; companyId:string; actorId:string } | null>(null);
    const [archiveTarget, setArchiveTarget] = useState<{ profile:DirectoryProfile; companyId:string; actorId:string } | null>(null);
    const [scheduleDataScope, setScheduleDataScope] = useState<string | null>(null);
    const loadGeneration = useRef(0);
    const [showAddManualModal, setShowAddManualModal] = useState(false);
    const [importPreviewRows, setImportPreviewRows] = useState<ImportRow[] | null>(null);
    const [isImporting, setIsImporting] = useState(false);
    const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);

    const downloadTemplate = () => {
        const wb = XLSX.utils.book_new();
        const wsData = XLSX.utils.aoa_to_sheet([
            [
                "NamaPelanggan", "KontakWA", "AlamatLokasi", "Wilayah", "Kategori",
                "JenisLayanan", "Proyek", "GaransiTahun", "TanggalMulai",
                "NoPH", "NoSPK", "Pestisida", "Marketing", "RiwayatKerjaKontrol", "SumberSheet",
            ],
            [
                "[Contoh] PT Guci Emas Pratama", "0812-3456-7890",
                "Jl. Ganda Sasmita No. 1, Serua, Ciputat, Tangerang Selatan", "Tangerang Selatan",
                "AR", "anti_rayap_injeksi", "Pasca Konstruksi (Hapus baris contoh sebelum impor)",
                3, "2025-01-15", "0101/GP-PCO/PH/I/25", "0050/GP-PCO/KK/I/25",
                "Cypergard 100 EC", "Kantor", "[2025-02-15] Kontrol berkala 1: Tidak ditemukan rayap aktif", "Template",
            ],
        ]);
        const wsGuide = XLSX.utils.aoa_to_sheet([
            ["Nama Kolom", "Wajib?", "Format / Nilai Valid", "Keterangan"],
            ["NamaPelanggan", "Wajib", "Teks", "Nama pemilik / perusahaan pelanggan"],
            ["KontakWA", "Opsional", "Teks nomor HP/Telp", "Nomor WhatsApp atau telepon PIC lokasi"],
            ["AlamatLokasi", "Wajib", "Teks alamat lengkap", "Alamat proyek / rumah tinggal untuk pemetaan wilayah"],
            ["Wilayah", "Opsional", "Teks", "Contoh: Jakarta Selatan, Tangerang Selatan, Bekasi, Bogor"],
            ["Kategori", "Wajib", "AR atau PCO", "AR = Anti Rayap, PCO = Pest Control"],
            ["JenisLayanan", "Opsional", "Kode layanan", "anti_rayap_injeksi, anti_rayap_soil, anti_rayap_baiting, pest_umum, pest_rodent, pest_fogging"],
            ["Proyek", "Opsional", "Teks deskripsi", "Contoh: Paska Konstruksi, Pra Konstruksi, Retreatment"],
            ["GaransiTahun", "Opsional", "Angka bulat (0-10)", "Durasi garansi dalam tahun (isi 0 jika non-garansi)"],
            ["TanggalMulai", "Opsional", "YYYY-MM-DD", "Tanggal mulai/selesai proyek (contoh: 2025-01-15)"],
            ["NoPH", "Opsional", "Teks", "Nomor surat Penawaran Harga (jika ada)"],
            ["NoSPK", "Opsional", "Teks", "Nomor Kontrak Kerja / SPK (jika ada)"],
            ["Pestisida", "Opsional", "Teks", "Nama chemical / pestisida yang diaplikasikan"],
            ["Marketing", "Opsional", "Teks", "Nama surveyor, marketing, atau sumber relasi"],
            ["RiwayatKerjaKontrol", "Opsional", "Teks ringkasan", "Catatan pekerjaan & hasil kontrol berkala (otomatis masuk tab Kontrol)"],
            ["SumberSheet", "Opsional", "Teks", "Penanda asal arsip/sheet data"],
        ]);
        XLSX.utils.book_append_sheet(wb, wsData, "Data_Pelanggan");
        XLSX.utils.book_append_sheet(wb, wsGuide, "Panduan_Kolom");
        XLSX.writeFile(wb, "Template_Bulk_Import_Pelanggan_Fieldwork.xlsx");
    };

    const normalizeExcelDate = (raw: unknown): string => {
        if (!raw) return "";
        if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
            return raw.toISOString().slice(0, 10);
        }
        const s = String(raw).trim();
        if (!s) return "";
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        const dmy = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
        if (dmy) {
            const yr = dmy[3].length === 2 ? (Number(dmy[3]) >= 70 ? `19${dmy[3]}` : `20${dmy[3]}`) : dmy[3];
            return `${yr}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
        }
        const parsed = new Date(s);
        if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
        return "";
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const wb = XLSX.read(evt.target?.result, { type: "array", cellDates: true });
                const sheetName = wb.SheetNames.includes("Data_Pelanggan")
                    ? "Data_Pelanggan"
                    : wb.SheetNames[0];
                const ws = wb.Sheets[sheetName];
                const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
                if (data.length === 0) {
                    alert("File kosong atau format tidak sesuai.");
                    return;
                }
                const rows: ImportRow[] = data
                    .map(row => {
                        const nama = String(row["NamaPelanggan"] ?? row["Nama"] ?? "").trim();
                        const katRaw = String(row["Kategori"] ?? row["KategoriProyek"] ?? "AR").trim().toUpperCase();
                        const kategoriProyek: "AR" | "PCO" = katRaw === "PCO" ? "PCO" : "AR";
                        const jenisRaw = String(row["JenisLayanan"] ?? "").trim();
                        const jenisLayanan = jenisRaw || (kategoriProyek === "AR" ? "anti_rayap_injeksi" : "pest_umum");
                        const garansiRaw = Number(row["GaransiTahun"] ?? 0);
                        return {
                            nama,
                            kontak: String(row["KontakWA"] ?? row["Kontak"] ?? "").trim(),
                            alamat: String(row["AlamatLokasi"] ?? row["Alamat"] ?? "").trim(),
                            wilayah: String(row["Wilayah"] ?? "").trim(),
                            kategoriProyek,
                            jenisLayanan,
                            proyek: String(row["Proyek"] ?? (kategoriProyek === "AR" ? "Anti Rayap" : "Pest Control")).trim(),
                            garansiTahun: Number.isFinite(garansiRaw) && garansiRaw >= 0 ? Math.round(garansiRaw) : 0,
                            tanggalMulai: normalizeExcelDate(row["TanggalMulai"]),
                            noPH: String(row["NoPH"] ?? "").trim(),
                            noSPK: String(row["NoSPK"] ?? "").trim(),
                            pestisida: String(row["Pestisida"] ?? "").trim(),
                            marketing: String(row["Marketing"] ?? "").trim(),
                            riwayatKerjaKontrol: String(row["RiwayatKerjaKontrol"] ?? "").trim(),
                            sumberSheet: String(row["SumberSheet"] ?? "").trim(),
                            _status: "ok" as const,
                        };
                    })
                    .filter(r => r.nama && !r.nama.toLowerCase().startsWith("[contoh]"));

                if (rows.length === 0) {
                    alert("Tidak ada baris pelanggan valid yang ditemukan (baris [Contoh] dilewati otomatis).");
                    return;
                }
                setImportPreviewRows(rows);
            } catch (err) {
                alert(reportFailure("CUSTOMER_IMPORT_FILE", err, "Gagal membaca file. Periksa format dan coba lagi.").message);
            }
        };
        reader.readAsArrayBuffer(file);
    };

    const handleConfirmImport = async (validRows: ImportRow[]) => {
        if (!user?.companyId) return;
        setIsImporting(true);
        const BATCH_SIZE = 100;
        const nowIso = new Date().toISOString();
        let importedCustomers = 0;
        let importedChecklists = 0;
        let checklistWarning: string | null = null;

        try {
            // 1. Insert ke public.quotations per batch 100 baris (status = "deal" agar garansi & riwayat tampil)
            for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
                const chunk = validRows.slice(i, i + BATCH_SIZE);
                setImportProgress({
                    current: Math.min(i + chunk.length, validRows.length),
                    total: validRows.length,
                    phase: `Menyimpan data pelanggan (tahap ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(validRows.length / BATCH_SIZE)})...`,
                });

                const insertPayload = chunk.map((row, idx) => {
                    const startDateIso = row.tanggalMulai
                        ? new Date(`${row.tanggalMulai}T08:00:00.000Z`).toISOString()
                        : nowIso;
                    const noSurat = row.noPH || row.noSPK || `IMP-${new Date().getFullYear()}-${String(i + idx + 1).padStart(4, "0")}`;
                    const notesParts = [
                        row.noSPK ? `SPK: ${row.noSPK}` : "",
                        row.pestisida ? `Pestisida: ${row.pestisida}` : "",
                        row.sumberSheet ? `Arsip: ${row.sumberSheet}` : "",
                        row.riwayatKerjaKontrol ? `Riwayat: ${row.riwayatKerjaKontrol}` : "",
                    ].filter(Boolean);

                    return {
                        company_id: user.companyId,
                        marketing_uid: user.uid,
                        status: "deal",
                        payload: {
                            noSurat,
                            stage: "OFFICIAL",
                            kepadaNama: row.nama,
                            kepadaWa: row.kontak || undefined,
                            kepadaAlamatLines: row.alamat ? [row.alamat] : [],
                            perihal: row.proyek || (row.kategoriProyek === "AR" ? "Anti Rayap" : "Pest Control"),
                            kategori: row.kategoriProyek,
                            jenisLayanan: row.jenisLayanan || (row.kategoriProyek === "AR" ? "anti_rayap_injeksi" : "pest_umum"),
                            garansiTahun: row.garansiTahun > 0 ? row.garansiTahun : undefined,
                            jenisGaransi: row.garansiTahun > 0
                                ? (row.kategoriProyek === "AR" ? "Garansi Anti Rayap" : "Garansi Layanan")
                                : undefined,
                            tipeKontrak: "ONE_TIME",
                            tanggal: startDateIso,
                            dealAt: startDateIso,
                            marketingNama: row.marketing || user.name || "Arsip Import",
                            marketingUid: user.uid,
                            companyId: user.companyId,
                            status: "deal",
                            notesMarketing: notesParts.join(" | ") || undefined,
                        },
                    };
                });

                const { error } = await supabase.from("quotations").insert(insertPayload);
                if (error) throw error;
                importedCustomers += chunk.length;
            }

            // 2. Insert riwayat kerja / kontrol ke public.customer_checklists per batch 100 baris
            const checklistRows = validRows.filter(r => Boolean(r.riwayatKerjaKontrol.trim()));
            for (let i = 0; i < checklistRows.length; i += BATCH_SIZE) {
                const chunk = checklistRows.slice(i, i + BATCH_SIZE);
                setImportProgress({
                    current: Math.min(i + chunk.length, checklistRows.length),
                    total: checklistRows.length,
                    phase: `Menyimpan riwayat kerja/kontrol (tahap ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(checklistRows.length / BATCH_SIZE)})...`,
                });

                const clPayload = chunk.map((row, idx) => {
                    const custKey = row.nama.trim().toLowerCase().replace(/\s+/g, "_");
                    const dateIso = row.tanggalMulai
                        ? new Date(`${row.tanggalMulai}T08:00:00.000Z`).toISOString()
                        : nowIso;
                    return {
                        id: `imp_cl_${Date.now()}_${i + idx}_${Math.random().toString(36).slice(2, 6)}`,
                        company_id: user.companyId,
                        payload: {
                            customerId: custKey,
                            tanggal: dateIso,
                            teknisi: row.marketing || "Arsip Import",
                            catatan: row.riwayatKerjaKontrol,
                            hasilKontrol: "baik",
                        },
                    };
                });

                const { error: clErr } = await supabase.from("customer_checklists").insert(clPayload);
                if (clErr) {
                    checklistWarning = reportFailure("CUSTOMER_IMPORT_CONTROL", clErr, "Sebagian riwayat kontrol belum tersimpan. Periksa sebelum mengulang impor.").message;
                    break;
                }
                importedChecklists += chunk.length;
            }

            setImportPreviewRows(null);
            setImportProgress(null);
            alert(
                `Berhasil mengimpor ${importedCustomers.toLocaleString("id-ID")} data pelanggan` +
                (importedChecklists > 0 ? ` beserta ${importedChecklists.toLocaleString("id-ID")} catatan riwayat kerja/kontrol.` : ".") +
                (checklistWarning ? `\n${checklistWarning}` : "")
            );
            load();
        } catch (err) {
            alert(
                `Impor terhenti setelah ${importedCustomers.toLocaleString("id-ID")} pelanggan: ` +
                reportFailure("CUSTOMER_IMPORT", err, "Impor belum selesai. Periksa data yang telah tersimpan sebelum mengulang.").message
            );
        } finally {
            setIsImporting(false);
            setImportProgress(null);
        }
    };

    const debouncedSearch = useDebouncedValue(searchQ, 300);
    const canSeeAll = user?.role !== "MARKETING";

    const load = async () => {
        if (!user) return;
        const generation = ++loadGeneration.current;
        const scope = `${user.uid}:${user.companyId}`;
        const isCurrentLoad = () => {
            const current = useAuthStore.getState().user;
            return generation === loadGeneration.current && current?.uid === user.uid && current?.companyId === user.companyId && current?.role === user.role && current?.isActive === user.isActive;
        };
        setLoading(true);
        setScheduleDataScope(null);
        setDirectoryProfiles([]);
        setProjectLoadError(null);
        try {
            // Load field projects & work reports + manual customer records
            const [quotesData, projRes, mergedProjects, profiles] = await Promise.all([
                getQuotations({
                    companyId: user.companyId,
                    byUid: canSeeAll ? undefined : user.uid,
                }).catch(e => { if (directoryActive) throw e; return [] as Quotation[]; }),
                supabase
                    .from("projects")
                    .select("id, client_name, project_name, address, latitude, longitude, service_type, warranty_months, work_date, created_at, work_reports(id, status, check_in_at, check_out_at)")
                    .eq("company_id", user.companyId)
                    .order("created_at", { ascending: false })
                    .limit(300),
                resolveProjectCompanyId(user, useAuthStore.getState().activeCompanyId) === user.companyId ? fetchMyProjects().catch(() => []) : Promise.resolve([]),
                directoryActive ? readCustomerDirectory(user.companyId,user.uid) : Promise.resolve([]),
            ]);
            if (!isCurrentLoad()) return;
            setQuotations(quotesData);

            if (projRes.error) throw projRes.error;
            const dbRows = projRes.data || [];
            const fallbackRows = mergedProjects.map(mp => ({
                id: mp.id,
                client_name: mp.clientName || mp.projectName,
                project_name: mp.projectName,
                address: mp.address,
                latitude: mp.latitude,
                longitude: mp.longitude,
                service_type: mp.serviceType,
                warranty_months: mp.warrantyMonths,
                work_date: mp.workDate,
                created_at: mp.createdAt,
            }));
            const seenIds = new Set(dbRows.map((r: any) => String(r.id)));
            const combinedProjects = [
                ...dbRows,
                ...fallbackRows.filter(f => !seenIds.has(String(f.id))),
            ];
            setFieldProjects(combinedProjects);
            setDirectoryProfiles(profiles);
            setScheduleDataScope(scope);
        } catch (err) {
            const failure = reportFailure("CUSTOMER_LOAD_PROJECTS", err, "Daftar proyek gagal dimuat. Muat ulang sebelum melanjutkan.");
            if (isCurrentLoad()) {
                setProjectLoadError(failure.message);
                setQuotations([]);
                setFieldProjects([]);
                setDirectoryProfiles([]);
            }
        }

        // Load checklists separately with pagination (>1000 rows) — don't block quotations if this fails
        try {
            const allCl: (ControlChecklist & { customerId: string })[] = [];
            const CL_PAGE_SIZE = 1000;
            for (let p = 0; p < 10; p++) {
                const { data: clData, error: clErr } = await supabase
                    .from("customer_checklists")
                    .select("id, payload, created_at")
                    .eq("company_id", user.companyId)
                    .range(p * CL_PAGE_SIZE, (p + 1) * CL_PAGE_SIZE - 1);
                if (!isCurrentLoad()) return;
                if (clErr || !clData || clData.length === 0) break;
                for (const row of clData as any[]) {
                    const x = row.payload || {};
                    const history = readControlHistory(x, row.created_at);
                    if (!history.tanggal) continue;
                    allCl.push({
                        id: String(row.id), customerId: String(x.customerId || ""),
                        ...history, tanggal: history.tanggal,
                    });
                }
                if (clData.length < CL_PAGE_SIZE) break;
            }
            if (isCurrentLoad()) setChecklists(allCl);
        } catch {
            if (isCurrentLoad()) setChecklists([]);
        }

        if (isCurrentLoad()) setLoading(false);
    };

    useEffect(() => { setDirectoryEditor(null); setArchiveTarget(null); setShowArchived(false); load(); }, [user]);

    const directoryDataReady = Boolean(user && !loading && !projectLoadError && scheduleDataScope === `${user.uid}:${user.companyId}`);
    const readyDirectoryScope = () => user && directoryDataReady
        ? { companyId:user.companyId, actorId:user.uid } : null;
    const openCustomerEditor = (c?:DerivedCustomer) => {
        if(c?.legacyAmbiguous || !readyDirectoryScope()) return;
        if (!directoryActive) { if(c) setEditCustomerTarget(c); else setShowAddManualModal(true); return; }
        if(c?.directoryProfile?.archived_at) return;
        const scope=readyDirectoryScope(); if(!scope) return;
        const p=c?.directoryProfile ?? null;
        const category=p?.category ?? (c?.jasaDigunakan.some(j=>j.toLowerCase().includes('rayap'))?'AR':'PCO');
        setDirectoryEditor({...scope,target:{profile:p,anchorKey:c&&!p?c.id:undefined,draft:{
            name:c?.name??'',address:c?.addressFull.filter(Boolean).join(', ')??'',pic_name:c?.up??'',phone:c?.wa??'',
            category,latitude:c&&hasCustomerPin(c)?String(c.latitude):'',longitude:c&&hasCustomerPin(c)?String(c.longitude):'',
        }}});
    };
    const openArchive=(c:DerivedCustomer)=>{
        const scope=readyDirectoryScope(); if(scope&&directoryActive&&c.directoryProfile) setArchiveTarget({...scope,profile:c.directoryProfile});
    };
    const closeDirectoryEditor=()=>{setDirectoryEditor(null);void load();};
    const closeArchive=()=>{setArchiveTarget(null);void load();};

    const openSchedule = (customer: DerivedCustomer) => {
        if (customer.directoryProfile?.archived_at) return;
        const current = useAuthStore.getState();
        if (!user || current.user?.uid !== user.uid || current.user?.companyId !== user.companyId
            || scheduleDataScope !== `${user.uid}:${user.companyId}`
            || resolveProjectCompanyId(current.user, current.activeCompanyId) !== user.companyId) {
            alert('Daftar pelanggan tidak sesuai dengan sesi perusahaan saat ini. Muat ulang sebelum menjadwalkan.');
            return;
        }
        setScheduleTarget({ customer, companyId: user.companyId, actorId: user.uid });
    };

    const customerMap = useMemo(() => {
        const map = new Map<string, DerivedCustomer>();
        const now = new Date();

        const quoteSite = (q:Quotation):LegacyLocation => ({sourceId:'quote:'+q.id,name:q.kepadaNama,address:(q.kepadaAlamatLines??[]).filter(Boolean).join(', '),latitude:q.latitude,longitude:q.longitude});
        const projectSite = (p:any):LegacyLocation => ({sourceId:'project:'+p.id,name:String(p.client_name || p.project_name || "").trim(),address:String(p.address||''),latitude:p.latitude,longitude:p.longitude});
        const identity=buildLegacyIdentity([...quotations.map(quoteSite),...fieldProjects.map(projectSite)]);
        quotations.forEach(q => {
            const key = identity.key(quoteSite(q));
            if (!map.has(key)) {
                const addr0 = q.kepadaAlamatLines?.[0] ?? "";
                map.set(key, {
                    id: key, name: q.kepadaNama,
                    address: addr0,
                    addressFull: q.kepadaAlamatLines ?? [],
                    up: q.kepadaUp, wa: q.kepadaWa ?? "",
                    wilayah: extractWilayah(addr0),
                    ...optionalCustomerPin(q.latitude,q.longitude),
                    legacyAmbiguous: identity.isAmbiguous(q.kepadaNama),
                    services: [], totalQuotations: 0, totalDeal: 0,
                    lastServiceDate: null, jasaDigunakan: [],
                    warranties: [], activeWarranty: null, checklists: [],
                });
            }
            const c = map.get(key)!;
            c.totalQuotations++;
            if (!hasCustomerPin(c) && readCustomerPin(q.latitude,q.longitude)) Object.assign(c,optionalCustomerPin(q.latitude,q.longitude));

            const jasa = LAYANAN_CONFIG[q.jenisLayanan]?.label.split("—")[1]?.trim() ?? q.jenisLayanan;
            c.services.push({
                source: "quotation", noSurat: q.noSurat, kategori: q.kategori,
                jenisLayanan: jasa, tanggal: q.tanggal,
                status: q.status, marketingNama: q.marketingNama,
                garansiTahun: q.garansiTahun, jenisGaransi: q.jenisGaransi,
            });
            if (!c.jasaDigunakan.includes(jasa)) c.jasaDigunakan.push(jasa);

            if (q.status === "deal") {
                const dealDate = (q as any).dealAt instanceof Date ? (q as any).dealAt : null;
                if (dealDate && (!c.lastServiceDate || dealDate > c.lastServiceDate)) {
                    c.lastServiceDate = dealDate;
                }
                const warrantyMonths = warrantyToTotalMonths(q.garansiNilai ?? q.garansiTahun ?? 0, q.garansiUnit ?? "tahun");
                if (warrantyMonths > 0 && dealDate && !Number.isNaN(dealDate.getTime())) {
                    const expiredAt = addCalendarMonths(dealDate, warrantyMonths);
                    const daysRemaining = Math.ceil((expiredAt.getTime() - now.getTime()) / 86400000);
                    const w: WarrantyInfo = {
                        quotationId: q.id, noSurat: q.noSurat,
                        garansiTahun: warrantyMonths / 12, garansiBulan: warrantyMonths, jenisGaransi: q.jenisGaransi || (q.kategori === "AR" ? "Anti Rayap" : "Garansi Layanan"),
                        dealAt: dealDate, expiredAt,
                        isActive: daysRemaining > 0, daysRemaining: Math.max(0, daysRemaining),
                    };
                    c.warranties.push(w);
                    if (w.isActive && (!c.activeWarranty || w.expiredAt > c.activeWarranty.expiredAt)) {
                        c.activeWarranty = w;
                    }
                }
            }

            if (!c.address && q.kepadaAlamatLines?.[0]) {
                c.address = q.kepadaAlamatLines[0];
                c.addressFull = q.kepadaAlamatLines;
            }
            if (!c.up && q.kepadaUp) c.up = q.kepadaUp;
            if (!c.wa && q.kepadaWa) c.wa = q.kepadaWa;
            // Re-compute wilayah if we now have better address
            if (c.wilayah === "Tidak Diketahui" && c.address) c.wilayah = extractWilayah(c.address);
        });

        fieldProjects.forEach((p: any) => {
            const cName = String(p.client_name || p.project_name || "").trim();
            if (!cName) return;
            const key = identity.key(projectSite(p));
            const isTermite = p.service_type === "TERMITE_CONTROL";
            const svcLabel = isTermite ? "Anti Rayap" : "Pest Control";
            const reportRows = Array.isArray(p.work_reports) ? p.work_reports : p.work_reports ? [p.work_reports] : [];
            const matchingReports = reportRows.map((r: any) => ({
                id: r.id, status: r.status, checkInAt: r.check_in_at, checkOutAt: r.check_out_at,
                serviceType: p.service_type,
                executorName: "Tim Teknisi Lapangan", customerPhone: "", customerName: undefined,
            }));
            const executorLabel = matchingReports[0]?.executorName || "Tim Teknisi Lapangan";
            const customerPhone = matchingReports.find(r => r.customerPhone)?.customerPhone || "";
            const picName = matchingReports.find(r => r.customerName)?.customerName || undefined;
            const visitDate = p.work_date ? new Date(p.work_date) : p.created_at ? new Date(p.created_at) : new Date();
            const warrantyMonths = Number(p.warranty_months || 0);
            const warrantyYears = warrantyMonths / 12;

            let warrantyObj: WarrantyInfo | null = null;
            if (warrantyYears > 0 && matchingReports.some((r: any) => ["COMPLETED", "REVIEWED"].includes(r.status))) {
                const expiredAt = addCalendarMonths(visitDate, warrantyMonths);
                const daysRemaining = Math.ceil((expiredAt.getTime() - now.getTime()) / 86400000);
                warrantyObj = {
                    quotationId: String(p.id),
                    noSurat: `LKP-${String(p.id).slice(0, 6).toUpperCase()}`,
                    garansiTahun: warrantyYears,
                    garansiBulan: warrantyMonths,
                    jenisGaransi: isTermite ? "Garansi Anti Rayap" : "Garansi Layanan",
                    dealAt: visitDate,
                    expiredAt,
                    isActive: daysRemaining > 0,
                    daysRemaining: Math.max(0, daysRemaining),
                };
            }

            const serviceEntries: ServiceRecord[] = matchingReports.length > 0
                ? matchingReports.map((rep, idx) => ({
                    source: "project", noSurat: `LKP-${String(rep.id || p.id).slice(0, 6).toUpperCase()}-${idx + 1}`,
                    reportId: typeof rep.id === "string" && rep.id.trim() ? rep.id : undefined,
                    reportStatus: rep.status, checkOutAt: typeof rep.checkOutAt === "string" ? rep.checkOutAt : null,
                    kategori: rep.serviceType === "TERMITE_CONTROL" ? "AR" : "PCO",
                    jenisLayanan: rep.serviceType === "TERMITE_CONTROL" ? "Anti Rayap" : "Pest Control",
                    tanggal: rep.checkInAt ? new Date(rep.checkInAt) : visitDate,
                    status: customerWorkStatus(rep.status),
                    marketingNama: rep.executorName || executorLabel,
                    garansiTahun: warrantyYears > 0 ? warrantyYears : undefined,
                    jenisGaransi: isTermite ? "Anti Rayap" : undefined,
                }))
                : [{
                    source: "project", noSurat: `LKP-${String(p.id).slice(0, 6).toUpperCase()}`,
                    kategori: isTermite ? "AR" : "PCO",
                    jenisLayanan: svcLabel,
                    tanggal: visitDate,
                    status: "unknown",
                    marketingNama: executorLabel,
                    garansiTahun: warrantyYears > 0 ? warrantyYears : undefined,
                    jenisGaransi: isTermite ? "Anti Rayap" : undefined,
                }];

            const uniqueServiceEntries = mergeCustomerServices([], serviceEntries);

            if (!map.has(key)) {
                const addr = String(p.address || "").trim();

                map.set(key, {
                    id: key,
                    name: cName,
                    address: addr,
                    addressFull: addr ? [addr] : [],
                    up: picName,
                    wa: customerPhone,
                    wilayah: extractWilayah(addr),
                    ...optionalCustomerPin(p.latitude,p.longitude),
                    legacyAmbiguous: identity.isAmbiguous(cName),
                    services: uniqueServiceEntries,
                    totalQuotations: uniqueServiceEntries.length,
                    totalDeal: countCompletedCustomerVisits(uniqueServiceEntries),
                    lastServiceDate: uniqueServiceEntries[0]?.tanggal ?? visitDate,
                    jasaDigunakan: [svcLabel],
                    warranties: warrantyObj ? [warrantyObj] : [],
                    activeWarranty: warrantyObj && warrantyObj.isActive ? warrantyObj : null,
                    checklists: [],
                    needsAdminDetails: !picName && !customerPhone,
                });
            } else {
                const existing = map.get(key)!;
                if (!hasCustomerPin(existing) && readCustomerPin(p.latitude,p.longitude)) Object.assign(existing,optionalCustomerPin(p.latitude,p.longitude));
                if (!existing.up && picName) existing.up = picName;
                if (!existing.wa && customerPhone) existing.wa = customerPhone;
                if (!existing.jasaDigunakan.includes(svcLabel)) existing.jasaDigunakan.push(svcLabel);
                existing.services = mergeCustomerServices(existing.services, uniqueServiceEntries);
                existing.totalDeal = countCompletedCustomerVisits(existing.services);
                existing.totalQuotations = existing.services.length;
                if (warrantyObj && existing.warranties.length === 0) {
                    existing.warranties.push(warrantyObj);
                    if (warrantyObj.isActive) existing.activeWarranty = warrantyObj;
                }
            }
        });

        const aliasToAnchor = new Map<string,string>();
        if (directoryActive && user && scheduleDataScope === `${user.uid}:${user.companyId}`) {
            for (const profile of directoryProfiles.filter(p=>p.company_id===user.companyId)) {
                const aliases=directoryAliases(profile);
                const candidates=groupDirectoryAliases(map,profile);
                const matches=candidates.filter(([,c])=>canLinkDirectoryHistory(profile.address,c.addressFull.filter(Boolean).join(', ')));
                const conflict=aliases.some(key=>identity.ambiguousNames.has(key)) || matches.length!==candidates.length;
                for(const [,c] of candidates) if(!matches.some(([,m])=>m===c)) { c.legacyAmbiguous=true; c.historyNeedsReconciliation=true; }
                const masterKey=directoryCustomerViewKey(profile.id);
                const historical=matches.map(([,c])=>c);
                const services=historical.reduce<ServiceRecord[]>((all,c)=>mergeCustomerServices(all,c.services),[]);
                const warranties=[...new Map(historical.flatMap(c=>c.warranties).map(w=>[w.quotationId,w])).values()];
                const dates=historical.map(c=>c.lastServiceDate).filter((d):d is Date=>d!==null);
                for(const [key] of matches) map.delete(key);
                for(const key of aliases) {
                    if (!identity.ambiguousNames.has(key) && (!map.has(key))) aliasToAnchor.set(key,masterKey);
                }
                map.set(masterKey,{
                    id:masterKey,name:profile.name,address:profile.address,addressFull:[profile.address],up:profile.pic_name,wa:profile.phone,
                    wilayah:extractWilayah(profile.address),...optionalCustomerPin(profile.latitude,profile.longitude),historyNeedsReconciliation:conflict,
                    services,totalQuotations:services.length,totalDeal:countCompletedCustomerVisits(services),
                    lastServiceDate:dates.sort((a,b)=>b.getTime()-a.getTime())[0]??null,
                    jasaDigunakan:[...new Set([...historical.flatMap(c=>c.jasaDigunakan),profile.category==='AR'?'Anti Rayap':'Pest Control'])],
                    warranties,activeWarranty:warranties.filter(w=>w.isActive).sort((a,b)=>b.expiredAt.getTime()-a.expiredAt.getTime())[0]??null,
                    checklists:[],directoryProfile:profile,
                });
            }
        }
        checklists.forEach(cl => {
            const c = map.get(aliasToAnchor.get(cl.customerId) ?? cl.customerId);
            if (c) c.checklists.push(cl);
        });

        return map;
    }, [quotations, fieldProjects, checklists, directoryActive, directoryProfiles, scheduleDataScope, user]);

    const activeDirectoryCustomers=useMemo(()=>Array.from(customerMap.values()).filter(c=>!c.directoryProfile?.archived_at),[customerMap]);
    const archivedDirectoryCustomers=useMemo(()=>Array.from(customerMap.values()).filter(c=>Boolean(c.directoryProfile?.archived_at)),[customerMap]);
    const scopeCustomers=directoryActive&&showArchived?archivedDirectoryCustomers:activeDirectoryCustomers;
    const missingPinCustomers = useMemo(() => scopeCustomers.filter(c => !hasCustomerPin(c)), [scopeCustomers]);

    const customers = useMemo(() => {
        let result = [...scopeCustomers];
        if (serviceFilter === "AR") {
            result = result.filter(c =>
                c.services.some(s => s.kategori === "AR") ||
                c.jasaDigunakan.some(j => j.toLowerCase().includes("rayap"))
            );
        } else if (serviceFilter === "PCO") {
            result = result.filter(c =>
                c.services.some(s => s.kategori === "PCO") ||
                c.jasaDigunakan.some(j => !j.toLowerCase().includes("rayap"))
            );
        }
        if (filterWarranty) result = result.filter(c => c.activeWarranty?.isActive);
        if (onlyMissingPin) result = result.filter(c => !hasCustomerPin(c));
        const s = debouncedSearch.trim().toLowerCase();
        if (s) result = result.filter(c =>
            c.name.toLowerCase().includes(s) || (c.directoryProfile?.aliases.some(a=>a.replace(/_/g," ").includes(s))??false) ||
            c.address.toLowerCase().includes(s) ||
            c.wilayah.toLowerCase().includes(s) ||
            c.jasaDigunakan.some(j => j.toLowerCase().includes(s))
        );
        result.sort((a, b) =>
            sortBy === "name" ? a.name.localeCompare(b.name)
            : sortBy === "deal" ? b.totalDeal - a.totalDeal
            : sortBy === "area" ? a.wilayah.localeCompare(b.wilayah)
            : (b.services[0]?.tanggal?.getTime() ?? 0) - (a.services[0]?.tanggal?.getTime() ?? 0)
        );
        return result;
    }, [scopeCustomers, serviceFilter, filterWarranty, onlyMissingPin, debouncedSearch, sortBy]);
    const pagedCustomers = useMemo(
        () => customers.slice((page - 1) * pageSize, page * pageSize),
        [customers, page, pageSize],
    );
    const customerTotalPages = Math.max(1, Math.ceil(customers.length / pageSize));
    useEffect(() => {
        if (page > customerTotalPages) setPage(customerTotalPages);
    }, [page, customerTotalPages]);

    const { totalCustomers, activeWarranties, expiringWarranties, arCustomerCount, pcoCustomerCount, pinnedCustomerCount } = useMemo(() => {
        const allCustomers = scopeCustomers;
        return {
            totalCustomers: allCustomers.length,
            activeWarranties: allCustomers.filter(c => c.activeWarranty?.isActive).length,
            expiringWarranties: allCustomers.filter(c => c.activeWarranty?.isActive && c.activeWarranty.daysRemaining <= 90).length,
            arCustomerCount: allCustomers.filter(c =>
                c.services.some(s => s.kategori === "AR") ||
                c.jasaDigunakan.some(j => j.toLowerCase().includes("rayap"))
            ).length,
            pcoCustomerCount: allCustomers.filter(c =>
                c.services.some(s => s.kategori === "PCO") ||
                c.jasaDigunakan.some(j => !j.toLowerCase().includes("rayap"))
            ).length,
            pinnedCustomerCount: allCustomers.filter(hasCustomerPin).length,
        };
    }, [scopeCustomers]);
    const filtersActive=Boolean(debouncedSearch.trim()||serviceFilter!=='ALL'||filterWarranty||onlyMissingPin);
    const listState=customerListState({ready:directoryDataReady,error:projectLoadError,filtersActive,archived:directoryActive&&showArchived,count:customers.length});

    return (
        <div ref={customerPageRef} className="fw-customers-page space-y-5 min-w-0" aria-busy={loading}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                        Data Pelanggan
                    </h1>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Kelola daftar pelanggan, titik koordinat lokasi, dan masa berlaku garansi layanan.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {hubTab==="master"&&user?.role !== "MARKETING" && (
                        <button
                            type="button"
                            onClick={() => openCustomerEditor()} disabled={!directoryDataReady}
                            className="h-9 px-3.5 text-xs font-semibold bg-[var(--accent)] text-white rounded-lg hover:bg-[var(--accent-hover)] transition-colors cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Tambah Pelanggan
                        </button>
                    )}
                    {hubTab==="master"&&<button
                        type="button" disabled={!directoryDataReady||customers.length===0}
                        onClick={() => {
                            const rows = customers.map((c, idx) => ({
                                No_Urut: idx + 1,
                                Nama_Pelanggan: c.name,
                                Wilayah: c.wilayah,
                                Alamat: c.address,
                                PIC: c.up || "-",
                                WhatsApp: c.wa || "-",
                                Total_Kunjungan: c.totalDeal,
                                Layanan: c.jasaDigunakan.join(", ") || "-",
                                Status_Garansi: c.activeWarranty?.isActive ? `Aktif (${c.activeWarranty.daysRemaining} hari)` : "Tidak Ada",
                                Koordinat: hasCustomerPin(c) ? `${c.latitude}, ${c.longitude}` : "Belum Ada Pin",
                            }));
                            const ws = XLSX.utils.json_to_sheet(rows);
                            const wb = XLSX.utils.book_new();
                            XLSX.utils.book_append_sheet(wb, ws, "Data_Pelanggan");
                            XLSX.writeFile(wb, "Daftar_Pelanggan_Guci_Emas.xlsx");
                        }}
                        className="h-9 px-3 text-xs font-semibold bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg hover:bg-[var(--bg-tertiary)] transition-colors cursor-pointer"
                    >
                        Unduh Excel ({directoryDataReady?customers.length:'—'})
                    </button>}
                    {hubTab==="master"&&!directoryActive && <><button
                        type="button"
                        onClick={downloadTemplate}
                        className="h-9 px-3 text-xs font-semibold bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg hover:bg-[var(--bg-tertiary)] transition-colors cursor-pointer"
                    >
                        Contoh Format Excel
                    </button>
                    <label className="inline-flex items-center h-9 px-3 text-xs font-semibold bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg hover:bg-[var(--bg-tertiary)] cursor-pointer transition-colors">
                        Impor Excel
                        <input type="file" accept=".xlsx, .xls, .csv" className="hidden" onChange={handleFileSelect} />
                    </label></>}
                </div>
            </div>

            {/* ── Sub-Tab Navigasi Pelanggan (2 Tab Fokus & Tidak Membingungkan) ── */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-card)] p-1.5 rounded-xl border border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center gap-1.5">
                    {([
                        { id: "master", label: `Daftar & Lokasi Pelanggan (${directoryDataReady?activeDirectoryCustomers.length:'—'})` },
                        { id: "garansi", label: "Jadwal Kontrol & Garansi" },
                    ] as const).map(t => (
                        <button
                            key={t.id}
                            type="button"
                            aria-pressed={hubTab===t.id} onClick={() => setHubTab(t.id)}
                            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                hubTab === t.id
                                    ? "bg-[var(--accent)] text-white shadow-2xs"
                                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                {hubTab === "garansi" && (
                    <button
                        type="button"
                        onClick={() => setShowReminderSettings(v => !v)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            showReminderSettings
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                    >
                        Pengaturan Pengingat ({contractReminderEnabled ? `Aktif: H-${reminderDays2} & H-${reminderDays1}` : "Nonaktif"})
                    </button>
                )}
            </div>

            {hubTab === "garansi" && (
                <div className="space-y-4">
                    {showReminderSettings && (
                        <div className="clean-card p-4 sm:p-5 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                                        Pengingat Kontrol dan Garansi
                                    </h3>
                                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                                        Tampilkan pengingat otomatis sebelum jadwal kunjungan berkala Pest Control atau masa garansi Anti Rayap berakhir.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setContractReminderEnabled(v => !v)}
                                    className={`self-start sm:self-auto px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                                        contractReminderEnabled ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                                    }`}
                                >
                                    {contractReminderEnabled ? "Status: Aktif" : "Status: Nonaktif"}
                                </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                                    <label className="block text-xs font-bold text-[var(--text-primary)]">Pengingat Pertama</label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            value={reminderDays2}
                                            onChange={e => setReminderDays2(Number(e.target.value))}
                                            className="w-20 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-sm font-mono font-bold"
                                        />
                                        <span className="text-xs text-[var(--text-secondary)]">hari sebelum jadwal berakhir</span>
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                                    <label className="block text-xs font-bold text-[var(--text-primary)]">Pengingat Kedua (Mendesak)</label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            value={reminderDays1}
                                            onChange={e => setReminderDays1(Number(e.target.value))}
                                            className="w-20 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-sm font-mono font-bold"
                                        />
                                        <span className="text-xs text-[var(--text-secondary)]">hari sebelum jadwal berakhir</span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-3">
                                {reminderSaved && (
                                    <span className="text-xs font-bold text-emerald-600">Pengaturan pengingat kontrol tersimpan.</span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setReminderSaved(true);
                                        setTimeout(() => setReminderSaved(false), 2500);
                                    }}
                                    className="px-4 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-bold cursor-pointer"
                                >
                                    Simpan Pengaturan
                                </button>
                            </div>
                        </div>
                    )}

                    <KontrolRayapPage />
                </div>
            )}

            {hubTab === "master" && (
            <>

            {directoryActive && <div className="flex flex-wrap items-center gap-2">
                <button type="button" aria-pressed={!showArchived} onClick={()=>{setShowArchived(false);setPage(1);setExpandedId(null);}} className={`min-h-9 rounded-lg border px-3 text-sm font-semibold ${!showArchived?'bg-[var(--accent)] text-white':'bg-[var(--bg-card)] text-[var(--text-primary)]'}`}>Aktif ({directoryDataReady?activeDirectoryCustomers.length:'—'})</button>
                <button type="button" aria-pressed={showArchived} onClick={()=>{setShowArchived(true);setPage(1);setExpandedId(null);}} className={`min-h-9 rounded-lg border px-3 text-sm font-semibold ${showArchived?'bg-[var(--accent)] text-white':'bg-[var(--bg-card)] text-[var(--text-primary)]'}`}>Arsip ({directoryDataReady?archivedDirectoryCustomers.length:'—'})</button>
                <span className="text-xs text-[var(--text-secondary)]">Pelanggan dari penawaran dan proyek tetap terbaca. Pelanggan master dapat dikelola dan diarsipkan.</span>
            </div>}
            {/* Ringkasan menghitung seluruh data pada lingkup aktif/arsip sebelum filter. */}
            <p className="text-xs text-[var(--text-secondary)]">{directoryActive&&showArchived?'Ringkasan arsip (sebelum filter)':'Ringkasan pelanggan aktif (sebelum filter)'}</p>
            {!directoryDataReady?<div role="status" className="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label={projectLoadError?'Ringkasan tidak tersedia':'Ringkasan sedang dimuat'}>
                {['Pelanggan & lokasi','Cakupan layanan','Garansi & kontrol'].map(label=><div key={label} className="clean-card min-h-28 p-4 border border-[var(--border-subtle)]"><p className="text-xs font-semibold text-[var(--text-secondary)]">{label}</p><p className="mt-3 text-sm text-[var(--text-secondary)]">{projectLoadError?'Tidak tersedia':'Memuat…'}</p></div>)}
            </div>:<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="clean-card bg-[var(--bg-card)] border border-[var(--border-subtle)] border-l-4 border-l-sky-500 rounded-xl p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Total Pelanggan &amp; Lokasi
                        </span>
                        <span className="px-2 py-0.5 rounded-md fw-customer-tone-info border text-[10px] font-semibold">
                            {pinnedCustomerCount}/{totalCustomers} Pin GPS
                        </span>
                    </div>
                    <p className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-1">{totalCustomers}</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {totalCustomers===0?'Belum ada lokasi pada lingkup ini':missingPinCustomers.length === 0
                            ? "Seluruh lokasi pada lingkup ini sudah memiliki koordinat GPS"
                            : `${missingPinCustomers.length} pelanggan belum memiliki titik GPS`}
                    </p>
                </div>

                <div className="clean-card bg-[var(--bg-card)] border border-[var(--border-subtle)] border-l-4 border-l-amber-500 rounded-xl p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Cakupan Layanan
                        </span>
                        <div className="flex items-center gap-1">
                            <span className="px-2 py-0.5 rounded-md fw-customer-tone-warn border text-[10px] font-semibold">
                                {arCustomerCount} Anti Rayap
                            </span>
                            <span className="px-2 py-0.5 rounded-md fw-customer-tone-info border text-[10px] font-semibold">
                                {pcoCustomerCount} Pest Control
                            </span>
                        </div>
                    </div>
                    <p className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-1">
                        {arCustomerCount + pcoCustomerCount}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Kategori layanan pada profil dan riwayat
                    </p>
                </div>

                <div className="clean-card bg-[var(--bg-card)] border border-[var(--border-subtle)] border-l-4 border-l-emerald-500 rounded-xl p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Garansi &amp; Kontrol
                        </span>
                        <span className="px-2 py-0.5 rounded-md fw-customer-tone-success border text-[10px] font-semibold">
                            {activeWarranties>0?"Terpantau":"Belum ada"}
                        </span>
                    </div>
                    <p className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-1">{activeWarranties}</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {activeWarranties===0?'Tidak ada garansi aktif pada lingkup ini':expiringWarranties > 0 ? `${expiringWarranties} mendekati jadwal kontrol` : "Masa garansi berjalan normal"}
                    </p>
                </div>
            </div>}

            {directoryDataReady && expiringWarranties > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
                    <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                    <div>
                        <p className="text-sm font-bold text-amber-800">Garansi akan segera habis</p>
                        <p className="text-xs text-amber-700 mt-0.5">
                            {expiringWarranties} pelanggan memiliki garansi yang akan habis dalam 90 hari.
                        </p>
                    </div>
                </div>
            )}

            {/* ── Search bar — full width ── */}
            <div className="flex items-center gap-2 w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-100 focus-within:border-emerald-400 transition-all">
                <Search size={16} className="text-slate-400 shrink-0" />
                <input
                    className="flex-1 text-sm bg-transparent outline-none text-slate-800 placeholder:text-slate-400"
                    aria-label="Cari pelanggan" placeholder="Cari nama pelanggan, alamat lokasi, wilayah, atau layanan..."
                    value={searchQ}
                    onChange={e => { setSearchQ(e.target.value); setPage(1); }}
                    autoComplete="off"
                />
                {searchQ && (
                    <button type="button" aria-label="Hapus pencarian" onClick={() => { setSearchQ(""); setPage(1); }} className="min-h-10 min-w-10 grid place-items-center text-slate-400 hover:text-slate-600 shrink-0 rounded">
                        <X size={14} />
                    </button>
                )}
            </div>

            {/* ── Filter chips row dengan Aksen Layanan (Warm Amber untuk Anti Rayap, Calm Sky untuk Pest Control) ── */}
            <div className="flex items-center gap-2 flex-wrap">
                <button
                    type="button"
                    aria-pressed={serviceFilter==="ALL"} onClick={() => { setServiceFilter("ALL"); setPage(1); }}
                    className={`min-h-10 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        serviceFilter === "ALL"
                            ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                >
                    Semua Layanan ({directoryDataReady?totalCustomers:'—'})
                </button>

                <button
                    type="button"
                    aria-pressed={serviceFilter==="AR"} onClick={() => { setServiceFilter(v => v === "AR" ? "ALL" : "AR"); setPage(1); }}
                    className={`min-h-10 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        serviceFilter === "AR"
                            ? "fw-customer-selected-warn"
                            : "fw-customer-tone-warn hover:brightness-95"
                    }`}
                >
                    Anti Rayap ({directoryDataReady?arCustomerCount:'—'})
                </button>

                <button
                    type="button"
                    aria-pressed={serviceFilter==="PCO"} onClick={() => { setServiceFilter(v => v === "PCO" ? "ALL" : "PCO"); setPage(1); }}
                    className={`min-h-10 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        serviceFilter === "PCO"
                            ? "fw-customer-selected-info"
                            : "fw-customer-tone-info hover:brightness-95"
                    }`}
                >
                    Pest Control ({directoryDataReady?pcoCustomerCount:'—'})
                </button>

                <span className="h-4 w-px bg-slate-200 mx-0.5 hidden sm:inline-block" />

                <button
                    type="button" aria-pressed={filterWarranty} onClick={() => { setFilterWarranty(v => !v); setPage(1); }}
                    className={`min-h-10 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        filterWarranty
                            ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}>
                    Bergaransi ({directoryDataReady?activeWarranties:'—'})
                </button>

                {(missingPinCustomers.length > 0 || onlyMissingPin) && (
                    <button
                        type="button" aria-pressed={onlyMissingPin} onClick={() => { setOnlyMissingPin(v => !v); setPage(1); }}
                        className={`min-h-10 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            onlyMissingPin
                                ? "fw-customer-selected-warn"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}>
                        Belum Ada Pin GPS ({directoryDataReady?missingPinCustomers.length:'—'})
                    </button>
                )}

                <select
                    aria-label="Urutkan pelanggan" value={sortBy}
                    onChange={e => { setSortBy(e.target.value as typeof sortBy); setPage(1); }}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-100">
                    <option value="date">Terbaru</option>
                    <option value="deal">Terbanyak Kunjungan</option>
                    <option value="name">Nama A-Z</option>
                    <option value="area">Per Wilayah</option>
                </select>

                <button
                    onClick={load}
                    disabled={loading}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-200 bg-white text-slate-600 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer">
                    {loading ? "Memuat..." : "Muat Ulang"}
                </button>

                {(searchQ || serviceFilter !== "ALL" || filterWarranty || onlyMissingPin) && (
                    <button
                        onClick={() => { setSearchQ(""); setServiceFilter("ALL"); setFilterWarranty(false); setOnlyMissingPin(false); setPage(1); }}
                        className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg border border-slate-200 transition-colors cursor-pointer">
                        Atur Ulang Filter
                    </button>
                )}

                {/* View Mode Toggle: Card View vs Table View */}
                <div className="ml-auto flex flex-wrap items-center gap-2" role="group" aria-label="Tampilan daftar pelanggan">
                    <button
                        type="button"
                        aria-pressed={customerViewMode==="card"} onClick={() => setCustomerViewMode("card")}
                        className={`min-h-11 px-3 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            customerViewMode === "card"
                                ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                                : "bg-white text-slate-600 border-slate-200"
                        }`}
                    >
                        Kartu Ringkas
                    </button>
                    <button
                        type="button"
                        aria-pressed={customerViewMode==="table"} disabled={!tableAvailable} title={!tableAvailable?"Tabel tersedia saat area daftar cukup lebar":undefined} onClick={() => setCustomerViewMode("table")}
                        className={`min-h-11 px-3 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            customerViewMode === "table"
                                ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                                : "bg-white text-slate-600 border-slate-200"
                        }`}
                    >
                        Tampilan Tabel
                    </button>
                    <span className="text-xs text-slate-400 font-medium ml-1">
                        {directoryDataReady ? `${customers.length} pelanggan` : '— pelanggan'}
                    </span>
                    {!tableAvailable&&<span className="text-xs text-[var(--text-secondary)]">Kartu digunakan saat ruang daftar sempit.</span>}
                </div>
            </div>

            {listState==='loading' ? (
                <div role="status" className="flex items-center justify-center py-16 text-[var(--text-secondary)]">
                    <Loader2 size={24} className="animate-spin mr-2" /> Memuat data pelanggan...
                </div>
            ) : listState==='error' ? (
                <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <p>{projectLoadError}</p>
                    <button type="button" onClick={load} className="shrink-0 rounded-lg border border-amber-300 px-3 py-2 font-semibold">Muat Ulang</button>
                </div>
            ) : listState!=='results' ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400 text-center">
                    <p className="font-medium text-slate-500">
                        {listState==='filtered-empty'?"Pelanggan tidak ditemukan":listState==='archived-empty'?"Belum ada pelanggan di arsip":"Belum ada data pelanggan"}
                    </p>
                    <p className="text-sm mt-1">
                        {listState==='filtered-empty'?"Coba ubah kata kunci pencarian atau filter.":listState==='archived-empty'?"Pelanggan yang diarsipkan akan muncul di sini.":directoryActive?"Tambahkan pelanggan secara langsung dari master Fieldwork.":"Tambahkan pelanggan baru atau impor dari Excel untuk lokasi pelaporan kerja."}
                    </p>
                </div>
            ) : (
                <div className="space-y-3 result-enter" key={page}>
                    <div className="fw-customer-list">
                        {customerViewMode === "table" && <div className="fw-customer-list-table clean-card overflow-hidden">
                            <table className="w-full table-fixed text-left text-[13px] border-collapse">
                                <colgroup><col className="w-[29%]"/><col className="w-[17%]"/><col className="w-[12%]"/><col className="w-[14%]"/><col className="w-[28%]"/></colgroup>
                                <thead className="bg-[var(--bg-tertiary)] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                                    <tr>{['Pelanggan & lokasi','PIC / kontak','Kunjungan','Garansi','Aksi'].map(label=><th key={label} scope="col" className="px-3 py-3">{label}</th>)}</tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border-subtle)]">
                                    {pagedCustomers.map((c,idx)=><Fragment key={c.id}>
                                        <tr className="hover:bg-[var(--bg-tertiary)]/50 align-top">
                                            <td className="px-3 py-3 fw-data-cell"><p className="font-semibold">{c.name}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{c.address||'Alamat belum diisi'}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{c.wilayah} · {hasCustomerPin(c)?'Pin tersedia':'Belum ada pin'}</p>{directoryActive&&<span className="inline-block mt-1 text-xs font-medium text-[var(--text-secondary)]">{c.directoryProfile?(c.directoryProfile.archived_at?'Arsip':'Master Fieldwork'):'Penawaran / proyek'}</span>}{(c.legacyAmbiguous||c.historyNeedsReconciliation)&&<p className="mt-1 text-xs font-medium fw-customer-warning-text">Riwayat nama/lokasi perlu direkonsiliasi.</p>}</td>
                                            <td className="px-3 py-3 fw-data-cell"><p>{c.up||'—'}</p><p className="text-xs mt-1 text-[var(--text-secondary)]">{c.wa||'—'}</p></td>
                                            <td className="px-3 py-3 fw-data-cell font-semibold">{c.totalDeal} Kunjungan selesai</td>
                                            <td className="px-3 py-3 fw-data-cell">{c.activeWarranty?.isActive?<span className="text-emerald-700 font-medium">Aktif · {c.activeWarranty.daysRemaining} hari</span>:'—'}</td>
                                            <td className="px-3 py-2"><div className="flex flex-wrap gap-1.5">
                                                <button type="button" aria-expanded={expandedId===c.id} onClick={()=>setExpandedId(prev=>prev===c.id?null:c.id)} className="min-h-9 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-semibold">{expandedId===c.id?'Tutup':'Detail'}</button>
                                                {!c.directoryProfile?.archived_at&&<><button type="button" disabled={c.legacyAmbiguous} title={c.legacyAmbiguous?'Nama/lokasi perlu direkonsiliasi terlebih dahulu':undefined} onClick={()=>openCustomerEditor(c)} className="min-h-9 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-semibold">Ubah</button><button type="button" onClick={()=>openSchedule(c)} className="min-h-9 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white">Jadwalkan</button></>}
                                                {directoryActive&&c.directoryProfile&&<button type="button" onClick={()=>openArchive(c)} className="min-h-9 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-semibold">{c.directoryProfile.archived_at?'Pulihkan':'Arsipkan'}</button>}
                                            </div></td>
                                        </tr>
                                        {expandedId===c.id&&<tr><td colSpan={5} className="p-2"><CustomerCard customer={c} indexNumber={(page-1)*pageSize+idx+1} expanded onToggle={()=>setExpandedId(null)} onAddChecklist={()=>!c.directoryProfile?.archived_at&&!c.legacyAmbiguous&&setChecklistTarget(c)} onEditProfile={()=>openCustomerEditor(c)} onScheduleTechnician={()=>openSchedule(c)} onArchive={directoryActive&&c.directoryProfile?()=>openArchive(c):undefined}/></td></tr>}
                                    </Fragment>)}
                                </tbody>
                            </table>
                        </div>}
                        <div className={customerViewMode==='table'?'fw-customer-table-fallback space-y-3':'space-y-3'}>
                            {pagedCustomers.map((c,idx)=><CustomerCard key={c.id} customer={c} indexNumber={(page-1)*pageSize+idx+1} expanded={expandedId===c.id}
                                onToggle={()=>setExpandedId(prev=>prev===c.id?null:c.id)} onAddChecklist={()=>!c.directoryProfile?.archived_at&&!c.legacyAmbiguous&&setChecklistTarget(c)} onEditProfile={()=>openCustomerEditor(c)} onScheduleTechnician={()=>openSchedule(c)}
                                onArchive={directoryActive&&c.directoryProfile?()=>openArchive(c):undefined}/>)}
                        </div>
                    </div>

                    {/* ── Bar Pagination Lengkap & Nyaman ── */}
                    <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                        <div className="flex items-center gap-3 flex-wrap text-xs text-[var(--text-secondary)]">
                            <span>
                                Menampilkan{" "}
                                <strong className="font-mono text-[var(--text-primary)]">
                                    {customers.length === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, customers.length)}
                                </strong>{" "}
                                dari <strong className="font-mono text-[var(--text-primary)]">{customers.length}</strong> pelanggan
                            </span>
                            <div className="flex items-center gap-1.5">
                                <span className="text-[var(--text-muted)]">· Tampilkan:</span>
                                <select
                                    aria-label="Jumlah pelanggan per halaman" value={pageSize}
                                    onChange={e => {
                                        setPageSize(Number(e.target.value));
                                        setPage(1);
                                    }}
                                    className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] text-xs font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer"
                                >
                                    <option value={10}>10 / halaman</option>
                                    <option value={20}>20 / halaman</option>
                                    <option value={50}>50 / halaman</option>
                                    <option value={100}>100 / halaman</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex items-center justify-center sm:justify-end gap-1.5">
                            <button
                                type="button"
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                disabled={page <= 1}
                                className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] bg-white hover:bg-[var(--bg-tertiary)] text-xs font-semibold text-[var(--text-secondary)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
                            >
                                Sebelumnya
                            </button>

                            <div className="flex items-center gap-1">
                                {(() => {
                                    const pages: (number | "...")[] = [];
                                    if (customerTotalPages <= 7) {
                                        for (let i = 1; i <= customerTotalPages; i++) pages.push(i);
                                    } else {
                                        pages.push(1);
                                        if (page > 3) pages.push("...");
                                        const start = Math.max(2, page - 1);
                                        const end = Math.min(customerTotalPages - 1, page + 1);
                                        for (let i = start; i <= end; i++) pages.push(i);
                                        if (page < customerTotalPages - 2) pages.push("...");
                                        pages.push(customerTotalPages);
                                    }
                                    return pages.map((pItem, idx) =>
                                        pItem === "..." ? (
                                            <span key={`el-${idx}`} className="px-1.5 text-xs text-slate-400">…</span>
                                        ) : (
                                            <button
                                                key={pItem}
                                                type="button"
                                                onClick={() => setPage(pItem)}
                                                className={`min-w-8 h-8 px-2 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                                                    pItem === page
                                                        ? "bg-[var(--accent)] text-white shadow-2xs"
                                                        : "bg-white border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
                                                }`}
                                            >
                                                {pItem}
                                            </button>
                                        )
                                    );
                                })()}
                            </div>

                            <button
                                type="button"
                                onClick={() => setPage(p => Math.min(customerTotalPages, p + 1))}
                                disabled={page >= customerTotalPages}
                                className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] bg-white hover:bg-[var(--bg-tertiary)] text-xs font-semibold text-[var(--text-secondary)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
                            >
                                Berikutnya
                            </button>
                        </div>
                    </div>
                </div>
            )}

            </>
            )}

            {checklistTarget && (
                <ChecklistModal customer={checklistTarget}
                    onClose={() => setChecklistTarget(null)}
                    onSaved={entry => {
                        setChecklists(prev => [...prev, { ...entry, customerId: checklistTarget.id }]);
                        setChecklistTarget(null);
                    }} />
            )}

            {!directoryActive && showAddManualModal && user?.companyId && (
                <ManualCustomerModal
                    companyId={user.companyId}
                    marketingUid={user.uid}
                    marketingNama={user.name}
                    onClose={() => setShowAddManualModal(false)}
                    onSaved={() => {
                        load();
                    }}
                />
            )}

            {!directoryActive && editCustomerTarget && user?.companyId && (
                <EditCustomerProfileModal
                    customer={editCustomerTarget}
                    companyId={user.companyId}
                    onClose={() => setEditCustomerTarget(null)}
                    onSaved={() => {
                        load();
                    }}
                />
            )}

            {directoryActive && directoryEditor && user?.uid===directoryEditor.actorId && user?.companyId===directoryEditor.companyId && (
                <CustomerDirectoryModal target={directoryEditor.target} scope={directoryEditor} onClose={closeDirectoryEditor} onSaved={()=>{setPage(1);setShowArchived(false);}}/>
            )}
            {directoryActive && archiveTarget && user?.uid===archiveTarget.actorId && user?.companyId===archiveTarget.companyId && (
                <CustomerArchiveModal profile={archiveTarget.profile} scope={archiveTarget} onClose={closeArchive} onSaved={()=>{setPage(1);setExpandedId(null);}}/>
            )}
            {scheduleTarget && user?.uid === scheduleTarget.actorId && user?.companyId === scheduleTarget.companyId && (
                <ScheduleToTechnicianModal
                    customer={scheduleTarget.customer}
                    customerCompanyId={scheduleTarget.companyId}
                    customerActorId={scheduleTarget.actorId}
                    onClose={() => setScheduleTarget(null)}
                    onScheduled={() => {
                        load();
                        onTaskScheduled?.();
                    }}
                />
            )}

            {!directoryActive && importPreviewRows && (
                <BulkImportPreviewModal
                    rows={importPreviewRows}
                    existingNames={new Set(Array.from(customerMap.values()).map(c=>customerNameKey(c.name)))}
                    onConfirm={handleConfirmImport}
                    onClose={() => setImportPreviewRows(null)}
                    importing={isImporting}
                    progress={importProgress}
                />
            )}
        </div>
    );
}
