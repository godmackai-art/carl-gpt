import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Code2,
  Database,
  Download,
  FileText,
  Folder,
  FolderOpen,
  Layers,
  Link2,
  Loader2,
  MessageSquarePlus,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  X,
} from 'lucide-react';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';
import {
  createProject,
  deleteProject,
  listConversations,
  listProjects,
  updateConversation,
  updateProject,
} from '../firebase/firestoreService';
import { AppLayout } from '../layouts/AppLayout';
import { apiFetch, fetchAuthenticatedMediaBlobUrl } from '../services/api';
import type { ChatConversation, ProjectFileItem, ProjectItem } from '../types';

const PROJECT_ICONS: Array<{ id: string; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'folder', label: 'Folder', Icon: Folder },
  { id: 'briefcase', label: 'Work', Icon: Briefcase },
  { id: 'code', label: 'Code', Icon: Code2 },
  { id: 'book', label: 'Research', Icon: BookOpen },
  { id: 'sparkles', label: 'Ideas', Icon: Sparkles },
  { id: 'palette', label: 'Design', Icon: Palette },
  { id: 'rocket', label: 'Launch', Icon: Rocket },
  { id: 'database', label: 'Data', Icon: Database },
  { id: 'layers', label: 'System', Icon: Layers },
];

function getProjectIcon(iconId?: string) {
  return PROJECT_ICONS.find((entry) => entry.id === iconId)?.Icon || Folder;
}

function formatTimestamp(ts: unknown): string {
  const ms = (ts as { toMillis?: () => number })?.toMillis?.();
  if (!ms) return 'Just now';
  const diffMs = Date.now() - ms;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface ProjectCardProps {
  project: ProjectItem;
  conversationCount: number;
  onOpen: (project: ProjectItem) => void;
  onEdit: (project: ProjectItem) => void;
  onDelete: (project: ProjectItem) => void;
}

export function ProjectCard({
  project,
  conversationCount,
  onOpen,
  onEdit,
  onDelete,
}: ProjectCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const Icon = getProjectIcon(project.icon);
  const fileCount = project.files?.length || 0;

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  return (
    <div
      onClick={() => onOpen(project)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(project);
        }
      }}
      className="group relative glass-surface rounded-2xl p-5 flex flex-col justify-between gap-4 text-left cursor-pointer border border-slate-200/70 dark:border-white/10 hover:border-[#2563EB]/40 dark:hover:border-[#22D3EE]/35 hover:shadow-md transition-all"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563EB]/12 via-[#22D3EE]/12 to-[#8B5CF6]/12 dark:from-[#2563EB]/25 dark:to-[#8B5CF6]/25 flex items-center justify-center text-[#2563EB] dark:text-[#22D3EE]">
            <Icon className="w-5 h-5" />
          </div>

          <div
            ref={menuRef}
            className="relative"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Project options"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/70 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-1 w-36 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 shadow-xl py-1 z-20">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(project);
                  }}
                  className="w-full px-3 py-2 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(project);
                  }}
                  className="w-full px-3 py-2 text-left text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {project.name}
          </h3>
          {project.description ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
              {project.description}
            </p>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500 italic">No description added</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/60 dark:border-white/5 tabular-nums">
        <span>
          {conversationCount} {conversationCount === 1 ? 'chat' : 'chats'} · {fileCount}{' '}
          {fileCount === 1 ? 'file' : 'files'}
        </span>
        <span>{formatTimestamp(project.updatedAt)}</span>
      </div>
    </div>
  );
}

export function ProjectsWorkspace() {
  const { firebaseUser } = useAuth();
  const { navigate, search } = useRouter();
  const { showToast } = useToast();

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formInstructions, setFormInstructions] = useState('');
  const [formIcon, setFormIcon] = useState('folder');
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal state
  const [deletingTarget, setDeletingTarget] = useState<ProjectItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Linking & File uploads inside detail view
  const [linkConvId, setLinkConvId] = useState('');
  const [linking, setLinking] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [projList, convList] = await Promise.all([
        listProjects(firebaseUser.uid, 100),
        listConversations(firebaseUser.uid, 100),
      ]);
      setProjects(projList);
      setConversations(convList);
    } catch {
      showToast('Could not load projects.', 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const paramId = new URLSearchParams(search).get('id');
    if (paramId) setSelectedProjectId(paramId);
  }, [search]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.projectId === selectedProjectId) || null,
    [projects, selectedProjectId],
  );

  const conversationCountByProject = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of conversations) {
      if (c.projectId) counts.set(c.projectId, (counts.get(c.projectId) || 0) + 1);
    }
    return counts;
  }, [conversations]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q),
    );
  }, [projects, query]);

  const projectConversations = useMemo(
    () =>
      selectedProject
        ? conversations.filter((c) => c.projectId === selectedProject.projectId)
        : [],
    [conversations, selectedProject],
  );

  const unlinkedConversations = useMemo(
    () =>
      selectedProject
        ? conversations.filter((c) => c.projectId !== selectedProject.projectId)
        : [],
    [conversations, selectedProject],
  );

  const openCreateModal = () => {
    setEditingProject(null);
    setFormName('');
    setFormDescription('');
    setFormInstructions('');
    setFormIcon('folder');
    setModalOpen(true);
  };

  const openEditModal = (project: ProjectItem) => {
    setEditingProject(project);
    setFormName(project.name);
    setFormDescription(project.description || '');
    setFormInstructions(project.instructions || '');
    setFormIcon(project.icon || 'folder');
    setModalOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !formName.trim()) return;
    setSaving(true);
    try {
      if (editingProject) {
        await updateProject(firebaseUser.uid, editingProject.projectId, {
          name: formName.trim(),
          description: formDescription.trim(),
          instructions: formInstructions.trim(),
          icon: formIcon,
        });
        setProjects((prev) =>
          prev.map((p) =>
            p.projectId === editingProject.projectId
              ? {
                  ...p,
                  name: formName.trim(),
                  description: formDescription.trim(),
                  instructions: formInstructions.trim(),
                  icon: formIcon,
                }
              : p,
          ),
        );
        showToast('Project updated.', 'success');
      } else {
        const created = await createProject(firebaseUser.uid, {
          name: formName.trim(),
          description: formDescription.trim(),
          instructions: formInstructions.trim(),
          icon: formIcon,
        });
        setProjects((prev) => [created, ...prev]);
        setSelectedProjectId(created.projectId);
        showToast('Project created.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save project.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!firebaseUser || !deletingTarget) return;
    setDeleting(true);
    try {
      await deleteProject(firebaseUser.uid, deletingTarget.projectId);
      setProjects((prev) => prev.filter((p) => p.projectId !== deletingTarget.projectId));
      // Detach projectId from local conversation state for immediate feedback
      const affected = conversations.filter((c) => c.projectId === deletingTarget.projectId);
      await Promise.all(
        affected.map((c) =>
          updateConversation(firebaseUser.uid, c.conversationId, { projectId: '' }).catch(() => {}),
        ),
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.projectId === deletingTarget.projectId ? { ...c, projectId: undefined } : c,
        ),
      );
      if (selectedProjectId === deletingTarget.projectId) setSelectedProjectId(null);
      setDeletingTarget(null);
      showToast('Project deleted.', 'info');
    } catch {
      showToast('Could not delete project.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleLinkConversation = async () => {
    if (!firebaseUser || !selectedProject || !linkConvId) return;
    setLinking(true);
    try {
      await updateConversation(firebaseUser.uid, linkConvId, {
        projectId: selectedProject.projectId,
      });
      setConversations((prev) =>
        prev.map((c) =>
          c.conversationId === linkConvId ? { ...c, projectId: selectedProject.projectId } : c,
        ),
      );
      setLinkConvId('');
      showToast('Conversation linked to project.', 'success');
    } catch {
      showToast('Could not link conversation.', 'error');
    } finally {
      setLinking(false);
    }
  };

  const handleUnlinkConversation = async (conversationId: string) => {
    if (!firebaseUser) return;
    try {
      await updateConversation(firebaseUser.uid, conversationId, { projectId: '' });
      setConversations((prev) =>
        prev.map((c) => (c.conversationId === conversationId ? { ...c, projectId: undefined } : c)),
      );
      showToast('Conversation removed from project.', 'info');
    } catch {
      showToast('Could not unlink conversation.', 'error');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser || !selectedProject) return;
    e.target.value = '';
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploaded = await apiFetch<{
        uploadId: string;
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        downloadUrl?: string;
      }>('/api/files/upload', { method: 'POST', body: fd });

      const newFile: ProjectFileItem = {
        uploadId: uploaded.uploadId,
        name: uploaded.fileName,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        downloadUrl: uploaded.downloadUrl,
      };
      const nextFiles = [newFile, ...(selectedProject.files || [])].slice(0, 25);
      await updateProject(firebaseUser.uid, selectedProject.projectId, { files: nextFiles });
      setProjects((prev) =>
        prev.map((p) =>
          p.projectId === selectedProject.projectId ? { ...p, files: nextFiles } : p,
        ),
      );
      showToast(`Uploaded ${uploaded.fileName}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File upload failed.', 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleRemoveFile = async (uploadId: string) => {
    if (!firebaseUser || !selectedProject) return;
    const nextFiles = (selectedProject.files || []).filter((f) => f.uploadId !== uploadId);
    try {
      await updateProject(firebaseUser.uid, selectedProject.projectId, { files: nextFiles });
      setProjects((prev) =>
        prev.map((p) =>
          p.projectId === selectedProject.projectId ? { ...p, files: nextFiles } : p,
        ),
      );
      showToast('File removed from project.', 'info');
    } catch {
      showToast('Could not remove file.', 'error');
    }
  };

  const handleDownloadFile = async (file: ProjectFileItem) => {
    if (!file.downloadUrl) {
      showToast('Download link unavailable.', 'error');
      return;
    }
    try {
      const url = await fetchAuthenticatedMediaBlobUrl(file.downloadUrl);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      showToast('Could not download file.', 'error');
    }
  };

  const SelectedIcon = selectedProject ? getProjectIcon(selectedProject.icon) : FolderOpen;

  return (
    <AppLayout pageTitle="Projects" conversations={conversations}>
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {selectedProject ? (
            <>
              {/* Detail Header */}
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setSelectedProjectId(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All Projects
                </button>

                <div className="glass-surface-strong rounded-2xl p-6 flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0 flex-1">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2563EB]/15 via-[#22D3EE]/15 to-[#8B5CF6]/15 dark:from-[#2563EB]/30 dark:to-[#8B5CF6]/30 flex items-center justify-center text-[#2563EB] dark:text-[#22D3EE] shrink-0">
                      <SelectedIcon className="w-6 h-6" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate font-display">
                        {selectedProject.name}
                      </h1>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                        {selectedProject.description ||
                          'Organize related conversations and reference documents in one place.'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
                        {projectConversations.length}{' '}
                        {projectConversations.length === 1 ? 'conversation' : 'conversations'} ·{' '}
                        {selectedProject.files?.length || 0}{' '}
                        {(selectedProject.files?.length || 0) === 1 ? 'file' : 'files'} · Updated{' '}
                        {formatTimestamp(selectedProject.updatedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/chat?projectId=${encodeURIComponent(selectedProject.projectId)}`)
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
                    >
                      <MessageSquarePlus className="w-4 h-4" />
                      New Chat in Project
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedProject)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Edit project"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingTarget(selectedProject)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 hover:border-rose-300 dark:hover:border-rose-800"
                      aria-label="Delete project"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-[#737373] dark:text-neutral-400">
                      Project Instructions
                    </h2>
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedProject)}
                      className="text-xs font-medium text-[#E53935] hover:underline"
                    >
                      {selectedProject.instructions ? 'Edit' : 'Add instructions'}
                    </button>
                  </div>
                  {selectedProject.instructions ? (
                    <p className="text-xs text-[#171717] dark:text-neutral-200 whitespace-pre-wrap leading-relaxed">
                      {selectedProject.instructions}
                    </p>
                  ) : (
                    <p className="text-xs text-[#737373] dark:text-neutral-400 italic">
                      Add persistent instructions so every chat inside this project follows your tone, format, and constraints.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Linked Conversations */}
                <section className="lg:col-span-7 glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Conversations
                    </h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {projectConversations.length} linked
                    </span>
                  </div>

                  {unlinkedConversations.length > 0 && (
                    <div className="flex items-center gap-2">
                      <select
                        value={linkConvId}
                        onChange={(e) => setLinkConvId(e.target.value)}
                        className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">Link an existing conversation…</option>
                        {unlinkedConversations.map((c) => (
                          <option key={c.conversationId} value={c.conversationId}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!linkConvId || linking}
                        onClick={() => void handleLinkConversation()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 shrink-0"
                      >
                        {linking ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" />
                        )}
                        Link
                      </button>
                    </div>
                  )}

                  {projectConversations.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80 py-10 px-4 text-center space-y-2">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                        No conversations in this project yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Start a new chat or link an existing thread from the dropdown above.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                      {projectConversations.map((conv) => (
                        <div
                          key={conv.conversationId}
                          className="py-3 flex items-center justify-between gap-3 group"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/chat?id=${encodeURIComponent(conv.conversationId)}`)
                            }
                            className="flex-1 min-w-0 text-left"
                          >
                            <p className="text-sm font-medium text-slate-900 dark:text-white group-hover:text-[#2563EB] dark:group-hover:text-[#22D3EE] truncate transition-colors">
                              {conv.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                              {conv.lastMessagePreview || `${conv.messageCount} messages`} ·{' '}
                              {formatTimestamp(conv.updatedAt)}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUnlinkConversation(conv.conversationId)}
                            title="Remove from project"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Project Files */}
                <section className="lg:col-span-5 glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Reference Files
                    </h2>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt,.csv,image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingFile}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB]/10 hover:bg-[#2563EB]/15 text-[#2563EB] dark:text-[#22D3EE] text-xs font-semibold disabled:opacity-50"
                    >
                      {uploadingFile ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {uploadingFile ? 'Uploading…' : 'Upload File'}
                    </button>
                  </div>

                  {!selectedProject.files || selectedProject.files.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80 py-10 px-4 text-center space-y-1.5">
                      <FileText className="w-6 h-6 mx-auto text-slate-400" />
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        No files attached yet
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        PDF, DOCX, TXT, CSV, or images up to 10 MB.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedProject.files.map((file) => (
                        <div
                          key={file.uploadId}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 px-3 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <FileText className="w-4 h-4 text-[#2563EB] dark:text-[#22D3EE] shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                                {file.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatBytes(file.sizeBytes)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {file.downloadUrl && (
                              <button
                                type="button"
                                onClick={() => void handleDownloadFile(file)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                                aria-label="Download file"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleRemoveFile(file.uploadId)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                              aria-label="Remove file"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          ) : (
            <>
              {/* Grid Header */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
                    Projects
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Group related chats and reference files into dedicated workspaces.
                  </p>
                </div>

                <div className="flex items-center gap-2.5 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter projects…"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    New Project
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-40 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="glass-surface rounded-2xl p-12 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-[#2563EB]/10 dark:bg-[#22D3EE]/10 flex items-center justify-center text-[#2563EB] dark:text-[#22D3EE]">
                    <FolderOpen className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      {query ? 'No matching projects' : 'Create your first project'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      {query
                        ? 'Try a different keyword or clear the filter.'
                        : 'Keep research threads, coding tasks, and uploaded documents cleanly organized together.'}
                    </p>
                  </div>
                  {!query && (
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
                    >
                      <Plus className="w-4 h-4" />
                      New Project
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredProjects.map((project) => (
                    <ProjectCard
                      key={project.projectId}
                      project={project}
                      conversationCount={conversationCountByProject.get(project.projectId) || 0}
                      onOpen={(p) => setSelectedProjectId(p.projectId)}
                      onEdit={openEditModal}
                      onDelete={setDeletingTarget}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create / Edit Project Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <form
            onSubmit={handleSaveProject}
            className="w-full max-w-md glass-surface-strong rounded-2xl p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white font-display">
                {editingProject ? 'Edit Project' : 'New Project'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Project name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Q1 Product Launch"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="What are you working on in this project?"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E53935]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Project instructions (optional)
                </label>
                <textarea
                  rows={4}
                  maxLength={6000}
                  value={formInstructions}
                  onChange={(e) => setFormInstructions(e.target.value)}
                  placeholder="Custom guidance applied automatically to every conversation in this project…"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E53935]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Icon
                </label>
                <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
                  {PROJECT_ICONS.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      onClick={() => setFormIcon(id)}
                      className={`h-9 rounded-lg flex items-center justify-center transition-colors border ${
                        formIcon === id
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-slate-100/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-transparent hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !formName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingProject ? 'Save Changes' : 'Create Project'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-sm glass-surface-strong rounded-2xl p-6 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Delete project?</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <strong>{deletingTarget.name}</strong> will be removed. Your linked conversations will
              remain in your chat history.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

export function ProjectsPage() {
  return <ProjectsWorkspace />;
}
