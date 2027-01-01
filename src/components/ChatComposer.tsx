import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  BarChart3,
  Braces,
  Code2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  SlidersHorizontal,
  Square,
  Telescope,
  Upload,
  X,
} from 'lucide-react';
import type { AttachmentItem, ChatToolMode } from '../types';

export function VoiceButton({
  recording,
  transcribing,
  onToggle,
}: {
  recording: boolean;
  transcribing: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      disabled={transcribing}
      onClick={onToggle}
      title={recording ? 'Stop recording' : 'Voice input'}
      aria-label={recording ? 'Stop recording' : 'Start voice input'}
      className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 ${
        recording
          ? 'bg-rose-500 text-white hover:bg-rose-600'
          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
      }`}
    >
      {transcribing ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : recording ? (
        <MicOff className="w-4 h-4" />
      ) : (
        <Mic className="w-4 h-4" />
      )}
    </button>
  );
}

export function ToolsMenu({
  uploading,
  toolMode,
  onSelectToolMode,
  onPickFiles,
  onOpenImages,
  onNavigate,
  jsonMode,
  onToggleJson,
}: {
  uploading: boolean;
  toolMode: ChatToolMode;
  onSelectToolMode: (mode: ChatToolMode) => void;
  onPickFiles: () => void;
  onOpenImages: () => void;
  onNavigate?: (path: string) => void;
  jsonMode: boolean;
  onToggleJson: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  return (
    <div ref={ref} className="relative flex items-center gap-1">
      <button
        type="button"
        disabled={uploading}
        onClick={onPickFiles}
        title="Attach files or images"
        aria-label="Attach files or images"
        className="w-9 h-9 rounded-full flex items-center justify-center text-[#737373] dark:text-neutral-300 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors shrink-0"
      >
        {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
      </button>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="AI Tools"
        aria-label="Open tools menu"
        className={`h-8 px-2.5 rounded-full flex items-center gap-1.5 text-xs font-medium transition-colors shrink-0 ${
          open || toolMode !== 'chat'
            ? 'bg-[#E53935]/10 text-[#E53935]'
            : 'text-[#737373] dark:text-neutral-300 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Tools</span>
      </button>

      {open && (
        <div className="absolute left-0 bottom-11 z-40 w-60 bg-white dark:bg-[#171717] rounded-2xl shadow-xl border border-neutral-200 dark:border-neutral-800 p-1.5 text-xs space-y-0.5">
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Chat modes
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectToolMode(toolMode === 'web' ? 'chat' : 'web');
              setOpen(false);
            }}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
          >
            <span className="flex items-center gap-2.5">
              <Globe className="w-3.5 h-3.5 text-[#E53935]" />
              Web search
            </span>
            {toolMode === 'web' && <span className="text-[10px] font-semibold text-[#E53935]">ON</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectToolMode(toolMode === 'analysis' ? 'chat' : 'analysis');
              setOpen(false);
            }}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
          >
            <span className="flex items-center gap-2.5">
              <BarChart3 className="w-3.5 h-3.5 text-[#E53935]" />
              Data analysis
            </span>
            {toolMode === 'analysis' && <span className="text-[10px] font-semibold text-[#E53935]">ON</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectToolMode(toolMode === 'coding' ? 'chat' : 'coding');
              setOpen(false);
            }}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
          >
            <span className="flex items-center gap-2.5">
              <Code2 className="w-3.5 h-3.5 text-[#E53935]" />
              Coding assistant
            </span>
            {toolMode === 'coding' && <span className="text-[10px] font-semibold text-[#E53935]">ON</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleJson();
              setOpen(false);
            }}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
          >
            <span className="flex items-center gap-2.5">
              <Braces className="w-3.5 h-3.5 text-[#737373]" />
              Structured JSON
            </span>
            {jsonMode && <span className="text-[10px] font-semibold text-[#E53935]">ON</span>}
          </button>

          <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800" />
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Workspaces
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onPickFiles();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
          >
            <Upload className="w-3.5 h-3.5 text-[#737373]" />
            Attach PDF, DOCX, XLSX, CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenImages();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#737373]" />
            Generate image
          </button>
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('/research');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
              >
                <Telescope className="w-3.5 h-3.5 text-[#737373]" />
                Deep Research
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('/artifacts');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#737373]" />
                Create document / spreadsheet
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('/voice');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
              >
                <AudioLines className="w-3.5 h-3.5 text-[#737373]" />
                Voice mode
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('/projects');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
              >
                <FolderKanban className="w-3.5 h-3.5 text-[#737373]" />
                Projects
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface ChatComposerProps {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  attachments: AttachmentItem[];
  onRemoveAttachment: (id: string) => void;
  onFilesDroppedOrPasted: (files: File[]) => void;
  uploadingFile: boolean;
  recording: boolean;
  transcribing: boolean;
  onToggleRecording: () => void;
  onOpenImages: () => void;
  onNavigate?: (path: string) => void;
  toolMode?: ChatToolMode;
  onSelectToolMode?: (mode: ChatToolMode) => void;
  jsonMode: boolean;
  onToggleJson: () => void;
  centered?: boolean;
  isGuest?: boolean;
  disabled?: boolean;
  disabledPlaceholder?: string;
  guestExhausted?: boolean;
  dailyLimitExceeded?: boolean;
  onRequestAuth?: () => void;
  onUpgrade?: () => void;
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  isStreaming,
  attachments,
  onRemoveAttachment,
  onFilesDroppedOrPasted,
  uploadingFile,
  recording,
  transcribing,
  onToggleRecording,
  onOpenImages,
  onNavigate,
  toolMode = 'chat',
  onSelectToolMode,
  jsonMode,
  onToggleJson,
  centered = false,
  isGuest = false,
  disabled = false,
  disabledPlaceholder,
  guestExhausted = false,
  dailyLimitExceeded = false,
  onRequestAuth,
  onUpgrade,
}: ChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [dragging, setDragging] = useState(false);

  // Auto-grow textarea cleanly up to max height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files: File[] = [];
    for (const item of Array.from(e.clipboardData.items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      onFilesDroppedOrPasted(files);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (isGuest || disabled) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) onFilesDroppedOrPasted(files);
  };

  const handlePasteGuarded = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (isGuest || disabled) return;
    handlePaste(e);
  };

  return (
    <div
      onDragOver={(e) => {
        if (isGuest || disabled) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={centered ? 'w-full' : 'shrink-0 px-3 sm:px-6 pb-3 sm:pb-5 pt-2'}
    >
      <div className="max-w-3xl mx-auto">
        {!isGuest && attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2 px-1">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F7F7F7] dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-xs text-[#171717] dark:text-neutral-200"
              >
                <FileText className="w-3.5 h-3.5 text-[#E53935]" />
                <span className="max-w-[180px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label="Remove attachment"
                  className="text-[#737373] hover:text-[#E53935]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div
          className={`bg-white dark:bg-[#171717] rounded-[26px] p-2.5 shadow-sm transition-all border ${
            dragging
              ? 'ring-2 ring-[#E53935] border-[#E53935] bg-[#E53935]/5'
              : 'border-neutral-200 dark:border-neutral-800'
          } ${disabled ? 'opacity-80' : ''}`}
        >
          {dragging && !isGuest && (
            <div className="text-xs font-medium text-[#E53935] px-3 pb-1">
              Drop files or images to attach…
            </div>
          )}

          {!isGuest && (
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.docx,.csv,.xlsx,.xls,image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                e.target.value = '';
                if (files.length > 0) onFilesDroppedOrPasted(files);
              }}
              className="hidden"
            />
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onPaste={handlePasteGuarded}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (!isStreaming && !disabled) onSend();
              }
            }}
            placeholder={
              disabled && disabledPlaceholder
                ? disabledPlaceholder
                : transcribing
                  ? 'Transcribing speech…'
                  : 'Message CARL GPT…'
            }
            className="w-full max-h-[180px] resize-none bg-transparent px-3 py-1.5 text-[15px] leading-relaxed text-[#171717] dark:text-white placeholder:text-[#737373] dark:placeholder:text-neutral-500 focus:outline-none disabled:cursor-not-allowed"
          />

          <div className="flex items-center justify-between gap-2 pt-1 px-1">
            <div className="flex items-center gap-1 min-w-0">
              {!isGuest ? (
                <>
                  <ToolsMenu
                    uploading={uploadingFile}
                    toolMode={toolMode}
                    onSelectToolMode={(m) => onSelectToolMode?.(m)}
                    onPickFiles={() => fileInputRef.current?.click()}
                    onOpenImages={onOpenImages}
                    onNavigate={onNavigate}
                    jsonMode={jsonMode}
                    onToggleJson={onToggleJson}
                  />
                  {toolMode !== 'chat' && (
                    <button
                      type="button"
                      onClick={() => onSelectToolMode?.('chat')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#E53935]/10 text-[#E53935] text-[11px] font-medium"
                    >
                      <span>
                        {toolMode === 'web'
                          ? 'Web search'
                          : toolMode === 'coding'
                            ? 'Coding'
                            : 'Data analysis'}
                      </span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {jsonMode && (
                    <button
                      type="button"
                      onClick={onToggleJson}
                      className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-neutral-100 dark:bg-neutral-800 text-[#E53935] text-[11px] font-mono"
                    >
                      <span>JSON</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </>
              ) : (
                <div className="pl-2 text-[11px] text-[#737373] dark:text-neutral-400 truncate">
                  {guestExhausted
                    ? 'Free trial ended — create a free account to keep chatting.'
                    : 'Guest session'}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isGuest && !disabled && (
                <VoiceButton
                  recording={recording}
                  transcribing={transcribing}
                  onToggle={onToggleRecording}
                />
              )}

              {guestExhausted && onRequestAuth ? (
                <button
                  type="button"
                  onClick={onRequestAuth}
                  className="px-3.5 h-9 rounded-full bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  Create free account
                </button>
              ) : dailyLimitExceeded && onUpgrade ? (
                <button
                  type="button"
                  onClick={onUpgrade}
                  className="px-3.5 h-9 rounded-full bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  Upgrade to Premium
                </button>
              ) : isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  aria-label="Stop generation"
                  className="w-9 h-9 rounded-full bg-[#171717] dark:bg-white text-white dark:text-[#171717] flex items-center justify-center transition-transform active:scale-95"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={disabled || (!value.trim() && attachments.length === 0)}
                  onClick={onSend}
                  aria-label="Send message"
                  className="w-9 h-9 rounded-full bg-[#E53935] hover:bg-[#D32F2F] text-white flex items-center justify-center transition-all active:scale-95 disabled:opacity-30 disabled:hover:bg-[#E53935]"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {!centered && (
          <p className="text-[11px] text-center text-[#737373] dark:text-neutral-500 mt-2">
            CARL GPT can make mistakes. Check important information.
          </p>
        )}
      </div>
    </div>
  );
}
