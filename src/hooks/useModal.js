import { useCallback, useEffect, useRef } from 'react';

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled])', 'select:not([disabled])',
  'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusableIn(container) {
  return [...container.querySelectorAll(FOCUSABLE)]
    // Skip elements in hidden tab panels and other non-rendered content
    .filter(el => el.getClientRects().length > 0 && !el.closest('[hidden]'));
}

/**
 * Dialog behaviour shared by the app's modals: Escape closes, focus moves into
 * the dialog when it opens and returns to where it was when it closes, and Tab
 * stays inside the dialog. Spread the returned props on the dialog element
 * (not the overlay).
 */
export function useModal(isOpen, onClose) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.activeElement;
    dialogRef.current?.focus();
    return () => {
      // Give focus back to the control that opened the dialog, if it still exists
      if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus();
    };
  }, [isOpen]);

  const onKeyDown = useCallback(event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCloseRef.current?.();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;

    const items = focusableIn(dialogRef.current);
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  return {
    ref: dialogRef,
    role: 'dialog',
    'aria-modal': true,
    tabIndex: -1,
    onKeyDown,
  };
}
