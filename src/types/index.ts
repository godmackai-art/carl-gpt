export type ThemePreference = 'light' | 'dark' | 'system';

export type VoiceName =
  | 'alloy'
  | 'ash'
  | 'ballad'
  | 'coral'
  | 'echo'
  | 'sage'
  | 'shimmer'
  | 'verse';

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: 'user' | 'admin';
  themePreference: ThemePreference;
  languagePreference: string;
  voicePreference: VoiceName;
  emailVerified: boolean;
  customInstructions?: string;
  memoryEnabled?: boolean;
  responseStyle?: string;
  formattingPreference?: string;
  interests?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionState {
  plan: 'none' | 'monthly' | 'annual';
  status: 'inactive' | 'active' | 'trialing' | 'past_due' | 'canceled' | 'unpaid';
  active: boolean;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hasStripeCustomer: boolean;
  updatedAt?: string;
  stripeConfigured?: boolean;
}

export interface UsageMetrics {
  userId: string;
  periodKey: string;
  textTokens: number;
  aiRequests: number;
  generatedImages: number;
  audioSeconds: number;
  filesProcessed: number;
  researchJobs?: number;
  dataAnalyses?: number;
  artifactsCreated?: number;
  agentSteps?: number;
  estimatedCostUsd: number;
  updatedAt?: string;
}

export interface UsageLimits {
  monthlyRequests: number;
  monthlyTokens: number;
  monthlyImages: number;
  monthlyAudioSeconds: number;
  monthlyFiles: number;
  requestsPerMinute: number;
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
  updatedAt?: string;
}

export interface GuestMessageRecord {
  messageId: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  createdAt: string;
}

export interface GuestSessionState {
  sessionId: string;
  promptCount: number;
  maxPrompts: number;
  remaining: number;
  status: 'active' | 'exhausted' | 'migrated' | 'expired';
  title: string;
  messages: GuestMessageRecord[];
  expiresAt: string;
  ipLimited?: boolean;
}

export interface ModelOption {
  id: string;
  label: string;
  tier: 'fast' | 'standard' | 'reasoning';
  description: string;
  enabled: boolean;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  downloadUrl?: string;
  extractedText?: string;
  extractedTextPreview?: string;
  imageDataUrl?: string;
}

export interface ChatConversation {
  conversationId: string;
  userId: string;
  title: string;
  model: string;
  folder?: string;
  pinned?: boolean;
  projectId?: string;
  messageCount: number;
  lastMessagePreview?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectFileItem {
  uploadId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  downloadUrl?: string;
}

export interface ProjectItem {
  projectId: string;
  userId: string;
  name: string;
  description?: string;
  instructions?: string;
  icon: string;
  files?: ProjectFileItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WebSource {
  title: string;
  url: string;
  siteName?: string;
  date?: string;
  snippet?: string;
}

export interface ChartSpec {
  id: string;
  title: string;
  type: 'bar' | 'line' | 'pie';
  xKey: string;
  yKey: string;
  data: Array<Record<string, string | number>>;
}

export interface DataAnalysisReport {
  sheetName: string;
  sheetNames: string[];
  rowCount: number;
  columnCount: number;
  duplicateRows: number;
  columns: Array<{
    name: string;
    type: 'numeric' | 'text' | 'mixed' | 'empty';
    nonNullCount: number;
    missingCount: number;
    uniqueCount: number;
    min?: number;
    max?: number;
    mean?: number;
    median?: number;
    sum?: number;
    topValues?: Array<{ value: string; count: number }>;
  }>;
  sampleRows: Array<Record<string, string | number | null>>;
  charts: ChartSpec[];
  summaryText: string;
}

export interface ChatMessage {
  messageId: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string;
  status: 'complete' | 'streaming' | 'error' | 'stopped';
  feedback?: 'up' | 'down' | 'none';
  sources?: WebSource[];
  charts?: ChartSpec[];
  excludeFromMemory?: boolean;
  attachments?: Array<{
    name: string;
    mimeType: string;
    sizeBytes?: number;
    downloadUrl?: string;
    imageDataUrl?: string;
  }>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GeneratedImageRecord {
  imageId: string;
  userId: string;
  prompt: string;
  revisedPrompt?: string;
  model: string;
  size: string;
  quality: string;
  mode: 'generate' | 'edit';
  storagePath?: string;
  imageUrl: string;
  previewDataUrl?: string;
  createdAt?: unknown;
}

export interface FeatureAvailability {
  chat: boolean;
  webSearch: boolean;
  deepResearch: boolean;
  imageGeneration: boolean;
  vision: boolean;
  voiceRealtime: boolean;
  fileUploads: boolean;
  dataAnalysis: boolean;
  codingAssistant: boolean;
  codeExecutionSandbox: boolean;
  artifacts: boolean;
  projects: boolean;
  memory: boolean;
  assistants: boolean;
  tasks: boolean;
  sharing: boolean;
  connectors: boolean;
  computerUseAgent: boolean;
}

export interface AppConfigStatus {
  openaiConfigured: boolean;
  stripeConfigured: boolean;
  stripeWebhookConfigured: boolean;
  guestMaxPrompts?: number;
  freeDailyTokens?: number;
  voices: VoiceName[];
  models: ModelOption[];
  features?: FeatureAvailability;
}

export type ChatToolMode = 'chat' | 'web' | 'coding' | 'analysis';

export interface ResearchJob {
  jobId: string;
  userId: string;
  query: string;
  depth: 'quick' | 'standard' | 'deep';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'canceled';
  progressPct: number;
  steps: Array<{
    id: string;
    label: string;
    status: 'pending' | 'running' | 'completed' | 'failed';
    detail?: string;
  }>;
  reportMarkdown: string;
  sources: WebSource[];
  error?: string;
  projectId?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface ScheduledTask {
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

export interface SharedLink {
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

export interface MemoryItem {
  memoryId: string;
  userId: string;
  content: string;
  category: 'preference' | 'goal' | 'fact' | 'style';
  enabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomAssistant {
  assistantId: string;
  userId: string;
  name: string;
  description: string;
  instructions: string;
  icon: string;
  capabilities: string[];
  files?: ProjectFileItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConnectorInfo {
  id: string;
  name: string;
  category: string;
  description: string;
  configured: boolean;
  connected: boolean;
  requiredEnv: string;
}

export interface AgentStatusInfo {
  computerUseAvailable: boolean;
  codeExecutionSandboxAvailable: boolean;
  confirmationPolicy: string;
  reason: string;
}
