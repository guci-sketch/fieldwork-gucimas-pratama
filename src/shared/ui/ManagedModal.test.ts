import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { interceptDialogEscape, restoreDialogFocus } from './ManagedModal';

test('Escape permits ordinary dismissals, consumes inline review cancellation, and blocks in-flight mutations', () => {
  let prevented = 0;
  let cancelled = 0;
  const event = { preventDefault() { prevented++; } };
  const cancelReview = () => { cancelled++; return true; };

  interceptDialogEscape(event, false);
  assert.equal(prevented, 0);
  interceptDialogEscape(event, false, () => false);
  assert.equal(prevented, 0);
  interceptDialogEscape(event, false, cancelReview);
  assert.equal(prevented, 1);
  assert.equal(cancelled, 1);
  interceptDialogEscape(event, true, cancelReview);
  assert.equal(prevented, 2);
  assert.equal(cancelled, 1, 'Do not even cancel an inline review while its mutation is pending');
});

test('Focus restore skips removed, disabled and hidden targets and falls back to the first focusable launcher', () => {
  const ownerDocument: { activeElement: unknown } = { activeElement: null };
  const calls: string[] = [];
  function target(name: string, options: { connected?: boolean; disabled?: boolean; hidden?: boolean; focusable?: boolean } = {}) {
    const node = {
      isConnected: options.connected ?? true,
      matches: () => options.disabled ?? false,
      closest: () => options.hidden ? {} : null,
      ownerDocument,
      focus(focusOptions: FocusOptions) {
        calls.push(name);
        assert.equal(focusOptions.preventScroll, true);
        if (options.focusable !== false) ownerDocument.activeElement = node;
      },
    };
    return node as unknown as HTMLElement;
  }
  const available = target('page opener');
  assert.equal(restoreDialogFocus([
    target('detached', { connected: false }),
    target('disabled', { disabled: true }),
    target('hidden', { hidden: true }),
    target('cannot focus', { focusable: false }),
    available,
    target('not needed'),
  ]), true);
  assert.equal(ownerDocument.activeElement, available);
  assert.deepEqual(calls, ['cannot focus', 'page opener']);
  assert.equal(restoreDialogFocus([target('gone', { connected: false })]), false);
});

test('Detail, project, archive and photo share Radix modal focus/dismiss behavior; review is a safe inline cancel', () => {
  const dashboard = readFileSync('src/widgets/admin/AdminDashboard.tsx', 'utf8');
  const viewer = readFileSync('src/widgets/common/PhotoViewerModal.tsx', 'utf8');
  const modal = readFileSync('src/shared/ui/ManagedModal.tsx', 'utf8');
  for (const title of ['Detail Laporan Pekerjaan', 'Detail Proyek', 'Unduh Arsip Foto (ZIP)']) {
    assert.ok(dashboard.includes(`title="${title}"`));
  }
  assert.equal((dashboard.match(/<ManagedModal\b/g) || []).length, 3);
  assert.match(dashboard, /dismissBlocked=\{isSubmittingReview\}/);
  assert.match(dashboard, /dismissBlocked=\{archiveDownloading\}/);
  assert.match(dashboard, /consumeEscape=\{\(\) => \{\s*if \(!isReviewing\) return false;\s*cancelInlineReview\(\);\s*return true;/);
  assert.match(dashboard, /reviewNotesRef\.current\?\.focus\(\)/);
  assert.match(dashboard, /reviewTriggerRef\.current\?\.focus\(\)/);
  assert.match(viewer, /<ManagedModal/);
  assert.match(viewer, /data-dialog-initial-focus=""\s*aria-label="Tutup penampil foto"/);
  assert.match(viewer, /overflow-y-auto overflow-x-hidden/);
  assert.match(modal, /<Dialog.Root open=\{isPresent\} modal/);
  assert.match(modal, /<Dialog.Portal>/);
  assert.match(modal, /<Dialog.Title className="sr-only">\{title\}/);
  assert.match(modal, /aria-modal="true"/);
  assert.match(modal, /onOpenAutoFocus=\{event =>/);
  assert.match(modal, /onCloseAutoFocus=\{event =>/);
  assert.match(modal, /onEscapeKeyDown=\{event => interceptDialogEscape/);
  assert.match(modal, /restoreDialogFocus\(returnTargets\)/);
});
