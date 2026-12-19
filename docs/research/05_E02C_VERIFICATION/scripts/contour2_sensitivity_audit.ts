/**
 * E-02C Discrepancy & Sensitivity Audit — Contour 2 (4D Blind LM Search)
 *
 * Investigates:
 *  1. Multi-budget convergence curve: maxIter in {30, 60, 100, 150, 250, 500}
 *     and relTol in {1e-10, 1e-12, 1e-13, 1e-14}.
 *  2. Exact fate of all 618 anomalies produced at (60 iter, relTol = 1e-10)
 *     when continued to (250 iter, relTol = 1e-13).
 *  3. Sensitivity of total converged count (~2798 vs ~2831) to LM damping schedule
 *     and initial lambda (explaining the 33-solution discrepancy between runs).
 *  4. Start-order independence (forward 1..600 vs reversed 600..1).
 *  5. Deduplication audit (distinct geometric points at tolerance 1e-4 vs raw hits).
 *
 * Run from repository root:
 *   npx tsx docs/research/05_E02C_VERIFICATION/scripts/contour2_sensitivity_audit.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  evaluateMobiusDerivatives,
  evaluateMobiusPosition,
  getCharacteristicLength,
} from '../../../../src/math/mobius';
import type { MobiusParams } from '../../../../src/types';

function halton(index: number, base: number): number {
  let f = 1;
  let r = 0;
  let i = index;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

function mod2Pi(u: number): number {
  const twoPi = 2 * Math.PI;
  return ((u % twoPi) + twoPi) % twoPi;
}

function distQuotientEven(u1: number, v1: number, u2: number, v2: number): number {
  const duRaw = Math.abs(mod2Pi(u1) - mod2Pi(u2));
  const du = Math.min(duRaw, 2 * Math.PI - duRaw);
  return Math.hypot(du, Math.abs(v1 - v2));
}

function solve4x4(A: number[][], b: number[]): number[] | null {
  const M = A.map((row, idx) => [...row, b[idx]]);
  for (let col = 0; col < 4; col++) {
    let pivot = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < 4; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivot = r;
      }
    }
    if (maxVal < 1e-24) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const diag = M[col][col];
    for (let j = col; j < 5; j++) M[col][j] /= diag;
    for (let r = 0; r < 4; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j < 5; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return [M[0][4], M[1][4], M[2][4], M[3][4]];
}

interface LMOpts {
  maxIter: number;
  tolRes: number;
  lambdaInit: number;
  lambdaDown: number;
  lambdaUp: number;
  useIdentityDamping: boolean;
}

function runLM(
  u1Init: number,
  v1Init: number,
  u2Init: number,
  v2Init: number,
  params: MobiusParams,
  opts: LMOpts
) {
  let u1 = mod2Pi(u1Init);
  let v1 = v1Init;
  let u2 = mod2Pi(u2Init);
  let v2 = v2Init;
  let lambda = opts.lambdaInit;

  const evalF = (a1: number, b1: number, a2: number, b2: number) => {
    const p1 = evaluateMobiusPosition(a1, b1, params);
    const p2 = evaluateMobiusPosition(a2, b2, params);
    const fx = p1.x - p2.x;
    const fy = p1.y - p2.y;
    const fz = p1.z - p2.z;
    return { fx, fy, fz, norm: Math.hypot(fx, fy, fz) };
  };

  let cur = evalF(u1, v1, u2, v2);
  let itersUsed = 0;

  for (let iter = 0; iter < opts.maxIter; iter++) {
    itersUsed = iter;
    if (cur.norm <= opts.tolRes) {
      return { converged: true, u1, v1, u2, v2, res: cur.norm, itersUsed };
    }
    const d1 = evaluateMobiusDerivatives(u1, v1, params);
    const d2 = evaluateMobiusDerivatives(u2, v2, params);
    const J = [
      [d1.ru.x, d1.rv.x, -d2.ru.x, -d2.rv.x],
      [d1.ru.y, d1.rv.y, -d2.ru.y, -d2.rv.y],
      [d1.ru.z, d1.rv.z, -d2.ru.z, -d2.rv.z],
    ];
    const f = [cur.fx, cur.fy, cur.fz];
    const JTJ = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    const g = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 3; k++) g[i] -= J[k][i] * f[k];
      for (let j = 0; j < 4; j++) {
        let s = 0;
        for (let k = 0; k < 3; k++) s += J[k][i] * J[k][j];
        JTJ[i][j] = s;
      }
      JTJ[i][i] += opts.useIdentityDamping
        ? lambda
        : lambda * (JTJ[i][i] + 1e-6);
    }

    const step = solve4x4(JTJ, g);
    if (!step) {
      lambda *= 10;
      if (lambda > 1e12) break;
      continue;
    }

    const nu1 = mod2Pi(u1 + step[0]);
    const nv1 = Math.max(-1, Math.min(1, v1 + step[1]));
    const nu2 = mod2Pi(u2 + step[2]);
    const nv2 = Math.max(-1, Math.min(1, v2 + step[3]));
    const cand = evalF(nu1, nv1, nu2, nv2);
    if (cand.norm < cur.norm) {
      u1 = nu1;
      v1 = nv1;
      u2 = nu2;
      v2 = nv2;
      cur = cand;
      lambda = Math.max(1e-12, lambda * opts.lambdaDown);
    } else {
      lambda *= opts.lambdaUp;
      if (lambda > 1e12) break;
    }
  }
  return {
    converged: cur.norm <= opts.tolRes,
    u1,
    v1,
    u2,
    v2,
    res: cur.norm,
    itersUsed: opts.maxIter,
  };
}

interface ConfigSpec {
  label: string;
  n: number;
  wr: number;
  phi: number;
  scale: [number, number, number];
}

const CONFIGS: ConfigSpec[] = [
  { label: 'n=2, W/R=1.99, phi=0.37, iso', n: 2, wr: 1.99, phi: 0.37, scale: [1, 1, 1] },
  { label: 'n=2, W/R=2.50, phi=0.37, iso', n: 2, wr: 2.5, phi: 0.37, scale: [1, 1, 1] },
  { label: 'n=2, W/R=5.00, phi=0.37, iso', n: 2, wr: 5.0, phi: 0.37, scale: [1, 1, 1] },
  { label: 'n=4, W/R=1.99, phi=0.37, iso', n: 4, wr: 1.99, phi: 0.37, scale: [1, 1, 1] },
  { label: 'n=4, W/R=2.50, phi=0.37, iso', n: 4, wr: 2.5, phi: 0.37, scale: [1, 1, 1] },
  { label: 'n=4, W/R=4.00, phi=0.37, iso', n: 4, wr: 4.0, phi: 0.37, scale: [1, 1, 1] },
  { label: 'n=4, W/R=5.00, phi=0.37, aniso', n: 4, wr: 5.0, phi: 0.37, scale: [1.7, 0.6, 2.3] },
  { label: 'n=6, W/R=2.50, phi=0.13, iso', n: 6, wr: 2.5, phi: 0.13, scale: [1, 1, 1] },
  { label: 'n=6, W/R=5.00, phi=0.37, iso', n: 6, wr: 5.0, phi: 0.37, scale: [1, 1, 1] },
  { label: 'n=8, W/R=2.50, phi=0.37, iso', n: 8, wr: 2.5, phi: 0.37, scale: [1, 1, 1] },
  { label: 'n=8, W/R=5.00, phi=0.37, iso', n: 8, wr: 5.0, phi: 0.37, scale: [1, 1, 1] },
];

function classifyHit(
  u1: number,
  v1: number,
  params: MobiusParams,
  cfg: ConfigSpec,
  geomTolFactor = 1e-5
): { kind: 'B1' | 'B3' | 'ANOM'; rXY: number; zIso: number; rayIdx: number } {
  const R = params.R;
  const m = cfg.n / 2;
  const p = evaluateMobiusPosition(u1, v1, params);
  const rXY = Math.hypot(p.x / params.scaleX, p.y / params.scaleY);
  const zIso = Math.abs(p.z / params.scaleZ);
  if (rXY < geomTolFactor * R) return { kind: 'B1', rXY, zIso, rayIdx: -1 };
  if (zIso < geomTolFactor * R) {
    const angle = mod2Pi(Math.atan2(p.y / params.scaleY, p.x / params.scaleX));
    let bestRay = -1;
    let bestDist = Infinity;
    for (let l = 0; l < m; l++) {
      const rayAngle = mod2Pi((l * Math.PI) / m - cfg.phi);
      const diff = Math.min(
        Math.abs(angle - rayAngle),
        Math.abs(angle - mod2Pi(rayAngle + Math.PI)),
        2 * Math.PI - Math.abs(angle - rayAngle),
        2 * Math.PI - Math.abs(angle - mod2Pi(rayAngle + Math.PI))
      );
      if (diff < bestDist) {
        bestDist = diff;
        bestRay = l;
      }
    }
    if (bestDist < 1e-4) return { kind: 'B3', rXY, zIso, rayIdx: bestRay };
  }
  return { kind: 'ANOM', rXY, zIso, rayIdx: -1 };
}

function runSweep(
  maxIter: number,
  relTol: number,
  damping: { lambdaInit: number; lambdaDown: number; lambdaUp: number; useIdentityDamping: boolean },
  reverseOrder = false,
  geomTolFactor = 1e-5
) {
  const R = 2.0;
  const startsPerConfig = 600;
  let totalConverged = 0;
  let totalB1 = 0;
  let totalB3 = 0;
  let totalAnom = 0;
  let allRaysCovered = true;
  let distinct3DPoints = 0;
  let maxAnomRxy = 0;

  for (const cfg of CONFIGS) {
    const params: MobiusParams = {
      R,
      W: cfg.wr * R,
      n: cfg.n,
      scaleX: cfg.scale[0],
      scaleY: cfg.scale[1],
      scaleZ: cfg.scale[2],
      twistOffset: cfg.phi,
      nu: 96,
      nv: 16,
    };
    const Lchar = getCharacteristicLength(params);
    const opts: LMOpts = { maxIter, tolRes: relTol * Lchar, ...damping };
    const m = cfg.n / 2;
    const rays = new Set<number>();
    const buckets = new Set<string>();

    const indices = Array.from({ length: startsPerConfig }, (_, i) => i + 1);
    if (reverseOrder) indices.reverse();

    for (const s of indices) {
      const sol = runLM(
        halton(s, 2) * 2 * Math.PI,
        halton(s, 3) * 2 - 1,
        halton(s, 5) * 2 * Math.PI,
        halton(s, 7) * 2 - 1,
        params,
        opts
      );
      if (!sol.converged) continue;
      if (distQuotientEven(sol.u1, sol.v1, sol.u2, sol.v2) <= 1e-2) continue;

      totalConverged++;
      const c = classifyHit(sol.u1, sol.v1, params, cfg, geomTolFactor);
      if (c.kind === 'B1') totalB1++;
      else if (c.kind === 'B3') {
        totalB3++;
        rays.add(c.rayIdx);
      } else {
        totalAnom++;
        if (c.rXY > maxAnomRxy) maxAnomRxy = c.rXY;
      }

      const p = evaluateMobiusPosition(sol.u1, sol.v1, params);
      const qKey = `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;
      buckets.add(qKey);
    }

    if (cfg.wr > 2.0 && rays.size !== m) allRaysCovered = false;
    distinct3DPoints += buckets.size;
  }

  return {
    maxIter,
    relTol,
    geomTolFactor,
    reverseOrder,
    totalConverged,
    totalB1,
    totalB3,
    totalAnom,
    allRaysCovered,
    distinct3DPoints,
    maxAnomRxy,
  };
}

function trace618Anomalies() {
  const R = 2.0;
  const baseDamping = { lambdaInit: 1e-3, lambdaDown: 0.3, lambdaUp: 5, useIdentityDamping: false };
  let tracedTotal = 0;
  let collapsedToB1 = 0;
  let collapsedToB3 = 0;
  let remainedAnom = 0;
  let failedToConvergeTight = 0;
  let maxInitialRxy = 0;
  let maxFinalRxyB1 = 0;

  for (const cfg of CONFIGS) {
    const params: MobiusParams = {
      R,
      W: cfg.wr * R,
      n: cfg.n,
      scaleX: cfg.scale[0],
      scaleY: cfg.scale[1],
      scaleZ: cfg.scale[2],
      twistOffset: cfg.phi,
      nu: 96,
      nv: 16,
    };
    const Lchar = getCharacteristicLength(params);

    for (let s = 1; s <= 600; s++) {
      const u1Init = halton(s, 2) * 2 * Math.PI;
      const v1Init = halton(s, 3) * 2 - 1;
      const u2Init = halton(s, 5) * 2 * Math.PI;
      const v2Init = halton(s, 7) * 2 - 1;

      const low = runLM(u1Init, v1Init, u2Init, v2Init, params, {
        maxIter: 60,
        tolRes: 1e-10 * Lchar,
        ...baseDamping,
      });
      if (!low.converged) continue;
      if (distQuotientEven(low.u1, low.v1, low.u2, low.v2) <= 1e-2) continue;

      const cLow = classifyHit(low.u1, low.v1, params, cfg, 1e-5);
      if (cLow.kind !== 'ANOM') continue;

      tracedTotal++;
      if (cLow.rXY > maxInitialRxy) maxInitialRxy = cLow.rXY;

      // Continue from the exact low-budget stopping point to high-precision criteria
      const high = runLM(low.u1, low.v1, low.u2, low.v2, params, {
        maxIter: 250,
        tolRes: 1e-13 * Lchar,
        ...baseDamping,
      });
      if (!high.converged) {
        failedToConvergeTight++;
        continue;
      }
      const cHigh = classifyHit(high.u1, high.v1, params, cfg, 1e-5);
      if (cHigh.kind === 'B1') {
        collapsedToB1++;
        if (cHigh.rXY > maxFinalRxyB1) maxFinalRxyB1 = cHigh.rXY;
      } else if (cHigh.kind === 'B3') {
        collapsedToB3++;
      } else {
        remainedAnom++;
      }
    }
  }

  return {
    tracedTotal,
    collapsedToB1,
    collapsedToB3,
    remainedAnom,
    failedToConvergeTight,
    maxInitialRxy,
    maxFinalRxyB1,
  };
}

function main() {
  const baseDamping = { lambdaInit: 1e-3, lambdaDown: 0.3, lambdaUp: 5, useIdentityDamping: false };

  const budgetSweep = [
    runSweep(30, 1e-10, baseDamping),
    runSweep(60, 1e-10, baseDamping),
    runSweep(60, 1e-12, baseDamping),
    runSweep(60, 1e-13, baseDamping),
    runSweep(100, 1e-13, baseDamping),
    runSweep(150, 1e-13, baseDamping),
    runSweep(250, 1e-13, baseDamping),
    runSweep(500, 1e-13, baseDamping),
    runSweep(250, 1e-14, baseDamping),
    // Same (60 it / 1e-10) with relaxed geometric classification threshold 1e-3 * R
    runSweep(60, 1e-10, baseDamping, false, 1e-3),
  ];

  const dampingSensitivity = [
    { name: 'default (Marquardt 0.3 / 5, lam0=1e-3)', ...runSweep(250, 1e-13, baseDamping) },
    {
      name: 'conservative (Marquardt 0.5 / 2, lam0=1e-3)',
      ...runSweep(250, 1e-13, { lambdaInit: 1e-3, lambdaDown: 0.5, lambdaUp: 2, useIdentityDamping: false }),
    },
    {
      name: 'identity-damping (Levenberg 0.3 / 5, lam0=1e-3)',
      ...runSweep(250, 1e-13, { lambdaInit: 1e-3, lambdaDown: 0.3, lambdaUp: 5, useIdentityDamping: true }),
    },
    {
      name: 'identity-damping (Levenberg 0.5 / 3, lam0=1e-2)',
      ...runSweep(250, 1e-13, { lambdaInit: 1e-2, lambdaDown: 0.5, lambdaUp: 3, useIdentityDamping: true }),
    },
  ];

  const orderCheckForward = runSweep(250, 1e-13, baseDamping, false);
  const orderCheckReverse = runSweep(250, 1e-13, baseDamping, true);
  const anomalyTrace = trace618Anomalies();

  const output = {
    audit: 'Contour 2 — Discrepancy, Multi-Budget Sensitivity, Damping, Order & Deduplication Audit',
    timestamp: new Date().toISOString(),
    runtime: { node: process.version },
    budgetSweep,
    dampingSensitivity,
    orderIndependence: {
      forward: orderCheckForward,
      reverse: orderCheckReverse,
      exactMatch:
        orderCheckForward.totalConverged === orderCheckReverse.totalConverged &&
        orderCheckForward.totalB1 === orderCheckReverse.totalB1 &&
        orderCheckForward.totalB3 === orderCheckReverse.totalB3 &&
        orderCheckForward.totalAnom === orderCheckReverse.totalAnom,
    },
    anomalyTrace618: anomalyTrace,
  };

  const outPath = path.resolve(
    process.cwd(),
    'docs/research/05_E02C_VERIFICATION/results/contour2_sensitivity_audit.json'
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');

  console.log('=== Budget Sweep ===');
  for (const r of budgetSweep) {
    console.log(
      `iter=${String(r.maxIter).padStart(3)} relTol=${r.relTol.toExponential(0)} geomTol=${r.geomTolFactor.toExponential(0)} -> conv=${r.totalConverged} B1=${r.totalB1} B3=${r.totalB3} ANOM=${r.totalAnom} maxAnomRxy=${r.maxAnomRxy.toExponential(2)} distinct3D=${r.distinct3DPoints}`
    );
  }
  console.log('=== Damping Sensitivity ===');
  for (const r of dampingSensitivity) {
    console.log(
      `${r.name.padEnd(50)} -> conv=${r.totalConverged} B1=${r.totalB1} B3=${r.totalB3} ANOM=${r.totalAnom} allRays=${r.allRaysCovered}`
    );
  }
  console.log('=== Order Independence ===', output.orderIndependence.exactMatch);
  console.log('=== Trace of 618 low-budget anomalies ===', anomalyTrace);
  console.log(`Saved: ${outPath}`);
}

main();
