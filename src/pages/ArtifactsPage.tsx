import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { InlineChart } from '../components/InlineChart';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { useToast } from '../components/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import { ecosystemApi, fetchAuthenticatedMediaBlobUrl } from '../services/api';
import type { ArtifactRecord, DataAnalysisReport } from '../types';

const FORMATS: Array<{ id: ArtifactRecord['format']; label: string }> = [
  { id: 'pdf', label: 'PDF' },
  { id: 'docx', label: 'DOCX' },
  { id: 'xlsx', label: 'XLSX' },
  { id: 'csv', label: 'CSV' },
  { id: 'pptx', label: 'PPTX' },
  { id: 'txt', label: 'TXT' },
  { id: 'md', label: 'MD' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ArtifactsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'artifacts' | 'analysis'>('artifacts');

  // Artifacts state
  const [artifacts, setArtifacts] = useState<ArtifactRecord[]>([]);
  const [loadingArtifacts, setLoadingArtifacts] = useState(true);
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<ArtifactRecord['format']>('pdf');
  const [inputMode, setInputMode] = useState<'prompt' | 'content'>('prompt');
  const [prompt, setPrompt] = useState('');
  const [content, setContent] = useState('');
  const [generating, setGenerating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Data analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisQuestion, setAnalysisQuestion] = useState('');
  const [analysisResult, setAnalysisResult] = useState<{
    report: DataAnalysisReport;
    narrative: string;
    fileName: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadArtifacts = useCallback(async () => {
    setLoadingArtifacts(true);
    try {
      const res = await ecosystemApi.listArtifacts();
      setArtifacts(res.artifacts || []);
    } catch {
      showToast('Could not load artifacts.', 'error');
    } finally {
      setLoadingArtifacts(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadArtifacts();
  }, [loadArtifacts]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (inputMode === 'prompt' && !prompt.trim()) return;
    if (inputMode === 'content' && !content.trim()) return;

    setGenerating(true);
    try {
      const res = await ecosystemApi.generateArtifact({
        title: title.trim(),
        format,
        ...(inputMode === 'prompt' ? { prompt: prompt.trim() } : { content: content.trim() }),
      });
      setArtifacts((prev) => [res.artifact, ...prev]);
      setTitle('');
      setPrompt('');
      setContent('');
      showToast(`Created ${res.artifact.fileName}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate artifact.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (artifact: ArtifactRecord) => {
    try {
      const url = await fetchAuthenticatedMediaBlobUrl(artifact.downloadUrl);
      const a = document.createElement('a');
      a.href = url;
      a.download = artifact.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      showToast('Could not download file.', 'error');
    }
  };

  const handleDelete = async (artifactId: string) => {
    setDeletingId(artifactId);
    try {
      await ecosystemApi.deleteArtifact(artifactId);
      setArtifacts((prev) => prev.filter((a) => a.artifactId !== artifactId));
      showToast('Artifact deleted.', 'info');
    } catch {
      showToast('Could not delete artifact.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleAnalyzeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setAnalyzing(true);
    try {
      const res = await ecosystemApi.analyzeSpreadsheet(
        file,
        analysisQuestion.trim() || undefined,
      );
      setAnalysisResult(res);
      showToast(`Analyzed ${res.fileName}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Data analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <AppLayout pageTitle="Artifacts & Data Analysis">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-white font-display">
                Artifacts &amp; Data
              </h1>
              <p className="text-sm text-[#737373] dark:text-neutral-400">
                Create downloadable PDF, Word, Excel, PowerPoint, and CSV files or analyze spreadsheets with charts.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-1">
              <button
                type="button"
                onClick={() => setTab('artifacts')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'artifacts'
                    ? 'bg-white dark:bg-[#101010] text-[#171717] dark:text-white shadow-sm'
                    : 'text-[#737373] dark:text-neutral-400'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Documents &amp; Artifacts
              </button>
              <button
                type="button"
                onClick={() => setTab('analysis')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'analysis'
                    ? 'bg-white dark:bg-[#101010] text-[#171717] dark:text-white shadow-sm'
                    : 'text-[#737373] dark:text-neutral-400'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Data Analysis
              </button>
            </div>
          </div>

          {tab === 'artifacts' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Creator Form */}
              <form
                onSubmit={handleGenerate}
                className="lg:col-span-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-5 space-y-4"
              >
                <h2 className="text-sm font-bold text-[#171717] dark:text-white">
                  Create Document or File
                </h2>

                <div>
                  <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Q4 Executive Summary"
                    className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-2">
                    Format
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {FORMATS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFormat(f.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          format === f.id
                            ? 'bg-[#E53935] border-[#E53935] text-white'
                            : 'bg-white dark:bg-[#101010] border-neutral-200 dark:border-neutral-700 text-[#171717] dark:text-neutral-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setInputMode('prompt')}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium border ${
                      inputMode === 'prompt'
                        ? 'border-[#171717] dark:border-white bg-[#171717] dark:bg-white text-white dark:text-[#171717]'
                        : 'border-neutral-200 dark:border-neutral-700 text-[#737373]'
                    }`}
                  >
                    Draft with AI
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode('content')}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium border ${
                      inputMode === 'content'
                        ? 'border-[#171717] dark:border-white bg-[#171717] dark:bg-white text-white dark:text-[#171717]'
                        : 'border-neutral-200 dark:border-neutral-700 text-[#737373]'
                    }`}
                  >
                    Direct Content
                  </button>
                </div>

                {inputMode === 'prompt' ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                      What should this file contain?
                    </label>
                    <textarea
                      rows={5}
                      required
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Describe the sections, tables, slides, or data to generate…"
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                      Content (Markdown or CSV)
                    </label>
                    <textarea
                      rows={5}
                      required
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Paste Markdown text, headings, or comma-separated rows…"
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-xs font-mono text-[#171717] dark:text-white"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={generating}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  {generating ? 'Generating…' : `Create ${format.toUpperCase()}`}
                </button>
              </form>

              {/* Saved Artifacts List */}
              <section className="lg:col-span-7 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#171717] dark:text-white">
                    Saved Files
                  </h2>
                  <span className="text-xs text-[#737373] tabular-nums">
                    {artifacts.length}
                  </span>
                </div>

                {loadingArtifacts ? (
                  <div className="py-12 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-[#E53935]" />
                  </div>
                ) : artifacts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-200 dark:border-neutral-700 py-12 px-4 text-center space-y-2">
                    <FileText className="w-7 h-7 mx-auto text-neutral-400" />
                    <p className="text-xs font-medium text-[#171717] dark:text-neutral-200">
                      No generated files yet
                    </p>
                    <p className="text-[11px] text-[#737373] dark:text-neutral-400">
                      Documents, spreadsheets, and slide decks you create will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800">
                    {artifacts.map((art) => (
                      <div
                        key={art.artifactId}
                        className="py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[#171717] dark:text-white truncate">
                              {art.title}
                            </p>
                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#F7F7F7] dark:bg-neutral-800 text-[#737373] dark:text-neutral-300">
                              {art.format}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#737373] dark:text-neutral-400 tabular-nums">
                            {art.fileName} · {formatBytes(art.sizeBytes)} ·{' '}
                            {new Date(art.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDownload(art)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#171717] dark:bg-white text-white dark:text-[#171717] text-xs font-semibold hover:opacity-90"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === art.artifactId}
                            onClick={() => void handleDelete(art.artifactId)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-[#E53935] hover:bg-[#E53935]/10"
                            aria-label="Delete artifact"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-6 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-[#171717] dark:text-white">
                    Upload CSV or Excel Spreadsheet
                  </h2>
                  <p className="text-xs text-[#737373] dark:text-neutral-400">
                    Safe statistical profiling with missing values, duplicate counts, summaries, and interactive charts.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={analysisQuestion}
                    onChange={(e) => setAnalysisQuestion(e.target.value)}
                    placeholder="Optional question (e.g., What drives the top revenue segments?)"
                    className="flex-1 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] px-4 py-2.5 text-sm text-[#171717] dark:text-white"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleAnalyzeFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                  >
                    {analyzing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    {analyzing ? 'Analyzing…' : 'Upload & Analyze'}
                  </button>
                </div>
              </div>

              {analysisResult ? (
                <div className="space-y-6">
                  {/* KPI Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Rows', value: analysisResult.report.rowCount.toLocaleString() },
                      { label: 'Columns', value: analysisResult.report.columnCount.toLocaleString() },
                      { label: 'Duplicates', value: analysisResult.report.duplicateRows.toLocaleString() },
                      { label: 'Sheet', value: analysisResult.report.sheetName },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-4"
                      >
                        <div className="text-[11px] font-medium text-[#737373] dark:text-neutral-400">
                          {stat.label}
                        </div>
                        <div className="text-lg font-bold text-[#171717] dark:text-white truncate tabular-nums mt-0.5">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Narrative Insights */}
                  {analysisResult.narrative && (
                    <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-5 space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#737373] dark:text-neutral-400">
                        Key Takeaways — {analysisResult.fileName}
                      </h3>
                      <MarkdownRenderer content={analysisResult.narrative} />
                    </div>
                  )}

                  {/* Charts */}
                  {analysisResult.report.charts.length > 0 && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {analysisResult.report.charts.map((chart) => (
                        <InlineChart key={chart.id} chart={chart} />
                      ))}
                    </div>
                  )}

                  {/* Column Profiles */}
                  <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden">
                    <div className="px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 text-xs font-semibold uppercase tracking-wide text-[#737373] dark:text-neutral-400">
                      Column Profiles
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#F7F7F7] dark:bg-[#1A1A1A] text-[#737373] dark:text-neutral-400">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Column</th>
                            <th className="px-4 py-2.5 font-semibold">Type</th>
                            <th className="px-4 py-2.5 font-semibold">Missing</th>
                            <th className="px-4 py-2.5 font-semibold">Unique</th>
                            <th className="px-4 py-2.5 font-semibold">Min / Max / Mean</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800">
                          {analysisResult.report.columns.map((col) => (
                            <tr key={col.name}>
                              <td className="px-4 py-2.5 font-medium text-[#171717] dark:text-white">
                                {col.name}
                              </td>
                              <td className="px-4 py-2.5 capitalize text-[#737373]">
                                {col.type}
                              </td>
                              <td className="px-4 py-2.5 tabular-nums">{col.missingCount}</td>
                              <td className="px-4 py-2.5 tabular-nums">{col.uniqueCount}</td>
                              <td className="px-4 py-2.5 font-mono text-[11px] text-[#737373] tabular-nums">
                                {col.type === 'numeric'
                                  ? `${col.min} / ${col.max} / ${col.mean?.toFixed(2)}`
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-neutral-200 dark:border-neutral-800 py-14 px-4 text-center space-y-2">
                  <FileSpreadsheet className="w-8 h-8 mx-auto text-neutral-400" />
                  <p className="text-sm font-medium text-[#171717] dark:text-neutral-200">
                    No spreadsheet analyzed yet
                  </p>
                  <p className="text-xs text-[#737373] dark:text-neutral-400 max-w-sm mx-auto">
                    Upload a `.csv`, `.xlsx`, or `.xls` file to inspect summary statistics and interactive charts.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
