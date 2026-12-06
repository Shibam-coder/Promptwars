'use client';

import React from 'react';
import {
  AlertTriangle,
  Cpu,
  HeartHandshake,
  LifeBuoy,
  MapPinCheck,
  Merge,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AiHealth, DashboardStats } from '@/lib/schema';
import { LOCALES, PRIORITY_I18N_KEY, type UiLocale } from '@/lib/i18n';
import { PRIORITY_META } from '@/lib/constants';

type TFn = (key: string) => string;

export function PrototypeBanner({ t }: { t: TFn }) {
  return (
    <div
      role="note"
      aria-label="Prototype disclaimer"
      className="border-b border-amber-400/40 bg-amber-400/15 px-3 py-2 text-center text-[12px] font-semibold leading-snug text-amber-100 sm:px-4 sm:text-[13px]"
    >
      <span className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
        <span>{t('prototypeBanner')}</span>
      </span>
    </div>
  );
}

export function TopBar({
  t,
  locale,
  onLocaleChange,
  ai,
  clockIst,
}: {
  t: TFn;
  locale: UiLocale;
  onLocaleChange: (l: UiLocale) => void;
  ai: AiHealth | null;
  clockIst: string | null;
}) {
  const isGemini = ai?.mode === 'gemini';
  return (
    <header className="border-b border-slate-800 bg-ops-900/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/40 bg-gradient-to-br from-sky-500/25 to-emerald-500/20 text-sky-300 shadow-inner">
            <LifeBuoy className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{t('appName')}</h1>
              <span className="hidden rounded border border-slate-700 bg-slate-800/70 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-300 sm:inline">
                v1.0
              </span>
            </div>
            <p className="text-[11px] text-slate-400 sm:text-xs">{t('appTagline')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {clockIst && (
            <div className="hidden items-center gap-1.5 rounded-lg border border-slate-700 bg-ops-850 px-2.5 py-1.5 font-mono text-xs text-slate-300 md:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              SIM {clockIst} IST
            </div>
          )}

          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              isGemini
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            }`}
            title={ai?.lastError ?? ai?.label ?? 'Checking AI status'}
          >
            {isGemini ? <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> : <Cpu className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{isGemini ? t('aiOnline') : t('aiFallback')}</span>
            <span className="hidden max-w-[220px] truncate text-[10px] opacity-80 lg:inline">· {ai?.label}</span>
          </div>

          <div
            role="group"
            aria-label={t('language')}
            className="inline-flex rounded-lg border border-slate-700 bg-ops-850 p-0.5"
          >
            {LOCALES.map((l) => {
              const active = l.code === locale;
              return (
                <button
                  key={l.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onLocaleChange(l.code)}
                  className={`min-h-[36px] rounded-md px-2.5 text-xs font-semibold transition-colors sm:px-3 ${
                    active ? 'bg-sky-500 text-ops-950 shadow' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {l.short}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}

export function StatsStrip({ stats, t }: { stats: DashboardStats | null; t: TFn }) {
  if (!stats) return null;
  const cards = [
    { key: 'Critical', label: t(PRIORITY_I18N_KEY.Critical), value: stats.byPriority.Critical, meta: PRIORITY_META.Critical },
    { key: 'High', label: t(PRIORITY_I18N_KEY.High), value: stats.byPriority.High, meta: PRIORITY_META.High },
    { key: 'Medium', label: t(PRIORITY_I18N_KEY.Medium), value: stats.byPriority.Medium, meta: PRIORITY_META.Medium },
    { key: 'Low', label: t(PRIORITY_I18N_KEY.Low), value: stats.byPriority.Low, meta: PRIORITY_META.Low },
  ];

  return (
    <section aria-label="Control room summary metrics" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-10">
      {cards.map((c) => (
        <div key={c.key} className={`rounded-xl border border-slate-800 border-l-4 ${c.meta.border} bg-ops-900/80 px-3 py-2.5`}>
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-400">
            <span className="truncate">{c.label}</span>
            <span className={`h-2 w-2 shrink-0 rounded-full ${c.meta.dot}`} aria-hidden="true" />
          </div>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${c.value > 0 ? c.meta.text : 'text-slate-300'}`}>{c.value}</p>
        </div>
      ))}

      <div className="col-span-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 sm:col-span-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-200/90">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('statNeedsVerification')}</span>
        </div>
        <p className="mt-1 text-2xl font-bold tabular-nums text-amber-200">{stats.needsVerification}</p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-ops-900/80 px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <MapPinCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          <span className="truncate">{t('statMapped')}</span>
        </div>
        <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-300">{stats.mappedVerified}</p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-ops-900/80 px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Merge className="h-3.5 w-3.5 shrink-0 text-violet-400" aria-hidden="true" />
          <span className="truncate">{t('statMerged')}</span>
        </div>
        <p className="mt-1 text-2xl font-bold tabular-nums text-violet-300">{stats.duplicatesMerged}</p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-ops-900/80 px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
          <span className="truncate">{t('statPii')}</span>
        </div>
        <p className="mt-1 text-2xl font-bold tabular-nums text-sky-300">{stats.piiMasked}</p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-ops-900/80 px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <HeartHandshake className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
          <span className="truncate">{t('statHallucinations')}</span>
        </div>
        <p className="mt-1 text-2xl font-bold tabular-nums text-rose-300">{stats.hallucinationsCaught}</p>
      </div>
    </section>
  );
}
