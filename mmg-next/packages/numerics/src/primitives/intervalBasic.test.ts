import test from 'node:test';
import assert from 'node:assert/strict';
import {
  absInterval,
  addInterval,
  divInterval,
  makeInterval,
  mulInterval,
  negInterval,
  pointInterval,
  sqrInterval,
  sqrtInterval,
  subInterval,
} from './intervalBasic.js';
import { MIN_NORMAL_FLOAT64 } from './ieee754.js';

/**
 * Independent Exact Rational Oracle using BigInt (zero floating-point arithmetic!).
 * Converts any finite IEEE-754 binary64 exactly into num / den where den is a power of 2.
 */
interface ExactRat {
  readonly num: bigint;
  readonly den: bigint; // strictly > 0n
}

const f64View = new Float64Array(1);
const u64View = new BigUint64Array(f64View.buffer);

function float64ToExactRat(x: number): ExactRat {
  assert.ok(Number.isFinite(x), `Expected finite binary64, got ${x}`);
  if (x === 0) return { num: 0n, den: 1n };

  f64View[0] = x;
  const bits = u64View[0] ?? 0n;
  const sign = (bits >> 63n) === 1n ? -1n : 1n;
  const expBits = Number((bits >> 52n) & 0x7ffn);
  const fracBits = bits & 0x000fffffffffffffn;

  let mantissa: bigint;
  let exp2: number;
  if (expBits === 0) {
    // Subnormal: (-1)^s * frac * 2^-1074
    mantissa = fracBits;
    exp2 = -1074;
  } else {
    // Normal: (-1)^s * (2^52 + frac) * 2^(expBits - 1023 - 52)
    mantissa = (1n << 52n) | fracBits;
    exp2 = expBits - 1075;
  }

  if (exp2 >= 0) {
    return { num: sign * (mantissa << BigInt(exp2)), den: 1n };
  }
  return { num: sign * mantissa, den: 1n << BigInt(-exp2) };
}

function ratAdd(a: ExactRat, b: ExactRat): ExactRat {
  return { num: a.num * b.den + b.num * a.den, den: a.den * b.den };
}

function ratSub(a: ExactRat, b: ExactRat): ExactRat {
  return { num: a.num * b.den - b.num * a.den, den: a.den * b.den };
}

function ratMul(a: ExactRat, b: ExactRat): ExactRat {
  return { num: a.num * b.num, den: a.den * b.den };
}

function ratDiv(a: ExactRat, b: ExactRat): ExactRat {
  assert.ok(b.num !== 0n, 'Exact division by zero');
  if (b.num < 0n) {
    return { num: -a.num * b.den, den: a.den * -b.num };
  }
  return { num: a.num * b.den, den: a.den * b.num };
}

function ratLe(a: ExactRat, b: ExactRat): boolean {
  return a.num * b.den <= b.num * a.den;
}

function assertExactRatEnclosed(
  exact: ExactRat,
  lo: number,
  hi: number,
  context: string
): void {
  if (lo !== Number.NEGATIVE_INFINITY) {
    assert.ok(
      Number.isFinite(lo) && ratLe(float64ToExactRat(lo), exact),
      `SOUNDNESS VIOLATION (lo > exact) in ${context}: lo=${lo}`
    );
  }
  if (hi !== Number.POSITIVE_INFINITY) {
    assert.ok(
      Number.isFinite(hi) && ratLe(exact, float64ToExactRat(hi)),
      `SOUNDNESS VIOLATION (hi < exact) in ${context}: hi=${hi}`
    );
  }
}

test('BigInt Exact Rational Oracle verifies soundness of +, -, *, /, sqr, sqrt across normal, subnormal, and extreme scales', () => {
  const scalars = [
    -1e308,
    -1e100,
    -Math.PI,
    -1,
    -0.3,
    -0.1,
    -MIN_NORMAL_FLOAT64,
    -Number.MIN_VALUE,
    0,
    Number.MIN_VALUE,
    2 ** -1050,
    1e-200,
    1e-310,
    MIN_NORMAL_FLOAT64,
    0.1,
    0.2,
    1 / 3,
    1,
    1 + Number.EPSILON,
    Math.PI,
    1e100,
    1e308,
  ];

  let checkedOps = 0;

  for (const x of scalars) {
    const rx = float64ToExactRat(x);
    const ix = pointInterval(x);

    // sqr
    const sq = sqrInterval(ix);
    assert.equal(sq.status, 'VALID');
    assert.equal(sq.certification, 'CERTIFIED');
    assert.ok(sq.interval);
    assert.ok(sq.interval.lo >= 0, `sqr(${x}) produced negative lower bound ${sq.interval.lo}`);
    assertExactRatEnclosed(ratMul(rx, rx), sq.interval.lo, sq.interval.hi, `sqr(${x})`);
    checkedOps += 1;

    // sqrt for x >= 0: prove lo >= 0 && lo^2 <= x <= hi^2 in exact BigInt rationals!
    if (x >= 0) {
      const sr = sqrtInterval(ix);
      assert.equal(sr.status, 'VALID');
      assert.equal(sr.certification, 'CERTIFIED');
      assert.ok(sr.interval);
      assert.ok(sr.interval.lo >= 0);
      const loRat = float64ToExactRat(sr.interval.lo);
      const hiRat = float64ToExactRat(sr.interval.hi);
      assert.ok(ratLe(ratMul(loRat, loRat), rx), `sqrt lo^2 > x for x=${x}`);
      assert.ok(ratLe(rx, ratMul(hiRat, hiRat)), `sqrt hi^2 < x for x=${x}`);
      checkedOps += 1;
    }

    for (const y of scalars) {
      const ry = float64ToExactRat(y);
      const iy = pointInterval(y);

      const s = addInterval(ix, iy);
      assert.equal(s.status, 'VALID');
      assertExactRatEnclosed(ratAdd(rx, ry), s.interval!.lo, s.interval!.hi, `${x} + ${y}`);
      checkedOps += 1;

      const d = subInterval(ix, iy);
      assert.equal(d.status, 'VALID');
      assertExactRatEnclosed(ratSub(rx, ry), d.interval!.lo, d.interval!.hi, `${x} - ${y}`);
      checkedOps += 1;

      const p = mulInterval(ix, iy);
      assert.equal(p.status, 'VALID');
      assertExactRatEnclosed(ratMul(rx, ry), p.interval!.lo, p.interval!.hi, `${x} * ${y}`);
      // Verify Theorem 1a sign preservation on non-negative / non-positive products
      if ((x >= 0 && y >= 0) || (x <= 0 && y <= 0)) {
        assert.ok(p.interval!.lo >= 0, `Theorem 1a violated: (${x})*(${y}) lo=${p.interval!.lo}`);
      } else {
        assert.ok(p.interval!.hi <= 0, `Theorem 1a violated: (${x})*(${y}) hi=${p.interval!.hi}`);
      }
      checkedOps += 1;

      if (y !== 0) {
        const q = divInterval(ix, iy);
        assert.equal(q.status, 'VALID');
        assertExactRatEnclosed(ratDiv(rx, ry), q.interval!.lo, q.interval!.hi, `${x} / ${y}`);
        checkedOps += 1;
      }
    }
  }

  assert.ok(checkedOps > 1800);
});

test('Theorem 1a positive underflow (1e-200 * 1e-200) preserves lo === 0 and succeeds in chained sqrt', () => {
  const tiny = pointInterval(1e-200);
  const prod = mulInterval(tiny, tiny);
  assert.equal(prod.status, 'VALID');
  assert.equal(prod.certification, 'CERTIFIED');
  assert.equal(prod.interval!.lo, 0);
  assert.equal(prod.interval!.hi, Number.MIN_VALUE);
  assert.ok(prod.flags.includes('SUBNORMAL_UNDERFLOW'));

  // Chained sqrt MUST stay VALID & CERTIFIED (not falsely clipped to PARTIAL_DOMAIN/UNKNOWN!)
  const root = sqrtInterval(prod);
  assert.equal(root.status, 'VALID');
  assert.equal(root.certification, 'CERTIFIED');
  assert.equal(root.interval!.lo, 0);
  assert.ok(root.interval!.hi > 0);
});

test('Extreme-scale direct division (1e-310 / 1e-310) avoids 1/d overflow and encloses 1 exactly', () => {
  const a = pointInterval(1e-310);
  const q = divInterval(a, a);
  assert.equal(q.status, 'VALID');
  assert.equal(q.certification, 'CERTIFIED');
  assert.ok(q.interval!.lo <= 1 && q.interval!.hi >= 1);
  assert.ok(q.interval!.hi - q.interval!.lo < 1e-14);
});

test('All 9 division sign cases (1..6, 7a, 7b, 7c, 8a, 8b, 8c, 9) and infinity rules match R1_NUMERICAL_FOUNDATION §1.4', () => {
  const pos = makeInterval(2, 6);
  const mix = makeInterval(-3, 4);
  const neg = makeInterval(-6, -2);
  const denPos = makeInterval(2, 3);
  const denNeg = makeInterval(-3, -2);
  const zeroOnly = pointInterval(0);
  const zeroRight = makeInterval(0, 2);
  const zeroLeft = makeInterval(-2, 0);
  const zeroCross = makeInterval(-2, 3);

  // Cases 1..6 (0 not in denominator)
  const c1 = divInterval(pos, denPos); // [2/3, 3]
  assert.equal(c1.status, 'VALID');
  assert.ok(c1.interval!.lo <= 2 / 3 && c1.interval!.hi >= 3);

  const c2 = divInterval(mix, denPos); // [-3/2, 2]
  assert.equal(c2.status, 'VALID');
  assert.ok(c2.interval!.lo <= -1.5 && c2.interval!.hi >= 2);

  const c3 = divInterval(neg, denPos); // [-3, -2/3]
  assert.equal(c3.status, 'VALID');
  assert.ok(c3.interval!.lo <= -3 && c3.interval!.hi >= -2 / 3 && c3.interval!.hi <= 0);

  const c4 = divInterval(pos, denNeg); // [-3, -2/3]
  assert.equal(c4.status, 'VALID');
  assert.ok(c4.interval!.lo <= -3 && c4.interval!.hi >= -2 / 3 && c4.interval!.hi <= 0);

  const c5 = divInterval(mix, denNeg); // [-2, 1.5]
  assert.equal(c5.status, 'VALID');
  assert.ok(c5.interval!.lo <= -2 && c5.interval!.hi >= 1.5);

  const c6 = divInterval(neg, denNeg); // [2/3, 3]
  assert.equal(c6.status, 'VALID');
  assert.ok(c6.interval!.lo >= 0 && c6.interval!.lo <= 2 / 3 && c6.interval!.hi >= 3);

  // Case 7a: non-zero / [0, 0] -> EMPTY
  const c7a = divInterval(pos, zeroOnly);
  assert.equal(c7a.status, 'EMPTY');
  assert.equal(c7a.interval, null);
  assert.equal(c7a.certification, 'CERTIFIED');
  assert.ok(c7a.flags.includes('EMPTY_DOMAIN'));
  assert.ok(c7a.flags.includes('ZERO_IN_DIVISOR'));

  // Case 7b: [2, 6] / [0, 2] -> [down_+(1), +Infinity]
  const c7b = divInterval(pos, zeroRight);
  assert.equal(c7b.status, 'VALID');
  assert.ok(c7b.interval!.lo <= 1 && c7b.interval!.lo >= 0);
  assert.equal(c7b.interval!.hi, Number.POSITIVE_INFINITY);
  assert.ok(c7b.flags.includes('ZERO_IN_DIVISOR'));
  assert.ok(c7b.flags.includes('OVERFLOW_BOUND'));

  // Case 7c: [-6, -2] / [0, 2] -> [-Infinity, up_-(-1)]
  const c7c = divInterval(neg, zeroRight);
  assert.equal(c7c.status, 'VALID');
  assert.equal(c7c.interval!.lo, Number.NEGATIVE_INFINITY);
  assert.ok(c7c.interval!.hi >= -1 && c7c.interval!.hi <= 0);

  // Case 8a: [2, 6] / [-2, 0] -> [-Infinity, up_-(-1)]
  const c8a = divInterval(pos, zeroLeft);
  assert.equal(c8a.status, 'VALID');
  assert.equal(c8a.interval!.lo, Number.NEGATIVE_INFINITY);
  assert.ok(c8a.interval!.hi >= -1 && c8a.interval!.hi <= 0);

  // Case 8b: [-6, -2] / [-2, 0] -> [down_+(1), +Infinity]
  const c8b = divInterval(neg, zeroLeft);
  assert.equal(c8b.status, 'VALID');
  assert.ok(c8b.interval!.lo <= 1 && c8b.interval!.lo >= 0);
  assert.equal(c8b.interval!.hi, Number.POSITIVE_INFINITY);

  // Case 8c: strict 0/0 semantics -> INDETERMINATE (UNKNOWN)
  for (const den of [zeroOnly, zeroRight, zeroLeft, zeroCross]) {
    const c8c = divInterval(mix, den);
    assert.equal(c8c.status, 'INDETERMINATE');
    assert.equal(c8c.interval, null);
    assert.equal(c8c.certification, 'UNKNOWN');
    assert.ok(c8c.flags.includes('ZERO_IN_DIVISOR'));
    assert.ok(c8c.flags.includes('INDETERMINATE_OPERATION'));
  }

  // Case 9: 0 not in numerator, c < 0 < d -> [-Infinity, +Infinity]
  const c9 = divInterval(pos, zeroCross);
  assert.equal(c9.status, 'VALID');
  assert.equal(c9.interval!.lo, Number.NEGATIVE_INFINITY);
  assert.equal(c9.interval!.hi, Number.POSITIVE_INFINITY);
  assert.ok(c9.flags.includes('ZERO_IN_DIVISOR'));
  assert.ok(c9.flags.includes('OVERFLOW_BOUND'));

  // Indeterminate operations: 0 * Inf, (+Inf) + (-Inf), Inf / Inf
  const infIv = makeInterval(1, Number.POSITIVE_INFINITY);
  const negInfIv = makeInterval(Number.NEGATIVE_INFINITY, -1);
  assert.equal(mulInterval(zeroOnly, infIv).status, 'INDETERMINATE');
  assert.equal(mulInterval(mix, infIv).status, 'INDETERMINATE');
  assert.equal(addInterval(infIv, negInfIv).status, 'INDETERMINATE');
  assert.equal(divInterval(infIv, infIv).status, 'INDETERMINATE');
});

test('sqrt partial/empty domains and chained UNKNOWN / PARTIAL_DOMAIN flag propagation', () => {
  const emptyRes = sqrtInterval(makeInterval(-4, -1));
  assert.equal(emptyRes.status, 'EMPTY');
  assert.equal(emptyRes.interval, null);
  assert.equal(emptyRes.certification, 'CERTIFIED');
  assert.ok(emptyRes.flags.includes('EMPTY_DOMAIN'));

  const partialRes = sqrtInterval(makeInterval(-0.1, 4));
  assert.equal(partialRes.status, 'PARTIAL_DOMAIN');
  assert.equal(partialRes.certification, 'UNKNOWN');
  assert.equal(partialRes.interval!.lo, 0);
  assert.ok(partialRes.interval!.hi >= 2);
  assert.ok(partialRes.flags.includes('PARTIAL_DOMAIN_CLIPPED'));

  // Chaining a PARTIAL_DOMAIN interval into add/mul MUST preserve PARTIAL_DOMAIN & UNKNOWN
  const chained = addInterval(partialRes, pointInterval(5));
  assert.equal(chained.status, 'PARTIAL_DOMAIN');
  assert.equal(chained.certification, 'UNKNOWN');
  assert.ok(chained.flags.includes('PARTIAL_DOMAIN_CLIPPED'));
});

test('Inclusion monotonicity: A1 ⊆ A2 and B1 ⊆ B2 implies op(A1, B1) ⊆ op(A2, B2)', () => {
  const A1 = makeInterval(1.1, 1.9);
  const A2 = makeInterval(0.5, 2.5);
  const B1 = makeInterval(2.2, 2.8);
  const B2 = makeInterval(1.5, 3.5);

  const ops = [
    [addInterval(A1, B1), addInterval(A2, B2)],
    [subInterval(A1, B1), subInterval(A2, B2)],
    [mulInterval(A1, B1), mulInterval(A2, B2)],
    [divInterval(A1, B1), divInterval(A2, B2)],
    [sqrInterval(A1), sqrInterval(A2)],
    [sqrtInterval(A1), sqrtInterval(A2)],
    [negInterval(A1), negInterval(A2)],
    [absInterval(makeInterval(-0.5, 0.4)), absInterval(makeInterval(-1.0, 0.9))],
  ] as const;

  for (const [inner, outer] of ops) {
    assert.ok(outer.interval!.lo <= inner.interval!.lo);
    assert.ok(inner.interval!.hi <= outer.interval!.hi);
  }
});

test('Mutation check: omitting nextDown/nextUp fails the BigInt exact rational oracle', () => {
  // Naive RN division without outward rounding: 1 / 3 rounds UP in binary64 (0.33333333333333331483... < 1/3 actually rounds DOWN,
  // while 1 / 10 rounds UP: 0.10000000000000000555... > 1/10!)
  const exactOneTenth = ratDiv(float64ToExactRat(1), float64ToExactRat(10));
  const naiveRn = 1 / 10;
  // Naive [naiveRn, naiveRn] violates lo <= 1/10 because fl(1/10) > 1/10!
  assert.equal(ratLe(float64ToExactRat(naiveRn), exactOneTenth), false);

  // Certified divInterval MUST satisfy lo <= 1/10 <= hi
  const cert = divInterval(pointInterval(1), pointInterval(10));
  assertExactRatEnclosed(exactOneTenth, cert.interval!.lo, cert.interval!.hi, '1 / 10 certified');
});
