import { toDenseBigIntMatrix, type ExactIntegerMatrix } from './chainComplex.js';

export interface ExactRankResult {
  readonly rank: number;
  readonly algorithm: 'BAREISS_FRACTION_FREE_Q' | 'EXACT_BITWISE_GF2';
  readonly exactDivisibilityVerified: boolean;
}

function absBigInt(x: bigint): bigint {
  return x < 0n ? -x : x;
}

function transposeBigIntMatrix(dense: readonly (readonly bigint[])[], rows: number, cols: number): bigint[][] {
  const out: bigint[][] = [];
  for (let c = 0; c < cols; c++) {
    const newRow = new Array<bigint>(rows).fill(0n);
    for (let r = 0; r < rows; r++) {
      newRow[r] = dense[r]?.[c] ?? 0n;
    }
    out.push(newRow);
  }
  return out;
}

/**
 * Computes the exact rank of an integer matrix over Q using Bareiss's fraction-free
 * Gaussian elimination (exact BigInt arithmetic, zero floating-point operations).
 *
 * By Sylvester's determinant identity, every division by prevPivot during Bareiss
 * elimination is mathematically exact (remainder === 0n). This function explicitly
 * verifies zero remainder on every division step.
 */
export function computeExactRankOverQ(matrix: ExactIntegerMatrix): ExactRankResult {
  if (matrix.rows === 0 || matrix.cols === 0 || matrix.entries.length === 0) {
    return Object.freeze({
      rank: 0,
      algorithm: 'BAREISS_FRACTION_FREE_Q' as const,
      exactDivisibilityVerified: true,
    });
  }

  let m = matrix.rows;
  let n = matrix.cols;
  let work = toDenseBigIntMatrix(matrix);

  // Transpose tall matrices (m > n) because rank(A^T) = rank(A) over Q and fewer rows
  // keeps Bareiss row updates minimal.
  if (m > n) {
    work = transposeBigIntMatrix(work, m, n);
    const tmp = m;
    m = n;
    n = tmp;
  }

  let rank = 0;
  let prevPivot = 1n;
  let exactDivisibilityVerified = true;

  for (let col = 0; col < n && rank < m; col++) {
    // Select non-zero pivot row with smallest |entry| to minimize intermediate BigInt growth
    let pivotRow = -1;
    let bestAbs = 0n;
    for (let i = rank; i < m; i++) {
      const val = work[i]?.[col] ?? 0n;
      if (val !== 0n) {
        const av = absBigInt(val);
        if (pivotRow === -1 || av < bestAbs) {
          pivotRow = i;
          bestAbs = av;
          if (av === 1n) break;
        }
      }
    }

    if (pivotRow === -1) {
      continue;
    }

    if (pivotRow !== rank) {
      const tmpRow = work[rank];
      const swapRow = work[pivotRow];
      if (tmpRow && swapRow) {
        work[rank] = swapRow;
        work[pivotRow] = tmpRow;
      }
    }

    const pRow = work[rank];
    if (!pRow) break;
    const pivot = pRow[col] ?? 0n;

    for (let i = rank + 1; i < m; i++) {
      const rowI = work[i];
      if (!rowI) continue;
      const aic = rowI[col] ?? 0n;

      if (aic === 0n && pivot === prevPivot) {
        // Exact fast-path: (pivot * rowI[j] - 0) / prevPivot === rowI[j]
        continue;
      }

      rowI[col] = 0n;

      if (aic === 0n) {
        for (let j = col + 1; j < n; j++) {
          const aij = rowI[j] ?? 0n;
          if (aij === 0n) continue;
          const num = pivot * aij;
          if (num % prevPivot !== 0n) {
            exactDivisibilityVerified = false;
          }
          rowI[j] = num / prevPivot;
        }
      } else {
        for (let j = col + 1; j < n; j++) {
          const aij = rowI[j] ?? 0n;
          const arj = pRow[j] ?? 0n;
          if (aij === 0n && arj === 0n) continue;
          const num = pivot * aij - aic * arj;
          if (num % prevPivot !== 0n) {
            exactDivisibilityVerified = false;
          }
          rowI[j] = num / prevPivot;
        }
      }
    }

    prevPivot = pivot;
    rank += 1;
  }

  return Object.freeze({
    rank,
    algorithm: 'BAREISS_FRACTION_FREE_Q' as const,
    exactDivisibilityVerified,
  });
}

/**
 * Computes the exact rank of an integer matrix reduced modulo 2 (over GF(2) = Z_2)
 * using exact arbitrary-width BigInt bit-vector Gaussian elimination (zero floating-point).
 */
export function computeExactRankOverZ2(matrix: ExactIntegerMatrix): ExactRankResult {
  if (matrix.rows === 0 || matrix.cols === 0 || matrix.entries.length === 0) {
    return Object.freeze({
      rank: 0,
      algorithm: 'EXACT_BITWISE_GF2' as const,
      exactDivisibilityVerified: true,
    });
  }

  const transpose = matrix.rows > matrix.cols;
  const numRows = transpose ? matrix.cols : matrix.rows;
  const numCols = transpose ? matrix.rows : matrix.cols;

  const bitRows = new Array<bigint>(numRows).fill(0n);

  for (const entry of matrix.entries) {
    if ((entry.value & 1n) === 0n) continue;
    const r = transpose ? entry.col : entry.row;
    const c = transpose ? entry.row : entry.col;
    if (r >= 0 && r < numRows && c >= 0 && c < numCols) {
      bitRows[r] = (bitRows[r] ?? 0n) ^ (1n << BigInt(c));
    }
  }

  let rank = 0;
  for (let col = 0; col < numCols && rank < numRows; col++) {
    const bit = 1n << BigInt(col);
    let pivotRow = -1;
    for (let i = rank; i < numRows; i++) {
      if (((bitRows[i] ?? 0n) & bit) !== 0n) {
        pivotRow = i;
        break;
      }
    }
    if (pivotRow === -1) continue;

    if (pivotRow !== rank) {
      const tmp = bitRows[rank] ?? 0n;
      bitRows[rank] = bitRows[pivotRow] ?? 0n;
      bitRows[pivotRow] = tmp;
    }

    const pivotMask = bitRows[rank] ?? 0n;
    for (let i = rank + 1; i < numRows; i++) {
      const cur = bitRows[i] ?? 0n;
      if ((cur & bit) !== 0n) {
        bitRows[i] = cur ^ pivotMask;
      }
    }

    rank += 1;
  }

  return Object.freeze({
    rank,
    algorithm: 'EXACT_BITWISE_GF2' as const,
    exactDivisibilityVerified: true,
  });
}
