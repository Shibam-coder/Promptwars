import { z } from 'zod';

export const LanguageCodeSchema = z.enum(['en', 'hi', 'bn', 'mixed']);
export type LanguageCode = z.infer<typeof LanguageCodeSchema>;

export const ScriptTypeSchema = z.enum(['latin', 'devanagari', 'bengali', 'mixed']);
export type ScriptType = z.infer<typeof ScriptTypeSchema>;

export const LanguageInfoSchema = z.object({
  primary: LanguageCodeSchema,
  detected: z.array(z.enum(['en', 'hi', 'bn'])),
  script: ScriptTypeSchema,
  label: z.string(),
});
export type LanguageInfo = z.infer<typeof LanguageInfoSchema>;

export const LocationPrecisionSchema = z.enum([
  'exact',
  'landmark',
  'locality',
  'district',
  'unknown',
]);
export type LocationPrecision = z.infer<typeof LocationPrecisionSchema>;

export const LocationSchema = z.object({
  rawText: z.string().nullable(),
  normalizedName: z.string().nullable(),
  canonicalKey: z.string().nullable(),
  district: z.string().nullable(),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  precision: LocationPrecisionSchema,
  evidence: z.string().nullable(),
});
export type LocationInfo = z.infer<typeof LocationSchema>;

export const UNKNOWN_LOCATION: LocationInfo = {
  rawText: null,
  normalizedName: null,
  canonicalKey: null,
  district: null,
  lat: null,
  lng: null,
  precision: 'unknown',
  evidence: null,
};

export const InjurySeveritySchema = z.enum([
  'none',
  'minor',
  'serious',
  'critical',
  'unknown',
]);
export type InjurySeverity = z.infer<typeof InjurySeveritySchema>;

export const InjuriesSchema = z.object({
  count: z.number().int().min(0).max(100000).nullable(),
  severity: InjurySeveritySchema,
  types: z.array(z.string()),
  evidence: z.string().nullable(),
});
export type InjuriesInfo = z.infer<typeof InjuriesSchema>;

export const VulnerableGroupSchema = z.enum([
  'children',
  'elderly',
  'pregnant',
  'disabled',
  'infants',
]);
export type VulnerableGroup = z.infer<typeof VulnerableGroupSchema>;

export const ResourceTypeSchema = z.enum([
  'boat',
  'rescue_team',
  'ambulance',
  'medical_team',
  'drinking_water',
  'dry_food',
  'shelter',
  'sandbags',
  'pump',
  'power_generator',
  'other',
]);
export type ResourceType = z.infer<typeof ResourceTypeSchema>;

export const ResourceNeedSchema = z.object({
  type: ResourceTypeSchema,
  quantity: z.number().int().min(1).max(10000).nullable(),
  note: z.string().nullable(),
});
export type ResourceNeed = z.infer<typeof ResourceNeedSchema>;

export const HazardTypeSchema = z.enum([
  'flood',
  'cyclone',
  'storm_surge',
  'structural_collapse',
  'electrocution',
  'trapped',
  'medical_emergency',
  'landslide',
  'fire',
  'infrastructure',
  'inquiry',
  'other',
  'unknown',
]);
export type HazardType = z.infer<typeof HazardTypeSchema>;

export const UrgencyLevelSchema = z.enum(['Critical', 'High', 'Medium', 'Low', 'Unknown']);
export type UrgencyLevel = z.infer<typeof UrgencyLevelSchema>;

export const PriorityLevelSchema = z.enum(['Critical', 'High', 'Medium', 'Low']);
export type PriorityLevel = z.infer<typeof PriorityLevelSchema>;

export const SuspicionSchema = z.object({
  isSuspicious: z.boolean(),
  score: z.number().min(0).max(1),
  flags: z.array(z.string()),
});
export type SuspicionInfo = z.infer<typeof SuspicionSchema>;

export const EvidenceSpansSchema = z.object({
  location: z.string().nullable(),
  people: z.string().nullable(),
  injuries: z.string().nullable(),
  urgency: z.string().nullable(),
});
export type EvidenceSpans = z.infer<typeof EvidenceSpansSchema>;

export const ExtractionSchema = z.object({
  language: LanguageInfoSchema,
  location: LocationSchema,
  peopleCount: z.number().int().min(0).max(100000).nullable(),
  vulnerableGroups: z.array(VulnerableGroupSchema),
  injuries: InjuriesSchema,
  hazards: z.array(HazardTypeSchema).min(1),
  resourcesNeeded: z.array(ResourceNeedSchema),
  urgency: UrgencyLevelSchema,
  confidence: z.number().min(0).max(1),
  reason: z.string().min(1).max(600),
  suspicion: SuspicionSchema,
  evidenceSpans: EvidenceSpansSchema,
});
export type Extraction = z.infer<typeof ExtractionSchema>;

export const PriorityDecisionSchema = z.object({
  priority: PriorityLevelSchema,
  score: z.number().min(0).max(100),
  slaMinutes: z.number().int().positive(),
  reason: z.string(),
  ruleTriggers: z.array(z.string()),
  needsHumanVerification: z.boolean(),
  verificationReasons: z.array(z.string()),
});
export type PriorityDecision = z.infer<typeof PriorityDecisionSchema>;

export const PlannerSuggestionSchema = z.object({
  rank: z.number().int().min(1),
  teamId: z.string(),
  teamName: z.string(),
  unitType: z.string(),
  baseLocation: z.string(),
  resources: z.array(z.string()),
  etaMinutes: z.number().int().nullable(),
  rationale: z.string(),
  status: z.literal('suggested'),
  autoDispatch: z.literal(false),
});
export type PlannerSuggestion = z.infer<typeof PlannerSuggestionSchema>;

export const AuditEntrySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  agent: z.string(),
  version: z.string(),
  action: z.string(),
  details: z.string(),
  model: z.string(),
  durationMs: z.number().nullable(),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const SecurityScanSchema = z.object({
  piiMaskedCount: z.number().int().min(0),
  piiTypes: z.array(z.string()),
  injectionDetected: z.boolean(),
  injectionScore: z.number().min(0).max(1),
  injectionPatterns: z.array(z.string()),
  htmlStripped: z.boolean(),
});
export type SecurityScan = z.infer<typeof SecurityScanSchema>;

export const EngineMetaSchema = z.object({
  extractor: z.string(),
  usedFallback: z.boolean(),
  fallbackReason: z.string().nullable(),
  latencyMs: z.number(),
});
export type EngineMeta = z.infer<typeof EngineMetaSchema>;

export const ReportSchema = z.object({
  id: z.string(),
  incidentId: z.string(),
  receivedAt: z.string(),
  simulatedAt: z.string().nullable(),
  channel: z.enum(['sms', 'whatsapp', 'web', 'voice', 'social', 'bulk']),
  maskedText: z.string(),
  security: SecurityScanSchema,
  extraction: ExtractionSchema,
  priority: PriorityDecisionSchema,
  engine: EngineMetaSchema,
  hallucinationsCaught: z.number().int().min(0),
  hallucinationDetails: z.array(z.string()),
});
export type Report = z.infer<typeof ReportSchema>;

export const IncidentStatusSchema = z.enum(['active', 'verified', 'rejected', 'resolved']);
export type IncidentStatus = z.infer<typeof IncidentStatusSchema>;

export const IncidentEditPatchSchema = z.object({
  locationKey: z.string().nullable().optional(),
  customLocationName: z.string().max(200).nullable().optional(),
  peopleCount: z.number().int().min(0).max(100000).nullable().optional(),
  injurySeverity: InjurySeveritySchema.optional(),
  injuryCount: z.number().int().min(0).max(100000).nullable().optional(),
  priority: PriorityLevelSchema.optional(),
  hazards: z.array(HazardTypeSchema).min(1).optional(),
  resourcesNeeded: z.array(ResourceTypeSchema).optional(),
  reason: z.string().max(600).optional(),
});
export type IncidentEditPatch = z.infer<typeof IncidentEditPatchSchema>;

export const IncidentSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastReportAt: z.string(),
  simulatedAt: z.string().nullable(),
  title: z.string(),
  location: LocationSchema,
  locationVerified: z.boolean(),
  hazards: z.array(HazardTypeSchema),
  priority: PriorityLevelSchema,
  score: z.number(),
  slaMinutes: z.number().int().positive(),
  reason: z.string(),
  verificationReasons: z.array(z.string()),
  needsHumanVerification: z.boolean(),
  status: IncidentStatusSchema,
  peopleCount: z.number().int().nullable(),
  peopleCountIsLowerBound: z.boolean(),
  injuries: InjuriesSchema,
  vulnerableGroups: z.array(VulnerableGroupSchema),
  resourcesNeeded: z.array(ResourceNeedSchema),
  languages: z.array(LanguageCodeSchema),
  confidence: z.number().min(0).max(1),
  isSuspicious: z.boolean(),
  suspicionFlags: z.array(z.string()),
  reportCount: z.number().int().min(1),
  reports: z.array(ReportSchema),
  suggestions: z.array(PlannerSuggestionSchema),
  planAcknowledged: z.boolean(),
  operatorPatch: IncidentEditPatchSchema.optional(),
  dedupRationale: z.string().nullable(),
  hallucinationsCaught: z.number().int().min(0),
  piiMaskedCount: z.number().int().min(0),
  audit: z.array(AuditEntrySchema),
});
export type Incident = z.infer<typeof IncidentSchema>;

export const IngestSingleSchema = z.object({
  text: z.string().min(1).max(4000),
  channel: z.enum(['sms', 'whatsapp', 'web', 'voice', 'social', 'bulk']).optional(),
  receivedAt: z.string().datetime().optional(),
  simulatedAt: z.string().datetime().nullable().optional(),
});

export const IngestBodySchema = z.union([
  IngestSingleSchema,
  z.object({
    messages: z
      .array(
        z.union([
          z.string().min(1).max(4000),
          IngestSingleSchema,
        ]),
      )
      .min(1)
      .max(100),
    channel: z.enum(['sms', 'whatsapp', 'web', 'voice', 'social', 'bulk']).optional(),
  }),
]);
export type IngestBody = z.infer<typeof IngestBodySchema>;

export const VerifyActionBodySchema = z.object({
  action: z.enum(['confirm', 'edit', 'reject', 'reopen', 'resolve', 'acknowledge-plan']),
  operatorNote: z.string().max(1000).optional(),
  patch: IncidentEditPatchSchema.optional(),
});
export type VerifyActionBody = z.infer<typeof VerifyActionBodySchema>;

export interface DashboardStats {
  total: number;
  active: number;
  verified: number;
  rejected: number;
  needsVerification: number;
  byPriority: Record<PriorityLevel, number>;
  mappedVerified: number;
  unmappedActive: number;
  totalReports: number;
  duplicatesMerged: number;
  piiMasked: number;
  hallucinationsCaught: number;
  promptInjectionsBlocked: number;
}

export interface AiHealth {
  configured: boolean;
  forcedLocal: boolean;
  circuitOpen: boolean;
  consecutiveFailures: number;
  model: string;
  mode: 'gemini' | 'local-fallback';
  label: string;
  lastError: string | null;
}
