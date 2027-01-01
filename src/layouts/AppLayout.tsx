import React, { useEffect, useState } from 'react';
import { ArrowUpRight, MailCheck, Menu, Moon, Settings, Sun } from 'lucide-react';
import { ProfileMenu } from '../components/ProfileMenu';
import { SearchDialog } from '../components/SearchDialog';
import {
  ConversationHistory,
  SidebarHeader,
  SidebarNavigation,
} from '../components/SidebarParts';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';
import { useTheme } from '../contexts/ThemeContext';
import { listConversations } from '../firebase/firestoreService';
import type { ChatConversation } from '../types';

export interface AppLayoutProps {
  children: React.ReactNode;
  conversations?: ChatConversation[];
  activeConversationId?: string | null;
  onSelectConversation?: (id: string) => void;
  onNewChat?: () => void;
  onRenameConversation?: (id: string, title: string) => Promise<void>;
  onDeleteConversation?: (id: string) => Promise<void>;
  onPinConversation?: (id: string, pinned: boolean) => Promise<void>;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  rightPanel?: React.ReactNode;
  pageTitle?: string;
  isGuest?: boolean;
  guestRemaining?: number | null;
  guestMax?: number;
  onOpenAuthModal?: (mode: 'register' | 'login', featureLabel?: string) => void;
}

const SIDEBAR_COLLAPSED_KEY = 'carl-gpt-sidebar-collapsed';

export function AppLayout({
  children,
  conversations: externalConversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onPinConversation,
  headerLeft,
  headerRight,
  rightPanel,
  pageTitle,
  isGuest: isGuestProp,
  guestRemaining,
  guestMax = 5,
  onOpenAuthModal,
}: AppLayoutProps) {
  const { path, navigate } = useRouter();
  const { firebaseUser, subscription, dailyUsage, resendVerificationEmail } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const isGuest = isGuestProp ?? !firebaseUser;

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [localConversations, setLocalConversations] = useState<ChatConversation[]>([]);

  const conversations = externalConversations ?? localConversations;

  useEffect(() => {
    if (externalConversations || !firebaseUser) return;
    listConversations(firebaseUser.uid, 50)
      .then(setLocalConversations)
      .catch(() => {
        // non-fatal sidebar preload
      });
  }, [externalConversations, firebaseUser, path]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (isGuest) return;
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isGuest]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleOpenConv = (id: string) => {
    setMobileOpen(false);
    if (onSelectConversation) {
      onSelectConversation(id);
    } else {
      navigate(`/chat?id=${id}`);
    }
  };

  const handleNewChat = () => {
    setMobileOpen(false);
    if (onNewChat) onNewChat();
    else navigate('/chat');
  };

  const handleResendVerification = async () => {
    setVerifying(true);
    try {
      await resendVerificationEmail();
      showToast('Verification email sent. Check your inbox.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send verification email.', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const triggerAuth = (mode: 'register' | 'login', featureLabel?: string) => {
    setMobileOpen(false);
    if (onOpenAuthModal) {
      onOpenAuthModal(mode, featureLabel);
    } else {
      navigate(mode === 'register' ? '/register' : '/login');
    }
  };

  const renderSidebarInner = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full">
      <SidebarHeader
        collapsed={isCollapsed}
        onToggleCollapse={toggleCollapse}
        onGoHome={() => {
          setMobileOpen(false);
          navigate('/');
        }}
        mobileClose={isMobile ? () => setMobileOpen(false) : undefined}
      />

      <SidebarNavigation
        collapsed={isCollapsed}
        currentPath={path}
        onNewChat={handleNewChat}
        onOpenSearch={() => {
          setMobileOpen(false);
          setSearchOpen(true);
        }}
        onNavigate={(to) => {
          setMobileOpen(false);
          navigate(to);
        }}
        isGuest={isGuest}
        onRequireAuth={(label) => triggerAuth('register', label)}
      />

      <div className="flex-1 min-h-0 overflow-y-auto border-t border-neutral-200/80 dark:border-neutral-800">
        {!isCollapsed &&
          (isGuest ? (
            <div className="px-4 py-6 space-y-2">
              <div className="text-xs font-semibold text-[#171717] dark:text-neutral-200">
                Save your chats
              </div>
              <p className="text-xs text-[#737373] dark:text-neutral-400 leading-relaxed">
                Create a free account to keep your conversation history, unlock daily AI tokens, and access Images, Projects, and Voice.
              </p>
            </div>
          ) : (
            <ConversationHistory
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={handleOpenConv}
              onRenameConversation={onRenameConversation}
              onDeleteConversation={onDeleteConversation}
              onPinConversation={onPinConversation}
            />
          ))}
      </div>

      {/* Bottom Sidebar */}
      <div className="p-2.5 border-t border-neutral-200/80 dark:border-neutral-800 space-y-1.5 shrink-0">
        {isGuest ? (
          !isCollapsed ? (
            <div className="rounded-xl p-3 bg-white dark:bg-[#1A1A1A] border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              {typeof guestRemaining === 'number' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#171717] dark:text-neutral-200">
                    <span>Free prompts remaining: {guestRemaining}</span>
                    <span className="text-[#737373] tabular-nums">
                      {guestRemaining}/{guestMax}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E53935] transition-all"
                      style={{
                        width: `${Math.max(0, Math.min(100, (guestRemaining / Math.max(1, guestMax)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => triggerAuth('register')}
                  className="w-full py-2 rounded-lg bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold transition-colors"
                >
                  Create free account
                </button>
                <button
                  type="button"
                  onClick={() => triggerAuth('login')}
                  className="w-full py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 text-[#171717] dark:text-neutral-200 text-xs font-medium transition-colors"
                >
                  Sign in
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => triggerAuth('register')}
              title="Create free account"
              className="w-full p-2.5 rounded-xl bg-[#E53935] text-white flex items-center justify-center"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          )
        ) : (
          <>
            {!subscription?.active && dailyUsage && !isCollapsed && (
              <div className="rounded-xl px-3 py-2.5 bg-white dark:bg-[#1A1A1A] border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                <div className="text-[11px] font-medium text-[#171717] dark:text-neutral-200 tabular-nums leading-snug">
                  {dailyUsage.remainingTokens.toLocaleString()} / {dailyUsage.dailyAllowance.toLocaleString()} tokens remaining today.
                </div>
                <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      dailyUsage.remainingTokens === 0 ? 'bg-[#E53935]' : 'bg-[#171717] dark:bg-white'
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (dailyUsage.remainingTokens / Math.max(1, dailyUsage.dailyAllowance)) * 100),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {!subscription?.active && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  navigate('/pricing');
                }}
                title={isCollapsed ? 'Upgrade plan' : undefined}
                className={`w-full rounded-xl bg-[#F7F7F7] dark:bg-[#1A1A1A] border border-neutral-200 dark:border-neutral-800 hover:border-[#E53935]/50 transition-colors flex items-center ${
                  isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2.5 text-left'
                }`}
              >
                {isCollapsed ? (
                  <ArrowUpRight className="w-4 h-4 text-[#E53935]" />
                ) : (
                  <>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#171717] dark:text-white">
                        Upgrade plan
                      </div>
                      <div className="text-[11px] text-[#737373] dark:text-neutral-400">
                        $10/mo or $30/yr
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#E53935] shrink-0" />
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                navigate('/settings');
              }}
              title={isCollapsed ? 'Settings' : undefined}
              className={`w-full flex items-center rounded-xl text-sm font-medium transition-colors ${
                isCollapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
              } ${
                path === '/settings'
                  ? 'bg-[#E53935]/10 text-[#E53935]'
                  : 'text-[#171717] dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              {!isCollapsed && <span>Settings</span>}
            </button>

            <ProfileMenu
              collapsed={isCollapsed}
              onAfterNavigate={() => setMobileOpen(false)}
            />
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-screen w-full overflow-hidden flex bg-white dark:bg-[#101010]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-full bg-[#F7F7F7] dark:bg-[#141414] border-r border-neutral-200/80 dark:border-neutral-800 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[272px]'
        }`}
      >
        {renderSidebarInner(collapsed)}
      </aside>

      {/* Mobile Slide-out Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[284px] max-w-[85vw] h-full bg-[#F7F7F7] dark:bg-[#141414] border-r border-neutral-200 dark:border-neutral-800 shadow-2xl">
            {renderSidebarInner(false, true)}
          </aside>
        </div>
      )}

      {/* Center Workspace + Optional Contextual Right Panel */}
      <div className="flex-1 min-w-0 flex h-full overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
          <header className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-3 border-b border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-[#101010]">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              {headerLeft || (
                <h1 className="text-sm font-semibold text-[#171717] dark:text-white truncate">
                  {pageTitle || 'CARL GPT'}
                </h1>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerRight}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                title={resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#171717] dark:hover:text-white hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors shrink-0"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              {isGuest ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerAuth('login')}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors whitespace-nowrap"
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerAuth('register')}
                    className="px-3 py-1.5 rounded-lg bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Register
                  </button>
                </div>
              ) : (
                <div className="hidden sm:block">
                  <ProfileMenu placement="topbar" />
                </div>
              )}
            </div>
          </header>

          {firebaseUser && !firebaseUser.emailVerified && (
            <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200 shrink-0">
              <span className="flex items-center gap-1.5">
                <MailCheck className="w-4 h-4 shrink-0" />
                Verify {firebaseUser.email} to unlock administrator access and complete account setup.
              </span>
              <button
                type="button"
                disabled={verifying}
                onClick={() => void handleResendVerification()}
                className="font-semibold underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
              >
                {verifying ? 'Sending…' : 'Resend link'}
              </button>
            </div>
          )}

          <main className="flex-1 min-h-0 overflow-hidden flex flex-col">{children}</main>
        </div>

        {rightPanel && (
          <aside className="hidden xl:flex w-80 shrink-0 flex-col border-l border-slate-200/80 dark:border-slate-800/80 glass-surface">
            {rightPanel}
          </aside>
        )}
      </div>

      <SearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        userId={firebaseUser?.uid}
        conversations={conversations}
        onSelectConversation={handleOpenConv}
      />
    </div>
  );
}
