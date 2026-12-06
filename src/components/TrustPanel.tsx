'use client';

import React from 'react';
import { CheckCircle2, FlaskConical, Loader2, Play, ShieldCheck, XCircle } from 'lucide-react';
import type { TrustReport } from '@/lib/trust-types';
import type { PromptRegistryItem } from '@/lib/api-types';

type TFn = (key: string) => string;

function GaugeCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone: 'emerald' | 'sky' | 'violet' | 'amber';
}) {
  const tones = {
    emerald: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    sky: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
    violet: 'border-violet-500/40 bg-violet-500/10 text-violet-300',
    amber: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  };
  return (
    <div className={`rounded-xl border p-3.5 ${tones[tone]}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-90">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tabular-nums">{value}</p>
      <p className="mt-1 text-[11px] leading-snug text-slate-300/90">{sub}</p>
    </div>
  );
}

function AccuracyBar({ label, pct, correct, total }: { label: string; pct: number; correct: number; total: number }) {
  const val = Math.round(pct * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="font-medium text-slate-300">{label}</span>
        <span className="font-mono text-slate-400">
          {val}% <span className="text-slate-600">({correct}/{total})</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={val}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label} accuracy`}
        className="h-2 overflow-hidden rounded-full bg-slate-800"
      >
        <div
          className={`h-full rounded-full ${val >= 95 ? 'bg-emerald-400' : val >= 85 ? 'bg-sky-400' : 'bg-amber-400'}`}
          style={{ width: `${val}%` }}
        />
      </div>
    </div>
  );
}

export default function TrustPanel({
  t,
  report,
  prompts,
  busy,
  onRun,
}: {
  t: TFn;
  report: TrustReport | null;
  prompts: PromptRegistryItem[];
  busy: boolean;
  onRun: (mode: 'current' | 'local') => void;
}) {
  const fieldLabels: Record<keyof TrustReport['fields'], string> = {
    location: 'Location (gazetteer key / null)',
    peopleCount: 'People count (incl. null)',
    injurySeverity: 'Injury severity',
    urgency: 'Urgency / Priority',
    suspicious: 'Suspicious / prank / spam flag',
    needsVerification: 'Needs human verification',
  };

  return (
    <section aria-labelledby="trust-heading" className="space-y-4 rounded-xl border border-slate-800 bg-ops-900/85 p-4 shadow-lg">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="trust-heading" className="flex items-center gap-2 text-base font-bold text-white">
            <FlaskConical className="h-5 w-5 text-sky-400" aria-hidden="true" />
            {t('trustTitle')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">{t('trustSubtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRun('current')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 text-xs font-bold text-ops-950 hover:bg-sky-400 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {busy ? t('runningEval') : t('runCurrent')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onRun('local')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-700 bg-ops-850 px-3 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            {t('runLocal')}
          </button>
        </div>
      </div>

      {!report ? (
        <p role="status" className="rounded-lg border border-dashed border-slate-700 bg-ops-950/60 p-4 text-sm text-slate-400">
          {t('noTrustYet')}
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-slate-200">{report.engineMode}</span>
            <span>Dataset v{report.datasetVersion} · n={report.sampleCount}</span>
            <span>· p50 {report.latency.p50Ms}ms / p95 {report.latency.p95Ms}ms</span>
            <span>· {new Date(report.createdAt).toLocaleTimeString()}</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <GaugeCard
              label={t('hallucinationRate')}
              value={`${(report.hallucination.postAuditHallucinationRate * 100).toFixed(1)}%`}
              sub={`${report.hallucination.postAuditUnsupportedClaims} unsupported / ${report.hallucination.claimsChecked} claims checked post-Auditor (${report.hallucination.preAuditCaught} stripped pre-audit).`}
              tone="emerald"
            />
            <GaugeCard
              label={t('criticalRecall')}
              value={`${(report.criticalRecall * 100).toFixed(1)}%`}
              sub={`Life-safety recall on Critical ground-truth reports (precision ${(report.criticalPrecision * 100).toFixed(1)}%).`}
              tone="sky"
            />
            <GaugeCard
              label={t('macroAccuracy')}
              value={`${(report.overallFieldAccuracy * 100).toFixed(1)}%`}
              sub="Macro exact-match across location, people, injuries, urgency, suspicion & verification."
              tone="violet"
            />
            <GaugeCard
              label={t('unsafeMerges')}
              value={`${report.dedupSafety.missingLocationMerges + report.dedupSafety.crossLocationMerges}`}
              sub={`${report.dedupSafety.missingLocationPairsTested} missing-location + ${report.dedupSafety.crossLocationPairsTested} cross-location pairs tested.`}
              tone="amber"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2.5 rounded-xl border border-slate-800 bg-ops-950/60 p-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-300">{t('fieldAccuracy')}</h3>
              {(Object.keys(report.fields) as Array<keyof TrustReport['fields']>).map((k) => (
                <AccuracyBar
                  key={k}
                  label={fieldLabels[k]}
                  pct={report.fields[k].accuracy}
                  correct={report.fields[k].correct}
                  total={report.fields[k].total}
                />
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-ops-950/60 p-3.5">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-300">{t('confusionMatrix')}</h3>
              <table className="w-full border-collapse text-center text-xs">
                <thead>
                  <tr>
                    <th scope="col" className="p-1.5 text-left text-slate-500">
                      Actual \ Pred
                    </th>
                    {report.confusionMatrix.labels.map((l) => (
                      <th key={l} scope="col" className="p-1.5 font-semibold text-slate-300">
                        {l}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.confusionMatrix.matrix.map((row, r) => (
                    <tr key={r} className="border-t border-slate-800">
                      <th scope="row" className="p-1.5 text-left font-semibold text-slate-300">
                        {report.confusionMatrix.labels[r]}
                      </th>
                      {row.map((cell, c) => (
                        <td
                          key={c}
                          className={`p-1.5 font-mono tabular-nums ${
                            r === c
                              ? cell > 0
                                ? 'bg-emerald-500/20 font-bold text-emerald-300'
                                : 'text-slate-600'
                              : cell > 0
                                ? 'bg-rose-500/20 font-bold text-rose-300'
                                : 'text-slate-600'
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>

              <h3 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-slate-300">{t('byLanguage')}</h3>
              <div className="grid grid-cols-2 gap-3">
                {report.byLanguage.map((b) => (
                  <div key={b.lang} className="rounded-lg border border-slate-800 p-2 text-xs">
                    <p className="font-bold uppercase text-sky-300">
                      {b.lang} <span className="font-normal text-slate-500">(n={b.count})</span>
                    </p>
                    <p className="mt-1 text-slate-300">
                      Urgency: <span className="font-mono text-emerald-300">{Math.round(b.urgencyAccuracy * 100)}%</span>
                    </p>
                    <p className="text-slate-300">
                      Location: <span className="font-mono text-emerald-300">{Math.round(b.locationAccuracy * 100)}%</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Safety invariants */}
          <div className="rounded-xl border border-slate-800 bg-ops-950/60 p-3.5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-300">{t('safetyInvariants')}</h3>
            <ul className="grid gap-2 md:grid-cols-2">
              {report.invariants.map((inv) => (
                <li key={inv.key} className="flex items-start gap-2 rounded-lg border border-slate-800 p-2.5">
                  {inv.passed ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                  )}
                  <div>
                    <p className={`text-xs font-semibold ${inv.passed ? 'text-emerald-200' : 'text-rose-200'}`}>{inv.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{inv.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Transparent mismatch log */}
          <div className="rounded-xl border border-slate-800 bg-ops-950/60 p-3.5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-300">{t('mismatches')}</h3>
            {report.mismatches.length === 0 ? (
              <p className="text-xs font-semibold text-emerald-300">✓ {t('noMismatches')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="p-1.5">ID</th>
                      <th className="p-1.5">Masked text</th>
                      <th className="p-1.5">Field</th>
                      <th className="p-1.5">Expected</th>
                      <th className="p-1.5">Actual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.mismatches.map((m, i) => (
                      <tr key={i} className="border-b border-slate-800/60">
                        <td className="p-1.5 font-mono text-slate-400">{m.id}</td>
                        <td className="max-w-xs truncate p-1.5 text-slate-300" title={m.maskedText}>
                          {m.maskedText}
                        </td>
                        <td className="p-1.5 text-slate-300">{m.field}</td>
                        <td className="p-1.5 font-mono text-emerald-300">{m.expected}</td>
                        <td className="p-1.5 font-mono text-rose-300">{m.actual}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Versioned prompt registry */}
      <div className="rounded-xl border border-slate-800 bg-ops-950/60 p-3.5">
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-300">{t('promptRegistry')}</h3>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {prompts.map((p) => (
            <div
              key={`${p.agent}-${p.version}`}
              className={`rounded-lg border p-2.5 text-xs ${
                p.status === 'active' ? 'border-sky-500/30 bg-sky-500/5' : 'border-slate-800 opacity-70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-sky-200">
                  {p.agent}@v{p.version}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    p.status === 'active' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {p.status}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-400">{p.changelog}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
