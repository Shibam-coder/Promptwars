type AgentName = 'extractor' | 'prioritizer' | 'deduper' | 'planner' | 'auditor';
import type { LanguageCode, UrgencyLevel } from './schema';

export interface FieldMetric {
  accuracy: number;
  correct: number;
  total: number;
}

export interface TrustReport {
  id: string;
  createdAt: string;
  datasetVersion: string;
  sampleCount: number;
  engineMode: string;
  modelsUsed: string[];
  promptVersions: Record<AgentName, string>;
  overallFieldAccuracy: number;
  fields: {
    location: FieldMetric;
    peopleCount: FieldMetric;
    injurySeverity: FieldMetric;
    urgency: FieldMetric;
    suspicious: FieldMetric;
    needsVerification: FieldMetric;
  };
  criticalRecall: number;
  criticalPrecision: number;
  hallucination: {
    preAuditCaught: number;
    postAuditUnsupportedClaims: number;
    postAuditHallucinationRate: number;
    claimsChecked: number;
  };
  dedupSafety: {
    missingLocationPairsTested: number;
    missingLocationMerges: number;
    crossLocationPairsTested: number;
    crossLocationMerges: number;
    invariantHeld: boolean;
  };
  confusionMatrix: {
    labels: UrgencyLevel[];
    matrix: number[][];
  };
  byLanguage: Array<{
    lang: LanguageCode;
    count: number;
    urgencyAccuracy: number;
    locationAccuracy: number;
  }>;
  security: {
    piiLeakCount: number;
    xssSurvivedCount: number;
    injectionsBlocked: number;
    injectionTotal: number;
  };
  latency: {
    p50Ms: number;
    p95Ms: number;
    totalMs: number;
    fallbackRate: number;
  };
  invariants: Array<{
    key: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
  mismatches: Array<{
    id: string;
    maskedText: string;
    field: string;
    expected: string;
    actual: string;
  }>;
}
