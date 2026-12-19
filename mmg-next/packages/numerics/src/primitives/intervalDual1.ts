import type {
  IntervalCertification,
  IntervalDual1,
  IntervalFlag,
  IntervalResult,
  NumericalStatus,
  Vec3IntervalDual1Result,
} from '@mmg-next/contracts';
import {
  addInterval,
  divInterval,
  mapIntervalToNumericalStatus,
  mulInterval,
  negInterval,
  pointInterval,
  sqrInterval,
  sqrtInterval,
  subInterval,
} from './intervalBasic.js';
import { cosCertified, sinCertified } from './intervalTrig.js';

const ZERO_IV = pointInterval(0);
const ONE_IV = pointInterval(1);
const TWO_IV = pointInterval(2);

function certPriority(c: IntervalCertification): number {
  switch (c) {
    case 'CERTIFIED':
      return 0;
    case 'UNCERTIFIED_FALLBACK':
      return 1;
    case 'UNKNOWN':
      return 2;
  }
}

function worstCertification(list: readonly IntervalCertification[]): IntervalCertification {
  let worst: IntervalCertification = 'CERTIFIED';
  for (const c of list) {
    if (certPriority(c) > certPriority(worst)) {
      worst = c;
    }
  }
  return worst;
}

function numStatusPriority(s: NumericalStatus): number {
  switch (s) {
    case 'OK':
      return 0;
    case 'DEGRADED_CONDITIONING':
      return 1;
    case 'BUDGET_EXHAUSTED':
      return 2;
    case 'SINGULAR_OR_DEGENERATE':
      return 3;
    case 'OUT_OF_DOMAIN':
      return 4;
    case 'UNKNOWN':
      return 5;
  }
}

function worstNumericalStatus(list: readonly NumericalStatus[]): NumericalStatus {
  let worst: NumericalStatus = 'OK';
  for (const s of list) {
    if (numStatusPriority(s) > numStatusPriority(worst)) {
      worst = s;
    }
  }
  return worst;
}

function mergeFlags(lists: readonly (readonly IntervalFlag[])[]): readonly IntervalFlag[] {
  const set = new Set<IntervalFlag>();
  for (const list of lists) {
    for (const f of list) {
      set.add(f);
    }
  }
  return Object.freeze([...set].sort());
}

/**
 * Constructs a frozen certified IntervalDual1 = (val, du, dv) aggregating worst certification
 * and flags across all three interval components.
 */
export function makeIntervalDual1(
  val: IntervalResult,
  du: IntervalResult,
  dv: IntervalResult
): IntervalDual1 {
  return Object.freeze({
    val,
    du,
    dv,
    certification: worstCertification([val.certification, du.certification, dv.certification]),
    flags: mergeFlags([val.flags, du.flags, dv.flags]),
  });
}

/**
 * Constant in IntervalDual1: (c, [0, 0], [0, 0]).
 */
export function constIntervalDual1(c: number | IntervalResult): IntervalDual1 {
  const iv = typeof c === 'number' ? pointInterval(c) : c;
  return makeIntervalDual1(iv, ZERO_IV, ZERO_IV);
}

/**
 * Independent coordinate variable u in IntervalDual1: ([u], [1, 1], [0, 0]).
 */
export function varUIntervalDual1(u: IntervalResult): IntervalDual1 {
  return makeIntervalDual1(u, ONE_IV, ZERO_IV);
}

/**
 * Independent coordinate variable v in IntervalDual1: ([v], [0, 0], [1, 1]).
 */
export function varVIntervalDual1(v: IntervalResult): IntervalDual1 {
  return makeIntervalDual1(v, ZERO_IV, ONE_IV);
}

export function negIntervalDual1(a: IntervalDual1): IntervalDual1 {
  return makeIntervalDual1(negInterval(a.val), negInterval(a.du), negInterval(a.dv));
}

export function addIntervalDual1(a: IntervalDual1, b: IntervalDual1): IntervalDual1 {
  return makeIntervalDual1(
    addInterval(a.val, b.val),
    addInterval(a.du, b.du),
    addInterval(a.dv, b.dv)
  );
}

export function subIntervalDual1(a: IntervalDual1, b: IntervalDual1): IntervalDual1 {
  return makeIntervalDual1(
    subInterval(a.val, b.val),
    subInterval(a.du, b.du),
    subInterval(a.dv, b.dv)
  );
}

export function mulIntervalDual1(a: IntervalDual1, b: IntervalDual1): IntervalDual1 {
  const val = mulInterval(a.val, b.val);
  const du = addInterval(mulInterval(a.du, b.val), mulInterval(a.val, b.du));
  const dv = addInterval(mulInterval(a.dv, b.val), mulInterval(a.val, b.dv));
  return makeIntervalDual1(val, du, dv);
}

/**
 * Tight square f^2 using sqrInterval (guarantees val.lo >= 0) and exact chain rule 2 * f * df.
 */
export function sqrIntervalDual1(a: IntervalDual1): IntervalDual1 {
  const val = sqrInterval(a.val);
  const twoVal = mulInterval(TWO_IV, a.val);
  const du = mulInterval(twoVal, a.du);
  const dv = mulInterval(twoVal, a.dv);
  return makeIntervalDual1(val, du, dv);
}

/**
 * Quotient rule in certified interval arithmetic:
 *   (a / b)_u = (a_u * b - a * b_u) / b^2
 *   (a / b)_v = (a_v * b - a * b_v) / b^2
 */
export function divIntervalDual1(a: IntervalDual1, b: IntervalDual1): IntervalDual1 {
  const val = divInterval(a.val, b.val);
  const b2 = sqrInterval(b.val);
  const du = divInterval(subInterval(mulInterval(a.du, b.val), mulInterval(a.val, b.du)), b2);
  const dv = divInterval(subInterval(mulInterval(a.dv, b.val), mulInterval(a.val, b.dv)), b2);
  return makeIntervalDual1(val, du, dv);
}

/**
 * Certified interval square root with first derivatives:
 *   (sqrt(a))_u = a_u / (2 * sqrt(a)),  (sqrt(a))_v = a_v / (2 * sqrt(a))
 * When 0 lies in a.val, division safely flags ZERO_IN_DIVISOR / INDETERMINATE.
 */
export function sqrtIntervalDual1(a: IntervalDual1): IntervalDual1 {
  const s = sqrtInterval(a.val);
  const twoS = mulInterval(TWO_IV, s);
  const du = divInterval(a.du, twoS);
  const dv = divInterval(a.dv, twoS);
  return makeIntervalDual1(s, du, dv);
}

/**
 * Certified interval sine with chain rule using R1.2A sinCertified / cosCertified
 * (ZERO native Math.sin / Math.cos calls).
 */
export function sinIntervalDual1(a: IntervalDual1): IntervalDual1 {
  const s = sinCertified(a.val);
  const c = cosCertified(a.val);
  const du = mulInterval(c, a.du);
  const dv = mulInterval(c, a.dv);
  return makeIntervalDual1(s, du, dv);
}

/**
 * Certified interval cosine with chain rule using R1.2A sinCertified / cosCertified
 * (ZERO native Math.sin / Math.cos calls).
 */
export function cosIntervalDual1(a: IntervalDual1): IntervalDual1 {
  const c = cosCertified(a.val);
  const negS = negInterval(sinCertified(a.val));
  const du = mulInterval(negS, a.du);
  const dv = mulInterval(negS, a.dv);
  return makeIntervalDual1(c, du, dv);
}

/**
 * Packs three certified IntervalDual1 coordinates (x, y, z) into a Vec3IntervalDual1Result
 * representing simultaneous certified enclosures of position F([u],[v]) and Jacobian J([u],[v]).
 */
export function makeVec3IntervalDual1Result(
  x: IntervalDual1,
  y: IntervalDual1,
  z: IntervalDual1
): Vec3IntervalDual1Result {
  const parts: readonly IntervalResult[] = [
    x.val, x.du, x.dv,
    y.val, y.du, y.dv,
    z.val, z.du, z.dv,
  ];
  const status = worstNumericalStatus(parts.map(mapIntervalToNumericalStatus));
  const certification = worstCertification([x.certification, y.certification, z.certification]);
  const flags = mergeFlags([x.flags, y.flags, z.flags]);
  const ok =
    status === 'OK' &&
    parts.every((p) => p.status === 'VALID' && p.interval !== null);

  return Object.freeze({
    ok,
    status,
    x,
    y,
    z,
    certification,
    flags,
  });
}
