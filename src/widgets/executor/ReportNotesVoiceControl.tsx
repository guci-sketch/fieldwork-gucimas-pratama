import React from 'react';
import { VoiceDictationButton } from './VoiceDictationButton';
import { VOICE_TO_TEXT_ENABLED } from './voiceFeatureFlag';

/** Do not mount the recognizer component when VTT is disabled. Keep the manual field label. */
export function ReportNotesVoiceControl(props: React.ComponentProps<typeof VoiceDictationButton>) {
  if (VOICE_TO_TEXT_ENABLED) return <VoiceDictationButton {...props} />;
  return <span className={props.variant === 'compact'
    ? 'block text-[11px] font-semibold text-slate-700'
    : 'block text-[11px] font-semibold text-[var(--tl-text)]'}>Catatan dan Saran</span>;
}
