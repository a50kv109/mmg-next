import type {
  Interval,
  IntervalCertification,
  IntervalFlag,
  IntervalResult,
  IntervalStatus,
  NumericalStatus,
  Vec3IntervalResult,
} from '@mmg-next/contracts';
import {
  downNonNegative,
  isSubnormal,
  nextDown,
  nextUp,
  upNonPositive,
} from './ieee754.js';

function getCertRank(cert: IntervalCertification): number {
  switch (cert) {
    case 'UNKNOWN':
      return 0;
    case 'UNCERTIFIED_FALLBACK':
      return 1;
    case 'CERTIFIED':
      return 2;
  }
}

function normZero(x: number): number {
  return Object.is(x, -0) ? 0 : x;
}

function minCert(a: IntervalCertification, b: IntervalCertification): IntervalCertification {
  return getCertRank(a) <= getCertRank(b) ? a : b;
}

function mergeFlags(
  lists: readonly (readonly IntervalFlag[])[],
  preserveExact: boolean
): readonly IntervalFlag[] {
  const set = new Set<IntervalFlag>();
  for (const list of lists) {
    for (const f of list) {
      if (f === 'EXACT' && !preserveExact) continue;
      set.add(f);
    }
  }
  return Object.freeze([...set].sort());
}

function hasInfinity(iv: Interval): boolean {
  return !Number.isFinite(iv.lo) || !Number.isFinite(iv.hi);
}

function containsZero(iv: Interval): boolean {
  return iv.lo <= 0 && iv.hi >= 0;
}

function makeResult(
  status: IntervalStatus,
  interval: Interval | null,
  certification: IntervalCertification,
  flags: readonly IntervalFlag[]
): IntervalResult {
  const normalizedInterval =
    interval === null
      ? null
      : Object.freeze({
          lo: normZero(interval.lo),
          hi: normZero(interval.hi),
        });
  return Object.freeze({
    status,
    interval: normalizedInterval,
    certification,
    flags: Object.freeze([...new Set(flags)].sort()),
  });
}

export function pointInterval(x: number): IntervalResult {
  if (Number.isNaN(x)) {
    return makeResult('INDETERMINATE', null, 'UNKNOWN', ['INDETERMINATE_OPERATION']);
  }
  const v = normZero(x);
  if (!Number.isFinite(v)) {
    return makeResult('VALID', { lo: v, hi: v }, 'CERTIFIED', ['OVERFLOW_BOUND']);
  }
  const flags: IntervalFlag[] = isSubnormal(v) ? ['EXACT', 'SUBNORMAL_UNDERFLOW'] : ['EXACT'];
  return makeResult('VALID', { lo: v, hi: v }, 'CERTIFIED', flags);
}

export function makeInterval(
  lo: number,
  hi: number,
  certification: IntervalCertification = 'CERTIFIED',
  extraFlags: readonly IntervalFlag[] = []
): IntervalResult {
  if (Number.isNaN(lo) || Number.isNaN(hi)) {
    return makeResult('INDETERMINATE', null, 'UNKNOWN', [
      ...extraFlags,
      'INDETERMINATE_OPERATION',
    ]);
  }
  if (lo > hi) {
    return makeResult('EMPTY', null, certification, [...extraFlags, 'EMPTY_DOMAIN']);
  }
  const flags: IntervalFlag[] = [...extraFlags];
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    flags.push('OVERFLOW_BOUND');
  }
  if (isSubnormal(lo) || isSubnormal(hi)) {
    flags.push('SUBNORMAL_UNDERFLOW');
  }
  return makeResult('VALID', { lo: normZero(lo), hi: normZero(hi) }, certification, flags);
}

export interface MergedContext {
  readonly shortCircuit: IntervalResult | null;
  readonly baseStatus: 'VALID' | 'PARTIAL_DOMAIN';
  readonly certification: IntervalCertification;
  readonly inheritedFlags: readonly IntervalFlag[];
  readonly inputsExact: boolean;
}

/**
 * Deterministic composition law for IntervalStatus, IntervalCertification, and IntervalFlag
 * across unary and binary operations (R1_NUMERICAL_FOUNDATION.md §1.3).
 */
export function mergeIntervalContext(
  inputs: readonly IntervalResult[]
): MergedContext {
  let cert: IntervalCertification = 'CERTIFIED';
  let hasIndeterminate = false;
  let hasEmpty = false;
  let hasPartial = false;
  let allExact = inputs.length > 0;
  const flagLists: (readonly IntervalFlag[])[] = [];

  for (const inp of inputs) {
    cert = minCert(cert, inp.certification);
    flagLists.push(inp.flags);
    if (!inp.flags.includes('EXACT')) allExact = false;
    if (inp.status === 'INDETERMINATE' || inp.interval === null && inp.status !== 'EMPTY') {
      hasIndeterminate = true;
    } else if (inp.status === 'EMPTY') {
      hasEmpty = true;
    } else if (inp.status === 'PARTIAL_DOMAIN') {
      hasPartial = true;
    }
  }

  if (hasIndeterminate) {
    const flags = mergeFlags([...flagLists, ['INDETERMINATE_OPERATION']], false);
    return {
      shortCircuit: makeResult('INDETERMINATE', null, 'UNKNOWN', flags),
      baseStatus: 'VALID',
      certification: 'UNKNOWN',
      inheritedFlags: flags,
      inputsExact: false,
    };
  }

  if (hasEmpty) {
    const flags = mergeFlags([...flagLists, ['EMPTY_DOMAIN']], false);
    return {
      shortCircuit: makeResult('EMPTY', null, cert, flags),
      baseStatus: 'VALID',
      certification: cert,
      inheritedFlags: flags,
      inputsExact: false,
    };
  }

  const baseStatus: 'VALID' | 'PARTIAL_DOMAIN' = hasPartial ? 'PARTIAL_DOMAIN' : 'VALID';
  const finalCert: IntervalCertification = hasPartial ? 'UNKNOWN' : cert;
  const inheritedFlags = mergeFlags(flagLists, allExact);

  return {
    shortCircuit: null,
    baseStatus,
    certification: finalCert,
    inheritedFlags,
    inputsExact: allExact,
  };
}

function finalizeBinaryOutput(
  ctx: MergedContext,
  lo: number,
  hi: number,
  opFlags: readonly IntervalFlag[],
  opExact: boolean
): IntervalResult {
  if (Number.isNaN(lo) || Number.isNaN(hi)) {
    return makeResult(
      'INDETERMINATE',
      null,
      'UNKNOWN',
      mergeFlags([ctx.inheritedFlags, opFlags, ['INDETERMINATE_OPERATION']], false)
    );
  }
  const extra: IntervalFlag[] = [...opFlags];
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    extra.push('OVERFLOW_BOUND');
  }
  if (isSubnormal(lo) || isSubnormal(hi)) {
    extra.push('SUBNORMAL_UNDERFLOW');
  }
  const keepExact = opExact && ctx.inputsExact && !extra.includes('OVERFLOW_BOUND');
  if (keepExact) extra.push('EXACT');
  const flags = mergeFlags([ctx.inheritedFlags, extra], keepExact);
  return makeResult(ctx.baseStatus, { lo, hi }, ctx.certification, flags);
}

/**
 * Exact interval negation: -[a, b] = [-b, -a] (no rounding error).
 */
export function negInterval(a: IntervalResult): IntervalResult {
  const ctx = mergeIntervalContext([a]);
  if (ctx.shortCircuit || !a.interval) return ctx.shortCircuit!;
  return finalizeBinaryOutput(ctx, normZero(-a.interval.hi), normZero(-a.interval.lo), [], true);
}

/**
 * Exact interval absolute value: |[a, b]| (no rounding error).
 */
export function absInterval(a: IntervalResult): IntervalResult {
  const ctx = mergeIntervalContext([a]);
  if (ctx.shortCircuit || !a.interval) return ctx.shortCircuit!;
  const { lo, hi } = a.interval;
  if (lo >= 0) {
    return finalizeBinaryOutput(ctx, lo, hi, [], true);
  }
  if (hi <= 0) {
    return finalizeBinaryOutput(ctx, normZero(-hi), normZero(-lo), [], true);
  }
  return finalizeBinaryOutput(ctx, 0, Math.max(-lo, hi), [], true);
}

/**
 * Certified interval addition [a, b] + [c, d] per Theorem 1.
 */
export function addInterval(a: IntervalResult, b: IntervalResult): IntervalResult {
  const ctx = mergeIntervalContext([a, b]);
  if (ctx.shortCircuit || !a.interval || !b.interval) return ctx.shortCircuit!;

  const { lo: al, hi: ah } = a.interval;
  const { lo: bl, hi: bh } = b.interval;

  // Strict indeterminate check: if one interval contains +Infinity and the other contains -Infinity
  if (
    (ah === Number.POSITIVE_INFINITY && bl === Number.NEGATIVE_INFINITY) ||
    (al === Number.NEGATIVE_INFINITY && bh === Number.POSITIVE_INFINITY)
  ) {
    return makeResult(
      'INDETERMINATE',
      null,
      'UNKNOWN',
      mergeFlags([ctx.inheritedFlags, ['INDETERMINATE_OPERATION']], false)
    );
  }

  const sumLo = al + bl;
  const sumHi = ah + bh;
  if (Number.isNaN(sumLo) || Number.isNaN(sumHi)) {
    return makeResult(
      'INDETERMINATE',
      null,
      'UNKNOWN',
      mergeFlags([ctx.inheritedFlags, ['INDETERMINATE_OPERATION']], false)
    );
  }

  const loInputInf = !Number.isFinite(al) || !Number.isFinite(bl);
  const hiInputInf = !Number.isFinite(ah) || !Number.isFinite(bh);

  const loExactZero = al === 0 || bl === 0;
  const hiExactZero = ah === 0 || bh === 0;

  const lo = loInputInf ? sumLo : loExactZero ? sumLo : nextDown(sumLo);
  const hi = hiInputInf ? sumHi : hiExactZero ? sumHi : nextUp(sumHi);

  const opFlags: IntervalFlag[] = [];
  if ((!loInputInf && !Number.isFinite(sumLo)) || (!hiInputInf && !Number.isFinite(sumHi))) {
    opFlags.push('OVERFLOW_BOUND');
  }
  const opExact = !loInputInf && !hiInputInf && loExactZero && hiExactZero;
  return finalizeBinaryOutput(ctx, lo, hi, opFlags, opExact);
}

/**
 * Certified interval subtraction [a, b] - [c, d] per Theorem 1.
 */
export function subInterval(a: IntervalResult, b: IntervalResult): IntervalResult {
  const ctx = mergeIntervalContext([a, b]);
  if (ctx.shortCircuit || !a.interval || !b.interval) return ctx.shortCircuit!;

  const { lo: al, hi: ah } = a.interval;
  const { lo: bl, hi: bh } = b.interval;

  // Exact identical finite points yield exact [0, 0]
  if (al === ah && bl === bh && al === bl && Number.isFinite(al)) {
    return finalizeBinaryOutput(ctx, 0, 0, [], true);
  }

  return addInterval(a, negInterval(b));
}

function mulBoundDown(x: number, y: number, nonNegativeGuaranteed: boolean, flags: IntervalFlag[]): number {
  if (x === 0 || y === 0) return 0;
  const prod = x * y;
  const inputsFinite = Number.isFinite(x) && Number.isFinite(y);
  if (inputsFinite && (prod === 0 || isSubnormal(prod))) {
    flags.push('SUBNORMAL_UNDERFLOW');
  }
  if (!inputsFinite) return prod;
  if (!Number.isFinite(prod)) flags.push('OVERFLOW_BOUND');
  return nonNegativeGuaranteed ? downNonNegative(prod) : nextDown(prod);
}

function mulBoundUp(x: number, y: number, nonPositiveGuaranteed: boolean, flags: IntervalFlag[]): number {
  if (x === 0 || y === 0) return 0;
  const prod = x * y;
  const inputsFinite = Number.isFinite(x) && Number.isFinite(y);
  if (inputsFinite && (prod === 0 || isSubnormal(prod))) {
    flags.push('SUBNORMAL_UNDERFLOW');
  }
  if (!inputsFinite) return prod;
  if (!Number.isFinite(prod)) flags.push('OVERFLOW_BOUND');
  return nonPositiveGuaranteed ? upNonPositive(prod) : nextUp(prod);
}

/**
 * Certified interval multiplication [a, b] * [c, d] using the 9-case sign table
 * and Theorem 1a sign-preserving underflow clamping (AUD-02).
 */
export function mulInterval(aRes: IntervalResult, bRes: IntervalResult): IntervalResult {
  const ctx = mergeIntervalContext([aRes, bRes]);
  if (ctx.shortCircuit || !aRes.interval || !bRes.interval) return ctx.shortCircuit!;

  const { lo: a, hi: b } = aRes.interval;
  const { lo: c, hi: d } = bRes.interval;

  // Strict partial-function semantics for 0 * Infinity
  if ((containsZero(aRes.interval) && hasInfinity(bRes.interval)) ||
      (containsZero(bRes.interval) && hasInfinity(aRes.interval))) {
    return makeResult(
      'INDETERMINATE',
      null,
      'UNKNOWN',
      mergeFlags([ctx.inheritedFlags, ['INDETERMINATE_OPERATION']], false)
    );
  }

  // Degenerate [0, 0] times finite interval is exact [0, 0]
  if ((a === 0 && b === 0) || (c === 0 && d === 0)) {
    return finalizeBinaryOutput(ctx, 0, 0, [], true);
  }

  const opFlags: IntervalFlag[] = [];
  let lo: number;
  let hi: number;

  if (a >= 0) {
    if (c >= 0) {
      // Case 1: [+,+] * [+,+] -> guaranteed >= 0
      lo = mulBoundDown(a, c, true, opFlags);
      hi = mulBoundUp(b, d, false, opFlags);
    } else if (d <= 0) {
      // Case 3: [+,+] * [-,-] -> guaranteed <= 0
      lo = mulBoundDown(b, c, false, opFlags);
      hi = mulBoundUp(a, d, true, opFlags);
    } else {
      // Case 2: [+,+] * [-,+]
      lo = mulBoundDown(b, c, false, opFlags);
      hi = mulBoundUp(b, d, false, opFlags);
    }
  } else if (b <= 0) {
    if (c >= 0) {
      // Case 7: [-,-] * [+,+] -> guaranteed <= 0
      lo = mulBoundDown(a, d, false, opFlags);
      hi = mulBoundUp(b, c, true, opFlags);
    } else if (d <= 0) {
      // Case 9: [-,-] * [-,-] -> guaranteed >= 0
      lo = mulBoundDown(b, d, true, opFlags);
      hi = mulBoundUp(a, c, false, opFlags);
    } else {
      // Case 8: [-,-] * [-,+]
      lo = mulBoundDown(a, d, false, opFlags);
      hi = mulBoundUp(a, c, false, opFlags);
    }
  } else {
    if (c >= 0) {
      // Case 4: [-,+] * [+,+]
      lo = mulBoundDown(a, d, false, opFlags);
      hi = mulBoundUp(b, d, false, opFlags);
    } else if (d <= 0) {
      // Case 6: [-,+] * [-,-]
      lo = mulBoundDown(b, c, false, opFlags);
      hi = mulBoundUp(a, c, false, opFlags);
    } else {
      // Case 5: [-,+] * [-,+]
      const lo1 = mulBoundDown(a, d, false, opFlags);
      const lo2 = mulBoundDown(b, c, false, opFlags);
      const hi1 = mulBoundUp(a, c, false, opFlags);
      const hi2 = mulBoundUp(b, d, false, opFlags);
      lo = Math.min(lo1, lo2);
      hi = Math.max(hi1, hi2);
    }
  }

  return finalizeBinaryOutput(ctx, lo, hi, opFlags, false);
}

/**
 * Certified interval squaring sqr([a, b]) with tighter [0, ...] bound when 0 ∈ [a, b]
 * and Theorem 1a sign-preserving underflow clamping.
 */
export function sqrInterval(aRes: IntervalResult): IntervalResult {
  const ctx = mergeIntervalContext([aRes]);
  if (ctx.shortCircuit || !aRes.interval) return ctx.shortCircuit!;

  const { lo: a, hi: b } = aRes.interval;
  if (a === 0 && b === 0) {
    return finalizeBinaryOutput(ctx, 0, 0, [], true);
  }

  const opFlags: IntervalFlag[] = [];
  let lo: number;
  let hi: number;

  if (a >= 0) {
    lo = mulBoundDown(a, a, true, opFlags);
    hi = mulBoundUp(b, b, false, opFlags);
  } else if (b <= 0) {
    lo = mulBoundDown(b, b, true, opFlags);
    hi = mulBoundUp(a, a, false, opFlags);
  } else {
    lo = 0;
    const h1 = mulBoundUp(a, a, false, opFlags);
    const h2 = mulBoundUp(b, b, false, opFlags);
    hi = Math.max(h1, h2);
  }

  return finalizeBinaryOutput(ctx, lo, hi, opFlags, false);
}

/**
 * Certified interval square root sqrt([a, b]) per R1_NUMERICAL_FOUNDATION.md §1.4:
 * - b < 0 -> EMPTY (EMPTY_DOMAIN, preserves certification)
 * - a < 0 <= b -> PARTIAL_DOMAIN (PARTIAL_DOMAIN_CLIPPED, certification: UNKNOWN)
 * - a >= 0 -> VALID (Theorem 1 + 1a)
 */
export function sqrtInterval(aRes: IntervalResult): IntervalResult {
  const ctx = mergeIntervalContext([aRes]);
  if (ctx.shortCircuit || !aRes.interval) return ctx.shortCircuit!;

  const { lo: a, hi: b } = aRes.interval;
  if (b < 0) {
    const flags = mergeFlags([ctx.inheritedFlags, ['EMPTY_DOMAIN']], false);
    return makeResult('EMPTY', null, ctx.certification, flags);
  }

  const opFlags: IntervalFlag[] = [];
  const hi = b === 0 ? 0 : !Number.isFinite(b) ? Number.POSITIVE_INFINITY : nextUp(Math.sqrt(b));

  if (a < 0) {
    opFlags.push('PARTIAL_DOMAIN_CLIPPED');
    if (!Number.isFinite(hi)) opFlags.push('OVERFLOW_BOUND');
    const flags = mergeFlags([ctx.inheritedFlags, opFlags], false);
    return makeResult('PARTIAL_DOMAIN', { lo: 0, hi }, 'UNKNOWN', flags);
  }

  const lo =
    a === 0 ? 0 : !Number.isFinite(a) ? Number.POSITIVE_INFINITY : downNonNegative(Math.sqrt(a));
  const opExact = a === 0 && b === 0;
  return finalizeBinaryOutput(ctx, lo, hi, opFlags, opExact);
}

function divBoundDown(
  x: number,
  y: number,
  nonNegativeGuaranteed: boolean,
  flags: IntervalFlag[]
): number {
  if (x === 0) return 0;
  const q = x / y;
  const inputsFinite = Number.isFinite(x) && Number.isFinite(y);
  if (inputsFinite && (q === 0 || isSubnormal(q))) {
    flags.push('SUBNORMAL_UNDERFLOW');
  }
  if (!Number.isFinite(y)) {
    // Finite x divided by ±Infinity is exact 0; sign-preserving clamp handles 0 safely
    return nonNegativeGuaranteed ? 0 : nextDown(0);
  }
  if (!Number.isFinite(x)) {
    return q;
  }
  if (!Number.isFinite(q)) flags.push('OVERFLOW_BOUND');
  return nonNegativeGuaranteed ? downNonNegative(q) : nextDown(q);
}

function divBoundUp(
  x: number,
  y: number,
  nonPositiveGuaranteed: boolean,
  flags: IntervalFlag[]
): number {
  if (x === 0) return 0;
  const q = x / y;
  const inputsFinite = Number.isFinite(x) && Number.isFinite(y);
  if (inputsFinite && (q === 0 || isSubnormal(q))) {
    flags.push('SUBNORMAL_UNDERFLOW');
  }
  if (!Number.isFinite(y)) {
    // Finite x divided by ±Infinity is exact 0
    return nonPositiveGuaranteed ? 0 : nextUp(0);
  }
  if (!Number.isFinite(x)) {
    return q;
  }
  if (!Number.isFinite(q)) flags.push('OVERFLOW_BOUND');
  return nonPositiveGuaranteed ? upNonPositive(q) : nextUp(q);
}

/**
 * Canonical direct 9-case interval division [a, b] / [c, d] (AUD-02).
 * NEVER uses [a, b] * [1/d, 1/c]. Enforces strict partial-function 0/0 -> INDETERMINATE (UNKNOWN).
 */
export function divInterval(numRes: IntervalResult, denRes: IntervalResult): IntervalResult {
  const ctx = mergeIntervalContext([numRes, denRes]);
  if (ctx.shortCircuit || !numRes.interval || !denRes.interval) return ctx.shortCircuit!;

  const { lo: a, hi: b } = numRes.interval;
  const { lo: c, hi: d } = denRes.interval;

  // ±Infinity / ±Infinity is indeterminate
  if (hasInfinity(numRes.interval) && hasInfinity(denRes.interval)) {
    return makeResult(
      'INDETERMINATE',
      null,
      'UNKNOWN',
      mergeFlags([ctx.inheritedFlags, ['INDETERMINATE_OPERATION']], false)
    );
  }

  // Denominator contains zero (Cases 7a, 7b, 7c, 8a, 8b, 8c, 9)
  if (c <= 0 && d >= 0) {
    // Case 8c (and 7a when 0 ∈ [a, b]): strict 0/0 -> INDETERMINATE (UNKNOWN)
    if (a <= 0 && b >= 0) {
      return makeResult(
        'INDETERMINATE',
        null,
        'UNKNOWN',
        mergeFlags([ctx.inheritedFlags, ['ZERO_IN_DIVISOR', 'INDETERMINATE_OPERATION']], false)
      );
    }

    // Case 7a with 0 ∉ [a, b]: division by exact [0, 0] -> EMPTY
    if (c === 0 && d === 0) {
      return makeResult(
        'EMPTY',
        null,
        ctx.certification,
        mergeFlags([ctx.inheritedFlags, ['EMPTY_DOMAIN', 'ZERO_IN_DIVISOR']], false)
      );
    }

    const opFlags: IntervalFlag[] = ['ZERO_IN_DIVISOR', 'OVERFLOW_BOUND'];

    // Cases 7b, 7c: denominator is [0, d] with d > 0
    if (c === 0 && d > 0) {
      if (a > 0) {
        // Case 7b: [down_+(a/d), +Infinity]
        const lo = divBoundDown(a, d, true, opFlags);
        return finalizeBinaryOutput(ctx, lo, Number.POSITIVE_INFINITY, opFlags, false);
      }
      // Case 7c (b < 0): [-Infinity, up_-(b/d)]
      const hi = divBoundUp(b, d, true, opFlags);
      return finalizeBinaryOutput(ctx, Number.NEGATIVE_INFINITY, hi, opFlags, false);
    }

    // Cases 8a, 8b: denominator is [c, 0] with c < 0
    if (c < 0 && d === 0) {
      if (a > 0) {
        // Case 8a: [-Infinity, up_-(a/c)]
        const hi = divBoundUp(a, c, true, opFlags);
        return finalizeBinaryOutput(ctx, Number.NEGATIVE_INFINITY, hi, opFlags, false);
      }
      // Case 8b (b < 0): [down_+(b/c), +Infinity]
      const lo = divBoundDown(b, c, true, opFlags);
      return finalizeBinaryOutput(ctx, lo, Number.POSITIVE_INFINITY, opFlags, false);
    }

    // Case 9: 0 ∉ [a, b] and c < 0 < d -> single enclosing interval [-Infinity, +Infinity] in R1.1
    return finalizeBinaryOutput(
      ctx,
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      opFlags,
      false
    );
  }

  // Numerator is exact [0, 0] and 0 ∉ [c, d] -> exact [0, 0]
  if (a === 0 && b === 0) {
    return finalizeBinaryOutput(ctx, 0, 0, [], true);
  }

  const opFlags: IntervalFlag[] = [];
  let lo: number;
  let hi: number;

  if (c > 0) {
    if (a >= 0) {
      // Case 1: [+,+] / [+,+]
      lo = divBoundDown(a, d, true, opFlags);
      hi = divBoundUp(b, c, false, opFlags);
    } else if (b <= 0) {
      // Case 3: [-,-] / [+,+]
      lo = divBoundDown(a, c, false, opFlags);
      hi = divBoundUp(b, d, true, opFlags);
    } else {
      // Case 2: [-,+] / [+,+]
      lo = divBoundDown(a, c, false, opFlags);
      hi = divBoundUp(b, c, false, opFlags);
    }
  } else {
    // d < 0 (strictly negative denominator)
    if (a >= 0) {
      // Case 4: [+,+] / [-,-]
      lo = divBoundDown(b, d, false, opFlags);
      hi = divBoundUp(a, c, true, opFlags);
    } else if (b <= 0) {
      // Case 6: [-,-] / [-,-]
      lo = divBoundDown(b, c, true, opFlags);
      hi = divBoundUp(a, d, false, opFlags);
    } else {
      // Case 5: [-,+] / [-,-]
      lo = divBoundDown(b, d, false, opFlags);
      hi = divBoundUp(a, d, false, opFlags);
    }
  }

  return finalizeBinaryOutput(ctx, lo, hi, opFlags, false);
}

/**
 * Maps (IntervalStatus, IntervalCertification, flags) to NumericalStatus per R1_NUMERICAL_FOUNDATION.md §1.3.
 */
export function mapIntervalToNumericalStatus(res: IntervalResult): NumericalStatus {
  switch (res.status) {
    case 'INDETERMINATE':
    case 'PARTIAL_DOMAIN':
      return 'UNKNOWN';
    case 'EMPTY':
      return res.certification === 'CERTIFIED' ? 'OUT_OF_DOMAIN' : 'UNKNOWN';
    case 'VALID':
      if (res.certification === 'UNKNOWN') return 'UNKNOWN';
      if (res.flags.includes('OVERFLOW_BOUND') && res.certification === 'CERTIFIED') {
        return 'DEGRADED_CONDITIONING';
      }
      return 'OK';
  }
}

function getNumericalSeverity(status: NumericalStatus): number {
  switch (status) {
    case 'OK':
      return 0;
    case 'DEGRADED_CONDITIONING':
      return 1;
    case 'SINGULAR_OR_DEGENERATE':
      return 2;
    case 'OUT_OF_DOMAIN':
      return 3;
    case 'BUDGET_EXHAUSTED':
      return 4;
    case 'UNKNOWN':
      return 5;
  }
}

export function makeVec3IntervalResult(
  x: IntervalResult,
  y: IntervalResult,
  z: IntervalResult
): Vec3IntervalResult {
  const parts = [x, y, z] as const;
  const ok = parts.every((p) => p.status === 'VALID' && p.interval !== null);
  let cert: IntervalCertification = 'CERTIFIED';
  let worstStatus: NumericalStatus = 'OK';
  const allExact = parts.every((p) => p.flags.includes('EXACT'));

  for (const p of parts) {
    cert = minCert(cert, p.certification);
    const st = mapIntervalToNumericalStatus(p);
    if (getNumericalSeverity(st) > getNumericalSeverity(worstStatus)) {
      worstStatus = st;
    }
  }

  const flags = mergeFlags([x.flags, y.flags, z.flags], allExact);
  return Object.freeze({
    ok,
    status: worstStatus,
    x,
    y,
    z,
    certification: cert,
    flags,
  });
}
