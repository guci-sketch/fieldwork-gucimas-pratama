/**
 * Generator PDF "LAPORAN KUNJUNGAN" — Membedakan secara otomatis antara:
 *   1. LAPORAN PEKERJAAN & KONTROL ANTI RAYAP (Termite Control / AR)
 *   2. LAPORAN KUNJUNGAN PEST CONTROL (Pest & Rodent Control / PCO)
 *
 * Struktur 2 Halaman Padat:
 *   Hal. 1: Kop perusahaan, judul spesifik (Anti Rayap vs Pest Control), identitas 2 kolom
 *           (termasuk Waktu Kerja & Status Garansi khusus Anti Rayap), tabel pemeriksaan 5 kolom
 *           (disesuaikan kolomnya antara Anti Rayap vs Pest Control & hanya menampilkan temuan > 0),
 *           ringkasan Bahan Kimia/Termitisida + Titik Bor/Luas Area, Catatan, Saran & Rekomendasi,
 *           serta tanda tangan Petugas & Customer.
 *   Hal. 2: Dokumentasi foto grid 2x3 ("Foto - 1" s/d "Foto - 6").
 */
import { jsPDF } from 'jspdf';
import type { Letterhead } from './quotationLetterPdf';
import { GUCI_LETTERHEAD } from './quotationLetterPdf';
import { DOC_TIMEZONE } from './quotationConfig';
import type { WorkReport } from '@/entities/types';
import { buildPdfWorkTimes, formatWibCalendarDate, hasActualCheckout, needsRasterizationForPdf } from '@/shared/utils/pdfReportHelpers';
import { signatureImageSource } from '@/shared/utils/storedSignatureImage';
import {
    resolveReportCategoryMode,
    type ReportCategoryMode,
} from './permenkesRecapEngine';

export interface VisitFinding {
    hama: string;
    quantity: number | string;
    penanganan: string;
    lokasi: string;
    notes: string;
}

export interface VisitReportData {
    letterhead?: Letterhead;
    reportMode?: ReportCategoryMode; // 'AR' (Anti Rayap) | 'PCO' (Pest Control)
    judul?: string;
    tampilkanFooter?: boolean;
    idCustomer?: string;
    customerName: string;
    kategori?: string;
    alamat: string;
    tanggal: Date | null; // Actual check-in date, never a scheduled/created date
    jadwal?: string;
    waktuKerja?: string;
    durasi?: string;
    petugas: string;
    /** The roster is not an assertion of attendance or signatory identity. */
    petugasSignatureName?: string;
    plannedTargets?: string[];
    isInternalDraft?: boolean;
    jenisPekerjaan: string;
    chemicalSummary?: string;
    /** Khusus Laporan Anti Rayap: informasi titik bor, luas area m2, & masa garansi */
    termiteTechnicalSummary?: string;
    warrantyStatusLabel?: string;
    findings: VisitFinding[];
    catatan?: string;
    saran?: string;
    petugasSignature?: string;
    customerNama?: string;
    customerSignature?: string;
    photos: { dataUrl?: string; caption?: string }[];
    createdBy: string;
    createdAt?: Date;
}

const PW = 210, ML = 12, MR = 12, TW = PW - ML - MR;
const FOOT_Y = 288;
const BOTTOM = 281;

function fmtStamp(d: Date): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: DOC_TIMEZONE, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(d);
    const g = (t: string) => parts.find(p => p.type === t)?.value ?? '';
    return `${g('day')} ${g('month')} ${g('year')} - ${g('hour')}:${g('minute')}:${g('second')} (GMT +07:00)`;
}

class VisitRenderer {
    private doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    private y = 0;
    private lh: Letterhead;
    private stamp: string;
    private isTermite: boolean;

    constructor(private d: VisitReportData) {
        this.lh = d.letterhead ?? GUCI_LETTERHEAD;
        this.stamp = `created by: ${d.createdBy} datetime: ${fmtStamp(d.createdAt ?? new Date())}`;
        this.isTermite = (d.reportMode ?? resolveReportCategoryMode(d.kategori)) === 'AR';
    }

    private chrome() {
        const doc = this.doc, lh = this.lh;
        let y = 10;
        if (lh.headerLogo) {
            try {
                const props = doc.getImageProperties(lh.headerLogo);
                const w = Math.min(lh.headerLogoWidthMm ?? 52, 60), h = w * (lh.headerLogoRatio ?? props.height / props.width);
                doc.addImage(lh.headerLogo, props.fileType, ML, y, w, h);
                y += h + 2;
            } catch { /* logo rusak: lewati */ }
        }
        doc.setTextColor('#000000');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
        doc.text(lh.companyName.toUpperCase(), ML, y + 3);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2);
        const office = lh.footerLines.find(l => /head office/i.test(l)) ?? lh.footerLines[0];
        if (office) doc.text(office.replace(/\s{2,}/g, ' '), ML, y + 6.5);
        doc.setFontSize(8.5);
        if (this.d.tampilkanFooter !== false) doc.text(this.stamp, ML + 3, FOOT_Y);
        this.y = Math.max(y + 14, 42);
    }

    private newPage() { this.doc.addPage(); this.chrome(); }
    private ensure(h: number) { if (this.y + h > BOTTOM) { this.newPage(); } }

    private header() {
        const doc = this.doc, d = this.d;
        const defaultTitle = this.isTermite
            ? 'LAPORAN PEKERJAAN & KONTROL ANTI RAYAP'
            : 'LAPORAN KUNJUNGAN PEST CONTROL';
        const effectiveTitle = (d.judul && d.judul !== 'LAPORAN KUNJUNGAN')
            ? d.judul
            : defaultTitle;

        doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
        const titleLines = doc.splitTextToSize(`${d.isInternalDraft ? "DRAF INTERNAL - PEKERJAAN BELUM SELESAI: " : ""}${effectiveTitle.toUpperCase()} - ${d.customerName.toUpperCase()}`, TW - 6) as string[];
        for (const line of titleLines) {
            this.ensure(6);
            doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
            doc.text(line, ML + 3, this.y + 3);
            this.y += 5;
        }
        this.y += 5;

        const row = (l1: string, v1: string, l2?: string, v2?: string, boldVals = true) => {
            const lineHeight = 4.2;
            doc.setFontSize(8.8);
            doc.setFont('helvetica', boldVals ? 'bold' : 'normal');
            const left = doc.splitTextToSize(v1, 76) as string[];
            doc.setFont('helvetica', 'normal');
            const right = doc.splitTextToSize(v2 ?? '', PW - MR - 151) as string[];
            const count = Math.max(left.length, right.length, 1);
            // Typical rows remain together, and extraordinarily long values flow across pages.
            if (count * lineHeight + 1 < BOTTOM - 50) this.ensure(count * lineHeight + 1);
            for (let i = 0; i < count; i++) {
                this.ensure(lineHeight + 1);
                doc.setFontSize(8.8);
                if (i === 0) {
                    doc.setFont('helvetica', 'bold'); doc.text(l1, ML + 3, this.y);
                    doc.text(':', ML + 28, this.y);
                    if (l2) {
                        doc.text(l2, 122, this.y);
                        doc.text(':', 148, this.y);
                    }
                }
                doc.setFont('helvetica', boldVals ? 'bold' : 'normal');
                if (left[i]) doc.text(left[i], ML + 31, this.y);
                doc.setFont('helvetica', 'normal');
                if (l2 && right[i]) doc.text(right[i], 151, this.y);
                this.y += lineHeight;
            }
            this.y += 1;
        };
        row('ID Customer', d.idCustomer ?? '-', 'Tanggal mulai', d.tanggal ? formatWibCalendarDate(d.tanggal) : 'Belum tercatat');
        row('Customer', d.customerName, 'Tim tercatat', d.petugas);
        row(
            'Kategori',
            d.kategori || (this.isTermite ? 'Anti Rayap (Termite Control)' : 'Pest & Rodent Control'),
            'Waktu Kerja',
            d.waktuKerja || '-'
        );
        if (d.jadwal !== undefined || d.durasi !== undefined) {
            row('Tanggal jadwal', d.jadwal ?? 'Belum tercatat', 'Durasi', d.durasi ?? 'Belum tercatat');
        }
        if (d.plannedTargets?.length) {
            row('Target rencana', d.plannedTargets.join(', '));
        }
        if (this.isTermite && d.warrantyStatusLabel) {
            row('Status Garansi', d.warrantyStatusLabel, 'Metode Utama', d.jenisPekerjaan);
        }

        this.ensure(4.5);
        doc.setFontSize(8.8); doc.setFont('helvetica', 'bold'); doc.text('Alamat', ML + 3, this.y);
        doc.text(':', ML + 28, this.y);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2);
        const lines = doc.splitTextToSize(d.alamat || '-', TW - 34) as string[];
        for (const l of lines) {
            this.ensure(4.5);
            doc.setFontSize(8.2); doc.setFont('helvetica', 'normal');
            doc.text(l, ML + 31, this.y);
            this.y += 3.8;
        }
        this.y += 2.5;

        this.ensure(5);
        doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.text('Jenis Pekerjaan :', ML + 3, this.y);
        const labelWidth = doc.getTextWidth('Jenis Pekerjaan : ') + 1;
        doc.setFont('helvetica', 'normal'); doc.text(d.jenisPekerjaan, ML + 3 + labelWidth, this.y);
        this.y += 3;
    }

    private findingsTable() {
        const doc = this.doc;
        const cols = [36, 20, 36, 42, 52]; // = 186
        const xs = cols.reduce<number[]>((a, _w, i) => { a.push(i === 0 ? ML : a[i - 1] + cols[i - 1]); return a; }, []);
        const draw = (cells: string[], head: boolean) => {
            const size = head ? 8.8 : 8.2, lh = size * 0.3528 * 1.25;
            doc.setFont('helvetica', head ? 'bold' : 'normal'); doc.setFontSize(size);
            const wrapped = cells.map((c, i) => doc.splitTextToSize(c, cols[i] - 3) as string[]);
            const h = Math.max(head ? 6.5 : 7.5, Math.max(...wrapped.map(w => w.length)) * lh + 3);
            this.ensure(h);
            cells.forEach((_c, i) => {
                doc.setDrawColor('#000000'); doc.setLineWidth(0.28); doc.rect(xs[i], this.y, cols[i], h);
                const blockH = wrapped[i].length * lh;
                wrapped[i].forEach((ln, k) => doc.text(ln, xs[i] + cols[i] / 2, this.y + (h - blockH) / 2 + lh * 0.78 + k * lh, { align: 'center' }));
            });
            this.y += h;
        };

        const activeFindings = this.d.findings.filter(f => {
            const n = Number(f.quantity);
            return !isNaN(n) ? n > 0 : Boolean(f.hama);
        });
        const rowsToRender = activeFindings.length > 0 ? activeFindings : this.d.findings;

        // Kolom tabel menyesuaikan antara Laporan Anti Rayap vs Laporan Pest Control
        const headers = this.isTermite
            ? ['Indikasi / Objek Rayap', 'Jml Titik', 'Metode Injeksi/Umpan', 'Struktur / Area', 'Keterangan Hasil']
            : ['Hama Temuan', 'Quantity', 'Penanganan', 'Lokasi', 'Notes'];

        draw(headers, true);
        for (const f of rowsToRender) draw([f.hama, String(f.quantity), f.penanganan, f.lokasi, f.notes], false);

        if (this.d.chemicalSummary) {
            this.y += 2;
            doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2);
            doc.text(this.isTermite ? 'Termitisida & Dosis: ' : 'Bahan Kimia & Dosis: ', ML + 3, this.y + 3);
            doc.setFont('helvetica', 'normal');
            doc.text(this.d.chemicalSummary, ML + 36, this.y + 3);
            this.y += 4;
        }
        if (this.isTermite && this.d.termiteTechnicalSummary) {
            doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2);
            doc.text('Parameter Teknis AR: ', ML + 3, this.y + 3);
            doc.setFont('helvetica', 'normal');
            doc.text(this.d.termiteTechnicalSummary, ML + 36, this.y + 3);
            this.y += 4;
        }
        this.y += 4;
    }

    private section(title: string, body?: string) {
        this.ensure(18);
        const doc = this.doc;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.2); doc.text(title, ML + 3, this.y);
        this.y += 2.2;
        doc.setDrawColor('#d0d0d0'); doc.setLineWidth(0.8); doc.line(ML + 3, this.y, PW - MR, this.y);
        this.y += 4.5;
        if (body?.trim()) {
            doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
            for (const ln of doc.splitTextToSize(body, TW - 6) as string[]) { this.ensure(4.5); doc.text(ln, ML + 3, this.y); this.y += 4.2; }
            this.y += 2.5;
        } else {
            this.y += 10;
        }
    }

    private signatures() {
        const doc = this.doc, d = this.d;
        const bw = 50, bh = 24, gap = 3, x2 = PW - MR - bw, x1 = x2 - bw - gap;
        const nameFontSize = 8.8, lineHeight = 4.2, inset = 3, titleH = 6;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(nameFontSize);
        const names = [d.petugasSignatureName ?? d.petugas, d.customerNama].map(name =>
            doc.splitTextToSize(name?.trim() || 'Nama belum tercatat', bw - 2 * inset) as string[]
        );
        const sigs = [d.petugasSignature, d.customerSignature];
        const titles = ['Petugas', 'Customer'];

        // Keep the complete pair together when possible. Extremely long legacy names
        // can continue in a separate boxed name panel instead of clipping.
        const fullHeight = titleH + bh + inset * 2 + Math.max(...names.map(lines => lines.length)) * lineHeight + 3;
        this.ensure(fullHeight);
        let offset = 0;
        const maxLines = Math.max(...names.map(lines => lines.length));
        do {
            const first = offset === 0;
            const imageH = first ? bh : 0;
            const available = Math.max(1, Math.floor((BOTTOM - this.y - titleH - imageH - inset * 2 - 3) / lineHeight));
            const count = Math.min(maxLines - offset, available);
            const nameH = inset * 2 + count * lineHeight, top = this.y + titleH;
            [x1, x2].forEach((x, i) => {
                doc.setFont('times', 'bold'); doc.setFontSize(9.5);
                doc.text(titles[i] + (first ? '' : ' (lanjutan nama)'), x + bw / 2, this.y + 3, { align: 'center' });
                doc.setDrawColor('#000000'); doc.setLineWidth(0.6); doc.rect(x, top, bw, imageH + nameH);
                if (first) {
                    doc.setLineWidth(0.25); doc.line(x, top + bh, x + bw, top + bh);
                    const sig = sigs[i]?.trim();
                    if (sig) {
                        // Even direct renderer calls must never send an external string to jsPDF.
                        const source = signatureImageSource(sig);
                        try {
                            if (!source || needsRasterizationForPdf(source)) throw new Error();
                            // Pass decoded bytes rather than a string: jsPDF never falls back to URL loading.
                            const bytes = Uint8Array.from(atob(source.slice(source.indexOf(',') + 1)), c => c.charCodeAt(0));
                            const p = doc.getImageProperties(bytes);
                            if (p.width <= 0 || p.height <= 0 || !Number.isFinite(p.width) || !Number.isFinite(p.height)) throw new Error();
                            const r = Math.min((bw - 6) / p.width, (bh - 4) / p.height);
                            doc.addImage(bytes, p.fileType, x + (bw - p.width * r) / 2, top + 2 + ((bh - 4) - p.height * r) / 2, p.width * r, p.height * r);
                        } catch { throw new Error('Tanda tangan tersimpan belum dapat dibaca.'); }
                    } else {
                        doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
                        const emptyLines = doc.splitTextToSize('Tanda tangan belum tersedia', bw - 2 * inset) as string[];
                        emptyLines.forEach((line, k) => doc.text(line, x + bw / 2, top + bh / 2 + k * 3.8, { align: 'center' }));
                    }
                }
                doc.setFont('helvetica', 'normal'); doc.setFontSize(nameFontSize);
                names[i].slice(offset, offset + count).forEach((line, k) =>
                    doc.text(line, x + bw / 2, top + imageH + inset + 2.8 + k * lineHeight, { align: 'center' }));
            });
            this.y = top + imageH + nameH + 3;
            offset += count;
            if (offset < maxLines) this.newPage();
        } while (offset < maxLines);
    }

    private photos() {
        const list = this.d.photos;
        if (!list.length) return;
        const doc = this.doc;
        this.newPage();
        const bw = 91.5, bh = 52, gx = 3;
        for (let i = 0; i < list.length; i += 2) {
            this.ensure(bh + 9);
            [list[i], list[i + 1]].forEach((p, k) => {
                if (!p) return;
                const n = i + k + 1, x = ML + k * (bw + gx);
                doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor('#000000');
                doc.text(p.caption ?? `Foto - ${n}`, x + 1, this.y + 3);
                doc.setDrawColor('#000000'); doc.setLineWidth(0.5); doc.rect(x, this.y + 5, bw, bh);
                if (p.dataUrl) {
                    try {
                        const props = doc.getImageProperties(p.dataUrl);
                        const r = Math.min((bw - 4) / props.width, (bh - 4) / props.height);
                        const w = props.width * r, h = props.height * r;
                        doc.addImage(p.dataUrl, props.fileType, x + (bw - w) / 2, this.y + 5 + (bh - h) / 2, w, h);
                    } catch { doc.setFontSize(8); doc.text('(foto tidak dapat dimuat)', x + bw / 2, this.y + 5 + bh / 2, { align: 'center' }); }
                } else {
                    doc.setFontSize(8); doc.setTextColor('#888888');
                    doc.text('(foto tidak tersedia / sudah dihapus sesuai retensi)', x + bw / 2, this.y + 5 + bh / 2, { align: 'center' });
                    doc.setTextColor('#000000');
                }
            });
            this.y += bh + 10;
        }
    }

    render(): Blob {
        this.chrome();
        this.header();
        this.findingsTable();
        this.section(this.isTermite ? 'Catatan Pemeriksaan Struktur & Barier Rayap' : 'Catatan', this.d.catatan);
        this.section('Saran dan Rekomendasi', this.d.saran);
        this.signatures();
        this.photos();
        return this.doc.output('blob');
    }
}

export function generateVisitReportPDF(data: VisitReportData): Blob {
    return new VisitRenderer(data).render();
}

const humanize = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/\b\p{L}/gu, c => c.toUpperCase());

const MONITORING_MARKER = 'Monitoring saja (tanpa treatment).';
const FINDINGS_TOKEN = '[TEMUAN_HAMA_JSON';
const FINDINGS_PREFIX = FINDINGS_TOKEN + ':';

type RecordedFinding = { pestName: string; quantity: number; treatmentMethod: string; location: string; notes: string };
type ParsedVisitNotes = { cleanNotes: string; beforeTag: string; findings: RecordedFinding[]; tagState: 'ABSENT' | 'VALID' | 'INVALID' };

/**
 * The visit PDF is a customer-facing record. Unlike a permissive legacy recap
 * parser, an incomplete, contradictory, or repeated machine payload must not
 * be silently treated as an empty array (meaning explicitly zero pests).
 * Locate the JSON array's closing delimiter outside of strings so even a
 * legitimate location or note containing brackets is parsed without truncation.
 */
function parseVisitNotes(rawNotes?: string | null): ParsedVisitNotes {
    const text = rawNotes ?? '';
    const parts: string[] = [];
    let cursor = 0;
    let count = 0;
    let invalid = false;
    let findings: RecordedFinding[] = [];

    while (true) {
        const start = text.indexOf(FINDINGS_TOKEN, cursor);
        if (start === -1) {
            parts.push(text.slice(cursor));
            break;
        }
        parts.push(text.slice(cursor, start));
        count++;

        let open = start + FINDINGS_PREFIX.length;
        if (!text.startsWith(FINDINGS_PREFIX, start)) { invalid = true; break; }
        while (/\s/.test(text[open] ?? '')) open++;
        if (text[open] !== '[') { invalid = true; break; }
        let depth = 0, inString = false, escaped = false, close = -1;
        for (let i = open; i < text.length; i++) {
            const char = text[i];
            if (inString) {
                if (escaped) escaped = false;
                else if (char === '\\') escaped = true;
                else if (char === '"') inString = false;
            } else if (char === '"') inString = true;
            else if (char === '[') depth++;
            else if (char === ']' && --depth === 0) { close = i; break; }
        }
        let end = close + 1;
        if (close < 0) { invalid = true; break; }
        while (/\s/.test(text[end] ?? '')) end++;
        if (text[end] !== ']') { invalid = true; break; }
        cursor = end + 1;
        try {
            const payload: unknown = JSON.parse(text.slice(open, close + 1));
            if (!Array.isArray(payload) || payload.length === 0) { invalid = true; continue; }
            const rows: RecordedFinding[] = [];
            const identities = new Set<string>();
            for (const value of payload) {
                if (!value || typeof value !== 'object' ||
                    typeof value.pestName !== 'string' || !value.pestName.trim() ||
                    typeof value.quantity !== 'number' || !Number.isSafeInteger(value.quantity) || value.quantity <= 0 ||
                    typeof value.treatmentMethod !== 'string' || !value.treatmentMethod.trim() ||
                    typeof value.location !== 'string' || !value.location.trim() ||
                    typeof value.notes !== 'string') {
                    invalid = true;
                    break;
                }
                const identity = JSON.stringify([value.pestName.trim().toLowerCase(), value.location.trim().toLowerCase()]);
                if (identities.has(identity)) { invalid = true; break; }
                identities.add(identity);
                rows.push({
                    pestName: value.pestName.trim(),
                    quantity: value.quantity,
                    treatmentMethod: value.treatmentMethod.trim(),
                    location: value.location.trim(),
                    notes: value.notes.trim() || '-',
                });
            }
            findings = rows;
        } catch {
            invalid = true;
        }
    }
    const tagState = invalid || count > 1 ? 'INVALID' : count === 1 ? 'VALID' : 'ABSENT';
    // When the delimiter itself is malformed, leave only human notes before its
    // uncertain boundary rather than leaking a partial machine payload.
    return { cleanNotes: parts.join('').trim(), beforeTag: parts[0] ?? '', findings: tagState === 'VALID' ? findings : [], tagState };
}

type VisitEvidence = ParsedVisitNotes & {
    operation: 'TREATMENT' | 'MONITORING' | 'UNKNOWN';
    result: 'FOUND' | 'NONE' | 'AMBIGUOUS' | 'LEGACY';
    area?: string;
};

export function recordedVisitEvidence(report: WorkReport): VisitEvidence {
    const hasTreatment = Boolean(report.treatmentRecord);
    const parsed = parseVisitNotes(report.treatmentRecord?.technicianNotes || report.notes);
    const { cleanNotes, findings, tagState } = parsed;
    const operation = hasTreatment ? 'TREATMENT' : 'UNKNOWN';
    const result = (status: VisitEvidence['result'], area?: string): VisitEvidence => ({ ...parsed, operation, result: status, area });
    const monitoringFindings = tagState === 'VALID' && findings.every(f => f.treatmentMethod + '.' === MONITORING_MARKER);
    const hasMonitoringFinding = findings.some(f => f.treatmentMethod + '.' === MONITORING_MARKER);
    const monitorCount = (cleanNotes.match(/Monitoring saja \(tanpa treatment\)\.[ \t]*Area:/g) ?? []).length;
    const inspectionCount = (cleanNotes.match(/Hasil inspeksi:/g) ?? []).length;
    const consistent = tagState !== 'INVALID' && monitorCount <= 1 && inspectionCount <= 1;

    // Attendance appends canonical summaries after arbitrary pre-existing notes.
    // A flattened *positive* summary requires agreement from a complete, single
    // structured block. Flattened zero without that evidence remains unknown.
    const canonicalMonitor = /(?:^|\r?\n)[ \t]*Monitoring saja \(tanpa treatment\)\. Area: ([^\r\n]+?)\. Hasil inspeksi: (ada temuan hama|tidak ditemukan hama)\./.exec(cleanNotes);
    const flattenedMonitor = /[.!?][ \t]+Monitoring saja \(tanpa treatment\)\. Area: ([^\r\n]+?)\. Hasil inspeksi: (ada temuan hama)\./.exec(cleanNotes);

    if (hasTreatment) {
        // A real treatment record remains authoritative, even if the inspection
        // notes are unreadable. The table must not invent findings from them.
        if (!consistent || monitorCount > 0 || hasMonitoringFinding) return result('AMBIGUOUS');
        const summary = /(?:^|\r?\n|[.!?][ \t]+)[ \t]*Area: ([^\r\n]+?)\. Hasil inspeksi: (ada temuan hama|tidak ditemukan hama)\./.exec(cleanNotes);
        if (summary && summary[1].trim()) {
            if (summary[2] === 'tidak ditemukan hama' && tagState === 'ABSENT') return result('NONE', summary[1]);
            if (summary[2] === 'ada temuan hama' && tagState === 'VALID' && parsed.beforeTag.includes(summary[0])) return result('FOUND', summary[1]);
            return result('AMBIGUOUS');
        }
        if (inspectionCount > 0) return result('AMBIGUOUS');
        return result(tagState === 'VALID' ? 'FOUND' : 'LEGACY');
    }

    const summary = canonicalMonitor ?? flattenedMonitor;
    if (consistent && monitorCount === 1 && inspectionCount === 1 && summary?.[1].trim()) {
        if (summary[2] === 'ada temuan hama' && monitoringFindings && parsed.beforeTag.includes(summary[0])) {
            return { ...result('FOUND', summary[1]), operation: 'MONITORING' };
        }
        if (canonicalMonitor && summary[2] === 'tidak ditemukan hama' && tagState === 'ABSENT') {
            return { ...result('NONE', summary[1]), operation: 'MONITORING' };
        }
    }
    if (!consistent || monitorCount > 0 || inspectionCount > 0 || hasMonitoringFinding || cleanNotes.includes(MONITORING_MARKER)) {
        return result('AMBIGUOUS');
    }
    return result(tagState === 'VALID' ? 'FOUND' : 'LEGACY');
}

export function actualWorkLabel(operation: VisitEvidence['operation'], isTermite: boolean): string {
    if (operation === 'MONITORING') return 'Monitoring saja (tanpa treatment)';
    if (operation === 'TREATMENT') return isTermite ? 'Treatment Anti Rayap' : 'Treatment Pest Control';
    return 'Jenis pekerjaan belum tercatat';
}

/** Planned focus is separate from actual observations, even when the observed result is NONE. */
export function reportPlannedTargets(report: Pick<WorkReport, 'targetFocus' | 'focusTarget'>): string[] {
    const targets = report.targetFocus?.length ? report.targetFocus : [report.focusTarget];
    return Array.from(new Set(targets.map(t => t?.trim()).filter((t): t is string => Boolean(t))));
}

/** One presentation model for the screen and exported inspection findings. */
export function reportObservedPestLabels(evidence: VisitEvidence): string[] {
    switch (evidence.result) {
        case 'FOUND': return evidence.findings.map(f => `${f.pestName} (${f.quantity})`);
        case 'NONE': return ['Tidak ditemukan hama'];
        case 'AMBIGUOUS': return ['Temuan belum terverifikasi'];
        case 'LEGACY': return ['Temuan belum tercatat'];
    }
}

/** Names in a report only establish recorded team membership; no individual attendance data. */
export function reportRoster(report: Pick<WorkReport, 'teamMembers' | 'executorName'>) {
    const people: Array<{ name: string; role: string; label: string }> = [];
    const executor = report.executorName?.trim();
    if (executor) people.push({ name: executor, role: 'Penanggung jawab', label: 'Tercatat dalam tim' });
    for (const member of Array.isArray(report.teamMembers) ? report.teamMembers : []) {
        const name = member.name?.trim();
        if (name && !people.some(p => p.name === name)) {
            people.push({ name, role: member.role?.trim() || 'Anggota tim', label: 'Tercatat dalam tim' });
        }
    }
    return people;
}

export function findingsFromReport(report: WorkReport): VisitFinding[] {
    return visitFindings(report, recordedVisitEvidence(report));
}

function visitFindings(report: WorkReport, evidence: VisitEvidence): VisitFinding[] {
    const t = report.treatmentRecord;
    const parsed = evidence;
    if (evidence.result === 'FOUND') {
        return parsed.findings.map(f => ({
            hama: f.pestName,
            quantity: f.quantity,
            penanganan: f.treatmentMethod,
            lokasi: f.location,
            notes: f.notes,
        }));
    }

    const penanganan = t
        ? `${humanize(t.applicationMethod)}${t.chemicalName ? ` (${t.chemicalName}${t.dosage ? `, ${t.dosage}` : ''})` : ''}`
        : evidence.operation === 'MONITORING' ? 'Monitoring saja (tanpa treatment)' : 'Metode belum tercatat';

    if (evidence.result === 'AMBIGUOUS') {
        return [{ hama: 'Temuan belum terverifikasi', quantity: '-', penanganan, lokasi: '-', notes: 'Catatan hasil perlu ditinjau Admin.' }];
    }
    // Explicit verified zero findings are not the project's planned focus targets.
    if (evidence.result === 'NONE') {
        return [{ hama: 'Tidak ditemukan hama', quantity: 0, penanganan, lokasi: evidence.area || '-', notes: parsed.cleanNotes }];
    }

    // Planned targets and number of drilled points describe the scope, not observations.
    // Neither can stand in for missing actual pest findings.
    return [{
        hama: 'Temuan belum tercatat', quantity: '-', penanganan,
        lokasi: '-', notes: parsed.cleanNotes || 'Belum ada catatan hasil.',
    }];
}

export function visitReportFromWorkReport(
    report: WorkReport,
    o: {
        letterhead?: Letterhead;
        createdBy: string;
        photos?: VisitReportData['photos'];
        findings?: VisitFinding[];
        saran?: string;
        idCustomer?: string;
        judul?: string;
        jenisPekerjaan?: string;
        tampilkanFooter?: boolean;
        petugasSignature?: string;
        customerSignature?: string;
    },
): VisitReportData {
    const t = report.treatmentRecord;
    const reportMode = resolveReportCategoryMode(report.serviceType);
    const isTermite = reportMode === 'AR';
    const parsed = recordedVisitEvidence(report);
    const workTimes = buildPdfWorkTimes(report);
    const chemicalSummary = t?.chemicalName
        ? `${t.chemicalName}${t.activeIngredient ? ` (${t.activeIngredient})` : ''} — Dosis: ${t.dosage || '-'}`
        : undefined;

    const termiteParts: string[] = [];
    if (t?.drillingPointsCount) termiteParts.push(`Titik Bor/Injeksi: ${t.drillingPointsCount} titik`);
    if (t?.treatmentAreaSqm != null) {
        termiteParts.push(`Luas Area Perlakuan: ${t.treatmentAreaSqm} m²`);
    }
    const termiteTechnicalSummary = termiteParts.length > 0 ? termiteParts.join(' | ') : undefined;
    const warrantyStatusLabel = isTermite
        ? report.warrantyMonths > 0
            ? `Bergaransi (${report.warrantyMonths} Bulan)`
            : 'Perlakuan Anti Rayap Terjadwal'
        : undefined;

    const petugasLabel = reportRoster(report).map(p => p.name).join(', ') || 'Nama belum tercatat';

    return {
        letterhead: o.letterhead,
        reportMode,
        judul: o.judul,
        isInternalDraft: !hasActualCheckout(report),
        plannedTargets: reportPlannedTargets(report),
        tampilkanFooter: o.tampilkanFooter,
        idCustomer: o.idCustomer ?? '-',
        customerName: report.clientName || report.projectName,
        kategori: isTermite ? 'Anti Rayap (Termite Control)' : `Pest Control (${humanize(report.serviceType)})`,
        alamat: report.projectAddress,
        ...workTimes,
        petugas: petugasLabel,
        petugasSignatureName: report.executorName?.trim() || 'Nama belum tercatat',
        // The template default applies to previews, not authoritative performed work.
        jenisPekerjaan: actualWorkLabel(parsed.operation, isTermite),
        chemicalSummary,
        termiteTechnicalSummary,
        warrantyStatusLabel,
        findings: visitFindings(report, parsed),
        catatan: [parsed.cleanNotes, t?.safetyNotes && `Catatan keselamatan: ${t.safetyNotes}`].filter(Boolean).join('\n'),
        saran: o.saran,
        petugasSignature: o.petugasSignature ?? report.technicianSignature ?? undefined,
        customerNama: report.customerName ?? undefined,
        customerSignature: o.customerSignature ?? report.customerSignature ?? undefined,
        photos: o.photos ?? [],
        createdBy: o.createdBy,
    };
}
