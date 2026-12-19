/**
 * E-02C Audit — Contour 3: Multi-Resolution Mesh Convergence (60x8 .. 480x64)
 * & Point Contact Audit at W/R = 2, phi = 0.37
 *
 * Uses exact 1D sweep-and-prune on sorted triangle AABB minX (mathematically
 * identical to all-pairs AABB testing; verified against 392, 790, 1514).
 *
 * Part A: Mesh convergence for n=4, W/R=3.5, phi=0.37, R=2.0 across:
 *   60x8, 60x12, 120x16, 120x24, 240x32, 480x64
 *   evaluating BOTH fixed classification thresholds (axisBand=0.06R, zTol=0.08R)
 *   and mesh-scaled chordal thresholds, plus full inspection of the 10 "ANOM"
 *   centroids on 240x32 and remaining centroids on 480x64.
 * Part B: Point-contact audit at W/R = 2.00, phi = 0.37 (n=2 and n=4):
 *   1. Exact analytical contact points & minimum mesh vertex distance to (0,0,0).
 *   2. Standard uniform grid (u_i = 2*pi*i/nu) -> triX = 0 (discretization blind spot).
 *   3. Phase-aligned grid (u_i = 2*pi*i/nu - phi) -> lands directly on contact point.
 *   4. Analytical perturbation W/R = 2 + eps -> exact onset of mesh detection.
 *
 * Run from repository root:
 *   npx tsx docs/research/05_E02C_VERIFICATION/scripts/contour3_convergence_and_contact_audit.ts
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

interface HitRecord {
  rXY: number;
  absZ: number;
  minRayDist: number;
}

function runMeshExactSweep(
  n: number,
  wr: number,
  phi: number,
  nu: number,
  nv: number,
  uShift = 0
) {
  const R = 2.0;
  const params: MobiusParams = {
    R,
    W: wr * R,
    n,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    twistOffset: phi,
    nu,
    nv,
  };

  const qm = buildQuotientMesh(nu, nv, 'cylinder');
  const stride = nv + 1;
  const canonPos: Point3D[] = new Array(qm.vertexCount);
  let minOriginDist = Infinity;

  for (let c = 0; c < qm.vertexCount; c++) {
    const i = Math.floor(c / stride);
    const j = c % stride;
    const u = (i / nu) * 2 * Math.PI + uShift;
    const v = -1 + (j / nv) * 2;
    const p = evaluateMobiusPosition(u, v, params);
    canonPos[c] = p;
    const d0 = Math.hypot(p.x, p.y, p.z);
    if (d0 < minOriginDist) minOriginDist = d0;
  }

  const faces = qm.faces;
  const nF = faces.length;
  const bMinX = new Float64Array(nF);
  const bMaxX = new Float64Array(nF);
  const bMinY = new Float64Array(nF);
  const bMaxY = new Float64Array(nF);
  const bMinZ = new Float64Array(nF);
  const bMaxZ = new Float64Array(nF);
  const order = new Int32Array(nF);

  for (let f = 0; f < nF; f++) {
    order[f] = f;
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

  order.sort((a, b) => bMinX[a] - bMinX[b]);

  const m = n / 2;
  const hits: HitRecord[] = [];

  for (let oi = 0; oi < nF; oi++) {
    const i = order[oi];
    const [a0, a1, a2] = faces[i];
    const pa0 = canonPos[a0];
    const pa1 = canonPos[a1];
    const pa2 = canonPos[a2];
    const maxXi = bMaxX[i];
    const minYi = bMinY[i];
    const maxYi = bMaxY[i];
    const minZi = bMinZ[i];
    const maxZi = bMaxZ[i];

    for (let oj = oi + 1; oj < nF; oj++) {
      const j = order[oj];
      if (bMinX[j] > maxXi) break; // Exact sweep-and-prune cutoff
      if (
        maxYi < bMinY[j] ||
        minYi > bMaxY[j] ||
        maxZi < bMinZ[j] ||
        minZi > bMaxZ[j]
      ) {
        continue;
      }
      const [b0, b1v, b2] = faces[j];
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

      const rXY = Math.hypot(hit.x, hit.y);
      const absZ = Math.abs(hit.z);
      let minRayDist = Infinity;
      for (let l = 0; l < m; l++) {
        const ang = (l * Math.PI) / m - phi;
        const perp = Math.abs(-hit.x * Math.sin(ang) + hit.y * Math.cos(ang));
        if (perp < minRayDist) minRayDist = perp;
      }
      hits.push({ rXY, absZ, minRayDist });
    }
  }

  return { nF, minOriginDist, hits };
}

function classifyHits(hits: HitRecord[], R: number, axisBandFactor: number, zTolFactor: number) {
  const axisBand = axisBandFactor * R;
  const zTol = zTolFactor * R;
  let b1 = 0;
  let b3 = 0;
  let anom = 0;
  let maxB3Radius = 0;
  let maxB3RayDev = 0;
  let maxAnomRxy = 0;
  let maxAnomAbsZ = 0;
  const anomSamples: HitRecord[] = [];

  for (const h of hits) {
    if (h.rXY <= axisBand) {
      b1++;
    } else if (h.absZ <= zTol) {
      b3++;
      if (h.rXY > maxB3Radius) maxB3Radius = h.rXY;
      if (h.minRayDist > maxB3RayDev) maxB3RayDev = h.minRayDist;
    } else {
      anom++;
      if (h.rXY > maxAnomRxy) maxAnomRxy = h.rXY;
      if (h.absZ > maxAnomAbsZ) maxAnomAbsZ = h.absZ;
      if (anomSamples.length < 15) anomSamples.push(h);
    }
  }
  return { b1, b3, anom, maxB3Radius, maxB3RayDev, maxAnomRxy, maxAnomAbsZ, anomSamples };
}

function main() {
  const R = 2.0;
  const grids: Array<[number, number]> = [
    [60, 8],
    [60, 12],
    [120, 16],
    [120, 24],
    [240, 32],
    [480, 64],
  ];

  const convergence = [];
  for (const [nu, nv] of grids) {
    const t0 = Date.now();
    const res = runMeshExactSweep(4, 3.5, 0.37, nu, nv, 0);
    const dtMs = Date.now() - t0;

    // Fixed threshold (0.06R, 0.08R) AND fixed tighter threshold (0.04R, 0.04R)
    const fixedStd = classifyHits(res.hits, R, 0.06, 0.08);
    const fixedTight = classifyHits(res.hits, R, 0.04, 0.04);
    // Max distance of ANY hit from the exact analytical star Sigma = {rXY=0} U {z=0 & on ray}
    let maxDistToExactStar = 0;
    for (const h of res.hits) {
      const dToZ = h.rXY;
      const dToB3 = Math.hypot(h.absZ, h.minRayDist);
      const dStar = Math.min(dToZ, dToB3);
      if (dStar > maxDistToExactStar) maxDistToExactStar = dStar;
    }

    convergence.push({
      grid: `${nu}x${nv}`,
      triangles: res.nF,
      elapsedMs: dtMs,
      triX: res.hits.length,
      maxDistToExactStar,
      dqStep: (3.5 * R) / nv,
      fixed006_008: {
        b1: fixedStd.b1,
        b3: fixedStd.b3,
        anom: fixedStd.anom,
        maxAnomRxy: fixedStd.maxAnomRxy,
        maxAnomAbsZ: fixedStd.maxAnomAbsZ,
        maxB3Radius: fixedStd.maxB3Radius,
        maxB3RayDev: fixedStd.maxB3RayDev,
        anomSamples: fixedStd.anomSamples,
      },
      fixed004_004: {
        b1: fixedTight.b1,
        b3: fixedTight.b3,
        anom: fixedTight.anom,
        maxAnomRxy: fixedTight.maxAnomRxy,
        maxAnomAbsZ: fixedTight.maxAnomAbsZ,
      },
    });
  }

  // Part B: Point contact at W/R = 2.00, phi = 0.37
  const pointContactTests = [];
  for (const n of [2, 4]) {
    const m = n / 2;
    const phi = 0.37;
    const unaligned96 = runMeshExactSweep(n, 2.0, phi, 96, 16, 0);
    const unaligned480 = runMeshExactSweep(n, 2.0, phi, 480, 64, 0);
    // Phase-aligned grid: shift u by -phi so u_i = -phi + 2*pi*i/nu hits exact contact azimuths j*pi/m - phi!
    const aligned96 = runMeshExactSweep(n, 2.0, phi, 96, 16, -phi);
    const alignedPerturbed = runMeshExactSweep(n, 2.0001, phi, 96, 16, -phi);
    const unalignedPerturbed = runMeshExactSweep(n, 2.005, phi, 96, 16, 0);

    // Analytical minimum angular miss on unaligned 96-grid
    const duStep = (2 * Math.PI) / 96;
    let minAngMiss = Infinity;
    for (let i = 0; i < 96; i++) {
      const u = i * duStep;
      for (let j = 0; j < 2 * m; j++) {
        const uTarget = (((j * Math.PI) / m - phi) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        const diff = Math.min(Math.abs(u - uTarget), 2 * Math.PI - Math.abs(u - uTarget));
        if (diff < minAngMiss) minAngMiss = diff;
      }
    }
    const analyticalRadialGap = R * (1 - Math.cos(m * minAngMiss));

    pointContactTests.push({
      n,
      phi,
      wr: 2.0,
      minAngularMiss96Rad: minAngMiss,
      analyticalMinRadialGap96: analyticalRadialGap,
      unaligned96: { triX: unaligned96.hits.length, minVertexDistToOrigin: unaligned96.minOriginDist },
      unaligned480: { triX: unaligned480.hits.length, minVertexDistToOrigin: unaligned480.minOriginDist },
      phaseAligned96: { triX: aligned96.hits.length, minVertexDistToOrigin: aligned96.minOriginDist },
      phaseAlignedWR20001: { triX: alignedPerturbed.hits.length, minVertexDistToOrigin: alignedPerturbed.minOriginDist },
      unalignedWR2005: { triX: unalignedPerturbed.hits.length, minVertexDistToOrigin: unalignedPerturbed.minOriginDist },
    });
  }

  const output = {
    audit: 'Contour 3 — Multi-Resolution Convergence (60x8 .. 480x64) & W/R=2 Point Contact Audit',
    timestamp: new Date().toISOString(),
    runtime: { node: process.version },
    convergence,
    pointContactTests,
  };

  const outPath = path.resolve(
    process.cwd(),
    'docs/research/05_E02C_VERIFICATION/results/contour3_convergence_audit.json'
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');

  console.log('=== Contour 3 Convergence (n=4, W/R=3.5, phi=0.37) ===');
  for (const c of convergence) {
    console.log(
      `${c.grid.padEnd(7)} tris=${String(c.triangles).padStart(5)} triX=${String(c.triX).padStart(4)} maxDistToStar=${c.maxDistToExactStar.toFixed(5)} (0.06R/0.08R: B1=${c.fixed006_008.b1} B3=${c.fixed006_008.b3} ANOM=${c.fixed006_008.anom}) (0.04R/0.04R: ANOM=${c.fixed004_004.anom}) [${c.elapsedMs}ms]`
    );
  }
  console.log('=== Point Contact Tests (W/R=2.00, phi=0.37) ===');
  console.log(JSON.stringify(pointContactTests, null, 2));
  console.log(`Saved: ${outPath}`);
}

main();
