import 'server-only';
import { NIGHT_EVENTS, SEED_EVENT_COUNT, TOTAL_NIGHT_MINUTES, type NightEvent } from './night-script';
import { ingestMessages } from '../services/incident-service';
import { countReports, getSimCursor, resetAllData, setSimCursor } from '../store/db';
import type { Incident } from '@/lib/schema';

export interface SimulationState {
  cursor: number;
  total: number;
  speed: number;
  playing: boolean;
  completed: boolean;
  currentMinute: number;
  totalMinutes: number;
  currentClockIst: string;
  phase: NightEvent['phase'];
  nextEvent: NightEvent | null;
  recentEvents: NightEvent[];
}

const globalSim = globalThis as unknown as { __aapdaSeedPromise?: Promise<void> };
let lastIngestedEvents: NightEvent[] = [];

export function getSimulationState(): SimulationState {
  const { cursor, speed } = getSimCursor();
  const next = NIGHT_EVENTS[cursor] ?? null;
  const last = NIGHT_EVENTS[Math.max(0, Math.min(cursor - 1, NIGHT_EVENTS.length - 1))];
  const currentMinute = cursor === 0 ? 0 : last.minuteOffset;
  return {
    cursor,
    total: NIGHT_EVENTS.length,
    speed,
    playing: false,
    completed: cursor >= NIGHT_EVENTS.length,
    currentMinute,
    totalMinutes: TOTAL_NIGHT_MINUTES,
    currentClockIst: cursor === 0 ? '18:00' : last.clockIst,
    phase: next?.phase ?? last.phase,
    nextEvent: next ? { ...next, text: next.text } : null,
    recentEvents: lastIngestedEvents.slice(-6),
  };
}

export async function advanceSimulation(options: { steps?: number; runAll?: boolean; speed?: number; toMinute?: number } = {}): Promise<{
  state: SimulationState;
  ingested: NightEvent[];
  incidents: Incident[];
}> {
  const { cursor, speed: currentSpeed } = getSimCursor();
  const speed = options.speed ?? currentSpeed;
  let target = cursor;

  if (options.runAll) {
    target = NIGHT_EVENTS.length;
  } else if (options.toMinute !== undefined) {
    target = NIGHT_EVENTS.filter((e) => e.minuteOffset <= options.toMinute!).length;
  } else {
    target = Math.min(NIGHT_EVENTS.length, cursor + Math.max(1, Math.min(10, options.steps ?? 1)));
  }

  const batch = NIGHT_EVENTS.slice(cursor, target);
  let incidents: Incident[] = [];
  if (batch.length > 0) {
    const res = await ingestMessages(
      batch.map((e) => ({
        text: e.text,
        channel: e.channel,
        receivedAt: e.simulatedAt,
        simulatedAt: e.simulatedAt,
      })),
    );
    incidents = res.incidents;
    lastIngestedEvents = [...lastIngestedEvents, ...batch].slice(-12);
  }

  setSimCursor(target, speed);
  return { state: getSimulationState(), ingested: batch, incidents };
}

export function setSimulationSpeed(speed: number): SimulationState {
  const { cursor } = getSimCursor();
  setSimCursor(cursor, Math.max(1, Math.min(32, Math.round(speed))));
  return getSimulationState();
}

export async function resetSimulation(seedDemo = true): Promise<SimulationState> {
  resetAllData();
  lastIngestedEvents = [];
  if (seedDemo) {
    await advanceSimulation({ steps: SEED_EVENT_COUNT });
  }
  return getSimulationState();
}

/**
 * Lazily seeds the opening 8 reports on a fresh database so first-time reviewers see a
 * live, populated control room immediately. Guarded against concurrent double-seeding.
 */
export async function ensureSeededIfEmpty(): Promise<void> {
  if (countReports() > 0) return;
  if (!globalSim.__aapdaSeedPromise) {
    globalSim.__aapdaSeedPromise = advanceSimulation({ steps: SEED_EVENT_COUNT })
      .then(() => undefined)
      .finally(() => {
        globalSim.__aapdaSeedPromise = undefined;
      });
  }
  await globalSim.__aapdaSeedPromise;
}
