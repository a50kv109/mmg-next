import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addIntervalDual1,
  constIntervalDual1,
  cosIntervalDual1,
  divIntervalDual1,
  makeInterval,
  makeVec3IntervalDual1Result,
  mulIntervalDual1,
  negIntervalDual1,
  pointInterval,
  sinIntervalDual1,
  sqrIntervalDual1,
  sqrtIntervalDual1,
  subIntervalDual1,
  TRIG_CERTIFIED_RANGE_LIMIT,
  varUIntervalDual1,
  varVIntervalDual1,
} from './index.js';

function assertInside(iv: { readonly lo: number; readonly hi: number } | null, exact: number, label: string): void {
  assert.ok(iv !== null, `${label}: interval is null`);
  assert.ok(
    iv.lo <= exact && exact <= iv.hi,
    `${label}: exact=${exact} not in [${iv.lo}, ${iv.hi}]`
  );
}

test('IntervalDual1 encloses value and exact partial derivatives (du, dv) on Torus formula over finite boxes', () => {
  const R = 1.5;
  const r = 0.8;
  const uLo = 0.4;
  const uHi = 0.65;
  const vLo = 1.1;
  const vHi = 1.35;

  const uD = varUIntervalDual1(makeInterval(uLo, uHi));
  const vD = varVIntervalDual1(makeInterval(vLo, vHi));
  const RD = constIntervalDual1(R);
  const rD = constIntervalDual1(r);

  const rho = addIntervalDual1(RD, mulIntervalDual1(rD, cosIntervalDual1(vD)));
  const x = mulIntervalDual1(rho, cosIntervalDual1(uD));
  const y = mulIntervalDual1(rho, sinIntervalDual1(uD));
  const z = mulIntervalDual1(rD, sinIntervalDual1(vD));
  const vec = makeVec3IntervalDual1Result(x, y, z);

  assert.equal(vec.ok, true);
  assert.equal(vec.status, 'OK');
  assert.equal(vec.certification, 'CERTIFIED');

  // Verify 5x5 grid of sample points strictly inside [uLo, uHi] x [vLo, vHi]
  for (let i = 0; i <= 4; i++) {
    const u = uLo + ((uHi - uLo) * i) / 4;
    for (let j = 0; j <= 4; j++) {
      const v = vLo + ((vHi - vLo) * j) / 4;
      const rhoPt = R + r * Math.cos(v);

      // Position
      assertInside(vec.x.val.interval, rhoPt * Math.cos(u), `x(${u},${v})`);
      assertInside(vec.y.val.interval, rhoPt * Math.sin(u), `y(${u},${v})`);
      assertInside(vec.z.val.interval, r * Math.sin(v), `z(${u},${v})`);

      // dF/du
      assertInside(vec.x.du.interval, -rhoPt * Math.sin(u), `xu(${u},${v})`);
      assertInside(vec.y.du.interval, rhoPt * Math.cos(u), `yu(${u},${v})`);
      assertInside(vec.z.du.interval, 0, `zu(${u},${v})`);

      // dF/dv
      assertInside(vec.x.dv.interval, -r * Math.sin(v) * Math.cos(u), `xv(${u},${v})`);
      assertInside(vec.y.dv.interval, -r * Math.sin(v) * Math.sin(u), `yv(${u},${v})`);
      assertInside(vec.z.dv.interval, r * Math.cos(v), `zv(${u},${v})`);
    }
  }
});

test('IntervalDual1 arithmetic ops (sub, neg, sqr, div, sqrt) match exact chain rule', () => {
  // f(u, v) = sqrt((u^2 + 2) / (3 - v)) - (u * v)
  const u0 = 1.25;
  const v0 = 0.5;
  const uD = varUIntervalDual1(pointInterval(u0));
  const vD = varVIntervalDual1(pointInterval(v0));

  const num = addIntervalDual1(sqrIntervalDual1(uD), constIntervalDual1(2));
  const den = subIntervalDual1(constIntervalDual1(3), vD);
  const q = divIntervalDual1(num, den);
  const s = sqrtIntervalDual1(q);
  const prod = mulIntervalDual1(uD, vD);
  const f = addIntervalDual1(s, negIntervalDual1(prod));

  assert.equal(f.certification, 'CERTIFIED');
  assert.equal(f.val.status, 'VALID');
  assert.equal(f.du.status, 'VALID');
  assert.equal(f.dv.status, 'VALID');

  const exactQ = (u0 * u0 + 2) / (3 - v0);
  const exactS = Math.sqrt(exactQ);
  const exactVal = exactS - u0 * v0;
  const exactDu = (u0 / (3 - v0)) / exactS - v0;
  const exactDv = (exactQ / (2 * (3 - v0) * exactS)) - u0;

  assertInside(f.val.interval, exactVal, 'f.val');
  assertInside(f.du.interval, exactDu, 'f.du');
  assertInside(f.dv.interval, exactDv, 'f.dv');
});

test('IntervalDual1 safely propagates RANGE_REDUCTION_EXCEEDED and ZERO_IN_DIVISOR without false certification', () => {
  const huge = varUIntervalDual1(pointInterval(TRIG_CERTIFIED_RANGE_LIMIT + 10));
  const sHuge = sinIntervalDual1(huge);
  assert.ok(sHuge.flags.includes('RANGE_REDUCTION_EXCEEDED'));
  assert.deepEqual(sHuge.val.interval, { lo: -1, hi: 1 });
  assert.ok(sHuge.du.interval !== null);
  assert.ok(sHuge.du.interval.lo <= -1 && sHuge.du.interval.hi >= 1);

  const zeroCross = varUIntervalDual1(makeInterval(-0.5, 0.5));
  const badSqrt = sqrtIntervalDual1(zeroCross);
  assert.ok(badSqrt.flags.includes('ZERO_IN_DIVISOR') || badSqrt.flags.includes('PARTIAL_DOMAIN_CLIPPED'));
  assert.notEqual(badSqrt.du.status, 'VALID');
});

test('AUD-07 guard: intervalDual1.ts contains zero native Math.sin or Math.cos calls', () => {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const src = fs.readFileSync(path.join(dir, 'intervalDual1.ts'), 'utf8');
  assert.equal(/\bMath\.(sin|cos|tan)\s*\(/.test(src), false, 'intervalDual1.ts must never call native Math.sin/cos/tan');
});
