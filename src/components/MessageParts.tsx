import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Pencil,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { InlineChart } from './InlineChart';
import { MarkdownRenderer } from './MarkdownRenderer';
import type { ChatMessage } from '../types';

export function MessageActions({
  message,
  isLastAssistant,
  isStreaming,
  copiedId,
  speakingId,
  isGuest = false,
  onCopy,
  onSpeak,
  onFeedback,
  onRegenerate,
  onStartEdit,
}: {
  message: ChatMessage;
  isLastAssistant: boolean;
  isStreaming: boolean;
  copiedId: string | null;
  speakingId: string | null;
  isGuest?: boolean;
  onCopy: () => void;
  onSpeak: () => void;
  onFeedback: (fb: 'up' | 'down') => void;
  onRegenerate: () => void;
  onStartEdit: () => void;
}) {
  const isUser = message.role === 'user';

  if (isUser) {
    if (isStreaming || isGuest) return null;
    return (
      <div className="flex items-center justify-end gap-1 mt-1 px-1 text-[#737373]">
        <button
          type="button"
          onClick={onStartEdit}
          aria-label="Edit message"
          className="p-1.5 rounded-lg hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 hover:text-[#171717] dark:hover:text-white transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  if (!message.content) return null;

  return (
    <div className="flex flex-wrap items-center gap-1 mt-2 text-[#737373]">
      <button
        type="button"
        onClick={onCopy}
        aria-label="Copy response"
        className="p-1.5 rounded-lg hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 hover:text-[#171717] dark:hover:text-white transition-colors"
      >
        {copiedId === message.messageId ? (
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
      </button>
      {!isGuest && (
        <>
          <button
            type="button"
            onClick={onSpeak}
            aria-label="Read aloud"
            className={`p-1.5 rounded-lg hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors ${
              speakingId === message.messageId ? 'text-[#E53935]' : ''
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onFeedback('up')}
            aria-label="Helpful"
            className={`p-1.5 rounded-lg hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors ${
              message.feedback === 'up' ? 'text-emerald-600 dark:text-emerald-400' : ''
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onFeedback('down')}
            aria-label="Not helpful"
            className={`p-1.5 rounded-lg hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors ${
              message.feedback === 'down' ? 'text-[#E53935]' : ''
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
          </button>
          {isLastAssistant && !isStreaming && (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label="Regenerate response"
              className="p-1.5 rounded-lg hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 hover:text-[#171717] dark:hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function MessageBubble({
  message,
  isEditing,
  editingText,
  onEditingTextChange,
  onCancelEdit,
  onSaveEdit,
}: {
  message: ChatMessage;
  isEditing: boolean;
  editingText: string;
  onEditingTextChange: (v: string) => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
}) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="max-w-[85%] sm:max-w-[75%] rounded-3xl px-4.5 py-2.5 bg-[#F7F7F7] dark:bg-[#232323] text-[#171717] dark:text-[#F5F5F5]">
        {isEditing ? (
          <div className="space-y-2 min-w-[240px]">
            <textarea
              rows={3}
              value={editingText}
              onChange={(e) => onEditingTextChange(e.target.value)}
              className="w-full rounded-xl p-2 text-sm text-[#171717] dark:text-white bg-white dark:bg-[#101010] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-[#E53935]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onCancelEdit}
                className="px-3 py-1 rounded-lg text-xs border border-neutral-300 dark:border-neutral-700 text-[#171717] dark:text-neutral-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onSaveEdit}
                className="px-3 py-1 rounded-lg text-xs bg-[#E53935] text-white font-semibold"
              >
                Save &amp; Resend
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {message.attachments && message.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs text-[#525252] dark:text-neutral-300">
                {message.attachments.map((att, i) =>
                  att.imageDataUrl ? (
                    <img
                      key={`${att.name}-${i}`}
                      src={att.imageDataUrl}
                      alt={att.name}
                      className="max-h-48 rounded-xl border border-neutral-200 dark:border-neutral-700 object-cover"
                    />
                  ) : (
                    <span
                      key={`${att.name}-${i}`}
                      className="inline-flex items-center gap-1 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 px-2 py-0.5 rounded-md"
                    >
                      <FileText className="w-3 h-3 text-[#E53935]" />
                      {att.name}
                    </span>
                  ),
                )}
              </div>
            )}
            <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
              {message.content}
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3.5 w-full">
      <div className="pt-0.5 shrink-0 hidden sm:flex w-7 h-7 rounded-full border border-neutral-200 dark:border-neutral-800 items-center justify-center bg-white dark:bg-[#171717]">
        <BrandLogo variant="icon" size="sm" />
      </div>
      <div className="flex-1 min-w-0 space-y-3">
        {message.content ? (
          <MarkdownRenderer content={message.content} />
        ) : (
          <div className="flex items-center gap-2 text-xs text-[#737373] dark:text-neutral-400 py-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E53935]" />
            Thinking…
          </div>
        )}

        {message.charts && message.charts.length > 0 && (
          <div className="grid grid-cols-1 gap-3 pt-1">
            {message.charts.map((chart) => (
              <InlineChart key={chart.id} chart={chart} />
            ))}
          </div>
        )}

        {message.sources && message.sources.length > 0 && (
          <div className="pt-2 space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#737373] dark:text-neutral-400">
              <Globe className="w-3 h-3 text-[#E53935]" />
              <span>Sources ({message.sources.length})</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {message.sources.map((src, i) => (
                <a
                  key={`${src.url}-${i}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F7F7F7] dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 hover:border-[#E53935]/50 text-[11px] text-[#171717] dark:text-neutral-200 transition-colors max-w-[260px]"
                >
                  <span className="truncate">{src.title || src.siteName || 'Source'}</span>
                  {src.siteName && (
                    <span className="text-[#737373] shrink-0 hidden sm:inline">· {src.siteName}</span>
                  )}
                  <ExternalLink className="w-3 h-3 text-[#737373] shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function MessageList({
  messages,
  isStreaming,
  editingMessageId,
  editingText,
  copiedId,
  speakingId,
  isGuest = false,
  onEditingTextChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onCopy,
  onSpeak,
  onFeedback,
  onRegenerate,
}: {
  messages: ChatMessage[];
  isStreaming: boolean;
  editingMessageId: string | null;
  editingText: string;
  copiedId: string | null;
  speakingId: string | null;
  isGuest?: boolean;
  onEditingTextChange: (v: string) => void;
  onStartEdit: (msg: ChatMessage) => void;
  onCancelEdit: () => void;
  onSaveEdit: (msgId: string) => void;
  onCopy: (id: string, text: string) => void;
  onSpeak: (id: string, text: string) => void;
  onFeedback: (id: string, fb: 'up' | 'down') => void;
  onRegenerate: () => void;
}) {
  return (
    <div className="space-y-7 pb-6">
      {messages.map((msg, idx) => {
        const isUser = msg.role === 'user';
        const isLastAssistant = !isUser && idx === messages.length - 1;
        return (
          <div
            key={msg.messageId}
            className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
          >
            <MessageBubble
              message={msg}
              isEditing={editingMessageId === msg.messageId}
              editingText={editingText}
              onEditingTextChange={onEditingTextChange}
              onCancelEdit={onCancelEdit}
              onSaveEdit={() => onSaveEdit(msg.messageId)}
            />
            <div className={!isUser ? 'sm:pl-[42px] w-full' : ''}>
              <MessageActions
                message={msg}
                isLastAssistant={isLastAssistant}
                isStreaming={isStreaming}
                copiedId={copiedId}
                speakingId={speakingId}
                isGuest={isGuest}
                onCopy={() => onCopy(msg.messageId, msg.content)}
                onSpeak={() => onSpeak(msg.messageId, msg.content)}
                onFeedback={(fb) => onFeedback(msg.messageId, fb)}
                onRegenerate={onRegenerate}
                onStartEdit={() => onStartEdit(msg)}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
