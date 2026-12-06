import type {
  HazardType,
  LocationInfo,
  PlannerSuggestion,
  PriorityLevel,
  ResourceNeed,
  ResourceType,
  VulnerableGroup,
} from '@/lib/schema';
import { RESPONSE_UNITS, type ResponseUnit } from '../knowledge/response-units';
import { haversineKm } from '../knowledge/gazetteer';
import { RESOURCE_LABELS } from '@/lib/constants';
import { PROMPT_VERSIONS } from '../prompts/registry';

export interface PlannerInput {
  priority: PriorityLevel;
  hazards: HazardType[];
  resourcesNeeded: ResourceNeed[];
  injurySeverity: string;
  vulnerableGroups: VulnerableGroup[];
  location: LocationInfo;
  locationVerified: boolean;
}

const LIFE_SAVING: ResourceType[] = ['boat', 'rescue_team', 'ambulance', 'medical_team'];
const MITIGATION: ResourceType[] = ['sandbags', 'pump'];
const RELIEF: ResourceType[] = ['drinking_water', 'dry_food', 'shelter', 'power_generator', 'other'];

function tierWeight(t: ResourceType): number {
  if (LIFE_SAVING.includes(t)) return 30;
  if (MITIGATION.includes(t)) return 18;
  return 10;
}

/**
 * Planner v1.0.0 — SUGGESTIONS ONLY. Never auto-dispatches.
 * Orders capabilities life-saving first, then hazard mitigation, then relief supplies.
 */
export function planSuggestions(input: PlannerInput): PlannerSuggestion[] {
  if (input.hazards.length === 1 && input.hazards[0] === 'inquiry') return [];

  const neededSet = new Set<ResourceType>(input.resourcesNeeded.map((r) => r.type));
  if (input.priority === 'Critical' || input.priority === 'High') {
    if (input.hazards.includes('flood') || input.hazards.includes('storm_surge') || input.hazards.includes('trapped')) {
      neededSet.add('rescue_team');
    }
  }
  if (input.hazards.includes('storm_surge')) neededSet.add('sandbags');

  const orderedNeeded = [...LIFE_SAVING, ...MITIGATION, ...RELIEF].filter((t) => neededSet.has(t));
  if (orderedNeeded.length === 0) return [];

  const hasCoords = input.location.lat !== null && input.location.lng !== null;

  const scored = RESPONSE_UNITS.map((unit) => {
    const covered = orderedNeeded.filter((t) => unit.capabilities.includes(t));
    if (covered.length === 0) return null;
    const capScore = covered.reduce((sum, t) => sum + tierWeight(t), 0);
    const distKm = hasCoords
      ? haversineKm(unit.lat, unit.lng, input.location.lat!, input.location.lng!)
      : null;
    const proximityScore = distKm === null ? 0 : Math.max(0, 40 - distKm * 1.2);
    const baseBonus = distKm !== null && distKm < 8 ? 10 : 0;
    return { unit, covered, distKm, total: capScore + proximityScore + baseBonus };
  })
    .filter((x): x is { unit: ResponseUnit; covered: ResourceType[]; distKm: number | null; total: number } => x !== null)
    .sort((a, b) => b.total - a.total);

  const chosen: typeof scored = [];
  const coveredSoFar = new Set<ResourceType>();
  const usedBase = new Set<string>();

  for (const cand of scored) {
    if (chosen.length >= 3) break;
    const newCoverage = cand.covered.filter((t) => !coveredSoFar.has(t));
    const hasLifeSaving = cand.covered.some((t) => LIFE_SAVING.includes(t));
    if (newCoverage.length === 0 && chosen.length > 0 && !hasLifeSaving) continue;
    // Avoid recommending 3 units from the exact same base when alternatives cover same tier.
    if (usedBase.has(cand.unit.baseKey) && newCoverage.length === 0) continue;
    chosen.push(cand);
    cand.covered.forEach((t) => coveredSoFar.add(t));
    usedBase.add(cand.unit.baseKey);
    if (orderedNeeded.every((t) => coveredSoFar.has(t)) && chosen.length >= 1) break;
  }

  return chosen.map((cand, idx) => {
    const etaMinutes =
      cand.distKm === null
        ? null
        : Math.round((cand.distKm / cand.unit.roadSpeedKmh) * 60 * 1.35 + 8);

    const proximityText =
      cand.distKm === null
        ? 'Location unverified — ETA withheld until operator confirms location.'
        : `${cand.distKm.toFixed(1)} km straight-line from ${cand.unit.baseName} (est. ETA ~${etaMinutes} min incl. mobilization & road/water detour).`;

    const rationale = [
      `Covers ${cand.covered.map((t) => RESOURCE_LABELS[t]).join(' + ')} [${cand.unit.capacity}].`,
      proximityText,
      input.locationVerified
        ? 'SUGGESTION ONLY — human operator must manually authorize & dispatch.'
        : 'SUGGESTION ONLY — hold dispatch until human verification is complete.',
    ].join(' ');

    return {
      rank: idx + 1,
      teamId: cand.unit.teamId,
      teamName: cand.unit.teamName,
      unitType: cand.unit.unitType,
      baseLocation: cand.unit.baseName,
      resources: cand.covered.map((t) => RESOURCE_LABELS[t]),
      etaMinutes,
      rationale,
      status: 'suggested' as const,
      autoDispatch: false as const,
    };
  });
}

export const PLANNER_VERSION = PROMPT_VERSIONS.planner;
