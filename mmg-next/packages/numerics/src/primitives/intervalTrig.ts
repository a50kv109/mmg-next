import type {
  Interval,
  IntervalCertification,
  IntervalFlag,
  IntervalResult,
  IntervalStatus,
} from '@mmg-next/contracts';
import {
  hexToFloat64,
  isSubnormal,
  nextDown,
  nextUp,
} from './ieee754.js';
import {
  addInterval,
  makeInterval,
  mergeIntervalContext,
  mulInterval,
  negInterval,
  pointInterval,
  sqrInterval,
  subInterval,
} from './intervalBasic.js';

/**
 * Certified argument-reduction domain bound per R1_NUMERICAL_FOUNDATION.md §2.1 (AUD-07):
 * For |x| <= 2^20, |k| = |round(x / (pi/2))| <= 667545 < 2^20 (at most 20 bits).
 * Since each 4-word Cody-Waite constant P1..P4 has <= 25 significant mantissa bits,
 * 20 + 25 = 45 <= 53, so k * P1, k * P2, k * P3, k * P4 are ALL EXACT in IEEE-754 binary64.
 */
export const TRIG_CERTIFIED_RANGE_LIMIT = 2 ** 20; // 1_048_576

/**
 * 4-word Cody-Waite decomposition of pi/2 (each word <= 25 significant mantissa bits):
 *   pi/2 - (P1 + P2 + P3 + P4) = 8.478427660368900e-32 in (0, 2^-103)
 * Independently verified to 120 decimal digits via exact rational/decimal arithmetic.
 */
const P1 = hexToFloat64('0x3ff921fb50000000'); // 25 sig bits
const P2 = hexToFloat64('0x3e5110b440000000'); // 23 sig bits
const P3 = hexToFloat64('0x3ce08d3120000000'); // 24 sig bits
const P4 = hexToFloat64('0x3b6198a2e0000000'); // 24 sig bits

const DELTA_PI_UPPER = 2 ** -103; // exact binary64 power of 2; strictly > pi/2 - (P1+P2+P3+P4)
const INV_HALF_PI = 2 / Math.PI;
const MAX_CERTIFIED_K = 667_546;
const MAX_REDUCED_ABS_R = 0.79; // strictly > pi/4 (~0.7853981634) + reduction enclosure width

/**
 * Certified lower bound on 2*pi (strictly <= 2*pi).
 * Used to detect intervals covering a full period: if (b - a)_lo >= 2*pi_hi -> exact [-1, 1].
 */
const TWO_PI_HI = nextUp(hexToFloat64('0x401921fb54442d18')); // strictly > 2*pi

/**
 * Rigorous Lagrange remainder bounds on |r| <= 0.79:
 * - For sin(r) = r * (sum_{j=0}^7 (-1)^j r^{2j}/(2j+1)! + delta_sin):
 *     |delta_sin| <= 0.79^16 / 17! < 6.47e-17 < 2^-53
 *   Adding [-2^-53, +2^-53] BEFORE multiplying by r preserves exact sign and relative accuracy
 *   all the way down to tiny/subnormal arguments near zero.
 * - For cos(r) = sum_{j=0}^8 (-1)^j r^{2j}/(2j)! + R_cos:
 *     |R_cos| <= 0.79^18 / 18! < 2.26e-18 < 2^-58
 */
const REM_SIN_15_REL = 2 ** -53;
const REM_COS_16_ABS = 2 ** -58;

/**
 * Exact 1-ULP IEEE-754 binary64 enclosures of (-1)^j / k! verified via exact rational Fraction(1, k!).
 * Positive entries: [lo, hi] = [down(1/k!), up(1/k!)].
 * Negative entries: [-hi, -lo].
 */
function exactCoeffInterval(loHex: string, hiHex: string, sign: 1 | -1): IntervalResult {
  const lo = hexToFloat64(loHex);
  const hi = hexToFloat64(hiHex);
  return sign === 1 ? makeInterval(lo, hi) : makeInterval(-hi, -lo);
}

// sin(r) / r = c0 + c1*r^2 + c2*r^4 + ... + c7*r^14, c_j = (-1)^j / (2j+1)!
const SIN_COEFFS: readonly IntervalResult[] = Object.freeze([
  pointInterval(1), // +1 / 1!
  exactCoeffInterval('0x3fc5555555555555', '0x3fc5555555555556', -1), // -1 / 3!
  exactCoeffInterval('0x3f81111111111111', '0x3f81111111111112', 1),  // +1 / 5!
  exactCoeffInterval('0x3f2a01a01a01a01a', '0x3f2a01a01a01a01b', -1), // -1 / 7!
  exactCoeffInterval('0x3ec71de3a556c733', '0x3ec71de3a556c734', 1),  // +1 / 9!
  exactCoeffInterval('0x3e5ae64567f544e3', '0x3e5ae64567f544e4', -1), // -1 / 11!
  exactCoeffInterval('0x3de6124613a86d09', '0x3de6124613a86d0a', 1),  // +1 / 13!
  exactCoeffInterval('0x3d6ae7f3e733b81f', '0x3d6ae7f3e733b820', -1), // -1 / 15!
]);

// cos(r) = c0 + c1*r^2 + c2*r^4 + ... + c8*r^16, c_j = (-1)^j / (2j)!
const COS_COEFFS: readonly IntervalResult[] = Object.freeze([
  pointInterval(1), // +1 / 0!
  exactCoeffInterval('0x3fe0000000000000', '0x3fe0000000000000', -1), // -1 / 2! (exact)
  exactCoeffInterval('0x3fa5555555555555', '0x3fa5555555555556', 1),  // +1 / 4!
  exactCoeffInterval('0x3f56c16c16c16c16', '0x3f56c16c16c16c17', -1), // -1 / 6!
  exactCoeffInterval('0x3efa01a01a01a01a', '0x3efa01a01a01a01b', 1),  // +1 / 8!
  exactCoeffInterval('0x3e927e4fb7789f5c', '0x3e927e4fb7789f5d', -1), // -1 / 10!
  exactCoeffInterval('0x3e21eed8eff8d897', '0x3e21eed8eff8d898', 1),  // +1 / 12!
  exactCoeffInterval('0x3da93974a8c07c9d', '0x3da93974a8c07c9e', -1), // -1 / 14!
  exactCoeffInterval('0x3d2ae7f3e733b81f', '0x3d2ae7f3e733b820', 1),  // +1 / 16!
]);

const SIN_REM_REL_IV = makeInterval(-REM_SIN_15_REL, REM_SIN_15_REL);
const COS_REM_ABS_IV = makeInterval(-REM_COS_16_ABS, REM_COS_16_ABS);

function normZero(x: number): number {
  return Object.is(x, -0) ? 0 : x;
}

function buildTrigResult(
  status: IntervalStatus,
  interval: Interval | null,
  certification: IntervalCertification,
  flags: readonly IntervalFlag[]
): IntervalResult {
  const normalized =
    interval === null
      ? null
      : Object.freeze({
          lo: normZero(interval.lo),
          hi: normZero(interval.hi),
        });
  return Object.freeze({
    status,
    interval: normalized,
    certification,
    flags: Object.freeze([...new Set(flags)].sort()),
  });
}

interface ReducedPoint {
  readonly ok: boolean;
  readonly k: number;
  readonly r: IntervalResult;
  readonly exactZero: boolean;
}

/**
 * 4-word Cody-Waite certified point reduction: x = k * (pi/2) + r, with r in [r.lo, r.hi].
 * Uses ZERO native Math.sin/Math.cos calls.
 */
function reducePointModHalfPi(x: number): ReducedPoint {
  if (!Number.isFinite(x) || Math.abs(x) > TRIG_CERTIFIED_RANGE_LIMIT) {
    return { ok: false, k: 0, r: pointInterval(0), exactZero: false };
  }
  if (x === 0) {
    return { ok: true, k: 0, r: pointInterval(0), exactZero: true };
  }

  const k = Math.round(x * INV_HALF_PI);
  if (!Number.isSafeInteger(k) || Math.abs(k) > MAX_CERTIFIED_K) {
    return { ok: false, k: 0, r: pointInterval(0), exactZero: false };
  }

  let r = pointInterval(x);
  if (k !== 0) {
    // All four products k * P_i are bit-exact in binary64 (<= 20 + 25 = 45 <= 53 bits)
    r = subInterval(r, pointInterval(k * P1));
    r = subInterval(r, pointInterval(k * P2));
    r = subInterval(r, pointInterval(k * P3));
    r = subInterval(r, pointInterval(k * P4));

    // Subtract rigorous enclosure of k * delta_pi, where 0 < delta_pi < 2^-103
    const kRemBound = k * DELTA_PI_UPPER;
    const remIv =
      k > 0
        ? makeInterval(0, nextUp(kRemBound))
        : makeInterval(nextDown(kRemBound), 0);
    r = subInterval(r, remIv);
  }

  if (
    r.status !== 'VALID' ||
    r.interval === null ||
    r.certification !== 'CERTIFIED' ||
    Math.abs(r.interval.lo) > MAX_REDUCED_ABS_R ||
    Math.abs(r.interval.hi) > MAX_REDUCED_ABS_R
  ) {
    return { ok: false, k: 0, r: pointInterval(0), exactZero: false };
  }

  return { ok: true, k, r, exactZero: false };
}

/**
 * Certified Taylor polynomial T_{sin, 15}(r) on |r| <= 0.79 with proven Lagrange remainder.
 */
function evalSinTaylorOnReduced(r: IntervalResult): IntervalResult {
  if (r.interval && r.interval.lo === 0 && r.interval.hi === 0) {
    return pointInterval(0);
  }
  const r2 = sqrInterval(r);
  let acc: IntervalResult = SIN_COEFFS[7]!;
  for (let j = 6; j >= 0; j--) {
    acc = addInterval(SIN_COEFFS[j]!, mulInterval(r2, acc));
  }
  // Add multiplicative remainder [-2^-53, +2^-53] inside acc before multiplying by r
  acc = addInterval(acc, SIN_REM_REL_IV);
  return mulInterval(r, acc);
}

/**
 * Certified Taylor polynomial T_{cos, 16}(r) on |r| <= 0.79 with proven Lagrange remainder.
 */
function evalCosTaylorOnReduced(r: IntervalResult): IntervalResult {
  if (r.interval && r.interval.lo === 0 && r.interval.hi === 0) {
    return pointInterval(1);
  }
  const r2 = sqrInterval(r);
  let acc: IntervalResult = COS_COEFFS[8]!;
  for (let j = 7; j >= 0; j--) {
    acc = addInterval(COS_COEFFS[j]!, mulInterval(r2, acc));
  }
  return addInterval(acc, COS_REM_ABS_IV);
}

function clampUnitInterval(iv: Interval): Interval {
  const lo = Math.max(-1, iv.lo);
  const hi = Math.min(1, iv.hi);
  return { lo: normZero(lo), hi: normZero(hi) };
}

function evalTrigAtReducedPoint(
  fn: 'sin' | 'cos',
  red: ReducedPoint
): Interval | null {
  const q = ((red.k % 4) + 4) % 4;
  let res: IntervalResult;

  if (fn === 'sin') {
    switch (q) {
      case 0:
        res = evalSinTaylorOnReduced(red.r);
        break;
      case 1:
        res = evalCosTaylorOnReduced(red.r);
        break;
      case 2:
        res = negInterval(evalSinTaylorOnReduced(red.r));
        break;
      default:
        res = negInterval(evalCosTaylorOnReduced(red.r));
        break;
    }
  } else {
    switch (q) {
      case 0:
        res = evalCosTaylorOnReduced(red.r);
        break;
      case 1:
        res = negInterval(evalSinTaylorOnReduced(red.r));
        break;
      case 2:
        res = negInterval(evalCosTaylorOnReduced(red.r));
        break;
      default:
        res = evalSinTaylorOnReduced(red.r);
        break;
    }
  }

  if (res.status !== 'VALID' || res.interval === null || res.certification !== 'CERTIFIED') {
    return null;
  }
  return clampUnitInterval(res.interval);
}

/**
 * Returns true iff there exists an integer m in [mMin, mMax] such that m ≡ residue (mod 4).
 */
function containsResidueMod4(mMin: number, mMax: number, residue: 0 | 1 | 2 | 3): boolean {
  if (mMin > mMax) return false;
  const offset = (((residue - mMin) % 4) + 4) % 4;
  return mMin + offset <= mMax;
}

function evaluateCertifiedTrig(
  fn: 'sin' | 'cos',
  xRes: IntervalResult
): IntervalResult {
  const ctx = mergeIntervalContext([xRes]);
  if (ctx.shortCircuit || !xRes.interval) {
    return ctx.shortCircuit!;
  }

  const { lo: a, hi: b } = xRes.interval;

  if (Number.isNaN(a) || Number.isNaN(b)) {
    return buildTrigResult(
      'INDETERMINATE',
      null,
      'UNKNOWN',
      [...ctx.inheritedFlags.filter((f) => f !== 'EXACT'), 'INDETERMINATE_OPERATION']
    );
  }

  if (a > b) {
    return buildTrigResult(
      'EMPTY',
      null,
      ctx.certification,
      [...ctx.inheritedFlags.filter((f) => f !== 'EXACT'), 'EMPTY_DOMAIN']
    );
  }

  // Point ±Infinity: lim_{x -> ±Infinity} sin(x) / cos(x) does not exist -> INDETERMINATE (UNKNOWN)
  if ((a === Number.POSITIVE_INFINITY && b === Number.POSITIVE_INFINITY) ||
      (a === Number.NEGATIVE_INFINITY && b === Number.NEGATIVE_INFINITY)) {
    return buildTrigResult(
      'INDETERMINATE',
      null,
      'UNKNOWN',
      [...ctx.inheritedFlags.filter((f) => f !== 'EXACT'), 'INDETERMINATE_OPERATION']
    );
  }

  const nonExactInherited = ctx.inheritedFlags.filter((f) => f !== 'EXACT');

  // Unbounded real ray (e.g. [0, +Infinity] or [-Infinity, +Infinity]): exact real image is [-1, +1]
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return buildTrigResult(
      ctx.baseStatus,
      { lo: -1, hi: 1 },
      ctx.certification,
      [...nonExactInherited, 'OVERFLOW_BOUND']
    );
  }

  // Exact point zero: sin([0, 0]) = [0, 0], cos([0, 0]) = [1, 1]
  if (a === 0 && b === 0) {
    const val = fn === 'sin' ? 0 : 1;
    const flags: IntervalFlag[] = ctx.inputsExact ? [...nonExactInherited, 'EXACT'] : nonExactInherited;
    return buildTrigResult(ctx.baseStatus, { lo: val, hi: val }, ctx.certification, flags);
  }

  // Certified argument reduction domain guard (|x| > 2^20):
  // Reduction is NOT attempted; return guaranteed global bound [-1, +1] with RANGE_REDUCTION_EXCEEDED.
  if (Math.abs(a) > TRIG_CERTIFIED_RANGE_LIMIT || Math.abs(b) > TRIG_CERTIFIED_RANGE_LIMIT) {
    return buildTrigResult(
      ctx.baseStatus,
      { lo: -1, hi: 1 },
      ctx.certification,
      [...nonExactInherited, 'RANGE_REDUCTION_EXCEEDED']
    );
  }

  // Full-period fast path: if guaranteed lower bound on (b - a) >= 2*pi_hi, exact image is [-1, +1]
  const widthCheck = subInterval(pointInterval(b), pointInterval(a));
  if (widthCheck.interval && widthCheck.interval.lo >= TWO_PI_HI) {
    return buildTrigResult(ctx.baseStatus, { lo: -1, hi: 1 }, ctx.certification, nonExactInherited);
  }

  // Endpoint reduction eliminates dependency problem
  const redA = reducePointModHalfPi(a);
  const redB = a === b ? redA : reducePointModHalfPi(b);

  if (!redA.ok || !redB.ok || !redA.r.interval || !redB.r.interval) {
    return buildTrigResult(
      ctx.baseStatus,
      { lo: -1, hi: 1 },
      ctx.certification,
      [...nonExactInherited, 'RANGE_REDUCTION_EXCEEDED']
    );
  }

  const valA = evalTrigAtReducedPoint(fn, redA);
  const valB = a === b ? valA : evalTrigAtReducedPoint(fn, redB);

  if (!valA || !valB) {
    return buildTrigResult(
      ctx.baseStatus,
      { lo: -1, hi: 1 },
      ctx.certification,
      [...nonExactInherited, 'RANGE_REDUCTION_EXCEEDED']
    );
  }

  let lo = Math.min(valA.lo, valB.lo);
  let hi = Math.max(valA.hi, valB.hi);

  if (a < b) {
    // Conservative integer range [mMin, mMax] containing EVERY m such that a <= m*(pi/2) <= b.
    const mMin = redA.r.interval.lo <= 0 ? redA.k : redA.k + 1;
    const mMax = redB.r.interval.hi >= 0 ? redB.k : redB.k - 1;

    const maxResidue: 0 | 1 = fn === 'sin' ? 1 : 0;
    const minResidue: 2 | 3 = fn === 'sin' ? 3 : 2;

    if (containsResidueMod4(mMin, mMax, maxResidue)) {
      hi = 1;
    }
    if (containsResidueMod4(mMin, mMax, minResidue)) {
      lo = -1;
    }
  }

  const clamped = clampUnitInterval({ lo, hi });
  const outFlags: IntervalFlag[] = [...nonExactInherited];
  if (isSubnormal(clamped.lo) || isSubnormal(clamped.hi)) {
    outFlags.push('SUBNORMAL_UNDERFLOW');
  }

  return buildTrigResult(ctx.baseStatus, clamped, ctx.certification, outFlags);
}

/**
 * Certified interval sine sin([a, b]) per R1_NUMERICAL_FOUNDATION.md §2 (AUD-07).
 * Uses 4-word Cody-Waite reduction (|x| <= 2^20), degree-15 Taylor Horner polynomial
 * with proven Lagrange remainder, and exact endpoint monotonicity + extremum restoration.
 * Never calls native Math.sin or Math.cos.
 */
export function sinCertified(x: IntervalResult): IntervalResult {
  return evaluateCertifiedTrig('sin', x);
}

/**
 * Certified interval cosine cos([a, b]) per R1_NUMERICAL_FOUNDATION.md §2 (AUD-07).
 * Uses 4-word Cody-Waite reduction (|x| <= 2^20), degree-16 Taylor Horner polynomial
 * with proven Lagrange remainder, and exact endpoint monotonicity + extremum restoration.
 * Never calls native Math.sin or Math.cos.
 */
export function cosCertified(x: IntervalResult): IntervalResult {
  return evaluateCertifiedTrig('cos', x);
}
