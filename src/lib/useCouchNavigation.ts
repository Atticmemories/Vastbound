import { useEffect } from 'react';

type Direction = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getVisibleFocusables(): HTMLElement[] {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  });
}

function moveSpatialFocus(direction: Direction) {
  const candidates = getVisibleFocusables();
  if (candidates.length === 0) return;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !candidates.includes(active)) {
    candidates[0].focus();
    candidates[0].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    return;
  }

  const from = active.getBoundingClientRect();
  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    if (el === active) continue;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = cx - fromCx;
    const dy = cy - fromCy;

    let primary = 0;
    let secondary = 0;

    if (direction === 'right') {
      if (dx <= 6) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (direction === 'left') {
      if (dx >= -6) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (direction === 'down') {
      if (dy <= 6) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else {
      if (dy >= -6) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }

    const score = primary + secondary * 2.4;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }
}

export function useCouchNavigation(enabled: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    if (enabled) {
      root.dataset.couchMode = 'true';
    } else {
      delete root.dataset.couchMode;
    }
    return () => {
      delete root.dataset.couchMode;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') target?.blur();
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveSpatialFocus('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveSpatialFocus('down');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveSpatialFocus('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveSpatialFocus('right');
      } else if (e.key === 'Backspace') {
        const closeBtn = document.querySelector<HTMLButtonElement>('[aria-label^="Close"]');
        if (closeBtn) {
          e.preventDefault();
          closeBtn.click();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);

    // Optional Gamepad API polling (D-pad / left stick + A/B buttons)
    let rafId = 0;
    let lastMoveAt = 0;
    let lastA = false;
    let lastB = false;

    const pollGamepad = (now: number) => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads.find((p) => p && p.connected);
      if (pad) {
        const axX = pad.axes[0] ?? 0;
        const axY = pad.axes[1] ?? 0;
        const up = pad.buttons[12]?.pressed || axY < -0.6;
        const down = pad.buttons[13]?.pressed || axY > 0.6;
        const left = pad.buttons[14]?.pressed || axX < -0.6;
        const right = pad.buttons[15]?.pressed || axX > 0.6;

        if (now - lastMoveAt > 180) {
          if (up) {
            moveSpatialFocus('up');
            lastMoveAt = now;
          } else if (down) {
            moveSpatialFocus('down');
            lastMoveAt = now;
          } else if (left) {
            moveSpatialFocus('left');
            lastMoveAt = now;
          } else if (right) {
            moveSpatialFocus('right');
            lastMoveAt = now;
          }
        }

        const btnA = Boolean(pad.buttons[0]?.pressed);
        if (btnA && !lastA) {
          const active = document.activeElement as HTMLElement | null;
          active?.click();
        }
        lastA = btnA;

        const btnB = Boolean(pad.buttons[1]?.pressed);
        if (btnB && !lastB) {
          const closeBtn = document.querySelector<HTMLButtonElement>('[aria-label^="Close"]');
          closeBtn?.click();
        }
        lastB = btnB;
      }
      rafId = window.requestAnimationFrame(pollGamepad);
    };

    rafId = window.requestAnimationFrame(pollGamepad);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled]);
}
