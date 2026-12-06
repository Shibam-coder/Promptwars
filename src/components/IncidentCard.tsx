'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock3,
  CopyCheck,
  Info,
  MapPin,
  Pencil,
  RotateCcw,
  Save,
  ShieldQuestion,
  Siren,
  Sparkles,
  Cpu,
  Users,
  X,
} from 'lucide-react';
import {
  HazardTypeSchema,
  InjurySeveritySchema,
  ResourceTypeSchema,
  type EvidenceSpans,
  type HazardType,
  type Incident,
  type IncidentEditPatch,
  type InjurySeverity,
  type PriorityLevel,
  type ResourceType,
  type VerifyActionBody,
} from '@/lib/schema';
import { HAZARD_LABELS, PRIORITY_META, RESOURCE_LABELS } from '@/lib/constants';
import { PRIORITY_I18N_KEY, type UiLocale } from '@/lib/i18n';
import type { PublicPlace } from '@/lib/api-types';

type TFn = (key: string) => string;

const SPAN_STYLES: Record<keyof EvidenceSpans, string> = {
  location: 'bg-sky-500/30 text-sky-100 ring-1 ring-sky-400/40',
  people: 'bg-violet-500/30 text-violet-100 ring-1 ring-violet-400/40',
  injuries: 'bg-rose-500/30 text-rose-100 ring-1 ring-rose-400/40',
  urgency: 'bg-amber-500/30 text-amber-100 ring-1 ring-amber-400/40',
};

/**
 * Highlights verbatim quoted evidence spans and [PII_REDACTED] tokens using pure React
 * text nodes — no dangerouslySetInnerHTML anywhere, so stored/reflected XSS is impossible.
 */
export function HighlightedMessage({ text, spans }: { text: string; spans?: EvidenceSpans }) {
  type Mark = { start: number; end: number; cls: string; title: string };
  const marks: Mark[] = [];
  const lower = text.toLowerCase();

  if (spans) {
    for (const key of ['location', 'people', 'injuries', 'urgency'] as const) {
      const raw = spans[key];
      if (!raw) continue;
      const needle = raw.trim().toLowerCase();
      if (!needle) continue;
      const idx = lower.indexOf(needle);
      if (idx !== -1) {
        marks.push({ start: idx, end: idx + raw.trim().length, cls: SPAN_STYLES[key], title: `Evidence: ${key}` });
      }
    }
  }

  const piiRe = /\[(?:PHONE|NAME|EMAIL|GOVT_ID|UPI|LINK)_REDACTED\]/g;
  let m: RegExpExecArray | null;
  while ((m = piiRe.exec(text)) !== null) {
    marks.push({
      start: m.index,
      end: m.index + m[0].length,
      cls: 'bg-emerald-500/20 text-emerald-200 font-mono text-[11px]',
      title: 'PII masked before AI processing',
    });
  }

  marks.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: Mark[] = [];
  let cursor = 0;
  for (const mk of marks) {
    if (mk.start < cursor) continue;
    merged.push(mk);
    cursor = mk.end;
  }

  if (merged.length === 0) return <span>{text}</span>;

  const out: React.ReactNode[] = [];
  let pos = 0;
  merged.forEach((mk, i) => {
    if (mk.start > pos) out.push(text.slice(pos, mk.start));
    out.push(
      <mark key={i} title={mk.title} className={`rounded px-0.5 ${mk.cls}`}>
        {text.slice(mk.start, mk.end)}
      </mark>,
    );
    pos = mk.end;
  });
  if (pos < text.length) out.push(text.slice(pos));
  return <>{out}</>;
}

function UnknownValue({ t }: { t: TFn }) {
  return <span className="italic text-slate-500">{t('unknown')}</span>;
}

function EditForm({
  incident,
  gazetteer,
  locale,
  t,
  busy,
  onSave,
  onCancel,
}: {
  incident: Incident;
  gazetteer: PublicPlace[];
  locale: UiLocale;
  t: TFn;
  busy: boolean;
  onSave: (patch: IncidentEditPatch, note: string) => void;
  onCancel: () => void;
}) {
  const [locationKey, setLocationKey] = useState<string>(incident.location.canonicalKey ?? '');
  const [customLocationName, setCustomLocationName] = useState<string>(incident.location.rawText ?? '');
  const [peopleCount, setPeopleCount] = useState<string>(incident.peopleCount !== null ? String(incident.peopleCount) : '');
  const [injurySeverity, setInjurySeverity] = useState<InjurySeverity>(incident.injuries.severity);
  const [injuryCount, setInjuryCount] = useState<string>(incident.injuries.count !== null ? String(incident.injuries.count) : '');
  const [priority, setPriority] = useState<PriorityLevel>(incident.priority);
  const [hazards, setHazards] = useState<HazardType[]>(incident.hazards);
  const [resources, setResources] = useState<ResourceType[]>(incident.resourcesNeeded.map((r) => r.type));
  const [reason, setReason] = useState<string>(incident.reason);
  const [note, setNote] = useState('');
  const firstRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
  }, []);

  const districts = Array.from(new Set(gazetteer.map((g) => g.district))).sort();

  const toggleArr = <T,>(arr: T[], val: T, set: (v: T[]) => void) => {
    set(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  return (
    <form
      aria-label={`Edit incident ${incident.id}`}
      onSubmit={(e) => {
        e.preventDefault();
        const ppl = peopleCount.trim() === '' ? null : Math.max(0, Math.min(100000, parseInt(peopleCount, 10) || 0));
        const injC = injuryCount.trim() === '' ? null : Math.max(0, Math.min(100000, parseInt(injuryCount, 10) || 0));
        onSave(
          {
            locationKey: locationKey === '' ? null : locationKey,
            customLocationName: customLocationName.trim() || null,
            peopleCount: ppl,
            injurySeverity,
            injuryCount: injC,
            priority,
            hazards: hazards.length ? hazards : ['unknown'],
            resourcesNeeded: resources,
            reason: reason.trim() || undefined,
          },
          note,
        );
      }}
      className="mt-3 space-y-3 rounded-xl border border-sky-500/40 bg-ops-950/90 p-3.5"
    >
      <p className="text-xs font-semibold text-sky-200">
        Operator edit — human values override AI extraction. Coordinates come only from the verified gazetteer.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`loc-${incident.id}`} className="mb-1 block text-[11px] font-medium text-slate-300">
            Verified gazetteer location
          </label>
          <select
            ref={firstRef}
            id={`loc-${incident.id}`}
            value={locationKey}
            onChange={(e) => setLocationKey(e.target.value)}
            className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-sm text-slate-100"
          >
            <option value="">— Unknown / not yet verified (keep off map) —</option>
            {districts.map((d) => (
              <optgroup key={d} label={d}>
                {gazetteer
                  .filter((g) => g.district === d)
                  .map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.name} {locale === 'bn' ? `(${g.bn})` : locale === 'hi' ? `(${g.hi})` : ''}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`landmark-${incident.id}`} className="mb-1 block text-[11px] font-medium text-slate-300">
            Specific landmark / raw location note
          </label>
          <input
            id={`landmark-${incident.id}`}
            type="text"
            maxLength={200}
            value={customLocationName}
            onChange={(e) => setCustomLocationName(e.target.value)}
            placeholder="e.g. Gate 3 warehouse roof"
            className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-sm text-slate-100"
          />
        </div>
        <div>
          <label htmlFor={`ppl-${incident.id}`} className="mb-1 block text-[11px] font-medium text-slate-300">
            {t('peopleField')} (blank = {t('unknown')})
          </label>
          <input
            id={`ppl-${incident.id}`}
            type="number"
            min={0}
            max={100000}
            value={peopleCount}
            onChange={(e) => setPeopleCount(e.target.value)}
            placeholder={t('unknown')}
            className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-sm text-slate-100"
          />
        </div>
        <div>
          <label htmlFor={`prio-${incident.id}`} className="mb-1 block text-[11px] font-medium text-slate-300">
            Priority
          </label>
          <select
            id={`prio-${incident.id}`}
            value={priority}
            onChange={(e) => setPriority(e.target.value as PriorityLevel)}
            className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-sm text-slate-100"
          >
            {(['Critical', 'High', 'Medium', 'Low'] as const).map((p) => (
              <option key={p} value={p}>
                {t(PRIORITY_I18N_KEY[p])}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`injs-${incident.id}`} className="mb-1 block text-[11px] font-medium text-slate-300">
            {t('injuriesField')} severity
          </label>
          <select
            id={`injs-${incident.id}`}
            value={injurySeverity}
            onChange={(e) => setInjurySeverity(e.target.value as InjurySeverity)}
            className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-sm text-slate-100"
          >
            {InjurySeveritySchema.options.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`injc-${incident.id}`} className="mb-1 block text-[11px] font-medium text-slate-300">
            Injured count (blank = {t('unknown')})
          </label>
          <input
            id={`injc-${incident.id}`}
            type="number"
            min={0}
            max={100000}
            value={injuryCount}
            onChange={(e) => setInjuryCount(e.target.value)}
            placeholder={t('unknown')}
            className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-sm text-slate-100"
          />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-[11px] font-medium text-slate-300">Hazards</legend>
        <div className="flex flex-wrap gap-1.5">
          {HazardTypeSchema.options.map((h) => (
            <label
              key={h}
              className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] ${
                hazards.includes(h) ? 'border-sky-400 bg-sky-500/20 text-sky-100' : 'border-slate-700 text-slate-400'
              }`}
            >
              <input
                type="checkbox"
                checked={hazards.includes(h)}
                onChange={() => toggleArr(hazards, h, setHazards)}
                className="h-3 w-3 accent-sky-400"
              />
              {HAZARD_LABELS[h]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-[11px] font-medium text-slate-300">{t('resourcesField')}</legend>
        <div className="flex flex-wrap gap-1.5">
          {ResourceTypeSchema.options.map((r) => (
            <label
              key={r}
              className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] ${
                resources.includes(r) ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100' : 'border-slate-700 text-slate-400'
              }`}
            >
              <input
                type="checkbox"
                checked={resources.includes(r)}
                onChange={() => toggleArr(resources, r, setResources)}
                className="h-3 w-3 accent-emerald-400"
              />
              {RESOURCE_LABELS[r]}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor={`reason-${incident.id}`} className="mb-1 block text-[11px] font-medium text-slate-300">
          {t('whyPriority')}
        </label>
        <textarea
          id={`reason-${incident.id}`}
          rows={2}
          maxLength={600}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-ops-850 px-2.5 py-2 text-xs text-slate-100"
        />
      </div>

      <div>
        <label htmlFor={`note-${incident.id}`} className="mb-1 block text-[11px] font-medium text-slate-300">
          {t('operatorNote')}
        </label>
        <input
          id={`note-${incident.id}`}
          type="text"
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Called back on masked number; ward member confirmed Gate 3"
          className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-sm text-slate-100"
        />
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-700 px-3 text-xs font-semibold text-slate-300 hover:bg-slate-800"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {t('cancel')}
        </button>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-bold text-ops-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          {t('saveEdit')}
        </button>
      </div>
    </form>
  );
}

export default function IncidentCard({
  incident,
  t,
  locale,
  gazetteer,
  busy,
  focused,
  onAction,
}: {
  incident: Incident;
  t: TFn;
  locale: UiLocale;
  gazetteer: PublicPlace[];
  busy: boolean;
  focused?: boolean;
  onAction: (id: string, body: VerifyActionBody) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const cardRef = useRef<HTMLElement>(null);
  const meta = PRIORITY_META[incident.priority];
  const isClosed = incident.status === 'rejected' || incident.status === 'resolved';

  useEffect(() => {
    if (focused && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focused]);

  const place = gazetteer.find((g) => g.key === incident.location.canonicalKey);
  const localizedPlaceName =
    place && locale === 'bn' ? place.bn : place && locale === 'hi' ? place.hi : incident.location.normalizedName;

  const confidencePct = Math.round(incident.confidence * 100);
  const primaryReport = incident.reports[0];

  return (
    <article
      ref={cardRef}
      id={`incident-${incident.id}`}
      aria-labelledby={`title-${incident.id}`}
      className={`scroll-mt-28 rounded-xl border border-slate-800 border-l-4 ${meta.border} bg-ops-900/90 p-3.5 shadow-lg transition-shadow sm:p-4 ${
        focused ? 'ring-2 ring-sky-400' : ''
      } ${isClosed ? 'opacity-75' : ''}`}
    >
      {/* Badges row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold uppercase tracking-wide ${meta.badge}`}>
          {incident.priority === 'Critical' ? (
            <Siren className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <span className={`h-2 w-2 rounded-full ${meta.dot}`} aria-hidden="true" />
          )}
          {t(PRIORITY_I18N_KEY[incident.priority])} · {incident.score}
        </span>

        <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-ops-850 px-2 py-1 font-mono text-[10px] text-slate-300">
          <Clock3 className="h-3 w-3" aria-hidden="true" />
          {t('slaLabel')} ≤{incident.slaMinutes >= 60 ? `${incident.slaMinutes / 60}h` : `${incident.slaMinutes}m`}
        </span>

        {incident.needsHumanVerification ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200">
            <ShieldQuestion className="h-3.5 w-3.5" aria-hidden="true" />
            {t('needsVerification')}
          </span>
        ) : incident.status === 'verified' ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('verifiedByOperator')}
          </span>
        ) : isClosed ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-300">
            {incident.status === 'rejected' ? t('rejected') : t('resolved')}
          </span>
        ) : null}

        {incident.reportCount > 1 && (
          <span
            title={incident.dedupRationale ?? undefined}
            className="inline-flex items-center gap-1 rounded-md border border-violet-400/40 bg-violet-500/15 px-2 py-1 text-[11px] font-semibold text-violet-200"
          >
            <CopyCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {incident.reportCount} {t('corroborated')}
          </span>
        )}

        {incident.locationVerified && (
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300">
            <MapPin className="h-3 w-3" aria-hidden="true" /> Mapped
          </span>
        )}
      </div>

      {/* Title */}
      <h3 id={`title-${incident.id}`} className="mt-2.5 text-base font-bold leading-snug text-white sm:text-lg">
        {localizedPlaceName && place
          ? `${HAZARD_LABELS[incident.hazards[0]]} — ${localizedPlaceName}`
          : incident.title}
      </h3>
      <p className="mt-0.5 font-mono text-[10px] text-slate-500">
        {incident.id} · {new Date(incident.simulatedAt ?? incident.lastReportAt).toISOString().slice(11, 16)} UTC
        {incident.simulatedAt ? ' (sim)' : ''}
      </p>

      {/* Reason — always visible */}
      <div className="mt-2.5 rounded-lg border border-slate-700/80 bg-ops-950/70 p-2.5">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
          {t('whyPriority')}
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-slate-200">{incident.reason}</p>
      </div>

      {/* Verification reasons */}
      {incident.needsHumanVerification && incident.verificationReasons.length > 0 && (
        <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {t('verificationReasons')}:
          </p>
          <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-amber-100/90">
            {incident.verificationReasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Structured field grid */}
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-ops-950/50 p-2">
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{t('locationField')}</dt>
          <dd className="mt-0.5 text-xs font-medium text-slate-200">
            {incident.location.canonicalKey ? (
              <>
                <span className="text-sky-200">{incident.location.normalizedName}</span>
                <span className="block text-[10px] text-slate-500">
                  {incident.location.district} · {incident.location.precision}
                </span>
              </>
            ) : incident.location.rawText ? (
              <>
                <span className="text-amber-200">“{incident.location.rawText}”</span>
                <span className="block text-[10px] text-amber-300/70">{t('unverifiedLocation')}</span>
              </>
            ) : (
              <span className="text-amber-300/80">{t('unverifiedLocation')}</span>
            )}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800 bg-ops-950/50 p-2">
          <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            <Users className="h-3 w-3" aria-hidden="true" /> {t('peopleField')}
          </dt>
          <dd className="mt-0.5 text-xs font-semibold text-slate-100">
            {incident.peopleCount !== null ? (
              <span>
                {incident.peopleCountIsLowerBound ? '≥ ' : ''}
                {incident.peopleCount}
              </span>
            ) : (
              <UnknownValue t={t} />
            )}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800 bg-ops-950/50 p-2">
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{t('injuriesField')}</dt>
          <dd className="mt-0.5 text-xs font-medium">
            {incident.injuries.severity === 'unknown' ? (
              <UnknownValue t={t} />
            ) : (
              <span
                className={
                  incident.injuries.severity === 'critical'
                    ? 'font-bold text-rose-300'
                    : incident.injuries.severity === 'serious'
                      ? 'font-semibold text-orange-300'
                      : 'text-slate-200'
                }
              >
                {incident.injuries.severity}
                {incident.injuries.count !== null ? ` (${incident.injuries.count})` : ''}
              </span>
            )}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800 bg-ops-950/50 p-2">
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{t('languageField')}</dt>
          <dd className="mt-0.5 truncate text-xs text-slate-200" title={primaryReport.extraction.language.label}>
            {primaryReport.extraction.language.label}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800 bg-ops-950/50 p-2">
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{t('vulnerableField')}</dt>
          <dd className="mt-0.5 text-xs text-slate-200">
            {incident.vulnerableGroups.length ? incident.vulnerableGroups.join(', ') : <span className="text-slate-500">—</span>}
          </dd>
        </div>

        <div className="rounded-lg border border-slate-800 bg-ops-950/50 p-2">
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            {t('confidenceField')} · {confidencePct}%
          </dt>
          <dd className="mt-1.5">
            <div
              role="meter"
              aria-valuenow={confidencePct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t('confidenceField')}
              className="h-1.5 overflow-hidden rounded-full bg-slate-800"
            >
              <div
                className={`h-full rounded-full ${confidencePct < 65 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                style={{ width: `${confidencePct}%` }}
              />
            </div>
          </dd>
        </div>
      </dl>

      {/* Resources */}
      <div className="mt-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{t('resourcesField')}</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {incident.resourcesNeeded.length ? (
            incident.resourcesNeeded.map((r) => (
              <span
                key={r.type}
                title={r.note ?? undefined}
                className="rounded-md border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-200"
              >
                {RESOURCE_LABELS[r.type]}
                {r.quantity !== null ? ` ×${r.quantity}` : ''}
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-500">—</span>
          )}
        </div>
      </div>

      {/* Source reports with evidence highlights */}
      <div className="mt-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{t('sourceReports')}</p>
        <div className="mt-1 space-y-2">
          {incident.reports.map((rep) => (
            <div key={rep.id} className="rounded-lg border border-slate-800 bg-ops-950/60 p-2.5">
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono uppercase text-slate-300">{rep.channel}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                    rep.engine.usedFallback ? 'bg-amber-500/15 text-amber-200' : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                  title={rep.engine.fallbackReason ?? rep.engine.extractor}
                >
                  {rep.engine.usedFallback ? <Cpu className="h-3 w-3" aria-hidden="true" /> : <Sparkles className="h-3 w-3" aria-hidden="true" />}
                  {rep.engine.usedFallback ? 'Local fallback' : rep.engine.extractor}
                </span>
                {rep.security.piiMaskedCount > 0 && (
                  <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
                    {rep.security.piiMaskedCount} PII masked
                  </span>
                )}
              </div>
              <blockquote className="text-[13px] leading-relaxed text-slate-200">
                <HighlightedMessage text={rep.maskedText} spans={rep.extraction.evidenceSpans} />
              </blockquote>
              {rep.hallucinationsCaught > 0 && (
                <div className="mt-1.5 rounded border border-rose-500/30 bg-rose-500/10 p-1.5 text-[11px] text-rose-200">
                  <span className="font-bold">Auditor stripped {rep.hallucinationsCaught} ungrounded claim(s): </span>
                  {rep.hallucinationDetails.join(' | ')}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Planner suggestions */}
      {incident.suggestions.length > 0 && !isClosed && (
        <div className="mt-3 rounded-lg border border-teal-500/30 bg-teal-950/20 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <p className="text-xs font-bold text-teal-200">{t('plannerTitle')}</p>
            <span className="rounded border border-teal-400/30 bg-teal-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-teal-200">
              {t('suggestionOnly')}
            </span>
          </div>
          <ol className="mt-2 space-y-1.5">
            {incident.suggestions.map((s) => (
              <li key={s.teamId} className="rounded-md border border-slate-800 bg-ops-950/60 p-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold text-slate-100">
                    <span className="mr-1.5 inline-flex h-4 w-4 items-center justify-center rounded bg-teal-500/20 font-mono text-[10px] text-teal-300">
                      {s.rank}
                    </span>
                    {s.teamName}
                  </span>
                  <span className="font-mono text-[10px] text-teal-300">
                    {s.etaMinutes !== null ? `ETA ~${s.etaMinutes}m` : 'ETA withheld — verify location'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">{s.resources.join(' · ')}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{s.rationale}</p>
              </li>
            ))}
          </ol>
          {!incident.planAcknowledged ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(incident.id, { action: 'acknowledge-plan' })}
              className="mt-2 min-h-[36px] rounded-md border border-teal-500/40 px-2.5 text-[11px] font-semibold text-teal-200 hover:bg-teal-500/10"
            >
              {t('ackPlan')}
            </button>
          ) : (
            <p className="mt-2 text-[11px] font-medium text-emerald-300">✓ {t('planReviewed')}</p>
          )}
        </div>
      )}

      {/* Operator actions */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
        {isClosed ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction(incident.id, { action: 'reopen' })}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-sky-500/50 px-3 text-xs font-bold text-sky-200 hover:bg-sky-500/10"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('reopen')}
          </button>
        ) : (
          <>
            {(incident.needsHumanVerification || incident.status !== 'verified') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction(incident.id, { action: 'confirm' })}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-bold text-ops-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t('confirm')}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              aria-expanded={editing}
              onClick={() => {
                setEditing(!editing);
                setRejecting(false);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/10 px-3 text-xs font-bold text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t('edit')}
            </button>
            <button
              type="button"
              disabled={busy}
              aria-expanded={rejecting}
              onClick={() => {
                setRejecting(!rejecting);
                setEditing(false);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-rose-500/50 px-3 text-xs font-bold text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
            >
              <Ban className="h-4 w-4" aria-hidden="true" />
              {t('reject')}
            </button>
            {incident.status === 'verified' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction(incident.id, { action: 'resolve' })}
                className="ml-auto inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-700 px-3 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                {t('resolve')}
              </button>
            )}
          </>
        )}
      </div>

      {rejecting && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onAction(incident.id, { action: 'reject', operatorNote: rejectNote });
            setRejecting(false);
          }}
          className="mt-2 flex flex-col gap-2 rounded-lg border border-rose-500/40 bg-rose-950/20 p-2.5 sm:flex-row"
        >
          <label htmlFor={`rej-${incident.id}`} className="sr-only">
            Reject reason
          </label>
          <input
            id={`rej-${incident.id}`}
            autoFocus
            type="text"
            maxLength={500}
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Reason (prank / false alarm / duplicate resolved elsewhere)"
            className="min-h-[40px] flex-1 rounded-md border border-slate-700 bg-ops-900 px-2.5 text-xs text-slate-100"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRejecting(false)}
              className="min-h-[40px] rounded-md border border-slate-700 px-3 text-xs text-slate-300"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-md bg-rose-500 px-3 text-xs font-bold text-white hover:bg-rose-400"
            >
              <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
              {t('reject')}
            </button>
          </div>
        </form>
      )}

      {editing && (
        <EditForm
          incident={incident}
          gazetteer={gazetteer}
          locale={locale}
          t={t}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSave={(patch, note) => {
            onAction(incident.id, { action: 'edit', patch, operatorNote: note });
            setEditing(false);
          }}
        />
      )}

      {/* Pipeline & Audit Trace */}
      <details className="group mt-3 rounded-lg border border-slate-800 bg-ops-950/50">
        <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between px-3 text-xs font-semibold text-slate-400 hover:text-slate-200">
          <span>{t('auditTrace')} ({incident.audit.length})</span>
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <ol className="space-y-2 border-t border-slate-800 p-3">
          {[...incident.audit].reverse().map((entry) => (
            <li key={entry.id} className="text-[11px] leading-relaxed">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono font-semibold text-sky-300">
                  {entry.agent}@{entry.version}
                </span>
                <span className="font-mono text-slate-500">{entry.action}</span>
                <span className="text-slate-500">· {entry.model}</span>
                {entry.durationMs !== null && <span className="text-slate-600">({entry.durationMs}ms)</span>}
              </div>
              <p className="mt-0.5 text-slate-400">{entry.details}</p>
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}
