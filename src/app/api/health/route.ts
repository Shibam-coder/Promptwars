import { getDb } from '@/server/store/db';
import { getAiHealth } from '@/server/agents/gemini-client';
import { PROMPT_VERSIONS } from '@/server/prompts/registry';
import { jsonOk } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  let dbOk = false;
  try {
    getDb().prepare('SELECT 1 AS ok').get();
    dbOk = true;
  } catch {
    dbOk = false;
  }
  return jsonOk(
    {
      status: dbOk ? 'ok' : 'degraded',
      db: dbOk ? 'sqlite-ready' : 'sqlite-error',
      ai: getAiHealth(),
      promptVersions: PROMPT_VERSIONS,
      timestamp: new Date().toISOString(),
    },
    dbOk ? 200 : 503,
  );
}
