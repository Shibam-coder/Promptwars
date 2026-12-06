import 'server-only';
import type { AiHealth } from '@/lib/schema';

const FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 15_000;

interface CircuitState {
  consecutiveFailures: number;
  circuitOpenedAt: number | null;
  lastError: string | null;
  totalCalls: number;
  totalFallbacks: number;
}

const globalState = globalThis as unknown as { __aapdaGeminiState?: CircuitState };
const state: CircuitState =
  globalState.__aapdaGeminiState ??
  (globalState.__aapdaGeminiState = {
    consecutiveFailures: 0,
    circuitOpenedAt: null,
    lastError: null,
    totalCalls: 0,
    totalFallbacks: 0,
  });

export function getModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
}

function isForcedLocal(): boolean {
  return process.env.FORCE_LOCAL_FALLBACK === 'true';
}

function isCircuitOpen(): boolean {
  if (state.circuitOpenedAt === null) return false;
  if (Date.now() - state.circuitOpenedAt >= CIRCUIT_COOLDOWN_MS) {
    state.circuitOpenedAt = null;
    state.consecutiveFailures = 0;
    return false;
  }
  return true;
}

export function getAiHealth(): AiHealth {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const forcedLocal = isForcedLocal();
  const circuitOpen = isCircuitOpen();
  const model = getModelName();
  const useGemini = configured && !forcedLocal && !circuitOpen;
  let label = `${model} online`;
  if (forcedLocal) label = 'Local deterministic engine (forced drill mode)';
  else if (!configured) label = 'Local fallback (GEMINI_API_KEY not set)';
  else if (circuitOpen) label = 'Local fallback (Gemini circuit open — recovering)';

  return {
    configured,
    forcedLocal,
    circuitOpen,
    consecutiveFailures: state.consecutiveFailures,
    model,
    mode: useGemini ? 'gemini' : 'local-fallback',
    label,
    lastError: state.lastError,
  };
}

export function getAiUsageStats() {
  return { totalCalls: state.totalCalls, totalFallbacks: state.totalFallbacks };
}

export class GeminiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiUnavailableError';
  }
}

function recordSuccess() {
  state.consecutiveFailures = 0;
  state.circuitOpenedAt = null;
  state.lastError = null;
}

function recordFailure(err: unknown) {
  state.totalFallbacks += 1;
  state.consecutiveFailures += 1;
  const msg = err instanceof Error ? err.message : String(err);
  // Never persist secret material in error strings.
  state.lastError = msg.slice(0, 200).replace(/key=[A-Za-z0-9_-]+/gi, 'key=[REDACTED]');
  if (state.consecutiveFailures >= FAILURE_THRESHOLD) {
    state.circuitOpenedAt = Date.now();
  }
}

export function resetGeminiStateForTests() {
  state.consecutiveFailures = 0;
  state.circuitOpenedAt = null;
  state.lastError = null;
  state.totalCalls = 0;
  state.totalFallbacks = 0;
}

export interface GeminiJsonOptions {
  systemInstruction: string;
  userPrompt: string;
  jsonSchema: Record<string, unknown>;
  temperature?: number;
  timeoutMs?: number;
}

export async function generateGeminiJson<T>(opts: GeminiJsonOptions): Promise<{ data: T; model: string; latencyMs: number }> {
  if (isForcedLocal()) throw new GeminiUnavailableError('FORCE_LOCAL_FALLBACK enabled');
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new GeminiUnavailableError('GEMINI_API_KEY is not configured');
  if (isCircuitOpen()) throw new GeminiUnavailableError('Gemini circuit breaker open after repeated failures');

  const started = Date.now();
  state.totalCalls += 1;
  const model = getModelName();

  try {
    // Dynamic import keeps the server-only SDK out of any client graph.
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: opts.userPrompt,
      config: {
        systemInstruction: opts.systemInstruction,
        responseMimeType: 'application/json',
        responseJsonSchema: opts.jsonSchema,
        temperature: opts.temperature ?? 0.1,
        maxOutputTokens: 4096,
        abortSignal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      },
    });

    const text = response.text;
    if (!text) {
      const block = response.promptFeedback?.blockReason;
      throw new Error(block ? `Gemini blocked response: ${block}` : 'Gemini returned empty response');
    }

    const parsed = JSON.parse(text) as T;
    recordSuccess();
    return { data: parsed, model, latencyMs: Date.now() - started };
  } catch (err) {
    recordFailure(err);
    if (err instanceof Error && err.name === 'TimeoutError') {
      throw new GeminiUnavailableError('Gemini API timed out');
    }
    throw err;
  }
}
