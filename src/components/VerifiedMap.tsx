'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { MapPin, MapPinOff, ShieldAlert } from 'lucide-react';
import type { Incident } from '@/lib/schema';
import { PRIORITY_META, PRIORITY_ORDER } from '@/lib/constants';
import { PRIORITY_I18N_KEY } from '@/lib/i18n';

type TFn = (key: string) => string;

const LeafletMapInner = dynamic(() => import('./LeafletMapInner'), {
  ssr: false,
  loading: () => (
    <div role="status" className="flex h-[320px] items-center justify-center rounded-lg border border-slate-800 bg-ops-950 text-xs text-slate-400 sm:h-[360px]">
      Loading verified map…
    </div>
  ),
});

export default function VerifiedMap({
  t,
  mapIncidents,
  allOpenIncidents,
  onFocusIncident,
}: {
  t: TFn;
  mapIncidents: Incident[];
  allOpenIncidents: Incident[];
  onFocusIncident: (id: string) => void;
}) {
  const mappedIds = new Set(mapIncidents.map((i) => i.id));
  const unmapped = allOpenIncidents
    .filter((i) => !mappedIds.has(i.id))
    .sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) || b.score - a.score);

  return (
    <section aria-labelledby="map-heading" className="rounded-xl border border-slate-800 bg-ops-900/85 p-3.5 shadow-lg sm:p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="map-heading" className="flex items-center gap-2 text-sm font-semibold text-white">
            <MapPin className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            {t('mapTitle')}
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">{t('mapSubtitle')}</p>
        </div>
        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-xs font-bold text-emerald-300">
          {mapIncidents.length} verified
        </span>
      </div>

      <LeafletMapInner incidents={mapIncidents} onFocusIncident={onFocusIncident} />

      {/* Screen-reader & keyboard accessible verified list */}
      <div className="mt-3">
        {mapIncidents.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-ops-950/70 p-2.5 text-xs text-slate-400">{t('noMapped')}</p>
        ) : (
          <ul aria-label="Verified mapped incidents" className="space-y-1.5">
            {mapIncidents.map((inc) => (
              <li key={inc.id}>
                <button
                  type="button"
                  onClick={() => onFocusIncident(inc.id)}
                  className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-ops-950/60 px-2.5 py-1.5 text-left text-xs hover:border-sky-500/50"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${PRIORITY_META[inc.priority].dot}`} aria-hidden="true" />
                    <span className="truncate font-medium text-slate-200">{inc.location.normalizedName}</span>
                  </span>
                  <span className={`shrink-0 font-mono text-[10px] font-bold ${PRIORITY_META[inc.priority].text}`}>
                    {t(PRIORITY_I18N_KEY[inc.priority])} · {inc.peopleCount ?? '?'} ppl
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Explicitly list what is NOT plotted and why */}
      <div className="mt-3 border-t border-slate-800 pt-2.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200/90">
          <MapPinOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t('unmappedTitle')} ({unmapped.length})
        </p>
        <ul className="mt-1.5 max-h-44 space-y-1 overflow-y-auto pr-1">
          {unmapped.map((inc) => {
            const hasPlace = Boolean(inc.location.canonicalKey);
            return (
              <li key={inc.id} className="flex items-start justify-between gap-2 rounded border border-slate-800/80 bg-ops-950/40 px-2 py-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onFocusIncident(inc.id)}
                  className="min-w-0 flex-1 truncate text-left text-slate-300 underline-offset-2 hover:text-sky-300 hover:underline"
                >
                  {hasPlace ? inc.location.normalizedName : inc.title}
                </button>
                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-amber-300/80">
                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  {hasPlace ? 'Awaiting confirm' : 'Location unknown'}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
