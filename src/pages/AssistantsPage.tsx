import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Briefcase,
  Code2,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';
import {
  createAssistant,
  deleteAssistant,
  listAssistants,
  updateAssistant,
} from '../firebase/firestoreService';
import { AppLayout } from '../layouts/AppLayout';
import type { CustomAssistant } from '../types';

const ICONS: Array<{ id: string; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'bot', label: 'Assistant', Icon: Bot },
  { id: 'code', label: 'Code', Icon: Code2 },
  { id: 'briefcase', label: 'Work', Icon: Briefcase },
  { id: 'sparkles', label: 'Creative', Icon: Sparkles },
];

const CAPABILITY_OPTIONS = [
  { id: 'chat', label: 'Chat' },
  { id: 'web', label: 'Web Search' },
  { id: 'coding', label: 'Coding' },
  { id: 'analysis', label: 'Data Analysis' },
];

function getIcon(id?: string) {
  return ICONS.find((i) => i.id === id)?.Icon || Bot;
}

export function AssistantsPage() {
  const { firebaseUser } = useAuth();
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const [assistants, setAssistants] = useState<CustomAssistant[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomAssistant | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [icon, setIcon] = useState('bot');
  const [capabilities, setCapabilities] = useState<string[]>(['chat']);

  const load = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const items = await listAssistants(firebaseUser.uid);
      setAssistants(items);
    } catch {
      showToast('Could not load assistants.', 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setInstructions('');
    setIcon('bot');
    setCapabilities(['chat']);
    setModalOpen(true);
  };

  const openEdit = (assistant: CustomAssistant) => {
    setEditing(assistant);
    setName(assistant.name);
    setDescription(assistant.description);
    setInstructions(assistant.instructions);
    setIcon(assistant.icon || 'bot');
    setCapabilities(assistant.capabilities?.length ? assistant.capabilities : ['chat']);
    setModalOpen(true);
  };

  const toggleCapability = (cap: string) => {
    setCapabilities((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !name.trim() || !instructions.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await updateAssistant(firebaseUser.uid, editing.assistantId, {
          name: name.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
          icon,
          capabilities: capabilities.length ? capabilities : ['chat'],
        });
        setAssistants((prev) =>
          prev.map((a) =>
            a.assistantId === editing.assistantId
              ? {
                  ...a,
                  name: name.trim(),
                  description: description.trim(),
                  instructions: instructions.trim(),
                  icon,
                  capabilities: capabilities.length ? capabilities : ['chat'],
                }
              : a,
          ),
        );
        showToast('Assistant updated.', 'success');
      } else {
        const created = await createAssistant(firebaseUser.uid, {
          name: name.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
          icon,
          capabilities: capabilities.length ? capabilities : ['chat'],
        });
        setAssistants((prev) => [created, ...prev]);
        showToast('Assistant created.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save assistant.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (assistantId: string) => {
    if (!firebaseUser) return;
    setDeletingId(assistantId);
    try {
      await deleteAssistant(firebaseUser.uid, assistantId);
      setAssistants((prev) => prev.filter((a) => a.assistantId !== assistantId));
      showToast('Assistant deleted.', 'info');
    } catch {
      showToast('Could not delete assistant.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppLayout pageTitle="My AI Assistants">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-white font-display">
                My AI Assistants
              </h1>
              <p className="text-sm text-[#737373] dark:text-neutral-400">
                Build reusable specialists with custom instructions and launch chats tailored to your workflows.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Assistant
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-2xl bg-neutral-200/60 dark:bg-neutral-800/50 animate-pulse"
                />
              ))}
            </div>
          ) : assistants.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-12 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E53935]/10 text-[#E53935] flex items-center justify-center">
                <Bot className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#171717] dark:text-white">
                  No custom assistants yet
                </h2>
                <p className="text-xs text-[#737373] dark:text-neutral-400 max-w-sm mx-auto">
                  Create an assistant for writing, engineering reviews, marketing copy, or research briefs.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Create Assistant
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {assistants.map((assistant) => {
                const Icon = getIcon(assistant.icon);
                return (
                  <div
                    key={assistant.assistantId}
                    className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-5 flex flex-col justify-between gap-4 hover:border-[#E53935]/50 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-xl bg-[#171717] dark:bg-white text-white dark:text-[#171717] flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(assistant)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-[#171717] dark:hover:text-white hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
                            aria-label="Edit assistant"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === assistant.assistantId}
                            onClick={() => void handleDelete(assistant.assistantId)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-[#E53935] hover:bg-[#E53935]/10"
                            aria-label="Delete assistant"
                          >
                            {deletingId === assistant.assistantId ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-[#171717] dark:text-white truncate">
                          {assistant.name}
                        </h3>
                        <p className="text-xs text-[#737373] dark:text-neutral-400 line-clamp-2">
                          {assistant.description || assistant.instructions}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(assistant.capabilities || ['chat']).map((cap) => (
                          <span
                            key={cap}
                            className="text-[10px] font-medium uppercase tracking-wide px-2 py-0.5 rounded-md bg-[#F7F7F7] dark:bg-neutral-800 text-[#737373] dark:text-neutral-300"
                          >
                            {cap}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/?assistantId=${encodeURIComponent(assistant.assistantId)}`)
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#171717] dark:bg-white text-white dark:text-[#171717] text-xs font-semibold hover:opacity-90 transition-opacity"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Start Chat
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#171717] dark:text-white">
                {editing ? 'Edit Assistant' : 'New Assistant'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-[#171717] dark:hover:text-white"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Technical Reviewer"
                className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                Short description
              </label>
              <input
                type="text"
                maxLength={300}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Concise summary of what this assistant helps with"
                className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                System instructions
              </label>
              <textarea
                rows={5}
                required
                maxLength={6000}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Define tone, expertise, formatting rules, and boundaries…"
                className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-2">
                  Icon
                </label>
                <div className="flex gap-2">
                  {ICONS.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      onClick={() => setIcon(id)}
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                        icon === id
                          ? 'bg-[#E53935] border-[#E53935] text-white'
                          : 'bg-[#F7F7F7] dark:bg-[#1A1A1A] border-neutral-200 dark:border-neutral-700 text-[#171717] dark:text-neutral-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-2">
                  Capabilities
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CAPABILITY_OPTIONS.map((cap) => {
                    const active = capabilities.includes(cap.id);
                    return (
                      <button
                        key={cap.id}
                        type="button"
                        onClick={() => toggleCapability(cap.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-[#171717] dark:bg-white text-white dark:text-[#171717] border-transparent'
                            : 'border-neutral-200 dark:border-neutral-700 text-[#737373] dark:text-neutral-300'
                        }`}
                      >
                        {cap.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-[#171717] dark:text-neutral-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !name.trim() || !instructions.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editing ? 'Save Changes' : 'Create Assistant'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  );
}
