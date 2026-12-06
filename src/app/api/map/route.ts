import { listVerifiedMapIncidents } from '@/server/store/db';
import { handleApiError, jsonOk } from '@/server/http';

export const dynamic = 'force-dynamic';

/** Returns ONLY human-verified, gazetteer-grounded locations. Unknown stays unmapped. */
export async function GET() {
  try {
    const incidents = listVerifiedMapIncidents().map((inc) => ({
      id: inc.id,
      title: inc.title,
      priority: inc.priority,
      score: inc.score,
      status: inc.status,
      location: inc.location,
      peopleCount: inc.peopleCount,
      reportCount: inc.reportCount,
      reason: inc.reason,
    }));
    return jsonOk({ incidents, count: incidents.length });
  } catch (err) {
    return handleApiError(err);
  }
}
