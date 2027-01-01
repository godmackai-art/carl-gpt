import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronUp,
  CreditCard,
  HelpCircle,
  LogOut,
  Settings,
  Shield,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';

interface ProfileMenuProps {
  collapsed?: boolean;
  placement?: 'sidebar' | 'topbar';
  onAfterNavigate?: () => void;
}

export function ProfileMenu({
  collapsed = false,
  placement = 'sidebar',
  onAfterNavigate,
}: ProfileMenuProps) {
  const { firebaseUser, profile, subscription, isAdmin, logout } = useAuth();
  const { navigate } = useRouter();
  const [open, setOpen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!firebaseUser) return null;

  const displayName = profile?.displayName || firebaseUser?.displayName || 'Account';
  const email = firebaseUser?.email || '';
  const photo = profile?.photoURL || firebaseUser?.photoURL || '';
  const planText = subscription?.active
    ? subscription.plan === 'annual'
      ? 'Annual Plan'
      : 'Monthly Plan'
    : 'Free Account';

  const go = (to: string) => {
    setOpen(false);
    onAfterNavigate?.();
    navigate(to);
  };

  const handleSignOut = async () => {
    setOpen(false);
    await logout();
    navigate('/');
  };

  const avatar = photo ? (
    <img
      src={photo}
      alt={displayName}
      referrerPolicy="no-referrer"
      className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
    />
  ) : (
    <span className="w-8 h-8 rounded-full bg-[#171717] dark:bg-[#E53935] text-white text-xs font-semibold flex items-center justify-center shrink-0">
      {(displayName || email || 'U').charAt(0).toUpperCase()}
    </span>
  );

  return (
    <div ref={containerRef} className="relative">
      {placement === 'topbar' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Open account menu"
          className="rounded-full p-0.5 hover:ring-2 hover:ring-[#E53935]/40 transition-all"
        >
          {avatar}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Open account menu"
          title={collapsed ? displayName : undefined}
          className={`w-full flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-slate-200/60 dark:hover:bg-slate-800/70 transition-colors ${
            collapsed ? 'justify-center' : 'justify-between text-left'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            {avatar}
            {!collapsed && (
              <span className="min-w-0 block">
                <span className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {displayName}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {planText}
                </span>
              </span>
            )}
          </span>
          {!collapsed && (
            <ChevronUp
              className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? '' : 'rotate-180'}`}
            />
          )}
        </button>
      )}

      {open && (
        <div
          className={`absolute z-50 w-64 glass-surface-strong rounded-2xl shadow-xl border border-slate-200/80 dark:border-slate-700/70 p-2 ${
            placement === 'topbar'
              ? 'right-0 top-11'
              : collapsed
                ? 'left-14 bottom-0'
                : 'left-0 bottom-14'
          }`}
        >
          <div className="px-3 py-2.5 border-b border-neutral-200 dark:border-neutral-800">
            <div className="text-sm font-semibold text-[#171717] dark:text-white truncate">
              {displayName}
            </div>
            <div className="text-xs text-[#737373] dark:text-neutral-400 truncate">{email}</div>
            <div className="text-[11px] text-[#E53935] mt-1 font-medium">
              {planText}
            </div>
          </div>

          <div className="py-1 space-y-0.5 text-sm">
            <button
              type="button"
              onClick={() => go('/pricing')}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800/80 transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <ArrowUpRight className="w-4 h-4 text-[#E53935]" />
                {subscription?.active ? 'Change plan' : 'Upgrade plan'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => go('/billing')}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
            >
              <CreditCard className="w-4 h-4 text-slate-400" />
              Billing &amp; Usage
            </button>
            <button
              type="button"
              onClick={() => go('/settings')}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
            >
              <Settings className="w-4 h-4 text-slate-400" />
              Settings
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => go('/admin')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
              >
                <Shield className="w-4 h-4 text-slate-400" />
                Admin Console
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setShowHelp(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-slate-400" />
              Help &amp; Shortcuts
            </button>
          </div>

          <div className="pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Log out
            </button>
          </div>
        </div>
      )}

      {showHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          onClick={() => setShowHelp(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm glass-surface-strong rounded-2xl p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Help &amp; Shortcuts</h3>
            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center justify-between">
                <span>Search chats</span>
                <kbd className="font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  ⌘ / Ctrl + K
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Send message</span>
                <kbd className="font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  Enter
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>New line in composer</span>
                <kbd className="font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  Shift + Enter
                </kbd>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span>Support</span>
                <a href="mailto:support@carlgpt.app" className="text-[#E53935] underline">
                  support@carlgpt.app
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="w-full py-2 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
