import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useId } from 'react';
import { Mic, LoaderCircle, AlertCircle } from 'lucide-react';
import {
  buildLiveDictationPreview,
  getSpeechRecognitionConstructor,
  mapSpeechErrorToIndonesian,
  mergeDictationText,
} from './voiceDictationUtils';
import { VoiceDictationSession, type DictationStatus } from './voiceDictationSession';
import { PushToSpeakHold, speakKey } from './pushToSpeakHold';
import { debugStep, reportFailure } from '@/shared/utils/fieldworkDiagnostics';

interface VoiceDictationButtonProps {
  /** Current textarea value so dictated chunks append cleanly without overwriting manual edits. */
  value: string;
  /** Callback invoked whenever finalized speech text is appended to the textarea. */
  onChange: (nextValue: string) => void;
  /** BCP-47 speech recognition language code (defaults to Indonesian 'id-ID'). */
  lang?: string;
  /** Optional accessible label describing the target field. */
  fieldLabel?: string;
  /** Visual style preset matching TechnicianWorksheet ('lite') or modal forms ('compact'). */
  variant?: 'lite' | 'compact';
  disabled?: boolean;
  /** Keeps parent save actions blocked until recording and final-result processing finish. */
  onActivityChange?: (active: boolean) => void;
}

export const VoiceDictationButton: React.FC<VoiceDictationButtonProps> = ({
  value,
  onChange,
  lang = 'id-ID',
  fieldLabel = 'catatan observasi',
  variant = 'lite',
  disabled = false,
  onActivityChange,
}) => {
  const [status, setStatus] = useState<DictationStatus>('idle');
  const [interimText, setInterimText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsReview, setNeedsReview] = useState(false);

  const isActive = status !== 'idle';
  const isStopping = status === 'stopping';
  const sessionRef = useRef<VoiceDictationSession | null>(null);
  const holdRef = useRef(new PushToSpeakHold());
  const helpId = useId();
  const stopListening = useCallback(() => sessionRef.current?.stop(), []);
  const latestValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onActivityRef = useRef(onActivityChange);

  useLayoutEffect(() => { latestValueRef.current = value; }, [value]);
  useLayoutEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useLayoutEffect(() => { onActivityRef.current = onActivityChange; }, [onActivityChange]);

  useEffect(() => () => {
    holdRef.current.reset();
    if (sessionRef.current) {
      sessionRef.current.dispose();
      sessionRef.current = null;
      onActivityRef.current?.(false);
    }
  }, []);

  useEffect(() => {
    if (disabled) {
      if (!holdRef.current.cancel(stopListening)) stopListening();
    }
  }, [disabled, stopListening]);

  useEffect(() => {
    const releasePointer = (event: PointerEvent) => {
      holdRef.current.release({ kind: 'pointer', id: event.pointerId }, stopListening);
    };
    const releaseKey = (event: KeyboardEvent) => {
      const key = speakKey(event.key);
      if (key) holdRef.current.release({ kind: 'key', id: key }, stopListening);
    };
    const interrupt = () => { if (!holdRef.current.cancel(stopListening)) stopListening(); };
    const onVisibility = () => { if (document.hidden) interrupt(); };
    // Window listeners also cover pointer capture failure and focus leaving the button.
    window.addEventListener('pointerup', releasePointer, true);
    window.addEventListener('pointercancel', releasePointer, true);
    window.addEventListener('keyup', releaseKey, true);
    window.addEventListener('blur', interrupt);
    window.addEventListener('pagehide', interrupt);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerup', releasePointer, true);
      window.removeEventListener('pointercancel', releasePointer, true);
      window.removeEventListener('keyup', releaseKey, true);
      window.removeEventListener('blur', interrupt);
      window.removeEventListener('pagehide', interrupt);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [stopListening]);

  const showError = useCallback((errorCode: string) => {
    const friendly = mapSpeechErrorToIndonesian(errorCode);
    if (!friendly) return;
    const safeName = /^(not-allowed|service-not-allowed|no-speech|audio-capture|network|language-not-supported|start-failed|stop-failed|stop-timeout|unfinalized-speech)$/.test(errorCode)
      ? errorCode
      : 'unknown';
    // Only a known browser error label is sent to diagnostics; never speech,
    // transcripts, notes, permissions payloads or raw browser error objects.
    const reference = reportFailure('VOICE_DICTATION', { name: safeName }, friendly).code;
    setErrorMessage(`${friendly} (Kode: ${reference})`);
  }, []);

  const startListening = useCallback(() => {
    if (disabled || sessionRef.current) return false;
    setErrorMessage(null);
    setNeedsReview(false);

    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      setErrorMessage('Dikte tidak tersedia di peramban ini. Ketik catatan secara manual.');
      return false;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      const session = new VoiceDictationSession(recognition, {
        onStatus: nextStatus => {
          if (sessionRef.current !== session) return;
          setStatus(nextStatus);
          if (nextStatus === 'starting') onActivityRef.current?.(true);
          if (nextStatus === 'idle') {
            sessionRef.current = null;
            onActivityRef.current?.(false);
          }
        },
        onPreview: preview => {
          if (sessionRef.current !== session) return;
          setInterimText(buildLiveDictationPreview(latestValueRef.current, preview));
        },
        onFinal: transcript => {
          if (sessionRef.current !== session) return;
          const merged = mergeDictationText(latestValueRef.current, transcript);
          latestValueRef.current = merged;
          onChangeRef.current(merged);
        },
        onFinish: ({ error, needsReview: review }) => {
          if (sessionRef.current !== session) return;
          setNeedsReview(review);
          if (error) showError(error);
          else debugStep('VOICE_DICTATION', 'success');
        },
      });
      // Set before start(), including before the browser's async onstart.
      sessionRef.current = session;
      debugStep('VOICE_DICTATION', 'start');
      session.start();
      return sessionRef.current === session;
    } catch {
      sessionRef.current?.dispose();
      sessionRef.current = null;
      setStatus('idle');
      setInterimText('');
      onActivityRef.current?.(false);
      showError('start-failed');
      return false;
    }
  }, [disabled, lang, showError]);

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary || disabled || isStopping) return;
    event.preventDefault();
    if (holdRef.current.begin({ kind: 'pointer', id: event.pointerId }, startListening)) {
      // Prevent the touch scroll/long-press gesture from swallowing the release.
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* window fallback */ }
    }
  };
  const handlePointerEnd = (event: React.PointerEvent<HTMLButtonElement>) => {
    holdRef.current.release({ kind: 'pointer', id: event.pointerId }, stopListening);
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const key = speakKey(event.key);
    if (!key) return;
    event.preventDefault();
    if (!event.repeat && !disabled && !isStopping) {
      holdRef.current.begin({ kind: 'key', id: key }, startListening);
    }
  };
  const handleKeyUp = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const key = speakKey(event.key);
    if (!key) return;
    event.preventDefault();
    holdRef.current.release({ kind: 'key', id: key }, stopListening);
  };

  const buttonClasses =
    variant === 'lite'
      ? isActive && !isStopping
        ? 'inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full bg-rose-600 text-white text-[11px] font-semibold shadow-sm active:scale-[0.98] transition-colors cursor-pointer'
        : 'inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full bg-[var(--tl-primary)] text-[var(--tl-on-primary)] text-[11px] font-semibold active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-45'
      : isActive && !isStopping
        ? 'inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold active:scale-[0.98] transition-colors cursor-pointer'
        : 'inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-lg bg-[#1B4332] text-white text-[11px] font-semibold active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-45';

  return (
    <div className="space-y-1.5" data-testid="voice-dictation-control">
      <div className="flex items-center justify-between gap-2">
        <span
          className={
            variant === 'lite'
              ? 'text-[11px] font-semibold text-[var(--tl-text)]'
              : 'text-[11px] font-semibold text-slate-700'
          }
        >
          Catatan dan Saran
        </span>
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onBlur={() => { holdRef.current.cancel(stopListening); }}
          onClick={event => event.preventDefault()}
          onContextMenu={event => event.preventDefault()}
          disabled={disabled}
          aria-disabled={disabled || isStopping}
          aria-pressed={isActive && !isStopping}
          aria-label={`Tahan untuk bicara: ${fieldLabel}`}
          aria-describedby={helpId}
          data-testid="voice-dictation-btn"
          className={`${buttonClasses} touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 aria-disabled:opacity-60`}
          style={{ WebkitTouchCallout: 'none' }}
        >
          {isActive ? (
            <>
              {isStopping ? <LoaderCircle size={14} className="shrink-0 motion-safe:animate-spin" /> : <Mic size={14} className="shrink-0" />}
              <span>{isStopping ? 'Memproses…' : 'Lepas untuk selesai'}</span>
            </>
          ) : (
            <>
              <Mic size={13} className="shrink-0" />
              <span>Tahan untuk bicara</span>
            </>
          )}
        </button>
      </div>

      <p id={helpId} className="text-[11px] text-[var(--tl-text-variant)]">Tahan tombol saat bicara, lalu lepas. Dengan keyboard, tahan Spasi atau Enter.</p>

      {isActive && (
        <div
          role="status"
          aria-live="polite"
          data-testid="voice-dictation-status"
          className={
            variant === 'lite'
              ? 'rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-900 flex items-start gap-2'
              : 'rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] text-rose-900 flex items-start gap-2'
          }
        >
          <span className="w-2 h-2 rounded-full bg-rose-600 motion-safe:animate-pulse mt-1 shrink-0" />
          <div className="min-w-0 leading-snug">
            <strong className="font-semibold block">
              {status === 'starting' ? 'Mengaktifkan mikrofon…' : isStopping ? 'Memproses ucapan…' : 'Mendengarkan…'}
            </strong>
            <span className="text-rose-800/90 break-words">
              {interimText
                ? `“${interimText}”`
                : isStopping ? 'Tunggu hingga dikte selesai.' : 'Tetap tahan tombol saat berbicara.'}
            </span>
          </div>
        </div>
      )}

      {needsReview && !isActive && (
        <p role="status" className="text-[11px] text-[var(--tl-text-variant)]">
          Periksa kembali hasil dikte sebelum menyimpan.
        </p>
      )}

      {errorMessage && !isActive && (
        <div
          role="alert"
          data-testid="voice-dictation-error"
          className={
            variant === 'lite'
              ? 'rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2'
              : 'rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900 flex items-start gap-2'
          }
        >
          <AlertCircle size={14} className="text-amber-700 shrink-0 mt-0.5" />
          <span className="leading-snug">{errorMessage}</span>
        </div>
      )}
    </div>
  );
};
