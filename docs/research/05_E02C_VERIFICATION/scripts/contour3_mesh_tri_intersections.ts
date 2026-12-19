/**
 * E-02C Independent Verification — Contour 3: Discrete 3D Quotient Mesh + Moller-Trumbore
 *
 * Uses the unmodified `buildQuotientMesh(nu, nv, 'cylinder')` from `src/math/topology.ts`
 * and `evaluateMobiusPosition` from `src/math/mobius.ts` to compute exact non-adjacent
 * triangle-triangle intersections across all 13 overview configurations (96x16) and
 * 3 mesh-refinement configurations (60x12, 120x24, 240x32).
 *
 * Run from repository root:
 *   npx tsx docs/research/05_E02C_VERIFICATION/scripts/contour3_mesh_tri_intersections.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { evaluateMobiusPosition } from '../../../../src/math/mobius';
import { buildQuotientMesh } from '../../../../src/math/topology';
import type { MobiusParams, Point3D } from '../../../../src/types';

function sub(a: Point3D, b: Point3D): Point3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function add(a: Point3D, b: Point3D): Point3D {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function mul(a: Point3D, s: number): Point3D {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function dot(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Point3D, b: Point3D): Point3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function segTriIntersect(
  p0: Point3D,
  p1: Point3D,
  v0: Point3D,
  v1: Point3D,
  v2: Point3D
): Point3D | null {
  const dir = sub(p1, p0);
  const e1 = sub(v1, v0);
  const e2 = sub(v2, v0);
  const h = cross(dir, e2);
  const a = dot(e1, h);
  if (Math.abs(a) < 1e-12) return null;
  const f = 1 / a;
  const s = sub(p0, v0);
  const u = f * dot(s, h);
  if (u < -1e-10 || u > 1 + 1e-10) return null;
  const q = cross(s, e1);
  const v = f * dot(dir, q);
  if (v < -1e-10 || u + v > 1 + 1e-10) return null;
  const t = f * dot(e2, q);
  if (t < -1e-10 || t > 1 + 1e-10) return null;
  return add(p0, mul(dir, t));
}

function triTriIntersectPoint(
  a0: Point3D,
  a1: Point3D,
  a2: Point3D,
  b0: Point3D,
  b1: Point3D,
  b2: Point3D
): Point3D | null {
  const pts: Point3D[] = [];
  const edgesA: Array<[Point3D, Point3D]> = [
    [a0, a1],
    [a1, a2],
    [a2, a0],
  ];
  const edgesB: Array<[Point3D, Point3D]> = [
    [b0, b1],
    [b1, b2],
    [b2, b0],
  ];
  for (const [p0, p1] of edgesA) {
    const hit = segTriIntersect(p0, p1, b0, b1, b2);
    if (hit) pts.push(hit);
  }
  for (const [p0, p1] of edgesB) {
    const hit = segTriIntersect(p0, p1, a0, a1, a2);
    if (hit) pts.push(hit);
  }
  if (pts.length === 0) return null;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
    sz += p.z;
  }
  return { x: sx / pts.length, y: sy / pts.length, z: sz / pts.length };
}

interface MeshRunSpec {
  label: string;
  n: number;
  wr: number;
  phi: number;
  scale: [number, number, number];
  nu: number;
  nv: number;
  axisBandFactor: number;
  zTolFactor: number;
  expectedTriX: number;
}

function runMeshCheck(spec: MeshRunSpec) {
  const R = 2.0;
  const params: MobiusParams = {
    R,
    W: spec.wr * R,
    n: spec.n,
    scaleX: spec.scale[0],
    scaleY: spec.scale[1],
    scaleZ: spec.scale[2],
    twistOffset: spec.phi,
    nu: spec.nu,
    nv: spec.nv,
  };

  const qm = buildQuotientMesh(spec.nu, spec.nv, 'cylinder');
  const stride = spec.nv + 1;
  const canonPos: Point3D[] = new Array(qm.vertexCount);

  for (let c = 0; c < qm.vertexCount; c++) {
    const i = Math.floor(c / stride);
    const j = c % stride;
    const u = (i / spec.nu) * 2 * Math.PI;
    const v = -1 + (j / spec.nv) * 2;
    canonPos[c] = evaluateMobiusPosition(u, v, params);
  }

  const faces = qm.faces;
  const nF = faces.length;
  const bMinX = new Float64Array(nF);
  const bMaxX = new Float64Array(nF);
  const bMinY = new Float64Array(nF);
  const bMaxY = new Float64Array(nF);
  const bMinZ = new Float64Array(nF);
  const bMaxZ = new Float64Array(nF);

  for (let f = 0; f < nF; f++) {
    const [ia, ib, ic] = faces[f];
    const pa = canonPos[ia];
    const pb = canonPos[ib];
    const pc = canonPos[ic];
    bMinX[f] = Math.min(pa.x, pb.x, pc.x) - 1e-9;
    bMaxX[f] = Math.max(pa.x, pb.x, pc.x) + 1e-9;
    bMinY[f] = Math.min(pa.y, pb.y, pc.y) - 1e-9;
    bMaxY[f] = Math.max(pa.y, pb.y, pc.y) + 1e-9;
    bMinZ[f] = Math.min(pa.z, pb.z, pc.z) - 1e-9;
    bMaxZ[f] = Math.max(pa.z, pb.z, pc.z) + 1e-9;
  }

  const m = spec.n / 2;
  const axisBand = spec.axisBandFactor * R;
  const zTol = spec.zTolFactor * R;

  let triX = 0;
  let b1 = 0;
  let b3 = 0;
  let anom = 0;
  let maxB3Radius = 0;
  let maxB3RayDev = 0;

  for (let i = 0; i < nF; i++) {
    const [a0, a1, a2] = faces[i];
    const pa0 = canonPos[a0];
    const pa1 = canonPos[a1];
    const pa2 = canonPos[a2];
    const minXi = bMinX[i];
    const maxXi = bMaxX[i];
    const minYi = bMinY[i];
    const maxYi = bMaxY[i];
    const minZi = bMinZ[i];
    const maxZi = bMaxZ[i];

    for (let j = i + 1; j < nF; j++) {
      if (
        maxXi < bMinX[j] ||
        minXi > bMaxX[j] ||
        maxYi < bMinY[j] ||
        minYi > bMaxY[j] ||
        maxZi < bMinZ[j] ||
        minZi > bMaxZ[j]
      ) {
        continue;
      }
      const [b0, b1v, b2] = faces[j];
      // Exclude triangles sharing any quotient vertex
      if (
        a0 === b0 ||
        a0 === b1v ||
        a0 === b2 ||
        a1 === b0 ||
        a1 === b1v ||
        a1 === b2 ||
        a2 === b0 ||
        a2 === b1v ||
        a2 === b2
      ) {
        continue;
      }

      const hit = triTriIntersectPoint(
        pa0,
        pa1,
        pa2,
        canonPos[b0],
        canonPos[b1v],
        canonPos[b2]
      );
      if (!hit) continue;

      triX++;
      const xIso = hit.x / spec.scale[0];
      const yIso = hit.y / spec.scale[1];
      const zIso = Math.abs(hit.z / spec.scale[2]);
      const rXY = Math.hypot(xIso, yIso);

      if (rXY <= axisBand) {
        b1++;
      } else if (zIso <= zTol) {
        b3++;
        if (rXY > maxB3Radius) maxB3Radius = rXY;
        // Distance to nearest theoretical ray angle u_{1,l}
        let minRayDist = Infinity;
        for (let l = 0; l < m; l++) {
          const ang = (l * Math.PI) / m - spec.phi;
          const perp = Math.abs(-xIso * Math.sin(ang) + yIso * Math.cos(ang));
          if (perp < minRayDist) minRayDist = perp;
        }
        if (minRayDist > maxB3RayDev) maxB3RayDev = minRayDist;
      } else {
        anom++;
      }
    }
  }

  return {
    label: spec.label,
    nu: spec.nu,
    nv: spec.nv,
    expectedTriX: spec.expectedTriX,
    actualTriX: triX,
    exactMatch: triX === spec.expectedTriX,
    b1,
    b3,
    anom,
    maxB3Radius,
    maxB3RayDev,
  };
}

function main() {
  const overviewSpecs: MeshRunSpec[] = [
    { label: 'n=2, W/R=1.95, phi=0, iso', n: 2, wr: 1.95, phi: 0, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 0 },
    { label: 'n=2, W/R=2.00, phi=0, iso', n: 2, wr: 2.0, phi: 0, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 9 },
    { label: 'n=2, W/R=2.00, phi=0.37, iso', n: 2, wr: 2.0, phi: 0.37, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 0 },
    { label: 'n=2, W/R=2.50, phi=0, iso', n: 2, wr: 2.5, phi: 0, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 196 },
    { label: 'n=2, W/R=2.50, phi=0.37, iso', n: 2, wr: 2.5, phi: 0.37, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 176 },
    { label: 'n=2, W/R=4.00, phi=0.37, iso', n: 2, wr: 4.0, phi: 0.37, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 277 },
    { label: 'n=4, W/R=1.95, phi=0.37, iso', n: 4, wr: 1.95, phi: 0.37, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 0 },
    { label: 'n=4, W/R=2.00, phi=0, iso', n: 4, wr: 2.0, phi: 0, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 52 },
    { label: 'n=4, W/R=2.00, phi=0.37, iso', n: 4, wr: 2.0, phi: 0.37, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 0 },
    { label: 'n=4, W/R=2.50, phi=0.37, iso', n: 4, wr: 2.5, phi: 0.37, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 398 },
    { label: 'n=4, W/R=4.50, phi=0.37, aniso', n: 4, wr: 4.5, phi: 0.37, scale: [1.7, 0.6, 2.3], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 728 },
    { label: 'n=6, W/R=2.50, phi=0.37, iso', n: 6, wr: 2.5, phi: 0.37, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 570 },
    { label: 'n=8, W/R=2.50, phi=0.37, iso', n: 8, wr: 2.5, phi: 0.37, scale: [1, 1, 1], nu: 96, nv: 16, axisBandFactor: 0.25, zTolFactor: 0.15, expectedTriX: 876 },
  ];

  const refinementSpecs: MeshRunSpec[] = [
    { label: 'refine 60x12 (n=4, W/R=3.5, phi=0.37)', n: 4, wr: 3.5, phi: 0.37, scale: [1, 1, 1], nu: 60, nv: 12, axisBandFactor: 0.12, zTolFactor: 0.08, expectedTriX: 392 },
    { label: 'refine 120x24 (n=4, W/R=3.5, phi=0.37)', n: 4, wr: 3.5, phi: 0.37, scale: [1, 1, 1], nu: 120, nv: 24, axisBandFactor: 0.08, zTolFactor: 0.08, expectedTriX: 790 },
    { label: 'refine 240x32 (n=4, W/R=3.5, phi=0.37)', n: 4, wr: 3.5, phi: 0.37, scale: [1, 1, 1], nu: 240, nv: 32, axisBandFactor: 0.06, zTolFactor: 0.08, expectedTriX: 1514 },
  ];

  const overview = overviewSpecs.map(runMeshCheck);
  const refinement = refinementSpecs.map(runMeshCheck);
  const all16Match = [...overview, ...refinement].every((r) => r.exactMatch);

  const output = {
    contour: 'Contour 3 — Discrete 3D Quotient Mesh + Moller-Trumbore',
    timestamp: new Date().toISOString(),
    runtime: { node: process.version },
    all16ExactTriXMatch: all16Match,
    overview,
    refinement,
  };

  const outPath = path.resolve(
    process.cwd(),
    'docs/research/05_E02C_VERIFICATION/results/contour3_results.json'
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');

  console.log('=== Contour 3 Summary ===');
  console.log(`All 16/16 exact triX matches: ${all16Match}`);
  for (const r of [...overview, ...refinement]) {
    console.log(
      `  ${r.label.padEnd(40)} triX=${String(r.actualTriX).padStart(4)} (exp ${String(r.expectedTriX).padStart(4)}) B1=${r.b1} B3=${r.b3} ANOM=${r.anom}`
    );
  }
  console.log(`Saved: ${outPath}`);
}

main();
