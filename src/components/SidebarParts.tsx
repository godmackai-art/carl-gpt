import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Bot,
  CalendarClock,
  Check,
  Code2,
  FileSpreadsheet,
  FolderKanban,
  Image as ImageIcon,
  Lock,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Search,
  SquarePen,
  Telescope,
  Trash2,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { ChatConversation } from '../types';

export function SidebarHeader({
  collapsed,
  onToggleCollapse,
  onGoHome,
  mobileClose,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onGoHome: () => void;
  mobileClose?: () => void;
}) {
  return (
    <div
      className={`h-14 px-3 flex items-center border-b border-neutral-200/80 dark:border-neutral-800 shrink-0 ${
        collapsed ? 'justify-center' : 'justify-between gap-2'
      }`}
    >
      {!collapsed && (
        <button
          type="button"
          onClick={onGoHome}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E53935] rounded-lg"
        >
          <BrandLogo variant="lockup" size="sm" />
        </button>
      )}
      <button
        type="button"
        onClick={mobileClose || onToggleCollapse}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 hover:text-[#171717] dark:hover:text-white transition-colors shrink-0"
      >
        {collapsed ? (
          <PanelLeftOpen className="w-4 h-4" />
        ) : (
          <PanelLeftClose className="w-4 h-4" />
        )}
      </button>
    </div>
  );
}

export function SidebarNavigation({
  collapsed,
  currentPath,
  onNewChat,
  onOpenSearch,
  onNavigate,
  isGuest = false,
  onRequireAuth,
}: {
  collapsed: boolean;
  currentPath: string;
  onNewChat: () => void;
  onOpenSearch: () => void;
  onNavigate: (path: string) => void;
  isGuest?: boolean;
  onRequireAuth?: (label: string) => void;
}) {
  const items = [
    { label: 'New chat', icon: SquarePen, onClick: onNewChat, active: false, locked: false },
    {
      label: 'Search chats',
      icon: Search,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('Search chats') : onOpenSearch()),
      active: false,
      shortcut: isGuest ? undefined : '⌘K',
      locked: isGuest,
    },
    {
      label: 'Images',
      icon: ImageIcon,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('Image Studio') : onNavigate('/images')),
      active: currentPath === '/images',
      locked: isGuest,
    },
    {
      label: 'Projects',
      icon: FolderKanban,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('Projects') : onNavigate('/projects')),
      active: currentPath === '/projects',
      locked: isGuest,
    },
    {
      label: 'Deep Research',
      icon: Telescope,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('Deep Research') : onNavigate('/research')),
      active: currentPath === '/research',
      locked: isGuest,
    },
    {
      label: 'Coding',
      icon: Code2,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('Coding Assistant') : onNavigate('/coding')),
      active: currentPath === '/coding',
      locked: isGuest,
    },
    {
      label: 'Voice',
      icon: AudioLines,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('Voice mode') : onNavigate('/voice')),
      active: currentPath === '/voice',
      locked: isGuest,
    },
    {
      label: 'My AI Assistants',
      icon: Bot,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('My AI Assistants') : onNavigate('/assistants')),
      active: currentPath === '/assistants',
      locked: isGuest,
    },
    {
      label: 'Tasks',
      icon: CalendarClock,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('Scheduled Tasks') : onNavigate('/tasks')),
      active: currentPath === '/tasks',
      locked: isGuest,
    },
    {
      label: 'Artifacts',
      icon: FileSpreadsheet,
      onClick: () => (isGuest && onRequireAuth ? onRequireAuth('Documents & Artifacts') : onNavigate('/artifacts')),
      active: currentPath === '/artifacts',
      locked: isGuest,
    },
  ];

  return (
    <nav className="p-2.5 space-y-0.5 shrink-0" aria-label="Main navigation">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            title={collapsed ? item.label : undefined}
            className={`w-full flex items-center rounded-xl transition-colors text-sm font-medium ${
              collapsed ? 'justify-center p-2.5' : 'justify-between gap-2.5 px-3 py-2'
            } ${
              item.active
                ? 'bg-[#E53935]/10 text-[#E53935]'
                : item.locked
                  ? 'text-[#737373] dark:text-neutral-500 hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70'
                  : 'text-[#171717] dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </span>
            {!collapsed && item.locked && (
              <Lock className="w-3 h-3 text-[#737373] dark:text-neutral-500 shrink-0" />
            )}
            {!collapsed && !item.locked && item.shortcut && (
              <span className="text-[11px] font-mono text-[#737373]">{item.shortcut}</span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

function getDateMs(value: unknown): number {
  if (!value) return Date.now();
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }
  return Date.now();
}

function groupConversationsByDate(conversations: ChatConversation[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 86_400_000;

  const groups: Array<{ label: string; items: ChatConversation[] }> = [
    { label: 'Pinned', items: [] },
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 days', items: [] },
    { label: 'Previous 30 days', items: [] },
    { label: 'Older', items: [] },
  ];

  for (const conv of conversations) {
    if (conv.pinned) {
      groups[0].items.push(conv);
      continue;
    }
    const ts = getDateMs(conv.updatedAt || conv.createdAt);
    if (ts >= startOfToday) groups[1].items.push(conv);
    else if (ts >= startOfToday - oneDay) groups[2].items.push(conv);
    else if (ts >= startOfToday - 7 * oneDay) groups[3].items.push(conv);
    else if (ts >= startOfToday - 30 * oneDay) groups[4].items.push(conv);
    else groups[5].items.push(conv);
  }

  return groups.filter((g) => g.items.length > 0);
}

export function ConversationItem({
  conversation,
  isActive,
  onOpen,
  onRename,
  onDelete,
  onTogglePin,
}: {
  conversation: ChatConversation;
  isActive: boolean;
  onOpen: () => void;
  onRename?: (title: string) => Promise<void>;
  onDelete?: () => Promise<void>;
  onTogglePin?: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(conversation.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    if (menuOpen) document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const submitRename = async () => {
    const clean = titleDraft.trim();
    if (!clean || !onRename) {
      setEditing(false);
      return;
    }
    try {
      await onRename(clean);
    } finally {
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#101010] border border-[#E53935]">
        <input
          autoFocus
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submitRename();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="flex-1 min-w-0 bg-transparent text-xs text-[#171717] dark:text-white focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void submitRename()}
          aria-label="Save name"
          className="p-0.5 text-emerald-600 dark:text-emerald-400"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={menuRef}
      className={`group relative flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors ${
        isActive
          ? 'bg-neutral-200/90 dark:bg-neutral-800 text-[#171717] dark:text-white font-medium'
          : 'text-[#171717]/85 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60'
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex-1 min-w-0 text-left text-[13px] py-0.5 flex items-center gap-1.5"
      >
        {conversation.pinned && (
          <Pin className="w-3 h-3 text-[#E53935] shrink-0" />
        )}
        <span className="truncate">{conversation.title}</span>
      </button>

      {(onRename || onDelete || onTogglePin) && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((v) => !v);
          }}
          aria-label="Conversation options"
          className={`w-6 h-6 rounded-md flex items-center justify-center text-[#737373] hover:text-[#171717] dark:hover:text-white hover:bg-neutral-300/50 dark:hover:bg-neutral-700/70 transition-opacity shrink-0 ${
            menuOpen || isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>
      )}

      {menuOpen && (
        <div className="absolute right-1 top-8 z-40 w-40 bg-white dark:bg-[#171717] rounded-xl shadow-lg border border-neutral-200 dark:border-neutral-800 p-1 text-xs space-y-0.5">
          {onTogglePin && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void onTogglePin();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Pin className="w-3.5 h-3.5" />
              {conversation.pinned ? 'Unpin' : 'Pin chat'}
            </button>
          )}
          {onRename && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setTitleDraft(conversation.title);
                setEditing(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Pencil className="w-3.5 h-3.5" />
              Rename
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void onDelete();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ConversationHistory({
  conversations,
  activeConversationId,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onPinConversation,
}: {
  conversations: ChatConversation[];
  activeConversationId?: string | null;
  onSelectConversation: (id: string) => void;
  onRenameConversation?: (id: string, title: string) => Promise<void>;
  onDeleteConversation?: (id: string) => Promise<void>;
  onPinConversation?: (id: string, pinned: boolean) => Promise<void>;
}) {
  const groups = groupConversationsByDate(conversations);

  if (conversations.length === 0) {
    return (
      <div className="px-4 py-6 text-xs text-slate-400 dark:text-slate-500">
        No conversations yet. Start a new chat above.
      </div>
    );
  }

  return (
    <div className="space-y-4 px-2.5 py-2">
      {groups.map((group) => (
        <div key={group.label} className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {group.label}
          </div>
          {group.items.map((conv) => (
            <ConversationItem
              key={conv.conversationId}
              conversation={conv}
              isActive={conv.conversationId === activeConversationId}
              onOpen={() => onSelectConversation(conv.conversationId)}
              onRename={onRenameConversation ? (t) => onRenameConversation(conv.conversationId, t) : undefined}
              onDelete={onDeleteConversation ? () => onDeleteConversation(conv.conversationId) : undefined}
              onTogglePin={
                onPinConversation ? () => onPinConversation(conv.conversationId, !conv.pinned) : undefined
              }
            />
          ))}
        </div>
      ))}
    </div>
  );
}
