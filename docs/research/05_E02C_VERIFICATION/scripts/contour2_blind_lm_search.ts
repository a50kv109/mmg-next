/**
 * E-02C Independent Verification — Contour 2: Blind 4D Multi-Start LM Search
 *
 * Attempts to falsify Theorem E02B-2 by searching for ANY non-trivial solution
 * r(u1, v1) = r(u2, v2) outside the Z-axis (Branch I) and z = 0 rays (Branch III)
 * across 11 configurations x 600 quasi-random Halton starts = 6,600 runs.
 * Also runs a sensitivity pass (60 iter / 1e-10 vs 250 iter / 1e-13) demonstrating
 * the 3rd-order contact valley at (0,0,0) proven in E02B-C11.
 *
 * Run from repository root:
 *   npx tsx docs/research/05_E02C_VERIFICATION/scripts/contour2_blind_lm_search.ts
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

function distQuotientEven(
  u1: number,
  v1: number,
  u2: number,
  v2: number
): number {
  const duRaw = Math.abs(mod2Pi(u1) - mod2Pi(u2));
  const du = Math.min(duRaw, 2 * Math.PI - duRaw);
  const dv = Math.abs(v1 - v2);
  return Math.hypot(du, dv);
}

/**
 * Solves 4x4 linear system A x = b via Gaussian elimination with partial pivoting.
 */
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

interface LMRunResult {
  converged: boolean;
  u1: number;
  v1: number;
  u2: number;
  v2: number;
  res: number;
}

function runLM(
  u1Init: number,
  v1Init: number,
  u2Init: number,
  v2Init: number,
  params: MobiusParams,
  maxIter: number,
  tolRes: number
): LMRunResult {
  let u1 = mod2Pi(u1Init);
  let v1 = v1Init;
  let u2 = mod2Pi(u2Init);
  let v2 = v2Init;
  let lambda = 1e-3;

  const evalF = (a1: number, b1: number, a2: number, b2: number) => {
    const p1 = evaluateMobiusPosition(a1, b1, params);
    const p2 = evaluateMobiusPosition(a2, b2, params);
    const fx = p1.x - p2.x;
    const fy = p1.y - p2.y;
    const fz = p1.z - p2.z;
    return { fx, fy, fz, norm: Math.hypot(fx, fy, fz) };
  };

  let cur = evalF(u1, v1, u2, v2);

  for (let iter = 0; iter < maxIter; iter++) {
    if (cur.norm <= tolRes) {
      return { converged: true, u1, v1, u2, v2, res: cur.norm };
    }
    const d1 = evaluateMobiusDerivatives(u1, v1, params);
    const d2 = evaluateMobiusDerivatives(u2, v2, params);

    // 3x4 Jacobian J = [r1_u, r1_v, -r2_u, -r2_v]
    const J = [
      [d1.ru.x, d1.rv.x, -d2.ru.x, -d2.rv.x],
      [d1.ru.y, d1.rv.y, -d2.ru.y, -d2.rv.y],
      [d1.ru.z, d1.rv.z, -d2.ru.z, -d2.rv.z],
    ];
    const f = [cur.fx, cur.fy, cur.fz];

    const JTJ: number[][] = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    const g = [0, 0, 0, 0];

    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 3; k++) {
        g[i] -= J[k][i] * f[k];
      }
      for (let j = 0; j < 4; j++) {
        let s = 0;
        for (let k = 0; k < 3; k++) s += J[k][i] * J[k][j];
        JTJ[i][j] = s;
      }
      JTJ[i][i] += lambda * (JTJ[i][i] + 1e-6);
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
      lambda = Math.max(1e-12, lambda * 0.3);
    } else {
      lambda *= 5;
      if (lambda > 1e12) break;
    }
  }

  return {
    converged: cur.norm <= tolRes,
    u1,
    v1,
    u2,
    v2,
    res: cur.norm,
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

function executeSweep(maxIter: number, relTol: number, startsPerConfig: number) {
  const R = 2.0;
  const rows = [];
  let totalConverged = 0;
  let totalB1 = 0;
  let totalB3 = 0;
  let totalAnom = 0;
  let globalMaxRes = 0;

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
    const tolRes = relTol * Lchar;
    const m = cfg.n / 2;

    let converged = 0;
    let b1 = 0;
    let b3 = 0;
    let anom = 0;
    let maxRes = 0;
    const raysFound = new Set<number>();
    const anomalies: Array<{ rXY: number; z: number; res: number }> = [];

    for (let s = 1; s <= startsPerConfig; s++) {
      const u1Init = halton(s, 2) * 2 * Math.PI;
      const v1Init = halton(s, 3) * 2 - 1;
      const u2Init = halton(s, 5) * 2 * Math.PI;
      const v2Init = halton(s, 7) * 2 - 1;

      const sol = runLM(u1Init, v1Init, u2Init, v2Init, params, maxIter, tolRes);
      if (!sol.converged) continue;
      if (distQuotientEven(sol.u1, sol.v1, sol.u2, sol.v2) <= 1e-2) continue;

      converged++;
      if (sol.res > maxRes) maxRes = sol.res;
      if (sol.res > globalMaxRes) globalMaxRes = sol.res;

      const p = evaluateMobiusPosition(sol.u1, sol.v1, params);
      const rXY = Math.hypot(p.x / params.scaleX, p.y / params.scaleY);
      const zIso = Math.abs(p.z / params.scaleZ);

      if (rXY < 1e-5 * R) {
        b1++;
      } else if (zIso < 1e-5 * R) {
        b3++;
        // Identify ray index l in {0..m-1}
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
        if (bestDist < 1e-4) {
          raysFound.add(bestRay);
        } else {
          anom++;
          anomalies.push({ rXY, z: zIso, res: sol.res });
        }
      } else {
        anom++;
        anomalies.push({ rXY, z: zIso, res: sol.res });
      }
    }

    totalConverged += converged;
    totalB1 += b1;
    totalB3 += b3;
    totalAnom += anom;

    rows.push({
      label: cfg.label,
      starts: startsPerConfig,
      converged,
      b1,
      b3,
      raysFound: `${raysFound.size}/${m}`,
      anom,
      maxRes,
      sampleAnomalies: anomalies.slice(0, 5),
    });
  }

  return {
    maxIter,
    relTol,
    totalStarts: CONFIGS.length * startsPerConfig,
    totalConverged,
    totalB1,
    totalB3,
    totalAnom,
    globalMaxRes,
    rows,
  };
}

function main() {
  const highPrecision = executeSweep(250, 1e-13, 600);
  const lowBudgetSensitivity = executeSweep(60, 1e-10, 600);

  const output = {
    contour: 'Contour 2 — Blind 4D Multi-Start LM Search (Halton bases 2,3,5,7)',
    timestamp: new Date().toISOString(),
    runtime: { node: process.version },
    highPrecision,
    lowBudgetSensitivity,
  };

  const outPath = path.resolve(
    process.cwd(),
    'docs/research/05_E02C_VERIFICATION/results/contour2_results.json'
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');

  console.log('=== Contour 2 Summary (250 it / 1e-13) ===');
  console.log({
    totalStarts: highPrecision.totalStarts,
    totalConverged: highPrecision.totalConverged,
    totalB1: highPrecision.totalB1,
    totalB3: highPrecision.totalB3,
    totalAnom: highPrecision.totalAnom,
    globalMaxRes: highPrecision.globalMaxRes,
  });
  console.log('=== Sensitivity Pass (60 it / 1e-10) ===');
  console.log({
    totalAnom: lowBudgetSensitivity.totalAnom,
  });
  console.log(`Saved: ${outPath}`);
}

main();
