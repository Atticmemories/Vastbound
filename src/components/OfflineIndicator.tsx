import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 border border-[var(--vb-border-strong)] bg-[var(--vb-surface)] px-3.5 py-2 text-xs text-[var(--vb-text)] shadow-xl"
      style={{ borderRadius: '10px' }}
    >
      <WifiOff className="h-3.5 w-3.5 text-[var(--vb-accent)]" />
      <span>Offline mode — local archive & IndexedDB active</span>
    </div>
  );
};
