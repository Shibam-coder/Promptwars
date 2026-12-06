import { computeStats, listIncidents, type QueueFilters } from '@/server/store/db';
import { handleApiError, jsonOk } from '@/server/http';
import { PriorityLevelSchema } from '@/lib/schema';
import { ensureSeededIfEmpty } from '@/server/simulation/simulation-service';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    await ensureSeededIfEmpty();
    const url = new URL(req.url);
    const rawStatus = url.searchParams.get('status') ?? 'open';
    const status = ['active', 'verified', 'rejected', 'resolved', 'open', 'all'].includes(rawStatus)
      ? (rawStatus as QueueFilters['status'])
      : 'open';
    const rawPriority = url.searchParams.get('priority');
    const parsedPriority = PriorityLevelSchema.safeParse(rawPriority);
    const needsParam = url.searchParams.get('needsVerification');

    const filters: QueueFilters = {
      status,
      priority: parsedPriority.success ? parsedPriority.data : 'all',
      needsVerification: needsParam === null ? undefined : needsParam === 'true',
      search: url.searchParams.get('search') ?? undefined,
    };

    return jsonOk({ incidents: listIncidents(filters), stats: computeStats() });
  } catch (err) {
    return handleApiError(err);
  }
}
