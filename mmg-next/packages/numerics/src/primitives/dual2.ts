import type {
  Dual2,
  Dual2Flag,
  Dual2Status,
  Dual2Values,
  NumericalStatus,
  Vec3Dual2Result,
} from '@mmg-next/contracts';

function getDual2StatusPriority(status: Dual2Status): number {
  switch (status) {
    case 'OK':
      return 0;
    case 'OVERFLOW':
      return 1;
    case 'SINGULAR_DERIVATIVE':
      return 2;
    case 'OUT_OF_DOMAIN':
      return 3;
  }
}

function normZero(x: number): number {
  return Object.is(x, -0) ? 0 : x;
}

function mergeDual2Flags(lists: readonly (readonly Dual2Flag[])[]): readonly Dual2Flag[] {
  const set = new Set<Dual2Flag>();
  for (const list of lists) {
    for (const f of list) {
      set.add(f);
    }
  }
  return Object.freeze([...set].sort());
}

function makeErrorDual2(status: Exclude<Dual2Status, 'OK'>, flags: readonly Dual2Flag[]): Dual2 {
  return Object.freeze({
    status,
    values: null,
    flags: mergeDual2Flags([flags]),
  });
}

function worstDual2Status(a: Dual2Status, b: Dual2Status): Dual2Status {
  return getDual2StatusPriority(a) >= getDual2StatusPriority(b) ? a : b;
}

function propagateBinaryError(a: Dual2, b: Dual2): Dual2 | null {
  if (a.status === 'OK' && b.status === 'OK' && a.values !== null && b.values !== null) {
    return null;
  }
  const st = worstDual2Status(a.status, b.status);
  const finalStatus: Exclude<Dual2Status, 'OK'> = st === 'OK' ? 'OUT_OF_DOMAIN' : st;
  return makeErrorDual2(finalStatus, [...a.flags, ...b.flags]);
}

function propagateUnaryError(a: Dual2): Dual2 | null {
  if (a.status === 'OK' && a.values !== null) {
    return null;
  }
  const finalStatus: Exclude<Dual2Status, 'OK'> = a.status === 'OK' ? 'OUT_OF_DOMAIN' : a.status;
  return makeErrorDual2(finalStatus, a.flags);
}

/**
 * Post-condition finiteness guard: guarantees values === null whenever any of the 6
 * components overflows or becomes NaN (zero silent NaN propagation per AUD-01).
 */
export function finalizeDual2(
  val: number,
  du: number,
  dv: number,
  duu: number,
  duv: number,
  dvv: number,
  inheritedFlags: readonly Dual2Flag[] = []
): Dual2 {
  if (
    !Number.isFinite(val) ||
    !Number.isFinite(du) ||
    !Number.isFinite(dv) ||
    !Number.isFinite(duu) ||
    !Number.isFinite(duv) ||
    !Number.isFinite(dvv)
  ) {
    return makeErrorDual2('OVERFLOW', [...inheritedFlags, 'COMPONENT_OVERFLOW']);
  }

  const values: Dual2Values = Object.freeze({
    val: normZero(val),
    du: normZero(du),
    dv: normZero(dv),
    duu: normZero(duu),
    duv: normZero(duv),
    dvv: normZero(dvv),
  });

  return Object.freeze({
    status: 'OK',
    values,
    flags: mergeDual2Flags([inheritedFlags]),
  });
}

export function constDual2(c: number): Dual2 {
  if (typeof c !== 'number' || !Number.isFinite(c)) {
    return makeErrorDual2('OUT_OF_DOMAIN', ['NON_FINITE_INPUT']);
  }
  return finalizeDual2(c, 0, 0, 0, 0, 0);
}

export function varU(u0: number): Dual2 {
  if (typeof u0 !== 'number' || !Number.isFinite(u0)) {
    return makeErrorDual2('OUT_OF_DOMAIN', ['NON_FINITE_INPUT']);
  }
  return finalizeDual2(u0, 1, 0, 0, 0, 0);
}

export function varV(v0: number): Dual2 {
  if (typeof v0 !== 'number' || !Number.isFinite(v0)) {
    return makeErrorDual2('OUT_OF_DOMAIN', ['NON_FINITE_INPUT']);
  }
  return finalizeDual2(v0, 0, 1, 0, 0, 0);
}

export function negDual2(a: Dual2): Dual2 {
  const err = propagateUnaryError(a);
  if (err || !a.values) return err!;
  const v = a.values;
  return finalizeDual2(-v.val, -v.du, -v.dv, -v.duu, -v.duv, -v.dvv, a.flags);
}

export function addDual2(a: Dual2, b: Dual2): Dual2 {
  const err = propagateBinaryError(a, b);
  if (err || !a.values || !b.values) return err!;
  const x = a.values;
  const y = b.values;
  return finalizeDual2(
    x.val + y.val,
    x.du + y.du,
    x.dv + y.dv,
    x.duu + y.duu,
    x.duv + y.duv,
    x.dvv + y.dvv,
    [...a.flags, ...b.flags]
  );
}

export function subDual2(a: Dual2, b: Dual2): Dual2 {
  const err = propagateBinaryError(a, b);
  if (err || !a.values || !b.values) return err!;
  const x = a.values;
  const y = b.values;
  return finalizeDual2(
    x.val - y.val,
    x.du - y.du,
    x.dv - y.dv,
    x.duu - y.duu,
    x.duv - y.duv,
    x.dvv - y.dvv,
    [...a.flags, ...b.flags]
  );
}

export function mulDual2(a: Dual2, b: Dual2): Dual2 {
  const err = propagateBinaryError(a, b);
  if (err || !a.values || !b.values) return err!;
  const x = a.values;
  const y = b.values;
  return finalizeDual2(
    x.val * y.val,
    x.du * y.val + x.val * y.du,
    x.dv * y.val + x.val * y.dv,
    x.duu * y.val + 2 * x.du * y.du + x.val * y.duu,
    x.duv * y.val + x.du * y.dv + x.dv * y.du + x.val * y.duv,
    x.dvv * y.val + 2 * x.dv * y.dv + x.val * y.dvv,
    [...a.flags, ...b.flags]
  );
}

export function sqrDual2(a: Dual2): Dual2 {
  return mulDual2(a, a);
}

/**
 * Direct 6-component division q = a / b per R1_MATHEMATICAL_CONTRACTS.md §3.2 (AUD-01).
 */
export function divDual2(a: Dual2, b: Dual2): Dual2 {
  const err = propagateBinaryError(a, b);
  if (err || !a.values || !b.values) return err!;
  const x = a.values;
  const y = b.values;
  const flags = [...a.flags, ...b.flags];

  if (y.val === 0) {
    return makeErrorDual2('OUT_OF_DOMAIN', [...flags, 'DIVISION_BY_ZERO']);
  }

  const q = x.val / y.val;
  const qu = (x.du - q * y.du) / y.val;
  const qv = (x.dv - q * y.dv) / y.val;
  const quu = (x.duu - 2 * qu * y.du - q * y.duu) / y.val;
  const quv = (x.duv - qu * y.dv - qv * y.du - q * y.duv) / y.val;
  const qvv = (x.dvv - 2 * qv * y.dv - q * y.dvv) / y.val;

  return finalizeDual2(q, qu, qv, quu, quv, qvv, flags);
}

/**
 * Second-order Faà di Bruno unary composition y(u, v) = h(f(u, v))
 * given h0 = h(t), h1 = h'(t), h2 = h''(t) at t = f.val (R1_MATHEMATICAL_CONTRACTS.md §3.3).
 */
export function composeUnary(f: Dual2, h0: number, h1: number, h2: number): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  if (!Number.isFinite(h0) || !Number.isFinite(h1) || !Number.isFinite(h2)) {
    return makeErrorDual2('OVERFLOW', [...f.flags, 'COMPONENT_OVERFLOW']);
  }
  const v = f.values;
  return finalizeDual2(
    h0,
    h1 * v.du,
    h1 * v.dv,
    h1 * v.duu + h2 * v.du * v.du,
    h1 * v.duv + h2 * v.du * v.dv,
    h1 * v.dvv + h2 * v.dv * v.dv,
    f.flags
  );
}

export function sinDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const s = Math.sin(f.values.val);
  const c = Math.cos(f.values.val);
  return composeUnary(f, s, c, -s);
}

export function cosDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const s = Math.sin(f.values.val);
  const c = Math.cos(f.values.val);
  return composeUnary(f, c, -s, -c);
}

export function tanDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const t = f.values.val;
  const c = Math.cos(t);
  if (c === 0) {
    return makeErrorDual2('OUT_OF_DOMAIN', [...f.flags, 'TAN_POLE']);
  }
  const s = Math.sin(t);
  const h0 = s / c;
  const sec2 = 1 / (c * c);
  const h2 = 2 * h0 * sec2;
  if (!Number.isFinite(h0) || !Number.isFinite(sec2) || !Number.isFinite(h2)) {
    return makeErrorDual2('OVERFLOW', [...f.flags, 'TAN_POLE', 'COMPONENT_OVERFLOW']);
  }
  return composeUnary(f, h0, sec2, h2);
}

export function expDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const e = Math.exp(f.values.val);
  return composeUnary(f, e, e, e);
}

export function logDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const t = f.values.val;
  if (t <= 0) {
    return makeErrorDual2('OUT_OF_DOMAIN', [...f.flags, 'LOG_NON_POSITIVE_INPUT']);
  }
  const h0 = Math.log(t);
  const h1 = 1 / t;
  const h2 = -(h1 * h1);
  return composeUnary(f, h0, h1, h2);
}

export function sqrtDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const t = f.values.val;
  if (t < 0) {
    return makeErrorDual2('OUT_OF_DOMAIN', [...f.flags, 'SQRT_NEGATIVE_INPUT']);
  }
  if (t === 0) {
    return makeErrorDual2('SINGULAR_DERIVATIVE', [...f.flags, 'SQRT_AT_ZERO_BOUNDARY']);
  }
  const s = Math.sqrt(t);
  const h1 = 0.5 / s;
  const h2 = -0.25 / (s * t);
  return composeUnary(f, s, h1, h2);
}

export function sinhDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const sh = Math.sinh(f.values.val);
  const ch = Math.cosh(f.values.val);
  return composeUnary(f, sh, ch, sh);
}

export function coshDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const sh = Math.sinh(f.values.val);
  const ch = Math.cosh(f.values.val);
  return composeUnary(f, ch, sh, ch);
}

export function tanhDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const th = Math.tanh(f.values.val);
  const sech2 = 1 - th * th;
  return composeUnary(f, th, sech2, -2 * th * sech2);
}

export function atanDual2(f: Dual2): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  const t = f.values.val;
  const denom = 1 + t * t;
  const h0 = Math.atan(t);
  const h1 = 1 / denom;
  const h2 = (-2 * t) / (denom * denom);
  return composeUnary(f, h0, h1, h2);
}

/**
 * Full constant-power contract powConst(f, p) per R1_MATHEMATICAL_CONTRACTS.md §3.4 (AUD-01):
 * - p === 0 -> constant 1 (OK)
 * - p === 1 -> identity f (OK)
 * - integer p >= 2 -> C^infty(R), handles t <= 0
 * - negative integer p <= -1 -> C^infty(R \ {0}), t === 0 -> OUT_OF_DOMAIN (DIVISION_BY_ZERO)
 * - non-integer p -> t < 0 -> OUT_OF_DOMAIN (POW_NEGATIVE_NON_INTEGER);
 *                    t === 0 & p < 0 -> OUT_OF_DOMAIN (DIVISION_BY_ZERO);
 *                    t === 0 & p > 0 -> conservative SINGULAR_DERIVATIVE (POW_ZERO_SINGULAR_DERIVATIVE);
 *                    t > 0 -> OK (or OVERFLOW).
 */
export function powConstDual2(f: Dual2, p: number): Dual2 {
  const err = propagateUnaryError(f);
  if (err || !f.values) return err!;
  if (typeof p !== 'number' || !Number.isFinite(p)) {
    return makeErrorDual2('OUT_OF_DOMAIN', [...f.flags, 'NON_FINITE_INPUT']);
  }

  if (p === 0) {
    return finalizeDual2(1, 0, 0, 0, 0, 0, f.flags);
  }
  if (p === 1) {
    return f;
  }

  const t = f.values.val;

  if (Number.isInteger(p)) {
    if (p >= 2) {
      if (t === 0) {
        return composeUnary(f, 0, 0, p === 2 ? 2 : 0);
      }
      const h0 = Math.pow(t, p);
      const h1 = p * Math.pow(t, p - 1);
      const h2 = p * (p - 1) * Math.pow(t, p - 2);
      return composeUnary(f, h0, h1, h2);
    }
    // Negative integer p <= -1
    if (t === 0) {
      return makeErrorDual2('OUT_OF_DOMAIN', [...f.flags, 'DIVISION_BY_ZERO']);
    }
    const h0 = Math.pow(t, p);
    const h1 = p * Math.pow(t, p - 1);
    const h2 = p * (p - 1) * Math.pow(t, p - 2);
    return composeUnary(f, h0, h1, h2);
  }

  // Non-integer p
  if (t < 0) {
    return makeErrorDual2('OUT_OF_DOMAIN', [...f.flags, 'POW_NEGATIVE_NON_INTEGER']);
  }
  if (t === 0) {
    if (p < 0) {
      return makeErrorDual2('OUT_OF_DOMAIN', [...f.flags, 'DIVISION_BY_ZERO']);
    }
    return makeErrorDual2('SINGULAR_DERIVATIVE', [...f.flags, 'POW_ZERO_SINGULAR_DERIVATIVE']);
  }

  const h0 = Math.pow(t, p);
  const h1 = p * Math.pow(t, p - 1);
  const h2 = p * (p - 1) * Math.pow(t, p - 2);
  return composeUnary(f, h0, h1, h2);
}

/**
 * Overflow-safe hypot(f, g) = sqrt(f^2 + g^2) scaled by M = max(|f|, |g|).
 * At (0, 0) returns SINGULAR_DERIVATIVE (SQRT_AT_ZERO_BOUNDARY).
 */
export function hypotDual2(f: Dual2, g: Dual2): Dual2 {
  const err = propagateBinaryError(f, g);
  if (err || !f.values || !g.values) return err!;

  const M = Math.max(Math.abs(f.values.val), Math.abs(g.values.val));
  if (M === 0) {
    return makeErrorDual2('SINGULAR_DERIVATIVE', [
      ...f.flags,
      ...g.flags,
      'SQRT_AT_ZERO_BOUNDARY',
    ]);
  }

  const scale = constDual2(M);
  const fs = divDual2(f, scale);
  const gs = divDual2(g, scale);
  const normScaled = sqrtDual2(addDual2(sqrDual2(fs), sqrDual2(gs)));
  return mulDual2(scale, normScaled);
}

/**
 * Branch-cut-free C^2 atan2(y, x) per R1_MATHEMATICAL_CONTRACTS.md §3.3:
 * - At (0, 0) returns OUT_OF_DOMAIN (DIVISION_BY_ZERO).
 * - Uses atan(y/x) when |x| >= |y| and -atan(x/y) when |y| > |x| for smooth,
 *   overflow-safe 1st and 2nd derivatives across all quadrants including the negative x-axis.
 */
export function atan2Dual2(y: Dual2, x: Dual2): Dual2 {
  const err = propagateBinaryError(y, x);
  if (err || !y.values || !x.values) return err!;

  const y0 = y.values.val;
  const x0 = x.values.val;
  if (x0 === 0 && y0 === 0) {
    return makeErrorDual2('OUT_OF_DOMAIN', [...y.flags, ...x.flags, 'DIVISION_BY_ZERO']);
  }

  const angleVal = Math.atan2(y0, x0);
  const localDerivs =
    Math.abs(x0) >= Math.abs(y0)
      ? atanDual2(divDual2(y, x))
      : negDual2(atanDual2(divDual2(x, y)));

  if (localDerivs.status !== 'OK' || !localDerivs.values) {
    return localDerivs;
  }

  return finalizeDual2(
    angleVal,
    localDerivs.values.du,
    localDerivs.values.dv,
    localDerivs.values.duu,
    localDerivs.values.duv,
    localDerivs.values.dvv,
    localDerivs.flags
  );
}

/**
 * Maps Dual2Status -> NumericalStatus per R1_MATHEMATICAL_CONTRACTS.md §3.1.
 */
export function dual2StatusToNumericalStatus(status: Dual2Status): NumericalStatus {
  switch (status) {
    case 'OK':
      return 'OK';
    case 'SINGULAR_DERIVATIVE':
    case 'OVERFLOW':
      return 'SINGULAR_OR_DEGENERATE';
    case 'OUT_OF_DOMAIN':
      return 'OUT_OF_DOMAIN';
  }
}

export function makeVec3Dual2Result(x: Dual2, y: Dual2, z: Dual2): Vec3Dual2Result {
  const worst = worstDual2Status(worstDual2Status(x.status, y.status), z.status);
  const ok = worst === 'OK' && x.values !== null && y.values !== null && z.values !== null;
  return Object.freeze({
    ok,
    status: dual2StatusToNumericalStatus(worst),
    x,
    y,
    z,
    flags: mergeDual2Flags([x.flags, y.flags, z.flags]),
  });
}
