import { createHash } from 'node:crypto';
import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  type ComputeResult,
  type EvidenceRecord,
} from '@mmg-next/contracts';
import {
  createEvidenceRecord,
  requestPromotion,
} from '@mmg-next/evidence';
import type { CellComplex2D } from './cellComplex.js';
import {
  buildChainComplex2D,
  type ChainComplex2D,
  type ExactIntegerMatrix,
} from './chainComplex.js';
import {
  computeExactRankOverQ,
  computeExactRankOverZ2,
} from './exactLinearAlgebra.js';

export interface BettiNumbers2D {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
}

export interface BoundaryOperatorRanks {
  readonly rankD1: number;
  readonly rankD2: number;
}

/**
 * Exact cellular homology summary computed over both Q and Z_2 for a finite 2D cell complex.
 *
 * NOTE: Comparing Betti numbers over Q vs Z_2 detects 2-torsion (e.g. Z/2 in H_1(K; Z) for the
 * Klein bottle), but does NOT compute full integer homology groups with odd-prime torsion or
 * complete invariant factors (which require Smith Normal Form).
 */
export interface CellularHomologyReport {
  readonly complexId: string;
  readonly n0: number;
  readonly n1: number;
  readonly n2: number;
  readonly eulerCharacteristic: number;
  readonly chainConditionVerified: true;
  readonly ranksQ: BoundaryOperatorRanks;
  readonly ranksZ2: BoundaryOperatorRanks;
  readonly bettiQ: BettiNumbers2D;
  readonly bettiZ2: BettiNumbers2D;
  readonly eulerPoincareVerifiedQ: boolean;
  readonly eulerPoincareVerifiedZ2: boolean;
  readonly connectedComponents: number;
  readonly connectedComponentsCrossChecked: boolean;
  readonly hasMod2TorsionIndicator: boolean;
  readonly fullIntegerTorsionComputed: false;
  readonly certificateDigest: string;
}

function serializeMatrixForDigest(m: ExactIntegerMatrix): string {
  const entriesStr = m.entries
    .map((e) => `${e.row},${e.col}:${e.value.toString()}`)
    .join(';');
  return `${m.rows}x${m.cols}[${entriesStr}]`;
}

function computeHomologyCertificateDigest(
  chain: ChainComplex2D,
  ranksQ: BoundaryOperatorRanks,
  ranksZ2: BoundaryOperatorRanks,
  bettiQ: BettiNumbers2D,
  bettiZ2: BettiNumbers2D
): string {
  const payload = [
    'mmg-topology-homology-v1',
    chain.complexId,
    `cells:${chain.n0},${chain.n1},${chain.n2}`,
    `d1:${serializeMatrixForDigest(chain.d1)}`,
    `d2:${serializeMatrixForDigest(chain.d2)}`,
    `rQ:${ranksQ.rankD1},${ranksQ.rankD2}`,
    `rZ2:${ranksZ2.rankD1},${ranksZ2.rankD2}`,
    `bQ:${bettiQ.b0},${bettiQ.b1},${bettiQ.b2}`,
    `bZ2:${bettiZ2.b0},${bettiZ2.b1},${bettiZ2.b2}`,
  ].join('|');
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}

/**
 * Independent 1-skeleton BFS connected component count used to cross-check b_0.
 */
export function countOneSkeletonComponents(complex: CellComplex2D): number {
  const n = complex.vertices.length;
  if (n === 0) return 0;

  const idToIdx = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const v = complex.vertices[i];
    if (v) idToIdx.set(v.id, i);
  }

  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const e of complex.edges) {
    const u = idToIdx.get(e.from);
    const v = idToIdx.get(e.to);
    if (u !== undefined && v !== undefined && u !== v) {
      adj[u]?.push(v);
      adj[v]?.push(u);
    }
  }

  const visited = new Uint8Array(n);
  let components = 0;
  const queue: number[] = [];

  for (let start = 0; start < n; start++) {
    if (visited[start] === 1) continue;
    components += 1;
    visited[start] = 1;
    queue.length = 0;
    queue.push(start);
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (cur === undefined) break;
      const neighbors = adj[cur];
      if (!neighbors) continue;
      for (const nxt of neighbors) {
        if (visited[nxt] === 0) {
          visited[nxt] = 1;
          queue.push(nxt);
        }
      }
    }
  }

  return components;
}

/**
 * Computes exact cellular homology over Q and Z_2 from a validated ChainComplex2D.
 * Refuses certification if chain condition d1 o d2 = 0 is not satisfied or if exact
 * Bareiss divisibility / Euler-Poincare cross-checks fail.
 */
export function computeCellularHomologyFromChain(
  chain: ChainComplex2D,
  independentComponentCount?: number
): ComputeResult<CellularHomologyReport> {
  const methodId = 'topology.computeCellularHomology';

  if (!chain.chainCondition.satisfied) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'INVALID_TOPOLOGY_SPEC',
          'Cannot compute cellular homology when chain condition d1 o d2 = 0 is violated'
        ),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['CHAIN_CONDITION_D1_D2_VIOLATED']),
    });
  }

  const r1QRes = computeExactRankOverQ(chain.d1);
  const r2QRes = computeExactRankOverQ(chain.d2);
  const r1Z2Res = computeExactRankOverZ2(chain.d1);
  const r2Z2Res = computeExactRankOverZ2(chain.d2);

  if (!r1QRes.exactDivisibilityVerified || !r2QRes.exactDivisibilityVerified) {
    return Object.freeze({
      ok: false,
      status: 'UNKNOWN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'INVALID_TOPOLOGY_SPEC',
          'Bareiss fraction-free exact divisibility invariant failed unexpectedly'
        ),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['BAREISS_DIVISIBILITY_INVARIANT_FAILED']),
    });
  }

  const ranksQ: BoundaryOperatorRanks = Object.freeze({
    rankD1: r1QRes.rank,
    rankD2: r2QRes.rank,
  });
  const ranksZ2: BoundaryOperatorRanks = Object.freeze({
    rankD1: r1Z2Res.rank,
    rankD2: r2Z2Res.rank,
  });

  const eulerCharacteristic = chain.n0 - chain.n1 + chain.n2;

  const bettiQ: BettiNumbers2D = Object.freeze({
    b0: chain.n0 - ranksQ.rankD1,
    b1: chain.n1 - ranksQ.rankD1 - ranksQ.rankD2,
    b2: chain.n2 - ranksQ.rankD2,
  });

  const bettiZ2: BettiNumbers2D = Object.freeze({
    b0: chain.n0 - ranksZ2.rankD1,
    b1: chain.n1 - ranksZ2.rankD1 - ranksZ2.rankD2,
    b2: chain.n2 - ranksZ2.rankD2,
  });

  const eulerPoincareVerifiedQ = bettiQ.b0 - bettiQ.b1 + bettiQ.b2 === eulerCharacteristic;
  const eulerPoincareVerifiedZ2 = bettiZ2.b0 - bettiZ2.b1 + bettiZ2.b2 === eulerCharacteristic;
  const nonNegativeCheck =
    bettiQ.b0 >= 0 &&
    bettiQ.b1 >= 0 &&
    bettiQ.b2 >= 0 &&
    bettiZ2.b0 >= 0 &&
    bettiZ2.b1 >= 0 &&
    bettiZ2.b2 >= 0 &&
    bettiQ.b0 === bettiZ2.b0;

  const connectedComponentsCrossChecked =
    independentComponentCount === undefined
      ? true
      : independentComponentCount === bettiQ.b0 && independentComponentCount === bettiZ2.b0;

  if (!eulerPoincareVerifiedQ || !eulerPoincareVerifiedZ2 || !nonNegativeCheck || !connectedComponentsCrossChecked) {
    return Object.freeze({
      ok: false,
      status: 'UNKNOWN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'INVALID_TOPOLOGY_SPEC',
          'Exact cellular homology cross-check (Euler-Poincare or b0 component count) failed'
        ),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['HOMOLOGY_INVARIANT_CROSSCHECK_FAILED']),
    });
  }

  const hasMod2TorsionIndicator = bettiZ2.b1 > bettiQ.b1 || bettiZ2.b2 > bettiQ.b2;
  const certificateDigest = computeHomologyCertificateDigest(chain, ranksQ, ranksZ2, bettiQ, bettiZ2);

  const report: CellularHomologyReport = Object.freeze({
    complexId: chain.complexId,
    n0: chain.n0,
    n1: chain.n1,
    n2: chain.n2,
    eulerCharacteristic,
    chainConditionVerified: true as const,
    ranksQ,
    ranksZ2,
    bettiQ,
    bettiZ2,
    eulerPoincareVerifiedQ,
    eulerPoincareVerifiedZ2,
    connectedComponents: bettiQ.b0,
    connectedComponentsCrossChecked,
    hasMod2TorsionIndicator,
    fullIntegerTorsionComputed: false as const,
    certificateDigest,
  });

  const baseEv = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId,
    independenceLevel: independentComponentCount !== undefined ? 'INDEPENDENT_INTERNAL' : 'SELF_CONSISTENCY',
    claimScope: 'FINITE_MESH_COMPLEX',
    validityAssumptions: [
      'EXACT_BIGINT_BAREISS_OVER_Q',
      'EXACT_BITWISE_GF2_OVER_Z2',
      'CHAIN_CONDITION_D1_D2_ZERO_VERIFIED',
      'EULER_POINCARE_IDENTITY_VERIFIED_Q_AND_Z2',
    ],
    errorBound: 0,
    limitations: [
      'FINITE_COMPLEX_ONLY_NOT_CONTINUOUS_SURFACE',
      'FULL_INTEGER_TORSION_SNF_NOT_COMPUTED',
    ],
  });

  const promoted = requestPromotion(baseEv, 'CERTIFIED', {
    certificationProof: {
      proofKind: 'CELLULAR_HOMOLOGY_WITNESS',
      unresolvedCount: 0,
      exactArithmeticVerified: true,
      chainConditionVerified: true,
      certificateDigest,
    },
    claimScope: 'FINITE_MESH_COMPLEX',
    errorBound: 0,
  });

  const evidence: EvidenceRecord = promoted.allowed ? promoted.record : baseEv;
  const warnings: string[] = [];
  if (hasMod2TorsionIndicator) {
    warnings.push('MOD2_TORSION_INDICATOR_DETECTED_Q_VS_Z2_DIFFER');
  }

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: report,
    errors: Object.freeze([]),
    warnings: Object.freeze(warnings),
    evidence,
  });
}

/**
 * Convenience pipeline computing exact Q and Z_2 cellular homology directly from a CellComplex2D.
 */
export function computeCellularHomology(
  complex: CellComplex2D | null | undefined
): ComputeResult<CellularHomologyReport> {
  const chainRes = buildChainComplex2D(complex);
  if (!chainRes.ok || !chainRes.value || !complex) {
    return Object.freeze({
      ok: false,
      status: chainRes.status,
      value: null,
      errors: chainRes.errors,
      warnings: chainRes.warnings,
      evidence: chainRes.evidence,
    });
  }
  const components = countOneSkeletonComponents(complex);
  return computeCellularHomologyFromChain(chainRes.value, components);
}
