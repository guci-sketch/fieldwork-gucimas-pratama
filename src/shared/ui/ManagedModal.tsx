import { useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { motion, useIsPresent, useReducedMotion } from 'framer-motion';
import { MODAL_BACKDROP_VARIANTS, MODAL_PANEL_VARIANTS } from '@/shared/lib/motion';

interface ManagedModalProps {
  title: string;
  onClose: () => void;
  /** Block dismissals during an in-flight action; never let Escape reach an underlying dialog. */
  dismissBlocked?: boolean;
  /** Return true to consume Escape (for example, cancel an inline review first). */
  consumeEscape?: () => boolean;
  returnFocusTo?: HTMLElement | null;
  backdropClassName?: string;
  panelClassName: string;
  children: ReactNode;
}

const previousTargets = new WeakMap<HTMLElement, readonly HTMLElement[]>();

/** Keep the immediate launcher, its parent dialog, and that dialog's launcher as fallbacks. */
export function captureDialogFocusTargets(active: Element | null): readonly HTMLElement[] {
  if (!(active instanceof HTMLElement) || active === document.body) return [];
  const parent = active.closest<HTMLElement>('[data-managed-dialog]');
  return parent ? [active, parent, ...(previousTargets.get(parent) ?? [])] : [active];
}

/** Never restore focus to a removed, hidden, or disabled control. */
export function restoreDialogFocus(targets: readonly HTMLElement[]): boolean {
  for (const target of targets) {
    if (!target.isConnected || target.matches(':disabled') ||
        target.closest('[inert], [hidden], [aria-hidden="true"]')) continue;
    target.focus({ preventScroll: true });
    if (target.ownerDocument.activeElement === target) return true;
  }
  return false;
}

export function interceptDialogEscape(event: Pick<Event, 'preventDefault'>, blocked: boolean, consumeEscape?: () => boolean) {
  if (blocked || consumeEscape?.()) event.preventDefault();
}

/**
 * A controlled modal using Radix's shared dismissal and focus-scope stack.
 * Portalling sibling overlays makes the topmost modal the only one that handles Escape/Tab.
 * The opening motion is kept; closing unmounts the focus scope immediately instead of
 * leaving an invisible, keyboard-active framer-motion exit layer.
 */
export function ManagedModal({
  title, onClose, dismissBlocked = false, consumeEscape, returnFocusTo,
  backdropClassName = 'bg-black/60', panelClassName, children,
}: ManagedModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const isPresent = useIsPresent();
  const reduceMotion = useReducedMotion();
  const [returnTargets] = useState(() =>
    typeof document === 'undefined' ? [] : captureDialogFocusTargets(returnFocusTo ?? document.activeElement));

  return (
    <Dialog.Root open={isPresent} modal onOpenChange={open => {
      if (!open && !dismissBlocked) onClose();
    }}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            variants={MODAL_BACKDROP_VARIANTS}
            initial={reduceMotion ? false : 'initial'}
            animate="animate"
            className={`fixed inset-0 z-50 ${backdropClassName}`}
          />
        </Dialog.Overlay>
        <Dialog.Content
          asChild
          aria-modal="true"
          aria-describedby={undefined}
          onOpenAutoFocus={event => {
            const panel = panelRef.current;
            if (!panel) return;
            event.preventDefault();
            previousTargets.set(panel, returnTargets);
            const initial = panel.querySelector<HTMLElement>('[data-dialog-initial-focus]:not(:disabled)');
            (initial ?? panel).focus({ preventScroll: true });
          }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            restoreDialogFocus(returnTargets);
          }}
          onEscapeKeyDown={event => interceptDialogEscape(event, dismissBlocked, consumeEscape)}
          onInteractOutside={event => { if (dismissBlocked) event.preventDefault(); }}
        >
          <motion.div
            ref={panelRef}
            data-managed-dialog=""
            tabIndex={-1}
            variants={MODAL_PANEL_VARIANTS}
            initial={reduceMotion ? false : 'initial'}
            animate="animate"
            className={`fixed inset-3 sm:inset-6 z-50 m-auto h-fit w-auto min-w-0 max-h-[calc(100dvh_-_1.5rem)] sm:max-h-[calc(100dvh_-_3rem)] ${panelClassName}`}
          >
            <Dialog.Title className="sr-only">{title}</Dialog.Title>
            {children}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
