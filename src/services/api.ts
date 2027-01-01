import { auth } from '../firebase/config';
import type {
  AgentStatusInfo,
  ArtifactRecord,
  ChatToolMode,
  ConnectorInfo,
  DailyTokenUsage,
  DataAnalysisReport,
  GuestMessageRecord,
  GuestSessionState,
  ResearchJob,
  ScheduledTask,
  SharedLink,
  WebSource,
} from '../types';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export async function getAuthHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const authHeaders = await getAuthHeader();
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...authHeaders,
    'X-Requested-With': 'carl-gpt',
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  if (!res.ok) {
    let payload: { message?: string; code?: string } = {};
    try {
      payload = await res.json();
    } catch {
      // non-JSON response
    }
    throw new ApiError(
      payload.message || `Request failed (${res.status})`,
      payload.code || 'HTTP_ERROR',
      res.status,
    );
  }
  return (await res.json()) as T;
}

export async function fetchAuthenticatedMediaBlobUrl(mediaUrl: string): Promise<string> {
  if (!mediaUrl.startsWith('/api/media/')) {
    return mediaUrl;
  }
  const authHeaders = await getAuthHeader();
  const res = await fetch(mediaUrl, { headers: authHeaders, credentials: 'include' });
  if (!res.ok) {
    throw new ApiError('Unable to load private media file.', 'MEDIA_ERROR', res.status);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// -----------------------------------------------------------------------------
// Guest Mode API
// -----------------------------------------------------------------------------
export async function fetchGuestSession(): Promise<GuestSessionState> {
  const res = await fetch('/api/guest/session', {
    method: 'GET',
    credentials: 'include',
    headers: { 'X-Requested-With': 'carl-gpt' },
  });
  if (!res.ok) {
    throw new ApiError('Unable to initialize guest session.', 'GUEST_SESSION_ERROR', res.status);
  }
  return (await res.json()) as GuestSessionState;
}

export async function migrateGuestSession(): Promise<{
  migrated: boolean;
  conversation: {
    title: string;
    model: string;
    messages: GuestMessageRecord[];
    createdAt: string;
  } | null;
}> {
  return apiFetch('/api/guest/migrate', { method: 'POST' });
}

export async function streamGuestChatCompletion(params: {
  message: string;
  signal?: AbortSignal;
  onMeta?: (meta: { model: string; remainingBefore: number }) => void;
  onDelta: (chunk: string) => void;
  onDone?: (info: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    promptCount: number;
    maxPrompts: number;
    remaining: number;
    status: 'active' | 'exhausted';
  }) => void;
}): Promise<void> {
  const res = await fetch('/api/guest/chat', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'carl-gpt',
    },
    body: JSON.stringify({ message: params.message }),
    signal: params.signal,
  });

  if (!res.ok) {
    let payload: { message?: string; code?: string } = {};
    try {
      payload = await res.json();
    } catch {
      // ignore
    }
    throw new ApiError(
      payload.message || `Guest chat failed (${res.status})`,
      payload.code || 'GUEST_CHAT_ERROR',
      res.status,
    );
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new ApiError('Streaming response body unavailable.', 'STREAM_ERROR', 500);
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventName = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (eventName === 'meta') {
        params.onMeta?.({
          model: String(parsed.model || ''),
          remainingBefore: Number(parsed.remainingBefore ?? 0),
        });
      } else if (eventName === 'delta') {
        if (typeof parsed.content === 'string') params.onDelta(parsed.content);
      } else if (eventName === 'done') {
        params.onDone?.({
          model: String(parsed.model || ''),
          promptTokens: Number(parsed.promptTokens || 0),
          completionTokens: Number(parsed.completionTokens || 0),
          promptCount: Number(parsed.promptCount || 0),
          maxPrompts: Number(parsed.maxPrompts || 5),
          remaining: Number(parsed.remaining ?? 0),
          status: (parsed.status === 'exhausted' ? 'exhausted' : 'active'),
        });
      } else if (eventName === 'error') {
        throw new ApiError(
          String(parsed.message || 'Streaming error'),
          String(parsed.code || 'STREAM_ERROR'),
          502,
        );
      }
    }
  }
}

export async function streamChatCompletion(params: {
  model?: string;
  mode?: ChatToolMode;
  responseFormat?: 'text' | 'json';
  projectInstructions?: string;
  projectFilesContext?: string;
  assistantInstructions?: string;
  customInstructions?: string;
  memories?: string[];
  excludeFromMemory?: boolean;
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
    attachments?: Array<{
      name: string;
      mimeType: string;
      extractedText?: string;
      imageDataUrl?: string;
    }>;
  }>;
  signal?: AbortSignal;
  onMeta?: (meta: { model: string; mode?: string }) => void;
  onTool?: (tool: { name: string; result: string }) => void;
  onSources?: (sources: WebSource[]) => void;
  onDelta: (chunk: string) => void;
  onDone?: (info: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    dailyUsage?: DailyTokenUsage;
    sources?: WebSource[];
  }) => void;
}): Promise<void> {
  const authHeaders = await getAuthHeader();
  const res = await fetch('/api/chat', {
    method: 'POST',
    credentials: 'include',
    headers: {
      ...authHeaders,
      'X-Requested-With': 'carl-gpt',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: params.model,
      mode: params.mode,
      responseFormat: params.responseFormat,
      projectInstructions: params.projectInstructions,
      projectFilesContext: params.projectFilesContext,
      assistantInstructions: params.assistantInstructions,
      customInstructions: params.customInstructions,
      memories: params.memories,
      excludeFromMemory: params.excludeFromMemory,
      messages: params.messages,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    let payload: { message?: string; code?: string } = {};
    try {
      payload = await res.json();
    } catch {
      // ignore
    }
    throw new ApiError(
      payload.message || `Chat request failed (${res.status})`,
      payload.code || 'CHAT_ERROR',
      res.status,
    );
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new ApiError('Streaming response body unavailable.', 'STREAM_ERROR', 500);
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventName = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (eventName === 'meta') {
        params.onMeta?.({ model: String(parsed.model || ''), mode: parsed.mode ? String(parsed.mode) : undefined });
      } else if (eventName === 'tool') {
        params.onTool?.({ name: String(parsed.name || ''), result: String(parsed.result || '') });
      } else if (eventName === 'sources') {
        if (Array.isArray(parsed.sources)) params.onSources?.(parsed.sources as WebSource[]);
      } else if (eventName === 'delta') {
        if (typeof parsed.content === 'string') params.onDelta(parsed.content);
      } else if (eventName === 'done') {
        params.onDone?.({
          model: String(parsed.model || ''),
          promptTokens: Number(parsed.promptTokens || 0),
          completionTokens: Number(parsed.completionTokens || 0),
          dailyUsage: parsed.dailyUsage as DailyTokenUsage | undefined,
          sources: Array.isArray(parsed.sources) ? (parsed.sources as WebSource[]) : undefined,
        });
      } else if (eventName === 'error') {
        throw new ApiError(
          String(parsed.message || 'Streaming error'),
          String(parsed.code || 'STREAM_ERROR'),
          502,
        );
      }
    }
  }
}

// -----------------------------------------------------------------------------
// Ecosystem API Wrappers
// -----------------------------------------------------------------------------
export const ecosystemApi = {
  listResearchJobs: () => apiFetch<{ jobs: ResearchJob[] }>('/api/research'),
  getResearchJob: (jobId: string) => apiFetch<{ job: ResearchJob }>(`/api/research/${encodeURIComponent(jobId)}`),
  startResearch: (body: { query: string; depth?: 'quick' | 'standard' | 'deep'; projectId?: string }) =>
    apiFetch<{ job: ResearchJob }>('/api/research', { method: 'POST', body: JSON.stringify(body) }),
  cancelResearch: (jobId: string) =>
    apiFetch<{ job: ResearchJob }>(`/api/research/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' }),
  exportResearch: (jobId: string, format: 'pdf' | 'docx') =>
    apiFetch<{ artifact: ArtifactRecord }>(`/api/research/${encodeURIComponent(jobId)}/export`, {
      method: 'POST',
      body: JSON.stringify({ format }),
    }),

  analyzeSpreadsheet: async (file: File, question?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (question) form.append('question', question);
    return apiFetch<{ report: DataAnalysisReport; narrative: string; fileName: string }>('/api/data/analyze', {
      method: 'POST',
      body: form,
    });
  },

  listArtifacts: () => apiFetch<{ artifacts: ArtifactRecord[] }>('/api/artifacts'),
  generateArtifact: (body: {
    title: string;
    format: ArtifactRecord['format'];
    content?: string;
    prompt?: string;
    conversationId?: string;
  }) =>
    apiFetch<{ artifact: ArtifactRecord }>('/api/artifacts/generate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteArtifact: (artifactId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/artifacts/${encodeURIComponent(artifactId)}`, { method: 'DELETE' }),

  listTasks: () => apiFetch<{ tasks: ScheduledTask[] }>('/api/tasks'),
  createTask: (body: {
    title: string;
    prompt: string;
    schedule: ScheduledTask['schedule'];
    timezone?: string;
    nextRunAt?: string;
    notifyEmail?: boolean;
  }) =>
    apiFetch<{ task: ScheduledTask }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateTask: (
    taskId: string,
    patch: Partial<Pick<ScheduledTask, 'title' | 'prompt' | 'schedule' | 'nextRunAt' | 'notifyEmail'>> & {
      status?: 'active' | 'paused';
    },
  ) =>
    apiFetch<{ task: ScheduledTask }>(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteTask: (taskId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' }),

  listShares: () => apiFetch<{ shares: SharedLink[] }>('/api/shares'),
  createShare: (body: {
    resourceType: SharedLink['resourceType'];
    resourceId: string;
    title: string;
    visibility?: 'public' | 'private';
    snapshot: SharedLink['snapshot'];
  }) =>
    apiFetch<{ share: SharedLink; sharePath: string }>('/api/shares', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeShare: (shareId: string) =>
    apiFetch<{ revoked: boolean }>(`/api/shares/${encodeURIComponent(shareId)}`, { method: 'DELETE' }),
  getPublicShare: async (token: string) => {
    const res = await fetch(`/api/public/share/${encodeURIComponent(token)}`);
    if (!res.ok) {
      throw new ApiError('Shared link not found or revoked.', 'NOT_FOUND', res.status);
    }
    return (await res.json()) as {
      share: {
        shareId: string;
        resourceType: SharedLink['resourceType'];
        title: string;
        snapshot: SharedLink['snapshot'];
        createdAt: string;
      };
    };
  },

  listConnectors: () => apiFetch<{ connectors: ConnectorInfo[] }>('/api/connectors'),
  getAgentStatus: () => apiFetch<AgentStatusInfo>('/api/agents/status'),
};
