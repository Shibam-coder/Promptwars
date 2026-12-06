import { listAuditLogs } from '@/server/store/db';
import { handleApiError, jsonOk } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const limit = Number(url.searchParams.get('limit') ?? '60');
    const incidentId = url.searchParams.get('incidentId') ?? undefined;
    return jsonOk({ entries: listAuditLogs(Number.isFinite(limit) ? limit : 60, incidentId || undefined) });
  } catch (err) {
    return handleApiError(err);
  }
}
