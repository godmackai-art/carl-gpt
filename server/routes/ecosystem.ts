import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  CONNECTOR_ENV,
  MAX_UPLOAD_BYTES,
  OPENAI_CONFIG,
  getFeatureAvailability,
} from '../config/env.ts';
import { rateLimit, requireAuth } from '../middleware/auth.ts';
import {
  createAndStoreArtifact,
  type ArtifactFormat,
} from '../services/artifacts.ts';
import { analyzeSpreadsheetBuffer } from '../services/dataAnalysis.ts';
import {
  estimateTextCostUsd,
  estimateTokens,
  getOpenAIClient,
  resolveAllowedModel,
  runResponsesWithWebSearch,
} from '../services/openai.ts';
import { serverStore, type ResearchStep, type WebSource } from '../services/store.ts';

export const ecosystemRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

const activeResearchControllers = new Map<string, AbortController>();

// -----------------------------------------------------------------------------
// Deep Research (background async multi-step planning + real web citations)
// -----------------------------------------------------------------------------
const startResearchSchema = z.object({
  query: z.string().trim().min(5).max(2000),
  depth: z.enum(['quick', 'standard', 'deep']).optional(),
  projectId: z.string().max(128).optional(),
});

async function runDeepResearchBackground(jobId: string, userId: string, query: string, depth: 'quick' | 'standard' | 'deep') {
  const controller = new AbortController();
  activeResearchControllers.set(jobId, controller);

  const updateStep = (stepId: string, status: ResearchStep['status'], detail?: string, progressPct?: number) => {
    const job = serverStore.getResearchJob(jobId);
    if (!job || job.status === 'canceled') return;
    const steps = job.steps.map((s) => (s.id === stepId ? { ...s, status, detail: detail ?? s.detail } : s));
    serverStore.updateResearchJob(jobId, {
      status: 'running',
      steps,
      progressPct: progressPct ?? job.progressPct,
    });
  };

  try {
    const openai = getOpenAIClient();
    if (!openai) {
      updateStep('plan', 'failed', 'OpenAI API key is not configured.');
      serverStore.updateResearchJob(jobId, {
        status: 'failed',
        error: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY in environment secrets to run live web research.',
      });
      return;
    }

    const model = resolveAllowedModel(OPENAI_CONFIG.chatModel);

    // Step 1: Plan sub-questions
    updateStep('plan', 'running', 'Drafting focused research sub-questions...', 15);
    const planRes = await openai.chat.completions.create(
      {
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are a research planner. Output strictly valid JSON: {"angles": ["...", "...", "..."]}. Provide 2-4 crisp, specific web search angles for the user query.',
          },
          { role: 'user', content: query },
        ],
        response_format: { type: 'json_object' },
      },
      { signal: controller.signal },
    );

    let angles: string[] = [query];
    try {
      const parsed = JSON.parse(planRes.choices[0]?.message?.content || '{}') as { angles?: unknown };
      if (Array.isArray(parsed.angles)) {
        const maxAngles = depth === 'quick' ? 1 : depth === 'deep' ? 4 : 2;
        angles = parsed.angles.map((a) => String(a).trim()).filter(Boolean).slice(0, maxAngles);
      }
    } catch {
      angles = [query];
    }
    if (angles.length === 0) angles = [query];

    if (controller.signal.aborted) return;
    updateStep('plan', 'completed', `Planned ${angles.length} research angle(s).`, 30);

    // Step 2: Live web searches via OpenAI Responses API web_search tool
    updateStep('search', 'running', `Searching web across ${angles.length} angle(s)...`, 45);
    const gatheredNotes: string[] = [];
    const seenUrls = new Set<string>();
    const allSources: WebSource[] = [];
    let totalPromptTokens = planRes.usage?.prompt_tokens || estimateTokens(query);
    let totalCompletionTokens = planRes.usage?.completion_tokens || 0;

    for (let i = 0; i < angles.length; i += 1) {
      if (controller.signal.aborted) return;
      const angle = angles[i];
      updateStep('search', 'running', `Investigating (${i + 1}/${angles.length}): ${angle.slice(0, 72)}`, 45 + Math.round(((i + 1) / angles.length) * 30));

      const searchResult = await runResponsesWithWebSearch({
        model,
        instructions:
          'Conduct focused web research on the given topic angle. Capture key facts, comparisons, numbers, dates, and URLs verbatim from real sources you retrieve. Do not invent facts or links.',
        input: `Main topic: ${query}\nResearch angle: ${angle}`,
        signal: controller.signal,
      });

      totalPromptTokens += searchResult.promptTokens;
      totalCompletionTokens += searchResult.completionTokens;
      gatheredNotes.push(`### Angle: ${angle}\n${searchResult.text}`);

      for (const s of searchResult.sources) {
        if (!seenUrls.has(s.url)) {
          seenUrls.add(s.url);
          allSources.push(s);
        }
      }
    }

    if (controller.signal.aborted) return;
    updateStep('search', 'completed', `Collected ${allSources.length} verified web source(s).`, 78);

    // Step 3: Synthesize structured Markdown report using only retrieved evidence
    updateStep('synthesize', 'running', 'Synthesizing structured report with citations...', 86);
    const synthRes = await openai.chat.completions.create(
      {
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are CARL GPT Deep Research. Write a thorough, executive-grade Markdown research report answering the user query. Structure with: Title, Executive Summary, Key Findings, Comparison / Details (Markdown table when useful), Implications & Recommendations, and Limitations/Unknowns. Ground every factual claim strictly in the research notes below. Never fabricate URLs or statistics. Cite sources inline as [Title](URL) ONLY if the exact URL appears in the provided sources list.',
          },
          {
            role: 'user',
            content: `Query: ${query}\n\nVerified Sources:\n${allSources
              .map((s, idx) => `${idx + 1}. ${s.title} — ${s.url}`)
              .join('\n')}\n\nResearch Notes:\n${gatheredNotes.join('\n\n')}`,
          },
        ],
      },
      { signal: controller.signal },
    );

    const reportMarkdown = synthRes.choices[0]?.message?.content || gatheredNotes.join('\n\n');
    totalPromptTokens += synthRes.usage?.prompt_tokens || 0;
    totalCompletionTokens += synthRes.usage?.completion_tokens || estimateTokens(reportMarkdown);

    if (controller.signal.aborted) return;
    updateStep('synthesize', 'completed', 'Report ready.', 100);

    serverStore.updateResearchJob(jobId, {
      status: 'completed',
      progressPct: 100,
      reportMarkdown,
      sources: allSources,
      completedAt: new Date().toISOString(),
    });

    serverStore.incrementUsage(userId, {
      researchJobs: 1,
      textTokens: totalPromptTokens + totalCompletionTokens,
      estimatedCostUsd: estimateTextCostUsd(model, totalPromptTokens, totalCompletionTokens),
    });
    serverStore.logAudit(userId, 'research.completed', jobId, `${allSources.length} sources`);
  } catch (err) {
    if (controller.signal.aborted) {
      serverStore.updateResearchJob(jobId, { status: 'canceled' });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Research job failed.';
    serverStore.logError('/api/research', 'RESEARCH_JOB_ERROR', msg);
    const job = serverStore.getResearchJob(jobId);
    if (job) {
      const steps = job.steps.map((s) => (s.status === 'running' ? { ...s, status: 'failed' as const, detail: msg } : s));
      serverStore.updateResearchJob(jobId, { status: 'failed', steps, error: msg });
    }
  } finally {
    activeResearchControllers.delete(jobId);
  }
}

ecosystemRouter.get('/research', requireAuth, (req: Request, res: Response) => {
  res.json({ jobs: serverStore.listResearchJobs(req.user!.uid) });
});

ecosystemRouter.get('/research/:jobId', requireAuth, (req: Request, res: Response) => {
  const job = serverStore.getResearchJob(req.params.jobId);
  if (!job || (job.userId !== req.user!.uid && !req.user!.isAdmin)) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Research job not found.' });
    return;
  }
  res.json({ job });
});

ecosystemRouter.post('/research', requireAuth, rateLimit, (req: Request, res: Response) => {
  const parsed = startResearchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Enter a research topic (5–2,000 characters).' });
    return;
  }

  if (!OPENAI_CONFIG.isConfigured) {
    res.status(503).json({
      code: 'OPENAI_NOT_CONFIGURED',
      message: 'Add OPENAI_API_KEY in your environment secrets to run live Deep Research.',
    });
    return;
  }

  const depth = parsed.data.depth || 'standard';
  const job = serverStore.createResearchJob({
    userId: req.user!.uid,
    query: parsed.data.query,
    depth,
    projectId: parsed.data.projectId,
    steps: [
      { id: 'plan', label: 'Plan research angles', status: 'pending' },
      { id: 'search', label: 'Search live web sources', status: 'pending' },
      { id: 'synthesize', label: 'Synthesize cited report', status: 'pending' },
    ],
  });

  serverStore.logAudit(req.user!.uid, 'research.started', job.jobId, depth);
  void runDeepResearchBackground(job.jobId, req.user!.uid, job.query, depth);
  res.status(202).json({ job });
});

ecosystemRouter.post('/research/:jobId/cancel', requireAuth, (req: Request, res: Response) => {
  const job = serverStore.getResearchJob(req.params.jobId);
  if (!job || (job.userId !== req.user!.uid && !req.user!.isAdmin)) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Research job not found.' });
    return;
  }
  const ctrl = activeResearchControllers.get(job.jobId);
  if (ctrl) ctrl.abort();
  const updated = serverStore.updateResearchJob(job.jobId, { status: 'canceled' });
  res.json({ job: updated });
});

ecosystemRouter.post('/research/:jobId/export', requireAuth, rateLimit, async (req: Request, res: Response) => {
  const job = serverStore.getResearchJob(req.params.jobId);
  if (!job || (job.userId !== req.user!.uid && !req.user!.isAdmin)) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Research job not found.' });
    return;
  }
  if (!job.reportMarkdown.trim()) {
    res.status(400).json({ code: 'REPORT_EMPTY', message: 'Wait until the research report completes before exporting.' });
    return;
  }
  const format = (req.body?.format === 'docx' ? 'docx' : 'pdf') as ArtifactFormat;
  const sourcesSection =
    job.sources.length > 0
      ? `\n\n## Sources\n${job.sources.map((s, i) => `${i + 1}. ${s.title} - ${s.url}`).join('\n')}`
      : '';
  try {
    const artifact = await createAndStoreArtifact({
      userId: req.user!.uid,
      title: `Research: ${job.query.slice(0, 60)}`,
      content: `${job.reportMarkdown}${sourcesSection}`,
      format,
    });
    res.json({ artifact });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to export report.';
    res.status(500).json({ code: 'EXPORT_ERROR', message: msg });
  }
});

// -----------------------------------------------------------------------------
// Safe CSV/XLSX Data Analysis (zero eval / zero host shell execution)
// -----------------------------------------------------------------------------
ecosystemRouter.post(
  '/data/analyze',
  requireAuth,
  rateLimit,
  upload.single('file'),
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ code: 'MISSING_FILE', message: 'Upload a CSV or XLSX file to analyze.' });
      return;
    }
    const name = req.file.originalname.toLowerCase();
    const isSpreadsheet =
      name.endsWith('.csv') ||
      name.endsWith('.xlsx') ||
      name.endsWith('.xls') ||
      req.file.mimetype === 'text/csv' ||
      req.file.mimetype.includes('spreadsheetml') ||
      req.file.mimetype === 'application/vnd.ms-excel';

    if (!isSpreadsheet) {
      res.status(400).json({
        code: 'UNSUPPORTED_FORMAT',
        message: 'Data analysis accepts CSV, XLSX, or XLS spreadsheet files.',
      });
      return;
    }

    try {
      const report = analyzeSpreadsheetBuffer(req.file.buffer);
      let narrative = '';

      const openai = getOpenAIClient();
      if (openai && req.body?.includeNarrative !== 'false') {
        try {
          const model = resolveAllowedModel(OPENAI_CONFIG.fastModel);
          const aiRes = await openai.chat.completions.create({
            model,
            messages: [
              {
                role: 'system',
                content:
                  'You are a senior data analyst. Given verified descriptive statistics computed from a spreadsheet, summarize the 3–5 sharpest takeaways, data quality notes (missing values/duplicates), and recommended follow-up questions. Never invent numbers outside the provided stats.',
              },
              {
                role: 'user',
                content: `${req.body?.question ? `User question: ${String(req.body.question).slice(0, 500)}\n\n` : ''}${report.summaryText}`,
              },
            ],
          });
          narrative = aiRes.choices[0]?.message?.content || '';
          const pt = aiRes.usage?.prompt_tokens || 0;
          const ct = aiRes.usage?.completion_tokens || 0;
          serverStore.incrementUsage(req.user!.uid, {
            textTokens: pt + ct,
            estimatedCostUsd: estimateTextCostUsd(model, pt, ct),
          });
        } catch {
          // Non-fatal: deterministic stats & charts still succeed
        }
      }

      serverStore.incrementUsage(req.user!.uid, { dataAnalyses: 1 });
      serverStore.logAudit(req.user!.uid, 'data.analyze', req.file.originalname.slice(0, 80), `${report.rowCount} rows`);
      res.json({ report, narrative, fileName: req.file.originalname });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze spreadsheet.';
      serverStore.logError('/api/data/analyze', 'DATA_ANALYSIS_ERROR', msg);
      res.status(400).json({ code: 'DATA_ANALYSIS_ERROR', message: msg });
    }
  },
);

// -----------------------------------------------------------------------------
// Document & Artifact Creation (PDF, DOCX, XLSX, CSV, PPTX, TXT, MD)
// -----------------------------------------------------------------------------
const generateArtifactSchema = z.object({
  title: z.string().trim().min(2).max(140),
  format: z.enum(['pdf', 'docx', 'xlsx', 'csv', 'pptx', 'txt', 'md']),
  content: z.string().max(120000).optional(),
  prompt: z.string().max(4000).optional(),
  conversationId: z.string().max(128).optional(),
});

ecosystemRouter.get('/artifacts', requireAuth, (req: Request, res: Response) => {
  res.json({ artifacts: serverStore.listArtifacts(req.user!.uid) });
});

ecosystemRouter.post('/artifacts/generate', requireAuth, rateLimit, async (req: Request, res: Response) => {
  const parsed = generateArtifactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Provide a title, format, and content or prompt.' });
    return;
  }

  let bodyContent = (parsed.data.content || '').trim();
  if (!bodyContent && parsed.data.prompt?.trim()) {
    const openai = getOpenAIClient();
    if (!openai) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'Add OPENAI_API_KEY to draft artifacts from a prompt, or supply document content directly.',
      });
      return;
    }
    try {
      const model = resolveAllowedModel(OPENAI_CONFIG.chatModel);
      const formatHint =
        parsed.data.format === 'csv' || parsed.data.format === 'xlsx'
          ? 'Output clean CSV rows with a header row first. Do not wrap in code fences.'
          : parsed.data.format === 'pptx'
            ? 'Structure as slide sections using Markdown "## Slide Title" headings followed by 3–5 concise bullet points per slide.'
            : 'Structure cleanly with Markdown headings, bullet lists, and clear prose ready for export.';
      const aiRes = await openai.chat.completions.create({
        model,
        messages: [
          {
            role: 'system',
            content: `Create high-quality content for a ${parsed.data.format.toUpperCase()} file titled "${parsed.data.title}". ${formatHint}`,
          },
          { role: 'user', content: parsed.data.prompt.trim() },
        ],
      });
      bodyContent = aiRes.choices[0]?.message?.content?.trim() || '';
      const pt = aiRes.usage?.prompt_tokens || 0;
      const ct = aiRes.usage?.completion_tokens || 0;
      serverStore.incrementUsage(req.user!.uid, {
        textTokens: pt + ct,
        estimatedCostUsd: estimateTextCostUsd(model, pt, ct),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to draft artifact content.';
      res.status(502).json({ code: 'ARTIFACT_DRAFT_ERROR', message: msg });
      return;
    }
  }

  if (!bodyContent) {
    res.status(400).json({ code: 'EMPTY_CONTENT', message: 'Provide document content or a prompt to generate it.' });
    return;
  }

  try {
    const artifact = await createAndStoreArtifact({
      userId: req.user!.uid,
      title: parsed.data.title,
      content: bodyContent,
      format: parsed.data.format,
      conversationId: parsed.data.conversationId,
    });
    res.status(201).json({ artifact });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to build file.';
    serverStore.logError('/api/artifacts/generate', 'ARTIFACT_BUILD_ERROR', msg);
    res.status(500).json({ code: 'ARTIFACT_BUILD_ERROR', message: msg });
  }
});

ecosystemRouter.delete('/artifacts/:id', requireAuth, (req: Request, res: Response) => {
  const deleted = serverStore.deleteArtifact(req.params.id, req.user!.uid);
  if (!deleted) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Artifact not found.' });
    return;
  }
  res.json({ deleted: true });
});

// -----------------------------------------------------------------------------
// Scheduled Tasks (server-side execution queue; runs even when browser closes)
// -----------------------------------------------------------------------------
const createTaskSchema = z.object({
  title: z.string().trim().min(2).max(120),
  prompt: z.string().trim().min(5).max(4000),
  schedule: z.enum(['once', 'hourly', 'daily', 'weekly']),
  timezone: z.string().max(64).optional(),
  nextRunAt: z.string().optional(),
  notifyEmail: z.boolean().optional(),
});

const patchTaskSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  prompt: z.string().trim().min(5).max(4000).optional(),
  schedule: z.enum(['once', 'hourly', 'daily', 'weekly']).optional(),
  status: z.enum(['active', 'paused']).optional(),
  nextRunAt: z.string().optional(),
  notifyEmail: z.boolean().optional(),
});

function computeNextRunIso(schedule: 'once' | 'hourly' | 'daily' | 'weekly', fromMs = Date.now()): string {
  const hourMs = 3600 * 1000;
  if (schedule === 'hourly') return new Date(fromMs + hourMs).toISOString();
  if (schedule === 'daily') return new Date(fromMs + 24 * hourMs).toISOString();
  if (schedule === 'weekly') return new Date(fromMs + 7 * 24 * hourMs).toISOString();
  return new Date(fromMs + 5 * 60 * 1000).toISOString();
}

ecosystemRouter.get('/tasks', requireAuth, (req: Request, res: Response) => {
  res.json({ tasks: serverStore.listTasks(req.user!.uid) });
});

ecosystemRouter.post('/tasks', requireAuth, rateLimit, (req: Request, res: Response) => {
  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Provide a task title, prompt, and schedule.' });
    return;
  }
  const parsedDate = parsed.data.nextRunAt ? Date.parse(parsed.data.nextRunAt) : NaN;
  const nextRunAt = Number.isNaN(parsedDate)
    ? computeNextRunIso(parsed.data.schedule)
    : new Date(parsedDate).toISOString();

  const task = serverStore.createTask({
    userId: req.user!.uid,
    title: parsed.data.title,
    prompt: parsed.data.prompt,
    schedule: parsed.data.schedule,
    timezone: parsed.data.timezone || 'UTC',
    nextRunAt,
    notifyEmail: parsed.data.notifyEmail,
  });
  serverStore.logAudit(req.user!.uid, 'task.created', task.taskId, task.schedule);
  res.status(201).json({ task });
});

ecosystemRouter.patch('/tasks/:id', requireAuth, (req: Request, res: Response) => {
  const task = serverStore.getTask(req.params.id);
  if (!task || task.userId !== req.user!.uid) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Task not found.' });
    return;
  }
  const parsed = patchTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Invalid task update.' });
    return;
  }
  const updated = serverStore.updateTask(task.taskId, parsed.data);
  res.json({ task: updated });
});

ecosystemRouter.delete('/tasks/:id', requireAuth, (req: Request, res: Response) => {
  const ok = serverStore.deleteTask(req.params.id, req.user!.uid);
  if (!ok) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Task not found.' });
    return;
  }
  res.json({ deleted: true });
});

// Lightweight server-side scheduler tick (called via setInterval in server.ts)
export async function runDueScheduledTasks(): Promise<void> {
  const due = serverStore.getDueTasks();
  if (due.length === 0) return;

  for (const task of due.slice(0, 5)) {
    const nowIso = new Date().toISOString();
    let resultSummary = '';
    try {
      const openai = getOpenAIClient();
      if (!openai) {
        resultSummary = 'Skipped: OPENAI_API_KEY is not configured on the server.';
      } else {
        const model = resolveAllowedModel(OPENAI_CONFIG.fastModel);
        const aiRes = await openai.chat.completions.create({
          model,
          messages: [
            { role: 'system', content: 'You are CARL GPT executing a scheduled user task. Give a concise, useful update.' },
            { role: 'user', content: task.prompt },
          ],
        });
        resultSummary = (aiRes.choices[0]?.message?.content || 'Task completed with empty output.').slice(0, 2000);
        const pt = aiRes.usage?.prompt_tokens || 0;
        const ct = aiRes.usage?.completion_tokens || 0;
        serverStore.incrementUsage(task.userId, {
          textTokens: pt + ct,
          aiRequests: 1,
          estimatedCostUsd: estimateTextCostUsd(model, pt, ct),
        });
      }
    } catch (err) {
      resultSummary = `Run failed: ${err instanceof Error ? err.message : 'Unknown error'}`.slice(0, 320);
    }

    const isOnce = task.schedule === 'once';
    serverStore.updateTask(task.taskId, {
      lastRunAt: nowIso,
      lastResult: resultSummary,
      runCount: task.runCount + 1,
      status: isOnce ? 'completed' : 'active',
      nextRunAt: isOnce ? task.nextRunAt : computeNextRunIso(task.schedule),
    });
    serverStore.logAudit(task.userId, 'task.executed', task.taskId, isOnce ? 'once' : task.schedule);
  }
}

// -----------------------------------------------------------------------------
// Revocable Share Links
// -----------------------------------------------------------------------------
const createShareSchema = z.object({
  resourceType: z.enum(['conversation', 'artifact', 'research']),
  resourceId: z.string().min(1).max(128),
  title: z.string().trim().min(1).max(160),
  visibility: z.enum(['public', 'private']).optional(),
  snapshot: z.object({
    messages: z
      .array(
        z.object({
          role: z.string().max(32),
          content: z.string().max(50000),
          createdAt: z.string().optional(),
          sources: z
            .array(
              z.object({
                title: z.string().max(200),
                url: z.string().max(2000),
                siteName: z.string().max(120).optional(),
                date: z.string().max(60).optional(),
              }),
            )
            .max(25)
            .optional(),
        }),
      )
      .max(100)
      .optional(),
    markdown: z.string().max(120000).optional(),
    sources: z
      .array(
        z.object({
          title: z.string().max(200),
          url: z.string().max(2000),
          siteName: z.string().max(120).optional(),
        }),
      )
      .max(25)
      .optional(),
    format: z.string().max(20).optional(),
    downloadUrl: z.string().max(1500).optional(),
  }),
});

ecosystemRouter.get('/shares', requireAuth, (req: Request, res: Response) => {
  res.json({ shares: serverStore.listShareLinks(req.user!.uid) });
});

ecosystemRouter.post('/shares', requireAuth, rateLimit, (req: Request, res: Response) => {
  const parsed = createShareSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Invalid share link payload.' });
    return;
  }
  const share = serverStore.createShareLink({
    userId: req.user!.uid,
    resourceType: parsed.data.resourceType,
    resourceId: parsed.data.resourceId,
    title: parsed.data.title,
    visibility: parsed.data.visibility || 'public',
    snapshot: parsed.data.snapshot,
  });
  serverStore.logAudit(req.user!.uid, 'share.created', share.shareId, share.resourceType);
  res.status(201).json({
    share,
    sharePath: `/shared/${share.token}`,
  });
});

ecosystemRouter.delete('/shares/:shareId', requireAuth, (req: Request, res: Response) => {
  const ok = serverStore.revokeShareLink(req.params.shareId, req.user!.uid);
  if (!ok) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Share link not found.' });
    return;
  }
  serverStore.logAudit(req.user!.uid, 'share.revoked', req.params.shareId);
  res.json({ revoked: true });
});

ecosystemRouter.get('/public/share/:token', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  if (!/^[a-zA-Z0-9_\-]{12,64}$/.test(token)) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Shared link not found or revoked.' });
    return;
  }
  const share = serverStore.getShareByToken(token);
  if (!share) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Shared link not found or revoked.' });
    return;
  }
  res.json({
    share: {
      shareId: share.shareId,
      resourceType: share.resourceType,
      title: share.title,
      snapshot: share.snapshot,
      createdAt: share.createdAt,
    },
  });
});

// -----------------------------------------------------------------------------
// External Connectors & Controlled Agent Sandbox Status (Honest Reporting)
// -----------------------------------------------------------------------------
ecosystemRouter.get('/connectors', requireAuth, (_req: Request, res: Response) => {
  res.json({
    connectors: [
      {
        id: 'google_drive',
        name: 'Google Drive',
        category: 'Cloud Storage',
        description: 'Search and read authorized Drive documents inside chats and projects.',
        configured: CONNECTOR_ENV.googleDrive(),
        connected: false,
        requiredEnv: 'GOOGLE_DRIVE_CLIENT_ID',
      },
      {
        id: 'gmail',
        name: 'Gmail',
        category: 'Email',
        description: 'Draft, summarize, and search messages with explicit read/send consent.',
        configured: CONNECTOR_ENV.gmail(),
        connected: false,
        requiredEnv: 'GMAIL_CLIENT_ID',
      },
      {
        id: 'google_calendar',
        name: 'Google Calendar',
        category: 'Productivity',
        description: 'Check schedule availability and draft calendar events.',
        configured: CONNECTOR_ENV.googleCalendar(),
        connected: false,
        requiredEnv: 'GOOGLE_CALENDAR_CLIENT_ID',
      },
      {
        id: 'slack',
        name: 'Slack',
        category: 'Messaging',
        description: 'Summarize channels and draft updates via OAuth workspace tokens.',
        configured: CONNECTOR_ENV.slack(),
        connected: false,
        requiredEnv: 'SLACK_CLIENT_ID',
      },
      {
        id: 'notion',
        name: 'Notion',
        category: 'Knowledge Base',
        description: 'Query shared pages and databases with read-only OAuth permissions.',
        configured: CONNECTOR_ENV.notion(),
        connected: false,
        requiredEnv: 'NOTION_CLIENT_ID',
      },
      {
        id: 'dropbox',
        name: 'Dropbox',
        category: 'Cloud Storage',
        description: 'Import reference files from connected Dropbox folders.',
        configured: CONNECTOR_ENV.dropbox(),
        connected: false,
        requiredEnv: 'DROPBOX_CLIENT_ID',
      },
    ],
  });
});

ecosystemRouter.get('/agents/status', requireAuth, (_req: Request, res: Response) => {
  const features = getFeatureAvailability();
  res.json({
    computerUseAvailable: features.computerUseAgent,
    codeExecutionSandboxAvailable: features.codeExecutionSandbox,
    confirmationPolicy: 'Required for external messages, purchases, file deletions, or account changes.',
    reason: features.computerUseAgent
      ? 'Isolated sandbox worker connected.'
      : 'No isolated browser/OS execution sandbox is attached to this server. For security, CARL GPT never executes untrusted code or browser actions directly on the host server.',
  });
});
