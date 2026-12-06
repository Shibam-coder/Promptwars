'use client';

import React from 'react';
import { FastForward, MoonStar, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import type { SimStateClient } from '@/lib/api-types';

type TFn = (key: string) => string;

export default function SimulateNight({
  t,
  sim,
  playing,
  busy,
  onControl,
}: {
  t: TFn;
  sim: SimStateClient | null;
  playing: boolean;
  busy: boolean;
  onControl: (body: Record<string, unknown>) => void;
}) {
  if (!sim) return null;
  const pct = Math.min(100, (sim.currentMinute / sim.totalMinutes) * 100);

  return (
    <section aria-labelledby="sim-heading" className="rounded-xl border border-indigo-500/30 bg-gradient-to-b from-indigo-950/40 to-ops-900/90 p-3.5 shadow-lg sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="sim-heading" className="flex items-center gap-2 text-sm font-semibold text-white">
            <MoonStar className="h-4 w-4 text-indigo-300" aria-hidden="true" />
            {t('simulateTitle')}
          </h2>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{t('simulateSubtitle')}</p>
        </div>
        <span className="shrink-0 rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2 py-1 font-mono text-[11px] font-semibold text-indigo-200">
          {sim.currentClockIst} IST
        </span>
      </div>

      <div className="mt-3">
        <div className="mb-1 flex justify-between text-[10px] font-medium text-slate-400">
          <span>18:00</span>
          <span className="text-indigo-200">{sim.phase}</span>
          <span>02:00</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={Math.round(pct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Simulated night progress"
          className="h-2 overflow-hidden rounded-full bg-slate-800"
        >
          <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-sky-400 to-amber-400 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
          <span>
            {sim.cursor}/{sim.total} events
          </span>
          <span>+{sim.currentMinute} min / 480 min</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={sim.completed || busy}
          onClick={() => onControl({ action: '__toggle_play' })}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-500 px-3 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-40"
        >
          {playing ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
          {playing ? t('pause') : t('play')}
        </button>
        <button
          type="button"
          disabled={sim.completed || busy}
          onClick={() => onControl({ action: 'step', steps: 1 })}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-40"
        >
          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          {t('step')}
        </button>
        <button
          type="button"
          disabled={sim.completed || busy}
          onClick={() => onControl({ action: 'run-all' })}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-40"
        >
          <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
          {t('runAll')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onControl({ action: 'reset', seedDemo: true })}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-700 bg-ops-850 px-2.5 text-xs font-semibold text-slate-300 hover:border-rose-500/50 hover:text-rose-200 disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          {t('reset')}
        </button>
        <label className="ml-auto flex items-center gap-1.5 text-[11px] text-slate-400">
          <span>{t('speed')}</span>
          <select
            aria-label={t('speed')}
            value={sim.speed}
            onChange={(e) => onControl({ action: 'set-speed', speed: Number(e.target.value) })}
            className="min-h-[36px] rounded-md border border-slate-700 bg-ops-850 px-1.5 text-xs text-slate-200"
          >
            {[1, 2, 4, 8, 16].map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 border-t border-slate-800 pt-2.5">
        {sim.completed ? (
          <p role="status" className="text-xs font-semibold text-emerald-300">
            ✓ {t('simComplete')}
          </p>
        ) : sim.nextEvent ? (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {t('simNext')} · {sim.nextEvent.clockIst} IST · {sim.nextEvent.channel.toUpperCase()}
            </p>
            <p className="mt-1 line-clamp-2 text-xs text-slate-300">{sim.nextEvent.text}</p>
          </div>
        ) : null}

        {sim.recentEvents.length > 0 && (
          <div className="mt-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t('simRecent')}</p>
            <ul className="mt-1 max-h-28 space-y-1 overflow-y-auto pr-1">
              {[...sim.recentEvents].reverse().map((ev) => (
                <li key={ev.index} className="flex gap-2 text-[11px] leading-snug">
                  <span className="shrink-0 font-mono text-indigo-300">{ev.clockIst}</span>
                  <span className="line-clamp-1 text-slate-400">{ev.text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
