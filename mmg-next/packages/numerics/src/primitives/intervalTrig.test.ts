import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TRIG_CERTIFIED_RANGE_LIMIT,
  addInterval,
  cosCertified,
  makeInterval,
  mulInterval,
  nextDown,
  nextUp,
  pointInterval,
  sinCertified,
  sqrInterval,
  sqrtInterval,
} from './index.js';

// ---------------------------------------------------------------------------
// Independent 256-bit BigInt fixed-point oracle (>75 decimal digits precision)
// Zero floating-point trig calls; converts binary64 endpoints bit-exactly.
// ---------------------------------------------------------------------------

const GUARD_BITS = 288n;
const ORACLE_BITS = 256n;
const GUARD_SHIFT = GUARD_BITS - ORACLE_BITS;
const ONE_G = 1n << GUARD_BITS;
const ONE_O = 1n << ORACLE_BITS;

function atanInvBigInt(m: bigint): bigint {
  const m2 = m * m;
  let term = ONE_G / m;
  let sum = term;
  let k = 1n;
  while (term !== 0n) {
    term = -term / m2;
    const add = term / (2n * k + 1n);
    if (add === 0n) break;
    sum += add;
    k += 1n;
  }
  return sum;
}

// Machin's formula: pi = 16*atan(1/5) - 4*atan(1/239) at 288-bit precision
const PI_G = 16n * atanInvBigInt(5n) - 4n * atanInvBigInt(239n);
const HALF_PI_G = PI_G >> 1n;

const f64View = new Float64Array(1);
const u64View = new BigUint64Array(f64View.buffer);

/**
 * Converts a finite binary64 value to its exact mathematical value * 2^scaleBits (rounded to nearest BigInt
 * only if |x| < 2^-scaleBits, otherwise bit-exact for all |x| >= 2^-200).
 */
function float64ToScaledBigInt(x: number, scaleBits: bigint): bigint {
  assert.ok(Number.isFinite(x));
  if (x === 0) return 0n;
  f64View[0] = x;
  const bits = u64View[0] ?? 0n;
  const sign = (bits >> 63n) === 1n ? -1n : 1n;
  const expBits = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);

  let mantissa: bigint;
  let exp2: bigint;
  if (expBits === 0) {
    mantissa = frac;
    exp2 = -1022n - 52n;
  } else {
    mantissa = (1n << 52n) | frac;
    exp2 = BigInt(expBits - 1023) - 52n;
  }

  const shift = exp2 + scaleBits;
  const mag = shift >= 0n ? mantissa << shift : mantissa >> -shift;
  return sign * mag;
}

function oracleSinCosScaled256(x: number): { readonly sin: bigint; readonly cos: bigint } {
  const xG = float64ToScaledBigInt(x, GUARD_BITS);
  // Nearest integer multiple of pi/2
  const halfStep = HALF_PI_G >> 1n;
  const k = xG >= 0n ? (xG + halfStep) / HALF_PI_G : -((-xG + halfStep) / HALF_PI_G);
  const rG = xG - k * HALF_PI_G;

  // Taylor series for sin(r) and cos(r) at 288-bit fixed-point precision
  let sinSum = rG;
  let sinTerm = rG;
  let n = 1n;
  while (sinTerm !== 0n) {
    sinTerm = -(sinTerm * rG) / ONE_G;
    sinTerm = (sinTerm * rG) / ONE_G;
    sinTerm = sinTerm / ((2n * n) * (2n * n + 1n));
    if (sinTerm === 0n) break;
    sinSum += sinTerm;
    n += 1n;
  }

  let cosSum = ONE_G;
  let cosTerm = ONE_G;
  n = 1n;
  while (cosTerm !== 0n) {
    cosTerm = -(cosTerm * rG) / ONE_G;
    cosTerm = (cosTerm * rG) / ONE_G;
    cosTerm = cosTerm / ((2n * n - 1n) * (2n * n));
    if (cosTerm === 0n) break;
    cosSum += cosTerm;
    n += 1n;
  }

  const q = Number(((k % 4n) + 4n) % 4n);
  let outSinG: bigint;
  let outCosG: bigint;
  switch (q) {
    case 0:
      outSinG = sinSum;
      outCosG = cosSum;
      break;
    case 1:
      outSinG = cosSum;
      outCosG = -sinSum;
      break;
    case 2:
      outSinG = -sinSum;
      outCosG = -cosSum;
      break;
    default:
      outSinG = -cosSum;
      outCosG = sinSum;
      break;
  }

  return {
    sin: outSinG >> GUARD_SHIFT,
    cos: outCosG >> GUARD_SHIFT,
  };
}

function assertOracleInclusion(
  fn: 'sin' | 'cos',
  x: number,
  maxWidth: number
): { lo: number; hi: number } {
  const res = fn === 'sin' ? sinCertified(pointInterval(x)) : cosCertified(pointInterval(x));
  assert.equal(res.status, 'VALID', `${fn}(${x}) status`);
  assert.equal(res.certification, 'CERTIFIED', `${fn}(${x}) certification`);
  assert.ok(res.interval, `${fn}(${x}) interval`);

  const { lo, hi } = res.interval;
  assert.ok(lo <= hi, `${fn}(${x}): lo <= hi`);
  assert.ok(lo >= -1 && hi <= 1, `${fn}(${x}): within [-1, 1]`);
  assert.ok(hi - lo <= maxWidth, `${fn}(${x}) width ${hi - lo} exceeds ${maxWidth}`);

  const exact = oracleSinCosScaled256(x)[fn];
  const loScaled = float64ToScaledBigInt(lo, ORACLE_BITS);
  const hiScaled = float64ToScaledBigInt(hi, ORACLE_BITS);
  // Allow 16 units at 2^-256 (~1e-76) for oracle truncation while binary64 ULP is >= 2^-53 (~1e-16)
  const oracleTol = 16n;
  assert.ok(
    loScaled <= exact + oracleTol && exact - oracleTol <= hiScaled,
    `SOUNDNESS VIOLATION for ${fn}(${x}): exact not inside [${lo}, ${hi}]`
  );
  return { lo, hi };
}

// ---------------------------------------------------------------------------
// 1. Exact special values: sin([0, 0]) and cos([0, 0])
// ---------------------------------------------------------------------------

test('Exact zero point intervals: sin([0, 0]) = [0, 0] and cos([0, 0]) = [1, 1]', () => {
  const s0 = sinCertified(pointInterval(0));
  assert.equal(s0.status, 'VALID');
  assert.equal(s0.certification, 'CERTIFIED');
  assert.deepEqual(s0.interval, { lo: 0, hi: 0 });
  assert.ok(s0.flags.includes('EXACT'));

  const c0 = cosCertified(pointInterval(0));
  assert.equal(c0.status, 'VALID');
  assert.equal(c0.certification, 'CERTIFIED');
  assert.deepEqual(c0.interval, { lo: 1, hi: 1 });
  assert.ok(c0.flags.includes('EXACT'));

  // Negative zero normalizes identically
  const sNeg0 = sinCertified(pointInterval(-0));
  assert.deepEqual(sNeg0.interval, { lo: 0, hi: 0 });
});

// ---------------------------------------------------------------------------
// 2. Small intervals, sign-change boundaries, and subnormal arguments
// ---------------------------------------------------------------------------

test('Small intervals, tiny/subnormal arguments, and sign-change boundaries preserve exact sign and inclusion', () => {
  // Strictly positive small interval near 0
  const sPos = sinCertified(makeInterval(1e-10, 2e-10));
  assert.equal(sPos.status, 'VALID');
  assert.equal(sPos.certification, 'CERTIFIED');
  assert.ok(sPos.interval && sPos.interval.lo > 0 && sPos.interval.hi > sPos.interval.lo);
  assert.ok(sPos.interval.lo <= 1e-10 && sPos.interval.hi >= 2e-10 * (1 - 1e-15));

  // Extremely small positive interval near 0 (1e-20): relative remainder keeps lo > 0!
  const sTiny = sinCertified(makeInterval(1e-20, 2e-20));
  assert.ok(sTiny.interval && sTiny.interval.lo > 0);

  // Strictly negative small interval near 0
  const sNeg = sinCertified(makeInterval(-2e-10, -1e-10));
  assert.ok(sNeg.interval && sNeg.interval.hi < 0);

  // Straddling 0
  const sZeroCross = sinCertified(makeInterval(-1e-9, 1e-9));
  assert.ok(sZeroCross.interval && sZeroCross.interval.lo < 0 && sZeroCross.interval.hi > 0);

  const cZeroCross = cosCertified(makeInterval(-1e-4, 1e-4));
  assert.ok(cZeroCross.interval && cZeroCross.interval.hi === 1 && cZeroCross.interval.lo < 1 && cZeroCross.interval.lo > 0.99999999);

  // Subnormal point input
  const sSub = sinCertified(pointInterval(Number.MIN_VALUE));
  assert.equal(sSub.status, 'VALID');
  assert.equal(sSub.certification, 'CERTIFIED');
  assert.ok(sSub.interval && sSub.interval.lo >= 0 && sSub.interval.hi >= Number.MIN_VALUE);

  // Sign-change boundary for cos near pi/2 and sin near pi
  const cosBeforeHalfPi = cosCertified(makeInterval(Math.PI / 2 - 1e-9, Math.PI / 2 - 1e-10));
  assert.ok(cosBeforeHalfPi.interval && cosBeforeHalfPi.interval.lo > 0);
  const cosAfterHalfPi = cosCertified(makeInterval(Math.PI / 2 + 1e-10, Math.PI / 2 + 1e-9));
  assert.ok(cosAfterHalfPi.interval && cosAfterHalfPi.interval.hi < 0);

  const sinBeforePi = sinCertified(makeInterval(Math.PI - 1e-9, Math.PI - 1e-10));
  assert.ok(sinBeforePi.interval && sinBeforePi.interval.lo > 0);
  const sinAfterPi = sinCertified(makeInterval(Math.PI + 1e-10, Math.PI + 1e-9));
  assert.ok(sinAfterPi.interval && sinAfterPi.interval.hi < 0);
});

// ---------------------------------------------------------------------------
// 3. Intervals crossing pi/2, pi, 3pi/2, 2pi, and containing extrema
// ---------------------------------------------------------------------------

test('Intervals crossing pi/2, pi, 3pi/2, and extrema restore exact +/-1 bounds without false inflation', () => {
  // Crosses pi/2: sin reaches +1, cos crosses 0 monotonically
  const sCrossHalfPi = sinCertified(makeInterval(1.0, 2.0));
  assert.ok(sCrossHalfPi.interval);
  assert.equal(sCrossHalfPi.interval.hi, 1);
  assert.ok(sCrossHalfPi.interval.lo > 0.84 && sCrossHalfPi.interval.lo < 0.85);

  const cCrossHalfPi = cosCertified(makeInterval(1.0, 2.0));
  assert.ok(cCrossHalfPi.interval);
  assert.ok(cCrossHalfPi.interval.lo < -0.41 && cCrossHalfPi.interval.lo > -0.42);
  assert.ok(cCrossHalfPi.interval.hi > 0.54 && cCrossHalfPi.interval.hi < 0.55);

  // Razor-thin 1-ULP bracket around exact pi/2 (Math.PI/2 < exact pi/2 < nextUp(Math.PI/2))
  const sRazorHalfPi = sinCertified(makeInterval(Math.PI / 2, nextUp(Math.PI / 2)));
  assert.ok(sRazorHalfPi.interval);
  assert.equal(sRazorHalfPi.interval.hi, 1);
  assert.ok(sRazorHalfPi.interval.lo > 1 - 1e-14);

  const cRazorHalfPi = cosCertified(makeInterval(Math.PI / 2, nextUp(Math.PI / 2)));
  assert.ok(cRazorHalfPi.interval);
  assert.ok(cRazorHalfPi.interval.lo < 0 && cRazorHalfPi.interval.hi > 0);

  // Crosses pi: cos reaches -1, sin crosses 0
  const cCrossPi = cosCertified(makeInterval(3.0, 3.3));
  assert.ok(cCrossPi.interval);
  assert.equal(cCrossPi.interval.lo, -1);
  assert.ok(cCrossPi.interval.hi < -0.98);

  const sCrossPi = sinCertified(makeInterval(3.0, 3.3));
  assert.ok(sCrossPi.interval);
  assert.ok(sCrossPi.interval.lo < -0.15 && sCrossPi.interval.hi > 0.14);

  // Crosses 3pi/2: sin reaches -1
  const sCross3HalfPi = sinCertified(makeInterval(4.5, 5.0));
  assert.ok(sCross3HalfPi.interval);
  assert.equal(sCross3HalfPi.interval.lo, -1);
  assert.ok(sCross3HalfPi.interval.hi < -0.95);

  // Crosses both -pi/2 and +pi/2: sin covers [-1, 1], cos covers [0, 1] (no -1!)
  const sSym = sinCertified(makeInterval(-1.6, 1.6));
  assert.deepEqual(sSym.interval, { lo: -1, hi: 1 });
  const cSym = cosCertified(makeInterval(-1.6, 1.6));
  assert.ok(cSym.interval && cSym.interval.hi === 1 && cSym.interval.lo > -0.03 && cSym.interval.lo < 0);

  // Strictly monotonic interval [0.2, 1.0]: neither sin nor cos should spuriously hit +/-1
  const sMono = sinCertified(makeInterval(0.2, 1.0));
  assert.ok(sMono.interval && sMono.interval.lo > 0.19 && sMono.interval.hi < 0.85);
  const cMono = cosCertified(makeInterval(0.2, 1.0));
  assert.ok(cMono.interval && cMono.interval.lo > 0.54 && cMono.interval.hi < 0.99);
});

// ---------------------------------------------------------------------------
// 4. Intervals of width >= 2*pi and negative arguments
// ---------------------------------------------------------------------------

test('Intervals of width >= 2*pi return certified [-1, 1] and negative arguments match symmetry', () => {
  const wide1 = sinCertified(makeInterval(0, nextUp(2 * Math.PI)));
  assert.equal(wide1.status, 'VALID');
  assert.equal(wide1.certification, 'CERTIFIED');
  assert.deepEqual(wide1.interval, { lo: -1, hi: 1 });
  assert.ok(!wide1.flags.includes('RANGE_REDUCTION_EXCEEDED'));

  const wide2 = cosCertified(makeInterval(-10, 10));
  assert.deepEqual(wide2.interval, { lo: -1, hi: 1 });
  assert.ok(!wide2.flags.includes('RANGE_REDUCTION_EXCEEDED'));

  // Symmetry on negative intervals: sin([-b, -a]) == -sin([a, b]), cos([-b, -a]) == cos([a, b])
  const posSin = sinCertified(makeInterval(0.4, 2.1));
  const negSin = sinCertified(makeInterval(-2.1, -0.4));
  assert.ok(posSin.interval && negSin.interval);
  assert.equal(negSin.interval.lo, -posSin.interval.hi);
  assert.equal(negSin.interval.hi, -posSin.interval.lo);

  const posCos = cosCertified(makeInterval(0.4, 2.1));
  const negCos = cosCertified(makeInterval(-2.1, -0.4));
  assert.deepEqual(negCos.interval, posCos.interval);
});

// ---------------------------------------------------------------------------
// 5. High-precision 256-bit oracle verification up to |x| = 2^20 + Pythagorean check
// ---------------------------------------------------------------------------

test('256-bit independent BigInt oracle verifies 0 inclusion violations and width <= 1e-13 across [-2^20, 2^20]', () => {
  const samplePoints: readonly number[] = [
    0,
    1e-15,
    -1e-15,
    1e-7,
    0.1,
    -0.1,
    0.5,
    0.7853981633974483, // pi/4
    1.0,
    1.5707963267948966, // pi/2
    nextUp(Math.PI / 2),
    nextDown(Math.PI / 2),
    2.0943951023931953, // 2pi/3 (Spindle Torus pinch v1)
    Math.PI,
    nextUp(Math.PI),
    4.1887902047863905, // 4pi/3 (Spindle Torus pinch v2)
    (3 * Math.PI) / 2,
    2 * Math.PI,
    -Math.PI / 2,
    -Math.PI,
    -100,
    100,
    355, // near 113*pi (classic range reduction stress point)
    1000,
    -1000,
    10_000,
    -10_000,
    100_000,
    -100_000,
    355 * 2048, // 727040 ~ 231424*pi
    1_000_000,
    -1_000_000,
    TRIG_CERTIFIED_RANGE_LIMIT,
    -TRIG_CERTIFIED_RANGE_LIMIT,
  ];

  for (const x of samplePoints) {
    assertOracleInclusion('sin', x, 1e-13);
    assertOracleInclusion('cos', x, 1e-13);

    // Pythagorean identity: 1 MUST lie inside sin^2(x) + cos^2(x)
    const s = sinCertified(pointInterval(x));
    const c = cosCertified(pointInterval(x));
    const pyth = addInterval(sqrInterval(s), sqrInterval(c));
    assert.equal(pyth.status, 'VALID');
    assert.equal(pyth.certification, 'CERTIFIED');
    assert.ok(pyth.interval && pyth.interval.lo <= 1 && pyth.interval.hi >= 1, `1 in sin^2+cos^2 at x=${x}`);
  }
});

// ---------------------------------------------------------------------------
// 6. Large arguments beyond M_cert = 2^20 and unbounded / indeterminate cases
// ---------------------------------------------------------------------------

test('Large arguments > 2^20 return safe [-1, 1] + RANGE_REDUCTION_EXCEEDED; invalid/indeterminate return UNKNOWN', () => {
  for (const big of [
    TRIG_CERTIFIED_RANGE_LIMIT + 1,
    -(TRIG_CERTIFIED_RANGE_LIMIT + 1),
    1e9,
    -1e15,
    1e100,
    Number.MAX_VALUE,
  ]) {
    const s = sinCertified(pointInterval(big));
    assert.equal(s.status, 'VALID');
    assert.equal(s.certification, 'CERTIFIED');
    assert.deepEqual(s.interval, { lo: -1, hi: 1 });
    assert.ok(s.flags.includes('RANGE_REDUCTION_EXCEEDED'));

    const c = cosCertified(pointInterval(big));
    assert.equal(c.status, 'VALID');
    assert.equal(c.certification, 'CERTIFIED');
    assert.deepEqual(c.interval, { lo: -1, hi: 1 });
    assert.ok(c.flags.includes('RANGE_REDUCTION_EXCEEDED'));
  }

  // Point +Infinity and -Infinity: limit does not exist -> INDETERMINATE / UNKNOWN
  for (const inf of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const sInf = sinCertified(pointInterval(inf));
    assert.equal(sInf.status, 'INDETERMINATE');
    assert.equal(sInf.interval, null);
    assert.equal(sInf.certification, 'UNKNOWN');
    assert.ok(sInf.flags.includes('INDETERMINATE_OPERATION'));

    const cInf = cosCertified(pointInterval(inf));
    assert.equal(cInf.status, 'INDETERMINATE');
    assert.equal(cInf.interval, null);
    assert.equal(cInf.certification, 'UNKNOWN');
  }

  // Unbounded real ray [0, +Infinity] and [-Infinity, +Infinity]: exact real image [-1, 1] + OVERFLOW_BOUND
  const ray = sinCertified(makeInterval(0, Number.POSITIVE_INFINITY));
  assert.equal(ray.status, 'VALID');
  assert.equal(ray.certification, 'CERTIFIED');
  assert.deepEqual(ray.interval, { lo: -1, hi: 1 });
  assert.ok(ray.flags.includes('OVERFLOW_BOUND'));

  // NaN input -> INDETERMINATE / UNKNOWN
  const nanRes = cosCertified(pointInterval(Number.NaN));
  assert.equal(nanRes.status, 'INDETERMINATE');
  assert.equal(nanRes.interval, null);
  assert.equal(nanRes.certification, 'UNKNOWN');

  // Empty interval propagates EMPTY
  const emptyRes = sinCertified(makeInterval(2, 1));
  assert.equal(emptyRes.status, 'EMPTY');
  assert.equal(emptyRes.interval, null);

  // PARTIAL_DOMAIN (e.g. from sqrt([-1, 4])) MUST propagate PARTIAL_DOMAIN + UNKNOWN (never CERTIFIED!)
  const partialRes = sinCertified(sqrtInterval(makeInterval(-1, 4)));
  assert.equal(partialRes.status, 'PARTIAL_DOMAIN');
  assert.equal(partialRes.certification, 'UNKNOWN');

  // UNKNOWN input certification MUST NOT be upgraded to CERTIFIED
  const unknownIn = cosCertified(makeInterval(0.1, 0.2, 'UNKNOWN'));
  assert.equal(unknownIn.status, 'VALID');
  assert.equal(unknownIn.certification, 'UNKNOWN');
});

// ---------------------------------------------------------------------------
// 7. Inclusion monotonicity, Spindle Torus Jacobian readiness, AUD-07 audit & mutation test
// ---------------------------------------------------------------------------

test('Inclusion monotonicity, Spindle Torus R+r*cos(v) sign certification, AUD-07 no-Math.sin/cos check, and mutation check', () => {
  // Inclusion monotonicity: A subset B => f(A) subset f(B)
  const A = makeInterval(1.1, 1.7);
  const B = makeInterval(0.8, 2.3);
  for (const fn of [sinCertified, cosCertified] as const) {
    const fA = fn(A);
    const fB = fn(B);
    assert.ok(fA.interval && fB.interval);
    assert.ok(fB.interval.lo <= fA.interval.lo && fA.interval.hi <= fB.interval.hi);
  }

  // Spindle Torus (R=1, r=2): rho(v) = R + r*cos(v) vanishes at v1 = 2pi/3 (~2.0943951) and v2 = 4pi/3
  const R = pointInterval(1);
  const r = pointInterval(2);
  const rhoOuter = addInterval(R, mulInterval(r, cosCertified(makeInterval(0, 2.0))));
  assert.ok(rhoOuter.interval && rhoOuter.interval.lo > 0, 'outer band strictly positive');

  const rhoPinch = addInterval(R, mulInterval(r, cosCertified(makeInterval(2.09, 2.10))));
  assert.ok(rhoPinch.interval && rhoPinch.interval.lo < 0 && rhoPinch.interval.hi > 0, 'pinch bracket contains 0');

  const rhoInner = addInterval(R, mulInterval(r, cosCertified(makeInterval(2.2, 4.1))));
  assert.ok(rhoInner.interval && rhoInner.interval.hi < 0, 'inner lemon strictly negative');

  // AUD-07 source-code check: intervalTrig.ts MUST NOT call native Math.sin or Math.cos
  const trigFilePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'intervalTrig.ts');
  const trigSource = fs.readFileSync(trigFilePath, 'utf8');
  const stripped = trigSource
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assert.equal(/\bMath\.(sin|cos)\b/.test(stripped), false, 'intervalTrig.ts must never call Math.sin or Math.cos');

  // Mutation test: shifting lo up by +1000 ULP on a tight point enclosure must fail the 256-bit oracle
  const xTest = 1.23456789;
  const tight = assertOracleInclusion('sin', xTest, 1e-13);
  let mutatedLo = tight.lo;
  for (let i = 0; i < 1000; i++) {
    mutatedLo = nextUp(mutatedLo);
  }
  const exact = oracleSinCosScaled256(xTest).sin;
  const mutatedLoScaled = float64ToScaledBigInt(mutatedLo, ORACLE_BITS);
  assert.ok(mutatedLoScaled > exact, 'mutation check must detect unsoundly tightened lower bound');
});
