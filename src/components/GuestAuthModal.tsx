import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../contexts/AuthContext';

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account already exists for this email address. Try signing in instead.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters long.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email/password sign-in is not yet enabled. Continue with Google instead.';
  }
  return msg.replace(/^Firebase:\s*/i, '');
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

interface GuestAuthModalProps {
  open: boolean;
  initialMode?: 'register' | 'login';
  reasonTitle?: string;
  reasonBody?: string;
  onClose: () => void;
  canReviewConversation?: boolean;
}

export function GuestAuthModal({
  open,
  initialMode = 'register',
  reasonTitle,
  reasonBody,
  onClose,
  canReviewConversation = true,
}: GuestAuthModalProps) {
  const { loginWithGoogle, registerWithEmail, loginWithEmail } = useAuth();
  const [mode, setMode] = useState<'register' | 'login'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(name.trim() || email.split('@')[0], email, password);
      } else {
        await loginWithEmail(email, password);
      }
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const headline = reasonTitle || 'Keep the conversation going.';
  const supporting =
    reasonBody ||
    'Create your free CARL GPT account and unlock your daily AI tokens.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 sm:p-7 space-y-5 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 hover:text-[#171717] dark:hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center text-center space-y-2.5 pt-1">
          <BrandLogo variant="icon" size="lg" />
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-[#171717] dark:text-white">
              {headline}
            </h2>
            <p className="text-sm text-[#737373] dark:text-neutral-400 leading-relaxed max-w-xs mx-auto">
              {supporting}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <button
            type="button"
            disabled={googleLoading || loading}
            onClick={() => void handleGoogle()}
            className="w-full py-2.5 px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1F1F1F] hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 text-[#171717] dark:text-white text-sm font-medium flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
          >
            {googleLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleIcon />}
            Continue with Google
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
            <span className="shrink mx-3 text-xs text-[#737373] dark:text-neutral-500">or</span>
            <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <div className="p-3 rounded-xl bg-[#E53935]/10 border border-[#E53935]/25 text-xs text-[#B71C1C] dark:text-red-300">
                {error}
              </div>
            )}

            {mode === 'register' && (
              <input
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-[#F7F7F7] dark:bg-[#101010] text-sm text-[#171717] dark:text-white placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#E53935]"
              />
            )}

            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-[#F7F7F7] dark:bg-[#101010] text-sm text-[#171717] dark:text-white placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#E53935]"
            />

            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-[#F7F7F7] dark:bg-[#101010] text-sm text-[#171717] dark:text-white placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#E53935]"
            />

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'register' ? 'Create free account' : 'Sign in'}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs text-[#737373] dark:text-neutral-400 pt-1">
            {mode === 'register' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className="hover:text-[#171717] dark:hover:text-white transition-colors"
              >
                Already have an account? <span className="font-semibold text-[#E53935]">Sign in</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className="hover:text-[#171717] dark:hover:text-white transition-colors"
              >
                New here? <span className="font-semibold text-[#E53935]">Create free account</span>
              </button>
            )}

            {canReviewConversation && (
              <button
                type="button"
                onClick={onClose}
                className="hover:text-[#171717] dark:hover:text-white transition-colors underline underline-offset-2"
              >
                Review chat
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
