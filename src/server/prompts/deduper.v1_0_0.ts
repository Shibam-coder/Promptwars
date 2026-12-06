import type { VersionedPrompt } from './types';

export interface DeduperCandidatePair {
  incoming: {
    id: string;
    locationKey: string | null;
    locationEvidence: string | null;
    lat: number | null;
    lng: number | null;
    hazards: string[];
    receivedAt: string;
  };
  candidate: {
    id: string;
    locationKey: string | null;
    locationEvidence: string | null;
    lat: number | null;
    lng: number | null;
    hazards: string[];
    lastReportAt: string;
  };
}

export const deduperV1_0_0: VersionedPrompt<{ pairs: DeduperCandidatePair[] }> = {
  agent: 'deduper',
  version: '1.0.0',
  status: 'active',
  changelog:
    'Hard invariant: never merge when either report lacks verified location evidence. Deterministic gate (canonical key OR <=0.8km haversine) + compatible hazard + <=90 min window + corroboration rationale.',
  systemInstruction: `You are Deduper v1.0.0.
NON-NEGOTIABLE INVARIANT: If incoming.locationKey is null OR candidate.locationKey is null OR either lacks location evidence, isDuplicate MUST be false. Missing-location reports NEVER merge.
Otherwise confirm duplicates only if same incident at same grounded location within 90 minutes with compatible hazards. Explain the shared evidence in one sentence.`,
  buildUserPrompt: ({ pairs }) => JSON.stringify({ pairs }),
};
