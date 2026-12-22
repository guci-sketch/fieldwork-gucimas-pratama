import { ArrowRight, Camera, CheckCircle2 } from 'lucide-react';

export function WorksheetCheckoutActions({ prepared, isOnline, busy, onSign, onCheckout, onEdit }: {
  prepared: boolean; isOnline: boolean; busy: boolean;
  onSign: () => void; onCheckout: () => void; onEdit: () => void;
}) {
  return <div className="space-y-2">
    {prepared ? <>
      <p role="status" className="flex items-start gap-2 text-xs leading-relaxed text-[var(--tl-text)]">
        <CheckCircle2 size={16} className="shrink-0 text-[var(--tl-primary)]" aria-hidden="true"/>
        Tanda tangan pelanggan tersimpan sementara di tab ini. Laporan belum dikirim.
      </p>
      <button type="button" onClick={onEdit} disabled={busy} className="w-full min-h-11 px-4 rounded-xl border border-[var(--tl-border)] text-[var(--tl-text)] text-xs font-semibold disabled:opacity-50">
        Ubah Laporan dan Tanda Tangan Ulang
      </button>
    </> : <button data-testid="worksheet-sign-action" type="button" disabled={busy || !isOnline} onClick={onSign}
      className="w-full min-h-12 px-4 rounded-xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
      {busy ? 'Menyimpan laporan...' : 'Lanjut ke Tanda Tangan'} <ArrowRight size={16} aria-hidden="true"/>
    </button>}
    <button data-testid="worksheet-final-checkout" type="button" disabled={!prepared || !isOnline || busy} onClick={onCheckout}
      className="w-full min-h-12 px-4 rounded-xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-xs font-bold flex items-center justify-center gap-2 disabled:bg-[var(--tl-low)] disabled:text-[var(--tl-text-variant)] disabled:opacity-60 disabled:cursor-not-allowed">
      <Camera size={16} aria-hidden="true"/> Dokumentasi Akhir
    </button>
    {!prepared && <p className="text-center text-xs text-[var(--tl-text-variant)]">Tanda tangan pelanggan diperlukan untuk melanjutkan.</p>}
    {!isOnline && <p role="status" className="text-center text-xs text-[var(--tl-error)]">Sambungkan internet untuk melanjutkan.</p>}
  </div>;
}
