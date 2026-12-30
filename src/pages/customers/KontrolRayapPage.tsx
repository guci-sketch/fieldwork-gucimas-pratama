import React, { useState, useEffect, useMemo, useRef } from "react";
import { controlAlert, type WarrantyAlertLevel } from "./controlSchedule";
import { addCalendarMonths, eligibleWarrantyProjects, eligibleWarrantyQuotations, validCalendarDate, type WarrantyProject } from "./monitoringData";
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { Pagination } from '@/shared/ui/Pagination';
import {
    Users, ShieldCheck, RefreshCw, Search, MessageCircle,
    CalendarClock, AlertTriangle, CheckCircle2, BellRing, CalendarCheck, X, Wrench,
} from "lucide-react";
import { useAuthStore } from '@/app/store/authStore';
import { getQuotations } from '@/shared/api/quotationService';
import { supabase } from '@/shared/lib/supabase';
import { warrantyToTotalMonths, formatWarrantyDurationText } from '@/shared/lib/warrantyPricingEngine';
import { PageHeader } from '@/shared/ui/PageHeader';
import type { Quotation } from '@/entities/types';

export type { WarrantyAlertLevel } from "./controlSchedule";
const KONTROL_PAGE_SIZE = 10;

interface KontrolRow {
    id: string;
    source: "quotation" | "project";
    noSurat: string;
    nama: string;
    telp: string;
    alamat: string;
    startDate: string;
    expiry: string;
    nextControlDate: string;
    daysToExpiry: number;
    daysToControl: number;
    garansiLabel: string;
    nextControlLabel: string;
    alertLevel: WarrantyAlertLevel;
    status: "Terlewat / Habis" | "Akan Habis / Segera Kontrol" | "Garansi & Kontrol Aman";
    lastHandledNote?: string;
}

export function KontrolRayapPage() {
    const { user, activeCompanyId } = useAuthStore();
    const companyId = (user?.role === "MASTER_SUPER_ADMIN" || user?.role === "SUPERADMIN")
        ? (activeCompanyId || user?.companyId)
        : user?.companyId;

    // A tenant/actor change remounts the entire list and any open detail form.
    return <KontrolRayapContent key={JSON.stringify([user?.uid, companyId])} companyId={companyId} />;
}

function KontrolRayapContent({ companyId }: { companyId: string | undefined | null }) {
    const { user } = useAuthStore();
    const requestVersion = useRef(0);
    const [rows, setRows] = useState<KontrolRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [handlerError, setHandlerError] = useState("");
    const [searchQ, setSearchQ] = useState("");
    const [page, setPage] = useState(1);
    const debouncedSearch = useDebouncedValue(searchQ, 300);
    const [statusFilter, setStatusFilter] = useState<"all" | "overdue" | "expiring" | "safe">("all");
    const [handlerTarget, setHandlerTarget] = useState<KontrolRow | null>(null);
    const [nextDateInput, setNextDateInput] = useState("");
    const [handlerNote, setHandlerNote] = useState("");
    const [savingHandler, setSavingHandler] = useState(false);

    const load = async () => {
        const currentRequest = ++requestVersion.current;
        if (!companyId) { setRows([]); setLoading(false); setLoadError("Perusahaan belum dipilih."); return; }
        setLoading(true);
        setLoadError("");
        try {
            const quos = await getQuotations({ companyId });
            // Explicit pagination prevents a silently incomplete monitor at the API row limit.
            const projects: WarrantyProject[] = [];
            const records: { payload: unknown; created_at: string }[] = [];
            const PAGE_SIZE = 1000;
            const MAX_PAGES = 10;
            for (let page = 0; page < MAX_PAGES; page++) {
                const { data, error } = await supabase.from("projects")
                    .select("id, quotation_id, client_name, project_name, address, service_type, warranty_months, work_date, created_at, work_reports(status)")
                    .eq("company_id", companyId)
                    .order("created_at", { ascending: false }).order("id", { ascending: false })
                    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
                if (error) throw error;
                projects.push(...((data || []) as WarrantyProject[]));
                if ((data || []).length < PAGE_SIZE) break;
                if (page === MAX_PAGES - 1) throw new Error("Project monitoring limit exceeded");
            }
            for (let page = 0; page < MAX_PAGES; page++) {
                const { data, error } = await supabase.from("customer_checklists")
                    .select("payload, created_at").eq("company_id", companyId)
                    .order("created_at", { ascending: false }).order("id", { ascending: false })
                    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
                if (error) throw error;
                records.push(...(data || []));
                if ((data || []).length < PAGE_SIZE) break;
                if (page === MAX_PAGES - 1) throw new Error("Checklist monitoring limit exceeded");
            }
            const latestControl = new Map<string, { nextControlDate: string; note: string }>();
            for (const record of records || []) {
                const p = record.payload as Record<string, unknown> | null;
                const key = p?.projectId ? `project:${String(p.projectId)}` : p?.quotationId ? `quotation:${String(p.quotationId)}` : "";
                const next = String(p?.nextControlDate || "");
                if (key && validCalendarDate(next) && !latestControl.has(key)) latestControl.set(key, { nextControlDate: next, note: String(p?.note || "") });
            }
            const eligibleQuotes = eligibleWarrantyQuotations(quos);
            {
                const nowMs = Date.now();
                const mapped: KontrolRow[] = eligibleQuotes.map((q: Quotation) => {
                    const gUnit = q.garansiUnit ?? "tahun";
                    const gNilai = q.garansiNilai ?? q.garansiTahun ?? 0;
                    const totalMonths = warrantyToTotalMonths(gNilai, gUnit);
                    const start = new Date(q.dealAt!);
                    const exp = addCalendarMonths(start, totalMonths);
                    const nextCtrl = addCalendarMonths(start, 6);
                    const savedControl = latestControl.get(`quotation:${q.id}`);
                    if (savedControl) {
                        const [year, month, day] = savedControl.nextControlDate.split("-").map(Number);
                        nextCtrl.setHours(12, 0, 0, 0);
                        nextCtrl.setFullYear(year, month - 1, day);
                    }

                    const daysToExpiry = Math.ceil((exp.getTime() - nowMs) / 86400000);
                    const daysToControl = Math.ceil((nextCtrl.getTime() - nowMs) / 86400000);

                    const { alertLevel, status, nextControlLabel: calculatedLabel } = controlAlert(daysToExpiry, daysToControl);
                    const nextControlLabel = savedControl ? calculatedLabel : `Estimasi: ${calculatedLabel}`;

                    return {
                        id: q.id,
                        source: "quotation",
                        noSurat: q.noSurat.replace(/-DRF\//g, "/").replace(/-APR\//g, "/"),
                        nama: q.kepadaNama,
                        telp: q.kepadaWa ?? "",
                        alamat: q.lokasiPekerjaan ?? (q.kepadaAlamatLines ?? []).join(", "),
                        startDate: start.toISOString().slice(0, 10),
                        expiry: exp.toISOString().slice(0, 10),
                        nextControlDate: nextCtrl.toISOString().slice(0, 10),
                        daysToExpiry,
                        daysToControl,
                        garansiLabel: formatWarrantyDurationText(gNilai, gUnit),
                        nextControlLabel,
                        alertLevel,
                        status,
                        lastHandledNote: savedControl?.note,
                    };
                });
                const projectRows: KontrolRow[] = eligibleWarrantyProjects(
                    (projects || []) as WarrantyProject[], new Set(eligibleQuotes.map(q => q.id)),
                ).map(p => {
                    const start = new Date(p.work_date || p.created_at!);
                    const exp = addCalendarMonths(start, Number(p.warranty_months));
                    const nextCtrl = addCalendarMonths(start, 6);
                    const savedControl = latestControl.get(`project:${p.id}`);
                    if (savedControl) {
                        const [year, month, day] = savedControl.nextControlDate.split("-").map(Number);
                        nextCtrl.setHours(12, 0, 0, 0);
                        nextCtrl.setFullYear(year, month - 1, day);
                    }
                    const daysToExpiry = Math.ceil((exp.getTime() - nowMs) / 86400000);
                    const daysToControl = Math.ceil((nextCtrl.getTime() - nowMs) / 86400000);
                    const { alertLevel, status, nextControlLabel: label } = controlAlert(daysToExpiry, daysToControl);
                    return {
                        id: p.id, source: "project", noSurat: `LKP-${p.id.slice(0, 6).toUpperCase()}`,
                        nama: (p.client_name || p.project_name || "").trim(), telp: "", alamat: p.address || "",
                        startDate: start.toISOString().slice(0, 10), expiry: exp.toISOString().slice(0, 10),
                        nextControlDate: nextCtrl.toISOString().slice(0, 10), daysToExpiry, daysToControl,
                        garansiLabel: formatWarrantyDurationText(Number(p.warranty_months), "bulan"),
                        nextControlLabel: savedControl ? label : `Estimasi: ${label}`,
                        alertLevel, status, lastHandledNote: savedControl?.note,
                    };
                });
                if (currentRequest === requestVersion.current) setRows([...mapped, ...projectRows]);
            }
        } catch {
            if (currentRequest === requestVersion.current) {
                setRows([]);
                setLoadError("Data garansi dan kontrol belum dapat dimuat. Periksa koneksi atau akses, lalu coba lagi.");
            }
        } finally {
            if (currentRequest === requestVersion.current) setLoading(false);
        }
    };

    useEffect(() => {
        setRows([]);
        setHandlerTarget(null);
        load();
        return () => { requestVersion.current++; };
    }, [companyId]);

    const { statsOverdue, statsExpiring, statsSafe } = useMemo(() => ({
        statsOverdue: rows.filter(r => r.alertLevel === "overdue").length,
        statsExpiring: rows.filter(r => r.alertLevel === "expiring").length,
        statsSafe: rows.filter(r => r.alertLevel === "safe").length,
    }), [rows]);

    const filtered = useMemo(() => {
        const q = debouncedSearch.trim().toLowerCase();
        return rows.filter(r => {
            if (statusFilter !== "all" && r.alertLevel !== statusFilter) return false;
            if (!q) return true;
            return r.nama.toLowerCase().includes(q) ||
                r.noSurat.toLowerCase().includes(q) ||
                r.alamat.toLowerCase().includes(q);
        });
    }, [rows, statusFilter, debouncedSearch]);
    const pagedRows = useMemo(() => filtered.slice((page - 1) * KONTROL_PAGE_SIZE, page * KONTROL_PAGE_SIZE), [filtered, page]);
    const totalPages = Math.max(1, Math.ceil(filtered.length / KONTROL_PAGE_SIZE));
    useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

    const openHandlerModal = (row: KontrolRow) => {
        const next6Mo = addCalendarMonths(new Date(), 6);
        setHandlerError("");
        setHandlerTarget(row);
        setNextDateInput(next6Mo.toISOString().slice(0, 10));
        setHandlerNote(`Tindak lanjut kontrol untuk ${row.nama}`);
    };

    const handleResolveControl = async () => {
        if (!handlerTarget) return;
        if (!companyId || !validCalendarDate(nextDateInput) || !handlerNote.trim()) {
            setHandlerError("Tanggal kontrol yang valid dan catatan wajib diisi.");
            return;
        }
        setHandlerError("");
        setSavingHandler(true);
        try {
            if (companyId) {
                const { error } = await supabase.from("customer_checklists").upsert({
                    id: `ctrl_${handlerTarget.id}_${Date.now()}`,
                    company_id: companyId,
                    payload: {
                        customerId: handlerTarget.nama.trim().toLowerCase().replace(/\s+/g, "_"),
                        ...(handlerTarget.source === "quotation" ? { quotationId: handlerTarget.id } : { projectId: handlerTarget.id }),
                        customerName: handlerTarget.nama,
                        noSurat: handlerTarget.noSurat,
                        nextControlDate: nextDateInput,
                        note: handlerNote,
                        handledBy: user?.name || "Admin",
                        handledAt: new Date().toISOString(),
                    },
                });
                if (error) throw error;
            }
            const nextDt = new Date(`${nextDateInput}T12:00:00`);
            const daysCtrl = Math.ceil((nextDt.getTime() - Date.now()) / 86400000);
            const updatedAlert = controlAlert(handlerTarget.daysToExpiry, daysCtrl);
            setRows(prev => prev.map(r => r.id === handlerTarget.id && r.source === handlerTarget.source ? { ...r, nextControlDate: nextDateInput, daysToControl: daysCtrl, ...updatedAlert, lastHandledNote: handlerNote } : r));
            setHandlerTarget(null);
        } catch {
            setHandlerError("Gagal menyimpan tindak lanjut. Periksa koneksi dan coba lagi.");
        } finally {
            setSavingHandler(false);
        }
    };

    return (
        <div className="space-y-4">
            <PageHeader
                title="Garansi dan Jadwal Kontrol"
                subtitle="Merah: terlewat atau habis. Kuning: akan habis atau segera kontrol. Hijau: aman. Gunakan tombol Tindak Lanjut untuk menjadwalkan kontrol."
                icon={<ShieldCheck size={18} />}
                actions={
                    <button
                        onClick={load}
                        disabled={loading || !companyId}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-white text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] cursor-pointer"
                    >
                        <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Muat ulang
                    </button>
                }
            />

            {loading ? (
                <div role="status" className="clean-card p-6 text-center text-sm text-[var(--text-secondary)]">
                    <RefreshCw size={16} className="inline animate-spin mr-2" aria-hidden="true" /> Memuat data garansi dan kontrol...
                </div>
            ) : loadError ? (
                <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">
                    {loadError}
                    {companyId && <button type="button" onClick={() => void load()} className="ml-3 underline font-semibold">Coba lagi</button>}
                </div>
            ) : (<>
            {/* Banner Peringatan & Handler Terinformasi */}
            {(statsOverdue > 0 || statsExpiring > 0) && (
                <div className="p-4 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 via-amber-50/70 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                            <BellRing size={18} />
                        </div>
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                                Kontrol dan Garansi Perlu Ditinjau
                            </h3>
                            <p className="text-xs text-slate-700 mt-0.5">
                                Terdapat <strong className="text-red-700">{statsOverdue} pelanggan melewati jadwal kontrol atau masa garansi</strong> dan{" "}
                                <strong className="text-amber-800">{statsExpiring} pelanggan mendekati jadwal kontrol atau akhir garansi</strong>. Klik tombol <strong>&ldquo;Tindak Lanjut&rdquo;</strong> pada baris terkait.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {statsOverdue > 0 && (
                            <button
                                onClick={() => { setStatusFilter("overdue"); setPage(1); }}
                                className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                            >
                                Lihat {statsOverdue} Terlewat (Merah)
                            </button>
                        )}
                        {statsExpiring > 0 && (
                            <button
                                onClick={() => { setStatusFilter("expiring"); setPage(1); }}
                                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                            >
                                Lihat {statsExpiring} Akan Habis (Kuning)
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* 4 Kartu Filter Color-Code */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                    type="button"
                    onClick={() => { setStatusFilter("all"); setPage(1); }}
                    className={`clean-card p-3.5 text-left transition-all cursor-pointer ${statusFilter === "all" ? "ring-2 ring-[var(--accent)]" : "hover:border-slate-300"}`}
                >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">Semua Kontrak</span>
                    <div className="text-xl font-bold font-mono text-[var(--text-primary)] mt-0.5">{rows.length}</div>
                    <span className="text-[10px] text-[var(--text-secondary)]">Total kontrak / proyek bergaransi</span>
                </button>

                <button
                    type="button"
                    onClick={() => { setStatusFilter("overdue"); setPage(1); }}
                    className={`clean-card p-3.5 text-left border-l-4 border-l-red-600 border-red-200 bg-red-50/40 transition-all cursor-pointer ${statusFilter === "overdue" ? "ring-2 ring-red-600" : "hover:border-red-300"}`}
                >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-red-800 flex items-center gap-1">
                        <AlertTriangle size={12} /> Merah: Terlewat / Habis
                    </span>
                    <div className="text-xl font-bold font-mono text-red-700 mt-0.5">{statsOverdue}</div>
                    <span className="text-[10px] text-red-700">Wajib segera ditindaklanjuti</span>
                </button>

                <button
                    type="button"
                    onClick={() => { setStatusFilter("expiring"); setPage(1); }}
                    className={`clean-card p-3.5 text-left border-l-4 border-l-amber-500 border-amber-200 bg-amber-50/40 transition-all cursor-pointer ${statusFilter === "expiring" ? "ring-2 ring-amber-500" : "hover:border-amber-300"}`}
                >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1">
                        <CalendarClock size={12} /> Kuning: Akan Habis / H-14
                    </span>
                    <div className="text-xl font-bold font-mono text-amber-800 mt-0.5">{statsExpiring}</div>
                    <span className="text-[10px] text-amber-800">Segera jadwalkan kunjungan</span>
                </button>

                <button
                    type="button"
                    onClick={() => { setStatusFilter("safe"); setPage(1); }}
                    className={`clean-card p-3.5 text-left border-l-4 border-l-emerald-600 border-emerald-200 bg-emerald-50/35 transition-all cursor-pointer ${statusFilter === "safe" ? "ring-2 ring-emerald-600" : "hover:border-emerald-300"}`}
                >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                        <CheckCircle2 size={12} /> Hijau: Aktif & Aman
                    </span>
                    <div className="text-xl font-bold font-mono text-emerald-800 mt-0.5">{statsSafe}</div>
                    <span className="text-[10px] text-emerald-700">Dalam masa garansi & terkontrol</span>
                </button>
            </div>

            {/* Search & Filter Bar */}
            <div className="clean-card p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                        value={searchQ}
                        onChange={e => { setSearchQ(e.target.value); setPage(1); }}
                        placeholder="Cari nama pelanggan, nomor surat resmi, atau alamat lokasi..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] focus:bg-white focus:outline-none focus:border-[var(--accent)]"
                    />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                    {([
                        { id: "all", label: "Semua" },
                        { id: "overdue", label: "Merah (Terlewat)" },
                        { id: "expiring", label: "Kuning (Akan Habis)" },
                        { id: "safe", label: "Hijau (Aman)" },
                    ] as const).map(f => (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => { setStatusFilter(f.id); setPage(1); }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                statusFilter === f.id
                                    ? "bg-[var(--accent)] text-white"
                                    : "bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-slate-200"
                            }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="clean-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs min-w-[880px]">
                        <thead className="bg-[var(--bg-tertiary)] border-b border-[var(--border-subtle)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            <tr>
                                <th className="py-2.5 px-3.5">Indikator & Nomor Surat</th>
                                <th className="py-2.5 px-3.5">Pelanggan &amp; Kontak</th>
                                <th className="py-2.5 px-3.5">Lokasi Objek</th>
                                <th className="py-2.5 px-3.5">Durasi Garansi</th>
                                <th className="py-2.5 px-3.5">Masa Berlaku</th>
                                <th className="py-2.5 px-3.5">Status Kontrol</th>
                                <th className="py-2.5 px-3.5 text-right">Tindak Lanjut</th>
                            </tr>
                        </thead>
                        <tbody key={page} className="divide-y divide-[var(--border-subtle)] result-enter">
                            {filtered.length === 0 && (
                                <tr><td colSpan={7} className="p-8 text-center text-[var(--text-muted)]">Tidak ada data pelanggan yang sesuai dengan pencarian atau filter.</td></tr>
                            )}
                            {pagedRows.map(row => {
                                const waNumber = row.telp.replace(/^0/, "62").replace(/\D/g, "");
                                const waText = encodeURIComponent(
                                    row.alertLevel === "overdue"
                                        ? `Halo Bapak/Ibu ${row.nama},\n\nKami dari PT Guci Emas Pratama menginformasikan bahwa jadwal kontrol / masa garansi layanan (${row.noSurat}) di ${row.alamat} telah melewati tanggal terjadwal. Kami siap menjadwalkan kunjungan pemeriksaan minggu ini. Mohon konfirmasi hari yang sesuai.`
                                        : row.alertLevel === "expiring"
                                        ? `Halo Bapak/Ibu ${row.nama},\n\nPengingat jadwal pengontrolan berkala / masa akhir garansi layanan (${row.noSurat}) di ${row.alamat} pada tanggal ${row.nextControlDate}. Mohon konfirmasi jadwal kunjungan tim kami.`
                                        : `Halo Bapak/Ibu ${row.nama},\n\nKami dari PT Guci Emas Pratama menginformasikan jadwal ${row.nextControlLabel} untuk perlindungan layanan (${row.noSurat}) di ${row.alamat}.`
                                );

                                const rowColorCls =
                                    row.alertLevel === "overdue"
                                        ? "border-l-4 border-l-red-600 bg-red-50/35 hover:bg-red-50/60"
                                        : row.alertLevel === "expiring"
                                        ? "border-l-4 border-l-amber-500 bg-amber-50/35 hover:bg-amber-50/60"
                                        : "border-l-4 border-l-emerald-500 hover:bg-[var(--bg-tertiary)]/50";

                                const badgeCls =
                                    row.alertLevel === "overdue"
                                        ? "bg-red-600 text-white"
                                        : row.alertLevel === "expiring"
                                        ? "bg-amber-500 text-white"
                                        : "bg-emerald-100 text-emerald-800 border border-emerald-300";

                                return (
                                    <tr key={`${row.source}:${row.id}`} className={`transition-colors ${rowColorCls}`}>
                                        <td className="py-3 px-3.5 whitespace-nowrap">
                                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold mb-1 ${badgeCls}`}>
                                                {row.alertLevel === "overdue" ? "MERAH • TERLEWAT" : row.alertLevel === "expiring" ? "KUNING • AKAN HABIS" : "HIJAU • AMAN"}
                                            </span>
                                            <div className="font-mono font-bold text-[var(--text-primary)]">{row.noSurat}</div>
                                        </td>
                                        <td className="py-3 px-3.5">
                                            <p className="font-bold text-[var(--text-primary)]">{row.nama}</p>
                                            <p className="text-[10.5px] text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                                                <Users size={11} /> {row.telp}
                                            </p>
                                        </td>
                                        <td className="py-3 px-3.5 text-[var(--text-secondary)] max-w-[200px] truncate" title={row.alamat}>
                                            {row.alamat}
                                        </td>
                                        <td className="py-3 px-3.5 whitespace-nowrap">
                                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-white text-slate-800 border border-slate-200">
                                                {row.garansiLabel}
                                            </span>
                                        </td>
                                        <td className="py-3 px-3.5 whitespace-nowrap font-mono text-[11px] text-[var(--text-secondary)]">
                                            <div>Mulai: {row.startDate}</div>
                                            <div>Habis: <strong>{row.expiry}</strong></div>
                                        </td>
                                        <td className="py-3 px-3.5">
                                            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1">
                                                <CalendarClock size={12} className={row.alertLevel === "overdue" ? "text-red-600" : row.alertLevel === "expiring" ? "text-amber-600" : "text-emerald-600"} />
                                                {row.nextControlLabel}
                                            </div>
                                            <div className="text-[10.5px] text-[var(--text-muted)] font-mono">
                                                Jadwal Kontrol: {row.nextControlDate}
                                            </div>
                                            {row.lastHandledNote && (
                                                <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                                                    ✓ {row.lastHandledNote}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1.5 justify-end">
                                                <button
                                                    type="button"
                                                    onClick={() => openHandlerModal(row)}
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold shadow-2xs cursor-pointer ${
                                                        row.alertLevel === "overdue"
                                                            ? "bg-red-600 hover:bg-red-700 text-white"
                                                            : row.alertLevel === "expiring"
                                                            ? "bg-amber-500 hover:bg-amber-600 text-white"
                                                            : "bg-white hover:bg-slate-50 text-slate-700 border border-slate-200"
                                                    }`}
                                                >
                                                    <Wrench size={12} /> Tindak Lanjut
                                                </button>
                                                {waNumber && (
                                                    <a
                                                        href={`https://wa.me/${waNumber}?text=${waText}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-colors"
                                                        title="Kirim Pengingat WA"
                                                    >
                                                        <MessageCircle size={12} /> WA
                                                    </a>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <Pagination page={page} pageSize={KONTROL_PAGE_SIZE} totalItems={filtered.length}
                    onPageChange={setPage} itemLabel="pelanggan" />
            </div>
            </>)}

            {/* Modal Handler Tindak Lanjut Kontrol / Garansi */}
            {handlerTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                    <div className="clean-card max-w-md w-full p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                                <CalendarCheck size={17} className="text-[var(--accent)]" />
                                Tindak Lanjut Garansi dan Kontrol
                            </h3>
                            <button onClick={() => setHandlerTarget(null)} className="text-slate-400 hover:text-slate-600">
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                            <div>Pelanggan: <strong>{handlerTarget.nama}</strong></div>
                            <div>No. Surat: <span className="font-mono font-bold">{handlerTarget.noSurat}</span></div>
                            <div>Status Saat Ini: <strong>{handlerTarget.status}</strong></div>
                        </div>

                        {handlerError && <p role="alert" className="text-red-700 text-xs">{handlerError}</p>}
                        <div className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-[var(--text-secondary)] mb-1">
                                    Jadwal Kontrol Berikutnya *
                                </label>
                                <input
                                    type="date"
                                    value={nextDateInput}
                                    onChange={e => setNextDateInput(e.target.value)}
                                    className="w-full px-3 py-2 border border-[var(--border-subtle)] rounded-xl font-mono"
                                />
                            </div>
                            <div>
                                <label className="block font-bold text-[var(--text-secondary)] mb-1">
                                    Catatan Tindakan / Hasil Kontrol *
                                </label>
                                <textarea
                                    rows={3}
                                    value={handlerNote}
                                    onChange={e => setHandlerNote(e.target.value)}
                                    className="w-full px-3 py-2 border border-[var(--border-subtle)] rounded-xl"
                                    placeholder="Contoh: Pelanggan telah dihubungi dan kunjungan dijadwalkan."
                                />
                            </div>
                        </div>

                        <div className="flex gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setHandlerTarget(null)}
                                className="flex-1 py-2.5 rounded-xl bg-[var(--bg-tertiary)] text-xs font-semibold text-[var(--text-secondary)]"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={handleResolveControl}
                                disabled={savingHandler}
                                className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold"
                            >
                                {savingHandler ? "Menyimpan..." : "Simpan & Tandai Sudah Ditangani"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
