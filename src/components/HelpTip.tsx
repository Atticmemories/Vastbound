import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface HelpTipProps {
  text: string;
  label?: string;
}

/**
 * Small accessible "?" badge that reveals a plain-language explanation on hover or keyboard focus.
 * Renders through a portal so tooltips are never clipped by overflow-hidden cards or scroll panes.
 */
export const HelpTip: React.FC<HelpTipProps> = ({ text, label = 'More information' }) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean }>({
    top: 0,
    left: 0,
    below: false,
  });

  const updatePos = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const below = rect.top < 110;
    const rawLeft = rect.left + rect.width / 2;
    const clampedLeft = Math.max(140, Math.min(window.innerWidth - 140, rawLeft));
    setPos({
      top: below ? rect.bottom + 8 : rect.top - 8,
      left: clampedLeft,
      below,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePos();
    const onScrollOrResize = () => updatePos();
    window.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, { capture: true });
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        onMouseEnter={() => {
          updatePos();
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => {
          updatePos();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          updatePos();
          setOpen((v) => !v);
        }}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] font-mono-num text-[10px] font-bold leading-none text-[var(--vb-muted)] transition-colors hover:border-[var(--vb-accent)] hover:text-[var(--vb-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
      >
        ?
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-[120] w-64 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3 py-2 text-[11.5px] font-normal leading-relaxed text-[var(--vb-text)] shadow-2xl"
            style={{
              top: pos.top,
              left: pos.left,
              transform: pos.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
              borderRadius: '8px',
            }}
          >
            {text}
          </div>,
          document.body
        )}
    </>
  );
};
