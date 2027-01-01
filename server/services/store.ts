import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  DEFAULT_USAGE_LIMITS,
  FREE_TIER_CONFIG,
  GUEST_CONFIG,
  OPENAI_CONFIG,
  SESSION_SIGNING_SECRET,
} from '../config/env.ts';

export type PlanType = 'none' | 'monthly' | 'annual';
export type SubscriptionStatus =
  | 'inactive'
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'unpaid';

export interface SubscriptionEntitlement {
  userId: string;
  email: string;
  plan: PlanType;
  status: SubscriptionStatus;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  updatedAt: string;
  signature: string;
}

export interface UsageBucket {
  userId: string;
  periodKey: string;
  textTokens: number;
  aiRequests: number;
  generatedImages: number;
  audioSeconds: number;
  filesProcessed: number;
  researchJobs: number;
  dataAnalyses: number;
  artifactsCreated: number;
  agentSteps: number;
  estimatedCostUsd: number;
  updatedAt: string;
}

export interface WebSource {
  title: string;
  url: string;
  siteName?: string;
  date?: string;
  snippet?: string;
}

export interface ResearchStep {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  detail?: string;
}

export interface ResearchJobRecord {
  jobId: string;
  userId: string;
  query: string;
  depth: 'quick' | 'standard' | 'deep';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'canceled';
  progressPct: number;
  steps: ResearchStep[];
  reportMarkdown: string;
  sources: WebSource[];
  error?: string;
  projectId?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface ScheduledTaskRecord {
  taskId: string;
  userId: string;
  title: string;
  prompt: string;
  schedule: 'once' | 'daily' | 'weekly' | 'hourly';
  timezone: string;
  nextRunAt: string;
  lastRunAt?: string;
  lastResult?: string;
  status: 'active' | 'paused' | 'completed';
  runCount: number;
  notifyEmail?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SharedLinkRecord {
  shareId: string;
  token: string;
  userId: string;
  resourceType: 'conversation' | 'artifact' | 'research';
  resourceId: string;
  title: string;
  visibility: 'public' | 'private';
  revoked: boolean;
  snapshot: {
    messages?: Array<{ role: string; content: string; createdAt?: string; sources?: WebSource[] }>;
    markdown?: string;
    sources?: WebSource[];
    format?: string;
    downloadUrl?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ArtifactRecord {
  artifactId: string;
  userId: string;
  title: string;
  format: 'pdf' | 'docx' | 'xlsx' | 'csv' | 'pptx' | 'txt' | 'md';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  downloadUrl: string;
  previewText: string;
  conversationId?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  action: string;
  target?: string;
  detail?: string;
  timestamp: string;
}

export interface DailyTokenUsage {
  userId: string;
  dateKey: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  dailyAllowance: number;
  remainingTokens: number;
  resetAt: string;
  plan: 'free' | 'monthly' | 'annual';
  updatedAt: string;
}

export interface GuestMessageRecord {
  messageId: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  createdAt: string;
}

export interface GuestSessionRecord {
  sessionId: string;
  promptCount: number;
  maxPrompts: number;
  ipHash: string;
  status: 'active' | 'exhausted' | 'migrated' | 'expired';
  title: string;
  messages: GuestMessageRecord[];
  migratedToUserId: string | null;
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
}

export interface IpGuestDailyRecord {
  ipHash: string;
  dateKey: string;
  promptCount: number;
  updatedAt: string;
}

export interface UserSummary {
  userId: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface ServiceErrorLog {
  id: string;
  route: string;
  code: string;
  message: string;
  timestamp: string;
}

export interface ModelConfigItem {
  id: string;
  label: string;
  tier: 'fast' | 'standard' | 'reasoning';
  description: string;
  enabled: boolean;
}

export interface UsageLimitsConfig {
  monthlyRequests: number;
  monthlyTokens: number;
  monthlyImages: number;
  monthlyAudioSeconds: number;
  monthlyFiles: number;
  requestsPerMinute: number;
}

interface PersistedState {
  entitlements: Record<string, SubscriptionEntitlement>;
  usage: Record<string, UsageBucket>;
  dailyUsage: Record<string, DailyTokenUsage>;
  guestSessions: Record<string, GuestSessionRecord>;
  guestIpDaily: Record<string, IpGuestDailyRecord>;
  users: Record<string, UserSummary>;
  stripeCustomerToUid: Record<string, string>;
  researchJobs: Record<string, ResearchJobRecord>;
  scheduledTasks: Record<string, ScheduledTaskRecord>;
  sharedLinks: Record<string, SharedLinkRecord>;
  artifacts: Record<string, ArtifactRecord>;
  auditLogs: AuditLogEntry[];
  errors: ServiceErrorLog[];
  limits: UsageLimitsConfig;
  models: ModelConfigItem[];
  webhookEventsSeen: string[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
export const MEDIA_DIR = path.resolve(DATA_DIR, 'media');
const STATE_FILE = path.resolve(DATA_DIR, 'carl-gpt-state.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

function defaultModels(): ModelConfigItem[] {
  return [
    {
      id: OPENAI_CONFIG.fastModel,
      label: 'Fast',
      tier: 'fast',
      description: 'Quick everyday answers, summaries, and translations.',
      enabled: true,
    },
    {
      id: OPENAI_CONFIG.chatModel,
      label: 'Standard',
      tier: 'standard',
      description: 'Balanced writing, code generation, vision, and tool calling.',
      enabled: true,
    },
    {
      id: OPENAI_CONFIG.reasoningModel,
      label: 'Reasoning',
      tier: 'reasoning',
      description: 'Multi-step mathematics, architecture, and deep problem solving.',
      enabled: true,
    },
  ];
}

function defaultState(): PersistedState {
  return {
    entitlements: {},
    usage: {},
    dailyUsage: {},
    guestSessions: {},
    guestIpDaily: {},
    users: {},
    stripeCustomerToUid: {},
    researchJobs: {},
    scheduledTasks: {},
    sharedLinks: {},
    artifacts: {},
    auditLogs: [],
    errors: [],
    limits: { ...DEFAULT_USAGE_LIMITS },
    models: defaultModels(),
    webhookEventsSeen: [],
  };
}

let stateCache: PersistedState | null = null;

function loadState(): PersistedState {
  if (stateCache) return stateCache;
  ensureDirs();
  if (fs.existsSync(STATE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as Partial<PersistedState>;
      const base = defaultState();
      stateCache = {
        ...base,
        ...parsed,
        dailyUsage: parsed.dailyUsage && typeof parsed.dailyUsage === 'object' ? parsed.dailyUsage : {},
        guestSessions: parsed.guestSessions && typeof parsed.guestSessions === 'object' ? parsed.guestSessions : {},
        guestIpDaily: parsed.guestIpDaily && typeof parsed.guestIpDaily === 'object' ? parsed.guestIpDaily : {},
        researchJobs: parsed.researchJobs && typeof parsed.researchJobs === 'object' ? parsed.researchJobs : {},
        scheduledTasks: parsed.scheduledTasks && typeof parsed.scheduledTasks === 'object' ? parsed.scheduledTasks : {},
        sharedLinks: parsed.sharedLinks && typeof parsed.sharedLinks === 'object' ? parsed.sharedLinks : {},
        artifacts: parsed.artifacts && typeof parsed.artifacts === 'object' ? parsed.artifacts : {},
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, 300) : [],
        limits: { ...base.limits, ...(parsed.limits || {}) },
        models: Array.isArray(parsed.models) && parsed.models.length > 0 ? parsed.models : base.models,
        errors: Array.isArray(parsed.errors) ? parsed.errors.slice(0, 100) : [],
        webhookEventsSeen: Array.isArray(parsed.webhookEventsSeen) ? parsed.webhookEventsSeen.slice(-200) : [],
      };
      return stateCache;
    } catch {
      stateCache = defaultState();
      return stateCache;
    }
  }
  stateCache = defaultState();
  return stateCache;
}

function persistState(): void {
  if (!stateCache) return;
  ensureDirs();
  const tempPath = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(stateCache, null, 2), 'utf8');
  fs.renameSync(tempPath, STATE_FILE);
}

function signEntitlement(payload: Omit<SubscriptionEntitlement, 'signature'>): string {
  const canonical = JSON.stringify({
    userId: payload.userId,
    plan: payload.plan,
    status: payload.status,
    stripeSubscriptionId: payload.stripeSubscriptionId,
    currentPeriodEnd: payload.currentPeriodEnd,
  });
  return crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(canonical).digest('hex');
}

export function hashClientIp(ip: string): string {
  return crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(ip || 'unknown')
    .digest('hex')
    .slice(0, 24);
}

export function signGuestSessionToken(sessionId: string): string {
  const mac = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(`guest:${sessionId}`)
    .digest('hex');
  return `${sessionId}.${mac}`;
}

export function verifyGuestSessionToken(token: string | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!/^gs_[a-f0-9]{32}$/.test(sessionId) || !/^[a-f0-9]{64}$/.test(sig)) return null;
  const expected = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(`guest:${sessionId}`)
    .digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return sessionId;
}

export function getPeriodKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getUtcDateKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNextMidnightUtcIso(date = new Date()): string {
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0, 0));
  return next.toISOString();
}

export function isSubscriptionActive(ent: SubscriptionEntitlement | null): boolean {
  if (!ent) return false;
  if (ent.status !== 'active' && ent.status !== 'trialing') return false;
  if (ent.currentPeriodEnd) {
    const expiry = Date.parse(ent.currentPeriodEnd);
    if (!Number.isNaN(expiry) && expiry < Date.now()) {
      return false;
    }
  }
  return true;
}

function pruneExpiredGuests(state: PersistedState): void {
  const now = Date.now();
  const sessionEntries = Object.entries(state.guestSessions);
  for (const [id, rec] of sessionEntries) {
    const exp = Date.parse(rec.expiresAt);
    if (!Number.isNaN(exp) && exp < now - 24 * 60 * 60 * 1000) {
      delete state.guestSessions[id];
    }
  }
  const todayKey = getUtcDateKey();
  for (const [key, rec] of Object.entries(state.guestIpDaily)) {
    if (rec.dateKey !== todayKey) {
      delete state.guestIpDaily[key];
    }
  }
}

export const serverStore = {
  getEntitlement(userId: string): SubscriptionEntitlement {
    const state = loadState();
    const existing = state.entitlements[userId];
    if (existing) return existing;
    const emptyBase: Omit<SubscriptionEntitlement, 'signature'> = {
      userId,
      email: state.users[userId]?.email || '',
      plan: 'none',
      status: 'inactive',
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      updatedAt: new Date().toISOString(),
    };
    return { ...emptyBase, signature: signEntitlement(emptyBase) };
  },

  setEntitlement(input: Omit<SubscriptionEntitlement, 'signature' | 'updatedAt'>): SubscriptionEntitlement {
    const state = loadState();
    const base: Omit<SubscriptionEntitlement, 'signature'> = {
      ...input,
      updatedAt: new Date().toISOString(),
    };
    const record: SubscriptionEntitlement = {
      ...base,
      signature: signEntitlement(base),
    };
    state.entitlements[input.userId] = record;
    if (input.stripeCustomerId) {
      state.stripeCustomerToUid[input.stripeCustomerId] = input.userId;
    }
    persistState();
    return record;
  },

  getUidByStripeCustomer(customerId: string): string | null {
    const state = loadState();
    return state.stripeCustomerToUid[customerId] || null;
  },

  hasSeenWebhookEvent(eventId: string): boolean {
    const state = loadState();
    return state.webhookEventsSeen.includes(eventId);
  },

  markWebhookEventSeen(eventId: string): void {
    const state = loadState();
    state.webhookEventsSeen.push(eventId);
    if (state.webhookEventsSeen.length > 500) {
      state.webhookEventsSeen = state.webhookEventsSeen.slice(-500);
    }
    persistState();
  },

  upsertUserSummary(user: {
    userId: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
  }): UserSummary {
    const state = loadState();
    const now = new Date().toISOString();
    const existing = state.users[user.userId];
    const updated: UserSummary = {
      userId: user.userId,
      email: user.email,
      displayName: user.displayName || existing?.displayName || 'User',
      emailVerified: user.emailVerified,
      createdAt: existing?.createdAt || now,
      lastSeenAt: now,
    };
    state.users[user.userId] = updated;
    persistState();
    return updated;
  },

  getUsage(userId: string, periodKey = getPeriodKey()): UsageBucket {
    const state = loadState();
    const key = `${userId}:${periodKey}`;
    const existing = state.usage[key];
    return {
      userId,
      periodKey,
      textTokens: existing?.textTokens || 0,
      aiRequests: existing?.aiRequests || 0,
      generatedImages: existing?.generatedImages || 0,
      audioSeconds: existing?.audioSeconds || 0,
      filesProcessed: existing?.filesProcessed || 0,
      researchJobs: existing?.researchJobs || 0,
      dataAnalyses: existing?.dataAnalyses || 0,
      artifactsCreated: existing?.artifactsCreated || 0,
      agentSteps: existing?.agentSteps || 0,
      estimatedCostUsd: existing?.estimatedCostUsd || 0,
      updatedAt: existing?.updatedAt || new Date().toISOString(),
    };
  },

  incrementUsage(
    userId: string,
    delta: {
      textTokens?: number;
      aiRequests?: number;
      generatedImages?: number;
      audioSeconds?: number;
      filesProcessed?: number;
      researchJobs?: number;
      dataAnalyses?: number;
      artifactsCreated?: number;
      agentSteps?: number;
      estimatedCostUsd?: number;
    },
  ): UsageBucket {
    const state = loadState();
    const periodKey = getPeriodKey();
    const key = `${userId}:${periodKey}`;
    const current = this.getUsage(userId, periodKey);
    const updated: UsageBucket = {
      ...current,
      textTokens: current.textTokens + (delta.textTokens || 0),
      aiRequests: current.aiRequests + (delta.aiRequests || 0),
      generatedImages: current.generatedImages + (delta.generatedImages || 0),
      audioSeconds: current.audioSeconds + (delta.audioSeconds || 0),
      filesProcessed: current.filesProcessed + (delta.filesProcessed || 0),
      researchJobs: current.researchJobs + (delta.researchJobs || 0),
      dataAnalyses: current.dataAnalyses + (delta.dataAnalyses || 0),
      artifactsCreated: current.artifactsCreated + (delta.artifactsCreated || 0),
      agentSteps: current.agentSteps + (delta.agentSteps || 0),
      estimatedCostUsd: Number((current.estimatedCostUsd + (delta.estimatedCostUsd || 0)).toFixed(6)),
      updatedAt: new Date().toISOString(),
    };
    state.usage[key] = updated;
    persistState();
    return updated;
  },

  // ---------------------------------------------------------------------------
  // Daily Free Token Accounting (resets automatically at midnight UTC)
  // ---------------------------------------------------------------------------
  getDailyTokenUsage(userId: string, isPremium = false): DailyTokenUsage {
    const state = loadState();
    const dateKey = getUtcDateKey();
    const ent = this.getEntitlement(userId);
    const plan: 'free' | 'monthly' | 'annual' =
      isPremium && (ent.plan === 'monthly' || ent.plan === 'annual') ? ent.plan : 'free';
    const dailyAllowance =
      plan === 'free'
        ? FREE_TIER_CONFIG.dailyTokenAllowance
        : Math.max(FREE_TIER_CONFIG.dailyTokenAllowance, Math.floor(this.getLimits().monthlyTokens / 10));

    const key = `${userId}:${dateKey}`;
    const existing = state.dailyUsage[key];
    const promptTokens = existing?.promptTokens || 0;
    const completionTokens = existing?.completionTokens || 0;
    const totalTokens = existing?.totalTokens || promptTokens + completionTokens;
    const remainingTokens = Math.max(0, dailyAllowance - totalTokens);

    return {
      userId,
      dateKey,
      promptTokens,
      completionTokens,
      totalTokens,
      dailyAllowance,
      remainingTokens,
      resetAt: getNextMidnightUtcIso(),
      plan,
      updatedAt: existing?.updatedAt || new Date().toISOString(),
    };
  },

  incrementDailyTokenUsage(
    userId: string,
    promptTokensDelta: number,
    completionTokensDelta: number,
    isPremium = false,
  ): DailyTokenUsage {
    const state = loadState();
    const current = this.getDailyTokenUsage(userId, isPremium);
    const promptTokens = current.promptTokens + Math.max(0, Math.round(promptTokensDelta));
    const completionTokens = current.completionTokens + Math.max(0, Math.round(completionTokensDelta));
    const totalTokens = promptTokens + completionTokens;
    const remainingTokens = Math.max(0, current.dailyAllowance - totalTokens);
    const updated: DailyTokenUsage = {
      ...current,
      promptTokens,
      completionTokens,
      totalTokens,
      remainingTokens,
      updatedAt: new Date().toISOString(),
    };
    state.dailyUsage[`${userId}:${current.dateKey}`] = updated;
    persistState();
    return updated;
  },

  // ---------------------------------------------------------------------------
  // Guest Sessions & IP Abuse Protection
  // ---------------------------------------------------------------------------
  getOrCreateGuestSession(existingSessionId: string | null, clientIp: string): {
    session: GuestSessionRecord;
    isNew: boolean;
  } {
    const state = loadState();
    pruneExpiredGuests(state);
    const now = Date.now();
    const ipHash = hashClientIp(clientIp);

    if (existingSessionId && state.guestSessions[existingSessionId]) {
      const rec = state.guestSessions[existingSessionId];
      if (Date.parse(rec.expiresAt) > now && rec.status !== 'migrated') {
        return { session: rec, isNew: false };
      }
      if (rec.status === 'migrated') {
        // Issue a fresh session only after prior conversation was migrated cleanly
        return this.createGuestSession(ipHash);
      }
      rec.status = 'expired';
      persistState();
    }

    return this.createGuestSession(ipHash);
  },

  createGuestSession(ipHash: string): { session: GuestSessionRecord; isNew: boolean } {
    const state = loadState();
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + GUEST_CONFIG.sessionTtlMs).toISOString();
    const sessionId = `gs_${crypto.randomBytes(16).toString('hex')}`;
    const record: GuestSessionRecord = {
      sessionId,
      promptCount: 0,
      maxPrompts: GUEST_CONFIG.maxPrompts,
      ipHash,
      status: 'active',
      title: 'New Chat',
      messages: [],
      migratedToUserId: null,
      createdAt: nowIso,
      expiresAt: expiresIso,
      updatedAt: nowIso,
    };
    state.guestSessions[sessionId] = record;
    persistState();
    return { session: record, isNew: true };
  },

  getGuestSession(sessionId: string): GuestSessionRecord | null {
    const state = loadState();
    return state.guestSessions[sessionId] || null;
  },

  getGuestIpDailyCount(clientIp: string): number {
    const state = loadState();
    const ipHash = hashClientIp(clientIp);
    const dateKey = getUtcDateKey();
    const rec = state.guestIpDaily[`${ipHash}:${dateKey}`];
    return rec?.promptCount || 0;
  },

  recordSuccessfulGuestExchange(params: {
    sessionId: string;
    clientIp: string;
    userContent: string;
    assistantContent: string;
    model: string;
  }): GuestSessionRecord {
    const state = loadState();
    const rec = state.guestSessions[params.sessionId];
    if (!rec) {
      throw new Error('Guest session not found');
    }
    const nowIso = new Date().toISOString();
    const cleanUser = params.userContent.slice(0, 50000);
    const cleanAssistant = params.assistantContent.slice(0, 50000);

    if (rec.messages.length === 0) {
      rec.title = cleanUser.trim().slice(0, 64) || 'New Chat';
    }

    rec.messages.push(
      {
        messageId: `gmsg_${crypto.randomBytes(8).toString('hex')}`,
        role: 'user',
        content: cleanUser,
        createdAt: nowIso,
      },
      {
        messageId: `gmsg_${crypto.randomBytes(8).toString('hex')}`,
        role: 'assistant',
        content: cleanAssistant,
        model: params.model,
        createdAt: new Date(Date.now() + 1).toISOString(),
      },
    );

    rec.promptCount = Math.min(rec.maxPrompts, rec.promptCount + 1);
    rec.status = rec.promptCount >= rec.maxPrompts ? 'exhausted' : 'active';
    rec.updatedAt = nowIso;

    // Also update IP daily bucket to prevent unlimited cookie-clearing resets
    const ipHash = hashClientIp(params.clientIp);
    const dateKey = getUtcDateKey();
    const ipKey = `${ipHash}:${dateKey}`;
    state.guestIpDaily[ipKey] = {
      ipHash,
      dateKey,
      promptCount: (state.guestIpDaily[ipKey]?.promptCount || 0) + 1,
      updatedAt: nowIso,
    };

    persistState();
    return rec;
  },

  resetGuestSessionMessagesForDisplay(sessionId: string): void {
    const state = loadState();
    const rec = state.guestSessions[sessionId];
    if (!rec || rec.status === 'migrated') return;
    // Note: Do NOT reset promptCount! Only allow starting a clean thread visually.
    // Prompt allowance stays strictly enforced server-side.
    rec.updatedAt = new Date().toISOString();
    persistState();
  },

  claimGuestSessionForMigration(sessionId: string, userId: string): GuestSessionRecord | null {
    const state = loadState();
    const rec = state.guestSessions[sessionId];
    if (!rec) return null;
    if (rec.status === 'migrated') {
      // Prevent cross-user takeover or duplicate migration
      return null;
    }
    if (rec.messages.length === 0) {
      rec.status = 'migrated';
      rec.migratedToUserId = userId;
      rec.updatedAt = new Date().toISOString();
      persistState();
      return null;
    }
    const snapshot: GuestSessionRecord = {
      ...rec,
      messages: rec.messages.map((m) => ({ ...m })),
    };
    rec.status = 'migrated';
    rec.migratedToUserId = userId;
    rec.updatedAt = new Date().toISOString();
    persistState();
    return snapshot;
  },

  getLimits(): UsageLimitsConfig {
    return { ...loadState().limits };
  },

  setLimits(next: Partial<UsageLimitsConfig>): UsageLimitsConfig {
    const state = loadState();
    state.limits = { ...state.limits, ...next };
    persistState();
    return { ...state.limits };
  },

  getModels(): ModelConfigItem[] {
    return loadState().models.map((m) => ({ ...m }));
  },

  setModels(models: ModelConfigItem[]): ModelConfigItem[] {
    const state = loadState();
    state.models = models.map((m) => ({ ...m }));
    persistState();
    return this.getModels();
  },

  logError(route: string, code: string, message: string): void {
    const state = loadState();
    state.errors.unshift({
      id: crypto.randomUUID(),
      route,
      code,
      message: message.slice(0, 320),
      timestamp: new Date().toISOString(),
    });
    if (state.errors.length > 100) {
      state.errors = state.errors.slice(0, 100);
    }
    persistState();
  },

  logAudit(userId: string, action: string, target?: string, detail?: string): void {
    const state = loadState();
    state.auditLogs.unshift({
      id: crypto.randomUUID(),
      userId,
      action: action.slice(0, 80),
      target: target?.slice(0, 128),
      detail: detail?.slice(0, 280),
      timestamp: new Date().toISOString(),
    });
    if (state.auditLogs.length > 300) {
      state.auditLogs = state.auditLogs.slice(0, 300);
    }
    persistState();
  },

  // ---------------------------------------------------------------------------
  // Deep Research Jobs
  // ---------------------------------------------------------------------------
  createResearchJob(input: {
    userId: string;
    query: string;
    depth: 'quick' | 'standard' | 'deep';
    projectId?: string;
    steps: ResearchStep[];
  }): ResearchJobRecord {
    const state = loadState();
    const now = new Date().toISOString();
    const jobId = `res_${crypto.randomBytes(10).toString('hex')}`;
    const record: ResearchJobRecord = {
      jobId,
      userId: input.userId,
      query: input.query.slice(0, 2000),
      depth: input.depth,
      status: 'queued',
      progressPct: 5,
      steps: input.steps,
      reportMarkdown: '',
      sources: [],
      projectId: input.projectId,
      createdAt: now,
      updatedAt: now,
    };
    state.researchJobs[jobId] = record;
    persistState();
    return record;
  },

  getResearchJob(jobId: string): ResearchJobRecord | null {
    return loadState().researchJobs[jobId] || null;
  },

  listResearchJobs(userId: string): ResearchJobRecord[] {
    return Object.values(loadState().researchJobs)
      .filter((j) => j.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);
  },

  updateResearchJob(jobId: string, patch: Partial<ResearchJobRecord>): ResearchJobRecord | null {
    const state = loadState();
    const rec = state.researchJobs[jobId];
    if (!rec) return null;
    Object.assign(rec, patch, { updatedAt: new Date().toISOString() });
    persistState();
    return rec;
  },

  // ---------------------------------------------------------------------------
  // Scheduled Tasks
  // ---------------------------------------------------------------------------
  createTask(input: {
    userId: string;
    title: string;
    prompt: string;
    schedule: 'once' | 'daily' | 'weekly' | 'hourly';
    timezone: string;
    nextRunAt: string;
    notifyEmail?: boolean;
  }): ScheduledTaskRecord {
    const state = loadState();
    const now = new Date().toISOString();
    const taskId = `tsk_${crypto.randomBytes(10).toString('hex')}`;
    const record: ScheduledTaskRecord = {
      taskId,
      userId: input.userId,
      title: input.title.slice(0, 120),
      prompt: input.prompt.slice(0, 4000),
      schedule: input.schedule,
      timezone: input.timezone.slice(0, 64),
      nextRunAt: input.nextRunAt,
      status: 'active',
      runCount: 0,
      notifyEmail: Boolean(input.notifyEmail),
      createdAt: now,
      updatedAt: now,
    };
    state.scheduledTasks[taskId] = record;
    persistState();
    return record;
  },

  listTasks(userId: string): ScheduledTaskRecord[] {
    return Object.values(loadState().scheduledTasks)
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getTask(taskId: string): ScheduledTaskRecord | null {
    return loadState().scheduledTasks[taskId] || null;
  },

  getDueTasks(nowMs = Date.now()): ScheduledTaskRecord[] {
    return Object.values(loadState().scheduledTasks).filter(
      (t) => t.status === 'active' && Date.parse(t.nextRunAt) <= nowMs,
    );
  },

  updateTask(taskId: string, patch: Partial<ScheduledTaskRecord>): ScheduledTaskRecord | null {
    const state = loadState();
    const rec = state.scheduledTasks[taskId];
    if (!rec) return null;
    Object.assign(rec, patch, { updatedAt: new Date().toISOString() });
    persistState();
    return rec;
  },

  deleteTask(taskId: string, userId: string): boolean {
    const state = loadState();
    const rec = state.scheduledTasks[taskId];
    if (!rec || rec.userId !== userId) return false;
    delete state.scheduledTasks[taskId];
    persistState();
    return true;
  },

  // ---------------------------------------------------------------------------
  // Revocable Share Links
  // ---------------------------------------------------------------------------
  createShareLink(input: {
    userId: string;
    resourceType: 'conversation' | 'artifact' | 'research';
    resourceId: string;
    title: string;
    visibility: 'public' | 'private';
    snapshot: SharedLinkRecord['snapshot'];
  }): SharedLinkRecord {
    const state = loadState();
    const now = new Date().toISOString();
    const shareId = `shr_${crypto.randomBytes(8).toString('hex')}`;
    const token = crypto.randomBytes(18).toString('base64url');
    const record: SharedLinkRecord = {
      shareId,
      token,
      userId: input.userId,
      resourceType: input.resourceType,
      resourceId: input.resourceId.slice(0, 128),
      title: input.title.slice(0, 160),
      visibility: input.visibility,
      revoked: false,
      snapshot: input.snapshot,
      createdAt: now,
      updatedAt: now,
    };
    state.sharedLinks[shareId] = record;
    persistState();
    return record;
  },

  listShareLinks(userId: string): SharedLinkRecord[] {
    return Object.values(loadState().sharedLinks)
      .filter((s) => s.userId === userId && !s.revoked)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getShareByToken(token: string): SharedLinkRecord | null {
    const match = Object.values(loadState().sharedLinks).find(
      (s) => s.token === token && !s.revoked && s.visibility === 'public',
    );
    return match || null;
  },

  revokeShareLink(shareId: string, userId: string): boolean {
    const state = loadState();
    const rec = state.sharedLinks[shareId];
    if (!rec || rec.userId !== userId) return false;
    rec.revoked = true;
    rec.updatedAt = new Date().toISOString();
    persistState();
    return true;
  },

  // ---------------------------------------------------------------------------
  // Artifacts Metadata
  // ---------------------------------------------------------------------------
  saveArtifact(record: ArtifactRecord): ArtifactRecord {
    const state = loadState();
    state.artifacts[record.artifactId] = record;
    persistState();
    return record;
  },

  listArtifacts(userId: string): ArtifactRecord[] {
    return Object.values(loadState().artifacts)
      .filter((a) => a.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
  },

  getArtifact(artifactId: string): ArtifactRecord | null {
    return loadState().artifacts[artifactId] || null;
  },

  deleteArtifact(artifactId: string, userId: string): boolean {
    const state = loadState();
    const rec = state.artifacts[artifactId];
    if (!rec || rec.userId !== userId) return false;
    delete state.artifacts[artifactId];
    persistState();
    return true;
  },

  getAdminOverview() {
    const state = loadState();
    const periodKey = getPeriodKey();
    const users = Object.values(state.users).sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
    const entitlements = Object.values(state.entitlements);
    const activeMonthly = entitlements.filter(
      (e) => isSubscriptionActive(e) && e.plan === 'monthly',
    ).length;
    const activeAnnual = entitlements.filter(
      (e) => isSubscriptionActive(e) && e.plan === 'annual',
    ).length;
    const usageValues = Object.values(state.usage).filter((u) => u.periodKey === periodKey);

    const totals = usageValues.reduce(
      (acc, u) => ({
        textTokens: acc.textTokens + u.textTokens,
        aiRequests: acc.aiRequests + u.aiRequests,
        generatedImages: acc.generatedImages + u.generatedImages,
        audioSeconds: acc.audioSeconds + u.audioSeconds,
        filesProcessed: acc.filesProcessed + u.filesProcessed,
        estimatedCostUsd: Number((acc.estimatedCostUsd + u.estimatedCostUsd).toFixed(4)),
      }),
      {
        textTokens: 0,
        aiRequests: 0,
        generatedImages: 0,
        audioSeconds: 0,
        filesProcessed: 0,
        estimatedCostUsd: 0,
      },
    );

    const mrrUsd = Number((activeMonthly * 10 + activeAnnual * (30 / 12)).toFixed(2));
    const arrUsd = Number((activeMonthly * 120 + activeAnnual * 30).toFixed(2));

    const guestSessions = Object.values(state.guestSessions);
    const activeGuestSessions = guestSessions.filter((g) => g.status === 'active').length;
    const exhaustedGuestSessions = guestSessions.filter((g) => g.status === 'exhausted').length;

    return {
      periodKey,
      stats: {
        totalUsers: users.length,
        activeSubscribers: activeMonthly + activeAnnual,
        activeMonthly,
        activeAnnual,
        mrrUsd,
        arrUsd,
        activeGuestSessions,
        exhaustedGuestSessions,
      },
      usageTotals: totals,
      users: users.slice(0, 100).map((u) => {
        const ent = this.getEntitlement(u.userId);
        const bucket = this.getUsage(u.userId, periodKey);
        return {
          ...u,
          plan: ent.plan,
          subscriptionStatus: ent.status,
          monthlyRequests: bucket.aiRequests,
          monthlyTokens: bucket.textTokens,
          monthlyImages: bucket.generatedImages,
          estimatedCostUsd: bucket.estimatedCostUsd,
        };
      }),
      errors: state.errors.slice(0, 30),
      limits: this.getLimits(),
      models: this.getModels(),
    };
  },

  deleteUserData(userId: string): void {
    const state = loadState();
    const ent = state.entitlements[userId];
    if (ent?.stripeCustomerId) {
      delete state.stripeCustomerToUid[ent.stripeCustomerId];
    }
    delete state.entitlements[userId];
    delete state.users[userId];
    for (const key of Object.keys(state.usage)) {
      if (key.startsWith(`${userId}:`)) {
        delete state.usage[key];
      }
    }
    for (const key of Object.keys(state.dailyUsage)) {
      if (key.startsWith(`${userId}:`)) {
        delete state.dailyUsage[key];
      }
    }
    for (const [id, job] of Object.entries(state.researchJobs)) {
      if (job.userId === userId) delete state.researchJobs[id];
    }
    for (const [id, task] of Object.entries(state.scheduledTasks)) {
      if (task.userId === userId) delete state.scheduledTasks[id];
    }
    for (const [id, share] of Object.entries(state.sharedLinks)) {
      if (share.userId === userId) delete state.sharedLinks[id];
    }
    for (const [id, art] of Object.entries(state.artifacts)) {
      if (art.userId === userId) delete state.artifacts[id];
    }
    persistState();

    // Remove user's private media folder safely
    const safeUserDir = path.resolve(MEDIA_DIR, path.basename(userId));
    if (safeUserDir.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(safeUserDir)) {
      fs.rmSync(safeUserDir, { recursive: true, force: true });
    }
  },
};

export function saveUserMediaFile(userId: string, fileName: string, buffer: Buffer): string {
  ensureDirs();
  const safeUid = userId.replace(/[^a-zA-Z0-9_\-]/g, '');
  const safeFile = fileName.replace(/[^a-zA-Z0-9._\-]/g, '');
  const userDir = path.resolve(MEDIA_DIR, safeUid);
  if (!userDir.startsWith(MEDIA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  if (!fs.existsSync(userDir)) {
    fs.mkdirSync(userDir, { recursive: true });
  }
  const fullPath = path.resolve(userDir, safeFile);
  if (!fullPath.startsWith(userDir + path.sep)) {
    throw new Error('Invalid media filename');
  }
  fs.writeFileSync(fullPath, buffer);
  return `/api/media/${safeUid}/${safeFile}`;
}

export function resolveUserMediaPath(userId: string, fileName: string): string | null {
  const safeUid = userId.replace(/[^a-zA-Z0-9_\-]/g, '');
  const safeFile = fileName.replace(/[^a-zA-Z0-9._\-]/g, '');
  if (!safeUid || !safeFile) return null;
  const userDir = path.resolve(MEDIA_DIR, safeUid);
  const fullPath = path.resolve(userDir, safeFile);
  if (!fullPath.startsWith(userDir + path.sep)) return null;
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}
