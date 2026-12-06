import type { VersionedPrompt } from './types';
import type { Extraction } from '@/lib/schema';

export interface PrioritizerPromptInput {
  extraction: Extraction;
  deterministicFloor: string;
  ceiling: string;
}

export const prioritizerV1_0_0: VersionedPrompt<PrioritizerPromptInput> = {
  agent: 'prioritizer',
  version: '1.0.0',
  status: 'deprecated',
  changelog: 'Initial priority rubric without bounded ceilings or verification reason taxonomy.',
  systemInstruction:
    'Rank disaster reports into Critical / High / Medium / Low with a short operator reason and whether human verification is needed.',
  buildUserPrompt: ({ extraction }) => JSON.stringify(extraction),
};

/**
 * Prioritizer v1.1.0: deterministic rule engine is authoritative for life-safety floors
 * and suspicion ceilings; Gemini (when available) may only refine the operator rationale
 * within the bounded [floor, ceiling] window. This prevents LLM mood swings on life safety.
 */
export const prioritizerV1_1_0: VersionedPrompt<PrioritizerPromptInput> = {
  agent: 'prioritizer',
  version: '1.1.0',
  status: 'active',
  changelog:
    'Added life-safety floor, suspicion ceiling, SLA windows, vulnerable-group escalation, and mandatory verification triggers (confidence <0.65, missing location on Critical/High, suspicion >=0.45).',
  systemInstruction: `You are Prioritizer v1.1.0. Produce a concise operator-facing priority rationale.
Rules (deterministic guardrails are authoritative):
- Priority MUST stay between the provided floor and ceiling.
- Critical SLA <=15 min; High <=60 min; Medium <=240 min; Low <=720 min.
- Always explain WHY using extracted evidence and explicitly note Unknown fields that block safe action.
- Suggestions never auto-dispatch.`,
  buildUserPrompt: ({ extraction, deterministicFloor, ceiling }) =>
    `Extraction:\n${JSON.stringify(extraction)}\nAllowed priority window: floor=${deterministicFloor}, ceiling=${ceiling}. Return a 1-2 sentence reason.`,
};
