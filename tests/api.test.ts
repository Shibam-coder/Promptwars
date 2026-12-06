import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { POST as ingestPOST } from '@/app/api/reports/ingest/route';
import { POST as actionPOST } from '@/app/api/incidents/[id]/action/route';
import { GET as mapGET } from '@/app/api/map/route';
import { GET as queueGET } from '@/app/api/queue/route';
import { POST as simPOST } from '@/app/api/simulate/route';
import { POST as trustPOST } from '@/app/api/trust/route';
import { GET as healthGET } from '@/app/api/health/route';
import { closeAllDatabases, getDb, resetAllData } from '@/server/store/db';
import type { Incident } from '@/lib/schema';

function postReq(url: string, body: unknown): Request {
  return new Request(`http://localhost:3000${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('API integration (route handlers)', () => {
  beforeEach(() => {
    resetAllData();
  });

  it('ingests bulk reports, merges grounded duplicates, never merges missing-location reports', async () => {
    const res = await ingestPOST(
      postReq('/api/reports/ingest', {
        messages: [
          'Haldia dock gate 3 e 12 jon atke ache, jol dhukche, boat pathao',
          'Please send boat to Haldia Dock Complex, people trapped on roof, water rising',
          'pani badh raha hai ghar ke andar, 5 log chhat par fase hain',
          'amra 5 jon chader upore atke achi, jol barche',
        ],
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.reports).toHaveLength(4);
    // 2 Haldia reports merge into 1; the 2 missing-location reports MUST remain 2 separate incidents.
    expect(body.incidents).toHaveLength(3);
    const haldia = body.incidents.find((i: Incident) => i.location.canonicalKey === 'haldia_dock');
    expect(haldia.reportCount).toBe(2);
    expect(haldia.dedupRationale).toMatch(/grounded location/i);

    const noLoc = body.incidents.filter((i: Incident) => i.location.canonicalKey === null);
    expect(noLoc).toHaveLength(2);
    for (const inc of noLoc) {
      expect(inc.needsHumanVerification).toBe(true);
    }
  });

  it('keeps map empty until human verification; confirm/edit/reject control verified map & queue', async () => {
    const ingestRes = await ingestPOST(
      postReq('/api/reports/ingest', {
        messages: [
          'Namkhana te 8 jon atke ache, jol dhukche, nouko pathao',
          'pani badh raha hai ghar ke andar, bachao',
        ],
      }),
    );
    const { incidents } = await ingestRes.json();
    const grounded = incidents.find((i: Incident) => i.location.canonicalKey === 'namkhana');
    const missing = incidents.find((i: Incident) => i.location.canonicalKey === null);

    const initialMap = await (await mapGET()).json();
    expect(initialMap.count).toBe(0);

    // Confirming a missing-location report still does NOT put it on the map.
    await actionPOST(postReq('/x', { action: 'confirm', operatorNote: 'Callback attempted' }), {
      params: { id: missing.id },
    });
    expect((await (await mapGET()).json()).count).toBe(0);

    // Confirming grounded report adds it to verified map.
    const confirmRes = await actionPOST(postReq('/x', { action: 'confirm' }), { params: { id: grounded.id } });
    expect(confirmRes.status).toBe(200);
    let mapBody = await (await mapGET()).json();
    expect(mapBody.count).toBe(1);
    expect(mapBody.incidents[0].location.lat).not.toBeNull();

    // Rejecting removes from map and active queue.
    await actionPOST(postReq('/x', { action: 'reject', operatorNote: 'False alarm confirmed by BDO' }), {
      params: { id: grounded.id },
    });
    mapBody = await (await mapGET()).json();
    expect(mapBody.count).toBe(0);

    // Operator edits missing-location report with verified gazetteer key -> now mapped.
    const editRes = await actionPOST(
      postReq('/x', {
        action: 'edit',
        operatorNote: 'Callback confirmed Geonkhali',
        patch: { locationKey: 'geonkhali', peopleCount: 4, priority: 'High' },
      }),
      { params: { id: missing.id } },
    );
    expect(editRes.status).toBe(200);
    const edited = (await editRes.json()).incident as Incident;
    expect(edited.location.canonicalKey).toBe('geonkhali');
    expect(edited.locationVerified).toBe(true);
    expect(edited.peopleCount).toBe(4);
    expect((await (await mapGET()).json()).count).toBe(1);

    // Invalid gazetteer key rejected with 422.
    const badEdit = await actionPOST(
      postReq('/x', { action: 'edit', patch: { locationKey: 'atlantis_fake_city' } }),
      { params: { id: missing.id } },
    );
    expect(badEdit.status).toBe(422);
  });

  it('validates input schema and rejects oversized batches', async () => {
    const res = await ingestPOST(postReq('/api/reports/ingest', { text: '' }));
    expect(res.status).toBe(422);
    const tooMany = await ingestPOST(
      postReq('/api/reports/ingest', { messages: Array.from({ length: 101 }, () => 'help') }),
    );
    expect(tooMany.status).toBe(422);
  });

  it('runs Simulate Night end-to-end without any missing-location merges or auto-dispatch', async () => {
    await simPOST(postReq('/api/simulate', { action: 'reset', seedDemo: false }));
    const runRes = await simPOST(postReq('/api/simulate', { action: 'run-all' }));
    expect(runRes.status).toBe(200);
    const body = await runRes.json();
    expect(body.simulation.completed).toBe(true);
    expect(body.stats.totalReports).toBeGreaterThanOrEqual(38);
    expect(body.stats.duplicatesMerged).toBeGreaterThanOrEqual(1);
    expect(body.stats.piiMasked).toBeGreaterThanOrEqual(2);
    expect(body.stats.promptInjectionsBlocked).toBeGreaterThanOrEqual(1);

    for (const inc of body.incidents as Incident[]) {
      for (const s of inc.suggestions) {
        expect(s.autoDispatch).toBe(false);
        expect(s.status).toBe('suggested');
      }
      if (inc.reportCount > 1) {
        expect(inc.location.canonicalKey).not.toBeNull();
        expect(inc.location.evidence).not.toBeNull();
      }
    }
    expect((await (await mapGET()).json()).count).toBe(0);
  });

  it('serves trust evaluation & health endpoints without leaking any key material', async () => {
    const trustRes = await trustPOST(postReq('/api/trust', { mode: 'local' }));
    expect(trustRes.status).toBe(200);
    const trust = await trustRes.json();
    expect(trust.latest.hallucination.postAuditHallucinationRate).toBe(0);
    expect(trust.latest.dedupSafety.invariantHeld).toBe(true);

    const healthRes = await healthGET();
    expect(healthRes.status).toBe(200);
    const healthText = JSON.stringify(await healthRes.json());
    expect(healthText).not.toContain('GEMINI_API_KEY=');
    expect(healthText).toContain('promptVersions');
  });
  it('falls back to writable tmpdir when DATA_DIR is unwritable (Vercel) and :memory: if tmp is also unwritable', () => {
    const prev = { DATA_DIR: process.env.DATA_DIR, VERCEL: process.env.VERCEL, TMPDIR: process.env.TMPDIR };
    const isolatedTmp = mkdtempSync(path.join(os.tmpdir(), 'aapda-test-'));
    const blockerFile = path.join(isolatedTmp, 'not-a-directory');
    writeFileSync(blockerFile, 'file blocks mkdir (ENOTDIR)');
    try {
      // 1) Vercel mode: never writes to ./.data; uses $TMPDIR/aapdasetu
      delete process.env.DATA_DIR;
      process.env.VERCEL = '1';
      process.env.TMPDIR = isolatedTmp;
      const row = getDb().prepare('SELECT COUNT(*) AS n FROM incidents').get() as { n: number };
      expect(row.n).toBeGreaterThanOrEqual(0);

      // 2) Both configured dir and tmpdir unwritable (nested under a file -> ENOTDIR) -> graceful in-memory SQLite
      process.env.DATA_DIR = path.join(blockerFile, 'db-dir');
      process.env.TMPDIR = blockerFile;
      const memRow = getDb().prepare('SELECT COUNT(*) AS n FROM incidents').get() as { n: number };
      expect(memRow.n).toBe(0);
    } finally {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      closeAllDatabases();
      rmSync(isolatedTmp, { recursive: true, force: true });
    }
  });
});
