import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Info,
  Loader2,
  Play,
  Square,
} from 'lucide-react';
import { Highlight, themes } from 'prism-react-renderer';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { AppLayout } from '../layouts/AppLayout';
import { streamChatCompletion } from '../services/api';

const LANGUAGES = [
  'TypeScript',
  'JavaScript',
  'Python',
  'React',
  'React Native',
  'HTML',
  'CSS',
  'SQL',
  'Java',
  'C++',
  'PHP',
];

const ACTIONS: Array<{ id: string; label: string; instruction: string }> = [
  { id: 'generate', label: 'Generate', instruction: 'Write clean, production-ready code with clear structure.' },
  { id: 'debug', label: 'Debug', instruction: 'Identify the root cause of bugs and provide the fixed code.' },
  { id: 'explain', label: 'Explain', instruction: 'Explain step by step how this code works, including edge cases.' },
  { id: 'refactor', label: 'Refactor', instruction: 'Refactor for readability, maintainability, and performance without changing behavior.' },
  { id: 'review', label: 'Review', instruction: 'Perform a thorough code review covering bugs, security, and style.' },
  { id: 'tests', label: 'Tests', instruction: 'Write comprehensive unit tests covering happy paths and edge cases.' },
  { id: 'docs', label: 'Docs', instruction: 'Write concise technical documentation and inline docstrings.' },
  { id: 'convert', label: 'Convert', instruction: 'Convert the provided code accurately into the selected target language.' },
];

interface ParsedFile {
  id: string;
  label: string;
  language: string;
  code: string;
}

function extForLanguage(lang: string): string {
  const l = lang.toLowerCase();
  if (l.includes('typescript') || l === 'ts') return 'ts';
  if (l.includes('tsx')) return 'tsx';
  if (l.includes('javascript') || l === 'js') return 'js';
  if (l.includes('jsx')) return 'jsx';
  if (l.includes('python') || l === 'py') return 'py';
  if (l.includes('html')) return 'html';
  if (l.includes('css')) return 'css';
  if (l.includes('sql')) return 'sql';
  if (l.includes('java')) return 'java';
  if (l.includes('cpp') || l === 'c++') return 'cpp';
  if (l.includes('php')) return 'php';
  if (l.includes('json')) return 'json';
  return 'txt';
}

function parseCodeBlocks(markdown: string): ParsedFile[] {
  const regex = /```([a-zA-Z0-9_+#-]*)\n([\s\S]*?)```/g;
  const files: ParsedFile[] = [];
  let match: RegExpExecArray | null;
  let idx = 1;
  while ((match = regex.exec(markdown)) !== null) {
    const lang = match[1] || 'text';
    const code = match[2].trimEnd();
    if (!code) continue;
    const ext = extForLanguage(lang);
    files.push({
      id: `file-${idx}`,
      label: `snippet-${idx}.${ext}`,
      language: lang,
      code,
    });
    idx += 1;
  }
  return files;
}

export function CodingPage() {
  const { showToast } = useToast();
  const { configStatus, setDailyUsage } = useAuth();
  const { resolvedTheme } = useTheme();

  const [language, setLanguage] = useState('TypeScript');
  const [actionId, setActionId] = useState('generate');
  const [prompt, setPrompt] = useState('');
  const [existingCode, setExistingCode] = useState('');
  const [output, setOutput] = useState('');
  const [running, setRunning] = useState(false);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const parsedFiles = useMemo(() => parseCodeBlocks(output), [output]);
  const selectedFile = useMemo(
    () => parsedFiles.find((f) => f.id === activeTabId) || parsedFiles[0] || null,
    [parsedFiles, activeTabId],
  );

  const sandboxAvailable = Boolean(configStatus?.features?.codeExecutionSandbox);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() && !existingCode.trim()) return;

    const action = ACTIONS.find((a) => a.id === actionId) || ACTIONS[0];
    const userMessage = [
      `Task: ${action.label} (${language})`,
      action.instruction,
      prompt.trim() ? `\nRequest:\n${prompt.trim()}` : '',
      existingCode.trim() ? `\nSource code:\n\`\`\`${language.toLowerCase()}\n${existingCode.trim()}\n\`\`\`` : '',
    ]
      .filter(Boolean)
      .join('\n');

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setRunning(true);
    setOutput('');
    setActiveTabId(null);

    let full = '';
    try {
      await streamChatCompletion({
        mode: 'coding',
        messages: [{ role: 'user', content: userMessage }],
        signal: ctrl.signal,
        onDelta: (chunk) => {
          full += chunk;
          setOutput(full);
        },
        onDone: (info) => {
          if (info.dailyUsage) setDailyUsage(info.dailyUsage);
        },
      });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        showToast(err instanceof Error ? err.message : 'Coding request failed.', 'error');
      }
    } finally {
      setRunning(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setRunning(false);
  };

  const handleCopy = async (file: ParsedFile) => {
    try {
      await navigator.clipboard.writeText(file.code);
      setCopiedId(file.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      showToast('Clipboard copy failed.', 'error');
    }
  };

  const handleDownload = (file: ParsedFile) => {
    const blob = new Blob([file.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.label;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <AppLayout pageTitle="Coding Assistant">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-white font-display">
                Coding Assistant
              </h1>
              <p className="text-sm text-[#737373] dark:text-neutral-400">
                Generate, debug, refactor, review, and test multi-file code with syntax-highlighted output.
              </p>
            </div>

            {!sandboxAvailable && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] px-3.5 py-2 text-[11px] text-[#737373] dark:text-neutral-400 max-w-md">
                <Info className="w-3.5 h-3.5 text-[#E53935] shrink-0" />
                <span>
                  Static workspace only — remote sandbox execution is not connected on this host for security.
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Input Workspace */}
            <form
              onSubmit={handleRun}
              className="lg:col-span-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                  Language / Framework
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E53935]"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-2">
                  Action
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ACTIONS.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setActionId(act.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        actionId === act.id
                          ? 'bg-[#E53935] border-[#E53935] text-white'
                          : 'bg-white dark:bg-[#101010] border-neutral-200 dark:border-neutral-700 text-[#171717] dark:text-neutral-300 hover:border-neutral-400'
                      }`}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                  Instructions
                </label>
                <textarea
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe what you want to build, fix, or convert…"
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#E53935]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                  Input code (optional)
                </label>
                <textarea
                  rows={8}
                  value={existingCode}
                  onChange={(e) => setExistingCode(e.target.value)}
                  placeholder="Paste code to debug, explain, review, refactor, or convert…"
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-xs font-mono text-[#171717] dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#E53935]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                {running ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#171717] dark:bg-white text-white dark:text-[#171717] text-xs font-semibold"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop Generation
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!prompt.trim() && !existingCode.trim()}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold disabled:opacity-50 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Run Assistant
                  </button>
                )}
              </div>
            </form>

            {/* Output Workspace */}
            <section className="lg:col-span-7 space-y-4">
              {parsedFiles.length > 0 && selectedFile && (
                <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#1A1A1A]">
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {parsedFiles.map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => setActiveTabId(file.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono whitespace-nowrap transition-colors ${
                            selectedFile.id === file.id
                              ? 'bg-white dark:bg-[#101010] text-[#E53935] font-semibold border border-neutral-200 dark:border-neutral-700'
                              : 'text-[#737373] dark:text-neutral-400 hover:text-[#171717] dark:hover:text-white'
                          }`}
                        >
                          {file.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopy(selectedFile)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#171717] dark:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-neutral-800"
                      >
                        {copiedId === selectedFile.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === selectedFile.id ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(selectedFile)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#171717] dark:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-neutral-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  </div>
                  <Highlight
                    theme={resolvedTheme === 'dark' ? themes.vsDark : themes.github}
                    code={selectedFile.code}
                    language={(selectedFile.language || 'text') as never}
                  >
                    {({ className, style, tokens, getLineProps, getTokenProps }) => (
                      <pre
                        className={`${className} p-4 overflow-x-auto text-[13px] leading-relaxed font-mono max-h-[380px]`}
                        style={{ ...style, backgroundColor: 'transparent', margin: 0 }}
                      >
                        {tokens.map((line, i) => (
                          <div key={i} {...getLineProps({ line })}>
                            {line.map((token, key) => (
                              <span key={key} {...getTokenProps({ token })} />
                            ))}
                          </div>
                        ))}
                      </pre>
                    )}
                  </Highlight>
                </div>
              )}

              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-5 min-h-[260px]">
                {running && !output ? (
                  <div className="flex items-center gap-2 text-sm text-[#737373] dark:text-neutral-400">
                    <Loader2 className="w-4 h-4 animate-spin text-[#E53935]" />
                    <span>Thinking and drafting code…</span>
                  </div>
                ) : !output ? (
                  <div className="h-52 flex flex-col items-center justify-center text-center space-y-2">
                    <Code2 className="w-8 h-8 text-neutral-300 dark:text-neutral-600" />
                    <p className="text-sm font-medium text-[#171717] dark:text-neutral-200">
                      Ready to code
                    </p>
                    <p className="text-xs text-[#737373] dark:text-neutral-400 max-w-sm">
                      Choose a language and action on the left to generate code, debug issues, or review snippets.
                    </p>
                  </div>
                ) : (
                  <MarkdownRenderer content={output} />
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
