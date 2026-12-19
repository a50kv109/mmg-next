/**
 * E-02C Independent Verification — Contour 1: Analytical Witnesses in R2.1 Core
 *
 * Directly evaluates the closed-form analytical formulas of Theorems E02B-1,
 * E02B-3, E02B-4, and E02C-1 (E02B-C11) against the unmodified R2.1/Stage-3A
 * parametric functions in `src/math/mobius.ts`.
 *
 * Run from repository root:
 *   npx tsx docs/research/05_E02C_VERIFICATION/scripts/contour1_analytical_witnesses.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  computeLocalMetrics,
  evaluateMobiusPosition,
  getCharacteristicLength,
} from '../../../../src/math/mobius';
import type { MobiusParams, Point3D } from '../../../../src/types';

function makeParams(
  R: number,
  W: number,
  n: number,
  twistOffset: number,
  scale: [number, number, number]
): MobiusParams {
  return {
    R,
    W,
    n,
    scaleX: scale[0],
    scaleY: scale[1],
    scaleZ: scale[2],
    twistOffset,
    nu: 96,
    nv: 16,
  };
}

function norm3(a: Point3D): number {
  return Math.hypot(a.x, a.y, a.z);
}

function sub3(a: Point3D, b: Point3D): Point3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot3(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross3(a: Point3D, b: Point3D): Point3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize3(a: Point3D): Point3D {
  const len = norm3(a);
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function mod2Pi(u: number): number {
  const twoPi = 2 * Math.PI;
  return ((u % twoPi) + twoPi) % twoPi;
}

function main() {
  const R = 2.0;
  const nValues = [2, 4, 6, 8, 10];
  const wrValues = [2.0, 2.01, 2.5, 3.5, 4.0, 4.5, 6.0];
  const phiValues = [0, 0.13, 0.37];
  const scales: Array<{ label: string; vec: [number, number, number] }> = [
    { label: 'iso', vec: [1, 1, 1] },
    { label: 'aniso', vec: [1.7, 0.6, 2.3] },
  ];
  const zFracsFull = [-1, -0.5, 0, 0.5, 1];
  const deltaFracs = [-1, -0.5, -1e-4, 1e-4, 0.5, 1];

  let b1PointCount = 0;
  let b1MaxPosErr = 0;
  let b1NormalPairCount = 0;
  let b1MaxNormalDotErr = 0;
  let b1AnisoNormalPairCount = 0;
  let b1AnisoMaxNormalErr = 0;

  let b3PairCount = 0;
  let b3MaxPosErr = 0;
  let b3MaxZErr = 0;
  let b3IsoCount = 0;
  let b3IsoMaxSinErr = 0;
  let b3IsoMaxDotErr = 0;
  let b3AnisoCount = 0;
  let b3AnisoMaxNormalErr = 0;

  let orthoCount = 0;
  let orthoMaxDotErr = 0;

  // 1. Branch I (Z-axis) and Branch III (z = 0 rays)
  for (const n of nValues) {
    const m = n / 2;
    for (const wr of wrValues) {
      const W = wr * R;
      const w = W / 2;
      const zMaxIso = Math.sqrt(Math.max(0, w * w - R * R));
      const zFracs = wr === 2.0 ? [0] : zFracsFull;

      for (const phi of phiValues) {
        for (const sc of scales) {
          const [sx, sy, sz] = sc.vec;
          const params = makeParams(R, W, n, phi, sc.vec);
          const Lchar = getCharacteristicLength(params);

          // --- Branch I ---
          for (const zf of zFracs) {
            const zIso = zf * zMaxIso;
            const zTarget = sz * zIso;
            const theta0 = Math.atan2(-zIso, R);
            const q0 = -Math.hypot(R, zIso);
            const normals: Point3D[] = [];
            const uList: number[] = [];

            for (let j = 0; j < 2 * m; j++) {
              const u = mod2Pi((theta0 + j * Math.PI) / m - phi);
              const q = (j % 2 === 0 ? 1 : -1) * q0;
              const v = q / w;
              const p = evaluateMobiusPosition(u, v, params);
              const err = norm3(sub3(p, { x: 0, y: 0, z: zTarget })) / Lchar;
              if (err > b1MaxPosErr) b1MaxPosErr = err;
              b1PointCount++;

              const met = computeLocalMetrics(u, v, params);
              normals.push(met.normal);
              uList.push(u);
            }

            const expectedSign = (m + 1) % 2 === 0 ? 1 : -1;
            for (let j = 0; j < m; j++) {
              const n1 = normals[j];
              const n2 = normals[j + m];
              const dotErr = Math.abs(dot3(n1, n2) - expectedSign);
              if (dotErr > b1MaxNormalDotErr) b1MaxNormalDotErr = dotErr;
              b1NormalPairCount++;

              if (sc.label === 'aniso') {
                const u = uList[j];
                const pred = normalize3({
                  x: -Math.sin(u) / sx,
                  y: Math.cos(u) / sy,
                  z: 0,
                });
                const alignErr = Math.abs(Math.abs(dot3(n1, pred)) - 1);
                if (alignErr > b1AnisoMaxNormalErr) b1AnisoMaxNormalErr = alignErr;
                b1AnisoNormalPairCount++;
              }
            }
          }

          // --- Branch III (strictly W/R > 2) ---
          if (wr > 2.0) {
            const dMax = w - R;
            for (let l = 0; l < m; l++) {
              const u1 = mod2Pi((l * Math.PI) / m - phi);
              const u2 = mod2Pi(u1 + Math.PI);
              const signFactor = l % 2 === 0 ? 1 : -1;

              for (const df of deltaFracs) {
                const delta = df * dMax;
                const q1 = -signFactor * (R + delta);
                const q2 = -signFactor * (m % 2 === 0 ? 1 : -1) * (R - delta);
                const v1 = q1 / w;
                const v2 = q2 / w;

                const p1 = evaluateMobiusPosition(u1, v1, params);
                const p2 = evaluateMobiusPosition(u2, v2, params);
                const target: Point3D = {
                  x: -sx * delta * Math.cos(u1),
                  y: -sy * delta * Math.sin(u1),
                  z: 0,
                };
                const err =
                  Math.max(norm3(sub3(p1, p2)), norm3(sub3(p1, target))) / Lchar;
                if (err > b3MaxPosErr) b3MaxPosErr = err;
                const zErr = Math.max(Math.abs(p1.z), Math.abs(p2.z)) / Lchar;
                if (zErr > b3MaxZErr) b3MaxZErr = zErr;
                b3PairCount++;

                const m1 = computeLocalMetrics(u1, v1, params);
                const m2 = computeLocalMetrics(u2, v2, params);

                if (sc.label === 'iso') {
                  const numSin = norm3(cross3(m1.normal, m2.normal));
                  const denom = Math.sqrt(
                    (delta * delta + m * m * (R + delta) * (R + delta)) *
                      (delta * delta + m * m * (R - delta) * (R - delta))
                  );
                  const predSin = (2 * m * delta * delta) / denom;
                  const sinErr = Math.abs(numSin - predSin);
                  if (sinErr > b3IsoMaxSinErr) b3IsoMaxSinErr = sinErr;

                  const signM = (m + 1) % 2 === 0 ? 1 : -1;
                  const predDot =
                    (signM * (delta * delta + m * m * (R * R - delta * delta))) /
                    denom;
                  const dotErr = Math.abs(dot3(m1.normal, m2.normal) - predDot);
                  if (dotErr > b3IsoMaxDotErr) b3IsoMaxDotErr = dotErr;
                  b3IsoCount++;
                } else {
                  const predN1 = normalize3({
                    x: (m * (R + delta) * (-Math.sin(u1))) / sx,
                    y: (m * (R + delta) * Math.cos(u1)) / sy,
                    z: -delta / sz,
                  });
                  const predN2 = normalize3({
                    x: (m * (R - delta) * (-Math.sin(u1))) / sx,
                    y: (m * (R - delta) * Math.cos(u1)) / sy,
                    z: -delta / sz,
                  });
                  const alignErr = Math.max(
                    Math.abs(Math.abs(dot3(m1.normal, predN1)) - 1),
                    Math.abs(Math.abs(dot3(m2.normal, predN2)) - 1)
                  );
                  if (alignErr > b3AnisoMaxNormalErr) {
                    b3AnisoMaxNormalErr = alignErr;
                  }
                  b3AnisoCount++;
                }
              }
            }
          }
        }
      }

      // --- Orthogonal intersection threshold (m >= 2, isotropic) ---
      if (m >= 2) {
        const wrOrtho = 2 * (1 + m / Math.sqrt(m * m - 1));
        if (wr >= wrOrtho) {
          const deltaOrtho = (m * R) / Math.sqrt(m * m - 1);
          for (const phi of phiValues) {
            const params = makeParams(R, W, n, phi, [1, 1, 1]);
            for (let l = 0; l < m; l++) {
              const u1 = mod2Pi((l * Math.PI) / m - phi);
              const u2 = mod2Pi(u1 + Math.PI);
              const signFactor = l % 2 === 0 ? 1 : -1;
              for (const sgn of [-1, 1]) {
                const delta = sgn * deltaOrtho;
                const q1 = -signFactor * (R + delta);
                const q2 = -signFactor * (m % 2 === 0 ? 1 : -1) * (R - delta);
                const m1 = computeLocalMetrics(u1, q1 / w, params);
                const m2 = computeLocalMetrics(u2, q2 / w, params);
                const err = Math.abs(dot3(m1.normal, m2.normal));
                if (err > orthoMaxDotErr) orthoMaxDotErr = err;
                orthoCount++;
              }
            }
          }
        }
      }
    }
  }

  const output = {
    contour: 'Contour 1 — Analytical Witnesses against src/math/mobius.ts',
    timestamp: new Date().toISOString(),
    runtime: {
      node: process.version,
    },
    inputs: {
      R,
      nValues,
      wrValues,
      phiValues,
      scales,
      zFracsFull,
      deltaFracs,
    },
    results: {
      b1PointCount,
      b1MaxPosErr,
      b1NormalPairCount,
      b1MaxNormalDotErr,
      b1AnisoNormalPairCount,
      b1AnisoMaxNormalErr,
      b3PairCount,
      b3MaxPosErr,
      b3MaxZErr,
      b3IsoCount,
      b3IsoMaxSinErr,
      b3IsoMaxDotErr,
      b3AnisoCount,
      b3AnisoMaxNormalErr,
      orthoCount,
      orthoMaxDotErr,
    },
    passCriteria: {
      posErrTol: 1e-13,
      normalErrTol: 1e-14,
      allPassed:
        b1MaxPosErr <= 1e-13 &&
        b1MaxNormalDotErr <= 1e-14 &&
        b1AnisoMaxNormalErr <= 1e-14 &&
        b3MaxPosErr <= 1e-13 &&
        b3MaxZErr <= 1e-13 &&
        b3IsoMaxSinErr <= 1e-14 &&
        b3IsoMaxDotErr <= 1e-14 &&
        b3AnisoMaxNormalErr <= 1e-14 &&
        orthoMaxDotErr <= 1e-14,
    },
  };

  const outPath = path.resolve(
    process.cwd(),
    'docs/research/05_E02C_VERIFICATION/results/contour1_results.json'
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');

  console.log('=== Contour 1 Summary ===');
  console.log(JSON.stringify(output.results, null, 2));
  console.log(`All passed: ${output.passCriteria.allPassed}`);
  console.log(`Saved: ${outPath}`);
}

main();
