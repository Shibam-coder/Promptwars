import { z } from 'zod';
import { runTrustEvaluation } from '@/server/eval/run-evaluation';
import { getLatestEvalRun, listEvalRuns } from '@/server/store/db';
import { checkRateLimit, handleApiError, jsonOk, readJsonBody } from '@/server/http';
import type { TrustReport } from '@/lib/trust-types';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const RunSchema = z.object({
  mode: z.enum(['current', 'local']).default('current'),
});

export async function GET() {
  try {
    return jsonOk({
      latest: getLatestEvalRun<TrustReport>(),
      history: listEvalRuns<TrustReport>(5),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!checkRateLimit(req, 'trust', 10)) {
      return jsonOk({ error: 'Evaluation already ran recently — wait a minute before re-running' }, 429);
    }
    const { mode } = RunSchema.parse(await readJsonBody(req));
    const report = await runTrustEvaluation({ forceLocal: mode === 'local', persist: true });
    return jsonOk({ latest: report, history: listEvalRuns<TrustReport>(5) });
  } catch (err) {
    return handleApiError(err);
  }
}
