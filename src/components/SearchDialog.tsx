import { useEffect, useRef, useState } from 'react';
import { Clock, Loader2, MessageSquare, Search, X } from 'lucide-react';
import {
  searchConversationsAndMessages,
  type SearchResultMatch,
} from '../firebase/firestoreService';
import type { ChatConversation } from '../types';

const RECENT_KEY = 'carl-gpt-recent-searches';

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
  userId?: string;
  conversations: ChatConversation[];
  onSelectConversation: (conversationId: string) => void;
}

export function SearchDialog({
  open,
  onClose,
  userId,
  conversations,
  onSelectConversation,
}: SearchDialogProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_KEY);
      return raw ? (JSON.parse(raw) as string[]).slice(0, 5) : [];
    } catch {
      return [];
    }
  });
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setResults([]);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !userId) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      searchConversationsAndMessages(userId, conversations, trimmed)
        .then((matches) => {
          if (!cancelled) setResults(matches);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open, userId, conversations]);

  const recordSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleOpenConversation = (id: string) => {
    if (query.trim()) recordSearch(query);
    onSelectConversation(id);
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search chats"
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#171717] rounded-2xl shadow-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-700/60">
          {searching ? (
            <Loader2 className="w-4 h-4 text-[#E53935] animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations and messages…"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2.5 space-y-1">
          {!query.trim() ? (
            <>
              {recentSearches.length > 0 && (
                <div className="px-2 pb-2">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1 py-1.5">
                    Recent searches
                  </div>
                  <div className="space-y-0.5">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                      >
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{term}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="px-2">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1 py-1.5">
                  Recent conversations
                </div>
                {conversations.length === 0 ? (
                  <p className="text-xs text-slate-400 px-2 py-4">No saved conversations yet.</p>
                ) : (
                  conversations.slice(0, 8).map((conv) => (
                    <button
                      key={conv.conversationId}
                      type="button"
                      onClick={() => handleOpenConversation(conv.conversationId)}
                      className="w-full flex items-start gap-3 px-2.5 py-2.5 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      <MessageSquare className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {conv.title}
                        </div>
                        {conv.lastMessagePreview && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {conv.lastMessagePreview}
                          </div>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </>
          ) : results.length === 0 && !searching ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No matches found for &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            results.map((match) => (
              <button
                key={match.conversation.conversationId}
                type="button"
                onClick={() => handleOpenConversation(match.conversation.conversationId)}
                className="w-full flex items-start gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <MessageSquare className="w-4 h-4 text-[#E53935] mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {match.conversation.title}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {match.matchSource === 'message' ? 'In messages' : 'Title'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                    {match.snippet}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
