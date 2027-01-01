import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = process.env.VITE_FIREBASE_PROJECT_ID || '';

if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
    if (parsed?.projectId && parsed.projectId !== 'remixed-project-id') {
      firebaseProjectId = parsed.projectId;
    }
  } catch {
    // ignore malformed config file
  }
}

export const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
export const PORT = Number(process.env.PORT || 3000);
export const FIREBASE_PROJECT_ID = firebaseProjectId;

export const OPENAI_CONFIG = {
  get apiKey(): string {
    return (process.env.OPENAI_API_KEY || '').trim();
  },
  get isConfigured(): boolean {
    return Boolean((process.env.OPENAI_API_KEY || '').trim());
  },
  chatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4.1-mini',
  fastModel: process.env.OPENAI_FAST_MODEL || 'gpt-4.1-nano',
  reasoningModel: process.env.OPENAI_REASONING_MODEL || 'o4-mini',
  imageModel: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1',
  transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-mini-transcribe',
  ttsModel: process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts',
  ttsDefaultVoice: process.env.OPENAI_TTS_DEFAULT_VOICE || 'alloy',
  realtimeModel: process.env.OPENAI_REALTIME_MODEL || 'gpt-4o-realtime-preview',
};

export const STRIPE_CONFIG = {
  get secretKey(): string {
    return (process.env.STRIPE_SECRET_KEY || '').trim();
  },
  get webhookSecret(): string {
    return (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  },
  get priceMonthlyId(): string {
    return (process.env.STRIPE_PRICE_MONTHLY_ID || '').trim();
  },
  get priceAnnualId(): string {
    return (process.env.STRIPE_PRICE_ANNUAL_ID || '').trim();
  },
  get isConfigured(): boolean {
    return Boolean((process.env.STRIPE_SECRET_KEY || '').trim());
  },
  get webhookConfigured(): boolean {
    return Boolean((process.env.STRIPE_WEBHOOK_SECRET || '').trim());
  },
};

export const GUEST_CONFIG = {
  maxPrompts: Math.max(1, Number(process.env.GUEST_MAX_PROMPTS || 5)),
  maxPromptsPerIpPerDay: Math.max(5, Number(process.env.GUEST_MAX_PROMPTS_PER_IP_DAY || 15)),
  requestsPerMinutePerIp: Math.max(4, Number(process.env.GUEST_RATE_LIMIT_PER_MINUTE || 10)),
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
  cookieName: 'carl_guest_session',
};

export const FREE_TIER_CONFIG = {
  dailyTokenAllowance: Math.max(1000, Number(process.env.FREE_DAILY_TOKENS || 20000)),
  requestsPerMinute: Math.max(5, Number(process.env.FREE_RATE_LIMIT_PER_MINUTE || 15)),
};

export const PLAN_CATALOG = {
  monthly: {
    id: 'monthly' as const,
    name: 'CARL GPT Pro Monthly',
    priceUsd: 10,
    amountCents: 1000,
    interval: 'month' as const,
    billingLabel: '$10 / month',
  },
  annual: {
    id: 'annual' as const,
    name: 'CARL GPT Pro Annual',
    priceUsd: 30,
    amountCents: 3000,
    interval: 'year' as const,
    billingLabel: '$30 / year',
  },
};

export const DEFAULT_USAGE_LIMITS = {
  monthlyRequests: Number(process.env.LIMIT_MONTHLY_REQUESTS || 1000),
  monthlyTokens: Number(process.env.LIMIT_MONTHLY_TOKENS || 1500000),
  monthlyImages: Number(process.env.LIMIT_MONTHLY_IMAGES || 120),
  monthlyAudioSeconds: Number(process.env.LIMIT_MONTHLY_AUDIO_SECONDS || 7200),
  monthlyFiles: Number(process.env.LIMIT_MONTHLY_FILES || 100),
  requestsPerMinute: Number(process.env.RATE_LIMIT_REQUESTS_PER_MINUTE || 30),
};

export const ADMIN_EMAILS: string[] = (process.env.ADMIN_EMAILS || 'stevenevel003@gmail.com')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const FALLBACK_SIGNING_KEY = crypto.randomBytes(32).toString('hex');
export const SESSION_SIGNING_SECRET = (process.env.SESSION_SIGNING_SECRET || '').trim() || FALLBACK_SIGNING_KEY;

export const ALLOWED_TTS_VOICES = [
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'sage',
  'shimmer',
  'verse',
] as const;

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

export const CONNECTOR_ENV = {
  googleDrive: () => Boolean((process.env.GOOGLE_DRIVE_CLIENT_ID || '').trim()),
  gmail: () => Boolean((process.env.GMAIL_CLIENT_ID || '').trim()),
  googleCalendar: () => Boolean((process.env.GOOGLE_CALENDAR_CLIENT_ID || '').trim()),
  slack: () => Boolean((process.env.SLACK_CLIENT_ID || '').trim()),
  notion: () => Boolean((process.env.NOTION_CLIENT_ID || '').trim()),
  dropbox: () => Boolean((process.env.DROPBOX_CLIENT_ID || '').trim()),
};

export function getFeatureAvailability() {
  const aiReady = OPENAI_CONFIG.isConfigured;
  return {
    chat: aiReady,
    webSearch: aiReady,
    deepResearch: aiReady,
    imageGeneration: aiReady,
    vision: aiReady,
    voiceRealtime: aiReady,
    fileUploads: true,
    dataAnalysis: true,
    codingAssistant: aiReady,
    codeExecutionSandbox: false,
    artifacts: true,
    projects: true,
    memory: true,
    assistants: true,
    tasks: true,
    sharing: true,
    connectors: Object.values(CONNECTOR_ENV).some((fn) => fn()),
    computerUseAgent: Boolean((process.env.AGENT_SANDBOX_URL || '').trim()),
  };
}
