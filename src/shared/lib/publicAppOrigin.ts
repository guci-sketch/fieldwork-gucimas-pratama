/** Password recovery and invitations must not use a Vercel protected preview alias. */
export function publicAppOrigin(): string {
  const configured = import.meta.env.VITE_FIELDWORK_PUBLIC_URL?.trim();
  if (configured) {
    const origin = new URL(configured);
    if (origin.protocol !== 'https:' && !(import.meta.env.DEV && origin.protocol === 'http:')) {
      throw new Error('URL publik Fieldwork tidak valid.');
    }
    return origin.origin;
  }
  return import.meta.env.DEV && typeof window !== 'undefined'
    ? window.location.origin : 'https://fieldwork-gucimas-pratama.vercel.app';
}
