import { randomUUID } from 'node:crypto';
import {
  ExtractionSchema,
  type AuditEntry,
  type EngineMeta,
  type Extraction,
  type Report,
  type SecurityScan,
} from '@/lib/schema';
import { GAZETTEER } from '../knowledge/gazetteer';
import { maskPii } from '../security/pii';
import { sanitizeRawInput } from '../security/sanitize';
import { scanPromptInjection, wrapUntrustedReport } from '../security/injection';
import { ACTIVE_PROMPTS, PROMPT_VERSIONS } from '../prompts/registry';
import { localExtract } from './local-extractor';
import { auditExtraction } from './auditor';
import { prioritizeReport } from './prioritizer';
import { generateGeminiJson, getModelName } from './gemini-client';

export type Channel = 'sms' | 'whatsapp' | 'web' | 'voice' | 'social' | 'bulk';

export interface PipelineInput {
  text: string;
  channel?: Channel;
  receivedAt?: string;
  simulatedAt?: string | null;
  forceLocal?: boolean;
}

export interface PipelineOutput {
  report: Report;
  auditEntries: AuditEntry[];
}

const GAZETTEER_BRIEF = GAZETTEER.map(({ key, name, district }) => ({ key, name, district }));

function makeAudit(
  agent: string,
  version: string,
  action: string,
  details: string,
  model: string,
  durationMs: number | null = null,
): AuditEntry {
  return {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    agent,
    version,
    action,
    details,
    model,
    durationMs,
  };
}

export function preProcessSecurity(rawText: string): { maskedText: string; security: SecurityScan } {
  const sanitized = sanitizeRawInput(rawText);
  const masked = maskPii(sanitized.text);
  const injection = scanPromptInjection(masked.text, sanitized.hadZeroWidth);
  return {
    maskedText: masked.text || '[empty message after sanitization]',
    security: {
      piiMaskedCount: masked.count,
      piiTypes: masked.types,
      injectionDetected: injection.detected,
      injectionScore: injection.score,
      injectionPatterns: injection.patterns,
      htmlStripped: sanitized.htmlStripped,
    },
  };
}

async function extractOneWithFallback(
  reportId: string,
  maskedText: string,
  forceLocal = false,
): Promise<{ raw: Extraction; engine: EngineMeta }> {
  const started = Date.now();
  if (!forceLocal) {
    try {
      const prompt = ACTIVE_PROMPTS.extractor;
      const { data, model } = await generateGeminiJson<unknown>({
        systemInstruction: prompt.systemInstruction,
        userPrompt: prompt.buildUserPrompt({
          wrappedReport: wrapUntrustedReport(reportId, maskedText),
          gazetteerKeys: GAZETTEER_BRIEF,
        }),
        jsonSchema: prompt.jsonSchema!,
        temperature: 0.1,
      });
      const parsed = ExtractionSchema.safeParse(data);
      if (!parsed.success) {
        throw new Error(`Gemini JSON failed Zod validation: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`);
      }
      return {
        raw: parsed.data,
        engine: { extractor: model, usedFallback: false, fallbackReason: null, latencyMs: Date.now() - started },
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Gemini call failed';
      const local = localExtract(maskedText);
      return {
        raw: local,
        engine: {
          extractor: 'local-deterministic-v1',
          usedFallback: true,
          fallbackReason: reason.slice(0, 180),
          latencyMs: Date.now() - started,
        },
      };
    }
  }

  const local = localExtract(maskedText);
  return {
    raw: local,
    engine: {
      extractor: 'local-deterministic-v1',
      usedFallback: true,
      fallbackReason: 'Local deterministic engine selected',
      latencyMs: Date.now() - started,
    },
  };
}

const BATCH_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['results'],
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'extraction'],
        properties: {
          id: { type: 'string' },
          extraction: ACTIVE_PROMPTS.extractor.jsonSchema,
        },
      },
    },
  },
};

/**
 * Runs security -> Extractor (Gemini single/bulk with per-item fallback) -> Auditor -> Prioritizer.
 */
export async function runPipeline(inputs: PipelineInput[]): Promise<PipelineOutput[]> {
  if (inputs.length === 0) return [];

  const prepared = inputs.map((inp) => {
    const reportId = `rep_${randomUUID().slice(0, 12)}`;
    const { maskedText, security } = preProcessSecurity(inp.text);
    return { inp, reportId, maskedText, security };
  });

  const rawMap = new Map<string, { raw: Extraction; engine: EngineMeta }>();
  const localIndexes = new Set<number>();

  const anyForcedLocal = inputs.some((i) => i.forceLocal) || process.env.FORCE_LOCAL_FALLBACK === 'true';

  if (!anyForcedLocal && prepared.length > 1) {
    // Batch up to 8 reports per Gemini request for low-latency bulk ingestion.
    for (let start = 0; start < prepared.length; start += 8) {
      const chunk = prepared.slice(start, start + 8);
      const started = Date.now();
      try {
        const prompt = ACTIVE_PROMPTS.extractor;
        const wrappedBatch = chunk
          .map((c) => wrapUntrustedReport(c.reportId, c.maskedText))
          .join('\n\n');
        const { data, model } = await generateGeminiJson<{ results: Array<{ id: string; extraction: unknown }> }>({
          systemInstruction: `${prompt.systemInstruction}\n\nBULK MODE: Return one result per <untrusted_citizen_report id="..."> using the exact same id in results[].id. Never drop or reorder silently.`,
          userPrompt: `GAZETTEER:\n${JSON.stringify(GAZETTEER_BRIEF)}\n\nReports:\n${wrappedBatch}`,
          jsonSchema: BATCH_SCHEMA,
          temperature: 0.1,
          timeoutMs: 25_000,
        });
        const byId = new Map((data.results ?? []).map((r) => [r.id, r.extraction]));
        chunk.forEach((c, offset) => {
          const candidate = byId.get(c.reportId);
          const parsed = ExtractionSchema.safeParse(candidate);
          if (parsed.success) {
            rawMap.set(c.reportId, {
              raw: parsed.data,
              engine: { extractor: `${model} (bulk)`, usedFallback: false, fallbackReason: null, latencyMs: Date.now() - started },
            });
          } else {
            localIndexes.add(start + offset);
          }
        });
      } catch {
        chunk.forEach((_c, offset) => localIndexes.add(start + offset));
      }
    }
  } else if (anyForcedLocal) {
    prepared.forEach((_c, idx) => localIndexes.add(idx));
  } else {
    prepared.forEach((_c, idx) => localIndexes.add(idx));
  }

  // Run fallback / single extraction for any remaining items in parallel (bounded).
  await Promise.all(
    prepared.map(async (c, idx) => {
      if (rawMap.has(c.reportId)) return;
      const res = await extractOneWithFallback(c.reportId, c.maskedText, anyForcedLocal);
      rawMap.set(c.reportId, res);
    }),
  );

  return prepared.map(({ inp, reportId, maskedText, security }) => {
    const { raw, engine } = rawMap.get(reportId)!;
    const modelUsed = engine.usedFallback ? 'local-deterministic-v1' : getModelName();
    const auditEntries: AuditEntry[] = [];

    auditEntries.push(
      makeAudit(
        'security-guard',
        '1.1.0',
        'sanitize_pii_injection_scan',
        `PII masked: ${security.piiMaskedCount} (${security.piiTypes.join(', ') || 'none'}); HTML stripped: ${security.htmlStripped}; injection score: ${security.injectionScore.toFixed(2)}${security.injectionDetected ? ` [${security.injectionPatterns.join(', ')}]` : ''}.`,
        'deterministic',
      ),
    );

    auditEntries.push(
      makeAudit(
        'extractor',
        PROMPT_VERSIONS.extractor,
        engine.usedFallback ? 'extract_fallback' : 'extract_gemini',
        engine.usedFallback
          ? `Graceful fallback to deterministic multilingual engine (${engine.fallbackReason}). Lang=${raw.language.primary}, urgency=${raw.urgency}, location=${raw.location.canonicalKey ?? 'null'}.`
          : `Gemini structured extraction validated by Zod. Lang=${raw.language.primary}, urgency=${raw.urgency}, confidence=${raw.confidence}.`,
        modelUsed,
        engine.latencyMs,
      ),
    );

    const local = localExtract(maskedText);
    const audited = auditExtraction(maskedText, raw, security);
    auditEntries.push(
      makeAudit(
        'auditor',
        audited.version,
        audited.hallucinationsCaught > 0 ? 'hallucination_stripped' : 'grounding_verified',
        audited.corrections.length
          ? audited.corrections.join(' | ')
          : 'All non-null claims grounded in verbatim message evidence; coordinates gazetteer-verified or null.',
        'deterministic-verifier',
      ),
    );

    const priority = prioritizeReport({ audited, local, security, maskedText });
    auditEntries.push(
      makeAudit(
        'prioritizer',
        PROMPT_VERSIONS.prioritizer,
        'prioritize_and_flag',
        `Priority=${priority.priority} (score ${priority.score}, SLA ${priority.slaMinutes}m); rules=[${priority.ruleTriggers.join(', ')}]; needsHumanVerification=${priority.needsHumanVerification}${priority.verificationReasons.length ? `: ${priority.verificationReasons.join('; ')}` : ''}.`,
        'bounded-rules-v1.1',
      ),
    );

    const report: Report = {
      id: reportId,
      incidentId: '',
      receivedAt: inp.receivedAt ?? new Date().toISOString(),
      simulatedAt: inp.simulatedAt ?? null,
      channel: inp.channel ?? 'web',
      maskedText,
      security,
      extraction: audited.extraction,
      priority,
      engine,
      hallucinationsCaught: audited.hallucinationsCaught,
      hallucinationDetails: audited.corrections,
    };

    return { report, auditEntries };
  });
}
