/**
 * aiService — central wrapper around the Gemini client for ALL AI features.
 *
 * Responsibilities:
 *  - single place for model selection, temperature, JSON-mode handling
 *  - robust JSON extraction (markdown fences, stray text) + one retry
 *  - vision (inline image) support for OCR features
 *  - per-call usage logging to AiUsageLog (fire-and-forget)
 *
 * Every route handler should call generateText / generateJson with an
 * AiCallContext so usage is attributable to org/branch/user/feature.
 */
import { getGeminiClient, isGeminiEnabled } from '../config/gemini';
import { AiUsageLog } from '../models/AiUsageLog';

export { isGeminiEnabled as isAiEnabled };

export const AI_MODELS = {
  fast: 'gemini-flash-latest',        // default — drafting, generation
  reasoning: 'gemini-flash-latest',   // grading, analytics
  vision: 'gemini-flash-latest',      // OCR / image extraction
} as const;

export interface AiCallContext {
  feature: string;
  userId: string;
  userName?: string;
  organizationId?: any;
  branchId?: any;
}

export interface GenerateOptions {
  prompt: string;
  system?: string;
  model?: string;
  temperature?: number;
  /** Ask Gemini for application/json output */
  json?: boolean;
  /** Inline image for vision calls (base64 WITHOUT data: prefix) */
  image?: { data: string; mimeType: string };
  maxOutputTokens?: number;
}

function logUsage(ctx: AiCallContext, model: string, usage: { promptTokens: number; responseTokens: number }, latencyMs: number, success: boolean, error?: string) {
  AiUsageLog.create({
    feature: ctx.feature,
    model,
    userId: ctx.userId,
    userName: ctx.userName || '',
    promptTokens: usage.promptTokens,
    responseTokens: usage.responseTokens,
    latencyMs,
    success,
    error: error ? String(error).slice(0, 500) : undefined,
    organizationId: ctx.organizationId || undefined,
    branchId: ctx.branchId || undefined,
  }).catch(() => { /* usage logging must never break the request */ });
}

/** Low-level call. Returns raw text. Throws if Gemini not configured. */
export async function generateText(opts: GenerateOptions, ctx: AiCallContext): Promise<string> {
  const client = getGeminiClient();
  if (!client) throw new Error('AI is not configured. Set GEMINI_API_KEY on the server.');

  const modelName = opts.model || AI_MODELS.fast;
  const model = client.getGenerativeModel({
    model: modelName,
    ...(opts.system ? { systemInstruction: opts.system } : {}),
    generationConfig: {
      temperature: opts.temperature ?? 0.7,
      ...(opts.json ? { responseMimeType: 'application/json' } : {}),
      ...(opts.maxOutputTokens ? { maxOutputTokens: opts.maxOutputTokens } : {}),
    },
  });

  const parts: any[] = [];
  if (opts.image) {
    parts.push({ inlineData: { data: opts.image.data, mimeType: opts.image.mimeType } });
  }
  parts.push({ text: opts.prompt });

  const started = Date.now();
  try {
    const result = await model.generateContent(parts);
    const text = result.response.text();
    const meta = result.response.usageMetadata;
    logUsage(ctx, modelName, {
      promptTokens: meta?.promptTokenCount || 0,
      responseTokens: meta?.candidatesTokenCount || 0,
    }, Date.now() - started, true);
    return text;
  } catch (err: any) {
    logUsage(ctx, modelName, { promptTokens: 0, responseTokens: 0 }, Date.now() - started, false, err?.message);
    throw err;
  }
}

/** Extract a JSON value from LLM output that may include markdown fences or prose. */
export function extractJson<T>(raw: string): T {
  let text = raw.trim();
  // Strip markdown code fences
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) text = fenced[1].trim();
  // Fallback: first [...] or {...} block
  if (!(text.startsWith('{') || text.startsWith('['))) {
    const arr = text.match(/\[[\s\S]*\]/);
    const obj = text.match(/\{[\s\S]*\}/);
    const candidate = arr && obj ? (arr.index! < obj.index! ? arr[0] : obj[0]) : (arr?.[0] || obj?.[0]);
    if (candidate) text = candidate;
  }
  return JSON.parse(text) as T;
}

/**
 * Generate strictly-JSON output. Retries once with an explicit "fix the JSON"
 * instruction if the first response fails to parse.
 */
export async function generateJson<T>(opts: GenerateOptions, ctx: AiCallContext): Promise<T> {
  const first = await generateText({ ...opts, json: opts.image ? false : true }, ctx);
  try {
    return extractJson<T>(first);
  } catch {
    const retry = await generateText({
      ...opts,
      json: false,
      prompt: `${opts.prompt}\n\nYour previous response was not valid JSON:\n${first.slice(0, 2000)}\n\nRespond again with ONLY valid JSON — no markdown, no explanation.`,
    }, ctx);
    return extractJson<T>(retry);
  }
}
