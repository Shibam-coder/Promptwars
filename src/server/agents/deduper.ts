import type { Extraction, HazardType, Incident } from '@/lib/schema';
import { haversineKm } from '../knowledge/gazetteer';
import { PROMPT_VERSIONS } from '../prompts/registry';

export const DEDUP_WINDOW_MS = 90 * 60 * 1000; // 90 minutes
export const DEDUP_MAX_DISTANCE_KM = 0.8;

export interface DedupCheckInput {
  extraction: Extraction;
  eventTimeMs: number;
  candidates: Array<
    Pick<Incident, 'id' | 'location' | 'hazards' | 'lastReportAt' | 'status' | 'reportCount' | 'simulatedAt'>
  >;
}

export interface DedupMatch {
  incidentId: string;
  rationale: string;
}

const WATER_FAMILY = new Set<HazardType>(['flood', 'storm_surge', 'trapped']);

function hazardsCompatible(a: HazardType[], b: HazardType[]): { ok: boolean; shared: string[] } {
  if (a.includes('inquiry') !== b.includes('inquiry')) return { ok: false, shared: [] };
  const shared = a.filter((h) => b.includes(h) && h !== 'unknown' && h !== 'other');
  if (shared.length > 0) return { ok: true, shared };
  const aWater = a.some((h) => WATER_FAMILY.has(h));
  const bWater = b.some((h) => WATER_FAMILY.has(h));
  if (aWater && bWater) return { ok: true, shared: ['flood/storm/trapped family'] };
  return { ok: false, shared: [] };
}

/**
 * Deduper v1.0.0
 * HARD INVARIANT: NEVER merge when either report lacks verified location evidence.
 */
export function findDuplicateIncident({ extraction, eventTimeMs, candidates }: DedupCheckInput): DedupMatch | null {
  const loc = extraction.location;

  // Gate 1: Missing location evidence on incoming report => NEVER merge.
  if (!loc.canonicalKey || !loc.evidence || loc.lat === null || loc.lng === null || loc.precision === 'unknown') {
    return null;
  }

  let best: { match: DedupMatch; timeDiff: number } | null = null;

  for (const cand of candidates) {
    if (cand.status === 'rejected' || cand.status === 'resolved') continue;
    const cLoc = cand.location;

    // Gate 2: Candidate MUST also have verified/grounded location evidence.
    if (!cLoc.canonicalKey || !cLoc.evidence || cLoc.lat === null || cLoc.lng === null) continue;

    // Gate 3: Location equivalence (same canonical key OR <= 0.8 km haversine).
    const distKm = haversineKm(loc.lat, loc.lng, cLoc.lat, cLoc.lng);
    const sameKey = loc.canonicalKey === cLoc.canonicalKey;
    if (!sameKey && distKm > DEDUP_MAX_DISTANCE_KM) continue;

    // Gate 4: Rolling 90-minute incident window (uses simulated clock during replay).
    const candTime = Date.parse(cand.simulatedAt ?? cand.lastReportAt);
    const timeDiff = Math.abs(eventTimeMs - candTime);
    if (!Number.isFinite(timeDiff) || timeDiff > DEDUP_WINDOW_MS) continue;

    // Gate 5: Compatible hazard profile.
    const compat = hazardsCompatible(extraction.hazards, cand.hazards);
    if (!compat.ok) continue;

    if (!best || timeDiff < best.timeDiff) {
      best = {
        timeDiff,
        match: {
          incidentId: cand.id,
          rationale: `Corroborating report #${cand.reportCount + 1}: same grounded location "${
            cLoc.normalizedName
          }" (${sameKey ? 'same canonical place' : `${distKm.toFixed(2)} km apart`}), shared ${compat.shared.join(
            '/',
          )}, within ${Math.round(timeDiff / 60000)} min (<=90 min window).`,
        },
      };
    }
  }

  return best?.match ?? null;
}

export const DEDUPER_VERSION = PROMPT_VERSIONS.deduper;
