import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const generateContentMock = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: generateContentMock };
  },
}));

import { runPipeline } from '@/server/agents/pipeline';
import { getAiHealth, resetGeminiStateForTests } from '@/server/agents/gemini-client';

describe('Graceful fallback when Gemini API fails', () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevForce = process.env.FORCE_LOCAL_FALLBACK;

  beforeEach(() => {
    resetGeminiStateForTests();
    generateContentMock.mockReset();
    process.env.GEMINI_API_KEY = 'test-key-not-real';
    delete process.env.FORCE_LOCAL_FALLBACK;
  });

  afterEach(() => {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
    if (prevForce === undefined) delete process.env.FORCE_LOCAL_FALLBACK;
    else process.env.FORCE_LOCAL_FALLBACK = prevForce;
    resetGeminiStateForTests();
  });

  it('falls back per-report on Gemini 503 and opens circuit breaker after 3 consecutive failures', async () => {
    generateContentMock.mockRejectedValue(new Error('503 Service Unavailable: model overloaded'));

    const first = await runPipeline([{ text: 'Namkhana te 8 jon atke ache, jol dhukche, nouko pathao' }]);
    expect(first[0].report.engine.usedFallback).toBe(true);
    expect(first[0].report.engine.fallbackReason).toMatch(/503/);
    expect(first[0].report.extraction.location.canonicalKey).toBe('namkhana');
    expect(first[0].report.priority.priority).toMatch(/Critical|High/);
    expect(getAiHealth().circuitOpen).toBe(false);

    await runPipeline([{ text: 'Haldia dock e 5 jon atke ache' }]);
    await runPipeline([{ text: 'Durgachak e current legeche' }]);
    expect(getAiHealth().circuitOpen).toBe(true);
    expect(getAiHealth().mode).toBe('local-fallback');

    const callsBefore = generateContentMock.mock.calls.length;
    // With circuit open, SDK must NOT be called again — instant local fallback.
    const fourth = await runPipeline([{ text: 'Contai shelter e khabar lagbe' }]);
    expect(fourth[0].report.engine.usedFallback).toBe(true);
    expect(fourth[0].report.engine.fallbackReason).toMatch(/circuit/i);
    expect(generateContentMock.mock.calls.length).toBe(callsBefore);
  });

  it('falls back when Gemini returns schema-invalid JSON instead of crashing', async () => {
    generateContentMock.mockResolvedValue({
      text: JSON.stringify({ urgency: 'SUPER_DUPER_CRITICAL', peopleCount: 'many' }),
    });
    const out = await runPipeline([{ text: 'Kakdwip te 4 jon atke ache' }]);
    expect(out[0].report.engine.usedFallback).toBe(true);
    expect(out[0].report.engine.fallbackReason).toMatch(/Zod validation/i);
    expect(out[0].report.extraction.peopleCount).toBe(4);
    expect(out[0].report.extraction.location.canonicalKey).toBe('kakdwip');
  });

  it('bulk mode degrades only failed items and still returns all reports', async () => {
    generateContentMock.mockRejectedValue(new Error('Deadline exceeded'));
    const out = await runPipeline([
      { text: 'Namkhana te 3 jon atke ache' },
      { text: 'Haldia dock e 6 jon atke ache' },
      { text: 'cyclone kobe jabe?' },
    ]);
    expect(out).toHaveLength(3);
    expect(out.every((o) => o.report.engine.usedFallback)).toBe(true);
    expect(out[0].report.extraction.peopleCount).toBe(3);
    expect(out[1].report.extraction.peopleCount).toBe(6);
    expect(out[2].report.priority.priority).toBe('Low');
  });
});
