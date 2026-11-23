import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Compass,
  History,
  Home,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  getMainGuideSectionCards,
  getSpotlightStepsForTopic,
  GuidePageId,
  GuideTopicId,
  isContextualSubpage,
  resolveDefaultTopicForPage,
  SpotlightStep,
  TECH_FULL_TOUR_STEPS,
} from './spotlightGuideSteps';

export const TECH_GUIDE_STORAGE_KEY = 'fw_tech_guide_done_v1';
export { TECH_FULL_TOUR_STEPS as TECH_TOUR_STEPS };
export type { SpotlightStep, GuidePageId, GuideTopicId };

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface TechnicianSpotlightGuideProps {
  mode: 'idle' | 'prompt' | 'tour';
  currentPage: string;
  onNavigatePage: (page: GuidePageId) => void;
  onAcceptTour: (topic?: GuideTopicId) => void;
  onDismiss: () => void;
  onComplete: () => void;
}

const SECTION_ICONS: Record<'home' | 'jobs' | 'history' | 'profile', React.ReactNode> = {
  home: <Home size={14} />,
  jobs: <ClipboardList size={14} />,
  history: <History size={14} />,
  profile: <User size={14} />,
};

export const TechnicianSpotlightGuide: React.FC<TechnicianSpotlightGuideProps> = ({
  mode,
  currentPage,
  onNavigatePage,
  onAcceptTour,
  onDismiss,
  onComplete,
}) => {
  const [selectedTopic, setSelectedTopic] = useState<GuideTopicId>('all');
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  const isSubpage = isContextualSubpage(currentPage);
  const mainSectionCards = useMemo(() => getMainGuideSectionCards(), []);

  // Reset topic to match context whenever prompt opens
  useEffect(() => {
    if (mode === 'prompt') {
      setSelectedTopic(resolveDefaultTopicForPage(currentPage));
      setStepIndex(0);
    } else if (mode === 'idle') {
      setTargetRect(null);
    }
  }, [mode, currentPage]);

  const activeSteps = useMemo(() => {
    const resolved = getSpotlightStepsForTopic(selectedTopic);
    return resolved.length > 0 ? resolved : TECH_FULL_TOUR_STEPS;
  }, [selectedTopic]);

  const safeIndex = Math.min(stepIndex, Math.max(0, activeSteps.length - 1));
  const currentStep = activeSteps[safeIndex];

  // Auto-navigate between main tabs when the active spotlight step belongs to another tab
  useEffect(() => {
    if (mode !== 'tour' || !currentStep) return;
    const mainTabs: GuidePageId[] = ['home', 'jobs', 'history', 'profile'];
    if (mainTabs.includes(currentStep.page) && currentPage !== currentStep.page) {
      onNavigatePage(currentStep.page);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [mode, currentStep, currentPage, onNavigatePage]);

  const measureCurrentTarget = useCallback(() => {
    if (mode !== 'tour' || !currentStep) {
      setTargetRect(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ width: vw, height: vh });

    const el = document.querySelector(`[data-tour="${currentStep.target}"]`) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setTargetRect(null);
      return;
    }

    const pad = 6;
    const top = Math.max(4, r.top - pad);
    const left = Math.max(4, r.left - pad);
    const right = Math.min(vw - 4, r.right + pad);
    const bottom = Math.min(vh - 4, r.bottom + pad);

    setTargetRect({
      top,
      left,
      width: Math.max(24, right - left),
      height: Math.max(24, bottom - top),
    });
  }, [mode, currentStep]);

  // Scroll target smoothly into view & re-measure across tab transitions
  useLayoutEffect(() => {
    if (mode !== 'tour' || !currentStep) return;

    const scrollAndMeasure = () => {
      const el = document.querySelector(`[data-tour="${currentStep.target}"]`) as HTMLElement | null;
      if (el) {
        const rect = el.getBoundingClientRect();
        const isStickyBottom =
          currentStep.target.startsWith('nav-') || currentStep.target === 'summary-actions';
        const isTopHeader = currentStep.target === 'header-status';

        if (!isStickyBottom && !isTopHeader) {
          const outOfView = rect.top < 72 || rect.bottom > window.innerHeight - 185;
          if (outOfView) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        } else if (isTopHeader && window.scrollY > 20) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
      measureCurrentTarget();
    };

    scrollAndMeasure();
    const t0 = window.setTimeout(scrollAndMeasure, 70);
    const t1 = window.setTimeout(measureCurrentTarget, 220);
    const t2 = window.setTimeout(measureCurrentTarget, 440);

    const handleReposition = () => measureCurrentTarget();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [mode, currentStep, currentPage, measureCurrentTarget]);

  // Escape key closes prompt or tour safely
  useEffect(() => {
    if (mode === 'idle') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onDismiss]);

  if (mode === 'idle') return null;

  const startTopicTour = (topic: GuideTopicId) => {
    setSelectedTopic(topic);
    setStepIndex(0);
    onAcceptTour(topic);
  };

  // =========================================================================
  // PHASE 1: STRUCTURED OPT-IN GUIDE HUB / CONTEXTUAL PROMPT
  // =========================================================================
  if (mode === 'prompt') {
    const contextualSteps = isSubpage ? getSpotlightStepsForTopic(currentPage) : [];
    const contextualHeading =
      currentPage === 'worksheet'
        ? 'Panduan Form Laporan Kerja'
        : 'Panduan Ringkasan & PDF';
    const contextualDesc =
      currentPage === 'worksheet'
        ? 'Pelajari penguncian form AR/PCO, simpan lokasi GPS, input temuan, dikte suara, hingga tanda tangan.'
        : 'Pelajari peta mini koordinat GPS, galeri foto & pengesahan digital, serta unduh PDF offline dan kirim WA.';

    return (
      <AnimatePresence>
        <div
          className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#070c12]/72 backdrop-blur-xs"
          onClick={onDismiss}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guide-prompt-title"
            data-testid="spotlight-guide-prompt"
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={e => e.stopPropagation()}
            className="tech-lite-shell bg-[var(--tl-card)] text-[var(--tl-text)] border border-[var(--tl-border)] rounded-t-3xl sm:rounded-2xl w-full max-w-[390px] shadow-2xl overflow-hidden"
          >
            <div className="px-5 pt-5 pb-4 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[var(--tl-secondary-container)] text-[var(--tl-on-secondary-container)] border border-[var(--tl-border)] flex items-center justify-center shrink-0">
                    <Compass size={20} />
                  </div>
                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--tl-secondary)]">
                      Panduan Interaktif
                    </span>
                    <h2
                      id="guide-prompt-title"
                      className="text-[16px] font-bold text-[var(--tl-text)] leading-snug"
                    >
                      {isSubpage ? contextualHeading : 'Panduan Semua Fitur Fieldwork'}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Tutup ajakan panduan"
                  className="w-8 h-8 rounded-lg bg-[var(--tl-low)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-[var(--tl-text-variant)] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X size={15} />
                </button>
              </div>

              <p className="text-[12.5px] text-[var(--tl-text-variant)] leading-relaxed">
                {isSubpage
                  ? contextualDesc
                  : 'Setiap fitur utama akan disorot satu per satu sambil berpindah otomatis antar menu agar cepat dipahami di lapangan.'}
              </p>

              {isSubpage ? (
                <div className="rounded-xl border border-[var(--tl-border)] bg-[var(--tl-low)] divide-y divide-[var(--tl-border)] overflow-hidden">
                  {contextualSteps.map((step, idx) => (
                    <div key={step.id} className="px-3 py-2 flex items-center gap-2.5 text-[12px]">
                      <span className="w-5 h-5 rounded-md bg-[var(--tl-card)] border border-[var(--tl-border)] text-[10.5px] font-mono font-bold text-[var(--tl-primary)] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-semibold text-[var(--tl-text)] truncate">
                        {step.title}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--tl-text-variant)]">
                    <span>Pilih Bagian atau Jalankan Semua</span>
                    <span className="font-mono text-[var(--tl-secondary)]">
                      {TECH_FULL_TOUR_STEPS.length} Langkah
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {mainSectionCards.map(sec => (
                      <button
                        key={sec.id}
                        type="button"
                        data-testid={`guide-topic-${sec.id}`}
                        onClick={() => startTopicTour(sec.id)}
                        className="p-2.5 rounded-xl bg-[var(--tl-low)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-left transition-colors cursor-pointer flex flex-col justify-start gap-1"
                      >
                        <div className="w-full flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[var(--tl-text)]">
                            <span className="text-[var(--tl-secondary)]">
                              {SECTION_ICONS[sec.id as 'home' | 'jobs' | 'history' | 'profile']}
                            </span>
                            <span>{sec.label}</span>
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-[var(--tl-text-variant)]">
                            {sec.stepCount}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[var(--tl-text-variant)] leading-snug line-clamp-2">
                          {sec.subtitle}
                        </p>
                      </button>
                    ))}
                  </div>
                  <div className="rounded-xl bg-[var(--tl-low)] border border-[var(--tl-border)] px-3 py-2 flex items-center gap-2 text-[11.5px] text-[var(--tl-text-variant)]">
                    <Sparkles size={13} className="text-[var(--tl-secondary)] shrink-0" />
                    <span>
                      Panduan Form Laporan &amp; PDF juga tersedia lewat tombol <strong>?</strong> saat membuka tugas.
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 pt-2.5 pb-6 sm:pb-5 border-t border-[var(--tl-border)] bg-[var(--tl-low)]/50 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onDismiss}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[var(--tl-card)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-[var(--tl-text)] text-[12.5px] font-semibold cursor-pointer"
              >
                Lewati dulu
              </button>
              <button
                type="button"
                data-testid="guide-start-all-btn"
                onClick={() => startTopicTour(isSubpage ? currentPage : 'all')}
                className="flex-[1.45] min-h-[42px] px-4 rounded-xl bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] cursor-pointer"
              >
                <span>{isSubpage ? 'Mulai Panduan Ini' : 'Mulai Panduan Lengkap'}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </motion.div>
        </div>
      </AnimatePresence>
    );
  }

  // =========================================================================
  // PHASE 2: INTERACTIVE SPOTLIGHT OVERLAY (DIMMED BLACK + CRISP WHITE FOCUS)
  // =========================================================================
  const totalSteps = activeSteps.length;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex >= totalSteps - 1;
  const progressPct = Math.round(((safeIndex + 1) / totalSteps) * 100);

  // Smart tooltip vertical placement (never hides the highlighted target or overflows screen)
  const tooltipStyle: { left: number; width: number; top?: number; bottom?: number } = (() => {
    const horizontalMargin = 12;
    const cardWidth = Math.min(366, viewport.width - horizontalMargin * 2);
    const left = Math.max(horizontalMargin, Math.round((viewport.width - cardWidth) / 2));

    if (!targetRect) {
      return { left, width: cardWidth, bottom: 24 };
    }

    const spaceBelow = viewport.height - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;

    if (spaceBelow >= 230 || (spaceBelow >= spaceAbove && spaceBelow >= 185)) {
      return {
        left,
        width: cardWidth,
        top: Math.min(viewport.height - 220, targetRect.top + targetRect.height + 14),
      };
    }

    if (spaceAbove >= 210) {
      return {
        left,
        width: cardWidth,
        bottom: Math.max(16, viewport.height - targetRect.top + 14),
      };
    }

    return {
      left,
      width: cardWidth,
      bottom: 16,
    };
  })();

  return (
    <div
      className="fixed inset-0 z-[150] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      data-testid="spotlight-guide-overlay"
      aria-label={`Panduan Aplikasi: ${currentStep.title}`}
    >
      {/* Dimmed Black Backdrop with Crisp Cutout Window over the Focused Feature */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        width={viewport.width}
        height={viewport.height}
        aria-hidden="true"
      >
        <defs>
          <mask id="tech-spotlight-cutout-mask">
            <rect x="0" y="0" width={viewport.width} height={viewport.height} fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="16"
                ry="16"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.width}
          height={viewport.height}
          fill="rgba(5, 9, 15, 0.84)"
          mask="url(#tech-spotlight-cutout-mask)"
        />
      </svg>

      {/* Bright White Spotlight Ring Framing the Focused Element */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none rounded-2xl transition-all duration-200 ease-out"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            border: '2.5px solid #ffffff',
            boxShadow: '0 0 0 4px rgba(255, 255, 255, 0.22), 0 12px 32px rgba(0, 0, 0, 0.5)',
          }}
        />
      )}

      {/* Floating Crisp Explanation Card */}
      <motion.div
        key={currentStep.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        style={tooltipStyle}
        data-testid="spotlight-guide-card"
        className="fixed z-[151] tech-lite-shell bg-[var(--tl-card)] text-[var(--tl-text)] rounded-2xl shadow-2xl border border-[var(--tl-border-strong)] overflow-hidden"
      >
        {/* Thin Progress Bar */}
        <div className="h-1 w-full bg-[var(--tl-low)]">
          <div
            className="h-full bg-[var(--tl-secondary)] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-4 space-y-3">
          {/* Section Label + Step Counter & Close */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--tl-border)]">
            <div className="flex items-center gap-1.5 min-w-0 text-[11.5px]">
              <span
                data-testid="spotlight-section-label"
                className="font-bold text-[var(--tl-primary)] dark:text-[var(--tl-secondary)] truncate"
              >
                {currentStep.sectionLabel}
              </span>
              <span className="text-[var(--tl-outline)]">·</span>
              <span
                data-testid="spotlight-step-counter"
                className="font-mono font-semibold text-[var(--tl-text-variant)] shrink-0"
              >
                {safeIndex + 1}/{totalSteps}
              </span>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Tutup panduan"
              className="w-7 h-7 rounded-lg bg-[var(--tl-low)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-[var(--tl-text-variant)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X size={14} />
            </button>
          </div>

          {/* Everyday Indonesian Title & Copy */}
          <div className="space-y-1.5">
            <h3 className="text-[15px] font-bold leading-snug text-[var(--tl-text)]">
              {currentStep.title}
            </h3>
            <p className="text-[12.5px] leading-relaxed text-[var(--tl-text-variant)]">
              {currentStep.description}
            </p>
            {currentStep.tip && (
              <p className="text-[11.5px] leading-snug text-[var(--tl-primary)] dark:text-[var(--tl-on-secondary-container)] bg-[var(--tl-low)] border border-[var(--tl-border)] rounded-lg px-2.5 py-1.5">
                Tip: {currentStep.tip}
              </p>
            )}
          </div>

          {/* Incremental Controls */}
          <div className="pt-1 flex items-center justify-between gap-2">
            {isFirst ? (
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--tl-border)] text-[12px] font-semibold text-[var(--tl-text-variant)] hover:bg-[var(--tl-low)] cursor-pointer"
              >
                Lewati
              </button>
            ) : (
              <button
                type="button"
                data-testid="spotlight-prev-btn"
                onClick={() => setStepIndex(i => Math.max(0, i - 1))}
                className="min-h-[40px] px-3 rounded-xl bg-[var(--tl-low)] hover:bg-[var(--tl-container)] border border-[var(--tl-border)] text-[12px] font-semibold text-[var(--tl-text)] inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Kembali</span>
              </button>
            )}

            <button
              type="button"
              data-testid="spotlight-next-btn"
              onClick={() => {
                if (isLast) {
                  onComplete();
                } else {
                  setStepIndex(i => Math.min(totalSteps - 1, i + 1));
                }
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[var(--tl-primary)] hover:bg-[var(--tl-primary-container)] text-[var(--tl-on-primary)] text-[12.5px] font-bold inline-flex items-center gap-1.5 shadow-sm active:scale-[0.98] cursor-pointer"
            >
              {isLast ? (
                <>
                  <Check size={14} />
                  <span>Selesai, Mengerti</span>
                </>
              ) : (
                <>
                  <span>Lanjut</span>
                  <ArrowRight size={14} />
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
