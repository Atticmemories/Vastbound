import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../lib/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { canPromptInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canPromptInstall) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 border border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] font-medium text-[var(--vb-text)] transition-colors hover:border-[var(--vb-accent)] hover:text-[var(--vb-accent)] ${
          compact ? 'w-full px-3 py-2 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
        style={{ borderRadius: '8px' }}
      >
        <Download className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
        <span>Install app</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] p-6 shadow-2xl"
            style={{ borderRadius: '14px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--vb-accent)]">Standalone App</p>
                <h3 className="font-display mt-1 text-xl font-semibold text-[var(--vb-text)]">
                  Install Vastbound
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1 text-[var(--vb-muted)] hover:text-[var(--vb-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[var(--vb-muted)]">
                <li>
                  1. Tap the <Share className="mx-1 inline h-4 w-4 text-[var(--vb-accent)]" />{' '}
                  <strong className="text-[var(--vb-text)]">Share</strong> button in Safari.
                </li>
                <li>
                  2. Scroll down and tap{' '}
                  <strong className="text-[var(--vb-text)]">Add to Home Screen</strong>.
                </li>
                <li>
                  3. Tap <strong className="text-[var(--vb-text)]">Add</strong> to launch Vastbound
                  full-screen with offline vault access.
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-[var(--vb-muted)]">
                <li>
                  1. Open Vastbound directly in its own browser tab (not inside a preview frame).
                </li>
                <li>
                  2. Click the <strong className="text-[var(--vb-text)]">Install</strong> icon in your
                  browser address bar or menu (<strong className="text-[var(--vb-text)]">Save and share → Install Vastbound</strong>).
                </li>
                <li>
                  3. Vastbound will launch as a standalone desktop or home-screen app with offline
                  IndexedDB storage.
                </li>
              </ol>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="bg-[var(--vb-accent)] px-4 py-2 text-xs font-semibold text-[var(--vb-accent-fg)]"
                style={{ borderRadius: '8px' }}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
