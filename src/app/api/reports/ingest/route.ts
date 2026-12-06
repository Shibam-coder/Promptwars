import { IngestBodySchema } from '@/lib/schema';
import { ingestMessages } from '@/server/services/incident-service';
import type { PipelineInput } from '@/server/agents/pipeline';
import { computeStats, listVerifiedMapIncidents } from '@/server/store/db';
import { checkRateLimit, handleApiError, jsonOk, readJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    if (!checkRateLimit(req, 'ingest', 90)) {
      return jsonOk({ error: 'Rate limit exceeded — please wait a moment before sending more reports' }, 429);
    }
    const body = IngestBodySchema.parse(await readJsonBody(req));

    let inputs: PipelineInput[];
    if ('messages' in body) {
      inputs = body.messages.map((m) =>
        typeof m === 'string'
          ? { text: m, channel: body.channel ?? 'bulk' }
          : { ...m, channel: m.channel ?? body.channel ?? 'bulk' },
      );
    } else {
      inputs = [{ text: body.text, channel: body.channel ?? 'web', receivedAt: body.receivedAt, simulatedAt: body.simulatedAt ?? null }];
    }

    const result = await ingestMessages(inputs);
    return jsonOk(
      {
        ...result,
        stats: computeStats(),
        mapIncidents: listVerifiedMapIncidents(),
      },
      201,
    );
  } catch (err) {
    return handleApiError(err);
  }
}
