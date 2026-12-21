import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  PauseCircle,
  PlayCircle,
  Plus,
  XCircle,
} from 'lucide-react';
import { STATUS_LABELS, type MediaStatus, type MediaType } from '../types/vastbound';

interface AddStatusMenuProps {
  onSelect: (status: MediaStatus) => void;
  mediaType?: MediaType;
  primary?: boolean;
  compact?: boolean;
  label?: string;
}

interface StatusOption {
  status: MediaStatus;
  hint: (type?: MediaType) => string;
  Icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

function activeVerb(type?: MediaType): string {
  switch (type) {
    case 'Book':
    case 'Manga':
    case 'Comic':
      return 'Currently reading';
    case 'Game':
      return 'Currently playing';
    case 'Music':
    case 'Podcast':
    case 'Audiobook':
      return 'Currently listening';
    default:
      return 'Currently watching';
  }
}

const STATUS_GROUPS: Array<{ category: string; items: StatusOption[] }> = [
  {
    category: 'Queue',
    items: [
      {
        status: 'Planning',
        hint: () => 'Want to watch, read, or play later',
        Icon: Bookmark,
        accentClass: 'text-sky-400',
      },
      {
        status: 'Backlog',
        hint: () => 'Owned or saved to start soon',
        Icon: Archive,
        accentClass: 'text-indigo-400',
      },
    ],
  },
  {
    category: 'Active',
    items: [
      {
        status: 'In progress',
        hint: (type) => activeVerb(type),
        Icon: PlayCircle,
        accentClass: 'text-emerald-400',
      },
      {
        status: 'Paused',
        hint: () => 'Taking a temporary break',
        Icon: PauseCircle,
        accentClass: 'text-amber-400',
      },
    ],
  },
  {
    category: 'Finished',
    items: [
      {
        status: 'Completed',
        hint: () => 'Finished and ready to rate',
        Icon: CheckCircle2,
        accentClass: 'text-[var(--vb-accent)]',
      },
      {
        status: 'Dropped',
        hint: () => 'Quit or abandoned',
        Icon: XCircle,
        accentClass: 'text-rose-400',
      },
    ],
  },
];

export const AddStatusMenu: React.FC<AddStatusMenuProps> = ({
  onSelect,
  mediaType,
  primary = false,
  compact = false,
  label = 'Add',
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = 236;
    const menuEstHeight = 328;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < menuEstHeight && rect.top > menuEstHeight;
    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
    const top = openUp ? rect.top - 6 : rect.bottom + 6;
    setCoords({ top, left, openUp });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => setOpen(false);

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open]);

  const btnCls = primary
    ? `inline-flex items-center gap-1 bg-[var(--vb-accent)] text-[var(--vb-accent-fg)] font-semibold hover:opacity-90 whitespace-nowrap transition-opacity ${
        compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
      }`
    : `inline-flex items-center gap-1 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)]/70 text-[var(--vb-text)] font-medium hover:border-[var(--vb-accent)] hover:text-[var(--vb-accent)] whitespace-nowrap transition-colors ${
        compact ? 'px-2.5 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
      }`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={btnCls}
        style={{ borderRadius: '6px' }}
      >
        <Plus className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        <span>{label}</span>
        <ChevronDown
          className={`${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} opacity-75 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Choose library status"
            className={`fixed z-[120] w-[236px] overflow-hidden border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-1.5 shadow-2xl backdrop-blur-md ${
              coords.openUp ? 'vb-menu-enter-up' : 'vb-menu-enter'
            }`}
            style={{
              left: coords.left,
              top: coords.top,
              borderRadius: '10px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {STATUS_GROUPS.map((group, gIdx) => (
              <div
                key={group.category}
                className={gIdx > 0 ? 'mt-1 border-t border-[var(--vb-border)]/70 pt-1' : ''}
              >
                <p className="px-2 pb-1 pt-1 font-mono-num text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--vb-muted)]">
                  {group.category}
                </p>
                {group.items.map(({ status, hint, Icon, accentClass }) => (
                  <button
                    key={status}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      onSelect(status);
                    }}
                    className="flex w-full items-start gap-2.5 px-2 py-1.5 text-left transition-colors hover:bg-[var(--vb-surface-2)]"
                    style={{ borderRadius: '6px' }}
                  >
                    <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${accentClass}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-[var(--vb-text)] leading-tight">
                        {STATUS_LABELS[status]}
                      </span>
                      <span className="block text-[10px] text-[var(--vb-muted)] leading-snug">
                        {hint(mediaType)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};
