import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
} from '@mmg-next/contracts';
import {
  indexCellComplex2D,
  validateCellComplex2D,
  type CellComplex2D,
} from './cellComplex.js';

export interface SparseBigIntEntry {
  readonly row: number;
  readonly col: number;
  readonly value: bigint;
}

/**
 * Exact integer matrix over Z stored with BigInt coefficients (zero floating-point).
 * Row/column IDs anchor algebraic incidence directly back to cell identifiers.
 */
export interface ExactIntegerMatrix {
  readonly rows: number;
  readonly cols: number;
  readonly rowIds: readonly string[];
  readonly colIds: readonly string[];
  readonly entries: readonly SparseBigIntEntry[];
}

export interface ChainConditionViolation {
  readonly vertexIndex: number;
  readonly vertexId: string;
  readonly faceIndex: number;
  readonly faceId: string;
  readonly residual: bigint;
}

export interface ChainConditionCheckResult {
  readonly satisfied: boolean;
  readonly violations: readonly ChainConditionViolation[];
}

/**
 * Exact cellular chain complex C_2 --(d2)--> C_1 --(d1)--> C_0 over Z.
 */
export interface ChainComplex2D {
  readonly complexId: string;
  readonly n0: number;
  readonly n1: number;
  readonly n2: number;
  readonly d1: ExactIntegerMatrix;
  readonly d2: ExactIntegerMatrix;
  readonly chainCondition: ChainConditionCheckResult;
}

/**
 * Converts a sparse ExactIntegerMatrix into a mutable dense BigInt[][] array for exact linear algebra.
 */
export function toDenseBigIntMatrix(matrix: ExactIntegerMatrix): bigint[][] {
  const dense: bigint[][] = [];
  for (let r = 0; r < matrix.rows; r++) {
    dense.push(new Array<bigint>(matrix.cols).fill(0n));
  }
  for (const entry of matrix.entries) {
    const row = dense[entry.row];
    if (row && entry.col >= 0 && entry.col < matrix.cols) {
      row[entry.col] = (row[entry.col] ?? 0n) + entry.value;
    }
  }
  return dense;
}

/**
 * Independent exact verification of the fundamental chain complex identity d1 o d2 = 0 over Z.
 * Computes the exact sparse BigInt matrix product (d1 * d2) without floating-point arithmetic.
 */
export function verifyChainCondition(
  d1: ExactIntegerMatrix,
  d2: ExactIntegerMatrix
): ChainConditionCheckResult {
  if (d1.cols !== d2.rows) {
    return Object.freeze({
      satisfied: false,
      violations: Object.freeze([
        Object.freeze({
          vertexIndex: -1,
          vertexId: '<DIMENSION_MISMATCH>',
          faceIndex: -1,
          faceId: `d1.cols=${d1.cols} != d2.rows=${d2.rows}`,
          residual: 0n,
        }),
      ]),
    });
  }

  // Group d1 entries by edge index (column of d1 = row of d2)
  const d1ByEdge = new Map<number, { row: number; value: bigint }[]>();
  for (const e1 of d1.entries) {
    if (e1.value === 0n) continue;
    let bucket = d1ByEdge.get(e1.col);
    if (!bucket) {
      bucket = [];
      d1ByEdge.set(e1.col, bucket);
    }
    bucket.push({ row: e1.row, value: e1.value });
  }

  // Accumulate (d1 * d2)[v, f] = sum_e d1[v, e] * d2[e, f] in exact BigInt arithmetic
  const product = new Map<string, { v: number; f: number; val: bigint }>();
  for (const e2 of d2.entries) {
    if (e2.value === 0n) continue;
    const d1Col = d1ByEdge.get(e2.row);
    if (!d1Col) continue;
    for (const term of d1Col) {
      const key = `${term.row}:${e2.col}`;
      const existing = product.get(key);
      const delta = term.value * e2.value;
      if (existing) {
        existing.val += delta;
      } else {
        product.set(key, { v: term.row, f: e2.col, val: delta });
      }
    }
  }

  const violations: ChainConditionViolation[] = [];
  for (const cell of product.values()) {
    if (cell.val !== 0n) {
      violations.push(
        Object.freeze({
          vertexIndex: cell.v,
          vertexId: d1.rowIds[cell.v] ?? `v#${cell.v}`,
          faceIndex: cell.f,
          faceId: d2.colIds[cell.f] ?? `f#${cell.f}`,
          residual: cell.val,
        })
      );
    }
  }

  violations.sort((a, b) => a.faceIndex - b.faceIndex || a.vertexIndex - b.vertexIndex);

  return Object.freeze({
    satisfied: violations.length === 0,
    violations: Object.freeze(violations),
  });
}

/**
 * Constructs exact BigInt boundary operators d1: C1 -> C0 and d2: C2 -> C1
 * from a CellComplex2D and independently verifies d1 o d2 = 0.
 *
 * Sign convention (standard cellular / algebraic topology):
 * - For oriented 1-cell e: u -> v:  d1(e) = +v - u (for self-loop u === v: d1(e) = 0).
 * - For oriented 2-cell f with boundary walk [(e_k, s_k)]: d2(f) = sum_k s_k * e_k
 *   (repeated traversals of the same edge accumulate algebraically, e.g. +1 + 1 = +2, +1 - 1 = 0).
 */
export function buildChainComplex2D(
  complex: CellComplex2D | null | undefined
): ComputeResult<ChainComplex2D> {
  const methodId = 'topology.buildChainComplex2D';
  const validation = validateCellComplex2D(complex);
  if (!validation.ok || !validation.value) {
    return Object.freeze({
      ok: false,
      status: validation.status,
      value: null,
      errors: validation.errors,
      warnings: validation.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_CELL_COMPLEX_FOR_CHAIN']),
    });
  }

  const valid = validation.value;
  const idx = indexCellComplex2D(valid);
  const vertexIds = Object.freeze(valid.vertices.map((v) => v.id));
  const edgeIds = Object.freeze(valid.edges.map((e) => e.id));
  const faceIds = Object.freeze(valid.faces.map((f) => f.id));

  // Build exact d1: |V| x |E|
  const d1Entries: SparseBigIntEntry[] = [];
  for (let col = 0; col < valid.edges.length; col++) {
    const edge = valid.edges[col];
    if (!edge) continue;
    if (edge.from === edge.to) {
      // Self-loop: boundary is (+v) + (-v) = 0 in C0
      continue;
    }
    const fromRow = idx.vertexIndex.get(edge.from);
    const toRow = idx.vertexIndex.get(edge.to);
    if (fromRow !== undefined && toRow !== undefined) {
      if (fromRow < toRow) {
        d1Entries.push(Object.freeze({ row: fromRow, col, value: -1n }));
        d1Entries.push(Object.freeze({ row: toRow, col, value: 1n }));
      } else {
        d1Entries.push(Object.freeze({ row: toRow, col, value: 1n }));
        d1Entries.push(Object.freeze({ row: fromRow, col, value: -1n }));
      }
    }
  }

  // Build exact d2: |E| x |F|
  const d2Entries: SparseBigIntEntry[] = [];
  for (let col = 0; col < valid.faces.length; col++) {
    const face = valid.faces[col];
    if (!face) continue;
    const edgeCoeff = new Map<number, bigint>();
    for (const ref of face.boundary) {
      const eRow = idx.edgeIndex.get(ref.edgeId);
      if (eRow === undefined) continue;
      const prev = edgeCoeff.get(eRow) ?? 0n;
      edgeCoeff.set(eRow, prev + BigInt(ref.orientation));
    }
    const sortedRows = [...edgeCoeff.keys()].sort((a, b) => a - b);
    for (const row of sortedRows) {
      const val = edgeCoeff.get(row) ?? 0n;
      if (val !== 0n) {
        d2Entries.push(Object.freeze({ row, col, value: val }));
      }
    }
  }

  const d1: ExactIntegerMatrix = Object.freeze({
    rows: valid.vertices.length,
    cols: valid.edges.length,
    rowIds: vertexIds,
    colIds: edgeIds,
    entries: Object.freeze(d1Entries),
  });

  const d2: ExactIntegerMatrix = Object.freeze({
    rows: valid.edges.length,
    cols: valid.faces.length,
    rowIds: edgeIds,
    colIds: faceIds,
    entries: Object.freeze(d2Entries),
  });

  const chainCondition = verifyChainCondition(d1, d2);
  const chainComplex: ChainComplex2D = Object.freeze({
    complexId: valid.id,
    n0: valid.vertices.length,
    n1: valid.edges.length,
    n2: valid.faces.length,
    d1,
    d2,
    chainCondition,
  });

  if (!chainCondition.satisfied) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'INVALID_TOPOLOGY_SPEC',
          `Chain condition d1 o d2 = 0 violated on ${chainCondition.violations.length} (vertex, face) pair(s)`
        ),
      ]),
      warnings: validation.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['CHAIN_CONDITION_D1_D2_VIOLATED']),
    });
  }

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: chainComplex,
    errors: Object.freeze([]),
    warnings: validation.warnings,
    evidence: makeVerifiedContractEvidence(methodId, [
      'EXACT_BIGINT_BOUNDARY_OPERATORS',
      'CHAIN_CONDITION_D1_D2_ZERO_VERIFIED',
    ]),
  });
}

/**
 * Constructs and verifies a ChainComplex2D directly from explicit integer boundary matrices
 * (useful for independent algebraic verification and testing rejection of d1 o d2 != 0).
 */
export function buildChainComplexFromMatrices(
  complexId: string,
  d1: ExactIntegerMatrix,
  d2: ExactIntegerMatrix
): ComputeResult<ChainComplex2D> {
  const methodId = 'topology.buildChainComplexFromMatrices';
  const chainCondition = verifyChainCondition(d1, d2);

  if (!chainCondition.satisfied) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'INVALID_TOPOLOGY_SPEC',
          `Chain condition d1 o d2 = 0 violated on ${chainCondition.violations.length} entry/entries`
        ),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['CHAIN_CONDITION_D1_D2_VIOLATED']),
    });
  }

  const chain: ChainComplex2D = Object.freeze({
    complexId,
    n0: d1.rows,
    n1: d1.cols,
    n2: d2.cols,
    d1,
    d2,
    chainCondition,
  });

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: chain,
    errors: Object.freeze([]),
    warnings: Object.freeze([]),
    evidence: makeVerifiedContractEvidence(methodId, [
      'EXACT_BIGINT_BOUNDARY_OPERATORS',
      'CHAIN_CONDITION_D1_D2_ZERO_VERIFIED',
    ]),
  });
}
