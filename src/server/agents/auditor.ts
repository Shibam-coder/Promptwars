import { UNKNOWN_LOCATION, type Extraction, type SecurityScan } from '@/lib/schema';
import { matchGazetteer, placeToLocation } from '../knowledge/gazetteer';
import { normalizeForMatching } from '../security/sanitize';
import { extractPeopleCount, localExtract } from './local-extractor';
import { PROMPT_VERSIONS } from '../prompts/registry';

export interface AuditResult {
  extraction: Extraction;
  hallucinationsCaught: number;
  corrections: string[];
  materialViolation: boolean;
  agent: string;
  version: string;
}

function containsSpan(sourceNormalized: string, span: string | null): boolean {
  if (!span) return false;
  const norm = normalizeForMatching(span);
  if (!norm) return false;
  return sourceNormalized.includes(norm);
}

/**
 * Auditor v1.1.0 — deterministic grounding gate executed on EVERY extraction
 * (Gemini or local fallback). Unknown stays unknown; ungrounded claims are stripped.
 */
export function auditExtraction(maskedText: string, candidate: Extraction, security: SecurityScan): AuditResult {
  const ex: Extraction = structuredClone(candidate);
  const corrections: string[] = [];
  let hallucinationsCaught = 0;
  let materialViolation = false;

  const sourceNorm = normalizeForMatching(maskedText);
  const localGroundTruth = localExtract(maskedText);

  // 1) Location grounding: coordinates and canonical keys come ONLY from server gazetteer.
  const gaz = matchGazetteer(maskedText);
  if (gaz) {
    const authoritative = placeToLocation(gaz.place, gaz.evidence, gaz.evidence);
    if (
      ex.location.canonicalKey !== authoritative.canonicalKey ||
      ex.location.lat !== authoritative.lat ||
      ex.location.lng !== authoritative.lng
    ) {
      if (ex.location.canonicalKey && ex.location.canonicalKey !== authoritative.canonicalKey) {
        corrections.push(
          `Location corrected from "${ex.location.normalizedName ?? ex.location.canonicalKey}" to gazetteer-grounded "${authoritative.normalizedName}" ("${gaz.evidence}").`,
        );
      }
    }
    ex.location = authoritative;
    ex.evidenceSpans.location = gaz.evidence;
  } else {
    // No gazetteer match: coordinates MUST be null. Keep raw place phrase ONLY if literally quoted.
    const claimedSomething =
      ex.location.canonicalKey !== null ||
      ex.location.lat !== null ||
      ex.location.lng !== null ||
      ex.location.normalizedName !== null ||
      ex.location.district !== null;

    const quotedRaw =
      ex.location.evidence && containsSpan(sourceNorm, ex.location.evidence)
        ? ex.location.evidence
        : ex.location.rawText && containsSpan(sourceNorm, ex.location.rawText)
          ? ex.location.rawText
          : null;

    if (quotedRaw && !gaz) {
      if (ex.location.lat !== null || ex.location.lng !== null || ex.location.canonicalKey !== null || ex.location.district !== null) {
        hallucinationsCaught += 1;
        materialViolation = true;
        corrections.push(
          `Removed unverified coordinates/canonical mapping for ungazetteered place "${quotedRaw}"; kept verbatim phrase only, coordinates null.`,
        );
      }
      ex.location = {
        ...UNKNOWN_LOCATION,
        rawText: quotedRaw,
        normalizedName: quotedRaw,
        precision: 'locality',
        evidence: quotedRaw,
      };
      ex.evidenceSpans.location = quotedRaw;
    } else if (claimedSomething) {
      hallucinationsCaught += 1;
      materialViolation = true;
      corrections.push(
        `Stripped ungrounded location claim "${ex.location.normalizedName ?? ex.location.rawText ?? 'coordinates'}" — not present in message or gazetteer.`,
      );
      ex.location = { ...UNKNOWN_LOCATION };
      ex.evidenceSpans.location = null;
    } else {
      ex.location = { ...UNKNOWN_LOCATION };
      ex.evidenceSpans.location = null;
    }
  }

  // 2) People count grounding: must have explicit numeric/quantifier evidence in message.
  const localPeople = extractPeopleCount(maskedText);
  if (ex.peopleCount !== null) {
    const spanOk = containsSpan(sourceNorm, ex.evidenceSpans.people);
    if (localPeople.count !== null) {
      if (ex.peopleCount !== localPeople.count) {
        corrections.push(`Headcount reconciled to explicit message evidence "${localPeople.evidence}" (${localPeople.count}).`);
        ex.peopleCount = localPeople.count;
      }
      ex.evidenceSpans.people = localPeople.evidence;
    } else if (
      !spanOk ||
      (/\b(amader|we are all|family|onek|many|lots)\b/i.test(maskedText) && !/\d/.test(maskedText) && ex.peopleCount > 1)
    ) {
      hallucinationsCaught += 1;
      materialViolation = true;
      corrections.push(`Stripped ungrounded peopleCount=${ex.peopleCount} — no explicit count stated in message (unknown stays null).`);
      ex.peopleCount = null;
      ex.evidenceSpans.people = null;
    }
  } else if (localPeople.count !== null) {
    ex.peopleCount = localPeople.count;
    ex.evidenceSpans.people = localPeople.evidence;
  }

  // 3) Injury count & severity grounding.
  if (ex.injuries.count !== null && ex.injuries.count > 0) {
    const spanOk = containsSpan(sourceNorm, ex.evidenceSpans.injuries) || containsSpan(sourceNorm, ex.injuries.evidence);
    if (!spanOk && localGroundTruth.injuries.count === null) {
      hallucinationsCaught += 1;
      materialViolation = true;
      corrections.push(`Stripped ungrounded injuries.count=${ex.injuries.count} — no injury count evidence in message.`);
      ex.injuries.count = null;
    } else if (localGroundTruth.injuries.count !== null && localGroundTruth.injuries.count > 0) {
      ex.injuries.count = localGroundTruth.injuries.count;
    }
  }
  if (ex.injuries.severity !== 'unknown' && ex.injuries.severity !== 'none') {
    const spanOk = containsSpan(sourceNorm, ex.evidenceSpans.injuries) || containsSpan(sourceNorm, ex.injuries.evidence);
    if (!spanOk && localGroundTruth.injuries.severity === 'unknown') {
      hallucinationsCaught += 1;
      materialViolation = true;
      corrections.push(`Downgraded ungrounded injury severity "${ex.injuries.severity}" to "unknown" — no injury evidence quoted.`);
      ex.injuries.severity = 'unknown';
      ex.injuries.types = [];
      ex.injuries.count = null;
      ex.injuries.evidence = null;
    }
  }

  // 4) Validate every quoted evidence span against the source text.
  for (const key of ['location', 'people', 'injuries', 'urgency'] as const) {
    const span = ex.evidenceSpans[key];
    if (span && !containsSpan(sourceNorm, span)) {
      corrections.push(`Dropped non-verbatim evidenceSpans.${key} ("${span.slice(0, 60)}") not found in source text.`);
      ex.evidenceSpans[key] = null;
    }
  }

  // 5) Prompt-injection / XSS security floor on suspicion.
  if (security.injectionDetected) {
    const injFlags = security.injectionPatterns.map((p) => `prompt_injection:${p}`);
    ex.suspicion.flags = Array.from(new Set([...ex.suspicion.flags, ...injFlags]));
    ex.suspicion.score = Math.max(ex.suspicion.score, security.injectionScore);
    ex.suspicion.isSuspicious = true;
    // An injection attack can never force confidence high.
    ex.confidence = Math.min(ex.confidence, 0.35);
  }
  if (localGroundTruth.suspicion.flags.length) {
    ex.suspicion.flags = Array.from(new Set([...ex.suspicion.flags, ...localGroundTruth.suspicion.flags]));
    ex.suspicion.score = Math.max(ex.suspicion.score, localGroundTruth.suspicion.score);
    if (ex.suspicion.score >= 0.4) ex.suspicion.isSuspicious = true;
  }

  // 6) Confidence penalty for caught hallucinations.
  if (hallucinationsCaught > 0) {
    const penalized = Math.max(0.15, ex.confidence - 0.25 * hallucinationsCaught);
    corrections.push(`Confidence penalized ${ex.confidence.toFixed(2)} -> ${penalized.toFixed(2)} after stripping ${hallucinationsCaught} ungrounded claim(s).`);
    ex.confidence = Number(penalized.toFixed(2));
  }

  // 7) Ensure reason never leaks markup/control characters.
  ex.reason = ex.reason.replace(/<[^>]*>/g, '').slice(0, 600).trim() || localGroundTruth.reason;

  return {
    extraction: ex,
    hallucinationsCaught,
    corrections,
    materialViolation,
    agent: 'auditor',
    version: PROMPT_VERSIONS.auditor,
  };
}
