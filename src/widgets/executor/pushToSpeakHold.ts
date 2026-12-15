/** One physical press owns a dictation session. Other fingers/keys cannot end it. */
export type SpeakTrigger = { kind: 'pointer'; id: number } | { kind: 'key'; id: 'Space' | 'Enter' };

export class PushToSpeakHold {
  private owner: SpeakTrigger | null = null;

  begin(trigger: SpeakTrigger, start: () => boolean): boolean {
    if (this.owner) return false;
    this.owner = trigger;
    try {
      if (start()) return true;
    } catch (error) {
      this.owner = null;
      throw error;
    }
    this.owner = null;
    return false;
  }

  release(trigger: SpeakTrigger, stop: () => void): boolean {
    if (!this.owner || this.owner.kind !== trigger.kind || this.owner.id !== trigger.id) return false;
    return this.cancel(stop);
  }

  cancel(stop: () => void): boolean {
    if (!this.owner) return false;
    this.owner = null;
    stop();
    return true;
  }

  reset(): void {
    this.owner = null;
  }
}

export function speakKey(key: string): 'Space' | 'Enter' | null {
  return key === ' ' || key === 'Spacebar' ? 'Space' : key === 'Enter' ? 'Enter' : null;
}
