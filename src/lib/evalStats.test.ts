import { describe, expect, it } from 'vitest';
import {
  contingencyFromPairedVerdicts,
  pairedMcNemarTest,
  wilsonConfidenceInterval,
  cohensKappa,
  cohensKappaFromPairs,
} from './evalStats';

describe('evalStats: paired exact McNemar, Wilson score intervals, and Cohen kappa / PABAK', () => {
  it('computes paired 2x2 contingency tables and exact + mid-p McNemar p-values on discordant pairs', () => {
    const modelA = [true, true, true, true, true, true, true, false, false];
    const modelB = [true, false, false, false, false, false, false, true, false];
    // a=1 (idx 0), b=6 (idx 1..6), c=1 (idx 7), d=1 (idx 8)
    const table = contingencyFromPairedVerdicts(modelA, modelB);
    expect(table).toEqual({ a: 1, b: 6, c: 1, d: 1, total: 9, discordant: 7 });

    // Exact two-sided binomial on n_d = 7, k = min(6, 1) = 1:
    // P(X <= 1) = (C(7,0) + C(7,1)) / 128 = (1 + 7) / 128 = 8 / 128 = 0.0625 -> two-sided = 0.125
    const exactRes = pairedMcNemarTest(table);
    expect(exactRes.pValue).toBeCloseTo(0.125, 10);

    // Mid-p subtracts C(7,1) / 128 = 7 / 128 = 0.0546875 -> 0.125 - 0.0546875 = 0.0703125
    const midPRes = pairedMcNemarTest(table, { midP: true });
    expect(midPRes.pValue).toBeCloseTo(9 / 128, 10);
    expect(midPRes.midPValue).toBeCloseTo(9 / 128, 10);
    expect(midPRes.exactPValue).toBeCloseTo(0.125, 10);
    expect(midPRes.midPValue).toBeLessThan(midPRes.exactPValue);

    // 6-to-0 discordant split: exact = 2 * (1/64) = 0.03125, mid-p = 1/64 = 0.015625
    const cleanSplit = pairedMcNemarTest({ a: 19, b: 6, c: 0, d: 0 });
    expect(cleanSplit.exactPValue).toBeCloseTo(0.03125, 10);
    expect(cleanSplit.midPValue).toBeCloseTo(0.015625, 10);
    expect(cleanSplit.accuracyDelta).toBeCloseTo(6 / 25, 10);

    // Zero discordant pairs yields p = 1 for both exact and mid-p
    const identical = pairedMcNemarTest({ a: 25, b: 0, c: 0, d: 0 });
    expect(identical.exactPValue).toBe(1);
    expect(identical.midPValue).toBe(1);

    // Equal non-zero discordant pairs (b = c = 2, n_d = 4): exact = 1, mid-p = 1 - 0.5 * C(4,2)/16 = 1 - 3/16 = 13/16
    const tiedDiscordant = pairedMcNemarTest({ a: 10, b: 2, c: 2, d: 4 }, { midP: true });
    expect(tiedDiscordant.exactPValue).toBe(1);
    expect(tiedDiscordant.pValue).toBeCloseTo(13 / 16, 10);

    // Large discordant counts remain numerically stable without overflow
    const large = pairedMcNemarTest({ a: 500, b: 620, c: 580, d: 300 });
    expect(large.exactPValue).toBeGreaterThan(0.2);
    expect(large.exactPValue).toBeLessThan(0.3);
  });

  it('computes non-degenerate Wilson score intervals near 0% and 100% and satisfies complement symmetry', () => {
    // 25/25 on sig-extraction development lines: never collapses to [1, 1]
    const perfect25 = wilsonConfidenceInterval(25, 25, 0.95);
    expect(perfect25.proportion).toBe(1);
    expect(perfect25.upper).toBe(1);
    expect(perfect25.lower).toBeCloseTo(0.8668, 3);

    // 0/25: never collapses to [0, 0]
    const zero25 = wilsonConfidenceInterval(0, 25, 0.95);
    expect(zero25.proportion).toBe(0);
    expect(zero25.lower).toBe(0);
    expect(zero25.upper).toBeCloseTo(1 - perfect25.lower, 10);

    // Exact complement symmetry for arbitrary k, n
    const a = wilsonConfidenceInterval(7, 37, 0.95);
    const b = wilsonConfidenceInterval(30, 37, 0.95);
    expect(a.lower).toBeCloseTo(1 - b.upper, 12);
    expect(a.upper).toBeCloseTo(1 - b.lower, 12);

    // Empty denominator returns full [0, 1] uncertainty
    const empty = wilsonConfidenceInterval(0, 0, 0.95);
    expect(empty.lower).toBe(0);
    expect(empty.upper).toBe(1);

    expect(() => wilsonConfidenceInterval(5, 4)).toThrow(RangeError);
    expect(() => wilsonConfidenceInterval(-1, 10)).toThrow(RangeError);
  });

  it('computes Cohen kappa, prevalence/bias indices, and PABAK under balanced and skewed prevalence', () => {
    // Balanced 2x2 matrix: a=40, b=5, c=5, d=50 (N=100)
    // p_o = 0.90, r1=0.45, c1=0.45, r0=0.55, c0=0.55 -> p_e = 0.2025 + 0.3025 = 0.505
    // kappa = (0.90 - 0.505) / (1 - 0.505) = 0.395 / 0.495 = 79/99
    const balanced = cohensKappa([
      [40, 5],
      [5, 50],
    ]);
    expect(balanced.observedAgreement).toBeCloseTo(0.9, 10);
    expect(balanced.expectedAgreement).toBeCloseTo(0.505, 10);
    expect(balanced.kappa).toBeCloseTo(79 / 99, 10);
    expect(balanced.pabak).toBeCloseTo(0.8, 10);
    expect(balanced.prevalenceIndex).toBeCloseTo(0.1, 10);
    expect(balanced.biasIndex).toBeCloseTo(0, 10);

    // Feinstein-Cicchetti prevalence paradox: 95% positive prevalence with 96% agreement
    // a=95, b=2, c=2, d=1 -> p_o = 0.96, unadjusted kappa drops near 0.31, while PABAK = 2*0.96 - 1 = 0.92
    const skewed = cohensKappa([
      [95, 2],
      [2, 1],
    ]);
    expect(skewed.observedAgreement).toBeCloseTo(0.96, 10);
    expect(skewed.kappa).toBeLessThan(0.35);
    expect(skewed.pabak).toBeCloseTo(0.92, 10);
    expect(skewed.prevalenceIndex).toBeCloseTo(0.94, 10);
    expect(skewed.biasIndex).toBeCloseTo(0, 10);

    // Multi-class 3x3 labeler agreement from paired label arrays
    const rater1 = ['once_daily', 'twice_daily', 'as_needed', 'once_daily', 'as_needed', 'twice_daily'];
    const rater2 = ['once_daily', 'twice_daily', 'as_needed', 'once_daily', 'once_daily', 'twice_daily'];
    const multi = cohensKappaFromPairs(rater1, rater2);
    expect(multi.categories).toEqual(['as_needed', 'once_daily', 'twice_daily']);
    expect(multi.observedAgreement).toBeCloseTo(5 / 6, 10);
    // Generalized 3-class PABAK = (3 * (5/6) - 1) / (3 - 1) = 1.5 / 2 = 0.75
    expect(multi.pabak).toBeCloseTo(0.75, 10);
    expect(multi.kappa).toBeGreaterThan(0.7);
  });
});
