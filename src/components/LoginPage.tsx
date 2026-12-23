import React, { useMemo, useState } from 'react';
import { Clock, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { loginAccount, type AuthStatus } from '../lib/auth';
import { loadSavedLockPrefs } from '../lib/themes';

interface LoginPageProps {
  onAuthenticated: (status: AuthStatus) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lockPrefs = useMemo(() => loadSavedLockPrefs(), []);
  const lockTheme = lockPrefs.lockScreenTheme || 'minimal';
  const brandName = lockPrefs.appName || 'Vastbound';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Enter both your username and password.');
      return;
    }
    setSubmitting(true);
    try {
      const nextStatus = await loginAccount(trimmedUser, password);
      onAuthenticated(nextStatus);
    } catch (err: any) {
      setError(err?.message || 'Sign-in failed. Check your username and password.');
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const backdropStyle: React.CSSProperties =
    lockTheme === 'cinema'
      ? {
          background:
            'radial-gradient(circle at 50% 25%, color-mix(in srgb, var(--vb-accent) 22%, #0c0f15) 0%, #07090d 72%)',
        }
      : lockTheme === 'midnight-aurora'
        ? {
            background:
              'radial-gradient(circle at 18% 22%, rgba(99, 102, 241, 0.24) 0%, transparent 45%), radial-gradient(circle at 82% 78%, rgba(16, 185, 129, 0.22) 0%, transparent 48%), #070b14',
          }
        : lockTheme === 'paper-editorial'
          ? { background: '#f5f2ea', color: '#1b1915' }
          : lockTheme === 'vault-gold'
            ? {
                background:
                  'radial-gradient(circle at 50% 50%, rgba(217, 164, 65, 0.14) 0%, var(--vb-bg) 70%)',
              }
            : {};

  const isLightLock = lockTheme === 'paper-editorial';

  const cardSurfaceClass = isLightLock
    ? 'border-[#d7d0c1] bg-[#fffdf8] text-[#1b1915] shadow-xl'
    : lockTheme === 'vault-gold'
      ? 'border-amber-400/45 bg-[var(--vb-surface)] ring-1 ring-inset ring-amber-400/20 shadow-[0_24px_70px_-20px_rgba(217,164,65,0.28)]'
      : 'border-[var(--vb-border)] bg-[var(--vb-surface)] shadow-2xl';

  const formContent = (
    <form
      onSubmit={handleSubmit}
      className={`space-y-6 border p-7 sm:p-8 ${cardSurfaceClass}`}
      style={{ borderRadius: 'var(--vb-radius)' }}
    >
      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-400"
          style={{ borderRadius: '8px' }}
        >
          {error}
        </div>
      )}

      <div className="space-y-2">
        <label htmlFor="vb-login-username" className="block text-xs font-medium">
          Username
        </label>
        <input
          id="vb-login-username"
          type="text"
          autoComplete="username"
          autoFocus
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Enter your username"
          className={`w-full border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--vb-accent)]/30 ${
            isLightLock
              ? 'border-[#cdc4b2] bg-[#f8f5ee] text-[#1b1915] placeholder:text-[#786e5e]'
              : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)]'
          }`}
          style={{ borderRadius: '10px' }}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="vb-login-password" className="block text-xs font-medium">
          Password
        </label>
        <div className="relative">
          <input
            id="vb-login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className={`w-full border py-3 pl-4 pr-11 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--vb-accent)]/30 ${
              isLightLock
                ? 'border-[#cdc4b2] bg-[#f8f5ee] text-[#1b1915] placeholder:text-[#786e5e]'
                : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface-2)] text-[var(--vb-text)] placeholder:text-[var(--vb-muted)] focus:border-[var(--vb-accent)]'
            }`}
            style={{ borderRadius: '10px' }}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)] ${
              isLightLock ? 'text-[#6c6253] hover:text-[#1b1915]' : 'text-[var(--vb-muted)] hover:text-[var(--vb-text)]'
            }`}
            style={{ borderRadius: '6px' }}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full bg-[var(--vb-accent)] px-5 py-3 text-sm font-semibold text-[var(--vb-accent-fg)] transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vb-accent)]"
        style={{ borderRadius: '10px' }}
      >
        {submitting ? 'Signing in…' : 'Sign in'}
      </button>

      <div
        className={`space-y-2 border-t pt-5 text-xs ${
          isLightLock ? 'border-[#dfd8c8] text-[#5e5649]' : 'border-[var(--vb-border)] text-[var(--vb-muted)]'
        }`}
      >
        <p className="flex items-start gap-2.5 leading-relaxed">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--vb-accent)]" />
          <span>
            You stay signed in automatically on repeat visits. Your session expires 48 hours after your last visit.
          </span>
        </p>
        <p className="flex items-start gap-2.5 leading-relaxed">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--vb-accent)]" />
          <span>
            Passwords are salted and hashed locally on your server and never leave your machine.
          </span>
        </p>
      </div>
    </form>
  );

  if (lockTheme === 'split') {
    return (
      <div className="grid min-h-screen bg-[var(--vb-bg)] text-[var(--vb-text)] lg:grid-cols-2">
        <div
          className="hidden flex-col justify-between border-r border-[var(--vb-border)] p-12 lg:flex"
          style={{
            background:
              'linear-gradient(155deg, color-mix(in srgb, var(--vb-accent) 18%, var(--vb-surface)) 0%, var(--vb-bg) 100%)',
          }}
        >
          <p className="font-display text-2xl font-semibold tracking-tight">{brandName}</p>
          <div className="max-w-md space-y-4">
            <h2 className="font-display text-4xl font-semibold leading-tight tracking-tight">
              Your private archive, shaped entirely by your taste.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--vb-muted)]">
              Sign in to pick up right where you left off across movies, TV, anime, manga, games, books, comics, music, podcasts, and audiobooks.
            </p>
          </div>
          <p className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[var(--vb-muted)]">
            48-hour sliding session
          </p>
        </div>

        <div className="flex items-center justify-center px-6 py-12">
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-display text-3xl font-semibold tracking-tight">Welcome back</h1>
              <p className="text-sm text-[var(--vb-muted)]">Sign in to open {brandName}.</p>
            </div>
            {formContent}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-[var(--vb-bg)] px-6 py-12 text-[var(--vb-text)]"
      style={backdropStyle}
    >
      <div className="w-full max-w-md space-y-8">
        <div className="space-y-3 text-center">
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center border text-[var(--vb-accent)] ${
              isLightLock
                ? 'border-[#d7d0c1] bg-[#fffdf8]'
                : 'border-[var(--vb-border-strong)] bg-[var(--vb-surface)]'
            }`}
            style={{ borderRadius: '14px' }}
          >
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              {brandName}
            </h1>
            <p className={`text-sm ${isLightLock ? 'text-[#5e5649]' : 'text-[var(--vb-muted)]'}`}>
              Sign in to access your private archive and settings.
            </p>
          </div>
        </div>

        {formContent}
      </div>
    </div>
  );
};
