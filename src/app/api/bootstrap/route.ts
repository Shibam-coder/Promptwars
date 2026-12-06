import { computeStats, getLatestEvalRun, listIncidents, listVerifiedMapIncidents } from '@/server/store/db';
import { getAiHealth } from '@/server/agents/gemini-client';
import { ensureSeededIfEmpty, getSimulationState } from '@/server/simulation/simulation-service';
import { listPublicGazetteer } from '@/server/knowledge/gazetteer';
import { listPromptRegistry, PROMPT_VERSIONS } from '@/server/prompts/registry';
import { handleApiError, jsonOk } from '@/server/http';
import type { TrustReport } from '@/lib/trust-types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureSeededIfEmpty();
    return jsonOk({
      incidents: listIncidents({ status: 'open' }),
      stats: computeStats(),
      ai: getAiHealth(),
      simulation: getSimulationState(),
      mapIncidents: listVerifiedMapIncidents(),
      gazetteer: listPublicGazetteer(),
      prompts: listPromptRegistry(),
      promptVersions: PROMPT_VERSIONS,
      latestTrust: getLatestEvalRun<TrustReport>(),
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
