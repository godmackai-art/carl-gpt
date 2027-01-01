import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSearch,
  Globe,
  Loader2,
  Square,
  XCircle,
} from 'lucide-react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { useToast } from '../components/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import { ecosystemApi, fetchAuthenticatedMediaBlobUrl } from '../services/api';
import type { ResearchJob } from '../types';

const DEPTH_OPTIONS: Array<{
  id: ResearchJob['depth'];
  label: string;
  description: string;
}> = [
  { id: 'quick', label: 'Quick', description: 'Fast web synthesis with cited sources.' },
  { id: 'standard', label: 'Standard', description: 'Balanced multi-step investigation.' },
  { id: 'deep', label: 'Deep', description: 'Comprehensive brief with extended verification.' },
];

export function ResearchPage() {
  const { showToast } = useToast();
  const [jobs, setJobs] = useState<ResearchJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | null>(null);

  const [query, setQuery] = useState('');
  const [depth, setDepth] = useState<ResearchJob['depth']>('standard');

  const loadJobs = useCallback(async () => {
    try {
      const res = await ecosystemApi.listResearchJobs();
      setJobs(res.jobs || []);
      if (res.jobs?.length && !selectedJobId) {
        setSelectedJobId(res.jobs[0].jobId);
      }
    } catch {
      // handled gracefully when server is unavailable or unconfigured
    } finally {
      setLoading(false);
    }
  }, [selectedJobId]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const activeJob = useMemo(
    () => jobs.find((j) => j.jobId === selectedJobId) || jobs[0] || null,
    [jobs, selectedJobId],
  );

  // Poll active running/queued jobs
  useEffect(() => {
    if (!activeJob) return;
    if (activeJob.status !== 'queued' && activeJob.status !== 'running') return;

    const timer = window.setInterval(async () => {
      try {
        const res = await ecosystemApi.getResearchJob(activeJob.jobId);
        setJobs((prev) =>
          prev.map((j) => (j.jobId === res.job.jobId ? res.job : j)),
        );
      } catch {
        // ignore transient polling failure
      }
    }, 2000);

    return () => window.clearInterval(timer);
  }, [activeJob]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setStarting(true);
    try {
      const res = await ecosystemApi.startResearch({ query: trimmed, depth });
      setJobs((prev) => [res.job, ...prev]);
      setSelectedJobId(res.job.jobId);
      setQuery('');
      showToast('Deep research started.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to start research job.',
        'error',
      );
    } finally {
      setStarting(false);
    }
  };

  const handleCancel = async (jobId: string) => {
    setCanceling(true);
    try {
      const res = await ecosystemApi.cancelResearch(jobId);
      setJobs((prev) => prev.map((j) => (j.jobId === jobId ? res.job : j)));
      showToast('Research job canceled.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not cancel job.', 'error');
    } finally {
      setCanceling(false);
    }
  };

  const handleExport = async (jobId: string, format: 'pdf' | 'docx') => {
    setExportingFormat(format);
    try {
      const res = await ecosystemApi.exportResearch(jobId, format);
      const url = await fetchAuthenticatedMediaBlobUrl(res.artifact.downloadUrl);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.artifact.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exported ${format.toUpperCase()} report.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <AppLayout pageTitle="Deep Research">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-white font-display">
              Deep Research
            </h1>
            <p className="text-sm text-[#737373] dark:text-neutral-400">
              Launch multi-step web research briefs with live progress tracking, verifiable citations, and PDF/DOCX exports.
            </p>
          </div>

          {/* Research Launcher */}
          <form
            onSubmit={handleStart}
            className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200">
                Research question
              </label>
              <textarea
                rows={3}
                required
                maxLength={2000}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g., Compare enterprise cloud GPU pricing trends and market adoption across North America and Europe in 2026"
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] px-4 py-3 text-sm text-[#171717] dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#E53935]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
                {DEPTH_OPTIONS.map((opt) => {
                  const selected = depth === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDepth(opt.id)}
                      title={opt.description}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#E53935] bg-[#E53935] text-white'
                          : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#101010] text-[#171717] dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={starting || !query.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold disabled:opacity-50 transition-colors"
              >
                {starting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileSearch className="w-4 h-4" />
                )}
                {starting ? 'Starting…' : 'Start Research'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Job History */}
            <aside className="lg:col-span-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[#737373] dark:text-neutral-400">
                  Recent Briefs
                </h2>
                <span className="text-xs text-[#737373] tabular-nums">{jobs.length}</span>
              </div>

              {loading ? (
                <div className="p-6 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-[#E53935]" />
                </div>
              ) : jobs.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <FileSearch className="w-6 h-6 mx-auto text-neutral-400" />
                  <p className="text-xs text-[#737373] dark:text-neutral-400">
                    No research reports yet. Start your first investigation above.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800 max-h-[560px] overflow-y-auto">
                  {jobs.map((job) => {
                    const active = activeJob?.jobId === job.jobId;
                    return (
                      <button
                        key={job.jobId}
                        type="button"
                        onClick={() => setSelectedJobId(job.jobId)}
                        className={`w-full px-4 py-3.5 text-left transition-colors space-y-1.5 ${
                          active
                            ? 'bg-[#F7F7F7] dark:bg-[#1E1E1E] border-l-2 border-[#E53935]'
                            : 'hover:bg-[#F7F7F7]/70 dark:hover:bg-[#1A1A1A]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#171717] dark:text-white line-clamp-2">
                          {job.query}
                        </p>
                        <div className="flex items-center justify-between text-[11px] text-[#737373] dark:text-neutral-400">
                          <span className="inline-flex items-center gap-1 capitalize">
                            {job.status === 'running' || job.status === 'queued' ? (
                              <Loader2 className="w-3 h-3 animate-spin text-[#E53935]" />
                            ) : job.status === 'completed' ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <XCircle className="w-3 h-3 text-[#E53935]" />
                            )}
                            {job.status}
                          </span>
                          <span className="capitalize">{job.depth}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Active Report Viewer */}
            <section className="lg:col-span-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-5 sm:p-6 space-y-5 min-h-[360px]">
              {!activeJob ? (
                <div className="h-72 flex flex-col items-center justify-center text-center space-y-2">
                  <Globe className="w-8 h-8 text-neutral-300 dark:text-neutral-600" />
                  <p className="text-sm font-medium text-[#171717] dark:text-neutral-200">
                    Select or start a research report
                  </p>
                  <p className="text-xs text-[#737373] dark:text-neutral-400 max-w-sm">
                    Reports synthesize live web sources with clickable citations and downloadable PDF or Word documents.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
                    <div className="space-y-1 min-w-0 flex-1">
                      <h2 className="text-base sm:text-lg font-bold text-[#171717] dark:text-white leading-snug">
                        {activeJob.query}
                      </h2>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#737373] dark:text-neutral-400">
                        <span className="capitalize">Depth: {activeJob.depth}</span>
                        <span className="capitalize">Status: {activeJob.status}</span>
                        <span className="tabular-nums">{activeJob.progressPct}% complete</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {(activeJob.status === 'queued' || activeJob.status === 'running') && (
                        <button
                          type="button"
                          disabled={canceling}
                          onClick={() => void handleCancel(activeJob.jobId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          Cancel
                        </button>
                      )}
                      {activeJob.status === 'completed' && (
                        <>
                          <button
                            type="button"
                            disabled={exportingFormat !== null}
                            onClick={() => void handleExport(activeJob.jobId, 'pdf')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171717] dark:bg-white text-white dark:text-[#171717] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                          >
                            {exportingFormat === 'pdf' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            PDF
                          </button>
                          <button
                            type="button"
                            disabled={exportingFormat !== null}
                            onClick={() => void handleExport(activeJob.jobId, 'docx')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-[#171717] dark:text-white hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 disabled:opacity-50"
                          >
                            {exportingFormat === 'docx' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            DOCX
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Progress Steps */}
                  <div className="space-y-2">
                    <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#E53935] transition-all duration-300"
                        style={{ width: `${Math.max(4, Math.min(100, activeJob.progressPct))}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {activeJob.steps.map((step) => (
                        <div
                          key={step.id}
                          className="flex items-start gap-2 rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#1A1A1A] px-3 py-2 text-xs"
                        >
                          {step.status === 'completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                          ) : step.status === 'running' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E53935] mt-0.5 shrink-0" />
                          ) : step.status === 'failed' ? (
                            <XCircle className="w-3.5 h-3.5 text-[#E53935] mt-0.5 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-neutral-400 mt-0.5 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-[#171717] dark:text-neutral-200">
                              {step.label}
                            </p>
                            {step.detail && (
                              <p className="text-[11px] text-[#737373] dark:text-neutral-400 mt-0.5">
                                {step.detail}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {activeJob.error && (
                    <div className="rounded-xl border border-[#E53935]/30 bg-[#E53935]/10 px-4 py-3 text-xs text-[#E53935]">
                      {activeJob.error}
                    </div>
                  )}

                  {activeJob.reportMarkdown && (
                    <div className="pt-2">
                      <MarkdownRenderer content={activeJob.reportMarkdown} />
                    </div>
                  )}

                  {activeJob.sources && activeJob.sources.length > 0 && (
                    <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#737373] dark:text-neutral-400">
                        Verified Sources ({activeJob.sources.length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeJob.sources.map((src, i) => (
                          <a
                            key={`${src.url}-${i}`}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-start justify-between gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#1A1A1A] hover:border-[#E53935]/50 px-3 py-2.5 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[#171717] dark:text-white truncate">
                                {src.title || src.url}
                              </p>
                              <p className="text-[11px] text-[#737373] dark:text-neutral-400 truncate">
                                {src.siteName || src.url}
                              </p>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-neutral-400 shrink-0 mt-0.5" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
