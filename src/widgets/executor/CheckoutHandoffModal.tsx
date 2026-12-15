import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Camera } from 'lucide-react';

interface CheckoutHandoffModalProps {
  isOnline: boolean;
  onCapture: () => void;
  onReturn: () => void;
}

/** Neutral handoff screen. This component never receives or displays PIC answers/signatures. */
export function CheckoutHandoffModal({ isOnline, onCapture, onReturn }: CheckoutHandoffModalProps) {
  const [confirmReturn, setConfirmReturn] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const mainButton = useRef<HTMLButtonElement>(null);
  const returnButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    (mainButton.current?.disabled ? returnButton.current : mainButton.current)?.focus();
  }, [confirmReturn]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setConfirmReturn(prev => !prev);
    }
    if (event.key !== 'Tab') return;
    const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || []);
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (!first) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#233144]/60">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="checkout-handoff-title"
        aria-describedby="checkout-handoff-description" onKeyDown={onKeyDown}
        className="tech-lite-shell bg-[var(--tl-card)] rounded-t-2xl sm:rounded-2xl w-full max-w-[430px] max-h-[92dvh] overflow-y-auto p-4 sm:p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4">
        <div className="flex gap-3 items-start">
          <div className="w-11 h-11 rounded-xl bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] flex items-center justify-center shrink-0">
            <Camera size={22} aria-hidden="true" />
          </div>
          <div>
            <h2 id="checkout-handoff-title" className="text-base font-bold text-[var(--tl-text)]">
              {confirmReturn ? 'Kembali ke Lembar Kerja?' : 'Dokumentasi Akhir'}
            </h2>
            <p id="checkout-handoff-description" className="mt-1 text-sm leading-relaxed text-[var(--tl-text-variant)]">
              {confirmReturn
                ? 'Tanda tangan pelanggan perlu diisi ulang setelah kembali ke lembar kerja.'
                : 'Serahkan perangkat kepada teknisi untuk mengambil foto check-out langsung dari kamera dan mengirim laporan.'}
            </p>
          </div>
        </div>
        {!confirmReturn && !isOnline && <p role="status" className="text-sm text-[var(--tl-error)]">Sambungkan internet untuk mengambil foto dan mengirim laporan.</p>}
        <div className="flex flex-col gap-2">
          <button ref={mainButton} type="button" onClick={confirmReturn ? () => setConfirmReturn(false) : onCapture} disabled={!confirmReturn && !isOnline}
            className="min-h-[48px] rounded-xl bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-sm font-semibold disabled:opacity-60 cursor-pointer focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--tl-primary)]">
            {confirmReturn ? 'Tetap di Sini' : 'Ambil Foto Akhir'}
          </button>
          <button ref={returnButton} type="button" onClick={confirmReturn ? onReturn : () => setConfirmReturn(true)}
            className="min-h-[48px] rounded-xl bg-[var(--tl-low)] text-[var(--tl-text)] text-sm font-semibold cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--tl-primary)]">
            {confirmReturn ? 'Kembali' : 'Kembali ke Lembar Kerja'}
          </button>
        </div>
      </div>
    </div>
  );
}
