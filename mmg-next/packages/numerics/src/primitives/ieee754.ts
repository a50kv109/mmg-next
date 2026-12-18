import {
  float64ToHex,
  float64ToRawHex,
  hexToFloat64,
} from '@mmg-next/contracts';

export { float64ToHex, float64ToRawHex, hexToFloat64 };

const f64Buf = new Float64Array(1);
const u64Buf = new BigUint64Array(f64Buf.buffer);

export const MIN_NORMAL_FLOAT64 = 2 ** -1022; // 0x0010000000000000

/**
 * Returns the smallest IEEE-754 binary64 strictly greater than x
 * (per R1_NUMERICAL_FOUNDATION.md §1.2):
 * - NaN -> NaN
 * - +Infinity -> +Infinity
 * - -Infinity -> -Number.MAX_VALUE
 * - +0 / -0 -> +Number.MIN_VALUE (2^-1074)
 * - -Number.MIN_VALUE -> +0
 */
export function nextUp(x: number): number {
  if (Number.isNaN(x)) return Number.NaN;
  if (x === Number.POSITIVE_INFINITY) return Number.POSITIVE_INFINITY;
  if (x === Number.NEGATIVE_INFINITY) return -Number.MAX_VALUE;
  if (x === 0) return Number.MIN_VALUE;
  if (x === -Number.MIN_VALUE) return 0;

  f64Buf[0] = x;
  const bits = u64Buf[0] ?? 0n;
  u64Buf[0] = x > 0 ? bits + 1n : bits - 1n;
  const res = f64Buf[0] ?? Number.NaN;
  return Object.is(res, -0) ? 0 : res;
}

/**
 * Returns the largest IEEE-754 binary64 strictly less than x
 * (per R1_NUMERICAL_FOUNDATION.md §1.2):
 * - NaN -> NaN
 * - -Infinity -> -Infinity
 * - +Infinity -> Number.MAX_VALUE
 * - +0 / -0 -> -Number.MIN_VALUE
 * - +Number.MIN_VALUE -> +0
 */
export function nextDown(x: number): number {
  if (Number.isNaN(x)) return Number.NaN;
  if (x === Number.NEGATIVE_INFINITY) return Number.NEGATIVE_INFINITY;
  if (x === Number.POSITIVE_INFINITY) return Number.MAX_VALUE;
  if (x === 0) return -Number.MIN_VALUE;
  if (x === Number.MIN_VALUE) return 0;

  const negUp = nextUp(-x);
  const res = -negUp;
  return Object.is(res, -0) ? 0 : res;
}

/**
 * Theorem 1a (sign-preserving lower bound for mathematically non-negative exact results x >= 0):
 * down_+(y) = max(0, nextDown(y)).
 */
export function downNonNegative(y: number): number {
  if (Number.isNaN(y)) return Number.NaN;
  if (y <= 0) return 0;
  const d = nextDown(y);
  return d <= 0 ? 0 : d;
}

/**
 * Theorem 1a (sign-preserving upper bound for mathematically non-positive exact results x <= 0):
 * up_-(y) = min(0, nextUp(y)).
 */
export function upNonPositive(y: number): number {
  if (Number.isNaN(y)) return Number.NaN;
  if (y >= 0) return 0;
  const u = nextUp(y);
  return u >= 0 ? 0 : u;
}

/**
 * Returns true if x is a non-zero subnormal binary64 (0 < |x| < 2^-1022).
 */
export function isSubnormal(x: number): boolean {
  const ax = Math.abs(x);
  return ax > 0 && ax < MIN_NORMAL_FLOAT64;
}
