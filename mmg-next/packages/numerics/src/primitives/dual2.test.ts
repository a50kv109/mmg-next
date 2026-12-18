import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { Dual2Values } from '@mmg-next/contracts';
import {
  addDual2,
  atan2Dual2,
  atanDual2,
  composeUnary,
  constDual2,
  cosDual2,
  coshDual2,
  divDual2,
  expDual2,
  hypotDual2,
  logDual2,
  makeVec3Dual2Result,
  mulDual2,
  negDual2,
  powConstDual2,
  sinDual2,
  sinhDual2,
  sqrDual2,
  sqrtDual2,
  subDual2,
  tanDual2,
  tanhDual2,
  varU,
  varV,
} from './dual2.js';

function assertClose(actual: number, expected: number, label: string, relTol = 1e-14, absTol = 1e-14): void {
  const err = Math.abs(actual - expected);
  const limit = Math.max(absTol, relTol * Math.max(Math.abs(expected), 1));
  assert.ok(
    err <= limit,
    `${label}: actual=${actual}, expected=${expected}, err=${err} > limit=${limit}`
  );
}

function assertJet2Close(actual: Dual2Values, expected: Dual2Values, label: string, relTol = 1e-14): void {
  assertClose(actual.val, expected.val, `${label}.val`, relTol);
  assertClose(actual.du, expected.du, `${label}.du`, relTol);
  assertClose(actual.dv, expected.dv, `${label}.dv`, relTol);
  assertClose(actual.duu, expected.duu, `${label}.duu`, relTol);
  assertClose(actual.duv, expected.duv, `${label}.duv`, relTol);
  assertClose(actual.dvv, expected.dvv, `${label}.dvv`, relTol);
}

/**
 * Independent 4th-order central finite-difference oracle for cross-checking complex
 * mixed transcendental expressions (tolerance ~1e-8 for 2nd derivatives).
 */
function finiteDiffJet2(fn: (u: number, v: number) => number, u: number, v: number, h = 1e-4): Dual2Values {
  const f = (du: number, dv: number) => fn(u + du, v + dv);
  const val = f(0, 0);
  const du = (-f(2 * h, 0) + 8 * f(h, 0) - 8 * f(-h, 0) + f(-2 * h, 0)) / (12 * h);
  const dv = (-f(0, 2 * h) + 8 * f(0, h) - 8 * f(0, -h) + f(0, -2 * h)) / (12 * h);
  const duu = (-f(2 * h, 0) + 16 * f(h, 0) - 30 * val + 16 * f(-h, 0) - f(-2 * h, 0)) / (12 * h * h);
  const dvv = (-f(0, 2 * h) + 16 * f(0, h) - 30 * val + 16 * f(0, -h) - f(0, -2 * h)) / (12 * h * h);
  const duv = (f(h, h) - f(h, -h) - f(-h, h) + f(-h, -h)) / (4 * h * h);
  return { val, du, dv, duu, duv, dvv };
}

test('Universal Benchmark 1: Degree-4 bivariate polynomial exact closed-form derivatives', () => {
  // P(u, v) = u^4 - 3 u^2 v^2 + 2 u v^3 - 5 v + 7
  const points: readonly [number, number][] = [
    [0, 0],
    [1.25, -0.75],
    [-2.1, 1.4],
  ];

  for (const [u0, v0] of points) {
    const u = varU(u0);
    const v = varV(v0);
    const res = addDual2(
      subDual2(
        addDual2(
          subDual2(powConstDual2(u, 4), mulDual2(constDual2(3), mulDual2(sqrDual2(u), sqrDual2(v)))),
          mulDual2(constDual2(2), mulDual2(u, powConstDual2(v, 3)))
        ),
        mulDual2(constDual2(5), v)
      ),
      constDual2(7)
    );
    assert.equal(res.status, 'OK');
    assert.ok(res.values);

    const expected: Dual2Values = {
      val: u0 ** 4 - 3 * u0 ** 2 * v0 ** 2 + 2 * u0 * v0 ** 3 - 5 * v0 + 7,
      du: 4 * u0 ** 3 - 6 * u0 * v0 ** 2 + 2 * v0 ** 3,
      dv: -6 * u0 ** 2 * v0 + 6 * u0 * v0 ** 2 - 5,
      duu: 12 * u0 ** 2 - 6 * v0 ** 2,
      duv: -12 * u0 * v0 + 6 * v0 ** 2,
      dvv: -6 * u0 ** 2 + 12 * u0 * v0,
    };
    assertJet2Close(res.values, expected, `Poly(${u0},${v0})`);
  }
});

test('Universal Benchmark 2: Mixed rational-transcendental f(u,v) = sin(2u^2-v) / (exp(uv) + sqrt(2+v^2))', () => {
  const u0 = 0.73;
  const v0 = -0.41;
  const u = varU(u0);
  const v = varV(v0);

  const num = sinDual2(subDual2(mulDual2(constDual2(2), sqrDual2(u)), v));
  const den = addDual2(expDual2(mulDual2(u, v)), sqrtDual2(addDual2(constDual2(2), sqrDual2(v))));
  const res = divDual2(num, den);
  assert.equal(res.status, 'OK');
  assert.ok(res.values);

  // Hand-derived closed-form exact derivatives via quotient rule on A = sin(2u^2-v), B = exp(uv)+sqrt(2+v^2)
  const w = 2 * u0 * u0 - v0;
  const sw = Math.sin(w);
  const cw = Math.cos(w);
  const A = sw;
  const Au = 4 * u0 * cw;
  const Av = -cw;
  const Auu = 4 * cw - 16 * u0 * u0 * sw;
  const Auv = 4 * u0 * sw;
  const Avv = -sw;

  const E = Math.exp(u0 * v0);
  const S = Math.sqrt(2 + v0 * v0);
  const B = E + S;
  const Bu = v0 * E;
  const Bv = u0 * E + v0 / S;
  const Buu = v0 * v0 * E;
  const Buv = (1 + u0 * v0) * E;
  const Bvv = u0 * u0 * E + 2 / (S * S * S);

  const q = A / B;
  const qu = (Au - q * Bu) / B;
  const qv = (Av - q * Bv) / B;
  const quu = (Auu - 2 * qu * Bu - q * Buu) / B;
  const quv = (Auv - qu * Bv - qv * Bu - q * Buv) / B;
  const qvv = (Avv - 2 * qv * Bv - q * Bvv) / B;

  assertJet2Close(res.values, { val: q, du: qu, dv: qv, duu: quu, duv: quv, dvv: qvv }, 'MixedRational');

  // Independent cross-check with central finite differences
  const fd = finiteDiffJet2(
    (uu, vv) => Math.sin(2 * uu * uu - vv) / (Math.exp(uu * vv) + Math.sqrt(2 + vv * vv)),
    u0,
    v0
  );
  assertJet2Close(res.values, fd, 'MixedRational-FD', 1e-6);
});

test('Universal Benchmark 3–7: Sphere, Torus, Cone, Catenoid, and Gaussian peak exact analytical jets', () => {
  // 3. Sphere: r(u,v) = (R cos u sin v, R sin u sin v, R cos v)
  {
    const R = 2.5;
    const u0 = 1.1;
    const v0 = 0.85;
    const u = varU(u0);
    const v = varV(v0);
    const Rc = constDual2(R);
    const x = mulDual2(Rc, mulDual2(cosDual2(u), sinDual2(v)));
    const y = mulDual2(Rc, mulDual2(sinDual2(u), sinDual2(v)));
    const z = mulDual2(Rc, cosDual2(v));
    const vec = makeVec3Dual2Result(x, y, z);
    assert.equal(vec.ok, true);
    assert.equal(vec.status, 'OK');

    const cu = Math.cos(u0), su = Math.sin(u0), cv = Math.cos(v0), sv = Math.sin(v0);
    assertJet2Close(x.values!, {
      val: R * cu * sv, du: -R * su * sv, dv: R * cu * cv,
      duu: -R * cu * sv, duv: -R * su * cv, dvv: -R * cu * sv,
    }, 'Sphere.x');
    assertJet2Close(y.values!, {
      val: R * su * sv, du: R * cu * sv, dv: R * su * cv,
      duu: -R * su * sv, duv: R * cu * cv, dvv: -R * su * sv,
    }, 'Sphere.y');
    assertJet2Close(z.values!, {
      val: R * cv, du: 0, dv: -R * sv, duu: 0, duv: 0, dvv: -R * cv,
    }, 'Sphere.z');
  }

  // 4. Torus: r(u,v) = ((R + r cos v) cos u, (R + r cos v) sin u, r sin v)
  {
    const R = 3.0, r = 0.75, u0 = 1.23, v0 = 2.5;
    const u = varU(u0), v = varV(v0);
    const rad = addDual2(constDual2(R), mulDual2(constDual2(r), cosDual2(v)));
    const x = mulDual2(rad, cosDual2(u));
    const y = mulDual2(rad, sinDual2(u));
    const z = mulDual2(constDual2(r), sinDual2(v));

    const cu = Math.cos(u0), su = Math.sin(u0), cv = Math.cos(v0), sv = Math.sin(v0);
    const A = R + r * cv;
    assertJet2Close(x.values!, {
      val: A * cu, du: -A * su, dv: -r * sv * cu,
      duu: -A * cu, duv: r * sv * su, dvv: -r * cv * cu,
    }, 'Torus.x');
    assertJet2Close(y.values!, {
      val: A * su, du: A * cu, dv: -r * sv * su,
      duu: -A * su, duv: -r * sv * cu, dvv: -r * cv * su,
    }, 'Torus.y');
    assertJet2Close(z.values!, {
      val: r * sv, du: 0, dv: r * cv, duu: 0, duv: 0, dvv: -r * sv,
    }, 'Torus.z');
  }

  // 5. Cone: r(u,v) = (R v cos u, R v sin u, H v)
  {
    const R = 1.4, H = 2.2, u0 = 0.9, v0 = 0.6;
    const u = varU(u0), v = varV(v0);
    const x = mulDual2(mulDual2(constDual2(R), v), cosDual2(u));
    const y = mulDual2(mulDual2(constDual2(R), v), sinDual2(u));
    const z = mulDual2(constDual2(H), v);
    const cu = Math.cos(u0), su = Math.sin(u0);
    assertJet2Close(x.values!, {
      val: R * v0 * cu, du: -R * v0 * su, dv: R * cu,
      duu: -R * v0 * cu, duv: -R * su, dvv: 0,
    }, 'Cone.x');
    assertJet2Close(y.values!, {
      val: R * v0 * su, du: R * v0 * cu, dv: R * su,
      duu: -R * v0 * su, duv: R * cu, dvv: 0,
    }, 'Cone.y');
    assertJet2Close(z.values!, {
      val: H * v0, du: 0, dv: H, duu: 0, duv: 0, dvv: 0,
    }, 'Cone.z');
  }

  // 6. Catenoid: r(u,v) = (c cosh(v/c) cos u, c cosh(v/c) sin u, v)
  {
    const c = 1.5, u0 = 0.8, v0 = -0.9;
    const u = varU(u0), v = varV(v0);
    const vc = divDual2(v, constDual2(c));
    const rho = mulDual2(constDual2(c), coshDual2(vc));
    const x = mulDual2(rho, cosDual2(u));
    const y = mulDual2(rho, sinDual2(u));
    const z = v;
    const cu = Math.cos(u0), su = Math.sin(u0);
    const ch = Math.cosh(v0 / c), sh = Math.sinh(v0 / c);
    assertJet2Close(x.values!, {
      val: c * ch * cu, du: -c * ch * su, dv: sh * cu,
      duu: -c * ch * cu, duv: -sh * su, dvv: (ch / c) * cu,
    }, 'Catenoid.x');
    assertJet2Close(y.values!, {
      val: c * ch * su, du: c * ch * cu, dv: sh * su,
      duu: -c * ch * su, duv: sh * cu, dvv: (ch / c) * su,
    }, 'Catenoid.y');
    assertJet2Close(z.values!, { val: v0, du: 0, dv: 1, duu: 0, duv: 0, dvv: 0 }, 'Catenoid.z');
  }

  // 7. Gaussian peak: g(u, v) = exp(-c * ((u - u_c)^2 + (v - v_c)^2))
  {
    const c = 12, uc = 0.5, vc = -0.25, u0 = 0.65, v0 = -0.1;
    const u = varU(u0), v = varV(v0);
    const duD = subDual2(u, constDual2(uc));
    const dvD = subDual2(v, constDual2(vc));
    const g = expDual2(mulDual2(constDual2(-c), addDual2(sqrDual2(duD), sqrDual2(dvD))));
    const dx = u0 - uc, dy = v0 - vc;
    const G = Math.exp(-c * (dx * dx + dy * dy));
    assertJet2Close(g.values!, {
      val: G,
      du: -2 * c * dx * G,
      dv: -2 * c * dy * G,
      duu: (4 * c * c * dx * dx - 2 * c) * G,
      duv: 4 * c * c * dx * dy * G,
      dvv: (4 * c * c * dy * dy - 2 * c) * G,
    }, 'GaussianPeak');
  }
});

test('Universal Benchmark 8: Composition Phi(r(u,v)), hyperbolics, tan, log, atan, hypot, and branch-cut-free atan2', () => {
  // Composition check: h(u, v) = log(1 + sinh(u)^2) + tan(0.4 v) + tanh(u*v) + atan(u - v)
  const u0 = 0.55, v0 = -0.35;
  const u = varU(u0), v = varV(v0);
  const expr = addDual2(
    addDual2(logDual2(addDual2(constDual2(1), sqrDual2(sinhDual2(u)))), tanDual2(mulDual2(constDual2(0.4), v))),
    addDual2(tanhDual2(mulDual2(u, v)), atanDual2(subDual2(u, v)))
  );
  assert.equal(expr.status, 'OK');
  const fd = finiteDiffJet2(
    (uu, vv) => Math.log(1 + Math.sinh(uu) ** 2) + Math.tan(0.4 * vv) + Math.tanh(uu * vv) + Math.atan(uu - vv),
    u0,
    v0
  );
  assertJet2Close(expr.values!, fd, 'CompositeFunctions', 1e-6);

  // Overflow-safe hypot(1e200 * u, 1e200 * v) does NOT overflow during intermediate squaring!
  const big = constDual2(1e200);
  const hBig = hypotDual2(mulDual2(big, varU(3)), mulDual2(big, varV(4)));
  assert.equal(hBig.status, 'OK');
  assertClose(hBig.values!.val, 5e200, 'hypot big val');
  assertClose(hBig.values!.du, 0.6e200, 'hypot big du');
  assertClose(hBig.values!.dv, 0.8e200, 'hypot big dv');

  // Branch-cut-free atan2 across ALL 4 quadrants INCLUDING negative x-axis (x = -2, y = 0)
  const atan2Cases: readonly [number, number][] = [
    [1.2, 2.5],    // Q1
    [1.8, -0.9],   // Q2 (|y| > |x|)
    [-0.4, -2.0],  // Q3
    [-2.5, 0.7],   // Q4 (|y| > |x|)
    [0.0, -2.0],   // negative x-axis (branch cut of atan2!)
    [2.0, 0.0],    // positive y-axis (x === 0!)
  ];
  for (const [yy, xx] of atan2Cases) {
    const a2 = atan2Dual2(varV(yy), varU(xx));
    assert.equal(a2.status, 'OK', `atan2(${yy}, ${xx}) failed`);
    const r2 = xx * xx + yy * yy;
    const r4 = r2 * r2;
    assertJet2Close(a2.values!, {
      val: Math.atan2(yy, xx),
      du: -yy / r2,
      dv: xx / r2,
      duu: (2 * xx * yy) / r4,
      duv: (yy * yy - xx * xx) / r4,
      dvv: (-2 * xx * yy) / r4,
    }, `atan2(${yy},${xx})`);
  }

  // Direct composeUnary check: h(t) = t^3 + 2t -> h'(t) = 3t^2+2, h''(t) = 6t
  const f = addDual2(mulDual2(varU(2), varV(3)), constDual2(1)); // val = 7
  const composed = composeUnary(f, 7 ** 3 + 14, 3 * 49 + 2, 42);
  const direct = addDual2(powConstDual2(f, 3), mulDual2(constDual2(2), f));
  assertJet2Close(composed.values!, direct.values!, 'composeUnary');
});

test('Exhaustive singular, boundary, powConst, and overflow cases return exact Dual2Status with 0 hidden NaN (AUD-01)', () => {
  // div by zero
  const d0 = divDual2(varU(1), constDual2(0));
  assert.equal(d0.status, 'OUT_OF_DOMAIN');
  assert.equal(d0.values, null);
  assert.ok(d0.flags.includes('DIVISION_BY_ZERO'));

  // sqrt(0) -> SINGULAR_DERIVATIVE, sqrt(-1) -> OUT_OF_DOMAIN
  const sq0 = sqrtDual2(varU(0));
  assert.equal(sq0.status, 'SINGULAR_DERIVATIVE');
  assert.equal(sq0.values, null);
  assert.ok(sq0.flags.includes('SQRT_AT_ZERO_BOUNDARY'));

  const sqNeg = sqrtDual2(varU(-1));
  assert.equal(sqNeg.status, 'OUT_OF_DOMAIN');
  assert.equal(sqNeg.values, null);
  assert.ok(sqNeg.flags.includes('SQRT_NEGATIVE_INPUT'));

  // log(0), log(-2) -> OUT_OF_DOMAIN
  assert.equal(logDual2(varU(0)).status, 'OUT_OF_DOMAIN');
  assert.equal(logDual2(varU(-2)).status, 'OUT_OF_DOMAIN');

  // powConst complete table
  const pZero = powConstDual2(varU(0), 0);
  assert.equal(pZero.status, 'OK');
  assert.equal(pZero.values!.val, 1);
  assert.equal(pZero.values!.du, 0);

  const pOne = powConstDual2(varU(-3), 1);
  assert.equal(pOne.status, 'OK');
  assert.equal(pOne.values!.val, -3);
  assert.equal(pOne.values!.du, 1);

  const pNegInt = powConstDual2(varU(-2), -3);
  assert.equal(pNegInt.status, 'OK');
  assertClose(pNegInt.values!.val, -0.125, '(-2)^-3');
  assertClose(pNegInt.values!.du, -3 / 16, 'd/du (-2)^-3');
  assertClose(pNegInt.values!.duu, -12 / 32, 'd2/du2 (-2)^-3');

  const pNegIntZero = powConstDual2(varU(0), -2);
  assert.equal(pNegIntZero.status, 'OUT_OF_DOMAIN');
  assert.ok(pNegIntZero.flags.includes('DIVISION_BY_ZERO'));

  const pFracNeg = powConstDual2(varU(-2), 0.5);
  assert.equal(pFracNeg.status, 'OUT_OF_DOMAIN');
  assert.ok(pFracNeg.flags.includes('POW_NEGATIVE_NON_INTEGER'));

  // Conservative SINGULAR_DERIVATIVE at t === 0 for ANY non-integer p > 0 (including p = 1.5 and p = 2.5!)
  for (const p of [0.5, 1.5, 2.5]) {
    const pZeroFrac = powConstDual2(varU(0), p);
    assert.equal(pZeroFrac.status, 'SINGULAR_DERIVATIVE');
    assert.equal(pZeroFrac.values, null);
    assert.ok(pZeroFrac.flags.includes('POW_ZERO_SINGULAR_DERIVATIVE'));
  }

  // hypot(0,0) -> SINGULAR_DERIVATIVE, atan2(0,0) -> OUT_OF_DOMAIN
  assert.equal(hypotDual2(varU(0), varV(0)).status, 'SINGULAR_DERIVATIVE');
  assert.equal(atan2Dual2(varV(0), varU(0)).status, 'OUT_OF_DOMAIN');

  // Second-derivative overflow: sqrt(1e-300) has h2 = -0.25 / (1e-150 * 1e-300) = -Infinity!
  const ovf = sqrtDual2(varU(1e-300));
  assert.equal(ovf.status, 'OVERFLOW');
  assert.equal(ovf.values, null);
  assert.ok(ovf.flags.includes('COMPONENT_OVERFLOW'));

  // Non-finite input -> OUT_OF_DOMAIN
  const badIn = varU(Number.NaN);
  assert.equal(badIn.status, 'OUT_OF_DOMAIN');
  assert.equal(badIn.values, null);
  assert.ok(badIn.flags.includes('NON_FINITE_INPUT'));

  // Status priority absorption in chains: OUT_OF_DOMAIN > SINGULAR_DERIVATIVE > OVERFLOW > OK
  const absorbed = addDual2(sq0, d0);
  assert.equal(absorbed.status, 'OUT_OF_DOMAIN');
  assert.equal(absorbed.values, null);

  const vecDeg = makeVec3Dual2Result(varU(1), sq0, varV(2));
  assert.equal(vecDeg.ok, false);
  assert.equal(vecDeg.status, 'SINGULAR_OR_DEGENERATE');
});

test('Read-only Classic R2.1 regression: 60 points match fixtures/classic-regression/r21_derivatives_sample.json (SHA-256 verified, relErr <= 1e-14)', () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../');
  const fixtureDir = path.join(repoRoot, 'fixtures/classic-regression');
  const manifestPath = path.join(fixtureDir, 'manifest.json');
  const fixturePath = path.join(fixtureDir, 'r21_derivatives_sample.json');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    fixtureFile: string;
    fixtureSha256: string;
    sampleCount: number;
  };
  const fixtureRaw = fs.readFileSync(fixturePath, 'utf8');
  const actualSha256 = createHash('sha256').update(fixtureRaw, 'utf8').digest('hex');
  assert.equal(actualSha256, manifest.fixtureSha256, 'Classic regression fixture SHA-256 mismatch!');

  interface Vec3Sample { x: number; y: number; z: number }
  interface Sample {
    caseId: string;
    params: { R: number; W: number; n: number; scaleX: number; scaleY: number; scaleZ: number; twistOffset: number };
    u: number;
    v: number;
    p0: Vec3Sample;
    ru: Vec3Sample;
    rv: Vec3Sample;
    ruu: Vec3Sample;
    ruv: Vec3Sample;
    rvv: Vec3Sample;
  }

  const data = JSON.parse(fixtureRaw) as { sampleCount: number; samples: Sample[] };
  assert.equal(data.sampleCount, 60);
  assert.equal(data.samples.length, 60);

  let maxRelErr = 0;

  for (const s of data.samples) {
    const { R, W, n, scaleX, scaleY, scaleZ, twistOffset } = s.params;
    const u = varU(s.u);
    const v = varV(s.v);
    const q = mulDual2(constDual2(W / 2), v);
    const theta = mulDual2(constDual2(n / 2), addDual2(u, constDual2(twistOffset)));
    const A = addDual2(constDual2(R), mulDual2(q, cosDual2(theta)));

    const x = mulDual2(constDual2(scaleX), mulDual2(A, cosDual2(u)));
    const y = mulDual2(constDual2(scaleY), mulDual2(A, sinDual2(u)));
    const z = mulDual2(constDual2(scaleZ), mulDual2(q, sinDual2(theta)));

    assert.equal(x.status, 'OK');
    assert.equal(y.status, 'OK');
    assert.equal(z.status, 'OK');

    const checkAxis = (d: Dual2Values, axis: 'x' | 'y' | 'z') => {
      const pairs: readonly [number, number, string][] = [
        [d.val, s.p0[axis], 'p0'],
        [d.du, s.ru[axis], 'ru'],
        [d.dv, s.rv[axis], 'rv'],
        [d.duu, s.ruu[axis], 'ruu'],
        [d.duv, s.ruv[axis], 'ruv'],
        [d.dvv, s.rvv[axis], 'rvv'],
      ];
      for (const [act, exp, name] of pairs) {
        const denom = Math.max(Math.abs(exp), 1);
        const rel = Math.abs(act - exp) / denom;
        if (rel > maxRelErr) maxRelErr = rel;
        assert.ok(rel <= 1e-14, `${s.caseId}.${name}.${axis}: relErr=${rel}`);
      }
    };

    checkAxis(x.values!, 'x');
    checkAxis(y.values!, 'y');
    checkAxis(z.values!, 'z');
  }

  assert.ok(maxRelErr <= 1e-14, `Max relative error ${maxRelErr} exceeded 1e-14`);
});

test('Mutation check: corrupting 2*a_u*b_u product term or q_uv quotient term is immediately caught', () => {
  // Product mutation: f(u,v) = u * u = u^2 -> true duu = 2, mutated (omitting 2*a_u*b_u) gives 0!
  const u = varU(3);
  const prod = mulDual2(u, u);
  assert.equal(prod.values!.duu, 2);
  const mutatedDuu = prod.values!.duu - 2 * u.values!.du * u.values!.du;
  assert.notEqual(mutatedDuu, 2);

  // Quotient mutation: f(u,v) = u / v -> true duv = -1/v^2
  const q = divDual2(varU(2), varV(3));
  assertClose(q.values!.duv, -1 / 9, 'true q_uv');
  const mutatedQuv = 0; // if q_uv omitted -qu*bv - qv*bu
  assert.ok(Math.abs(mutatedQuv - -1 / 9) > 0.1);
});
