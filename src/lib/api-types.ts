import type { AiHealth, AuditEntry, DashboardStats, Incident, LocationPrecision } from './schema';
import type { TrustReport } from './trust-types';
export type AgentName = 'extractor' | 'prioritizer' | 'deduper' | 'planner' | 'auditor';

export interface PublicPlace {
  key: string;
  name: string;
  bn: string;
  hi: string;
  district: string;
  lat: number;
  lng: number;
  precision: LocationPrecision;
  nearestBase: string;
}

export interface PromptRegistryItem {
  agent: AgentName;
  version: string;
  status: 'active' | 'deprecated';
  changelog: string;
}

export interface SimStateClient {
  cursor: number;
  total: number;
  speed: number;
  playing: boolean;
  completed: boolean;
  currentMinute: number;
  totalMinutes: number;
  currentClockIst: string;
  phase: string;
  nextEvent: {
    index: number;
    minuteOffset: number;
    clockIst: string;
    simulatedAt: string;
    channel: string;
    text: string;
    phase: string;
    operatorHint: string;
  } | null;
  recentEvents: Array<{
    index: number;
    minuteOffset: number;
    clockIst: string;
    simulatedAt: string;
    channel: string;
    text: string;
    phase: string;
    operatorHint: string;
  }>;
}

export interface BootstrapResponse {
  incidents: Incident[];
  stats: DashboardStats;
  ai: AiHealth;
  simulation: SimStateClient;
  mapIncidents: Incident[];
  gazetteer: PublicPlace[];
  prompts: PromptRegistryItem[];
  promptVersions: Record<AgentName, string>;
  latestTrust: TrustReport | null;
  serverTime: string;
}

export interface GlobalAuditEntry extends AuditEntry {
  incidentId: string | null;
  reportId: string | null;
}
