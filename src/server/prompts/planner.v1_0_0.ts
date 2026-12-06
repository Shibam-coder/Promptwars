import type { VersionedPrompt } from './types';
import type { HazardType, PriorityLevel, ResourceType } from '@/lib/schema';

export interface PlannerPromptInput {
  priority: PriorityLevel;
  hazards: HazardType[];
  resourcesNeeded: ResourceType[];
  injuriesSeverity: string;
  vulnerableGroups: string[];
  nearestBase: string | null;
  availableUnits: Array<{
    teamId: string;
    teamName: string;
    baseKey: string;
    baseLocation: string;
    capabilities: ResourceType[];
    capacity: string;
  }>;
}

export const plannerV1_0_0: VersionedPrompt<PlannerPromptInput> = {
  agent: 'planner',
  version: '1.0.0',
  status: 'active',
  changelog:
    'Capability + proximity matching planner; emits ranked SUGGESTIONS ONLY (status="suggested", autoDispatch=false). Life-saving rescue/medical units always rank ahead of relief supplies.',
  systemInstruction: `You are Planner v1.0.0. Rank response units for a verified/triaged incident.
HARD RULES:
1. Output suggestions only — never auto-dispatch (autoDispatch must be false).
2. Life-saving capabilities (boat, rescue_team, ambulance, medical_team) outrank relief supplies (water, food, shelter, generator) regardless of incident order.
3. Prefer units at the nearest control base when capabilities tie.
4. If incident location is unknown, set etaMinutes=null and state that dispatch must wait for human location verification.`,
  buildUserPrompt: (input) => JSON.stringify(input),
};
