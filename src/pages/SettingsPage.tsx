import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  Brain,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  Info,
  KeyRound,
  Link2,
  Loader2,
  Plug,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  User,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  clearAllMemories,
  createMemory,
  deleteAllUserConversations,
  deleteMemory,
  exportUserFirestoreData,
  listConversations,
  listMemories,
  updateMemory,
} from '../firebase/firestoreService';
import { AppLayout } from '../layouts/AppLayout';
import { apiFetch, ecosystemApi } from '../services/api';
import type {
  AgentStatusInfo,
  ConnectorInfo,
  MemoryItem,
  SharedLink,
  ThemePreference,
  VoiceName,
} from '../types';

type SettingsTab =
  | 'general'
  | 'personalization'
  | 'memory'
  | 'voice'
  | 'apps'
  | 'shares'
  | 'data'
  | 'subscription'
  | 'about';

const TABS: Array<{ id: SettingsTab; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'general', label: 'General', Icon: Settings },
  { id: 'personalization', label: 'Personalization', Icon: User },
  { id: 'memory', label: 'Memory', Icon: Brain },
  { id: 'voice', label: 'Voice', Icon: AudioLines },
  { id: 'apps', label: 'Connected Apps', Icon: Plug },
  { id: 'shares', label: 'Shared Links', Icon: Link2 },
  { id: 'data', label: 'Data', Icon: Database },
  { id: 'subscription', label: 'Subscription', Icon: CreditCard },
  { id: 'about', label: 'About', Icon: Info },
];

const VOICE_OPTIONS: Array<{ id: VoiceName; label: string; note: string }> = [
  { id: 'alloy', label: 'Alloy', note: 'Balanced and versatile' },
  { id: 'ash', label: 'Ash', note: 'Clear and direct' },
  { id: 'ballad', label: 'Ballad', note: 'Warm and melodic' },
  { id: 'coral', label: 'Coral', note: 'Bright and friendly' },
  { id: 'echo', label: 'Echo', note: 'Calm and measured' },
  { id: 'sage', label: 'Sage', note: 'Thoughtful and steady' },
  { id: 'shimmer', label: 'Shimmer', note: 'Crisp and expressive' },
  { id: 'verse', label: 'Verse', note: 'Natural and conversational' },
];

export function SettingsPage() {
  const {
    firebaseUser,
    profile,
    subscription,
    updatePreferences,
    requestPasswordReset,
    deleteAccount,
  } = useAuth();
  const { setPreference: applyTheme } = useTheme();
  const { navigate, search } = useRouter();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [displayName, setDisplayName] = useState(profile?.displayName || firebaseUser?.displayName || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || firebaseUser?.photoURL || '');
  const [themePreference, setThemePreference] = useState<ThemePreference>(profile?.themePreference || 'system');
  const [languagePreference, setLanguagePreference] = useState(profile?.languagePreference || 'en');
  const [voicePreference, setVoicePreference] = useState<VoiceName>(profile?.voicePreference || 'alloy');
  const [customInstructions, setCustomInstructions] = useState(profile?.customInstructions || '');
  const [responseStyle, setResponseStyle] = useState(profile?.responseStyle || 'balanced');
  const [formattingPreference, setFormattingPreference] = useState(profile?.formattingPreference || 'structured');
  const [interests, setInterests] = useState(profile?.interests || '');
  const [memoryEnabled, setMemoryEnabled] = useState(profile?.memoryEnabled !== false);

  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);

  // Memory state
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [loadingMemories, setLoadingMemories] = useState(false);
  const [newMemoryText, setNewMemoryText] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] = useState<MemoryItem['category']>('preference');
  const [addingMemory, setAddingMemory] = useState(false);

  // Connected Apps & Agent status
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([]);
  const [agentStatus, setAgentStatus] = useState<AgentStatusInfo | null>(null);
  const [loadingApps, setLoadingApps] = useState(false);

  // Shared Links state
  const [shares, setShares] = useState<SharedLink[]>([]);
  const [loadingShares, setLoadingShares] = useState(false);

  // Data tab state
  const [chatCount, setChatCount] = useState<number | null>(null);
  const [showClearChatsModal, setShowClearChatsModal] = useState(false);
  const [clearingChats, setClearingChats] = useState(false);

  // Delete account modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const param = new URLSearchParams(search).get('tab') as SettingsTab | null;
    if (param && TABS.some((t) => t.id === param)) {
      setActiveTab(param);
    }
  }, [search]);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    listConversations(firebaseUser.uid, 100)
      .then((items) => {
        if (active) setChatCount(items.length);
      })
      .catch(() => {
        if (active) setChatCount(null);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  useEffect(() => {
    if (activeTab === 'memory' && firebaseUser) {
      setLoadingMemories(true);
      listMemories(firebaseUser.uid)
        .then(setMemories)
        .catch(() => showToast('Could not load memories.', 'error'))
        .finally(() => setLoadingMemories(false));
    } else if (activeTab === 'apps') {
      setLoadingApps(true);
      Promise.all([
        ecosystemApi.listConnectors().catch(() => ({ connectors: [] })),
        ecosystemApi.getAgentStatus().catch(() => null),
      ])
        .then(([c, a]) => {
          setConnectors(c.connectors || []);
          setAgentStatus(a);
        })
        .finally(() => setLoadingApps(false));
    } else if (activeTab === 'shares') {
      setLoadingShares(true);
      ecosystemApi
        .listShares()
        .then((res) => setShares(res.shares || []))
        .catch(() => showToast('Could not load shared links.', 'error'))
        .finally(() => setLoadingShares(false));
    }
  }, [activeTab, firebaseUser, showToast]);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      applyTheme(themePreference);
      await updatePreferences({
        displayName,
        photoURL: photoURL.trim(),
        themePreference,
        languagePreference,
        voicePreference,
        customInstructions,
        responseStyle,
        formattingPreference,
        interests,
        memoryEnabled,
      });
      showToast('Settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMemoryMaster = async () => {
    const next = !memoryEnabled;
    setMemoryEnabled(next);
    try {
      await updatePreferences({ memoryEnabled: next });
      showToast(next ? 'Memory enabled.' : 'Memory paused.', 'info');
    } catch {
      setMemoryEnabled(!next);
      showToast('Could not update memory setting.', 'error');
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !newMemoryText.trim()) return;
    setAddingMemory(true);
    try {
      const created = await createMemory(firebaseUser.uid, {
        content: newMemoryText.trim(),
        category: newMemoryCategory,
      });
      setMemories((prev) => [created, ...prev]);
      setNewMemoryText('');
      showToast('Memory saved.', 'success');
    } catch {
      showToast('Could not save memory.', 'error');
    } finally {
      setAddingMemory(false);
    }
  };

  const handleToggleMemoryItem = async (item: MemoryItem) => {
    if (!firebaseUser) return;
    const next = !item.enabled;
    setMemories((prev) =>
      prev.map((m) => (m.memoryId === item.memoryId ? { ...m, enabled: next } : m)),
    );
    try {
      await updateMemory(firebaseUser.uid, item.memoryId, { enabled: next });
    } catch {
      setMemories((prev) =>
        prev.map((m) => (m.memoryId === item.memoryId ? { ...m, enabled: !next } : m)),
      );
      showToast('Could not update memory.', 'error');
    }
  };

  const handleDeleteMemoryItem = async (memoryId: string) => {
    if (!firebaseUser) return;
    try {
      await deleteMemory(firebaseUser.uid, memoryId);
      setMemories((prev) => prev.filter((m) => m.memoryId !== memoryId));
      showToast('Memory removed.', 'info');
    } catch {
      showToast('Could not remove memory.', 'error');
    }
  };

  const handleClearMemories = async () => {
    if (!firebaseUser) return;
    try {
      await clearAllMemories(firebaseUser.uid);
      setMemories([]);
      showToast('All memories cleared.', 'info');
    } catch {
      showToast('Could not clear memories.', 'error');
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    try {
      await ecosystemApi.revokeShare(shareId);
      setShares((prev) => prev.filter((s) => s.shareId !== shareId));
      showToast('Shared link revoked.', 'info');
    } catch {
      showToast('Could not revoke link.', 'error');
    }
  };

  const handleExport = async () => {
    if (!firebaseUser) return;
    setExporting(true);
    try {
      const payload = await exportUserFirestoreData(firebaseUser.uid);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `carl-gpt-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Your data export has been downloaded.', 'success');
    } catch {
      showToast('Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleClearConversations = async () => {
    if (!firebaseUser) return;
    setClearingChats(true);
    try {
      const count = await deleteAllUserConversations(firebaseUser.uid);
      setChatCount(0);
      setShowClearChatsModal(false);
      showToast(`Deleted ${count} ${count === 1 ? 'conversation' : 'conversations'}.`, 'info');
    } catch {
      showToast('Could not delete conversations.', 'error');
    } finally {
      setClearingChats(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!firebaseUser?.email) return;
    setResetting(true);
    try {
      await requestPasswordReset(firebaseUser.email);
      showToast('Password reset email sent.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send reset email.', 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleOpenPortal = async () => {
    setOpeningPortal(true);
    try {
      const res = await apiFetch<{ url: string }>('/api/stripe/portal', { method: 'POST' });
      if (res.url) window.location.assign(res.url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open billing portal.', 'error');
    } finally {
      setOpeningPortal(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (confirmEmail.trim().toLowerCase() !== (firebaseUser?.email || '').toLowerCase()) {
      showToast('Please type your exact email address to confirm.', 'error');
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount();
      showToast('Your account and data have been deleted.', 'info');
      navigate('/');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Recent sign-in required to delete account. Please sign out, sign back in, and retry.',
        'error',
      );
    } finally {
      setDeleting(false);
    }
  };

  const renewalDate = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toLocaleDateString(undefined, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  return (
    <AppLayout pageTitle="Settings">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
              Settings
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage your appearance, profile, voice, privacy, and subscription preferences.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Category Navigation */}
            <nav
              aria-label="Settings categories"
              className="md:col-span-3 flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0"
            >
              {TABS.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#2563EB]/10 dark:bg-[#22D3EE]/12 text-[#2563EB] dark:text-[#22D3EE] font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Tab Panel */}
            <div className="md:col-span-9">
              {activeTab === 'general' && (
                <form
                  onSubmit={handleSave}
                  className="glass-surface-strong rounded-2xl p-6 space-y-6"
                >
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">General</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Configure theme, display language, and accessibility preferences.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                        Appearance
                      </label>
                      <div className="grid grid-cols-3 gap-2.5">
                        {([
                          { id: 'system', label: 'System' },
                          { id: 'light', label: 'Light' },
                          { id: 'dark', label: 'Dark' },
                        ] as Array<{ id: ThemePreference; label: string }>).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setThemePreference(opt.id);
                              applyTheme(opt.id);
                            }}
                            className={`py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors ${
                              themePreference === opt.id
                                ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#22D3EE]'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Language
                      </label>
                      <select
                        value={languagePreference}
                        onChange={(e) => setLanguagePreference(e.target.value)}
                        className="w-full sm:w-64 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white"
                      >
                        <option value="en">English</option>
                        <option value="es">Español</option>
                        <option value="fr">Français</option>
                        <option value="de">Deutsch</option>
                        <option value="ja">日本語</option>
                      </select>
                    </div>

                    <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                      <SlidersHorizontal className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
                      <p className="leading-relaxed">
                        Animations and voice waveform motion automatically respect your device&apos;s
                        reduced-motion accessibility preference.
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Save Changes
                    </button>
                  </div>
                </form>
              )}

              {activeTab === 'personalization' && (
                <form
                  onSubmit={handleSave}
                  className="glass-surface-strong rounded-2xl p-6 space-y-6"
                >
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Personalization
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Update how your profile appears across CARL GPT.
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#8B5CF6] text-white flex items-center justify-center text-lg font-bold overflow-hidden shrink-0">
                      {photoURL ? (
                        <img
                          src={photoURL}
                          alt={displayName || 'User avatar'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (displayName || firebaseUser?.email || 'U').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {displayName || 'Your Account'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {firebaseUser?.email}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Display name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Email address
                      </label>
                      <input
                        type="email"
                        disabled
                        value={firebaseUser?.email || ''}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-800/50 text-sm text-slate-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Avatar URL (optional)
                    </label>
                    <input
                      type="url"
                      maxLength={500}
                      value={photoURL}
                      onChange={(e) => setPhotoURL(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Custom Instructions
                      </label>
                      <textarea
                        rows={4}
                        maxLength={4000}
                        value={customInstructions}
                        onChange={(e) => setCustomInstructions(e.target.value)}
                        placeholder="How should CARL GPT respond? Mention your role, tone, or preferences…"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Response Style
                        </label>
                        <select
                          value={responseStyle}
                          onChange={(e) => setResponseStyle(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white"
                        >
                          <option value="balanced">Balanced</option>
                          <option value="concise">Concise &amp; Direct</option>
                          <option value="detailed">Detailed &amp; Analytical</option>
                          <option value="conversational">Conversational</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Formatting Preference
                        </label>
                        <select
                          value={formattingPreference}
                          onChange={(e) => setFormattingPreference(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white"
                        >
                          <option value="structured">Structured headings &amp; bullets</option>
                          <option value="prose">Natural paragraphs</option>
                          <option value="tables">Tables &amp; summaries</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Interests &amp; Focus Areas
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        value={interests}
                        onChange={(e) => setInterests(e.target.value)}
                        placeholder="e.g., TypeScript, product strategy, finance, design systems"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={resetting}
                      onClick={() => void handlePasswordReset()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {resetting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="w-3.5 h-3.5" />
                      )}
                      Send Password Reset Email
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Save Changes
                    </button>
                  </div>
                </form>
              )}

              {activeTab === 'memory' && (
                <div className="glass-surface-strong rounded-2xl p-6 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-[#171717] dark:text-white">
                        Memory
                      </h2>
                      <p className="text-xs text-[#737373] dark:text-neutral-400">
                        Manage facts and preferences CARL GPT can reference across conversations.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleMemoryMaster()}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        memoryEnabled
                          ? 'bg-[#E53935] text-white'
                          : 'bg-neutral-200 dark:bg-neutral-800 text-[#737373]'
                      }`}
                    >
                      {memoryEnabled ? 'Memory On' : 'Memory Paused'}
                    </button>
                  </div>

                  <form onSubmit={handleAddMemory} className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      maxLength={500}
                      value={newMemoryText}
                      onChange={(e) => setNewMemoryText(e.target.value)}
                      placeholder="Add a preference, goal, or fact to remember…"
                      className="flex-1 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white"
                    />
                    <select
                      value={newMemoryCategory}
                      onChange={(e) => setNewMemoryCategory(e.target.value as MemoryItem['category'])}
                      className="rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3 py-2.5 text-xs text-[#171717] dark:text-white"
                    >
                      <option value="preference">Preference</option>
                      <option value="goal">Goal</option>
                      <option value="fact">Fact</option>
                      <option value="style">Style</option>
                    </select>
                    <button
                      type="submit"
                      disabled={addingMemory || !newMemoryText.trim()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#171717] dark:bg-white text-white dark:text-[#171717] text-xs font-semibold disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </form>

                  {loadingMemories ? (
                    <div className="py-8 flex justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-[#E53935]" />
                    </div>
                  ) : memories.length === 0 ? (
                    <p className="text-xs text-[#737373] dark:text-neutral-400 py-6 text-center">
                      No saved memories yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
                        {memories.map((mem) => (
                          <div
                            key={mem.memoryId}
                            className="p-3.5 flex items-start justify-between gap-3 bg-white dark:bg-[#141414]"
                          >
                            <div className="space-y-1 min-w-0 flex-1">
                              <p
                                className={`text-xs leading-relaxed ${
                                  mem.enabled
                                    ? 'text-[#171717] dark:text-white'
                                    : 'text-[#737373] line-through'
                                }`}
                              >
                                {mem.content}
                              </p>
                              <span className="inline-block text-[10px] font-semibold uppercase tracking-wide text-[#737373]">
                                {mem.category}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleToggleMemoryItem(mem)}
                                className="text-[11px] font-medium text-[#737373] hover:text-[#171717] dark:hover:text-white"
                              >
                                {mem.enabled ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteMemoryItem(mem.memoryId)}
                                className="p-1 rounded-lg text-neutral-400 hover:text-[#E53935]"
                                aria-label="Delete memory"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleClearMemories()}
                          className="text-xs font-medium text-[#E53935] hover:underline"
                        >
                          Clear all memories
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'apps' && (
                <div className="space-y-4">
                  <div className="glass-surface-strong rounded-2xl p-6 space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-[#171717] dark:text-white">
                        Connected Apps
                      </h2>
                      <p className="text-xs text-[#737373] dark:text-neutral-400">
                        External integrations require OAuth credentials configured on the server. Unconfigured connectors remain inactive.
                      </p>
                    </div>
                    {loadingApps ? (
                      <div className="py-8 flex justify-center">
                        <Loader2 className="w-5 h-5 animate-spin text-[#E53935]" />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {connectors.map((conn) => (
                          <div
                            key={conn.id}
                            className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-4 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-[#171717] dark:text-white">
                                {conn.name}
                              </span>
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md ${
                                  conn.connected
                                    ? 'bg-emerald-500/10 text-emerald-600'
                                    : conn.configured
                                      ? 'bg-amber-500/10 text-amber-600'
                                      : 'bg-neutral-200 dark:bg-neutral-800 text-[#737373]'
                                }`}
                              >
                                {conn.connected
                                  ? 'Connected'
                                  : conn.configured
                                    ? 'Ready'
                                    : 'Not configured'}
                              </span>
                            </div>
                            <p className="text-xs text-[#737373] dark:text-neutral-400">
                              {conn.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {agentStatus && (
                    <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-5 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#171717] dark:text-white">
                        <ShieldCheck className="w-4 h-4 text-[#E53935]" />
                        <span>Agent &amp; Execution Sandbox Status</span>
                      </div>
                      <p className="text-xs text-[#737373] dark:text-neutral-400 leading-relaxed">
                        {agentStatus.reason}
                      </p>
                      <div className="flex flex-wrap gap-4 text-[11px] text-[#737373] dark:text-neutral-400 pt-1">
                        <span>
                          Computer Use:{' '}
                          <strong className="text-[#171717] dark:text-white">
                            {agentStatus.computerUseAvailable ? 'Enabled' : 'Unavailable'}
                          </strong>
                        </span>
                        <span>
                          Code Sandbox:{' '}
                          <strong className="text-[#171717] dark:text-white">
                            {agentStatus.codeExecutionSandboxAvailable ? 'Enabled' : 'Unavailable'}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'shares' && (
                <div className="glass-surface-strong rounded-2xl p-6 space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-[#171717] dark:text-white">
                      Shared Links
                    </h2>
                    <p className="text-xs text-[#737373] dark:text-neutral-400">
                      Manage read-only public links created from your conversations or research reports. Revoking disables access immediately.
                    </p>
                  </div>
                  {loadingShares ? (
                    <div className="py-8 flex justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-[#E53935]" />
                    </div>
                  ) : shares.length === 0 ? (
                    <p className="text-xs text-[#737373] dark:text-neutral-400 py-6 text-center">
                      No active shared links.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
                      {shares.map((s) => (
                        <div
                          key={s.shareId}
                          className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#141414]"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs font-semibold text-[#171717] dark:text-white truncate">
                              {s.title}
                            </p>
                            <p className="text-[11px] text-[#737373] dark:text-neutral-400">
                              {s.resourceType} · Created{' '}
                              {new Date(s.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => navigate(`/shared/${s.token}`)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Open
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRevokeShare(s.shareId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#E53935] hover:bg-[#E53935]/10"
                            >
                              <Trash2 className="w-3 h-3" />
                              Revoke
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'voice' && (
                <form
                  onSubmit={handleSave}
                  className="glass-surface-strong rounded-2xl p-6 space-y-6"
                >
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Voice</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Choose your default voice for real-time conversations and spoken replies.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {VOICE_OPTIONS.map((v) => {
                      const selected = voicePreference === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setVoicePreference(v.id)}
                          className={`p-3.5 rounded-xl border text-left transition-colors ${
                            selected
                              ? 'border-[#2563EB] bg-[#2563EB]/10'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <p
                            className={`text-sm font-semibold ${
                              selected
                                ? 'text-[#2563EB] dark:text-[#22D3EE]'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {v.label}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {v.note}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => navigate('/voice')}
                      className="text-xs font-medium text-[#2563EB] dark:text-[#22D3EE] hover:underline"
                    >
                      Test voices in Voice Mode
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Save Voice
                    </button>
                  </div>
                </form>
              )}

              {activeTab === 'data' && (
                <div className="space-y-4">
                  <div className="glass-surface-strong rounded-2xl p-6 space-y-5">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Data &amp; Privacy
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Export a copy of your workspace data or manage stored conversations.
                      </p>
                    </div>

                    <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                      <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            Export my data
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            Download profile, projects, images, and{' '}
                            {chatCount === null ? 'your' : chatCount} saved chats as JSON.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={exporting}
                          onClick={() => void handleExport()}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {exporting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          Export JSON
                        </button>
                      </div>

                      <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            Delete all conversations
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Permanently clear your chat history while keeping your account active.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={chatCount === 0}
                          onClick={() => setShowClearChatsModal(true)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800/70 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete All Chats
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="glass-surface rounded-2xl p-6 border border-rose-500/25 space-y-3">
                    <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">
                      Delete Account
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Permanently remove your profile, conversations, projects, generated images,
                      and cancel any active Stripe subscription. This action cannot be undone.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowDeleteModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete My Account
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'subscription' && (
                <div className="glass-surface-strong rounded-2xl p-6 space-y-5">
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Subscription
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      View your current plan status and manage billing via Stripe.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 p-4 space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400 text-xs">Plan</span>
                      <span className="font-semibold text-slate-900 dark:text-white capitalize">
                        {subscription?.active ? subscription.plan : 'Free / Inactive'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400 text-xs">Status</span>
                      <span className="font-medium text-slate-900 dark:text-white capitalize">
                        {subscription?.status || 'inactive'}
                      </span>
                    </div>
                    {renewalDate && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400 text-xs">
                          {subscription?.cancelAtPeriodEnd ? 'Ends on' : 'Renews on'}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                          {renewalDate}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {subscription?.hasStripeCustomer && (
                      <button
                        type="button"
                        disabled={openingPortal}
                        onClick={() => void handleOpenPortal()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {openingPortal ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ExternalLink className="w-3.5 h-3.5" />
                        )}
                        Manage in Stripe Portal
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('/pricing')}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {subscription?.active ? 'Compare Plans' : 'Upgrade Plan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/billing')}
                      className="px-4 py-2.5 rounded-xl text-xs font-medium text-[#2563EB] dark:text-[#22D3EE] hover:underline"
                    >
                      View Usage &amp; Billing
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'about' && (
                <div className="glass-surface-strong rounded-2xl p-6 space-y-5">
                  <BrandLogo size="md" />
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                    CARL GPT is an independent AI assistant workspace combining streaming chat,
                    image generation and editing, real-time voice conversations, document analysis,
                    and organized projects.
                  </p>
                  <div className="divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                    <div className="py-3 flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Version</span>
                      <span className="font-mono font-medium text-slate-900 dark:text-white">
                        1.0.0
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Terms of Service</span>
                      <button
                        type="button"
                        onClick={() => navigate('/terms')}
                        className="font-medium text-[#2563EB] dark:text-[#22D3EE] hover:underline"
                      >
                        View Terms
                      </button>
                    </div>
                    <div className="py-3 flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Privacy Policy</span>
                      <button
                        type="button"
                        onClick={() => navigate('/privacy')}
                        className="font-medium text-[#2563EB] dark:text-[#22D3EE] hover:underline"
                      >
                        View Privacy Policy
                      </button>
                    </div>
                    <div className="py-3 flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Support</span>
                      <a
                        href="mailto:support@carlgpt.app"
                        className="font-medium text-[#2563EB] dark:text-[#22D3EE] hover:underline"
                      >
                        support@carlgpt.app
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Delete All Conversations Modal */}
      {showClearChatsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="max-w-sm w-full glass-surface-strong rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-base font-bold">Delete all conversations?</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              This will permanently remove your saved chat threads and messages. Projects and
              generated images will not be deleted.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowClearChatsModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearingChats}
                onClick={() => void handleClearConversations()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {clearingChats && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="max-w-md w-full glass-surface-strong rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-lg font-bold">Confirm Account Deletion</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Type <strong>{firebaseUser?.email}</strong> below to permanently delete your account
              and associated data.
            </p>
            <input
              type="email"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={firebaseUser?.email || ''}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteAccount()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
