import OpenAI from 'openai';
import { OPENAI_CONFIG } from '../config/env.ts';
import { serverStore } from './store.ts';

let clientInstance: OpenAI | null = null;
let lastApiKey = '';

export function getOpenAIClient(): OpenAI | null {
  const key = OPENAI_CONFIG.apiKey;
  if (!key) return null;
  if (!clientInstance || lastApiKey !== key) {
    clientInstance = new OpenAI({ apiKey: key });
    lastApiKey = key;
  }
  return clientInstance;
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 4));
}

export function estimateTextCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  const m = model.toLowerCase();
  if (m.includes('nano')) {
    return (promptTokens * 0.1 + completionTokens * 0.4) / 1_000_000;
  }
  if (m.includes('o4-mini') || m.includes('o3') || m.includes('reasoning')) {
    return (promptTokens * 1.1 + completionTokens * 4.4) / 1_000_000;
  }
  return (promptTokens * 0.4 + completionTokens * 1.6) / 1_000_000;
}

export function resolveAllowedModel(requested?: string): string {
  const enabledModels = serverStore.getModels().filter((m) => m.enabled);
  if (requested && enabledModels.some((m) => m.id === requested)) {
    return requested;
  }
  return (
    enabledModels.find((m) => m.tier === 'standard')?.id ||
    enabledModels[0]?.id ||
    OPENAI_CONFIG.chatModel
  );
}

export interface IncomingChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  attachments?: Array<{
    name: string;
    mimeType: string;
    extractedText?: string;
    imageDataUrl?: string;
  }>;
}

export function trimContextMessages(
  messages: IncomingChatMessage[],
  maxTokensBudget = 24000,
): IncomingChatMessage[] {
  const kept: IncomingChatMessage[] = [];
  let runningTokens = 0;

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    const attachmentText = (msg.attachments || [])
      .map((a) => a.extractedText || '')
      .join('\n');
    const tokens = estimateTokens(msg.content + attachmentText) + 16;
    if (kept.length >= 2 && runningTokens + tokens > maxTokensBudget) {
      break;
    }
    kept.unshift(msg);
    runningTokens += tokens;
  }
  return kept;
}

/**
 * Built-in safe server-side tools exposed to OpenAI function calling.
 */
export const CHAT_TOOLS: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'get_current_utc_datetime',
      description: 'Return the current UTC date, time, and ISO timestamp.',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calculate_expression',
      description: 'Evaluate a safe basic arithmetic expression (+, -, *, /, parentheses, decimals).',
      parameters: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: 'Arithmetic expression using digits and + - * / ( ) . operators only.',
          },
        },
        required: ['expression'],
        additionalProperties: false,
      },
    },
  },
];

function evaluateSafeArithmetic(expression: string): number {
  const cleaned = expression.replace(/\s+/g, '');
  if (!/^[0-9+\-*/().]+$/.test(cleaned) || cleaned.length > 100) {
    throw new Error('Invalid expression characters');
  }
  let pos = 0;
  function parseExpr(): number {
    let val = parseTerm();
    while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
      const op = cleaned[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }
  function parseTerm(): number {
    let val = parseFactor();
    while (pos < cleaned.length && (cleaned[pos] === '*' || cleaned[pos] === '/')) {
      const op = cleaned[pos++];
      const rhs = parseFactor();
      if (op === '/' && rhs === 0) throw new Error('Division by zero');
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  }
  function parseFactor(): number {
    if (cleaned[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (cleaned[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (cleaned[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (cleaned[pos] !== ')') throw new Error('Unmatched parenthesis');
      pos++;
      return val;
    }
    const start = pos;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) pos++;
    const numStr = cleaned.slice(start, pos);
    const num = Number(numStr);
    if (!numStr || Number.isNaN(num)) throw new Error('Invalid number');
    return num;
  }
  const result = parseExpr();
  if (pos !== cleaned.length || !Number.isFinite(result)) {
    throw new Error('Incomplete expression');
  }
  return result;
}

export function executeToolCall(name: string, argsJson: string): string {
  try {
    if (name === 'get_current_utc_datetime') {
      const now = new Date();
      return JSON.stringify({
        iso: now.toISOString(),
        utcString: now.toUTCString(),
        unixMs: now.getTime(),
      });
    }
    if (name === 'calculate_expression') {
      const args = JSON.parse(argsJson || '{}') as { expression?: string };
      const value = evaluateSafeArithmetic(String(args.expression || ''));
      return JSON.stringify({ expression: args.expression, result: value });
    }
    return JSON.stringify({ error: `Unknown tool: ${name}` });
  } catch (err) {
    return JSON.stringify({ error: err instanceof Error ? err.message : 'Tool execution error' });
  }
}

export interface ExtractedWebSource {
  title: string;
  url: string;
  siteName?: string;
  date?: string;
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Extracts real clickable URL citations returned by OpenAI Responses API web_search tool.
 * Never fabricates or synthesizes citations.
 */
export function extractUrlCitationsFromResponse(response: unknown): ExtractedWebSource[] {
  const seen = new Set<string>();
  const sources: ExtractedWebSource[] = [];
  const res = response as {
    output?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{
          type?: string;
          url?: string;
          title?: string;
        }>;
      }>;
    }>;
  };

  for (const item of res?.output || []) {
    if (item?.type !== 'message') continue;
    for (const part of item.content || []) {
      for (const ann of part.annotations || []) {
        if (ann?.type === 'url_citation' && typeof ann.url === 'string' && /^https?:\/\//.test(ann.url)) {
          if (seen.has(ann.url)) continue;
          seen.add(ann.url);
          sources.push({
            title: (ann.title || getHostname(ann.url) || ann.url).slice(0, 160),
            url: ann.url,
            siteName: getHostname(ann.url) || undefined,
          });
        }
      }
    }
  }
  return sources.slice(0, 25);
}

/**
 * Calls the OpenAI Responses API with the live web_search tool.
 * Returns grounded output text, real citations, and token usage.
 */
export async function runResponsesWithWebSearch(params: {
  model: string;
  instructions: string;
  input: string;
  signal?: AbortSignal;
}): Promise<{
  text: string;
  sources: ExtractedWebSource[];
  promptTokens: number;
  completionTokens: number;
}> {
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error('OPENAI_NOT_CONFIGURED');
  }

  const response = await openai.responses.create(
    {
      model: params.model,
      instructions: params.instructions,
      input: params.input,
      tools: [{ type: 'web_search' }],
    },
    { signal: params.signal },
  );

  const text = (response as { output_text?: string }).output_text || '';
  const sources = extractUrlCitationsFromResponse(response);
  const usage = (response as { usage?: { input_tokens?: number; output_tokens?: number } }).usage;

  return {
    text,
    sources,
    promptTokens: usage?.input_tokens || estimateTokens(params.instructions + params.input),
    completionTokens: usage?.output_tokens || estimateTokens(text),
  };
}
