import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const TONE = {
  light: {
    panel:
      'rounded-2xl bg-[#FDFCF9] text-[#18241F] shadow-[0_32px_90px_-28px_rgba(15,24,20,0.5)] ring-1 ring-[#18241F]/12',
    scrim: 'bg-[#111815]/55 backdrop-blur-[2px]',
  },
  paper: {
    panel:
      'rounded-[4px] bg-[#F6F0E4] text-[#1B1713] shadow-[0_36px_90px_-24px_rgba(15,10,5,0.65)] ring-1 ring-[#1B1713]/20',
    scrim: 'bg-[#16110C]/55 backdrop-blur-[1px]',
  },
  night: {
    panel:
      'on-dark rounded-[28px] bg-[#0B1D22] text-[#F1EFE7] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/12',
    scrim: 'bg-black/70 backdrop-blur-[2px]',
  },
};

/**
 * Accessible modal shell: moves focus inside on open, traps Tab, closes on Escape
 * and scrim click, locks background scroll and restores focus to the opener.
 * Portaled to <body> so it never gets clipped by page wrappers.
 * tone: 'light' (default) | 'paper' (The Ledger) | 'night' (Night Watch)
 */
export default function Modal({
  open,
  onClose,
  labelledBy,
  children,
  panelClassName = 'max-w-lg',
  bodyClassName = '',
  closeLabel = 'Close dialog',
  printable = false,
  tone = 'light',
}) {
  const panelRef = useRef(null);
  const openerRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    openerRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    const focusables = () =>
      Array.from(panel?.querySelectorAll(FOCUSABLE) || []).filter((el) => el.getClientRects().length > 0);

    const focusTimer = window.setTimeout(() => {
      if (!panel) return;
      const target = panel.querySelector('[data-autofocus]') || focusables()[0] || panel;
      target.focus({ preventScroll: true });
    }, 20);

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) {
        event.preventDefault();
        panel?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      const opener = openerRef.current;
      if (opener && typeof opener.focus === 'function' && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) return null;

  const skin = TONE[tone] || TONE.light;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 ${
        printable ? 'print-brief' : 'no-print'
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={closeLabel}
        onClick={() => onCloseRef.current?.()}
        className={`no-print absolute inset-0 cursor-default ${skin.scrim}`}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden outline-none ${skin.panel} ${panelClassName}`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
