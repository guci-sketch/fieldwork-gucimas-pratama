import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, ShieldAlert, X } from 'lucide-react';
import { MODAL_BACKDROP_VARIANTS, MODAL_PANEL_VARIANTS } from '@/shared/lib/motion';

export type ConfirmActionTone = 'danger' | 'warning' | 'primary';

export interface ConfirmActionDetail {
  label: string;
  value: string;
}

export interface ConfirmActionRequest {
  title: string;
  description: string;
  details?: ConfirmActionDetail[];
  previewText?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmActionTone;
  /** Optional external URL (e.g. WhatsApp wa.me link) rendered as a native anchor to stay iframe-safe without window.open */
  confirmHref?: string;
  onConfirm?: () => void | Promise<void>;
}

interface ConfirmActionModalProps {
  request: ConfirmActionRequest | null;
  onClose: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({ request, onClose }) => {
  const [isPending, setIsPending] = useState(false);
  const pendingLock = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const lastFocus = useRef<HTMLElement | null>(null);
  const open = !!request;

  useEffect(() => {
    if (!open) {
      pendingLock.current = false;
      setIsPending(false);
      return;
    }
    lastFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus({ preventScroll: true });
    return () => {
      const target = lastFocus.current;
      requestAnimationFrame(() => {
        if (target?.isConnected && !target.closest('[inert], [aria-hidden="true"], [hidden]') &&
            !target.matches(':disabled') && (document.activeElement === document.body || panelRef.current?.contains(document.activeElement))) {
          target.focus({ preventScroll: true });
        }
      });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const enabledControls = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], textarea:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]'
    ) || []).filter(el => el.getClientRects().length);
    const focusInside = () => (enabledControls()[0] ?? panelRef.current)?.focus({ preventScroll: true });
    const handleKeyDown = (e: KeyboardEvent) => {
      const panel = panelRef.current;
      if (!panel || panel.closest('[inert]')) return;
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!pendingLock.current) onClose();
      }
      if (e.key === 'Tab') {
        const controls = enabledControls(), first = controls[0], last = controls[controls.length - 1];
        const active = document.activeElement;
        if (!first || !panel.contains(active)) { e.preventDefault(); focusInside(); }
        else if (e.shiftKey && (active === first || active === panel)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (active === last || active === panel)) { e.preventDefault(); first.focus(); }
      }
    };
    const handleFocus = (event: FocusEvent) => {
      if (panelRef.current && !panelRef.current.closest('[inert]') &&
          !panelRef.current.contains(event.target as Node)) focusInside();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', handleFocus);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', handleFocus);
    };
  }, [open, onClose]);

  useEffect(() => { if (isPending) panelRef.current?.focus({ preventScroll: true }); }, [isPending]);

  const handleConfirmClick = async () => {
    if (!request || pendingLock.current) return;
    if (!request.onConfirm) {
      onClose();
      return;
    }
    pendingLock.current = true;
    setIsPending(true);
    try {
      await request.onConfirm();
      onClose();
    } catch {
      // Errors are surfaced by upstream handlers; unlock modal cleanly
      pendingLock.current = false;
      setIsPending(false);
    }
  };

  const tone: ConfirmActionTone = request?.tone || 'primary';

  const iconContainerClass =
    tone === 'danger'
      ? 'bg-[var(--tl-error-container)] text-[var(--tl-on-error-container)]'
      : tone === 'warning'
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
      : 'bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)]';

  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-red-700 hover:bg-red-800 text-white'
      : tone === 'warning'
      ? 'bg-amber-800 hover:bg-amber-900 text-white'
      : 'bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)]';

  const IconComp =
    tone === 'danger' ? ShieldAlert : tone === 'warning' ? AlertTriangle : CheckCircle2;

  return (
    <>
      {request && (
        <motion.div
          variants={MODAL_BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-[140] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#0d1c2e]/65 backdrop-blur-xs"
          onClick={() => {
            if (!pendingLock.current) onClose();
          }}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            aria-busy={isPending}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            variants={MODAL_PANEL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={e => e.stopPropagation()}
            className="tech-lite-shell bg-[var(--tl-card)] text-[var(--tl-text)] rounded-t-3xl sm:rounded-2xl w-full max-w-[400px] shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            {/* Header & Close */}
            <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${iconContainerClass}`}
                >
                  <IconComp size={22} />
                </div>
                <div className="min-w-0 pt-0.5">
                  <h2
                    id={titleId}
                    className="text-[15.5px] font-extrabold text-[var(--tl-text)] leading-snug"
                  >
                    {request.title}
                  </h2>
                  <p
                    id={descriptionId}
                    className="text-xs text-[var(--tl-text-variant)] leading-relaxed mt-1"
                  >
                    {request.description}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isPending}
                onClick={onClose}
                aria-label="Tutup dialog konfirmasi"
                className="w-8 h-8 rounded-full bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-text-variant)] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>

            {/* Optional Summary Details Box */}
            {request.details && request.details.length > 0 && (
              <div className="px-5 pb-3">
                <div className="rounded-xl bg-[var(--tl-low)] p-3 space-y-1.5 text-xs">
                  {request.details.map(item => (
                    <div key={item.label} className="flex items-start justify-between gap-3">
                      <span className="text-[var(--tl-text-variant)] shrink-0">{item.label}</span>
                      <strong className="text-[var(--tl-text)] font-bold text-right break-words">
                        {item.value}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {request.previewText && <div className="px-5 pb-3">
              <label className="block mb-1 text-xs font-semibold text-[var(--tl-text)]">Pratinjau pesan</label>
              <textarea aria-label="Pratinjau pesan" readOnly value={request.previewText}
                className="w-full h-32 max-h-[24vh] resize-none p-3 rounded-xl bg-[var(--tl-low)] text-[var(--tl-text)] text-sm leading-relaxed" />
            </div>}
            {/* Footer Action Buttons (Thumb-friendly min-h-[46px]) */}
            <div className="px-5 pt-2 pb-6 sm:pb-5 flex items-center gap-2.5">
              <button
                ref={cancelRef}
                type="button"
                disabled={isPending}
                onClick={onClose}
                className="flex-1 min-h-[46px] px-3 rounded-xl bg-[var(--tl-low)] hover:bg-[var(--tl-container)] text-[var(--tl-text)] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {request.cancelLabel || 'Batal'}
              </button>

              {request.confirmHref ? (
                <a
                  href={request.confirmHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (request.onConfirm) {
                      void request.onConfirm();
                    }
                    onClose();
                  }}
                  className={`flex-[1.35] min-h-[46px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all ${confirmBtnClass}`}
                >
                  <span>{request.confirmLabel || 'Ya, Lanjutkan'}</span>
                  <ExternalLink size={14} />
                </a>
              ) : (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleConfirmClick}
                  className={`flex-[1.35] min-h-[46px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 ${confirmBtnClass}`}
                >
                  {isPending && <Loader2 size={15} className="animate-spin" />}
                  <span>{isPending ? 'Memproses...' : request.confirmLabel || 'Ya, Lanjutkan'}</span>
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </>
  );
};

/**
 * Reusable declarative confirmation hook for Technician action buttons.
 * Keeps component state clean without duplicating modal markup.
 */
export function useConfirmAction() {
  const [request, setRequest] = useState<ConfirmActionRequest | null>(null);

  const confirmAction = useCallback((req: ConfirmActionRequest) => {
    setRequest(req);
  }, []);

  const closeConfirm = useCallback(() => {
    setRequest(null);
  }, []);

  return {
    confirmRequest: request,
    confirmAction,
    closeConfirm,
  };
}
