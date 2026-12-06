// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import axe from 'axe-core';
import { PrototypeBanner, StatsStrip, TopBar } from '@/components/Chrome';
import IntakePanel from '@/components/IntakePanel';
import IncidentCard, { HighlightedMessage } from '@/components/IncidentCard';
import TrustPanel from '@/components/TrustPanel';
import { createTranslator } from '@/lib/i18n';
import { ingestMessages } from '@/server/services/incident-service';
import { listPublicGazetteer } from '@/server/knowledge/gazetteer';
import { listPromptRegistry } from '@/server/prompts/registry';
import { runTrustEvaluation } from '@/server/eval/run-evaluation';
import { resetAllData } from '@/server/store/db';
import type { DashboardStats } from '@/lib/schema';

const t = createTranslator('en');
const gazetteer = listPublicGazetteer();

async function expectNoAxeViolations(container: HTMLElement) {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    // jsdom has no real layout/paint engine for color-contrast computation.
    rules: { 'color-contrast': { enabled: false } },
  });
  if (results.violations.length > 0) {
    console.error(JSON.stringify(results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.html) })), null, 2));
  }
  expect(results.violations).toHaveLength(0);
}

afterEach(() => cleanup());

describe('WCAG 2.1 A/AA accessibility & XSS-safe rendering', () => {
  const sampleStats: DashboardStats = {
    total: 3,
    active: 2,
    verified: 1,
    rejected: 0,
    needsVerification: 1,
    byPriority: { Critical: 1, High: 1, Medium: 0, Low: 0 },
    mappedVerified: 1,
    unmappedActive: 1,
    totalReports: 3,
    duplicatesMerged: 0,
    piiMasked: 2,
    hallucinationsCaught: 0,
    promptInjectionsBlocked: 1,
  };

  it('Header, prototype banner and stats strip have zero axe violations', async () => {
    const { container } = render(
      <div>
        <a href="#action-queue">Skip</a>
        <main>
          <PrototypeBanner t={t} />
          <TopBar
            t={t}
            locale="bn"
            onLocaleChange={() => undefined}
            ai={{
              configured: false,
              forcedLocal: false,
              circuitOpen: false,
              consecutiveFailures: 0,
              model: 'gemini-2.5-flash',
              mode: 'local-fallback',
              label: 'Local fallback',
              lastError: null,
            }}
            clockIst="19:15"
          />
          <StatsStrip stats={sampleStats} t={t} />
        </main>
      </div>,
    );
    await expectNoAxeViolations(container);
  });

  it('IntakePanel form controls all have accessible names & zero axe violations', async () => {
    const { container, getByLabelText } = render(
      <main>
        <IntakePanel t={createTranslator('hi')} locale="hi" onIngest={async () => true} busy={false} />
      </main>,
    );
    expect(getByLabelText('माध्यम', { exact: false })).toBeTruthy();
    await expectNoAxeViolations(container);
  });

  it('IncidentCard + expanded EditForm have zero axe violations and render XSS payloads as inert text', async () => {
    resetAllData();
    const { incidents } = await ingestMessages([
      { text: '<img src=x onerror=alert(1)> Haldia dock gate 3 e 12 jon atke ache, jol dhukche, boat pathao' },
    ]);
    const { container, getByRole } = render(
      <main>
        <IncidentCard
          incident={incidents[0]}
          t={t}
          locale="en"
          gazetteer={gazetteer}
          busy={false}
          onAction={async () => undefined}
        />
      </main>,
    );
    expect(container.querySelector('img[onerror]')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    await expectNoAxeViolations(container);

    // Expand Edit form via keyboard/click and re-check accessibility.
    fireEvent.click(getByRole('button', { name: /^Edit$/i }));
    await expectNoAxeViolations(container);
  });

  it('TrustPanel metrics, confusion matrix and prompt registry have zero axe violations', async () => {
    const report = await runTrustEvaluation({ forceLocal: true, persist: false });
    const { container } = render(
      <main>
        <TrustPanel t={t} report={report} prompts={listPromptRegistry()} busy={false} onRun={() => undefined} />
      </main>,
    );
    await expectNoAxeViolations(container);
  });

  it('HighlightedMessage never uses innerHTML for hostile strings', () => {
    const hostile = '<svg onload=alert(1)> Haldia dock 5 jon';
    const { container } = render(
      <HighlightedMessage text={hostile} spans={{ location: 'Haldia dock', people: '5 jon', injuries: null, urgency: null }} />,
    );
    expect(container.querySelector('svg')).toBeNull();
    expect(container.textContent).toContain('<svg onload=alert(1)>');
    expect(container.querySelectorAll('mark').length).toBe(2);
  });
});
