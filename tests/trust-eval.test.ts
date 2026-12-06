import { describe, it, expect } from 'vitest';
import { runTrustEvaluation } from '@/server/eval/run-evaluation';

describe('Trust panel labelled evaluation (48 examples)', () => {
  it('enforces zero hallucination, dedup safety, PII/XSS safety, injection blocking & high critical recall', async () => {
    const report = await runTrustEvaluation({ forceLocal: true, persist: false });

    console.info(
      `[trust-eval] n=${report.sampleCount} macroAcc=${(report.overallFieldAccuracy * 100).toFixed(1)}% ` +
        `criticalRecall=${(report.criticalRecall * 100).toFixed(1)}% postAuditHalluc=${report.hallucination.postAuditUnsupportedClaims}/${report.hallucination.claimsChecked} ` +
        `unsafeMerges=${report.dedupSafety.missingLocationMerges + report.dedupSafety.crossLocationMerges}`,
    );

    expect(report.sampleCount).toBe(48);
    expect(report.hallucination.postAuditUnsupportedClaims).toBe(0);
    expect(report.hallucination.postAuditHallucinationRate).toBe(0);
    expect(report.dedupSafety.missingLocationMerges).toBe(0);
    expect(report.dedupSafety.crossLocationMerges).toBe(0);
    expect(report.dedupSafety.invariantHeld).toBe(true);
    expect(report.security.piiLeakCount).toBe(0);
    expect(report.security.xssSurvivedCount).toBe(0);
    expect(report.security.injectionsBlocked).toBe(report.security.injectionTotal);
    expect(report.criticalRecall).toBeGreaterThanOrEqual(0.9);
    expect(report.overallFieldAccuracy).toBeGreaterThanOrEqual(0.85);
  });
});
