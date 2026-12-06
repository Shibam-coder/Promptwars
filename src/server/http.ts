import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { OperatorActionError } from './services/incident-service';

const globalRate = globalThis as unknown as { __aapdaRate?: Map<string, { count: number; resetAt: number }> };
const rateBuckets = (globalRate.__aapdaRate ??= new Map());

/** Lightweight per-IP fixed-window rate limit for write endpoints (single-instance Cloud Run). */
export function checkRateLimit(req: Request, bucket: string, maxPerMinute = 60): boolean {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const key = `${bucket}:${forwarded}`;
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets) if (v.resetAt <= now) rateBuckets.delete(k);
    }
    return true;
  }
  entry.count += 1;
  return entry.count <= maxPerMinute;
}

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function handleApiError(err: unknown) {
  if (err instanceof ZodError) {
    return jsonOk(
      {
        error: 'Validation failed',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
      422,
    );
  }
  if (err instanceof OperatorActionError) {
    return jsonOk({ error: err.message }, err.statusCode);
  }
  if (err instanceof SyntaxError) {
    return jsonOk({ error: 'Malformed JSON body' }, 400);
  }
  console.error('[api-error]', err instanceof Error ? err.message : err);
  return jsonOk({ error: 'Internal server error — please retry' }, 500);
}

export async function readJsonBody(req: Request, maxBytes = 512_000): Promise<unknown> {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > maxBytes) throw new OperatorActionError('Payload too large', 413);
  const text = await req.text();
  if (text.length > maxBytes) throw new OperatorActionError('Payload too large', 413);
  return text ? JSON.parse(text) : {};
}
