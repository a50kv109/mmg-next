export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface UVPoint {
  readonly u: number;
  readonly v: number;
}

export interface SurfaceJet2 {
  readonly position: Vec3;
  readonly ru: Vec3;
  readonly rv: Vec3;
  readonly ruu: Vec3;
  readonly ruv: Vec3;
  readonly rvv: Vec3;
}

const f64Scratch = new Float64Array(1);
const u64Scratch = new BigUint64Array(f64Scratch.buffer);

/**
 * Converts an IEEE-754 binary64 value to canonical 16-digit lowercase hex ('0x...')
 * with -0 normalized to +0 (0x0000000000000000) per R1_MATHEMATICAL_CONTRACTS §2.5.
 * Non-finite values return 'NaN', '+Infinity', or '-Infinity'.
 */
export function float64ToHex(value: number): string {
  if (Number.isNaN(value)) return 'NaN';
  if (value === Infinity) return '+Infinity';
  if (value === -Infinity) return '-Infinity';
  const normalized = Object.is(value, -0) ? 0 : value;
  f64Scratch[0] = normalized;
  const bits = u64Scratch[0] ?? 0n;
  return '0x' + bits.toString(16).padStart(16, '0');
}

/**
 * Converts any IEEE-754 binary64 bit pattern (including -0, ±Infinity, NaN) to its
 * raw 16-digit lowercase hex representation ('0x...') without normalizing -0.
 */
export function float64ToRawHex(value: number): string {
  f64Scratch[0] = value;
  const bits = u64Scratch[0] ?? 0n;
  return '0x' + bits.toString(16).padStart(16, '0');
}

/**
 * Decodes a 16-digit IEEE-754 binary64 hex string ('0x...') bit-for-bit into a number.
 * Returns NaN if the format is invalid.
 */
export function hexToFloat64(hex: string): number {
  if (hex === 'NaN') return Number.NaN;
  if (hex === '+Infinity') return Number.POSITIVE_INFINITY;
  if (hex === '-Infinity') return Number.NEGATIVE_INFINITY;
  if (!/^0x[0-9a-fA-F]{16}$/.test(hex)) {
    return Number.NaN;
  }
  u64Scratch[0] = BigInt(hex);
  return f64Scratch[0] ?? Number.NaN;
}
