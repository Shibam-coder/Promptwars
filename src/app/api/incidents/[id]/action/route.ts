import { VerifyActionBodySchema } from '@/lib/schema';
import { applyOperatorAction } from '@/server/services/incident-service';
import { computeStats, listVerifiedMapIncidents } from '@/server/store/db';
import { checkRateLimit, handleApiError, jsonOk, readJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: { id: string } }) {
  try {
    if (!checkRateLimit(req, 'action', 120)) {
      return jsonOk({ error: 'Rate limit exceeded' }, 429);
    }
    const body = VerifyActionBodySchema.parse(await readJsonBody(req));
    const incident = applyOperatorAction(ctx.params.id, body);
    return jsonOk({
      incident,
      stats: computeStats(),
      mapIncidents: listVerifiedMapIncidents(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
