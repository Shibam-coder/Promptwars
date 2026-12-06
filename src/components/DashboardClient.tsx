'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  FlaskConical,
  Layers,
  ListChecks,
  Loader2,
  MapPinned,
  MessageSquarePlus,
  ShieldCheck,
} from 'lucide-react';
import type { Incident, PriorityLevel, VerifyActionBody } from '@/lib/schema';
import type { BootstrapResponse } from '@/lib/api-types';
import { createTranslator, PRIORITY_I18N_KEY, type UiLocale } from '@/lib/i18n';
import { PrototypeBanner, StatsStrip, TopBar } from './Chrome';
import IntakePanel from './IntakePanel';
import SimulateNight from './SimulateNight';
import QueuePanel, { type QueueTab } from './QueuePanel';
import VerifiedMap from './VerifiedMap';
import TrustPanel from './TrustPanel';
import AuditLogPanel from './AuditLogPanel';

type MobileView = 'queue' | 'intake' | 'map' | 'trust';

async function apiJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.details?.[0]?.message ?? json?.error ?? `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return json as T;
}

export default function DashboardClient() {
  const [locale, setLocale] = useState<UiLocale>('en');
  const [data, setData] = useState<BootstrapResponse | null>(null);
  const [closedIncidents, setClosedIncidents] = useState<Incident[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tab, setTab] = useState<QueueTab>('open');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | 'all'>('all');
  const [search, setSearch] = useState('');
  const [mobileView, setMobileView] = useState<MobileView>('queue');

  const [busyIngest, setBusyIngest] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [trustBusy, setTrustBusy] = useState(false);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoEvalStarted = useRef(false);

  const t = useMemo(() => createTranslator(locale), [locale]);

  const announce = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem('aapdasetu-locale');
    if (saved === 'en' || saved === 'hi' || saved === 'bn') setLocale(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    window.localStorage.setItem('aapdasetu-locale', locale);
  }, [locale]);

  const refreshBootstrap = useCallback(async () => {
    const res = await apiJson<BootstrapResponse>('/api/bootstrap');
    setData(res);
    setLoadError(null);
    return res;
  }, []);

  const refreshClosed = useCallback(async () => {
    const [rej, res] = await Promise.all([
      apiJson<{ incidents: Incident[] }>('/api/queue?status=rejected'),
      apiJson<{ incidents: Incident[] }>('/api/queue?status=resolved'),
    ]);
    const merged = [...rej.incidents, ...res.incidents].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );
    setClosedIncidents(merged);
  }, []);

  useEffect(() => {
    refreshBootstrap()
      .then(async (res) => {
        if (!res.latestTrust && !autoEvalStarted.current) {
          autoEvalStarted.current = true;
          try {
            // Auto-compute one honest baseline evaluation on first load (fast local drill).
            const tr = await apiJson<{ latest: BootstrapResponse['latestTrust'] }>('/api/trust', { mode: 'local' });
            setData((prev) => (prev ? { ...prev, latestTrust: tr.latest } : prev));
          } catch {
            /* Operator can still click Run manually */
          }
        }
      })
      .catch((e) => setLoadError(e.message));
  }, [refreshBootstrap]);

  useEffect(() => {
    if (tab === 'closed') refreshClosed().catch(() => undefined);
  }, [tab, refreshClosed, refreshToken]);

  const handleIngest = async (payload: { text?: string; messages?: string[]; channel: string }): Promise<boolean> => {
    setBusyIngest(true);
    try {
      const res = await apiJson<{ reports: Array<{ priority: { priority: PriorityLevel; needsHumanVerification: boolean } }> }>(
        '/api/reports/ingest',
        payload,
      );
      await refreshBootstrap();
      setRefreshToken((x) => x + 1);
      if (tab === 'closed') setTab('open');
      const crit = res.reports.filter((r) => r.priority.priority === 'Critical').length;
      const verify = res.reports.filter((r) => r.priority.needsHumanVerification).length;
      announce(
        `Processed ${res.reports.length} report(s): ${crit} Critical, ${verify} flagged for human verification. PII masked & auditor verified.`,
      );
      return true;
    } catch (e) {
      announce(`Ingest failed: ${e instanceof Error ? e.message : 'unknown error'}`);
      return false;
    } finally {
      setBusyIngest(false);
    }
  };

  const handleAction = async (id: string, body: VerifyActionBody) => {
    setBusyId(id);
    try {
      const res = await apiJson<{ incident: Incident }>(`/api/incidents/${id}/action`, body);
      await refreshBootstrap();
      setRefreshToken((x) => x + 1);
      announce(`Incident ${id}: ${body.action} recorded in audit trail.${res.incident.locationVerified ? ' Verified location plotted on map.' : ''}`);
    } catch (e) {
      announce(`Action failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      setBusyId(null);
    }
  };

  const runSimRequest = useCallback(
    async (body: Record<string, unknown>) => {
      setSimBusy(true);
      try {
        const res = await apiJson<BootstrapResponse & { ingested?: unknown[] }>('/api/simulate', body);
        setData((prev) =>
          prev
            ? {
                ...prev,
                incidents: res.incidents ?? prev.incidents,
                stats: res.stats ?? prev.stats,
                mapIncidents: res.mapIncidents ?? prev.mapIncidents,
                simulation: res.simulation,
              }
            : prev,
        );
        await refreshBootstrap();
        setRefreshToken((x) => x + 1);
        if (res.simulation.completed) setPlaying(false);
        if (body.action === 'reset') {
          setPlaying(false);
          setFocusedId(null);
          announce('Board reset to opening night snapshot (18:00–18:35 IST).');
        } else if (res.incidents) {
          const newCrit = res.incidents.filter((i) => i.priority === 'Critical').length;
          if (newCrit > 0) announce(`${newCrit} Critical incident(s) active in queue after replay tick.`);
        }
      } catch (e) {
        setPlaying(false);
        announce(`Simulation error: ${e instanceof Error ? e.message : 'unknown error'}`);
      } finally {
        setSimBusy(false);
      }
    },
    [announce, refreshBootstrap],
  );

  const handleSimControl = (body: Record<string, unknown>) => {
    if (body.action === '__toggle_play') {
      setPlaying((p) => !p);
      return;
    }
    if (body.action === 'set-speed') {
      apiJson<{ simulation: BootstrapResponse['simulation'] }>('/api/simulate', body)
        .then((r) => setData((prev) => (prev ? { ...prev, simulation: r.simulation } : prev)))
        .catch(() => undefined);
      return;
    }
    runSimRequest(body);
  };

  const simSpeed = data?.simulation.speed ?? 4;
  const simCompleted = data?.simulation.completed ?? false;

  useEffect(() => {
    if (!playing || simCompleted) return;
    const intervalMs = Math.max(450, Math.round(2400 / Math.sqrt(simSpeed)));
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      runSimRequest({ action: 'tick', speed: simSpeed });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [playing, simCompleted, simSpeed, runSimRequest]);

  const handleTrustRun = async (mode: 'current' | 'local') => {
    setTrustBusy(true);
    try {
      const res = await apiJson<{ latest: BootstrapResponse['latestTrust'] }>('/api/trust', { mode });
      setData((prev) => (prev ? { ...prev, latestTrust: res.latest } : prev));
      if (res.latest) {
        announce(
          `Trust evaluation complete: ${(res.latest.overallFieldAccuracy * 100).toFixed(1)}% macro accuracy, ${(res.latest.hallucination.postAuditHallucinationRate * 100).toFixed(1)}% post-audit hallucination rate.`,
        );
      }
    } catch (e) {
      announce(`Evaluation failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      setTrustBusy(false);
    }
  };

  const focusIncident = (id: string) => {
    setTab('open');
    setPriorityFilter('all');
    setSearch('');
    setMobileView('queue');
    setFocusedId(null);
    requestAnimationFrame(() => setFocusedId(id));
  };

  const queueIncidents = useMemo(() => {
    if (tab === 'closed') return closedIncidents;
    if (tab === 'verify') return (data?.incidents ?? []).filter((i) => i.needsHumanVerification);
    return data?.incidents ?? [];
  }, [tab, closedIncidents, data?.incidents]);

  const showLeft = mobileView === 'intake';
  const showCenter = mobileView === 'queue';
  const showRight = mobileView === 'map';
  const showBottom = mobileView === 'trust';

  return (
    <div className="min-h-screen">
      <a href="#action-queue" className="skip-link">
        {t('skipToQueue')}
      </a>
      <PrototypeBanner t={t} />
      <TopBar
        t={t}
        locale={locale}
        onLocaleChange={setLocale}
        ai={data?.ai ?? null}
        clockIst={data && data.simulation.cursor > 0 ? data.simulation.currentClockIst : null}
      />

      {/* Screen reader live announcements */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {toast}
      </div>

      {toast && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 lg:bottom-6">
          <div className="pointer-events-auto rounded-xl border border-sky-400/50 bg-ops-850/95 px-4 py-3 text-xs font-medium text-sky-100 shadow-2xl backdrop-blur">
            {toast}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1800px] space-y-4 px-3 pb-24 pt-4 sm:px-5 lg:pb-8">
        {loadError && (
          <div role="alert" className="rounded-xl border border-rose-500/50 bg-rose-500/10 p-4 text-sm text-rose-200">
            Failed to load control-room state: {loadError}{' '}
            <button type="button" onClick={() => refreshBootstrap().catch(() => undefined)} className="ml-2 underline">
              Retry
            </button>
          </div>
        )}

        {!data && !loadError ? (
          <div role="status" className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="h-8 w-8 animate-spin text-sky-400" aria-hidden="true" />
            <p className="text-sm">Initializing AapdaSetu control room & seeding opening night reports…</p>
          </div>
        ) : (
          data && (
            <>
              <StatsStrip stats={data.stats} t={t} />

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Left column: Intake + Simulate Night */}
                <div className={`${showLeft ? 'block' : 'hidden'} space-y-4 lg:col-span-4 lg:block xl:col-span-3`}>
                  <IntakePanel t={t} locale={locale} onIngest={handleIngest} busy={busyIngest} />
                  <SimulateNight t={t} sim={data.simulation} playing={playing} busy={simBusy} onControl={handleSimControl} />
                </div>

                {/* Center column: Priority Action Queue */}
                <div className={`${showCenter ? 'block' : 'hidden'} lg:col-span-8 lg:block xl:col-span-6`}>
                  <QueuePanel
                    t={t}
                    locale={locale}
                    incidents={queueIncidents}
                    gazetteer={data.gazetteer}
                    tab={tab}
                    onTabChange={setTab}
                    priorityFilter={priorityFilter}
                    onPriorityFilterChange={setPriorityFilter}
                    search={search}
                    onSearchChange={setSearch}
                    needsVerificationCount={data.stats.needsVerification}
                    busyId={busyId}
                    focusedId={focusedId}
                    onAction={handleAction}
                  />
                </div>

                {/* Right column: Verified Map + Pipeline status */}
                <div className={`${showRight ? 'block' : 'hidden'} space-y-4 lg:col-span-12 lg:block xl:col-span-3`}>
                  <VerifiedMap
                    t={t}
                    mapIncidents={data.mapIncidents}
                    allOpenIncidents={data.incidents}
                    onFocusIncident={focusIncident}
                  />

                  <section aria-labelledby="pipeline-heading" className="rounded-xl border border-slate-800 bg-ops-900/85 p-3.5">
                    <h2 id="pipeline-heading" className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-300">
                      <Layers className="h-4 w-4 text-sky-400" aria-hidden="true" />
                      Active 5-Agent Pipeline
                    </h2>
                    <ol className="mt-2.5 space-y-1.5">
                      {(
                        [
                          ['0. Guard', 'PII mask · XSS strip · Injection scan'],
                          ['1. Extractor', `v${data.promptVersions.extractor} · ${data.ai.mode === 'gemini' ? data.ai.model : 'local fallback'}`],
                          ['2. Prioritizer', `v${data.promptVersions.prioritizer} · bounded floor/ceiling`],
                          ['3. Deduper', `v${data.promptVersions.deduper} · no merge w/o location`],
                          ['4. Planner', `v${data.promptVersions.planner} · suggestions only`],
                          ['5. Auditor', `v${data.promptVersions.auditor} · grounding & null enforcement`],
                        ] as const
                      ).map(([name, desc], idx, arr) => (
                        <li key={name} className="rounded-lg border border-slate-800 bg-ops-950/60 px-2.5 py-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-200">{name}</span>
                            {idx < arr.length - 1 && <ArrowRight className="h-3 w-3 text-slate-600" aria-hidden="true" />}
                          </div>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500">{desc}</p>
                        </li>
                      ))}
                    </ol>
                    <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-emerald-300/90">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      API keys live server-side only. Unknown fields stay null. Human confirmation required before map plotting.
                    </p>
                  </section>
                </div>
              </div>

              {/* Bottom: Trust & Audit */}
              <div className={`${showBottom ? 'block' : 'hidden'} space-y-4 border-t border-slate-800 pt-4 lg:block`}>
                <TrustPanel t={t} report={data.latestTrust} prompts={data.prompts} busy={trustBusy} onRun={handleTrustRun} />
                <AuditLogPanel t={t} refreshToken={refreshToken} />
              </div>

              <footer className="border-t border-slate-800 pt-4 text-center text-[11px] leading-relaxed text-slate-500">
                AapdaSetu v1.0 · PromptWars × VoyageHack 4 Haldia · Decision-support prototype only — never auto-dispatches emergency units.
              </footer>
            </>
          )
        )}
      </main>

      {/* Mobile bottom navigation (>=48px touch targets) */}
      <nav
        aria-label="Dashboard sections"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-800 bg-ops-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {(
          [
            { id: 'queue', label: t('viewQueue'), icon: ListChecks, badge: data?.stats.byPriority.Critical ?? 0, tone: 'bg-rose-500 text-white' },
            { id: 'intake', label: t('viewIntake'), icon: MessageSquarePlus, badge: 0, tone: '' },
            { id: 'map', label: t('viewMap'), icon: MapPinned, badge: data?.stats.mappedVerified ?? 0, tone: 'bg-emerald-500 text-ops-950' },
            { id: 'trust', label: t('viewTrust'), icon: FlaskConical, badge: 0, tone: '' },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = mobileView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setMobileView(item.id)}
              className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold ${
                active ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.badge > 0 && (
                  <span className={`absolute -right-2.5 -top-1.5 rounded-full px-1 font-mono text-[9px] font-bold ${item.tone}`}>
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{item.label}</span>
              {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-sky-400" aria-hidden="true" />}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
