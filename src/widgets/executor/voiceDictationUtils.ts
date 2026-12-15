/**
 * Pure helper utilities for hands-free voice-to-text dictation in technician report forms.
 * Kept framework-agnostic for deterministic unit testing with node:test.
 */

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string; message?: string }) => void) | null;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
}

export interface SpeechRecognitionResultEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    length: number;
    [index: number]: { transcript: string; confidence?: number };
  }>;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

/**
 * Returns the browser's SpeechRecognition constructor if supported, otherwise null.
 */
export function getSpeechRecognitionConstructor(
  win: Record<string, unknown> | undefined = typeof window !== 'undefined'
    ? (window as unknown as Record<string, unknown>)
    : undefined
): SpeechRecognitionConstructor | null {
  if (!win) return null;
  const ctor = (win.SpeechRecognition || win.webkitSpeechRecognition) as
    | SpeechRecognitionConstructor
    | undefined;
  return typeof ctor === 'function' ? ctor : null;
}

export function isSpeechRecognitionSupported(
  win: Record<string, unknown> | undefined = typeof window !== 'undefined'
    ? (window as unknown as Record<string, unknown>)
    : undefined
): boolean {
  return getSpeechRecognitionConstructor(win) !== null;
}

/**
 * Capitalizes the first alphabetic character of a dictated phrase.
 */
export function capitalizeFirstChar(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Merges a newly finalized dictated transcript chunk onto existing textarea content
 * with clean spacing and natural sentence capitalization.
 */
export function mergeDictationText(existingText: string, finalTranscript: string): string {
  const cleanChunk = finalTranscript.replace(/\s+/g, ' ').trim();
  if (!cleanChunk) return existingText;

  if (!existingText || !existingText.trim()) {
    return capitalizeFirstChar(cleanChunk);
  }

  const endsWithWhitespace = /\s$/.test(existingText);
  const trimmedEnd = existingText.trimEnd();
  const startsNewSentence = /[.!?\n]$/.test(trimmedEnd);

  const formattedChunk = startsNewSentence ? capitalizeFirstChar(cleanChunk) : cleanChunk;
  const separator = endsWithWhitespace ? '' : ' ';

  return `${existingText}${separator}${formattedChunk}`;
}

/**
 * Builds a clean preview string combining committed text and in-progress interim speech.
 */
export function buildLiveDictationPreview(baseText: string, interimTranscript: string): string {
  const cleanInterim = interimTranscript.replace(/\s+/g, ' ').trim();
  if (!cleanInterim) return '';
  if (!baseText.trim()) return capitalizeFirstChar(cleanInterim);
  return cleanInterim;
}

/**
 * Extracts finalized and interim transcript strings from a Web Speech API result event.
 */
export function extractSpeechEventTranscripts(event: SpeechRecognitionResultEventLike): {
  finalText: string;
  interimText: string;
} {
  const finalParts: string[] = [];
  const interimParts: string[] = [];

  for (let i = event.resultIndex; i < event.results.length; i += 1) {
    const result = event.results[i];
    const transcript = result?.[0]?.transcript ?? '';
    if (!transcript.trim()) continue;
    if (result.isFinal) {
      finalParts.push(transcript.trim());
    } else {
      interimParts.push(transcript.trim());
    }
  }

  return {
    finalText: finalParts.join(' ').trim(),
    interimText: interimParts.join(' ').trim(),
  };
}

/** Allow the browser ASR to settle its current phrase before committing it. */
export const DICTATION_SETTLE_MS = 350;
export const DICTATION_STOP_TIMEOUT_MS = 2000;

type FinalSegment = { text: string; confidence?: number };

function cleanSpeech(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * The Web Speech result list is a session-wide snapshot, not an append-only event.
 * Result indexes are unique within that session; final indexes remain stable.
 * Never compare against existing typed text or against another final index: a
 * technician may intentionally repeat a word in a different utterance.
 */
export class DictationResultBuffer {
  private committed = new Set<number>();
  private pending = new Map<number, FinalSegment>();
  private interim = '';
  private lowConfidence = false;

  consume(event: SpeechRecognitionResultEventLike): { changed: boolean; preview: string } {
    let changed = false;
    const interimParts: string[] = [];

    // Scan the complete snapshot rather than trusting resultIndex alone. Some
    // browsers replay previously delivered finals when interim results change.
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      const best = result?.[0];
      const text = cleanSpeech(best?.transcript ?? '');
      if (!text) continue;

      if (result.isFinal) {
        if (this.committed.has(i)) continue;
        const previous = this.pending.get(i);
        // Defensively accept a revision of a still-buffered final at the same
        // index, rather than duplicating it.
        if (!previous || previous.text !== text || previous.confidence !== best.confidence) {
          this.pending.set(i, { text, confidence: best.confidence });
          changed = true;
        }
      } else if (!this.committed.has(i) && !this.pending.has(i)) {
        interimParts.push(text);
      }
    }

    const interim = interimParts.join(' ');
    if (this.interim !== interim) changed = true;
    this.interim = interim;
    return { changed, preview: this.preview };
  }

  get preview(): string {
    return [...this.pending.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, segment]) => segment.text)
      .concat(this.interim ? [this.interim] : [])
      .join(' ');
  }

  get hasInterim(): boolean {
    return Boolean(this.interim);
  }

  get hasPending(): boolean {
    return this.pending.size > 0;
  }

  get needsReview(): boolean {
    return this.lowConfidence;
  }

  flush(): string {
    const segments = [...this.pending.entries()].sort(([a], [b]) => a - b);
    this.pending.clear();
    for (const [index, segment] of segments) {
      this.committed.add(index);
      // Some engines return 0 when confidence is unavailable. Do not discard
      // valid text; use positive low confidence only as an advisory.
      if (typeof segment.confidence === 'number' && segment.confidence > 0 && segment.confidence < 0.45) {
        this.lowConfidence = true;
      }
    }
    return segments.map(([, segment]) => segment.text).join(' ');
  }
}

/**
 * Maps Web Speech API error codes into friendly, everyday Indonesian messages for field technicians.
 */
export function mapSpeechErrorToIndonesian(errorCode?: string | null): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Izin mikrofon ditolak. Izinkan akses mikrofon atau ketik catatan.';
    case 'no-speech':
      return 'Suara belum terdengar. Dekatkan mikrofon atau ketik catatan.';
    case 'audio-capture':
      return 'Mikrofon tidak terdeteksi. Periksa perangkat atau ketik catatan.';
    case 'network':
      return 'Koneksi internet terputus. Coba lagi atau ketik catatan.';
    case 'aborted':
      return '';
    case 'unfinalized-speech':
      return 'Bagian akhir ucapan belum selesai dikenali. Periksa catatan.';
    case 'stop-timeout':
      return 'Dikte belum selesai diproses. Periksa catatan lalu coba lagi.';
    case 'language-not-supported':
      return 'Bahasa dikte tidak didukung. Ketik catatan secara manual.';
    default:
      return 'Dikte suara terhenti. Coba lagi atau ketik catatan.';
  }
}
