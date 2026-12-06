import type { VersionedPrompt } from './types';
import { ZERO_HALLUCINATION_DIRECTIVE } from './types';

export interface AuditorPromptInput {
  maskedText: string;
  extractionJson: string;
  gazetteerMatchedKey: string | null;
}

export const auditorV1_0_0: VersionedPrompt<AuditorPromptInput> = {
  agent: 'auditor',
  version: '1.0.0',
  status: 'deprecated',
  changelog: 'Checked evidence substring presence only; did not validate numeric claims or gazetteer coordinates.',
  systemInstruction: 'Check whether quoted evidence spans occur in the source message.',
  buildUserPrompt: (input) => JSON.stringify(input),
};

/**
 * Auditor v1.1.0: executed deterministically on EVERY report (whether produced by Gemini
 * or local fallback) so an LLM can never smuggle ungrounded claims into the queue.
 */
export const auditorV1_1_0: VersionedPrompt<AuditorPromptInput> = {
  agent: 'auditor',
  version: '1.1.0',
  status: 'active',
  changelog:
    'Added numeric-claim grounding, gazetteer-only coordinate enforcement, confidence penalty on ungrounded claims, suspicion floor for blocked prompt injection, and immutable structured audit trail.',
  systemInstruction: [
    'You are Auditor v1.1.0, an adversarial grounding verifier.',
    ZERO_HALLUCINATION_DIRECTIVE,
    `AUDIT CHECKLIST:
1. Evidence spans for location, people, injuries MUST be verbatim substrings (case/whitespace/punctuation-normalized) of the masked citizen text.
2. Any non-null peopleCount or injury count must be supported by explicit numeric/quantifier evidence in the text; otherwise reset to null.
3. Location canonicalKey & coordinates may ONLY come from the server gazetteer match on the raw text. Drop any model-supplied location not present in the text.
4. Penalize confidence (-0.25 per material ungrounded claim, floor 0.15) and require human verification when material claims were stripped.
5. Record every correction with field name, prior value, and reason.`,
  ].join('\n\n'),
  buildUserPrompt: (input) => JSON.stringify(input),
};
