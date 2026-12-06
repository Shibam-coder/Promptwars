import type { AgentName, VersionedPrompt } from './types';
import { extractorV1_0_0 } from './extractor.v1_0_0';
import { extractorV1_2_0 } from './extractor.v1_2_0';
import { prioritizerV1_0_0, prioritizerV1_1_0 } from './prioritizer.v1_1_0';
import { deduperV1_0_0 } from './deduper.v1_0_0';
import { plannerV1_0_0 } from './planner.v1_0_0';
import { auditorV1_0_0, auditorV1_1_0 } from './auditor.v1_1_0';

const ALL_PROMPTS: VersionedPrompt<any>[] = [
  extractorV1_0_0,
  extractorV1_2_0,
  prioritizerV1_0_0,
  prioritizerV1_1_0,
  deduperV1_0_0,
  plannerV1_0_0,
  auditorV1_0_0,
  auditorV1_1_0,
];

export const ACTIVE_PROMPTS: Record<AgentName, VersionedPrompt<any>> = {
  extractor: extractorV1_2_0,
  prioritizer: prioritizerV1_1_0,
  deduper: deduperV1_0_0,
  planner: plannerV1_0_0,
  auditor: auditorV1_1_0,
};

export const PROMPT_VERSIONS: Record<AgentName, string> = {
  extractor: extractorV1_2_0.version,
  prioritizer: prioritizerV1_1_0.version,
  deduper: deduperV1_0_0.version,
  planner: plannerV1_0_0.version,
  auditor: auditorV1_1_0.version,
};

export function listPromptRegistry() {
  return ALL_PROMPTS.map(({ agent, version, status, changelog }) => ({
    agent,
    version,
    status,
    changelog,
  }));
}
