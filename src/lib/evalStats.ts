/**
 * Paired evaluation and inter-rater statistics for clinical model benchmarks:
 * - Paired exact two-sided McNemar test with Lancaster mid-p option
 * - Wilson score confidence intervals (non-degenerate near 0% and 100%)
 * - Cohen's kappa (κ) and Prevalence-and-Bias-Adjusted Kappa (PABAK)
 */

export interface PairedContingencyTable {
  /** Both Model A and Model B correct */
  readonly a: number;
  /** Model A correct, Model B wrong (discordant favoring A) */
  readonly b: number;
  /** Model A wrong, Model B correct (discordant favoring B) */
  readonly c: number;
  /** Both Model A and Model B wrong */
  readonly d: number;
  readonly total: number;
  readonly discordant: number;
}

export interface McNemarOptions {
  /** Return Lancaster mid-p value as primary pValue instead of exact conditional p-value */
  readonly midP?: boolean;
}

export interface McNemarResult {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly total: number;
  readonly discordant: number;
  /** Paired accuracy difference (accuracy_A - accuracy_B) = (b - c) / total */
  readonly accuracyDelta: number;
  /** Selected two-sided p-value (midPValue if opts.midP is true, else exactPValue) */
  readonly pValue: number;
  /** Exact conditional two-sided binomial p-value on discordant pairs */
  readonly exactPValue: number;
  /** Lancaster mid-p two-sided p-value on discordant pairs */
  readonly midPValue: number;
  readonly method: 'exact' | 'mid-p';
}

export interface WilsonInterval {
  readonly k: number;
  readonly n: number;
  readonly proportion: number;
  readonly lower: number;
  readonly upper: number;
  readonly confidenceLevel: number;
}

export interface KappaResult<T = string | number | boolean> {
  readonly total: number;
  readonly observedAgreement: number;
  readonly expectedAgreement: number;
  readonly kappa: number;
  /** Prevalence-and-Bias-Adjusted Kappa: (K * p_o - 1) / (K - 1), equal to 2 * p_o - 1 when K = 2 */
  readonly pabak: number;
  /** Binary Byrt-Bishop-Carlin prevalence index |a - d| / N (null when K !== 2) */
  readonly prevalenceIndex: number | null;
  /** Binary Byrt-Bishop-Carlin bias index |b - c| / N (null when K !== 2) */
  readonly biasIndex: number | null;
  readonly degenerateMarginals: boolean;
  readonly categories?: readonly T[];
}

const LANCZOS_COEFFS = [
  676.5203681218851,
  -1259.1392167224028,
  771.3234287776531,
  -176.6150291621406,
  12.507343278686905,
  -0.13857109526572012,
  9.984369578019572e-6,
  1.5056327351493116e-7,
];

/** Lanczos approximation of ln(Gamma(z)) for z > 0. */
function logGamma(z: number): number {
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const shifted = z - 1;
  let x = 0.9999999999998099;
  for (let i = 0; i < LANCZOS_COEFFS.length; i += 1) {
    x += LANCZOS_COEFFS[i] / (shifted + i + 1);
  }
  const t = shifted + LANCZOS_COEFFS.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

/** Exact log(C(n, k) * 0.5^n) computed in log-space to avoid overflow at large n. */
function logFairBinomialPmf(n: number, k: number): number {
  if (k < 0 || k > n) return -Infinity;
  return logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1) - n * Math.LN2;
}

function logSumExp(logValues: readonly number[]): number {
  if (logValues.length === 0) return -Infinity;
  let maxLog = -Infinity;
  for (const v of logValues) {
    if (v > maxLog) maxLog = v;
  }
  if (!Number.isFinite(maxLog)) return maxLog;
  let sum = 0;
  for (const v of logValues) {
    sum += Math.exp(v - maxLog);
  }
  return maxLog + Math.log(sum);
}

function assertNonNegativeInt(name: string, value: number): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer`);
  }
}

/**
 * Build a paired 2x2 contingency table from item-aligned boolean verdicts of Model A and Model B.
 */
export function contingencyFromPairedVerdicts(
  verdictsA: readonly boolean[],
  verdictsB: readonly boolean[],
): PairedContingencyTable {
  if (verdictsA.length !== verdictsB.length) {
    throw new RangeError('Paired verdict arrays must have identical length');
  }
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  for (let i = 0; i < verdictsA.length; i += 1) {
    const okA = Boolean(verdictsA[i]);
    const okB = Boolean(verdictsB[i]);
    if (okA && okB) a += 1;
    else if (okA && !okB) b += 1;
    else if (!okA && okB) c += 1;
    else d += 1;
  }
  return Object.freeze({
    a,
    b,
    c,
    d,
    total: a + b + c + d,
    discordant: b + c,
  });
}

/**
 * Compute the paired exact two-sided McNemar test on discordant pairs (b vs c),
 * alongside the Lancaster mid-p value.
 */
export function pairedMcNemarTest(
  counts: { readonly a?: number; readonly b: number; readonly c: number; readonly d?: number },
  opts: McNemarOptions = {},
): McNemarResult {
  const a = counts.a ?? 0;
  const b = counts.b;
  const c = counts.c;
  const d = counts.d ?? 0;
  assertNonNegativeInt('a', a);
  assertNonNegativeInt('b', b);
  assertNonNegativeInt('c', c);
  assertNonNegativeInt('d', d);

  const total = a + b + c + d;
  const discordant = b + c;
  const accuracyDelta = total > 0 ? (b - c) / total : 0;

  let exactPValue = 1;
  let midPValue = 1;

  if (discordant > 0) {
    const k = Math.min(b, c);
    if (b === c) {
      exactPValue = 1;
      const centerPmf = Math.exp(logFairBinomialPmf(discordant, k));
      midPValue = Math.max(0, Math.min(1, 1 - 0.5 * centerPmf));
    } else {
      const lowerTailLogs: number[] = [];
      for (let j = 0; j <= k; j += 1) {
        lowerTailLogs.push(logFairBinomialPmf(discordant, j));
      }
      const oneSidedTail = Math.exp(logSumExp(lowerTailLogs));
      const boundaryPmf = Math.exp(lowerTailLogs[lowerTailLogs.length - 1]);
      exactPValue = Math.max(0, Math.min(1, 2 * oneSidedTail));
      midPValue = Math.max(0, Math.min(1, 2 * oneSidedTail - boundaryPmf));
    }
  }

  const useMidP = Boolean(opts.midP);
  return Object.freeze({
    a,
    b,
    c,
    d,
    total,
    discordant,
    accuracyDelta,
    pValue: useMidP ? midPValue : exactPValue,
    exactPValue,
    midPValue,
    method: useMidP ? 'mid-p' : 'exact',
  });
}

/** Acklam rational approximation of the standard normal quantile Phi^{-1}(p) for p in (0, 1). */
function normalQuantile(p: number): number {
  if (p <= 0 || p >= 1 || Number.isNaN(p)) {
    throw new RangeError('Probability p must lie strictly in (0, 1)');
  }
  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.38357751867269e2,
    -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

function twoSidedCriticalZ(confidenceLevel: number): number {
  if (!Number.isFinite(confidenceLevel) || confidenceLevel <= 0 || confidenceLevel >= 1) {
    throw new RangeError('confidenceLevel must lie strictly between 0 and 1');
  }
  if (Math.abs(confidenceLevel - 0.95) < 1e-12) return 1.959963984540054;
  if (Math.abs(confidenceLevel - 0.99) < 1e-12) return 2.5758293035489004;
  if (Math.abs(confidenceLevel - 0.9) < 1e-12) return 1.6448536269514722;
  return normalQuantile(0.5 + confidenceLevel / 2);
}

/**
 * Compute the Wilson score confidence interval for binomial proportion k / n.
 * Unlike naive Wald intervals, Wilson intervals stay bounded in [0, 1] and
 * non-degenerate at k = 0 and k = n.
 */
export function wilsonConfidenceInterval(
  k: number,
  n: number,
  confidenceLevel = 0.95,
): WilsonInterval {
  assertNonNegativeInt('k', k);
  assertNonNegativeInt('n', n);
  if (k > n) {
    throw new RangeError('Success count k cannot exceed denominator n');
  }
  const z = twoSidedCriticalZ(confidenceLevel);
  if (n === 0) {
    return Object.freeze({
      k: 0,
      n: 0,
      proportion: 0,
      lower: 0,
      upper: 1,
      confidenceLevel,
    });
  }

  const pHat = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (pHat + z2 / (2 * n)) / denom;
  const halfWidth = (z * Math.sqrt((pHat * (1 - pHat)) / n + z2 / (4 * n * n))) / denom;

  const lower = k === 0 ? 0 : Math.max(0, center - halfWidth);
  const upper = k === n ? 1 : Math.min(1, center + halfWidth);

  return Object.freeze({
    k,
    n,
    proportion: pHat,
    lower,
    upper,
    confidenceLevel,
  });
}

/**
 * Compute Cohen's kappa (κ) and Prevalence-and-Bias-Adjusted Kappa (PABAK)
 * from a square K x K confusion matrix (K >= 2).
 */
export function cohensKappa(matrix: readonly (readonly number[])[]): KappaResult<never> {
  const k = matrix.length;
  if (k < 2) {
    throw new RangeError('Confusion matrix must have at least 2 categories');
  }
  const rowTotals = new Array<number>(k).fill(0);
  const colTotals = new Array<number>(k).fill(0);
  let total = 0;
  let diagonal = 0;

  for (let i = 0; i < k; i += 1) {
    const row = matrix[i];
    if (!Array.isArray(row) || row.length !== k) {
      throw new RangeError('Confusion matrix must be square (K x K)');
    }
    for (let j = 0; j < k; j += 1) {
      const count = row[j];
      if (!Number.isFinite(count) || count < 0) {
        throw new RangeError('Confusion matrix counts must be finite non-negative numbers');
      }
      rowTotals[i] += count;
      colTotals[j] += count;
      total += count;
      if (i === j) diagonal += count;
    }
  }

  if (total === 0) {
    throw new RangeError('Confusion matrix total count must be positive');
  }

  const observedAgreement = diagonal / total;
  let expectedAgreement = 0;
  for (let i = 0; i < k; i += 1) {
    expectedAgreement += (rowTotals[i] / total) * (colTotals[i] / total);
  }

  const degenerateMarginals = Math.abs(1 - expectedAgreement) < 1e-15;
  const kappa = degenerateMarginals
    ? observedAgreement >= 1 - 1e-15
      ? 1
      : 0
    : (observedAgreement - expectedAgreement) / (1 - expectedAgreement);

  const pabak = (k * observedAgreement - 1) / (k - 1);
  const prevalenceIndex = k === 2 ? Math.abs(matrix[0][0] - matrix[1][1]) / total : null;
  const biasIndex = k === 2 ? Math.abs(matrix[0][1] - matrix[1][0]) / total : null;

  return Object.freeze({
    total,
    observedAgreement,
    expectedAgreement,
    kappa,
    pabak,
    prevalenceIndex,
    biasIndex,
    degenerateMarginals,
  });
}

/**
 * Compute Cohen's kappa and PABAK directly from two item-aligned rater label arrays.
 */
export function cohensKappaFromPairs<T extends string | number | boolean>(
  raterA: readonly T[],
  raterB: readonly T[],
): KappaResult<T> {
  if (raterA.length !== raterB.length || raterA.length === 0) {
    throw new RangeError('Rater arrays must be non-empty and have identical length');
  }
  const seen = new Set<T>();
  for (let i = 0; i < raterA.length; i += 1) {
    seen.add(raterA[i]);
    seen.add(raterB[i]);
  }
  const categories = [...seen].sort((left, right) =>
    String(left).localeCompare(String(right)),
  );
  if (categories.length < 2) {
    // Unanimous single-category ratings: expand with a zero-count complement row so K >= 2
    return Object.freeze({
      total: raterA.length,
      observedAgreement: 1,
      expectedAgreement: 1,
      kappa: 1,
      pabak: 1,
      prevalenceIndex: 1,
      biasIndex: 0,
      degenerateMarginals: true,
      categories: Object.freeze(categories),
    });
  }

  const indexByCategory = new Map<T, number>();
  categories.forEach((cat, idx) => indexByCategory.set(cat, idx));
  const k = categories.length;
  const matrix = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < raterA.length; i += 1) {
    const r = indexByCategory.get(raterA[i])!;
    const c = indexByCategory.get(raterB[i])!;
    matrix[r][c] += 1;
  }

  const base = cohensKappa(matrix);
  return Object.freeze({
    ...base,
    categories: Object.freeze(categories),
  });
}
