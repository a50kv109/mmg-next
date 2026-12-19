import test from 'node:test';
import assert from 'node:assert/strict';
import {
  requireScope,
} from '@mmg-next/evidence';
import {
  analyzeCellComplex2D,
  analyzeLocalLinks2D,
  buildChainComplex2D,
  buildChainComplexFromMatrices,
  buildImageModelFromCellComplexAnalysis,
  computeCellularHomologyFromChain,
  computeExactRankOverQ,
  computeExactRankOverZ2,
  createCellComplex2D,
  verifyChainCondition,
  type CellComplex2D,
  type CellEdge,
  type CellFace,
  type CellVertex,
  type ExactIntegerMatrix,
  type OrientedEdgeRef,
} from './index.js';

// ---------------------------------------------------------------------------
// Helper: Build oriented triangulated complexes with unique edge IDs
// ---------------------------------------------------------------------------

class TriangulatedComplexBuilder {
  private readonly vertices = new Map<string, CellVertex>();
  private readonly edges: CellEdge[] = [];
  private readonly edgeKeyToId = new Map<string, { id: string; from: string; to: string }>();
  private readonly faces: CellFace[] = [];

  addVertex(id: string, coordinates3D?: { x: number; y: number; z: number }): void {
    if (!this.vertices.has(id)) {
      if (coordinates3D !== undefined) {
        this.vertices.set(id, { id, coordinates3D });
      } else {
        this.vertices.set(id, { id });
      }
    }
  }

  private getOrAddDirectedEdge(u: string, v: string): OrientedEdgeRef {
    assert.notEqual(u, v, `Degenerate zero-length edge (${u} -> ${v}) in triangulated builder`);
    const forward = u < v ? `${u}|${v}` : `${v}|${u}`;
    let existing = this.edgeKeyToId.get(forward);
    if (!existing) {
      const id = `e_${this.edges.length}`;
      const from = u < v ? u : v;
      const to = u < v ? v : u;
      this.edges.push({ id, from, to });
      existing = { id, from, to };
      this.edgeKeyToId.set(forward, existing);
    }
    const orientation: 1 | -1 = existing.from === u && existing.to === v ? 1 : -1;
    return { edgeId: existing.id, orientation };
  }

  addTriangle(faceId: string, a: string, b: string, c: string): void {
    this.addVertex(a);
    this.addVertex(b);
    this.addVertex(c);
    this.faces.push({
      id: faceId,
      boundary: [
        this.getOrAddDirectedEdge(a, b),
        this.getOrAddDirectedEdge(b, c),
        this.getOrAddDirectedEdge(c, a),
      ],
    });
  }

  build(id: string): CellComplex2D {
    const res = createCellComplex2D({
      id,
      kind: 'DELTA_COMPLEX_2D',
      vertices: [...this.vertices.values()],
      edges: this.edges,
      faces: this.faces,
    });
    assert.equal(res.ok, true, JSON.stringify(res.errors, null, 2));
    assert.ok(res.value);
    return res.value;
  }
}

// ---------------------------------------------------------------------------
// Independent exact BigInt rational (p/q) Gaussian elimination oracle for testing Bareiss
// ---------------------------------------------------------------------------

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

interface BigRat {
  n: bigint;
  d: bigint;
}

function makeRat(n: bigint, d: bigint): BigRat {
  if (n === 0n) return { n: 0n, d: 1n };
  const sign = d < 0n ? -1n : 1n;
  const g = gcdBigInt(n, d);
  return { n: (sign * n) / g, d: (sign * d) / g };
}

function subMulRat(a: BigRat, factor: BigRat, b: BigRat): BigRat {
  // a - factor * b
  const prodN = factor.n * b.n;
  const prodD = factor.d * b.d;
  return makeRat(a.n * prodD - prodN * a.d, a.d * prodD);
}

function divRat(a: BigRat, b: BigRat): BigRat {
  return makeRat(a.n * b.d, a.d * b.n);
}

function independentRationalRankOracle(rows: number, cols: number, dense: readonly (readonly bigint[])[]): number {
  const m: BigRat[][] = dense.map((row) => row.map((v) => ({ n: v, d: 1n })));
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let pivot = -1;
    for (let i = r; i < rows; i++) {
      if ((m[i]?.[c]?.n ?? 0n) !== 0n) {
        pivot = i;
        break;
      }
    }
    if (pivot === -1) continue;
    if (pivot !== r) {
      const tmp = m[r];
      const sw = m[pivot];
      if (tmp && sw) {
        m[r] = sw;
        m[pivot] = tmp;
      }
    }
    const pRow = m[r];
    if (!pRow) break;
    const pVal = pRow[c];
    if (!pVal) break;
    for (let i = r + 1; i < rows; i++) {
      const rowI = m[i];
      if (!rowI) continue;
      const cell = rowI[c];
      if (!cell || cell.n === 0n) continue;
      const factor = divRat(cell, pVal);
      rowI[c] = { n: 0n, d: 1n };
      for (let j = c + 1; j < cols; j++) {
        const aij = rowI[j];
        const arj = pRow[j];
        if (aij && arj) {
          rowI[j] = subMulRat(aij, factor, arj);
        }
      }
    }
    r += 1;
  }
  return r;
}

function denseToMatrix(dense: readonly (readonly bigint[])[]): ExactIntegerMatrix {
  const rows = dense.length;
  const cols = dense[0]?.length ?? 0;
  const entries: { row: number; col: number; value: bigint }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = dense[r]?.[c] ?? 0n;
      if (v !== 0n) entries.push({ row: r, col: c, value: v });
    }
  }
  return {
    rows,
    cols,
    rowIds: Array.from({ length: rows }, (_, i) => `r${i}`),
    colIds: Array.from({ length: cols }, (_, i) => `c${i}`),
    entries,
  };
}

// ---------------------------------------------------------------------------
// 1. Exact linear algebra tests (Bareiss over Q vs rational oracle, and GF(2))
// ---------------------------------------------------------------------------

test('Exact Bareiss rank over Q matches independent BigInt rational oracle and differs from Z_2 on 2-torsion', () => {
  const testCases: readonly { name: string; dense: readonly (readonly bigint[])[]; expectedZ2: number }[] = [
    {
      name: '2-torsion diagonal [[2, 0], [0, 2]]',
      dense: [
        [2n, 0n],
        [0n, 2n],
      ],
      expectedZ2: 0,
    },
    {
      name: 'rank-deficient rectangular with negative pivots and column gap',
      dense: [
        [0n, -3n, 6n, 2n, -4n],
        [0n, 6n, -12n, -4n, 8n],
        [0n, 5n, -10n, 7n, 1n],
        [0n, 2n, -4n, 9n, -3n],
      ],
      expectedZ2: 2,
    },
    {
      name: 'tall matrix triggering transpose path (5x3)',
      dense: [
        [3n, 0n, -1n],
        [2n, 4n, 2n],
        [5n, 4n, 1n],
        [0n, 6n, 3n],
        [6n, 0n, -2n],
      ],
      expectedZ2: 2,
    },
  ];

  for (const tc of testCases) {
    const mat = denseToMatrix(tc.dense);
    const bareiss = computeExactRankOverQ(mat);
    const oracleRank = independentRationalRankOracle(mat.rows, mat.cols, tc.dense);
    assert.equal(bareiss.exactDivisibilityVerified, true, tc.name);
    assert.equal(bareiss.rank, oracleRank, `Bareiss rank mismatch on ${tc.name}`);

    const z2 = computeExactRankOverZ2(mat);
    assert.equal(z2.rank, tc.expectedZ2, `Z2 rank mismatch on ${tc.name}`);
  }
});

// ---------------------------------------------------------------------------
// 2. Chain condition d1 o d2 = 0 enforcement & rejection of broken complexes
// ---------------------------------------------------------------------------

test('Open face walks and violated chain conditions d1 o d2 != 0 are rejected and never certified', () => {
  // Open (non-closed) 2-cell boundary walk rejected by createCellComplex2D
  const brokenWalk = createCellComplex2D({
    id: 'broken-walk',
    vertices: [{ id: 'v0' }, { id: 'v1' }, { id: 'v2' }],
    edges: [
      { id: 'e0', from: 'v0', to: 'v1' },
      { id: 'e1', from: 'v1', to: 'v2' },
    ],
    faces: [
      {
        id: 'f0',
        boundary: [
          { edgeId: 'e0', orientation: 1 },
          { edgeId: 'e1', orientation: 1 },
        ],
      },
    ],
  });
  assert.equal(brokenWalk.ok, false);
  assert.equal(brokenWalk.evidence.tier, 'NOT_EVALUATED');

  // Corrupted algebraic boundary matrices where d1 o d2 != 0
  const d1 = denseToMatrix([
    [-1n, 0n, 1n],
    [1n, -1n, 0n],
    [0n, 1n, -1n],
  ]);
  // Flip sign on one edge so d1 * d2 = [0, 2, -2]^T != 0
  const badD2 = denseToMatrix([[1n], [-1n], [1n]]);
  const check = verifyChainCondition(d1, badD2);
  assert.equal(check.satisfied, false);
  assert.equal(check.violations.length, 2);

  const chainRes = buildChainComplexFromMatrices('corrupted-chain', d1, badD2);
  assert.equal(chainRes.ok, false);
  assert.equal(chainRes.evidence.tier, 'NOT_EVALUATED');

  const homRes = computeCellularHomologyFromChain({
    complexId: 'corrupted-chain',
    n0: 3,
    n1: 3,
    n2: 1,
    d1,
    d2: badD2,
    chainCondition: check,
  });
  assert.equal(homRes.ok, false);
  assert.equal(homRes.evidence.tier, 'NOT_EVALUATED');
});

// ---------------------------------------------------------------------------
// 3. Control Model 1: Sphere S^2 (Octahedral Δ-complex + Parallel-Edge Bigon CW)
// ---------------------------------------------------------------------------

test('Control Model 1 (Sphere S^2): Octahedral Δ-complex and non-simplicial parallel-edge CW sphere', () => {
  // 1a. Octahedral S^2: V=6, E=12, F=8
  const b = new TriangulatedComplexBuilder();
  const top = 'N';
  const bot = 'S';
  const eq = ['E0', 'E1', 'E2', 'E3'] as const;
  for (let i = 0; i < 4; i++) {
    const cur = eq[i]!;
    const nxt = eq[(i + 1) % 4]!;
    b.addTriangle(`f_north_${i}`, top, cur, nxt);
    b.addTriangle(`f_south_${i}`, bot, nxt, cur);
  }
  const octaSphere = b.build('sphere-octahedron');
  const res = analyzeCellComplex2D(octaSphere);
  assert.equal(res.ok, true);
  assert.ok(res.value);

  const { homology, localLinks, homologyEvidence, linkEvidence } = res.value;
  assert.equal(homology.n0, 6);
  assert.equal(homology.n1, 12);
  assert.equal(homology.n2, 8);
  assert.equal(homology.eulerCharacteristic, 2);
  assert.equal(homology.chainConditionVerified, true);
  assert.deepEqual(homology.ranksQ, { rankD1: 5, rankD2: 7 });
  assert.deepEqual(homology.ranksZ2, { rankD1: 5, rankD2: 7 });
  assert.deepEqual(homology.bettiQ, { b0: 1, b1: 0, b2: 1 });
  assert.deepEqual(homology.bettiZ2, { b0: 1, b1: 0, b2: 1 });
  assert.equal(homology.hasMod2TorsionIndicator, false);
  assert.equal(localLinks.manifoldSummary.isClosedManifold, true);
  assert.equal(localLinks.manifoldSummary.singleCycleManifoldCount, 6);
  for (const vl of localLinks.vertexLinks) {
    assert.equal(vl.classification, 'SINGLE_CYCLE_MANIFOLD');
    assert.deepEqual(vl.componentCycleLengths, [4]);
  }
  assert.equal(homologyEvidence.tier, 'CERTIFIED');
  assert.equal(homologyEvidence.claimScope, 'FINITE_MESH_COMPLEX');
  assert.equal(linkEvidence.tier, 'CERTIFIED');

  // 1b. Non-simplicial CW sphere: 2 vertices, 2 PARALLEL edges, 2 bigon faces sharing identical boundary vertices
  const cwSphereRes = createCellComplex2D({
    id: 'sphere-cw-bigon',
    kind: 'GENERAL_CW_2D',
    vertices: [{ id: 'v0' }, { id: 'v1' }],
    edges: [
      { id: 'e_west', from: 'v0', to: 'v1' },
      { id: 'e_east', from: 'v0', to: 'v1' },
    ],
    faces: [
      {
        id: 'hemi_front',
        boundary: [
          { edgeId: 'e_west', orientation: 1 },
          { edgeId: 'e_east', orientation: -1 },
        ],
      },
      {
        id: 'hemi_back',
        boundary: [
          { edgeId: 'e_east', orientation: 1 },
          { edgeId: 'e_west', orientation: -1 },
        ],
      },
    ],
  });
  assert.equal(cwSphereRes.ok, true);
  assert.ok(cwSphereRes.value);
  assert.ok(cwSphereRes.warnings.includes('PARALLEL_EDGES_PRESENT'));

  const cwAnalysis = analyzeCellComplex2D(cwSphereRes.value);
  assert.equal(cwAnalysis.ok, true);
  assert.ok(cwAnalysis.value);
  assert.equal(cwAnalysis.value.homology.eulerCharacteristic, 2);
  assert.deepEqual(cwAnalysis.value.homology.bettiQ, { b0: 1, b1: 0, b2: 1 });
  assert.deepEqual(cwAnalysis.value.homology.bettiZ2, { b0: 1, b1: 0, b2: 1 });
  assert.equal(cwAnalysis.value.localLinks.manifoldSummary.isClosedManifold, true);
});

// ---------------------------------------------------------------------------
// 4. Control Model 2: Ring Torus T^2 (3x3 Δ-complex + 1-vertex CW Torus with loops)
// ---------------------------------------------------------------------------

test('Control Model 2 (Ring Torus T^2): 3x3 triangulated torus and 1-vertex CW torus with self-loops', () => {
  // 2a. Triangulated 3x3 periodic torus: V=9, E=27, F=18
  const Nu = 3;
  const Nv = 3;
  const b = new TriangulatedComplexBuilder();
  const vid = (i: number, j: number) => `v_${((i % Nu) + Nu) % Nu}_${((j % Nv) + Nv) % Nv}`;
  for (let i = 0; i < Nu; i++) {
    for (let j = 0; j < Nv; j++) {
      const a = vid(i, j);
      const bb = vid(i + 1, j);
      const c = vid(i + 1, j + 1);
      const d = vid(i, j + 1);
      b.addTriangle(`t_${i}_${j}_0`, a, bb, c);
      b.addTriangle(`t_${i}_${j}_1`, a, c, d);
    }
  }
  const torus = b.build('ring-torus-3x3');
  const res = analyzeCellComplex2D(torus);
  assert.equal(res.ok, true);
  assert.ok(res.value);

  const { homology, localLinks } = res.value;
  assert.equal(homology.n0, 9);
  assert.equal(homology.n1, 27);
  assert.equal(homology.n2, 18);
  assert.equal(homology.eulerCharacteristic, 0);
  assert.deepEqual(homology.bettiQ, { b0: 1, b1: 2, b2: 1 });
  assert.deepEqual(homology.bettiZ2, { b0: 1, b1: 2, b2: 1 });
  assert.equal(homology.hasMod2TorsionIndicator, false);
  assert.equal(localLinks.manifoldSummary.isClosedManifold, true);
  assert.equal(localLinks.manifoldSummary.singleCycleManifoldCount, 9);

  // 2b. Minimal 1-vertex CW torus with 2 self-loops a, b and 1 face a b a^-1 b^-1
  const cwTorusRes = createCellComplex2D({
    id: 'torus-cw-minimal',
    kind: 'GENERAL_CW_2D',
    vertices: [{ id: 'v0' }],
    edges: [
      { id: 'a', from: 'v0', to: 'v0' },
      { id: 'b', from: 'v0', to: 'v0' },
    ],
    faces: [
      {
        id: 'cell2',
        boundary: [
          { edgeId: 'a', orientation: 1 },
          { edgeId: 'b', orientation: 1 },
          { edgeId: 'a', orientation: -1 },
          { edgeId: 'b', orientation: -1 },
        ],
      },
    ],
  });
  assert.equal(cwTorusRes.ok, true);
  assert.ok(cwTorusRes.value);
  const cwAnalysis = analyzeCellComplex2D(cwTorusRes.value);
  assert.equal(cwAnalysis.ok, true);
  assert.ok(cwAnalysis.value);
  assert.equal(cwAnalysis.value.chainComplex.d1.entries.length, 0);
  assert.equal(cwAnalysis.value.chainComplex.d2.entries.length, 0);
  assert.deepEqual(cwAnalysis.value.homology.bettiQ, { b0: 1, b1: 2, b2: 1 });
  assert.deepEqual(cwAnalysis.value.homology.bettiZ2, { b0: 1, b1: 2, b2: 1 });
});

// ---------------------------------------------------------------------------
// 5. Control Model 3: Möbius Strip (6x2 anti-periodic triangulated strip)
// ---------------------------------------------------------------------------

test('Control Model 3 (Mobius Strip): chi=0, b=(1,1,0), 6 interior manifold vertices + 12 boundary links', () => {
  const Nu = 6;
  const Nv = 2; // 3 vertex rows: j = 0 (boundary), j = 1 (centerline), j = 2 (boundary)
  const b = new TriangulatedComplexBuilder();
  const vid = (i: number, j: number): string => {
    if (i === Nu) {
      // Orientation-reversing identification (Nu, j) ~ (0, Nv - j)
      return `v_0_${Nv - j}`;
    }
    return `v_${i}_${j}`;
  };

  for (let i = 0; i < Nu; i++) {
    for (let j = 0; j < Nv; j++) {
      const a = vid(i, j);
      const bb = vid(i + 1, j);
      const c = vid(i + 1, j + 1);
      const d = vid(i, j + 1);
      b.addTriangle(`m_${i}_${j}_0`, a, bb, c);
      b.addTriangle(`m_${i}_${j}_1`, a, c, d);
    }
  }

  const mobius = b.build('mobius-strip-6x2');
  const res = analyzeCellComplex2D(mobius);
  assert.equal(res.ok, true);
  assert.ok(res.value);

  const { homology, localLinks } = res.value;
  assert.equal(homology.n0, 18);
  assert.equal(homology.n1, 42);
  assert.equal(homology.n2, 24);
  assert.equal(homology.eulerCharacteristic, 0);
  assert.deepEqual(homology.bettiQ, { b0: 1, b1: 1, b2: 0 });
  assert.deepEqual(homology.bettiZ2, { b0: 1, b1: 1, b2: 0 });

  assert.equal(localLinks.manifoldSummary.isClosedManifold, false);
  assert.equal(localLinks.manifoldSummary.isManifoldWithBoundary, true);
  assert.equal(localLinks.manifoldSummary.isManifold, true);
  assert.equal(localLinks.manifoldSummary.singleCycleManifoldCount, 6);
  assert.equal(localLinks.manifoldSummary.boundaryLinkCount, 12);
  assert.equal(localLinks.edgeIncidence.boundaryEdges, 12);
});

// ---------------------------------------------------------------------------
// 6. Control Model 4: Klein Bottle K (Q vs Z_2 distinction!)
// ---------------------------------------------------------------------------

test('Control Model 4 (Klein Bottle): exact Q vs Z_2 distinction b1(Q)=1, b2(Q)=0 vs b1(Z2)=2, b2(Z2)=1', () => {
  // 4a. Triangulated 4x4 Δ-complex Klein bottle: V=16, E=48, F=32
  const Nu = 4;
  const Nv = 4;
  const b = new TriangulatedComplexBuilder();
  const vid = (i: number, j: number): string => {
    const jMod = ((j % Nv) + Nv) % Nv;
    if (i === Nu) {
      // Orientation-reversing glue along u: (Nu, j) ~ (0, (Nv - jMod) mod Nv)
      return `k_0_${(Nv - jMod) % Nv}`;
    }
    return `k_${i}_${jMod}`;
  };

  for (let i = 0; i < Nu; i++) {
    for (let j = 0; j < Nv; j++) {
      const a = vid(i, j);
      const bb = vid(i + 1, j);
      const c = vid(i + 1, j + 1);
      const d = vid(i, j + 1);
      b.addTriangle(`k_${i}_${j}_0`, a, bb, c);
      b.addTriangle(`k_${i}_${j}_1`, a, c, d);
    }
  }

  const klein = b.build('klein-bottle-4x4');
  const res = analyzeCellComplex2D(klein);
  assert.equal(res.ok, true);
  assert.ok(res.value);

  const { homology, localLinks } = res.value;
  assert.equal(homology.n0, 16);
  assert.equal(homology.n1, 48);
  assert.equal(homology.n2, 32);
  assert.equal(homology.eulerCharacteristic, 0);
  assert.equal(homology.chainConditionVerified, true);

  // H_1(K; Z) = Z (+) Z/2 => over Q: b=(1, 1, 0), over Z_2: b=(1, 2, 1)
  assert.deepEqual(homology.ranksQ, { rankD1: 15, rankD2: 32 });
  assert.deepEqual(homology.ranksZ2, { rankD1: 15, rankD2: 31 });
  assert.deepEqual(homology.bettiQ, { b0: 1, b1: 1, b2: 0 });
  assert.deepEqual(homology.bettiZ2, { b0: 1, b1: 2, b2: 1 });
  assert.equal(homology.hasMod2TorsionIndicator, true);
  assert.equal(homology.fullIntegerTorsionComputed, false);
  assert.ok(res.warnings.includes('MOD2_TORSION_INDICATOR_DETECTED_Q_VS_Z2_DIFFER'));
  assert.ok(res.value.homologyEvidence.limitations.includes('FULL_INTEGER_TORSION_SNF_NOT_COMPUTED'));

  // All 16 vertices of the abstract Klein bottle Δ-complex are regular closed-manifold vertices
  assert.equal(localLinks.manifoldSummary.isClosedManifold, true);
  assert.equal(localLinks.manifoldSummary.singleCycleManifoldCount, 16);

  // 4b. Minimal 1-vertex CW Klein bottle (a b a^-1 b) => d2 = [0, 2]^T
  const cwKleinRes = createCellComplex2D({
    id: 'klein-cw-minimal',
    kind: 'GENERAL_CW_2D',
    vertices: [{ id: 'v0' }],
    edges: [
      { id: 'a', from: 'v0', to: 'v0' },
      { id: 'b', from: 'v0', to: 'v0' },
    ],
    faces: [
      {
        id: 'cell2',
        boundary: [
          { edgeId: 'a', orientation: 1 },
          { edgeId: 'b', orientation: 1 },
          { edgeId: 'a', orientation: -1 },
          { edgeId: 'b', orientation: 1 },
        ],
      },
    ],
  });
  assert.equal(cwKleinRes.ok, true);
  assert.ok(cwKleinRes.value);
  const cwChain = buildChainComplex2D(cwKleinRes.value);
  assert.equal(cwChain.ok, true);
  assert.ok(cwChain.value);
  assert.equal(cwChain.value.d2.entries.length, 1);
  assert.equal(cwChain.value.d2.entries[0]?.value, 2n);

  const cwAnalysis = analyzeCellComplex2D(cwKleinRes.value);
  assert.equal(cwAnalysis.ok, true);
  assert.ok(cwAnalysis.value);
  assert.deepEqual(cwAnalysis.value.homology.bettiQ, { b0: 1, b1: 1, b2: 0 });
  assert.deepEqual(cwAnalysis.value.homology.bettiZ2, { b0: 1, b1: 2, b2: 1 });
});

// ---------------------------------------------------------------------------
// 7. Control Model 5: Spindle Torus 12x12 with 2 Pinch Points P+ and P-
// ---------------------------------------------------------------------------

function buildSpindleTorus12x12(withCoordinates: boolean): CellComplex2D {
  const Nu = 12;
  const Nv = 12;
  const R = 1;
  const r = 2;
  const b = new TriangulatedComplexBuilder();

  const vid = (i: number, j: number): string => {
    const jMod = ((j % Nv) + Nv) % Nv;
    if (jMod === 4) return 'P_north'; // v = 2pi/3 => R + r cos v = 0 => (0, 0, +sqrt(3))
    if (jMod === 8) return 'P_south'; // v = 4pi/3 => R + r cos v = 0 => (0, 0, -sqrt(3))
    const iMod = ((i % Nu) + Nu) % Nu;
    return `s_${iMod}_${jMod}`;
  };

  if (withCoordinates) {
    b.addVertex('P_north', { x: 0, y: 0, z: Math.sqrt(3) });
    b.addVertex('P_south', { x: 0, y: 0, z: -Math.sqrt(3) });
    for (let i = 0; i < Nu; i++) {
      const u = (2 * Math.PI * i) / Nu;
      for (let j = 0; j < Nv; j++) {
        if (j === 4 || j === 8) continue;
        const v = (2 * Math.PI * j) / Nv;
        const rho = R + r * Math.cos(v);
        b.addVertex(`s_${i}_${j}`, {
          x: rho * Math.cos(u),
          y: rho * Math.sin(u),
          z: r * Math.sin(v),
        });
      }
    }
  } else {
    // Adversarial check: put ALL vertices at the same coordinate (0,0,0) to prove link
    // classification uses ONLY combinatorial incidence, NEVER geometric distance!
    b.addVertex('P_north', { x: 0, y: 0, z: 0 });
    b.addVertex('P_south', { x: 0, y: 0, z: 0 });
  }

  for (let i = 0; i < Nu; i++) {
    for (let j = 0; j < Nv; j++) {
      const a = vid(i, j);
      const bb = vid(i + 1, j);
      const c = vid(i + 1, j + 1);
      const d = vid(i, j + 1);

      if (a === bb) {
        // Bottom edge collapsed to pinch vertex (j = 4 or j = 8)
        b.addTriangle(`sp_${i}_${j}_cap`, a, c, d);
      } else if (c === d) {
        // Top edge collapsed to pinch vertex (j = 3 or j = 7)
        b.addTriangle(`sp_${i}_${j}_cap`, a, bb, c);
      } else {
        b.addTriangle(`sp_${i}_${j}_0`, a, bb, c);
        b.addTriangle(`sp_${i}_${j}_1`, a, c, d);
      }
    }
  }

  return b.build(withCoordinates ? 'spindle-torus-12x12' : 'spindle-torus-12x12-zero-coords');
}

test('Control Model 5 (Spindle Torus 12x12): chi=2, b=(1,1,2), 2 DISCONNECTED_CYCLES_PINCH vertices, non-manifold verdict', () => {
  const spindle = buildSpindleTorus12x12(true);
  const res = analyzeCellComplex2D(spindle);
  assert.equal(res.ok, true);
  assert.ok(res.value);

  const { homology, localLinks } = res.value;
  // Exact 12x12 collapsed Spindle Torus cell counts
  assert.equal(homology.n0, 122);
  assert.equal(homology.n1, 360);
  assert.equal(homology.n2, 240);
  assert.equal(homology.eulerCharacteristic, 2);
  assert.equal(homology.chainConditionVerified, true);
  assert.deepEqual(homology.bettiQ, { b0: 1, b1: 1, b2: 2 });
  assert.deepEqual(homology.bettiZ2, { b0: 1, b1: 1, b2: 2 });

  // Strict non-manifold verdict despite 120/122 manifold vertices!
  assert.equal(localLinks.manifoldSummary.totalVertices, 122);
  assert.equal(localLinks.manifoldSummary.singleCycleManifoldCount, 120);
  assert.equal(localLinks.manifoldSummary.disconnectedPinchCount, 2);
  assert.equal(localLinks.manifoldSummary.isClosedManifold, false);
  assert.equal(localLinks.manifoldSummary.isManifoldWithBoundary, false);
  assert.equal(localLinks.manifoldSummary.isManifold, false);

  const northLink = localLinks.vertexLinks.find((vl) => vl.vertexId === 'P_north');
  const southLink = localLinks.vertexLinks.find((vl) => vl.vertexId === 'P_south');
  assert.ok(northLink && southLink);
  assert.equal(northLink.classification, 'DISCONNECTED_CYCLES_PINCH');
  assert.equal(northLink.connectedComponents, 2);
  assert.deepEqual(northLink.componentCycleLengths, [12, 12]);
  assert.equal(southLink.classification, 'DISCONNECTED_CYCLES_PINCH');
  assert.equal(southLink.connectedComponents, 2);
  assert.deepEqual(southLink.componentCycleLengths, [12, 12]);

  // Coordinate-independence check: identical result even when coordinates are zeroed/omitted
  const zeroCoordsSpindle = buildSpindleTorus12x12(false);
  const zeroRes = analyzeCellComplex2D(zeroCoordsSpindle);
  assert.equal(zeroRes.ok, true);
  assert.ok(zeroRes.value);
  assert.deepEqual(zeroRes.value.homology.bettiQ, homology.bettiQ);
  assert.equal(zeroRes.value.localLinks.manifoldSummary.disconnectedPinchCount, 2);
  assert.equal(zeroRes.value.localLinks.manifoldSummary.isManifold, false);
});

// ---------------------------------------------------------------------------
// 8. Branched non-manifold Y-junction & UNRESOLVED vertex links
// ---------------------------------------------------------------------------

test('Detects BRANCHED_NON_MANIFOLD (3-sheet Y-junction) and UNRESOLVED vertices without false certification', () => {
  // 3 triangles glued along a single central edge (v0 -> v1): edge incidence = 3
  const b = new TriangulatedComplexBuilder();
  b.addTriangle('sheet_1', 'v0', 'v1', 'w1');
  b.addTriangle('sheet_2', 'v0', 'v1', 'w2');
  b.addTriangle('sheet_3', 'v0', 'v1', 'w3');
  const yJunction = b.build('three-sheet-y-junction');

  const yRes = analyzeLocalLinks2D(yJunction);
  assert.equal(yRes.ok, true);
  assert.ok(yRes.value);
  assert.equal(yRes.value.manifoldSummary.isManifold, false);
  assert.equal(yRes.value.manifoldSummary.branchedNonManifoldCount, 2);
  assert.equal(yRes.value.edgeIncidence.nonManifoldBranchedEdges, 1);

  const v0Link = yRes.value.vertexLinks.find((vl) => vl.vertexId === 'v0');
  const v1Link = yRes.value.vertexLinks.find((vl) => vl.vertexId === 'v1');
  assert.equal(v0Link?.classification, 'BRANCHED_NON_MANIFOLD');
  assert.equal(v1Link?.classification, 'BRANCHED_NON_MANIFOLD');
  assert.equal(v0Link?.maxLinkNodeDegree, 3);

  // Complex with an isolated vertex + dangling 1D edge => UNRESOLVED, link evidence NOT CERTIFIED
  const unresolvedComplexRes = createCellComplex2D({
    id: 'dangling-wire-and-isolated',
    vertices: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'isolated' }, { id: 'wire_tip' }],
    edges: [
      { id: 'e0', from: 'a', to: 'b' },
      { id: 'e1', from: 'b', to: 'c' },
      { id: 'e2', from: 'c', to: 'a' },
      { id: 'e_wire', from: 'a', to: 'wire_tip' },
    ],
    faces: [
      {
        id: 'tri',
        boundary: [
          { edgeId: 'e0', orientation: 1 },
          { edgeId: 'e1', orientation: 1 },
          { edgeId: 'e2', orientation: 1 },
        ],
      },
    ],
  });
  assert.equal(unresolvedComplexRes.ok, true);
  assert.ok(unresolvedComplexRes.value);
  const uRes = analyzeCellComplex2D(unresolvedComplexRes.value);
  assert.equal(uRes.ok, true);
  assert.ok(uRes.value);
  assert.ok(uRes.value.localLinks.manifoldSummary.unresolvedCount >= 2);
  assert.equal(uRes.value.localLinks.manifoldSummary.isManifold, null);
  // Homology is still exact (CERTIFIED), while link evidence stays VERIFIED_NUM due to unresolved vertices!
  assert.equal(uRes.value.homologyEvidence.tier, 'CERTIFIED');
  assert.equal(uRes.value.linkEvidence.tier, 'VERIFIED_NUM');
  assert.equal(uRes.value.combinedEvidence.tier, 'VERIFIED_NUM');
});

// ---------------------------------------------------------------------------
// 9. Integration with P0 ImageModel & strict FINITE_MESH_COMPLEX Evidence scope
// ---------------------------------------------------------------------------

test('Projects Spindle Torus and Klein Bottle analyses into P0 ImageModel with strict FINITE_MESH_COMPLEX scope', () => {
  const spindle = buildSpindleTorus12x12(true);
  const analysisRes = analyzeCellComplex2D(spindle);
  assert.equal(analysisRes.ok, true);
  assert.ok(analysisRes.value);

  const imageRes = buildImageModelFromCellComplexAnalysis({
    id: 'spindle-12x12::computed-image',
    domainId: 'spindle-torus::domain',
    mapId: 'torus',
    mapVersion: '1.0.0',
    regularityProfile: 'SINGULAR_DEGENERACY_PRESENT',
    analysis: analysisRes.value,
  });

  assert.equal(imageRes.ok, true, JSON.stringify(imageRes.errors, null, 2));
  assert.ok(imageRes.value);

  const img = imageRes.value;
  assert.equal(img.representationKind, 'CELLULAR_DELTA_COMPLEX');
  assert.equal(img.isManifold, false);
  assert.equal(img.imageTopology.scope, 'IMAGE_ONLY');
  assert.equal(img.imageTopology.source, 'CELLULAR_COMPLEX_COMPUTED');
  assert.equal(img.imageTopology.eulerCharacteristic, 2);
  assert.equal(img.imageTopology.betti0, 1);
  assert.equal(img.imageTopology.betti1Rational, 1);
  assert.equal(img.imageTopology.betti2Rational, 2);
  assert.equal(img.imageTopology.betti1Mod2, 1);
  assert.equal(img.imageTopology.betti2Mod2, 2);
  assert.equal(img.vertexLinks.length, 2);
  assert.ok(img.vertexLinks.every((vl) => vl.kind === 'DISCONNECTED_CYCLES_PINCH' && vl.connectedComponents === 2));

  // Strict Evidence scope enforcement: FINITE_MESH_COMPLEX passes, COMPACT_DOMAIN is REJECTED!
  assert.equal(img.imageTopology.evidence.tier, 'CERTIFIED');
  assert.equal(img.imageTopology.evidence.claimScope, 'FINITE_MESH_COMPLEX');
  assert.equal(img.imageTopology.evidence.certificationProof?.proofKind, 'CELLULAR_HOMOLOGY_WITNESS');

  const finiteOk = requireScope(img.imageTopology.evidence, 'FINITE_MESH_COMPLEX');
  assert.equal(finiteOk.allowed, true);

  const continuousRejected = requireScope(img.imageTopology.evidence, 'COMPACT_DOMAIN');
  assert.equal(continuousRejected.allowed, false);
  assert.equal(continuousRejected.rejectionCode, 'SCOPE_REQUIREMENT_UNMET');

  const globalRejected = requireScope(img.evidence, 'GLOBAL_PARAMETER_FAMILY');
  assert.equal(globalRejected.allowed, false);
  assert.equal(globalRejected.rejectionCode, 'SCOPE_REQUIREMENT_UNMET');
});
