import { z } from 'zod';
import { advanceSimulation, getSimulationState, resetSimulation, setSimulationSpeed } from '@/server/simulation/simulation-service';
import { computeStats, listIncidents, listVerifiedMapIncidents } from '@/server/store/db';
import { checkRateLimit, handleApiError, jsonOk, readJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const SimActionSchema = z.object({
  action: z.enum(['step', 'tick', 'run-all', 'reset', 'set-speed']),
  steps: z.number().int().min(1).max(10).optional(),
  speed: z.number().int().min(1).max(32).optional(),
  toMinute: z.number().int().min(0).max(480).optional(),
  seedDemo: z.boolean().optional(),
});

export async function GET() {
  try {
    return jsonOk({ simulation: getSimulationState() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!checkRateLimit(req, 'simulate', 90)) {
      return jsonOk({ error: 'Rate limit exceeded — slow down replay ticks' }, 429);
    }
    const body = SimActionSchema.parse(await readJsonBody(req));

    if (body.action === 'reset') {
      const simulation = await resetSimulation(body.seedDemo ?? true);
      return jsonOk({
        simulation,
        ingested: simulation.recentEvents,
        incidents: listIncidents({ status: 'open' }),
        stats: computeStats(),
        mapIncidents: listVerifiedMapIncidents(),
      });
    }

    if (body.action === 'set-speed') {
      return jsonOk({ simulation: setSimulationSpeed(body.speed ?? 4) });
    }

    const res = await advanceSimulation({
      steps: body.action === 'tick' ? Math.max(1, Math.round((body.speed ?? 4) / 2)) : body.steps ?? 1,
      runAll: body.action === 'run-all',
      speed: body.speed,
      toMinute: body.toMinute,
    });

    return jsonOk({
      simulation: res.state,
      ingested: res.ingested,
      newIncidents: res.incidents,
      incidents: listIncidents({ status: 'open' }),
      stats: computeStats(),
      mapIncidents: listVerifiedMapIncidents(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
