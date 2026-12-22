import React from 'react';

const MARKER = 'STRICT_BLIND_PIC_REVIEW';
type PicFeedbackPresentation =
  | { kind: 'empty' }
  | { kind: 'unreadable' }
  | { kind: 'legacy'; text: string }
  | { kind: 'structured'; rating: number; role?: string; tags?: string; note?: string };

/** Read-only display adapter for the existing private RPC string. No payload changes. */
export function parseAdminPicFeedback(value: unknown): PicFeedbackPresentation {
  if (value == null || (typeof value === 'string' && !value.trim())) return { kind: 'empty' };
  if (typeof value !== 'string') return { kind: 'unreadable' };
  const text = value.trim();
  if (!text.includes(MARKER)) {
    // Existing pre-marker reviews may be ordinary text, not a trustworthy numeric rating.
    if (/^\[(?:Rating:|Jabatan:|Penilaian:|Catatan PIC:)/.test(text)) return { kind: 'unreadable' };
    return { kind: 'legacy', text };
  }
  const prefix = text.match(/^\[STRICT_BLIND_PIC_REVIEW\] \[Rating: ([1-5])\/5\](?= |$)/);
  if (!prefix) return { kind: 'unreadable' };
  const rating = Number(prefix[1]);
  let rest = text.slice(prefix[0].length);
  let role: string | undefined;
  let tags: string | undefined;
  let note: string | undefined;
  const roleMatch = rest.match(/^ \[Jabatan: ([^\[\]\r\n]{1,150})\]/);
  if (roleMatch) {
    role = roleMatch[1];
    rest = rest.slice(roleMatch[0].length);
  }
  const tagsMatch = rest.match(/^ \[Penilaian: ([^\[\]\r\n]{1,1000})\]/);
  if (tagsMatch) {
    tags = tagsMatch[1];
    rest = rest.slice(tagsMatch[0].length);
  }
  // The builder appends the note last. Preserve free-form brackets/newlines as text,
  // using only the final closing bracket as the delimiter.
  const noteMatch = rest.match(/^ \[Catatan PIC: ([\s\S]{1,1000})\]$/);
  if (noteMatch) {
    note = noteMatch[1];
    rest = '';
  }
  if (rest || [role, tags, note].some(field => field?.includes(MARKER))) {
    return { kind: 'unreadable' };
  }
  return { kind: 'structured', rating, role, tags, note };
}

/** Used only in Admin's scoped detail; renders React text (never executable HTML). */
export function AdminPicFeedback({ feedback }: { feedback: unknown }) {
  const parsed = parseAdminPicFeedback(feedback);
  if (parsed.kind === 'empty') return <span className="text-[var(--text-muted)]">Belum ada penilaian.</span>;
  if (parsed.kind === 'unreadable') return <span className="text-[var(--text-muted)]">Penilaian tersimpan, tetapi formatnya belum dapat ditampilkan.</span>;
  if (parsed.kind === 'legacy') return <span className="whitespace-pre-wrap break-words">{parsed.text}</span>;
  return (
    <div className="space-y-1.5 break-words">
      <p className="font-semibold">Nilai kepuasan: {parsed.rating}/5</p>
      {parsed.role && <p>Jabatan: {parsed.role}</p>}
      {parsed.tags && <p>Aspek layanan: {parsed.tags}</p>}
      {parsed.note && <p className="whitespace-pre-wrap">Catatan: {parsed.note}</p>}
    </div>
  );
}
