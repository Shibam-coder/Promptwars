import type { VersionedPrompt } from './types';
import { INJECTION_DEFENSE_DIRECTIVE, ZERO_HALLUCINATION_DIRECTIVE } from './types';

export interface ExtractorPromptInput {
  wrappedReport: string;
  gazetteerKeys: Array<{ key: string; name: string; district: string }>;
}

/**
 * v1.0.0 (deprecated baseline): flat language tag, no vulnerable groups, basic suspicion flag.
 * Retained for reproducibility of older audit logs and A/B regression comparisons.
 */
export const extractorV1_0_0: VersionedPrompt<ExtractorPromptInput> = {
  agent: 'extractor',
  version: '1.0.0',
  status: 'deprecated',
  changelog: 'Initial single-message extraction prompt (flat language string, no vulnerable groups or structured suspicion flags).',
  systemInstruction: [
    'You are the Extractor agent in a disaster control-room triage system.',
    INJECTION_DEFENSE_DIRECTIVE,
    ZERO_HALLUCINATION_DIRECTIVE,
    'Extract language, location, peopleCount, injuries, resourcesNeeded, urgency, confidence and reason as strict JSON.',
  ].join('\n\n'),
  buildUserPrompt: ({ wrappedReport, gazetteerKeys }) =>
    `Known West Bengal gazetteer keys (use canonicalKey only if the place is explicitly named):\n${JSON.stringify(
      gazetteerKeys,
    )}\n\nExtract from:\n${wrappedReport}`,
};
