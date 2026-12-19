import type { NumericalStatus } from './uncertainty.js';
import type {
  IntervalCertification,
  IntervalFlag,
  IntervalResult,
} from './interval.js';

/**
 * Certified first-order interval automatic differentiation jet in two variables (u, v):
 * represents a scalar function f(u, v) together with certified outwardly-rounded interval
 * enclosures of its value and partial derivatives (f, df/du, df/dv) over a box [u] x [v].
 *
 * Distinct from Dual2 (pointwise IEEE-754 floating-point 2-jet): IntervalDual1 uses
 * strictly certified interval arithmetic (intervalBasic + intervalTrig) and NEVER
 * relies on uncertified native Math.sin/Math.cos calls.
 */
export interface IntervalDual1 {
  readonly val: IntervalResult;
  readonly du: IntervalResult;
  readonly dv: IntervalResult;
  readonly certification: IntervalCertification;
  readonly flags: readonly IntervalFlag[];
}

/**
 * Vector-valued certified first-order interval jet F([u], [v]) in R^3,
 * giving simultaneous certified enclosures of position F([u],[v]) and the 3x2
 * Jacobian matrix J([u],[v]) = [dF/du, dF/dv].
 */
export interface Vec3IntervalDual1Result {
  readonly ok: boolean;
  readonly status: NumericalStatus;
  readonly x: IntervalDual1;
  readonly y: IntervalDual1;
  readonly z: IntervalDual1;
  readonly certification: IntervalCertification;
  readonly flags: readonly IntervalFlag[];
}
