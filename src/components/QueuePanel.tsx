'use client';

import React from 'react';
import { Inbox, Search, SlidersHorizontal, X } from 'lucide-react';
import type { Incident, PriorityLevel, VerifyActionBody } from '@/lib/schema';
import { PRIORITY_META, PRIORITY_ORDER } from '@/lib/constants';
import { PRIORITY_I18N_KEY, type UiLocale } from '@/lib/i18n';
import type { PublicPlace } from '@/lib/api-types';
import IncidentCard from './IncidentCard';

type TFn = (key: string) => string;
export type QueueTab = 'open' | 'verify' | 'closed';

export default function QueuePanel({
  t,
  locale,
  incidents,
  gazetteer,
  tab,
  onTabChange,
  priorityFilter,
  onPriorityFilterChange,
  search,
  onSearchChange,
  needsVerificationCount,
  busyId,
  focusedId,
  onAction,
}: {
  t: TFn;
  locale: UiLocale;
  incidents: Incident[];
  gazetteer: PublicPlace[];
  tab: QueueTab;
  onTabChange: (tab: QueueTab) => void;
  priorityFilter: PriorityLevel | 'all';
  onPriorityFilterChange: (p: PriorityLevel | 'all') => void;
  search: string;
  onSearchChange: (s: string) => void;
  needsVerificationCount: number;
  busyId: string | null;
  focusedId: string | null;
  onAction: (id: string, body: VerifyActionBody) => Promise<void>;
}) {
  const visible = incidents.filter((inc) => {
    if (priorityFilter !== 'all' && inc.priority !== priorityFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${inc.title} ${inc.reason} ${inc.location.normalizedName ?? ''} ${inc.reports.map((r) => r.maskedText).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <section id="action-queue" aria-labelledby="queue-heading" className="space-y-3">
      <div className="rounded-xl border border-slate-800 bg-ops-900/85 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="queue-heading" className="flex items-center gap-2 text-sm font-bold text-white">
            <SlidersHorizontal className="h-4 w-4 text-sky-400" aria-hidden="true" />
            {t('queueTitle')}
            <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">{visible.length}</span>
          </h2>

          <div role="tablist" aria-label="Queue views" className="inline-flex rounded-lg border border-slate-700 bg-ops-850 p-0.5 text-[11px]">
            {(
              [
                { id: 'open', label: t('filterOpen') },
                { id: 'verify', label: `${t('filterVerify')} (${needsVerificationCount})` },
                { id: 'closed', label: t('filterClosed') },
              ] as Array<{ id: QueueTab; label: string }>
            ).map((tb) => (
              <button
                key={tb.id}
                role="tab"
                type="button"
                aria-selected={tab === tb.id}
                onClick={() => onTabChange(tb.id)}
                className={`min-h-[36px] rounded-md px-2.5 font-semibold transition-colors ${
                  tab === tb.id
                    ? tb.id === 'verify'
                      ? 'bg-amber-500 text-ops-950'
                      : 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <label htmlFor="queue-search" className="sr-only">
              {t('searchPlaceholder')}
            </label>
            <input
              id="queue-search"
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-ops-950/80 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-500"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div role="group" aria-label={t('allPriorities')} className="flex flex-wrap gap-1">
            <button
              type="button"
              aria-pressed={priorityFilter === 'all'}
              onClick={() => onPriorityFilterChange('all')}
              className={`min-h-[36px] rounded-md border px-2.5 text-[11px] font-semibold ${
                priorityFilter === 'all' ? 'border-sky-400 bg-sky-500/20 text-sky-100' : 'border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              All
            </button>
            {PRIORITY_ORDER.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={priorityFilter === p}
                onClick={() => onPriorityFilterChange(priorityFilter === p ? 'all' : p)}
                className={`min-h-[36px] rounded-md border px-2.5 text-[11px] font-semibold ${
                  priorityFilter === p ? PRIORITY_META[p].badge : 'border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {t(PRIORITY_I18N_KEY[p])}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {visible.length} incidents shown
      </p>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-ops-900/50 px-4 py-12 text-center">
          <Inbox className="h-8 w-8 text-slate-600" aria-hidden="true" />
          <p className="mt-2 text-sm text-slate-400">{t('emptyQueue')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((inc) => (
            <IncidentCard
              key={inc.id}
              incident={inc}
              t={t}
              locale={locale}
              gazetteer={gazetteer}
              busy={busyId === inc.id}
              focused={focusedId === inc.id}
              onAction={onAction}
            />
          ))}
        </div>
      )}
    </section>
  );
}
