/** VTT is opt-in at build time; unset, empty and invalid values fail closed. */
export const isVoiceToTextEnabled = (value: unknown): boolean => value === 'true';
export const VOICE_TO_TEXT_ENABLED = isVoiceToTextEnabled(import.meta.env?.VITE_FIELDWORK_VTT_ENABLED);
