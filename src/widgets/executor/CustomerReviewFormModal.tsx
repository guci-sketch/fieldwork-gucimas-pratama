import { normalizePicPhone, PIC_PHONE_ERROR, validPicRole, PIC_ROLE_ERROR } from '@/shared/utils/picContact';
import React, { useRef, useState, useEffect } from 'react';
import { X, RefreshCw, Star, ArrowRight, EyeOff, PenTool, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { PIC_TAGS, MIN_SIGNED_STROKE_PX, canOpenPicEvaluation, buildPicFeedback } from './picReviewIntegrity';
import { debugStep, reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { ConfirmActionModal, useConfirmAction } from './ConfirmActionModal';
import { initializeSignatureCanvas, signaturePointFromRect, type SignatureGeometry } from './signatureCanvas';

interface CustomerReviewFormModalProps {
  initialName?: string;
  initialRole?: string;
  initialPhone?: string;
  projectName?: string;
  onClose: () => void;
  onSubmit: (data: {
    customerName: string;
    customerPhone: string;
    customerFeedback: string;
    customerSignature: string;
  }) => Promise<void>;
}

const QUICK_REVIEW_TAGS = PIC_TAGS;

const RATING_LABELS: Record<number, string> = {
  0: 'Pilih 1–5 bintang.',
  1: 'Sangat Tidak Puas',
  2: 'Tidak Puas',
  3: 'Cukup Puas',
  4: 'Puas',
  5: 'Sangat Puas',
};

export const CustomerReviewFormModal: React.FC<CustomerReviewFormModalProps> = ({
  initialName = '',
  initialRole = 'PIC Utama',
  initialPhone = '',
  projectName,
  onClose,
  onSubmit,
}) => {
  const [step, setStep] = useState<'SIGN_STAGE' | 'STRICT_BLIND_EVAL_STAGE'>('SIGN_STAGE');
  const [name, setName] = useState(initialName);
  const [roleTitle, setRoleTitle] = useState(initialRole);
  const [phone, setPhone] = useState(initialPhone);
  const [lockedSignatureBase64, setLockedSignatureBase64] = useState('');

  // Confidential evaluation state (starts at 0 — wiped immediately on submit)
  const [rating, setRating] = useState<number>(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [feedback, setFeedback] = useState('');

  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<number | null>(null);
  const geometryRef = useRef<SignatureGeometry | null>(null);
  const strokeRef = useRef(0);
  const previousPointRef = useRef<{x:number;y:number} | null>(null);
  const submitLock = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [error, setError] = useState('');
  const { confirmRequest, confirmAction, closeConfirm } = useConfirmAction();

  useEffect(() => { headingRef.current?.focus(); }, [step]);
  // Only the top confirmation may receive focus. The worksheet remains inert underneath.
  useEffect(() => {
    if (confirmRequest) return;
    const guard = (event: FocusEvent) => {
      if (dialogRef.current && !dialogRef.current.closest('[inert]') && !dialogRef.current.contains(event.target as Node)) {
        headingRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('focusin', guard);
    return () => document.removeEventListener('focusin', guard);
  }, [confirmRequest]);

  const trapFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || confirmRequest) return;
    const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), textarea:not(:disabled)'
    ) || []).filter(el => el.getClientRects().length > 0);
    const first = controls[0], last = controls[controls.length - 1];
    if (!first) { event.preventDefault(); headingRef.current?.focus(); return; }
    if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  };


  useEffect(() => {
    if (step !== 'SIGN_STAGE') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!geometryRef.current) geometryRef.current = initializeSignatureCanvas(canvas, 2.6);
  }, [step]);

  const getCoordinates = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !geometryRef.current) return null;
    return signaturePointFromRect(canvas.getBoundingClientRect(), geometryRef.current, e.clientX, e.clientY);
  };

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || drawingRef.current !== null || e.button !== 0) return;
    if (!geometryRef.current) geometryRef.current = initializeSignatureCanvas(canvas, 2.6);
    const ctx = canvas.getContext('2d');
    const point = getCoordinates(e);
    if (!ctx || !point) return;
    drawingRef.current = e.pointerId;
    previousPointRef.current = point;
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    canvas.setPointerCapture(e.pointerId);
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current !== e.pointerId) return;
    const ctx = canvasRef.current?.getContext('2d');
    const point = getCoordinates(e);
    if (!ctx || !point) return;
    const previous = previousPointRef.current;
    if (previous) strokeRef.current += Math.hypot(point.x - previous.x, point.y - previous.y);
    previousPointRef.current = point;
    if (strokeRef.current >= MIN_SIGNED_STROKE_PX) setHasSignature(true);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  };

  const stopDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current !== e.pointerId) return;
    drawingRef.current = null; previousPointRef.current = null;
    if (canvasRef.current?.hasPointerCapture(e.pointerId)) canvasRef.current.releasePointerCapture(e.pointerId);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const geometry = geometryRef.current;
    if (ctx && geometry) ctx.clearRect(0, 0, geometry.width, geometry.height);
    const activePointer = drawingRef.current;
    strokeRef.current = 0; previousPointRef.current = null; drawingRef.current = null;
    if (activePointer !== null && canvas?.hasPointerCapture(activePointer)) canvas.releasePointerCapture(activePointer);
    setHasSignature(false);
  };

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => (prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]));
  };

  const handleProceedToStrictEval = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Nama penandatangan wajib diisi.');
      return;
    }
    if (!validPicRole(roleTitle)) { setError(PIC_ROLE_ERROR); return; }
    if (!normalizePicPhone(phone)) { setError(PIC_PHONE_ERROR); return; }
    if (!hasSignature) {
      setError('Isi tanda tangan terlebih dahulu.');
      return;
    }
    const sigData = canvasRef.current?.toDataURL('image/png') || '';
    if (!canOpenPicEvaluation(name, strokeRef.current, sigData)) { setError('Tanda tangan belum valid. Goreskan ulang tanda tangan pada bidang yang tersedia.'); return; }
    setLockedSignatureBase64(sigData);
    debugStep('PIC_SIGNATURE','success');
    setError('');
    setStep('STRICT_BLIND_EVAL_STAGE');
  };

  const discardAndClose = () => {
    if (submitLock.current) return;
    // Discard private handoff data on cancellation; it is never written to draft storage.
    clearSignature();
    setLockedSignatureBase64('');
    setRating(0); setSelectedTags([]); setFeedback('');
    setError('');
    onClose();
    requestAnimationFrame(() => {
      const launcher = document.querySelector<HTMLButtonElement>('[data-testid="worksheet-sign-action"]');
      if (launcher && !launcher.disabled && !launcher.closest('[inert]')) launcher.focus({ preventScroll: true });
    });
  };

  const handleRequestClose = () => {
    if (submitLock.current) return;
    const signed = step === 'STRICT_BLIND_EVAL_STAGE' || hasSignature || strokeRef.current > 0;
    if (signed) {
      confirmAction({
        tone: 'danger',
        title: 'Batalkan pengesahan?',
        description: 'Tanda tangan dan isian sementara akan dihapus. Anda akan kembali ke lembar kerja.',
        confirmLabel: 'Ya, Batalkan',
        cancelLabel: 'Kembali',
        onConfirm: discardAndClose,
      });
      return;
    }
    discardAndClose();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmRequest && !dialogRef.current?.closest('[inert]')) {
        e.preventDefault();
        e.stopPropagation();
        handleRequestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, hasSignature, confirmRequest, submitting]);

  const handleRequestClearSignature = () => {
    confirmAction({
      tone: 'danger',
      title: 'Hapus Tanda Tangan?',
      description: 'Silakan isi ulang tanda tangan setelah dihapus.',
      confirmLabel: 'Ya, Bersihkan',
      onConfirm: () => clearSignature(),
    });
  };

  const executeFinalStrictSubmit = async () => {
    if (submitLock.current || step !== 'STRICT_BLIND_EVAL_STAGE' || !lockedSignatureBase64) return;
    const normalizedPhone = normalizePicPhone(phone);
    if (!normalizedPhone || !validPicRole(roleTitle)) { setError(!normalizedPhone ? PIC_PHONE_ERROR : PIC_ROLE_ERROR); return; }
    let compiledFeedback: string;
    try { compiledFeedback = buildPicFeedback(rating, roleTitle, selectedTags, feedback); }
    catch { setError('Pilih 1–5 bintang.'); return; }
    submitLock.current = true; setSubmitting(true);
    debugStep('PIC_HANDOFF','start');
    const finalPayload = {
      customerName: name.trim(),
      customerPhone: normalizedPhone,
      customerFeedback: compiledFeedback,
      customerSignature: lockedSignatureBase64,
    };

    setError('');
    try {
      await onSubmit(finalPayload);
      setRating(0);
      setSelectedTags([]);
      setFeedback(''); setLockedSignatureBase64('');
      debugStep('PIC_HANDOFF','success');
    } catch (err) {
      setError(reportFailure('PIC_HANDOFF',err,'Belum dapat melanjutkan. Periksa koneksi dan coba lagi.').message);
      // The PIC may retry this handoff; neither feedback nor signature is queued offline.
    } finally { submitLock.current = false; setSubmitting(false); }
  };

  const handleFinalStrictSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || submitLock.current) return;
    if (step !== 'STRICT_BLIND_EVAL_STAGE' || !lockedSignatureBase64 || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      setError('Pilih 1–5 bintang.');
      return;
    }

    // The report is not submitted yet. The technician must take the final photo.
    void executeFinalStrictSubmit();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#233144]/60 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        ref={dialogRef} inert={!!confirmRequest} onKeyDown={trapFocus} role="dialog" aria-modal="true" aria-labelledby="pic-sign-review-title"
        className="tech-lite-shell bg-[var(--tl-card)] rounded-t-2xl sm:rounded-2xl w-full max-w-[430px] overflow-hidden flex flex-col max-h-[92dvh] shadow-2xl"
      >
        {/* Reference-matched Bottom-Sheet Header */}
        <div className="px-4 pt-4 pb-3 border-b border-[var(--tl-container)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] flex items-center justify-center shrink-0">
              {step === 'SIGN_STAGE' ? <PenTool size={16} /> : <Star size={16} />}
            </div>
            <div className="min-w-0">
              <h2 ref={headingRef} tabIndex={-1} id="pic-sign-review-title" className="text-[14.5px] font-bold text-[var(--tl-text)] leading-tight break-words">
                {step === 'SIGN_STAGE' ? 'Tanda Tangan Pelanggan' : 'Penilaian Layanan'}
              </h2>
              <p className="text-[11px] text-[var(--tl-text-variant)] break-words line-clamp-2 mt-0.5">
                {name ? `${name}${projectName ? ` · ${projectName}` : ''}` : projectName || 'Pengesahan Berita Acara'}
              </p>
            </div>
          </div>
          {step === 'SIGN_STAGE' && (
            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Tutup"
              className="w-11 h-11 rounded-full bg-[var(--tl-container)] flex items-center justify-center text-[var(--tl-text)] hover:bg-[var(--tl-high)] cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <AnimatePresence mode="wait">
          {step === 'SIGN_STAGE' ? (
            <motion.form
              key="sign-stage"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.16 }}
              onSubmit={handleProceedToStrictEval}
              className="overflow-y-auto p-4 sm:p-5 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            >
              {error && (
                <div role="alert" className="px-3.5 py-2.5 bg-[var(--tl-error-container)] rounded-xl text-[var(--tl-on-error-container)] text-xs font-semibold">
                  {error}
                </div>
              )}

              {/* Compact Pre-filled Recipient Info */}
              <div className="grid grid-cols-1 min-[375px]:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pic-sign-name" className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">
                    Nama Penandatangan
                  </label>
                  <input
                    id="pic-sign-name"
                    type="text"
                    aria-required="true"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Nama PIC"
                    className="w-full min-w-0 h-11 px-3 bg-[var(--tl-low)] rounded-lg text-base sm:text-sm font-medium text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="pic-sign-role" className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">
                    Jabatan *
                  </label>
                  <input
                    id="pic-sign-role"
                    type="text" aria-required="true" maxLength={150}
                    value={roleTitle}
                    onChange={e => setRoleTitle(e.target.value)}
                    placeholder="Supervisor GA / PIC"
                    className="w-full min-w-0 h-11 px-3 bg-[var(--tl-low)] rounded-lg text-base sm:text-sm font-medium text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pic-sign-phone" className="block text-[11px] font-semibold text-[var(--tl-text-variant)] mb-1">Nomor WhatsApp PIC *</label>
                <input id="pic-sign-phone" type="tel" inputMode="tel" autoComplete="tel" aria-required="true" maxLength={40}
                  value={phone} onChange={e => setPhone(e.target.value)} placeholder="081234567890"
                  className="w-full min-w-0 h-11 px-3 bg-[var(--tl-low)] rounded-lg text-base sm:text-sm font-medium text-[var(--tl-text)] focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]" />
              </div>

              {/* Touch Signature Canvas Area */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--tl-text-variant)]">
                    Goreskan tanda tangan pada bidang di bawah:
                  </span>
                  {hasSignature && (
                    <button
                      type="button"
                      onClick={handleRequestClearSignature}
                      className="min-h-11 px-2 text-xs font-semibold text-[var(--tl-error)] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <RefreshCw size={13} /> Bersihkan
                    </button>
                  )}
                </div>
                <div className="h-48 rounded-xl bg-white border border-[var(--tl-container)] shadow-inner relative overflow-hidden touch-none">
                  {!hasSignature && (
                    <div className="absolute inset-0 flex items-center justify-center gap-1.5 text-slate-600 pointer-events-none text-xs font-medium">
                      <PenTool size={15} />
                      <span>Tanda tangan di sini</span>
                    </div>
                  )}
                  <canvas
                    ref={canvasRef}
                    onPointerDown={startDrawing}
                    onPointerMove={draw}
                    onPointerUp={stopDrawing}
                    onLostPointerCapture={stopDrawing}
                    onPointerCancel={stopDrawing}
                    aria-label="Bidang tanda tangan pelanggan"
                    className="w-full h-full cursor-crosshair relative z-10"
                    style={{ touchAction: 'none' }}
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleRequestClose}
                  className="flex-1 min-h-[48px] bg-[var(--tl-container)] text-[var(--tl-text)] font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-w-0 px-2 min-h-[48px] bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <span>Konfirmasi Tanda Tangan</span>
                  <ArrowRight size={16} className="shrink-0" />
                </button>
              </div>
            </motion.form>
          ) : (
            <motion.form
              key="strict-eval-stage"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.16 }}
              onSubmit={handleFinalStrictSubmit}
              className="overflow-y-auto p-4 sm:p-5 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            >
              {/* Calm Privacy Assurance */}
              <div className="px-3.5 py-2.5 rounded-xl bg-[var(--tl-low)] flex items-center gap-2.5 text-xs text-[var(--tl-text-variant)]">
                <EyeOff size={16} className="text-[var(--tl-secondary)] shrink-0" />
                <span>Mohon isi sendiri. Hasil penilaian tidak ditampilkan di menu teknisi.</span>
              </div>

              {error && (
                <div role="alert" className="px-3.5 py-2.5 bg-[var(--tl-error-container)] rounded-xl text-[var(--tl-on-error-container)] text-xs font-semibold">
                  {error}
                </div>
              )}

              {/* Confidential Customer Feedback Box */}
              <div className="bg-[var(--tl-low)] p-3 min-[375px]:p-4 rounded-xl space-y-3">
                <span className="text-xs font-bold text-[var(--tl-text)]">Kepuasan Layanan</span>
                <p className="text-xs text-[var(--tl-text-variant)] leading-relaxed">
                  Bagaimana kepuasan Anda terhadap layanan hari ini?
                </p>

                {/* Star Rating */}
                <div className="grid grid-cols-5 gap-1 sm:gap-2 py-1.5">
                  {[1, 2, 3, 4, 5].map(star => {
                    const filled = star <= rating;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => {
                          setError('');
                          setRating(star);
                        }}
                        aria-label={`${star} bintang`} aria-pressed={star === rating} disabled={submitting}
                        className="w-full min-w-0 min-h-11 rounded-xl bg-[var(--tl-card)] flex items-center justify-center shadow-xs active:scale-90 transition-transform cursor-pointer"
                      >
                        <Star
                          size={24}
                          className={
                            filled
                              ? 'fill-[var(--tl-secondary)] text-[var(--tl-secondary)]'
                              : 'text-[var(--tl-outline)]'
                          }
                        />
                      </button>
                    );
                  })}
                </div>

                <p role="status" className="text-center text-xs font-bold text-[var(--tl-secondary)]">
                  {RATING_LABELS[rating]}
                </p>
              </div>

              {/* 4 Quick Positive Tags */}
              <div className="grid grid-cols-2 gap-2">
                {QUICK_REVIEW_TAGS.map(tag => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      aria-pressed={active} disabled={submitting}
                      className={`min-h-11 px-2 rounded-xl text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                        active
                          ? 'bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] shadow-xs'
                          : 'bg-[var(--tl-container)] text-[var(--tl-text-variant)] hover:text-[var(--tl-text)]'
                      }`}
                    >
                      {active ? '✓ ' : ''}{tag}
                    </button>
                  );
                })}
              </div>

              {/* Optional Short Note */}
              <textarea
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                rows={2}
                maxLength={1000}
                disabled={submitting}
                aria-label="Masukan untuk manajemen (opsional)"
                placeholder="Masukan untuk manajemen (opsional)"
                className="w-full p-3 bg-[var(--tl-low)] rounded-xl text-base sm:text-sm text-[var(--tl-text)] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--tl-primary)]"
              />

              <button
                type="submit" disabled={submitting}
                className="w-full min-h-[48px] bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] font-semibold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-transform cursor-pointer"
              >
                <CheckCircle2 size={17} />
                <span>{submitting ? "Memproses…" : "Konfirmasi dan Selesaikan"}</span>
              </button>

              <button type="button" disabled={submitting} onClick={handleRequestClose}
                className="w-full min-h-11 rounded-xl bg-[var(--tl-container)] text-[var(--tl-text)] text-xs font-semibold disabled:opacity-60">
                Batalkan pengesahan
              </button>
              <p className="text-center text-[11px] text-[var(--tl-text-variant)]">
                Setelah konfirmasi, serahkan kembali perangkat kepada teknisi.
              </p>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
      <ConfirmActionModal request={confirmRequest} onClose={closeConfirm} />
    </div>
  );
};
