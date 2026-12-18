import test from 'node:test';
import assert from 'node:assert/strict';
import {
  downNonNegative,
  float64ToHex,
  isSubnormal,
  MIN_NORMAL_FLOAT64,
  nextDown,
  nextUp,
  upNonPositive,
} from './ieee754.js';

test('nextUp and nextDown handle special values, signed zero, subnormals, and MAX_VALUE', () => {
  assert.equal(Number.isNaN(nextUp(Number.NaN)), true);
  assert.equal(Number.isNaN(nextDown(Number.NaN)), true);

  assert.equal(nextUp(Number.POSITIVE_INFINITY), Number.POSITIVE_INFINITY);
  assert.equal(nextUp(Number.NEGATIVE_INFINITY), -Number.MAX_VALUE);
  assert.equal(nextDown(Number.NEGATIVE_INFINITY), Number.NEGATIVE_INFINITY);
  assert.equal(nextDown(Number.POSITIVE_INFINITY), Number.MAX_VALUE);

  assert.equal(nextUp(0), Number.MIN_VALUE);
  assert.equal(nextUp(-0), Number.MIN_VALUE);
  assert.equal(Object.is(nextUp(-Number.MIN_VALUE), 0), true);

  assert.equal(nextDown(0), -Number.MIN_VALUE);
  assert.equal(nextDown(-0), -Number.MIN_VALUE);
  assert.equal(Object.is(nextDown(Number.MIN_VALUE), 0), true);

  // Overflow / underflow transitions at exact binary64 boundaries
  assert.equal(nextUp(Number.MAX_VALUE), Number.POSITIVE_INFINITY);
  assert.equal(nextDown(-Number.MAX_VALUE), Number.NEGATIVE_INFINITY);

  // Exact subnormal-to-normal boundary (2^-1022 = 0x0010000000000000)
  const largestSubnormal = nextDown(MIN_NORMAL_FLOAT64);
  assert.equal(float64ToHex(MIN_NORMAL_FLOAT64), '0x0010000000000000');
  assert.equal(float64ToHex(largestSubnormal), '0x000fffffffffffff');
  assert.equal(isSubnormal(largestSubnormal), true);
  assert.equal(isSubnormal(MIN_NORMAL_FLOAT64), false);
  assert.equal(nextUp(largestSubnormal), MIN_NORMAL_FLOAT64);
});

test('strict ordering and round-trip nextDown(nextUp(x)) === x across magnitudes', () => {
  const values = [
    -Number.MAX_VALUE,
    -1e100,
    -Math.PI,
    -1,
    -MIN_NORMAL_FLOAT64,
    -Number.MIN_VALUE,
    0,
    Number.MIN_VALUE,
    2 ** -1050,
    MIN_NORMAL_FLOAT64,
    1e-12,
    0.1,
    1,
    1 + Number.EPSILON,
    Math.PI,
    1e100,
    Number.MAX_VALUE,
  ];

  for (const x of values) {
    const lo = nextDown(x);
    const hi = nextUp(x);
    assert.ok(lo < x, `Expected nextDown(${x}) < ${x}`);
    assert.ok(x < hi, `Expected ${x} < nextUp(${x})`);
    assert.equal(nextDown(hi), x, `Round-trip nextDown(nextUp(${x})) failed`);
    assert.equal(nextUp(lo), x, `Round-trip nextUp(nextDown(${x})) failed`);
  }
});

test('Theorem 1a sign-preserving helpers downNonNegative and upNonPositive', () => {
  assert.equal(Object.is(downNonNegative(0), 0), true);
  assert.equal(Object.is(downNonNegative(-0), 0), true);
  assert.equal(Object.is(downNonNegative(Number.MIN_VALUE), 0), true);
  assert.equal(downNonNegative(1), nextDown(1));
  assert.equal(downNonNegative(Number.POSITIVE_INFINITY), Number.MAX_VALUE);

  assert.equal(Object.is(upNonPositive(0), 0), true);
  assert.equal(Object.is(upNonPositive(-0), 0), true);
  assert.equal(Object.is(upNonPositive(-Number.MIN_VALUE), 0), true);
  assert.equal(upNonPositive(-1), nextUp(-1));
  assert.equal(upNonPositive(Number.NEGATIVE_INFINITY), -Number.MAX_VALUE);
});
