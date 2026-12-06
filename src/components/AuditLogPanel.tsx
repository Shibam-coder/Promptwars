'use client';

import React, { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import type { GlobalAuditEntry } from '@/lib/api-types';

type TFn = (key: string) => string;

const AGENT_COLORS: Record<string, string> = {
  'security-guard': 'bg-emerald-500/15 text-emerald-300',
  extractor: 'bg-sky-500/15 text-sky-300',
  auditor: 'bg-rose-500/15 text-rose-300',
  prioritizer: 'bg-amber-500/15 text-amber-200',
  deduper: 'bg-violet-500/15 text-violet-300',
  planner: 'bg-teal-500/15 text-teal-300',
  'human-operator': 'bg-white/15 text-white',
};

export default function AuditLogPanel({ t, refreshToken }: { t: TFn; refreshToken: number }) {
  const [entries, setEntries] = useState<GlobalAuditEntry[]>([]);
  const [agentFilter, setAgentFilter] = useState('all');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/audit?limit=80')
      .then((r) => (r.ok ? r.json() : { entries: [] }))
      .then((d) => {
        if (!cancelled) setEntries(d.entries ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  const agents = Array.from(new Set(entries.map((e) => e.agent)));
  const visible = agentFilter === 'all' ? entries : entries.filter((e) => e.agent === agentFilter);

  return (
    <section aria-labelledby="audit-heading" className="rounded-xl border border-slate-800 bg-ops-900/85 p-4 shadow-lg">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="audit-heading" className="flex items-center gap-2 text-sm font-bold text-white">
          <ScrollText className="h-4 w-4 text-violet-300" aria-hidden="true" />
          {t('auditLogTitle')}
          <span className="font-mono text-xs font-normal text-slate-500">({visible.length})</span>
        </h2>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <span className="sr-only">{t('filterAgent')}</span>
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-xs text-slate-200"
          >
            <option value="all">{t('filterAgent')}</option>
            {agents.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="text-xs text-slate-500">No audit events yet.</p>
      ) : (
        <ol className="max-h-96 space-y-2 overflow-y-auto pr-1">
          {visible.map((e) => (
            <li key={e.id} className="rounded-lg border border-slate-800 bg-ops-950/60 p-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${AGENT_COLORS[e.agent] ?? 'bg-slate-800 text-slate-200'}`}>
                  {e.agent}@{e.version}
                </span>
                <span className="font-mono text-[10px] text-slate-400">{e.action}</span>
                {e.incidentId && (
                  <a href={`#incident-${e.incidentId}`} className="font-mono text-[10px] text-sky-400 hover:underline">
                    {e.incidentId}
                  </a>
                )}
                <time className="ml-auto font-mono text-[10px] text-slate-600">
                  {new Date(e.timestamp).toLocaleTimeString()}
                </time>
              </div>
              <p className="mt-1 leading-relaxed text-slate-300">{e.details}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
