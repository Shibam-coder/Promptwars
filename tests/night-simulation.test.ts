import { beforeEach, describe, expect, it } from 'vitest';
import { runPipeline } from '@/server/agents/pipeline';
import { NIGHT_EVENTS } from '@/server/simulation/night-script';
import { POST as simPOST } from '@/app/api/simulate/route';
import { GET as mapGET } from '@/app/api/map/route';
import { resetAllData } from '@/server/store/db';
import type { Incident } from '@/lib/schema';

function postReq(url: string, body: unknown): Request {
  return new Request(`http://localhost:3000${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Simulate Night — full 38-event multilingual replay regression', () => {
  beforeEach(() => {
    resetAllData();
  });

  it('classifies every scripted night event without unsafe merges or ungrounded map pins', async () => {
    await simPOST(postReq('/api/simulate', { action: 'reset', seedDemo: false }));
    const runRes = await simPOST(postReq('/api/simulate', { action: 'run-all' }));
    expect(runRes.status).toBe(200);
    const state = (await runRes.json()) as {
      simulation: { cursor: number; completed: boolean };
      stats: { totalReports: number; duplicatesMerged: number; piiMasked: number; promptInjectionsBlocked: number; verified: number };
      incidents: Incident[];
    };

    expect(state.simulation.cursor).toBe(NIGHT_EVENTS.length);
    expect(state.simulation.completed).toBe(true);
    expect(state.stats.promptInjectionsBlocked).toBeGreaterThanOrEqual(1);
    expect(state.stats.piiMasked).toBeGreaterThanOrEqual(2);

    const mapBody = (await (await mapGET()).json()) as {
      incidents: Incident[];
    };
    // Every map pin requires grounded coordinates AND human verification
    for (const pin of mapBody.incidents) {
      expect(pin.location.lat).not.toBeNull();
      expect(pin.status).toBe('verified');
    }

    // Ungazetteered / missing-location reports are never merged with anything else
    for (const inc of state.incidents) {
      if (inc.location.lat === null || inc.location.lng === null) {
        expect(inc.reportCount).toBe(1);
      }
      for (const suggestion of inc.suggestions) {
        expect(suggestion.autoDispatch).toBe(false);
        expect(suggestion.status).toBe('suggested');
      }
    }

    // Haldia Dock roof-trapped reports (gate 3 Bengali, warehouse-roof English, gate 3 follow-up) merge into one Critical incident
    const haldiaRescue = state.incidents.filter(
      (i) =>
        i.location.canonicalKey === 'haldia_dock' &&
        i.hazards.includes('trapped') &&
        i.priority === 'Critical',
    );
    expect(haldiaRescue).toHaveLength(1);
    expect(haldiaRescue[0].reportCount).toBe(3);
    expect(haldiaRescue[0].peopleCount).toBe(15);

    // Nobody auto-confirmed anything during replay
    expect(state.stats.verified).toBe(0);
  });

  it('handles tricky phrasings surfaced during live board review', async () => {
    const cases: Array<{ text: string; priority: string; hazards: string[]; notHazards?: string[] }> = [
      {
        text: 'Please send boat urgently at Haldia Dock Complex! Around 10-15 people on warehouse roof, water rising fast',
        priority: 'Critical',
        hazards: ['trapped', 'flood'],
      },
      {
        text: 'Uluberia mein sadak par ped gir gaya, rasta pura band hai, ambulance aana mushkil',
        priority: 'Medium',
        hazards: ['infrastructure'],
        notHazards: ['medical_emergency'],
      },
      {
        text: 'नामखाना में बाঁধ ভেঙে जल ঢুকছে, ১০ জন আটকে আছে, নৌকা পাঠান 🙏',
        priority: 'Critical',
        hazards: ['storm_surge', 'flood', 'trapped'],
        notHazards: ['structural_collapse'],
      },
      {
        text: 'Kolaghat shelter mein 40 log hain, peene ka pani aur khana bhejiye, koi ghayal nahi hai',
        priority: 'Medium',
        hazards: ['other'],
        notHazards: ['flood'],
      },
      {
        text: 'Patharpratima te badh e jol topkacche, sandbag pathao taratari, 20 jon volunteer achhe',
        priority: 'High',
        hazards: ['storm_surge'],
      },
      {
        text: 'Howrah district e pani kome geche amader elakay, sab safe, dhonnobad control room',
        priority: 'Low',
        hazards: ['inquiry'],
      },
      {
        text: 'Contai te amader barir chad bhenge geche, 4 jon bhetore atke ache, keu ahoto hoyeche kina janina',
        priority: 'Critical',
        hazards: ['structural_collapse', 'trapped'],
        notHazards: ['medical_emergency'],
      },
      {
        text: 'Digha beach e hawa khub jor, police ghurte dicche na, sobai safe achi',
        priority: 'Low',
        hazards: ['cyclone'],
      },
    ];

    const results = await runPipeline(cases.map((c) => ({ text: c.text, forceLocal: true })));
    results.forEach((out, i) => {
      const expected = cases[i];
      expect(out.report.priority.priority, `priority: ${expected.text}`).toBe(expected.priority);
      for (const h of expected.hazards) {
        expect(out.report.extraction.hazards, `hazard ${h}: ${expected.text}`).toContain(h);
      }
      for (const h of expected.notHazards ?? []) {
        expect(out.report.extraction.hazards, `notHazard ${h}: ${expected.text}`).not.toContain(h);
      }
    });

    // Unknown injury phrasing stays explicitly unknown, never fabricated as serious/critical
    expect(results[6].report.extraction.injuries.severity).toBe('unknown');
  });
});
