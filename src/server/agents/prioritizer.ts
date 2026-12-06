import {
  type Extraction,
  type PriorityDecision,
  type PriorityLevel,
  type SecurityScan,
  type UrgencyLevel,
} from '@/lib/schema';
import { PRIORITY_META } from '@/lib/constants';
import type { AuditResult } from './auditor';
import { PROMPT_VERSIONS } from '../prompts/registry';

const RANK: Record<UrgencyLevel, number> = { Low: 1, Medium: 2, High: 3, Critical: 4, Unknown: 0 };
const FROM_RANK: Record<number, PriorityLevel> = { 1: 'Low', 2: 'Medium', 3: 'High', 4: 'Critical' };

export interface PrioritizeInput {
  audited: AuditResult;
  local: Extraction;
  security: SecurityScan;
  maskedText: string;
}

/**
 * Prioritizer v1.1.0 — bounded decision rules.
 * - Life-safety floor: never rank below the deterministic local engine's grounded urgency.
 * - Suspicion ceiling: prank/injection reports cannot self-inflate to Critical/High unless
 *   independent verbatim life-safety signals exist in the raw text.
 */
export function prioritizeReport({ audited, local, security }: PrioritizeInput): PriorityDecision {
  const ex = audited.extraction;
  const verificationReasons: string[] = [];
  const ruleTriggers: string[] = [];

  const localRank = RANK[local.urgency] || 1;
  const aiRank = RANK[ex.urgency] || 1;
  let finalRank = Math.max(localRank, aiRank, 1);

  const severeSuspicion = ex.suspicion.score >= 0.55 || security.injectionDetected;
  const hasHazardLifeThreat = local.hazards.some((h) =>
    ['trapped', 'electrocution', 'structural_collapse', 'storm_surge'].includes(h),
  );
  const hasIndependentLifeThreat = security.injectionDetected
    ? hasHazardLifeThreat
    : hasHazardLifeThreat || local.injuries.severity === 'critical';

  if (severeSuspicion && !hasIndependentLifeThreat) {
    finalRank = Math.min(finalRank, ex.suspicion.flags.some((f) => f === 'prank_or_test_language' || f === 'promotional_spam') || (security.injectionDetected && ex.peopleCount === null && ex.injuries.severity === 'unknown') ? 1 : 2);
    ruleTriggers.push('suspicion_ceiling_applied');
  }

  if (ex.hazards.includes('inquiry') && !local.hazards.some((h) => h !== 'inquiry')) {
    finalRank = 1;
    ruleTriggers.push('general_inquiry');
  }

  const priority: PriorityLevel = FROM_RANK[finalRank];
  if (RANK[ex.urgency] > finalRank && ex.urgency !== 'Unknown') {
    ruleTriggers.push(`urgency_capped_from_${ex.urgency}`);
    ex.urgency = priority;
  }

  if (localRank >= 3) ruleTriggers.push(`life_safety_floor:${local.urgency}`);
  if (ex.vulnerableGroups.length > 0 && finalRank >= 2) ruleTriggers.push(`vulnerable_groups:${ex.vulnerableGroups.join('+')}`);
  if (ex.injuries.severity === 'critical' || ex.injuries.severity === 'serious') ruleTriggers.push(`injury:${ex.injuries.severity}`);
  if (Math.abs(localRank - aiRank) >= 2 && aiRank > 0 && localRank > 0) ruleTriggers.push('ai_local_urgency_disagreement');

  // Score 0..100
  const baseScore: Record<PriorityLevel, number> = { Critical: 86, High: 66, Medium: 42, Low: 18 };
  let score = baseScore[priority];
  if (ex.vulnerableGroups.length > 0) score += 5;
  if (ex.peopleCount !== null && ex.peopleCount >= 5) score += 3;
  if (ex.location.canonicalKey) score += 3;
  score += Math.round((ex.confidence - 0.5) * 8);
  if (!ex.location.canonicalKey && finalRank >= 3) score -= 8;
  if (ex.suspicion.score >= 0.4) score -= 10;
  score = Math.max(1, Math.min(100, score));

  // Human verification triggers
  if (ex.confidence < 0.65) {
    verificationReasons.push(`Low extraction confidence (${Math.round(ex.confidence * 100)}% < 65%)`);
  }
  if (finalRank >= 3 && !ex.location.canonicalKey) {
    verificationReasons.push(
      ex.location.rawText
        ? `Location "${ex.location.rawText}" is not gazetteer-verified (coordinates unknown)`
        : 'Location missing on urgent report — callback/landmark verification needed',
    );
  }
  if (ex.suspicion.isSuspicious || ex.suspicion.score >= 0.45) {
    verificationReasons.push(`Suspicious indicators: ${ex.suspicion.flags.join(', ') || 'high anomaly score'}`);
  }
  if (security.injectionDetected) {
    verificationReasons.push(`Prompt-injection blocked (${security.injectionPatterns.join(', ')}) — verify authenticity`);
  }
  if (ex.urgency === 'Unknown' || ex.hazards.includes('unknown') || (ex.hazards.includes('other') && ex.resourcesNeeded.length === 0 && ex.injuries.severity === 'unknown')) {
    verificationReasons.push('Unclear hazard or urgency — operator interpretation required');
  }
  if (audited.materialViolation) {
    verificationReasons.push(`Auditor stripped ${audited.hallucinationsCaught} ungrounded AI claim(s) — review source text`);
  }
  if (ruleTriggers.includes('ai_local_urgency_disagreement')) {
    verificationReasons.push(`Urgency disagreement (local=${local.urgency}, AI=${ex.urgency})`);
  }

  // Compose clear operator reason on every card
  const unknownNotes: string[] = [];
  if (ex.peopleCount === null && finalRank >= 2) unknownNotes.push('headcount unknown');
  if (!ex.location.canonicalKey && finalRank >= 2 && !ex.hazards.includes('inquiry')) unknownNotes.push('location unverified');

  const reason = [
    `${priority} priority (score ${score}/100, SLA ${PRIORITY_META[priority].slaMinutes} min). `,
    ex.reason,
    unknownNotes.length ? ` Caution: ${unknownNotes.join('; ')}.` : '',
  ]
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    priority,
    score,
    slaMinutes: PRIORITY_META[priority].slaMinutes,
    reason,
    ruleTriggers: Array.from(new Set(ruleTriggers)),
    needsHumanVerification: verificationReasons.length > 0,
    verificationReasons,
  };
}

export const PRIORITIZER_VERSION = PROMPT_VERSIONS.prioritizer;
