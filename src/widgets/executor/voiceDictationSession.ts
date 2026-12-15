import {
  DICTATION_SETTLE_MS,
  DICTATION_STOP_TIMEOUT_MS,
  DictationResultBuffer,
  type SpeechRecognitionLike,
} from './voiceDictationUtils';

export type DictationStatus = 'starting' | 'listening' | 'stopping' | 'idle';

interface SessionCallbacks {
  onStatus: (status: DictationStatus) => void;
  onPreview: (text: string) => void;
  onFinal: (text: string) => void;
  onFinish: (result: { error?: string; needsReview: boolean }) => void;
}

type Timer = ReturnType<typeof setTimeout>;
interface Timers {
  set: (callback: () => void, delayMs: number) => Timer;
  clear: (id: Timer) => void;
}

const defaultTimers: Timers = { set: (callback, ms) => setTimeout(callback, ms), clear: id => clearTimeout(id) };

/** Single-use recognizer lifecycle. No stale events can affect a new session. */
export class VoiceDictationSession {
  private status: DictationStatus = 'idle';
  private used = false;
  private settleTimer?: Timer;
  private stopTimer?: Timer;
  private buffer = new DictationResultBuffer();

  constructor(
    private readonly recognition: SpeechRecognitionLike,
    private readonly callbacks: SessionCallbacks,
    private readonly timers: Timers = defaultTimers,
  ) {}

  start(): void {
    if (this.used) return;
    this.used = true;
    this.setStatus('starting');
    const rec = this.recognition;
    rec.onstart = () => {
      if (this.status === 'starting') this.setStatus('listening');
      else if (this.status === 'stopping') {
        // A permission prompt can delay onstart until after the user let go.
        // Request stop again as soon as the recognizer actually starts.
        try { rec.stop(); } catch { this.finish('stop-failed', true); }
      }
    };
    rec.onresult = event => {
      if (this.status === 'idle') return;
      const { changed, preview } = this.buffer.consume(event);
      this.callbacks.onPreview(preview);
      if (this.buffer.hasPending && (changed || this.settleTimer === undefined)) {
        this.clearSettle();
        // Only finalized segments can reach persistent form text. Interim
        // revisions are shown separately and may still change or disappear.
        this.settleTimer = this.timers.set(() => {
          this.settleTimer = undefined;
          if (this.status !== 'idle') this.flush();
        }, DICTATION_SETTLE_MS);
      }
    };
    rec.onend = () => this.finish();
    rec.onerror = event => {
      // An aborted permission request/stop is expected; unexpected failures
      // retain anything already finalized and provide a manual fallback.
      this.finish(event?.error ?? 'unknown', true);
    };

    try {
      rec.start();
    } catch {
      this.finish('start-failed', true);
    }
  }

  stop(): void {
    if (this.status === 'idle' || this.status === 'stopping') return;
    this.setStatus('stopping');
    try {
      // Unlike abort(), stop() asks the recognizer to deliver the last final
      // result from audio already captured. Keep handlers alive until onend.
      this.recognition.stop();
      if ((this.status as DictationStatus) === 'stopping') {
        this.stopTimer = this.timers.set(() => this.finish('stop-timeout', true), DICTATION_STOP_TIMEOUT_MS);
      }
    } catch {
      this.finish('stop-failed', true);
    }
  }

  /** Unmount/discard: cancel timers and detach all handlers without emitting UI updates. */
  dispose(): void {
    if (this.status === 'idle') return;
    this.status = 'idle';
    this.clearSettle();
    this.clearStop();
    this.detach();
    this.abort();
  }

  private finish(error?: string, abort = false): void {
    if (this.status === 'idle') return;
    this.status = 'idle';
    this.clearSettle();
    this.clearStop();
    this.detach();
    if (abort) this.abort();
    // Flush before reporting idle, so form submit guards cannot release while
    // final text is still waiting in a delayed callback.
    this.flush();
    this.callbacks.onPreview('');
    this.callbacks.onFinish({
      error: (!error || error === 'aborted') && this.buffer.hasInterim ? 'unfinalized-speech' : error,
      needsReview: this.buffer.needsReview,
    });
    this.callbacks.onStatus('idle');
  }

  private setStatus(status: DictationStatus): void {
    this.status = status;
    this.callbacks.onStatus(status);
  }

  private flush(): void {
    const finalText = this.buffer.flush();
    if (finalText) this.callbacks.onFinal(finalText);
    this.callbacks.onPreview(this.buffer.preview);
  }

  private clearSettle(): void {
    if (this.settleTimer !== undefined) this.timers.clear(this.settleTimer);
    this.settleTimer = undefined;
  }

  private clearStop(): void {
    if (this.stopTimer !== undefined) this.timers.clear(this.stopTimer);
    this.stopTimer = undefined;
  }

  private detach(): void {
    const rec = this.recognition;
    rec.onstart = null;
    rec.onresult = null;
    rec.onend = null;
    rec.onerror = null;
  }

  private abort(): void {
    try {
      if (typeof this.recognition.abort === 'function') this.recognition.abort();
      else this.recognition.stop();
    } catch {
      // Already idle or disallowed by the browser.
    }
  }
}
