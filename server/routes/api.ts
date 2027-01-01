import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import { toFile } from 'openai';
import { extractText, getDocumentProxy } from 'unpdf';
import { z } from 'zod';
import {
  ALLOWED_TTS_VOICES,
  APP_URL,
  FREE_TIER_CONFIG,
  GUEST_CONFIG,
  MAX_UPLOAD_BYTES,
  OPENAI_CONFIG,
  PLAN_CATALOG,
  STRIPE_CONFIG,
  getFeatureAvailability,
} from '../config/env.ts';
import {
  enforceMonthlyQuota,
  guestRateLimit,
  parseCookieValue,
  rateLimit,
  requireAdmin,
  requireAuth,
  requireSubscription,
  verifyCsrfOrigin,
} from '../middleware/auth.ts';
import {
  CHAT_TOOLS,
  estimateTextCostUsd,
  estimateTokens,
  executeToolCall,
  getOpenAIClient,
  resolveAllowedModel,
  runResponsesWithWebSearch,
  trimContextMessages,
} from '../services/openai.ts';
import { extractSpreadsheetPreviewText } from '../services/dataAnalysis.ts';
import { ecosystemRouter } from './ecosystem.ts';
import {
  isSubscriptionActive,
  resolveUserMediaPath,
  saveUserMediaFile,
  serverStore,
  signGuestSessionToken,
  verifyGuestSessionToken,
} from '../services/store.ts';
import {
  cancelUserStripeSubscription,
  createBillingPortalSession,
  createCheckoutSession,
  syncUserEntitlementFromStripe,
} from '../services/stripe.ts';

export const apiRouter = Router();
apiRouter.use(ecosystemRouter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

function safeOriginFromReq(req: Request): string {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && /^https?:\/\//.test(origin)) {
    return origin.replace(/\/$/, '');
  }
  return APP_URL;
}

// -----------------------------------------------------------------------------
// Public non-secret configuration status
// -----------------------------------------------------------------------------
function isSecureRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return req.secure || proto === 'https';
}

function setGuestCookie(req: Request, res: Response, token: string): void {
  const maxAge = Math.floor(GUEST_CONFIG.sessionTtlMs / 1000);
  const parts = [
    `${GUEST_CONFIG.cookieName}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAge}`,
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearGuestCookie(req: Request, res: Response): void {
  const parts = [
    `${GUEST_CONFIG.cookieName}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function readGuestSessionIdFromReq(req: Request): string | null {
  const rawCookie = parseCookieValue(req.headers.cookie, GUEST_CONFIG.cookieName);
  return verifyGuestSessionToken(rawCookie);
}

const CARL_SYSTEM_PROMPT =
  'You are CARL GPT, a sharp, warm, and natural assistant. Give direct, clear, conversational answers without sounding robotic or repeatedly mentioning that you are an AI. Maintain context across follow-up questions, explain complex ideas plainly, and format replies cleanly with Markdown, fenced code blocks with language identifiers, tables when useful, and LaTeX math ($...$ or $$...$$) where helpful.';

apiRouter.get('/config/status', (_req: Request, res: Response) => {
  res.json({
    openaiConfigured: OPENAI_CONFIG.isConfigured,
    stripeConfigured: STRIPE_CONFIG.isConfigured,
    stripeWebhookConfigured: STRIPE_CONFIG.webhookConfigured,
    guestMaxPrompts: GUEST_CONFIG.maxPrompts,
    freeDailyTokens: FREE_TIER_CONFIG.dailyTokenAllowance,
    plans: PLAN_CATALOG,
    voices: ALLOWED_TTS_VOICES,
    models: serverStore.getModels().filter((m) => m.enabled),
    features: getFeatureAvailability(),
  });
});

// -----------------------------------------------------------------------------
// Guest Mode Endpoints (5 server-enforced free prompts + secure migration)
// -----------------------------------------------------------------------------
apiRouter.get('/guest/session', (req: Request, res: Response) => {
  const existingId = readGuestSessionIdFromReq(req);
  const { session, isNew } = serverStore.getOrCreateGuestSession(existingId, req.ip || 'unknown');
  if (isNew || !existingId) {
    setGuestCookie(req, res, signGuestSessionToken(session.sessionId));
  }
  const ipDailyCount = serverStore.getGuestIpDailyCount(req.ip || 'unknown');
  const ipBlocked = ipDailyCount >= GUEST_CONFIG.maxPromptsPerIpPerDay && session.promptCount === 0;
  const remaining = ipBlocked ? 0 : Math.max(0, session.maxPrompts - session.promptCount);

  res.json({
    sessionId: session.sessionId,
    promptCount: session.promptCount,
    maxPrompts: session.maxPrompts,
    remaining,
    status: remaining === 0 ? 'exhausted' : session.status,
    title: session.title,
    messages: session.messages,
    expiresAt: session.expiresAt,
    ipLimited: ipBlocked,
  });
});

const guestChatSchema = z.object({
  message: z.string().trim().min(1).max(16000),
});

apiRouter.post(
  '/guest/chat',
  verifyCsrfOrigin,
  guestRateLimit,
  async (req: Request, res: Response) => {
    const parsed = guestChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: 'INVALID_REQUEST', message: 'Please enter a message.' });
      return;
    }

    const clientIp = req.ip || 'unknown';
    const existingId = readGuestSessionIdFromReq(req);
    const { session, isNew } = serverStore.getOrCreateGuestSession(existingId, clientIp);
    if (isNew || !existingId) {
      setGuestCookie(req, res, signGuestSessionToken(session.sessionId));
    }

    const ipDailyCount = serverStore.getGuestIpDailyCount(clientIp);
    if (session.promptCount >= session.maxPrompts || session.status === 'exhausted') {
      res.status(403).json({
        code: 'GUEST_LIMIT_REACHED',
        message: 'You have used all 5 free guest prompts. Create a free account to continue.',
        remaining: 0,
      });
      return;
    }
    if (ipDailyCount >= GUEST_CONFIG.maxPromptsPerIpPerDay) {
      res.status(429).json({
        code: 'GUEST_IP_LIMIT_REACHED',
        message: 'Guest prompt limit reached for this network today. Create a free account for 20,000 daily tokens.',
        remaining: 0,
      });
      return;
    }

    const openai = getOpenAIClient();
    if (!openai) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY in your environment secrets to enable live AI conversations.',
      });
      return;
    }

    const model = resolveAllowedModel(OPENAI_CONFIG.chatModel);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const writeEvent = (event: string, data: Record<string, unknown>) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      writeEvent('meta', { model, remainingBefore: session.maxPrompts - session.promptCount });

      const historyMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'system', content: CARL_SYSTEM_PROMPT },
        ...session.messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        { role: 'user', content: parsed.data.message },
      ];

      const stream = await openai.chat.completions.create(
        {
          model,
          messages: historyMessages,
          stream: true,
          stream_options: { include_usage: true },
        },
        { signal: abortController.signal },
      );

      let fullOutput = '';
      let promptTokens = 0;
      let completionTokens = 0;

      for await (const part of stream) {
        const delta = part.choices[0]?.delta?.content || '';
        if (delta) {
          fullOutput += delta;
          writeEvent('delta', { content: delta });
        }
        if (part.usage) {
          promptTokens = part.usage.prompt_tokens || promptTokens;
          completionTokens = part.usage.completion_tokens || completionTokens;
        }
      }

      if (!fullOutput.trim()) {
        // Do NOT decrement allowance when no valid response was produced
        writeEvent('error', {
          code: 'EMPTY_RESPONSE',
          message: 'No response was generated. Your free prompt allowance was not used.',
        });
        res.end();
        return;
      }

      const updated = serverStore.recordSuccessfulGuestExchange({
        sessionId: session.sessionId,
        clientIp,
        userContent: parsed.data.message,
        assistantContent: fullOutput,
        model,
      });

      const remaining = Math.max(0, updated.maxPrompts - updated.promptCount);
      writeEvent('done', {
        model,
        promptTokens: promptTokens || estimateTokens(parsed.data.message),
        completionTokens: completionTokens || estimateTokens(fullOutput),
        promptCount: updated.promptCount,
        maxPrompts: updated.maxPrompts,
        remaining,
        status: updated.status,
      });
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to reach OpenAI.';
      serverStore.logError('/api/guest/chat', 'GUEST_OPENAI_ERROR', msg);
      // Do NOT decrement allowance on failed requests
      writeEvent('error', {
        code: 'OPENAI_CHAT_ERROR',
        message: `${msg} (Your free prompt was not deducted.)`,
      });
      res.end();
    }
  },
);

apiRouter.post('/guest/migrate', requireAuth, verifyCsrfOrigin, (req: Request, res: Response) => {
  const existingId = readGuestSessionIdFromReq(req);
  if (!existingId) {
    res.json({ migrated: false, conversation: null });
    return;
  }

  const claimed = serverStore.claimGuestSessionForMigration(existingId, req.user!.uid);
  clearGuestCookie(req, res);

  if (!claimed || claimed.messages.length === 0) {
    res.json({ migrated: false, conversation: null });
    return;
  }

  const model = claimed.messages.find((m) => m.role === 'assistant')?.model || OPENAI_CONFIG.chatModel;
  res.json({
    migrated: true,
    conversation: {
      title: claimed.title || 'Guest Conversation',
      model,
      messages: claimed.messages,
      createdAt: claimed.createdAt,
    },
  });
});

apiRouter.get('/models', requireAuth, (_req: Request, res: Response) => {
  res.json({
    models: serverStore.getModels().filter((m) => m.enabled),
    openaiConfigured: OPENAI_CONFIG.isConfigured,
  });
});

// -----------------------------------------------------------------------------
// User bootstrap, subscription, usage, and deletion
// -----------------------------------------------------------------------------
const bootstrapSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
});

apiRouter.post('/user/bootstrap', requireAuth, (req: Request, res: Response) => {
  const parsed = bootstrapSchema.safeParse(req.body || {});
  const displayName = parsed.success ? parsed.data.displayName : undefined;
  const user = req.user!;
  const summary = serverStore.upsertUserSummary({
    userId: user.uid,
    email: user.email,
    displayName: displayName || user.name,
    emailVerified: user.emailVerified,
  });
  const entitlement = serverStore.getEntitlement(user.uid);
  const active = isSubscriptionActive(entitlement);
  const dailyUsage = serverStore.getDailyTokenUsage(user.uid, active);
  res.json({
    user: {
      ...summary,
      isAdmin: user.isAdmin,
    },
    subscription: {
      ...entitlement,
      active,
    },
    dailyUsage,
  });
});

apiRouter.get('/user/subscription', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  const refresh = req.query.refresh === 'true';
  let entitlement = serverStore.getEntitlement(user.uid);
  if (refresh && user.email) {
    entitlement = await syncUserEntitlementFromStripe(user.uid, user.email);
  }
  res.json({
    plan: entitlement.plan,
    status: entitlement.status,
    active: isSubscriptionActive(entitlement),
    currentPeriodEnd: entitlement.currentPeriodEnd,
    cancelAtPeriodEnd: entitlement.cancelAtPeriodEnd,
    hasStripeCustomer: Boolean(entitlement.stripeCustomerId),
    updatedAt: entitlement.updatedAt,
    stripeConfigured: STRIPE_CONFIG.isConfigured,
  });
});

apiRouter.get('/user/usage', requireAuth, (req: Request, res: Response) => {
  const user = req.user!;
  const usage = serverStore.getUsage(user.uid);
  const limits = serverStore.getLimits();
  const ent = serverStore.getEntitlement(user.uid);
  const dailyUsage = serverStore.getDailyTokenUsage(user.uid, isSubscriptionActive(ent));
  res.json({ usage, limits, dailyUsage });
});

apiRouter.post('/user/delete', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  await cancelUserStripeSubscription(user.uid);
  serverStore.deleteUserData(user.uid);
  res.json({ deleted: true });
});

// -----------------------------------------------------------------------------
// Stripe Checkout & Customer Portal
// -----------------------------------------------------------------------------
const checkoutSchema = z.object({
  plan: z.enum(['monthly', 'annual']),
});

apiRouter.post('/stripe/checkout', requireAuth, rateLimit, async (req: Request, res: Response) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_PLAN', message: 'Please select monthly or annual plan.' });
    return;
  }

  if (!STRIPE_CONFIG.isConfigured) {
    res.status(503).json({
      code: 'STRIPE_NOT_CONFIGURED',
      message: 'Stripe billing is not yet configured on the server. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in your environment secrets to enable live checkout.',
    });
    return;
  }

  const origin = safeOriginFromReq(req);
  try {
    const result = await createCheckoutSession({
      userId: req.user!.uid,
      email: req.user!.email,
      plan: parsed.data.plan,
      successUrl: `${origin}/billing?checkout=success`,
      cancelUrl: `${origin}/pricing?checkout=canceled`,
    });
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to start Stripe Checkout.';
    serverStore.logError('/api/stripe/checkout', 'CHECKOUT_ERROR', msg);
    res.status(500).json({ code: 'CHECKOUT_ERROR', message: msg });
  }
});

apiRouter.post('/stripe/portal', requireAuth, rateLimit, async (req: Request, res: Response) => {
  if (!STRIPE_CONFIG.isConfigured) {
    res.status(503).json({
      code: 'STRIPE_NOT_CONFIGURED',
      message: 'Stripe billing is not yet configured on the server.',
    });
    return;
  }
  const origin = safeOriginFromReq(req);
  try {
    const result = await createBillingPortalSession({
      userId: req.user!.uid,
      returnUrl: `${origin}/billing`,
    });
    res.json(result);
  } catch (err) {
    const code = err instanceof Error && err.message === 'NO_STRIPE_CUSTOMER' ? 'NO_STRIPE_CUSTOMER' : 'PORTAL_ERROR';
    const message =
      code === 'NO_STRIPE_CUSTOMER'
        ? 'No Stripe billing profile found for this account yet. Subscribe to a plan first.'
        : err instanceof Error
          ? err.message
          : 'Unable to open Stripe Customer Portal.';
    res.status(code === 'NO_STRIPE_CUSTOMER' ? 404 : 500).json({ code, message });
  }
});

// -----------------------------------------------------------------------------
// Private user media serving (owner or verified admin only)
// -----------------------------------------------------------------------------
apiRouter.get('/media/:userId/:fileName', requireAuth, (req: Request, res: Response) => {
  const { userId, fileName } = req.params;
  if (req.user!.uid !== userId && !req.user!.isAdmin) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have access to this file.' });
    return;
  }
  const resolved = resolveUserMediaPath(userId, fileName);
  if (!resolved) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Media file not found.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

// -----------------------------------------------------------------------------
// OpenAI Streaming Chat with Multi-turn Context, Vision, Documents & Tool Calling
// -----------------------------------------------------------------------------
const chatAttachmentSchema = z.object({
  name: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  extractedText: z.string().max(40000).optional(),
  imageDataUrl: z.string().max(8_000_000).optional(),
});

const chatRequestSchema = z.object({
  model: z.string().max(80).optional(),
  mode: z.enum(['chat', 'web', 'coding', 'analysis']).optional(),
  responseFormat: z.enum(['text', 'json']).optional(),
  projectInstructions: z.string().max(6000).optional(),
  projectFilesContext: z.string().max(8000).optional(),
  assistantInstructions: z.string().max(6000).optional(),
  customInstructions: z.string().max(4000).optional(),
  memories: z.array(z.string().max(500)).max(30).optional(),
  excludeFromMemory: z.boolean().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant', 'system']),
        content: z.string().max(100000),
        attachments: z.array(chatAttachmentSchema).max(6).optional(),
      }),
    )
    .min(1)
    .max(60),
});

apiRouter.post(
  '/chat',
  requireAuth,
  rateLimit,
  async (req: Request, res: Response) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: 'INVALID_REQUEST', message: 'Invalid chat message payload.' });
      return;
    }

    // Check server-side subscription entitlement (Free = 20,000 daily tokens; Premium = higher limits + all models)
    let entitlement = serverStore.getEntitlement(req.user!.uid);
    if (!isSubscriptionActive(entitlement) && req.user!.email) {
      entitlement = await syncUserEntitlementFromStripe(req.user!.uid, req.user!.email);
    }
    const isPremium = isSubscriptionActive(entitlement);

    const model = resolveAllowedModel(parsed.data.model);
    const isReasoningModel = /^o[134]/.test(model);

    if (!isPremium && isReasoningModel) {
      res.status(402).json({
        code: 'SUBSCRIPTION_REQUIRED',
        message: 'Advanced reasoning models require a Premium subscription. Switch to Fast or Standard to use your daily free tokens.',
      });
      return;
    }

    if (isPremium) {
      const quota = enforceMonthlyQuota(req.user!.uid, 'request');
      if (!quota.allowed) {
        res.status(429).json({ code: 'QUOTA_EXCEEDED', message: quota.message });
        return;
      }
    } else {
      const daily = serverStore.getDailyTokenUsage(req.user!.uid, false);
      if (daily.remainingTokens <= 0) {
        res.status(429).json({
          code: 'DAILY_LIMIT_EXCEEDED',
          message: "You've reached today's free AI limit.",
          dailyUsage: daily,
        });
        return;
      }
    }

    const openai = getOpenAIClient();
    if (!openai) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY in your environment secrets to enable live AI conversations.',
      });
      return;
    }

    const trimmed = trimContextMessages(parsed.data.messages);
    const mode = parsed.data.mode || 'chat';
    const systemSections = [CARL_SYSTEM_PROMPT];
    if (mode === 'coding') {
      systemSections.push(
        'You are in dedicated Coding Assistant mode. Write clean, production-grade code with fenced code blocks specifying the exact language. Include brief explanations, edge cases, and test suggestions when helpful. Never claim you executed or verified tests unless code actually ran in an external sandbox.',
      );
    } else if (mode === 'analysis') {
      systemSections.push(
        'You are in Data Analysis mode. Interpret spreadsheet statistics carefully, highlight trends and data-quality issues, and never invent numbers outside the attached dataset.',
      );
    }
    if (parsed.data.assistantInstructions?.trim()) {
      systemSections.push(`Custom Assistant Instructions:\n${parsed.data.assistantInstructions.trim()}`);
    }
    if (parsed.data.projectInstructions?.trim()) {
      systemSections.push(`Active Project Instructions:\n${parsed.data.projectInstructions.trim()}`);
    }
    if (parsed.data.projectFilesContext?.trim()) {
      systemSections.push(`Project Reference Files:\n${parsed.data.projectFilesContext.trim()}`);
    }
    if (parsed.data.customInstructions?.trim()) {
      systemSections.push(`User Personalization Preferences:\n${parsed.data.customInstructions.trim()}`);
    }
    if (!parsed.data.excludeFromMemory && parsed.data.memories && parsed.data.memories.length > 0) {
      systemSections.push(
        `Relevant User Memories (use naturally only when helpful):\n${parsed.data.memories.map((m) => `- ${m}`).join('\n')}`,
      );
    }
    const systemPrompt = systemSections.join('\n\n');

    const openAIMessages: Array<Record<string, unknown>> = [
      { role: isReasoningModel ? 'developer' : 'system', content: systemPrompt },
    ];

    let promptTextForEstimate = systemPrompt;

    for (const msg of trimmed) {
      promptTextForEstimate += msg.content;
      if (msg.role === 'user' && msg.attachments && msg.attachments.length > 0 && isPremium) {
        const parts: Array<Record<string, unknown>> = [];
        let combinedText = msg.content;
        for (const att of msg.attachments) {
          if (att.extractedText) {
            combinedText += `\n\n[Attached file: ${att.name}]\n${att.extractedText.slice(0, 20000)}`;
            promptTextForEstimate += att.extractedText;
          } else if (
            att.imageDataUrl &&
            /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(att.imageDataUrl)
          ) {
            parts.push({
              type: 'image_url',
              image_url: { url: att.imageDataUrl, detail: 'auto' },
            });
          }
        }
        parts.unshift({ type: 'text', text: combinedText });
        openAIMessages.push({ role: 'user', content: parts });
      } else {
        openAIMessages.push({ role: msg.role, content: msg.content });
      }
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const writeEvent = (event: string, data: Record<string, unknown>) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      writeEvent('meta', { model, mode });

      // Live Web Search via OpenAI Responses API with real URL citations
      if (mode === 'web') {
        const lastUserMessage = [...trimmed].reverse().find((m) => m.role === 'user');
        const transcriptInput = trimmed
          .slice(-8)
          .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
          .join('\n\n');
        writeEvent('tool', { name: 'web_search', result: 'Searching live web sources...' });
        const webResult = await runResponsesWithWebSearch({
          model: isReasoningModel ? OPENAI_CONFIG.chatModel : model,
          instructions: `${systemPrompt}\n\nSearch the web for accurate, up-to-date information. Never fabricate citations or URLs. Cite only verified sources returned by web search.`,
          input: transcriptInput || lastUserMessage?.content || '',
          signal: abortController.signal,
        });

        if (webResult.sources.length > 0) {
          writeEvent('sources', { sources: webResult.sources });
        }

        const chunkSize = 48;
        for (let i = 0; i < webResult.text.length; i += chunkSize) {
          if (abortController.signal.aborted) break;
          writeEvent('delta', { content: webResult.text.slice(i, i + chunkSize) });
        }

        serverStore.incrementUsage(req.user!.uid, {
          aiRequests: 1,
          textTokens: webResult.promptTokens + webResult.completionTokens,
          estimatedCostUsd: estimateTextCostUsd(model, webResult.promptTokens, webResult.completionTokens),
        });
        const dailyUsage = serverStore.incrementDailyTokenUsage(
          req.user!.uid,
          webResult.promptTokens,
          webResult.completionTokens,
          isPremium,
        );
        writeEvent('done', {
          model,
          promptTokens: webResult.promptTokens,
          completionTokens: webResult.completionTokens,
          dailyUsage,
          sources: webResult.sources,
        });
        res.end();
        return;
      }

      // Optional single tool-calling round for non-JSON standard models
      if (!isReasoningModel && parsed.data.responseFormat !== 'json') {
        const probe = await openai.chat.completions.create(
          {
            model,
            messages: openAIMessages as never,
            tools: CHAT_TOOLS,
            tool_choice: 'auto',
            stream: false,
          },
          { signal: abortController.signal },
        );

        const firstMsg = probe.choices[0]?.message;
        if (firstMsg?.tool_calls && firstMsg.tool_calls.length > 0) {
          openAIMessages.push(firstMsg as unknown as Record<string, unknown>);
          for (const tc of firstMsg.tool_calls) {
            if (tc.type === 'function') {
              const output = executeToolCall(tc.function.name, tc.function.arguments);
              writeEvent('tool', { name: tc.function.name, result: output });
              openAIMessages.push({
                role: 'tool',
                tool_call_id: tc.id,
                content: output,
              });
            }
          }
        } else if (firstMsg?.content) {
          const text = firstMsg.content;
          const chunkSize = 48;
          for (let i = 0; i < text.length; i += chunkSize) {
            if (abortController.signal.aborted) break;
            writeEvent('delta', { content: text.slice(i, i + chunkSize) });
          }
          const promptTokens = probe.usage?.prompt_tokens ?? estimateTokens(promptTextForEstimate);
          const completionTokens = probe.usage?.completion_tokens ?? estimateTokens(text);
          serverStore.incrementUsage(req.user!.uid, {
            aiRequests: 1,
            textTokens: promptTokens + completionTokens,
            estimatedCostUsd: estimateTextCostUsd(model, promptTokens, completionTokens),
          });
          const dailyUsage = serverStore.incrementDailyTokenUsage(
            req.user!.uid,
            promptTokens,
            completionTokens,
            isPremium,
          );
          writeEvent('done', {
            model,
            promptTokens,
            completionTokens,
            dailyUsage,
          });
          res.end();
          return;
        }
      }

      // Stream completion with real OpenAI usage tracking
      const stream = await openai.chat.completions.create(
        {
          model,
          messages: openAIMessages as never,
          stream: true,
          stream_options: { include_usage: true },
          ...(parsed.data.responseFormat === 'json'
            ? { response_format: { type: 'json_object' as const } }
            : {}),
        },
        { signal: abortController.signal },
      );

      let fullOutput = '';
      let actualPromptTokens = 0;
      let actualCompletionTokens = 0;

      for await (const part of stream) {
        const delta = part.choices[0]?.delta?.content || '';
        if (delta) {
          fullOutput += delta;
          writeEvent('delta', { content: delta });
        }
        if (part.usage) {
          actualPromptTokens = part.usage.prompt_tokens || actualPromptTokens;
          actualCompletionTokens = part.usage.completion_tokens || actualCompletionTokens;
        }
      }

      const promptTokens = actualPromptTokens || estimateTokens(promptTextForEstimate);
      const completionTokens = actualCompletionTokens || estimateTokens(fullOutput);
      serverStore.incrementUsage(req.user!.uid, {
        aiRequests: 1,
        textTokens: promptTokens + completionTokens,
        estimatedCostUsd: estimateTextCostUsd(model, promptTokens, completionTokens),
      });
      const dailyUsage = serverStore.incrementDailyTokenUsage(
        req.user!.uid,
        promptTokens,
        completionTokens,
        isPremium,
      );

      writeEvent('done', { model, promptTokens, completionTokens, dailyUsage });
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const msg = err instanceof Error ? err.message : 'OpenAI chat request failed.';
      serverStore.logError('/api/chat', 'OPENAI_CHAT_ERROR', msg);
      writeEvent('error', { code: 'OPENAI_CHAT_ERROR', message: msg });
      res.end();
    }
  },
);

// -----------------------------------------------------------------------------
// OpenAI Image Generation & Editing
// -----------------------------------------------------------------------------
const generateImageSchema = z.object({
  prompt: z.string().min(3).max(4000),
  size: z.enum(['1024x1024', '1536x1024', '1024x1536']).optional(),
  quality: z.enum(['low', 'medium', 'high', 'auto']).optional(),
});

apiRouter.post(
  '/images/generate',
  requireAuth,
  rateLimit,
  requireSubscription,
  async (req: Request, res: Response) => {
    const parsed = generateImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: 'INVALID_REQUEST', message: 'Please enter a prompt between 3 and 4,000 characters.' });
      return;
    }

    const quota = enforceMonthlyQuota(req.user!.uid, 'image');
    if (!quota.allowed) {
      res.status(429).json({ code: 'QUOTA_EXCEEDED', message: quota.message });
      return;
    }

    const openai = getOpenAIClient();
    if (!openai) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY in your environment secrets to generate images.',
      });
      return;
    }

    const size = parsed.data.size || '1024x1024';
    const quality = parsed.data.quality || 'medium';
    const model = OPENAI_CONFIG.imageModel;

    try {
      const response = await openai.images.generate({
        model,
        prompt: parsed.data.prompt,
        size,
        quality,
        n: 1,
      });

      const first = response.data?.[0];
      if (!first) {
        throw new Error('OpenAI returned no image data.');
      }

      let buffer: Buffer;
      if (first.b64_json) {
        buffer = Buffer.from(first.b64_json, 'base64');
      } else if (first.url && /^https:\/\//.test(first.url)) {
        const fetched = await fetch(first.url);
        if (!fetched.ok) throw new Error('Failed to retrieve generated image.');
        buffer = Buffer.from(await fetched.arrayBuffer());
      } else {
        throw new Error('Unexpected image response format from OpenAI.');
      }

      const imageId = `img_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const fileName = `${imageId}.png`;
      const mediaUrl = saveUserMediaFile(req.user!.uid, fileName, buffer);

      serverStore.incrementUsage(req.user!.uid, {
        generatedImages: 1,
        estimatedCostUsd: quality === 'high' ? 0.16 : quality === 'low' ? 0.015 : 0.045,
      });

      res.json({
        imageId,
        prompt: parsed.data.prompt,
        revisedPrompt: first.revised_prompt || parsed.data.prompt,
        model,
        size,
        quality,
        mode: 'generate',
        imageUrl: mediaUrl,
        previewDataUrl: `data:image/png;base64,${buffer.toString('base64')}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image generation failed.';
      serverStore.logError('/api/images/generate', 'OPENAI_IMAGE_ERROR', msg);
      res.status(502).json({ code: 'OPENAI_IMAGE_ERROR', message: msg });
    }
  },
);

apiRouter.post(
  '/images/edit',
  requireAuth,
  rateLimit,
  requireSubscription,
  upload.single('image'),
  async (req: Request, res: Response) => {
    const prompt = String(req.body?.prompt || '').trim();
    const size = String(req.body?.size || '1024x1024') as '1024x1024' | '1536x1024' | '1024x1536';
    if (prompt.length < 3 || prompt.length > 4000) {
      res.status(400).json({ code: 'INVALID_PROMPT', message: 'Please provide an edit prompt (3–4,000 characters).' });
      return;
    }
    if (!req.file || !/^image\/(png|jpeg|webp)$/.test(req.file.mimetype)) {
      res.status(400).json({ code: 'INVALID_IMAGE', message: 'Please upload a PNG, JPEG, or WebP reference image.' });
      return;
    }

    const quota = enforceMonthlyQuota(req.user!.uid, 'image');
    if (!quota.allowed) {
      res.status(429).json({ code: 'QUOTA_EXCEEDED', message: quota.message });
      return;
    }

    const openai = getOpenAIClient();
    if (!openai) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY in your environment secrets to edit images.',
      });
      return;
    }

    const model = OPENAI_CONFIG.imageModel;
    try {
      const file = await toFile(req.file.buffer, req.file.originalname || 'reference.png', {
        type: req.file.mimetype,
      });

      const response = await openai.images.edit({
        model,
        image: file,
        prompt,
        size: ['1024x1024', '1536x1024', '1024x1536'].includes(size) ? size : '1024x1024',
      });

      const first = response.data?.[0];
      if (!first?.b64_json) {
        throw new Error('OpenAI returned no edited image data.');
      }

      const buffer = Buffer.from(first.b64_json, 'base64');
      const imageId = `img_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const mediaUrl = saveUserMediaFile(req.user!.uid, `${imageId}.png`, buffer);

      serverStore.incrementUsage(req.user!.uid, {
        generatedImages: 1,
        estimatedCostUsd: 0.055,
      });

      res.json({
        imageId,
        prompt,
        revisedPrompt: first.revised_prompt || prompt,
        model,
        size,
        quality: 'medium',
        mode: 'edit',
        imageUrl: mediaUrl,
        previewDataUrl: `data:image/png;base64,${buffer.toString('base64')}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image editing failed.';
      serverStore.logError('/api/images/edit', 'OPENAI_IMAGE_EDIT_ERROR', msg);
      res.status(502).json({ code: 'OPENAI_IMAGE_EDIT_ERROR', message: msg });
    }
  },
);

// -----------------------------------------------------------------------------
// Voice & Audio (Transcription, Text-to-Speech, Realtime WebRTC Session)
// -----------------------------------------------------------------------------
apiRouter.post(
  '/audio/transcribe',
  requireAuth,
  rateLimit,
  requireSubscription,
  upload.single('audio'),
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ code: 'MISSING_AUDIO', message: 'No audio recording was uploaded.' });
      return;
    }

    const quota = enforceMonthlyQuota(req.user!.uid, 'audio');
    if (!quota.allowed) {
      res.status(429).json({ code: 'QUOTA_EXCEEDED', message: quota.message });
      return;
    }

    const openai = getOpenAIClient();
    if (!openai) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY to enable speech transcription.',
      });
      return;
    }

    try {
      const mimeType = req.file.mimetype || 'audio/webm';
      const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('wav') ? 'wav' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      const file = await toFile(req.file.buffer, `recording.${ext}`, { type: mimeType });

      const result = await openai.audio.transcriptions.create({
        file,
        model: OPENAI_CONFIG.transcribeModel,
      });

      const approxSeconds = Math.max(2, Math.round(req.file.size / 8000));
      serverStore.incrementUsage(req.user!.uid, {
        audioSeconds: approxSeconds,
        estimatedCostUsd: (approxSeconds / 60) * 0.003,
      });

      res.json({
        text: result.text || '',
        model: OPENAI_CONFIG.transcribeModel,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transcription failed.';
      serverStore.logError('/api/audio/transcribe', 'OPENAI_TRANSCRIBE_ERROR', msg);
      res.status(502).json({ code: 'OPENAI_TRANSCRIBE_ERROR', message: msg });
    }
  },
);

const speechSchema = z.object({
  text: z.string().min(1).max(4096),
  voice: z.enum(ALLOWED_TTS_VOICES).optional(),
});

apiRouter.post(
  '/audio/speech',
  requireAuth,
  rateLimit,
  requireSubscription,
  async (req: Request, res: Response) => {
    const parsed = speechSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: 'INVALID_REQUEST', message: 'Provide text (up to 4,096 chars) and a valid voice.' });
      return;
    }

    const quota = enforceMonthlyQuota(req.user!.uid, 'audio');
    if (!quota.allowed) {
      res.status(429).json({ code: 'QUOTA_EXCEEDED', message: quota.message });
      return;
    }

    const openai = getOpenAIClient();
    if (!openai) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY to enable text-to-speech.',
      });
      return;
    }

    const voice = parsed.data.voice || (OPENAI_CONFIG.ttsDefaultVoice as typeof ALLOWED_TTS_VOICES[number]);
    try {
      const audioRes = await openai.audio.speech.create({
        model: OPENAI_CONFIG.ttsModel,
        voice,
        input: parsed.data.text,
        response_format: 'mp3',
      });

      const buffer = Buffer.from(await audioRes.arrayBuffer());
      const approxSeconds = Math.max(2, Math.round(parsed.data.text.length / 15));
      serverStore.incrementUsage(req.user!.uid, {
        audioSeconds: approxSeconds,
        estimatedCostUsd: (approxSeconds / 60) * 0.015,
      });

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Speech synthesis failed.';
      serverStore.logError('/api/audio/speech', 'OPENAI_TTS_ERROR', msg);
      res.status(502).json({ code: 'OPENAI_TTS_ERROR', message: msg });
    }
  },
);

const voiceSessionSchema = z.object({
  voice: z.enum(ALLOWED_TTS_VOICES).optional(),
  instructions: z.string().max(1500).optional(),
});

apiRouter.post(
  '/voice/session',
  requireAuth,
  rateLimit,
  requireSubscription,
  async (req: Request, res: Response) => {
    const parsed = voiceSessionSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ code: 'INVALID_REQUEST', message: 'Invalid realtime session configuration.' });
      return;
    }

    const quota = enforceMonthlyQuota(req.user!.uid, 'audio');
    if (!quota.allowed) {
      res.status(429).json({ code: 'QUOTA_EXCEEDED', message: quota.message });
      return;
    }

    if (!OPENAI_CONFIG.isConfigured) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY to start a real-time WebRTC voice session.',
      });
      return;
    }

    const voice = parsed.data.voice || OPENAI_CONFIG.ttsDefaultVoice;
    try {
      const response = await fetch('https://api.openai.com/v1/realtime/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${OPENAI_CONFIG.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: OPENAI_CONFIG.realtimeModel,
          voice,
          instructions:
            parsed.data.instructions ||
            'You are CARL GPT, a warm, concise, and intelligent real-time voice assistant. Keep spoken replies natural and direct.',
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OpenAI Realtime returned ${response.status}: ${errorText.slice(0, 240)}`);
      }

      const data = (await response.json()) as {
        id?: string;
        model?: string;
        client_secret?: { value?: string; expires_at?: number };
      };

      serverStore.incrementUsage(req.user!.uid, {
        audioSeconds: 30,
        estimatedCostUsd: 0.03,
      });

      res.json({
        sessionId: data.id,
        model: data.model || OPENAI_CONFIG.realtimeModel,
        clientSecret: data.client_secret?.value,
        expiresAt: data.client_secret?.expires_at,
        voice,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start real-time voice session.';
      serverStore.logError('/api/voice/session', 'REALTIME_SESSION_ERROR', msg);
      res.status(502).json({ code: 'REALTIME_SESSION_ERROR', message: msg });
    }
  },
);

// -----------------------------------------------------------------------------
// Document & Image Upload Processing (PDF, DOCX, TXT, CSV, Images)
// -----------------------------------------------------------------------------
apiRouter.post(
  '/files/upload',
  requireAuth,
  rateLimit,
  upload.single('file'),
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ code: 'MISSING_FILE', message: 'Please attach a file.' });
      return;
    }

    const mimeType = req.file.mimetype;
    const originalName = req.file.originalname.replace(/[^a-zA-Z0-9._\- ]/g, '_').slice(0, 180);

    if (!ALLOWED_DOC_MIMES.has(mimeType)) {
      res.status(400).json({
        code: 'UNSUPPORTED_FILE_TYPE',
        message: 'Supported formats: PDF, DOCX, XLSX, XLS, TXT, CSV, PNG, JPEG, WebP, and GIF.',
      });
      return;
    }

    const quota = enforceMonthlyQuota(req.user!.uid, 'file');
    if (!quota.allowed) {
      res.status(429).json({ code: 'QUOTA_EXCEEDED', message: quota.message });
      return;
    }

    try {
      const uploadId = `upl_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      let extractedText = '';
      let imageDataUrl: string | undefined;

      if (mimeType === 'text/plain' || mimeType === 'text/csv') {
        extractedText = req.file.buffer.toString('utf8').slice(0, 40000);
      } else if (
        mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        mimeType === 'application/vnd.ms-excel'
      ) {
        extractedText = extractSpreadsheetPreviewText(req.file.buffer);
      } else if (mimeType === 'application/pdf') {
        const pdf = await getDocumentProxy(new Uint8Array(req.file.buffer));
        const { text } = await extractText(pdf, { mergePages: true });
        extractedText = String(text || '').slice(0, 40000);
      } else if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const parsedDoc = await mammoth.extractRawText({ buffer: req.file.buffer });
        extractedText = (parsedDoc.value || '').slice(0, 40000);
      } else if (mimeType.startsWith('image/')) {
        if (req.file.size > 6 * 1024 * 1024) {
          res.status(400).json({
            code: 'IMAGE_TOO_LARGE',
            message: 'Inline image attachments must be under 6 MB.',
          });
          return;
        }
        imageDataUrl = `data:${mimeType};base64,${req.file.buffer.toString('base64')}`;
      }

      const ext = originalName.includes('.') ? originalName.split('.').pop() || 'bin' : 'bin';
      const storedUrl = saveUserMediaFile(req.user!.uid, `${uploadId}.${ext}`, req.file.buffer);

      serverStore.incrementUsage(req.user!.uid, {
        filesProcessed: 1,
        estimatedCostUsd: 0.001,
      });

      res.json({
        uploadId,
        fileName: originalName,
        mimeType,
        sizeBytes: req.file.size,
        downloadUrl: storedUrl,
        extractedText,
        extractedTextPreview: extractedText.slice(0, 600),
        imageDataUrl,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process uploaded file.';
      serverStore.logError('/api/files/upload', 'FILE_PROCESS_ERROR', msg);
      res.status(500).json({ code: 'FILE_PROCESS_ERROR', message: msg });
    }
  },
);

// -----------------------------------------------------------------------------
// Protected Admin Endpoints (RBAC: verified email in ADMIN_EMAILS)
// -----------------------------------------------------------------------------
apiRouter.get('/admin/overview', requireAuth, requireAdmin, (_req: Request, res: Response) => {
  res.json({
    ...serverStore.getAdminOverview(),
    health: {
      openaiConfigured: OPENAI_CONFIG.isConfigured,
      stripeConfigured: STRIPE_CONFIG.isConfigured,
      stripeWebhookConfigured: STRIPE_CONFIG.webhookConfigured,
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
    },
  });
});

const adminConfigSchema = z.object({
  limits: z
    .object({
      monthlyRequests: z.number().int().min(10).max(1000000).optional(),
      monthlyTokens: z.number().int().min(10000).max(500000000).optional(),
      monthlyImages: z.number().int().min(1).max(100000).optional(),
      monthlyAudioSeconds: z.number().int().min(60).max(1000000).optional(),
      monthlyFiles: z.number().int().min(1).max(100000).optional(),
      requestsPerMinute: z.number().int().min(5).max(1000).optional(),
    })
    .optional(),
  models: z
    .array(
      z.object({
        id: z.string().min(2).max(80),
        label: z.string().min(1).max(40),
        tier: z.enum(['fast', 'standard', 'reasoning']),
        description: z.string().max(200),
        enabled: z.boolean(),
      }),
    )
    .min(1)
    .max(12)
    .optional(),
});

apiRouter.post('/admin/config', requireAuth, requireAdmin, (req: Request, res: Response) => {
  const parsed = adminConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ code: 'INVALID_CONFIG', message: 'Invalid admin configuration payload.' });
    return;
  }

  const limits = parsed.data.limits ? serverStore.setLimits(parsed.data.limits) : serverStore.getLimits();
  const models = parsed.data.models ? serverStore.setModels(parsed.data.models) : serverStore.getModels();
  res.json({ limits, models });
});
