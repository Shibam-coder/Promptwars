import 'server-only';
import { randomUUID } from 'node:crypto';
import {
  UNKNOWN_LOCATION,
  type AuditEntry,
  type HazardType,
  type Incident,
  type IncidentEditPatch,
  type InjurySeverity,
  type LanguageCode,
  type PriorityLevel,
  type Report,
  type ResourceNeed,
  type VerifyActionBody,
  type VulnerableGroup,
} from '@/lib/schema';
import { PRIORITY_META, HAZARD_LABELS, RESOURCE_LABELS } from '@/lib/constants';
import { runPipeline, type PipelineInput } from '../agents/pipeline';
import { findDuplicateIncident } from '../agents/deduper';
import { planSuggestions } from '../agents/planner';
import { PROMPT_VERSIONS } from '../prompts/registry';
import { getPlaceByKey, placeToLocation } from '../knowledge/gazetteer';
import {
  appendAuditEntries,
  getIncidentById,
  listIncidents,
  upsertIncident,
} from '../store/db';

const SEVERITY_RANK: Record<InjurySeverity, number> = {
  none: 0,
  unknown: 1,
  minor: 2,
  serious: 3,
  critical: 4,
};

const PRIORITY_RANK: Record<PriorityLevel, number> = { Low: 1, Medium: 2, High: 3, Critical: 4 };

function audit(agent: string, version: string, action: string, details: string, model = 'deterministic'): AuditEntry {
  return {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    agent,
    version,
    action,
    details,
    model,
    durationMs: null,
  };
}

function buildTitle(locationName: string | null, hazards: HazardType[]): string {
  const primaryHazard = hazards.find((h) => !['unknown', 'other', 'inquiry'].includes(h)) ?? hazards[0] ?? 'unknown';
  const hazardLabel = HAZARD_LABELS[primaryHazard];
  return locationName ? `${hazardLabel} — ${locationName}` : `${hazardLabel} — Location unknown`;
}

/** Aggregates corroborating reports without ever inventing unknown values. */
export function refreshIncidentAggregate(incident: Incident, operatorReason?: string): Incident {
  const reports = incident.reports;
  const extractions = reports.map((r) => r.extraction);

  const hazards = Array.from(new Set(extractions.flatMap((e) => e.hazards))) as HazardType[];
  const vulnerableGroups = Array.from(
    new Set(extractions.flatMap((e) => e.vulnerableGroups)),
  ) as VulnerableGroup[];
  const languages = Array.from(new Set(extractions.map((e) => e.language.primary))) as LanguageCode[];

  const counts = extractions.map((e) => e.peopleCount).filter((n): n is number => n !== null);
  const peopleCount = counts.length ? Math.max(...counts) : null;
  const peopleCountIsLowerBound = reports.some((r) =>
    /more than|over|above|besi|beshi|jyada|zyada|अधिक|বেশি/i.test(r.extraction.evidenceSpans.people ?? ''),
  );

  let injuries = extractions[0].injuries;
  for (const e of extractions) {
    if (SEVERITY_RANK[e.injuries.severity] > SEVERITY_RANK[injuries.severity]) {
      injuries = e.injuries;
    }
  }
  const injuryCounts = extractions.map((e) => e.injuries.count).filter((n): n is number => n !== null);
  injuries = {
    ...injuries,
    count: injuries.severity === 'none' ? 0 : injuryCounts.length ? Math.max(...injuryCounts) : null,
    types: Array.from(new Set(extractions.flatMap((e) => e.injuries.types))),
  };

  const resourceMap = new Map<string, ResourceNeed>();
  for (const e of extractions) {
    for (const r of e.resourcesNeeded) {
      const prev = resourceMap.get(r.type);
      if (!prev) resourceMap.set(r.type, { ...r });
      else if (prev.quantity !== null && r.quantity !== null) {
        resourceMap.set(r.type, { ...prev, quantity: Math.max(prev.quantity, r.quantity) });
      }
    }
  }

  const topReport = [...reports].sort(
    (a, b) => PRIORITY_RANK[b.priority.priority] - PRIORITY_RANK[a.priority.priority] || b.priority.score - a.priority.score,
  )[0];

  const maxConf = Math.max(...extractions.map((e) => e.confidence));
  const corroborationBoost = Math.min(0.09, Math.max(0, reports.length - 1) * 0.04);
  const confidence = Number(Math.min(0.98, maxConf + corroborationBoost).toFixed(2));

  const isClosed = incident.status === 'verified' || incident.status === 'resolved' || incident.status === 'rejected';
  const allReasons = Array.from(new Set(reports.flatMap((r) => r.priority.verificationReasons)));
  const filteredReasons = isClosed
    ? []
    : allReasons.filter((reason) => {
        if (reason.startsWith('Low extraction confidence') && confidence >= 0.7) return false;
        return true;
      });

  const priority: PriorityLevel = PRIORITY_RANK[incident.priority] >= PRIORITY_RANK[topReport.priority.priority]
    ? incident.priority
    : topReport.priority.priority;

  const baseScore = Math.max(...reports.map((r) => r.priority.score));
  const score = Math.min(100, baseScore + Math.min(9, Math.max(0, reports.length - 1) * 3));

  const corroborationNote =
    reports.length > 1
      ? ` Corroborated by ${reports.length} independent reports at the same grounded location.`
      : '';

  incident.hazards = hazards;
  incident.vulnerableGroups = vulnerableGroups;
  incident.languages = languages;
  incident.peopleCount = peopleCount;
  incident.peopleCountIsLowerBound = peopleCountIsLowerBound;
  incident.injuries = injuries;
  incident.resourcesNeeded = Array.from(resourceMap.values());
  incident.confidence = confidence;
  incident.priority = priority;
  incident.slaMinutes = PRIORITY_META[priority].slaMinutes;
  incident.score = score;
  incident.reportCount = reports.length;
  incident.needsHumanVerification = !isClosed && filteredReasons.length > 0;
  incident.verificationReasons = filteredReasons;
  incident.reason = (operatorReason ?? topReport.priority.reason) + corroborationNote;
  incident.title = buildTitle(incident.location.normalizedName, hazards);
  incident.piiMaskedCount = reports.reduce((s, r) => s + r.security.piiMaskedCount, 0);
  incident.hallucinationsCaught = reports.reduce((s, r) => s + r.hallucinationsCaught, 0);
  incident.isSuspicious = extractions.some((e) => e.suspicion.isSuspicious);
  incident.suspicionFlags = Array.from(new Set(extractions.flatMap((e) => e.suspicion.flags)));
  incident.updatedAt = new Date().toISOString();

  if (incident.operatorPatch && incident.status === 'verified') {
    applyPatch(incident, incident.operatorPatch);
    incident.title = buildTitle(incident.location.normalizedName, incident.hazards);
  }

  if (incident.status !== 'rejected' && incident.status !== 'resolved') {
    incident.suggestions = planSuggestions({
      priority: incident.priority,
      hazards: incident.hazards,
      resourcesNeeded: incident.resourcesNeeded,
      injurySeverity: incident.injuries.severity,
      vulnerableGroups: incident.vulnerableGroups,
      location: incident.location,
      locationVerified: incident.locationVerified,
    });
  } else {
    incident.suggestions = [];
  }

  return incident;
}

export interface IngestResult {
  incidents: Incident[];
  reports: Report[];
}

export async function ingestMessages(inputs: PipelineInput[]): Promise<IngestResult> {
  const outputs = await runPipeline(inputs);
  const touchedIncidents = new Map<string, Incident>();
  const reports: Report[] = [];

  for (const { report, auditEntries } of outputs) {
    const eventTimeMs = Date.parse(report.simulatedAt ?? report.receivedAt);
    const candidates = listIncidents({ status: 'open' });
    const dup = findDuplicateIncident({
      extraction: report.extraction,
      eventTimeMs: Number.isFinite(eventTimeMs) ? eventTimeMs : Date.now(),
      candidates,
    });

    let incident: Incident;
    const entries = [...auditEntries];

    if (dup) {
      const existing = getIncidentById(dup.incidentId)!;
      report.incidentId = existing.id;
      existing.reports.push(report);
      existing.lastReportAt = report.receivedAt;
      existing.simulatedAt = report.simulatedAt ?? existing.simulatedAt;
      existing.dedupRationale = dup.rationale;
      incident = refreshIncidentAggregate(existing);
      entries.push(
        audit('deduper', PROMPT_VERSIONS.deduper, 'merged_duplicate', dup.rationale),
      );
      reports.push(report);
    } else {
      const incidentId = `inc_${randomUUID().slice(0, 12)}`;
      report.incidentId = incidentId;
      const hasGroundedLocation = Boolean(report.extraction.location.canonicalKey);
      incident = {
        id: incidentId,
        createdAt: report.receivedAt,
        updatedAt: report.receivedAt,
        lastReportAt: report.receivedAt,
        simulatedAt: report.simulatedAt,
        title: '',
        location: report.extraction.location,
        locationVerified: false,
        hazards: report.extraction.hazards,
        priority: report.priority.priority,
        score: report.priority.score,
        slaMinutes: report.priority.slaMinutes,
        reason: report.priority.reason,
        verificationReasons: report.priority.verificationReasons,
        needsHumanVerification: report.priority.needsHumanVerification,
        status: 'active',
        peopleCount: report.extraction.peopleCount,
        peopleCountIsLowerBound: false,
        injuries: report.extraction.injuries,
        vulnerableGroups: report.extraction.vulnerableGroups,
        resourcesNeeded: report.extraction.resourcesNeeded,
        languages: [report.extraction.language.primary],
        confidence: report.extraction.confidence,
        isSuspicious: report.extraction.suspicion.isSuspicious,
        suspicionFlags: report.extraction.suspicion.flags,
        reportCount: 1,
        reports: [report],
        suggestions: [],
        planAcknowledged: false,
        dedupRationale: null,
        hallucinationsCaught: report.hallucinationsCaught,
        piiMaskedCount: report.security.piiMaskedCount,
        audit: [],
      };
      incident = refreshIncidentAggregate(incident);
      entries.push(
        audit(
          'deduper',
          PROMPT_VERSIONS.deduper,
          hasGroundedLocation ? 'kept_separate_no_match' : 'merge_blocked_missing_location',
          hasGroundedLocation
            ? `Grounded at ${report.extraction.location.normalizedName}; no compatible incident within 0.8 km & 90 min. Created separate incident.`
            : 'HARD GUARD: location evidence missing/unverified — duplicate merging strictly disabled; kept as standalone incident.',
        ),
      );
      reports.push(report);
    }

    entries.push(
      audit(
        'planner',
        PROMPT_VERSIONS.planner,
        'ranked_suggestions_only',
        incident.suggestions.length
          ? `Ranked ${incident.suggestions.length} suggestion(s): ${incident.suggestions
              .map((s) => `#${s.rank} ${s.teamId} (ETA ${s.etaMinutes === null ? 'withheld' : `~${s.etaMinutes}m`})`)
              .join('; ')}. autoDispatch=false on all.`
          : 'No resource/team suggestions applicable (inquiry or closed incident). autoDispatch=false.',
      ),
    );

    incident.audit = [...incident.audit, ...entries].slice(-40);
    upsertIncident(incident);
    appendAuditEntries(entries, incident.id, report.id);
    touchedIncidents.set(incident.id, incident);
  }

  return { incidents: Array.from(touchedIncidents.values()), reports };
}

export class OperatorActionError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

function applyPatch(incident: Incident, patch: IncidentEditPatch): string[] {
  const diffs: string[] = [];

  if (patch.locationKey !== undefined) {
    if (patch.locationKey === null) {
      if (incident.location.canonicalKey !== null) diffs.push(`location: ${incident.location.normalizedName} -> unknown`);
      incident.location = { ...UNKNOWN_LOCATION };
      incident.locationVerified = false;
    } else {
      const place = getPlaceByKey(patch.locationKey);
      if (!place) throw new OperatorActionError(`Unknown gazetteer locationKey "${patch.locationKey}"`, 422);
      const prev = incident.location.normalizedName;
      incident.location = placeToLocation(place, patch.customLocationName ?? place.name, place.name);
      incident.locationVerified = true;
      if (prev !== place.name) diffs.push(`location: ${prev ?? 'unknown'} -> ${place.name} (verified coordinates)`);
    }
  }

  if (patch.peopleCount !== undefined && patch.peopleCount !== incident.peopleCount) {
    diffs.push(`peopleCount: ${incident.peopleCount ?? 'unknown'} -> ${patch.peopleCount ?? 'unknown'}`);
    incident.peopleCount = patch.peopleCount;
  }

  if (patch.injurySeverity !== undefined && patch.injurySeverity !== incident.injuries.severity) {
    diffs.push(`injurySeverity: ${incident.injuries.severity} -> ${patch.injurySeverity}`);
    incident.injuries = { ...incident.injuries, severity: patch.injurySeverity };
  }
  if (patch.injuryCount !== undefined && patch.injuryCount !== incident.injuries.count) {
    diffs.push(`injuryCount: ${incident.injuries.count ?? 'unknown'} -> ${patch.injuryCount ?? 'unknown'}`);
    incident.injuries = { ...incident.injuries, count: patch.injuryCount };
  }

  if (patch.priority !== undefined && patch.priority !== incident.priority) {
    diffs.push(`priority: ${incident.priority} -> ${patch.priority}`);
    incident.priority = patch.priority;
    incident.score = { Critical: 92, High: 72, Medium: 45, Low: 20 }[patch.priority];
    incident.slaMinutes = PRIORITY_META[patch.priority].slaMinutes;
  }

  if (patch.hazards !== undefined) {
    diffs.push(`hazards: [${incident.hazards.join(',')}] -> [${patch.hazards.join(',')}]`);
    incident.hazards = patch.hazards;
  }

  if (patch.resourcesNeeded !== undefined) {
    const prev = incident.resourcesNeeded.map((r) => r.type).join(',');
    diffs.push(`resources: [${prev}] -> [${patch.resourcesNeeded.join(',')}]`);
    incident.resourcesNeeded = patch.resourcesNeeded.map((type) => ({
      type,
      quantity: null,
      note: `Operator-verified need: ${RESOURCE_LABELS[type]}`,
    }));
  }

  return diffs;
}

export function applyOperatorAction(incidentId: string, body: VerifyActionBody): Incident {
  let incident = getIncidentById(incidentId);
  if (!incident) throw new OperatorActionError('Incident not found', 404);

  const note = body.operatorNote?.replace(/<[^>]*>/g, '').trim() ?? '';
  let entry: AuditEntry;

  switch (body.action) {
    case 'confirm': {
      incident.status = 'verified';
      incident.locationVerified = Boolean(incident.location.canonicalKey && incident.location.lat !== null);
      incident.needsHumanVerification = false;
      incident.verificationReasons = [];
      incident.reason =
        `Operator-confirmed report. ${incident.reason}` +
        (incident.locationVerified ? '' : ' Location remains unknown — not plotted on map until a verified location is entered.');
      incident = refreshIncidentAggregate(incident, incident.reason);
      entry = audit(
        'human-operator',
        'console-1.0',
        'confirm',
        `Operator confirmed incident. Location verified for map: ${incident.locationVerified}.${note ? ` Note: ${note}` : ''}`,
        'human',
      );
      break;
    }
    case 'edit': {
      if (!body.patch) throw new OperatorActionError('Edit action requires a patch object', 422);
      const diffs = applyPatch(incident, body.patch);
      incident.operatorPatch = { ...incident.operatorPatch, ...body.patch };
      incident.status = 'verified';
      incident.needsHumanVerification = false;
      incident.verificationReasons = [];
      const opReason = body.patch.reason ?? `Operator-edited & verified: ${diffs.join('; ') || 'details reviewed'}. ${note}`.trim();
      incident = refreshIncidentAggregate(incident, opReason);
      entry = audit(
        'human-operator',
        'console-1.0',
        'edit',
        `Operator edited & verified: ${diffs.length ? diffs.join(' | ') : 'no field changes'}.${note ? ` Note: ${note}` : ''}`,
        'human',
      );
      break;
    }
    case 'reject': {
      incident.status = 'rejected';
      incident.locationVerified = false;
      incident.needsHumanVerification = false;
      incident.verificationReasons = [];
      incident.suggestions = [];
      incident.updatedAt = new Date().toISOString();
      entry = audit(
        'human-operator',
        'console-1.0',
        'reject',
        `Operator rejected incident (prank/false/spam/unactionable). Removed from active queue & verified map.${note ? ` Reason: ${note}` : ''}`,
        'human',
      );
      break;
    }
    case 'resolve': {
      incident.status = 'resolved';
      incident.locationVerified = false;
      incident.needsHumanVerification = false;
      incident.verificationReasons = [];
      incident.suggestions = [];
      incident.updatedAt = new Date().toISOString();
      entry = audit(
        'human-operator',
        'console-1.0',
        'resolve',
        `Operator marked incident resolved/closed.${note ? ` Note: ${note}` : ''}`,
        'human',
      );
      break;
    }
    case 'reopen': {
      incident.operatorPatch = undefined;
      incident.status = 'active';
      incident.locationVerified = false;
      incident.needsHumanVerification = true;
      incident.verificationReasons = ['Reopened by operator — re-verify before action'];
      incident = refreshIncidentAggregate(incident);
      incident.needsHumanVerification = true;
      incident.verificationReasons = ['Reopened by operator — re-verify before action'];
      entry = audit('human-operator', 'console-1.0', 'reopen', `Incident reopened for review.${note ? ` Note: ${note}` : ''}`, 'human');
      break;
    }
    case 'acknowledge-plan': {
      incident.planAcknowledged = true;
      incident.updatedAt = new Date().toISOString();
      entry = audit(
        'human-operator',
        'console-1.0',
        'acknowledge_plan',
        `Operator reviewed ranked team/resource suggestions. No auto-dispatch performed; dispatch must be executed manually via official channels.${note ? ` Note: ${note}` : ''}`,
        'human',
      );
      break;
    }
    default:
      throw new OperatorActionError('Unsupported action', 400);
  }

  incident.audit = [...incident.audit, entry].slice(-40);
  upsertIncident(incident);
  appendAuditEntries([entry], incident.id);
  return incident;
}
