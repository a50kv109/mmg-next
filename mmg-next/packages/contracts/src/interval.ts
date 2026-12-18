import type { NumericalStatus } from './uncertainty.js';

export type IntervalCertification = 'CERTIFIED' | 'UNCERTIFIED_FALLBACK' | 'UNKNOWN';

export type IntervalStatus =
  | 'VALID'
  | 'PARTIAL_DOMAIN'
  | 'EMPTY'
  | 'INDETERMINATE';

export type IntervalFlag =
  | 'EXACT'
  | 'OVERFLOW_BOUND'
  | 'SUBNORMAL_UNDERFLOW'
  | 'ZERO_IN_DIVISOR'
  | 'PARTIAL_DOMAIN_CLIPPED'
  | 'EMPTY_DOMAIN'
  | 'RANGE_REDUCTION_EXCEEDED'
  | 'INDETERMINATE_OPERATION';

export interface Interval {
  readonly lo: number;
  readonly hi: number;
}

export interface IntervalResult {
  readonly status: IntervalStatus;
  readonly interval: Interval | null;
  readonly certification: IntervalCertification;
  readonly flags: readonly IntervalFlag[];
}

export interface Vec3IntervalResult {
  readonly ok: boolean;
  readonly status: NumericalStatus;
  readonly x: IntervalResult;
  readonly y: IntervalResult;
  readonly z: IntervalResult;
  readonly certification: IntervalCertification;
  readonly flags: readonly IntervalFlag[];
}
