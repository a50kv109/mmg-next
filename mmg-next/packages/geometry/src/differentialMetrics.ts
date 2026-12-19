import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  verifyValidatedParamsForModel,
  type ComputeResult,
  type GeometryMap,
  type Interval,
  type IntervalCertification,
  type IntervalFlag,
  type IntervalResult,
  type UVPoint,
  type ValidatedParams,
  type Vec3,
  type Vec3IntervalDual1Result,
  type Vec3IntervalResult,
} from '@mmg-next/contracts';
import { createEvidenceRecord, requestPromotion } from '@mmg-next/evidence';
import {
  addInterval,
  divInterval,
  makeInterval,
  makeVec3IntervalResult,
  mulInterval,
  pointInterval,
  sqrInterval,
  sqrtInterval,
  subInterval,
  varU,
  varV,
} from '@mmg-next/numerics';
import { createHash } from 'node:crypto';

export interface IntervalBox2D {
  readonly u: Interval;
  readonly v: Interval;
}

export interface IntervalJacobian3x2 {
  readonly ru: Vec3IntervalResult;
  readonly rv: Vec3IntervalResult;
}

export interface IntervalFirstFundamentalForm {
  readonly E: IntervalResult;
  readonly F: IntervalResult;
  readonly G: IntervalResult;
  /** Certified intersection of Gram (E*G - F^2) and Lagrange (||ru x rv||^2) enclosures. */
  readonly detG: IntervalResult;
  /** Direct Gram determinant enclosure E*G - F^2. */
  readonly detGram: IntervalResult;
  /** Lagrange identity determinant enclosure ||ru x rv||^2 >= 0 (cancellation-resistant). */
  readonly detCross: IntervalResult;
  /** Certified area element dA = sqrt(det(g)) = ||ru x rv|| = sigma1 * sigma2. */
  readonly areaElement: IntervalResult;
}

export interface RankIntervalBounds {
  readonly min: 0 | 1 | 2;
  readonly max: 0 | 1 | 2;
}

export interface IntervalRegularityIndicators {
  /** Largest singular value sigma_1(J) = sqrt(lambda_max(g)). */
  readonly sigma1: IntervalResult;
  /** Smallest singular value sigma_2(J) = sqrt(lambda_min(g)). */
  readonly sigma2: IntervalResult;
  /** Scale-invariant sine of angle between ru and rv: sqrt(det(g) / (E * G)) in [0, 1]. */
  readonly sinAngle: IntervalResult;
  /** 2-norm condition number of Jacobian kappa_2(J) = sigma_1 / sigma_2. */
  readonly jacobianConditionNumber: IntervalResult;
  /** 2-norm condition number of metric tensor kappa_2(g) = lambda_max / lambda_min = kappa_2(J)^2. */
  readonly metricConditionNumber: IntervalResult;
  /** Certified lower and upper bounds on rank(J(u, v)) over the entire box. */
  readonly rankBounds: RankIntervalBounds;
  /**
   * True ONLY when certified interval arithmetic proves det(g).lo > 0 AND sigma_2(J).lo > 0
   * across every point (u, v) in the closed box.
   */
  readonly isCertifiedRank2: boolean;
  /**
   * True when the box is mathematically rank 2 (or potentially rank 2) but exhibits severe
   * metric anisotropy / ill-conditioning exceeding the configured conditioning thresholds.
   */
  readonly isIllConditioned: boolean;
}

export interface IntervalDifferentialEvaluation {
  readonly box: IntervalBox2D;
  readonly position: Vec3IntervalResult;
  readonly jacobian: IntervalJacobian3x2;
  readonly firstFundamentalForm: IntervalFirstFundamentalForm;
  readonly indicators: IntervalRegularityIndicators;
  readonly certification: IntervalCertification;
  readonly flags: readonly IntervalFlag[];
}

export interface DifferentialConditioningOptions {
  /** Threshold above which kappa_2(J).hi flags isIllConditioned (default 1e6). */
  readonly maxConditionNumber?: number;
  /** Threshold below which sinAngle.lo flags isIllConditioned (default 1e-4). */
  readonly minSinAngle?: number;
}

export interface PointDifferentialMetrics {
  readonly point: UVPoint;
  readonly source: 'INTERVAL_DUAL1_CERTIFIED' | 'DUAL2_FLOAT64' | 'JET2_ANALYTICAL_FLOAT64';
  readonly position: Vec3;
  readonly ru: Vec3;
  readonly rv: Vec3;
  readonly E: number;
  readonly F: number;
  readonly G: number;
  readonly detG: number;
  readonly areaElement: number;
  readonly sigma1: number;
  readonly sigma2: number;
  readonly sinAngle: number;
  readonly jacobianConditionNumber: number;
  readonly metricConditionNumber: number;
  readonly rankBounds: RankIntervalBounds;
  readonly isCertifiedRank2: boolean;
  readonly isIllConditioned: boolean;
  readonly intervalDetails?: IntervalDifferentialEvaluation;
}

const DEFAULT_MAX_CONDITION = 1e6;
const DEFAULT_MIN_SIN_ANGLE = 1e-4;
const HALF_IV = pointInterval(0.5);
const FOUR_IV = pointInterval(4);

function certRank(c: IntervalCertification): number {
  switch (c) {
    case 'CERTIFIED':
      return 0;
    case 'UNCERTIFIED_FALLBACK':
      return 1;
    case 'UNKNOWN':
      return 2;
  }
}

function worstCert(list: readonly IntervalCertification[]): IntervalCertification {
  let worst: IntervalCertification = 'CERTIFIED';
  for (const c of list) {
    if (certRank(c) > certRank(worst)) {
      worst = c;
    }
  }
  return worst;
}

function mergeFlags(lists: readonly (readonly IntervalFlag[])[]): readonly IntervalFlag[] {
  const set = new Set<IntervalFlag>();
  for (const list of lists) {
    for (const f of list) {
      set.add(f);
    }
  }
  return Object.freeze([...set].sort());
}

function clampNonNegativeInterval(iv: IntervalResult): IntervalResult {
  if (iv.status !== 'VALID' || !iv.interval) return iv;
  const lo = Math.max(0, iv.interval.lo);
  const hi = Math.max(lo, iv.interval.hi);
  return Object.freeze({
    status: iv.status,
    interval: Object.freeze({ lo: Object.is(lo, -0) ? 0 : lo, hi: Object.is(hi, -0) ? 0 : hi }),
    certification: iv.certification,
    flags: iv.flags,
  });
}

function clampUnitNonNegativeInterval(iv: IntervalResult): IntervalResult {
  if (iv.status !== 'VALID' || !iv.interval) return iv;
  const lo = Math.max(0, Math.min(1, iv.interval.lo));
  const hi = Math.max(lo, Math.min(1, iv.interval.hi));
  return Object.freeze({
    status: iv.status,
    interval: Object.freeze({ lo: Object.is(lo, -0) ? 0 : lo, hi: Object.is(hi, -0) ? 0 : hi }),
    certification: iv.certification,
    flags: iv.flags,
  });
}

/**
 * Intersects two mathematically equivalent certified non-negative interval enclosures
 * (e.g. Gram det(g) = E*G - F^2 and Lagrange det(g) = ||ru x rv||^2).
 * Always preserves soundness: falls back to the valid certified operand if the other
 * overflowed or is uncertified; returns INDETERMINATE/UNKNOWN if intersection is empty.
 */
function intersectNonNegativeEnclosures(
  a: IntervalResult,
  b: IntervalResult
): IntervalResult {
  const aOk = a.status === 'VALID' && a.interval !== null && a.certification === 'CERTIFIED';
  const bOk = b.status === 'VALID' && b.interval !== null && b.certification === 'CERTIFIED';

  if (aOk && bOk) {
    const lo = Math.max(0, a.interval.lo, b.interval.lo);
    const hi = Math.min(a.interval.hi, b.interval.hi);
    if (lo <= hi) {
      return Object.freeze({
        status: 'VALID' as const,
        interval: Object.freeze({
          lo: Object.is(lo, -0) ? 0 : lo,
          hi: Object.is(hi, -0) ? 0 : hi,
        }),
        certification: 'CERTIFIED' as const,
        flags: mergeFlags([a.flags, b.flags]),
      });
    }
    // Contradictory enclosures should never occur for valid outward rounding; fail closed to UNKNOWN
    return Object.freeze({
      status: 'INDETERMINATE' as const,
      interval: null,
      certification: 'UNKNOWN' as const,
      flags: mergeFlags([a.flags, b.flags, ['INDETERMINATE_OPERATION']]),
    });
  }
  if (aOk) return clampNonNegativeInterval(a);
  if (bOk) return clampNonNegativeInterval(b);
  return clampNonNegativeInterval(b);
}

function unknownInterval(flags: readonly IntervalFlag[] = []): IntervalResult {
  return Object.freeze({
    status: 'INDETERMINATE',
    interval: null,
    certification: 'UNKNOWN',
    flags: mergeFlags([flags, ['INDETERMINATE_OPERATION']]),
  });
}

/**
 * Computes the complete certified interval First Fundamental Form, metric determinant
 * (intersecting Gram and Lagrange cross-product identities), singular values sigma_1 >= sigma_2,
 * metric conditioning, and rank bounds directly from a Vec3IntervalDual1Result.
 */
export function computeIntervalMetricsFromJet1(
  box: IntervalBox2D,
  jet: Vec3IntervalDual1Result,
  options?: DifferentialConditioningOptions
): IntervalDifferentialEvaluation {
  const maxCond = options?.maxConditionNumber ?? DEFAULT_MAX_CONDITION;
  const minSin = options?.minSinAngle ?? DEFAULT_MIN_SIN_ANGLE;

  const position = makeVec3IntervalResult(jet.x.val, jet.y.val, jet.z.val);
  const ru = makeVec3IntervalResult(jet.x.du, jet.y.du, jet.z.du);
  const rv = makeVec3IntervalResult(jet.x.dv, jet.y.dv, jet.z.dv);

  // First Fundamental Form g = J^T J:
  // E = ||ru||^2 >= 0, F = ru . rv, G = ||rv||^2 >= 0
  const E = clampNonNegativeInterval(
    addInterval(addInterval(sqrInterval(ru.x), sqrInterval(ru.y)), sqrInterval(ru.z))
  );
  const F = addInterval(
    addInterval(mulInterval(ru.x, rv.x), mulInterval(ru.y, rv.y)),
    mulInterval(ru.z, rv.z)
  );
  const G = clampNonNegativeInterval(
    addInterval(addInterval(sqrInterval(rv.x), sqrInterval(rv.y)), sqrInterval(rv.z))
  );

  // Method 1: Gram determinant E*G - F^2
  const detGramRaw = subInterval(mulInterval(E, G), sqrInterval(F));
  const detGram = clampNonNegativeInterval(detGramRaw);

  // Method 2: Lagrange / Cross-product identity ||ru x rv||^2 >= 0
  // Avoids catastrophic cancellation and guarantees non-negative lower bound.
  const nx = subInterval(mulInterval(ru.y, rv.z), mulInterval(ru.z, rv.y));
  const ny = subInterval(mulInterval(ru.z, rv.x), mulInterval(ru.x, rv.z));
  const nz = subInterval(mulInterval(ru.x, rv.y), mulInterval(ru.y, rv.x));
  const detCross = clampNonNegativeInterval(
    addInterval(addInterval(sqrInterval(nx), sqrInterval(ny)), sqrInterval(nz))
  );

  // Certified tight intersection of Gram and Lagrange enclosures
  const detG = intersectNonNegativeEnclosures(detGram, detCross);
  const areaElement = clampNonNegativeInterval(sqrtInterval(detG));

  // Certified eigenvalues of 2x2 symmetric PSD metric tensor g = [[E, F], [F, G]]:
  //   trace = E + G = sigma_1^2 + sigma_2^2
  //   disc  = sqrt((E - G)^2 + 4 * F^2) >= 0
  //   lambda_max = 0.5 * (trace + disc)
  //   lambda_min = intersect(0.5 * (trace - disc), detG / lambda_max) >= 0
  const trace = clampNonNegativeInterval(addInterval(E, G));
  const diffEG = subInterval(E, G);
  const discInner = clampNonNegativeInterval(
    addInterval(sqrInterval(diffEG), mulInterval(FOUR_IV, sqrInterval(F)))
  );
  const disc = clampNonNegativeInterval(sqrtInterval(discInner));

  const lambdaMax = clampNonNegativeInterval(mulInterval(HALF_IV, addInterval(trace, disc)));
  const lambdaMinDirect = clampNonNegativeInterval(mulInterval(HALF_IV, subInterval(trace, disc)));

  let lambdaMin: IntervalResult = lambdaMinDirect;
  if (
    lambdaMax.status === 'VALID' &&
    lambdaMax.interval !== null &&
    lambdaMax.interval.lo > 0 &&
    detG.status === 'VALID' &&
    detG.interval !== null
  ) {
    const lambdaMinRatio = clampNonNegativeInterval(divInterval(detG, lambdaMax));
    lambdaMin = intersectNonNegativeEnclosures(lambdaMinDirect, lambdaMinRatio);
  }

  const sigma1 = clampNonNegativeInterval(sqrtInterval(lambdaMax));
  const sigma2 = clampNonNegativeInterval(sqrtInterval(lambdaMin));

  // Scale-invariant sin(angle) = sqrt(detG / (E * G)) in [0, 1]
  const egProd = clampNonNegativeInterval(mulInterval(E, G));
  let sinAngle: IntervalResult;
  if (
    egProd.status === 'VALID' &&
    egProd.interval !== null &&
    egProd.interval.lo > 0 &&
    detG.status === 'VALID' &&
    detG.interval !== null
  ) {
    const sinSq = clampUnitNonNegativeInterval(divInterval(detG, egProd));
    sinAngle = clampUnitNonNegativeInterval(sqrtInterval(sinSq));
  } else {
    sinAngle = Object.freeze({
      status: detG.status === 'VALID' ? 'VALID' : 'INDETERMINATE',
      interval: detG.status === 'VALID' ? Object.freeze({ lo: 0, hi: 1 }) : null,
      certification: detG.status === 'VALID' ? worstCert([E.certification, G.certification, detG.certification]) : 'UNKNOWN',
      flags: mergeFlags([E.flags, G.flags, detG.flags, ['ZERO_IN_DIVISOR']]),
    });
  }

  // Condition numbers kappa_2(J) = sigma1 / sigma2 and kappa_2(g) = lambdaMax / lambdaMin
  let jacobianConditionNumber: IntervalResult;
  let metricConditionNumber: IntervalResult;
  if (
    sigma2.status === 'VALID' &&
    sigma2.interval !== null &&
    sigma2.interval.lo > 0 &&
    sigma1.status === 'VALID' &&
    sigma1.interval !== null
  ) {
    jacobianConditionNumber = divInterval(sigma1, sigma2);
    metricConditionNumber = divInterval(lambdaMax, lambdaMin);
  } else {
    jacobianConditionNumber = unknownInterval(['ZERO_IN_DIVISOR']);
    metricConditionNumber = unknownInterval(['ZERO_IN_DIVISOR']);
  }

  const coreCert = worstCert([
    jet.certification,
    E.certification,
    F.certification,
    G.certification,
    detG.certification,
    sigma1.certification,
    sigma2.certification,
  ]);

  const coreValid =
    jet.ok &&
    E.status === 'VALID' &&
    E.interval !== null &&
    G.status === 'VALID' &&
    G.interval !== null &&
    detG.status === 'VALID' &&
    detG.interval !== null &&
    sigma1.status === 'VALID' &&
    sigma1.interval !== null &&
    sigma2.status === 'VALID' &&
    sigma2.interval !== null;

  const isCertifiedRank2 =
    coreCert === 'CERTIFIED' &&
    coreValid &&
    detG.interval.lo > 0 &&
    sigma2.interval.lo > 0 &&
    Number.isFinite(detG.interval.lo) &&
    Number.isFinite(sigma2.interval.lo);

  let rankMin: 0 | 1 | 2 = 0;
  let rankMax: 0 | 1 | 2 = 2;

  if (coreCert === 'CERTIFIED' && coreValid) {
    if (isCertifiedRank2) {
      rankMin = 2;
      rankMax = 2;
    } else {
      const hasNonZeroColumn = E.interval.lo > 0 || G.interval.lo > 0;
      const bothZeroExact = E.interval.hi === 0 && G.interval.hi === 0;
      const detZeroExact = detG.interval.hi === 0;

      if (bothZeroExact) {
        rankMin = 0;
        rankMax = 0;
      } else if (hasNonZeroColumn && detZeroExact) {
        rankMin = 1;
        rankMax = 1;
      } else if (hasNonZeroColumn) {
        rankMin = 1;
        rankMax = 2;
      } else if (detZeroExact) {
        rankMin = 0;
        rankMax = 1;
      } else {
        rankMin = 0;
        rankMax = 2;
      }
    }
  }

  const isIllConditioned =
    (jacobianConditionNumber.status === 'VALID' &&
      jacobianConditionNumber.interval !== null &&
      jacobianConditionNumber.interval.hi > maxCond) ||
    (sinAngle.status === 'VALID' &&
      sinAngle.interval !== null &&
      sinAngle.interval.lo < minSin);

  const allFlags = mergeFlags([
    jet.flags,
    E.flags,
    F.flags,
    G.flags,
    detG.flags,
    sigma1.flags,
    sigma2.flags,
  ]);

  return Object.freeze({
    box: Object.freeze({
      u: Object.freeze({ lo: box.u.lo, hi: box.u.hi }),
      v: Object.freeze({ lo: box.v.lo, hi: box.v.hi }),
    }),
    position,
    jacobian: Object.freeze({ ru, rv }),
    firstFundamentalForm: Object.freeze({
      E,
      F,
      G,
      detG,
      detGram,
      detCross,
      areaElement,
    }),
    indicators: Object.freeze({
      sigma1,
      sigma2,
      sinAngle,
      jacobianConditionNumber,
      metricConditionNumber,
      rankBounds: Object.freeze({ min: rankMin, max: rankMax }),
      isCertifiedRank2,
      isIllConditioned,
    }),
    certification: coreCert,
    flags: allFlags,
  });
}

/**
 * Evaluates certified interval Jacobian, First Fundamental Form, singular values, and rank bounds
 * of a GeometryMap over a 2D interval box [u.lo, u.hi] x [v.lo, v.hi].
 * Requires map.evaluateIntervalDual1 for certified interval evaluation.
 */
export function evaluateIntervalDifferentialMetrics<P extends Record<string, unknown>>(
  map: GeometryMap<P> | null | undefined,
  params: ValidatedParams<P> | null | undefined,
  box: IntervalBox2D | null | undefined,
  options?: DifferentialConditioningOptions
): ComputeResult<IntervalDifferentialEvaluation> {
  const methodId = 'geometry.evaluateIntervalDifferentialMetrics';

  if (!map || typeof map !== 'object') {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([makeDomainError('INVALID_DOMAIN_BOUNDS', 'GeometryMap must be a non-null object')]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_GEOMETRY_MAP']),
    });
  }

  const paramCheck = verifyValidatedParamsForModel(params, map.id, map.version);
  if (!paramCheck.ok || !paramCheck.value) {
    return Object.freeze({
      ok: false,
      status: paramCheck.status,
      value: null,
      errors: paramCheck.errors,
      warnings: paramCheck.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['PARAMS_VERIFICATION_FAILED']),
    });
  }

  if (
    !box ||
    !Number.isFinite(box.u.lo) ||
    !Number.isFinite(box.u.hi) ||
    !Number.isFinite(box.v.lo) ||
    !Number.isFinite(box.v.hi) ||
    box.u.lo > box.u.hi ||
    box.v.lo > box.v.hi
  ) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([makeDomainError('INVALID_DOMAIN_BOUNDS', 'IntervalBox2D must have finite bounds with lo <= hi')]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_INTERVAL_BOX']),
    });
  }

  if (typeof map.evaluateIntervalDual1 !== 'function') {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'INVALID_DOMAIN_BOUNDS',
          `GeometryMap "${map.id}" does not implement evaluateIntervalDual1 required for certified interval differentiation`
        ),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['MISSING_EVALUATE_INTERVAL_DUAL1']),
    });
  }

  const uIv = makeInterval(box.u.lo, box.u.hi);
  const vIv = makeInterval(box.v.lo, box.v.hi);
  const jet = map.evaluateIntervalDual1(uIv, vIv, paramCheck.value);
  const evalResult = computeIntervalMetricsFromJet1(box, jet, options);

  const warnings: string[] = [];
  if (evalResult.indicators.isIllConditioned) {
    warnings.push('ILL_CONDITIONED_METRIC');
  }
  if (evalResult.flags.includes('RANGE_REDUCTION_EXCEEDED')) {
    warnings.push('RANGE_REDUCTION_EXCEEDED');
  }

  const isPoint = box.u.lo === box.u.hi && box.v.lo === box.v.hi;
  const claimScope = isPoint ? ('POINT_VALUE' as const) : ('FINITE_MESH_COMPLEX' as const);

  if (evalResult.certification === 'CERTIFIED' && evalResult.firstFundamentalForm.detG.status === 'VALID') {
    const detIv = evalResult.firstFundamentalForm.detG.interval!;
    const digest = createHash('sha256')
      .update(`${map.id}@${map.version}:${box.u.lo},${box.u.hi}:${box.v.lo},${box.v.hi}:${detIv.lo},${detIv.hi}`)
      .digest('hex');

    const baseEv = createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId,
      independenceLevel: 'INDEPENDENT_INTERNAL',
      claimScope,
      validityAssumptions: [
        'IEEE754_OUTWARD_ROUNDED_INTERVAL_DUAL1',
        'R1_2A_CERTIFIED_TRIGONOMETRY',
        'GRAM_AND_LAGRANGE_DET_INTERSECTED',
      ],
      errorBound: Math.max(0, detIv.hi - detIv.lo),
      limitations: warnings,
    });

    const promo = requestPromotion(baseEv, 'CERTIFIED', {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: digest,
      },
      claimScope,
      errorBound: Math.max(0, detIv.hi - detIv.lo),
    });

    return Object.freeze({
      ok: true,
      status: evalResult.indicators.isIllConditioned ? 'DEGRADED_CONDITIONING' : 'OK',
      value: evalResult,
      errors: Object.freeze([]),
      warnings: Object.freeze(warnings),
      evidence: promo.record,
    });
  }

  const uncertEv = createEvidenceRecord({
    tier: 'NOT_EVALUATED',
    methodId,
    independenceLevel: 'SELF_CONSISTENCY',
    claimScope,
    limitations: [...warnings, `INTERVAL_CERTIFICATION_${evalResult.certification}`],
  });

  return Object.freeze({
    ok: false,
    status: jet.status === 'OK' ? 'UNKNOWN' : jet.status,
    value: evalResult,
    errors: Object.freeze([]),
    warnings: Object.freeze(warnings),
    evidence: uncertEv,
  });
}

function computeFloat64PointMetrics(
  point: UVPoint,
  source: 'DUAL2_FLOAT64' | 'JET2_ANALYTICAL_FLOAT64',
  position: Vec3,
  ru: Vec3,
  rv: Vec3,
  options?: DifferentialConditioningOptions
): PointDifferentialMetrics {
  const maxCond = options?.maxConditionNumber ?? DEFAULT_MAX_CONDITION;
  const minSin = options?.minSinAngle ?? DEFAULT_MIN_SIN_ANGLE;

  const E = ru.x * ru.x + ru.y * ru.y + ru.z * ru.z;
  const F = ru.x * rv.x + ru.y * rv.y + ru.z * rv.z;
  const G = rv.x * rv.x + rv.y * rv.y + rv.z * rv.z;

  const nx = ru.y * rv.z - ru.z * rv.y;
  const ny = ru.z * rv.x - ru.x * rv.z;
  const nz = ru.x * rv.y - ru.y * rv.x;
  const detCross = nx * nx + ny * ny + nz * nz;
  const areaElement = Math.sqrt(detCross);

  const trace = E + G;
  const disc = Math.hypot(E - G, 2 * F);
  const lambdaMax = 0.5 * (trace + disc);
  const lambdaMin = lambdaMax > 0 ? Math.max(0, detCross / lambdaMax) : 0;

  const sigma1 = Math.sqrt(lambdaMax);
  const sigma2 = Math.sqrt(lambdaMin);
  const sinAngle = E > 0 && G > 0 ? Math.min(1, Math.max(0, areaElement / Math.sqrt(E * G))) : 0;
  const jacobianConditionNumber = sigma2 > 0 ? sigma1 / sigma2 : Number.POSITIVE_INFINITY;
  const metricConditionNumber = lambdaMin > 0 ? lambdaMax / lambdaMin : Number.POSITIVE_INFINITY;

  // Floating-point evaluation NEVER claims certified rank=2; only heuristic/numerical bounds
  const rankBounds: RankIntervalBounds = Object.freeze({ min: 0, max: 2 });
  const isIllConditioned =
    !Number.isFinite(jacobianConditionNumber) ||
    jacobianConditionNumber > maxCond ||
    sinAngle < minSin;

  return Object.freeze({
    point: Object.freeze({ u: point.u, v: point.v }),
    source,
    position: Object.freeze({ x: position.x, y: position.y, z: position.z }),
    ru: Object.freeze({ x: ru.x, y: ru.y, z: ru.z }),
    rv: Object.freeze({ x: rv.x, y: rv.y, z: rv.z }),
    E,
    F,
    G,
    detG: detCross,
    areaElement,
    sigma1,
    sigma2,
    sinAngle,
    jacobianConditionNumber,
    metricConditionNumber,
    rankBounds,
    isCertifiedRank2: false,
    isIllConditioned,
  });
}

function midpoint(iv: IntervalResult): number {
  if (!iv.interval) return Number.NaN;
  return 0.5 * (iv.interval.lo + iv.interval.hi);
}

/**
 * Evaluates differential metrics at a single parameter point (u, v).
 * Prefers certified IntervalDual1 (producing CERTIFIED evidence at POINT_VALUE scope);
 * falls back to Dual2 or analytical Jet2 strictly at VERIFIED_NUM (never CERTIFIED).
 */
export function evaluatePointDifferentialMetrics<P extends Record<string, unknown>>(
  map: GeometryMap<P> | null | undefined,
  params: ValidatedParams<P> | null | undefined,
  point: UVPoint | null | undefined,
  options?: DifferentialConditioningOptions
): ComputeResult<PointDifferentialMetrics> {
  const methodId = 'geometry.evaluatePointDifferentialMetrics';

  if (!map || typeof map !== 'object') {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([makeDomainError('INVALID_DOMAIN_BOUNDS', 'GeometryMap must be a non-null object')]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_GEOMETRY_MAP']),
    });
  }

  const paramCheck = verifyValidatedParamsForModel(params, map.id, map.version);
  if (!paramCheck.ok || !paramCheck.value) {
    return Object.freeze({
      ok: false,
      status: paramCheck.status,
      value: null,
      errors: paramCheck.errors,
      warnings: paramCheck.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['PARAMS_VERIFICATION_FAILED']),
    });
  }

  if (!point || !Number.isFinite(point.u) || !Number.isFinite(point.v)) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([makeDomainError('NON_FINITE_INPUT', 'UVPoint coordinates must be finite')]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['NON_FINITE_UV_POINT']),
    });
  }

  const validParams = paramCheck.value;

  // Path 1: Certified IntervalDual1 at point interval [u, u] x [v, v]
  if (typeof map.evaluateIntervalDual1 === 'function') {
    const box: IntervalBox2D = {
      u: { lo: point.u, hi: point.u },
      v: { lo: point.v, hi: point.v },
    };
    const res = evaluateIntervalDifferentialMetrics(map, validParams, box, options);
    if (res.value) {
      const iv = res.value;
      const metrics: PointDifferentialMetrics = Object.freeze({
        point: Object.freeze({ u: point.u, v: point.v }),
        source: 'INTERVAL_DUAL1_CERTIFIED',
        position: Object.freeze({
          x: midpoint(iv.position.x),
          y: midpoint(iv.position.y),
          z: midpoint(iv.position.z),
        }),
        ru: Object.freeze({
          x: midpoint(iv.jacobian.ru.x),
          y: midpoint(iv.jacobian.ru.y),
          z: midpoint(iv.jacobian.ru.z),
        }),
        rv: Object.freeze({
          x: midpoint(iv.jacobian.rv.x),
          y: midpoint(iv.jacobian.rv.y),
          z: midpoint(iv.jacobian.rv.z),
        }),
        E: midpoint(iv.firstFundamentalForm.E),
        F: midpoint(iv.firstFundamentalForm.F),
        G: midpoint(iv.firstFundamentalForm.G),
        detG: midpoint(iv.firstFundamentalForm.detG),
        areaElement: midpoint(iv.firstFundamentalForm.areaElement),
        sigma1: midpoint(iv.indicators.sigma1),
        sigma2: midpoint(iv.indicators.sigma2),
        sinAngle: midpoint(iv.indicators.sinAngle),
        jacobianConditionNumber: midpoint(iv.indicators.jacobianConditionNumber),
        metricConditionNumber: midpoint(iv.indicators.metricConditionNumber),
        rankBounds: iv.indicators.rankBounds,
        isCertifiedRank2: iv.indicators.isCertifiedRank2,
        isIllConditioned: iv.indicators.isIllConditioned,
        intervalDetails: iv,
      });

      return Object.freeze({
        ok: res.ok,
        status: res.status,
        value: metrics,
        errors: res.errors,
        warnings: res.warnings,
        evidence: res.evidence,
      });
    }
  }

  // Path 2: Pointwise floating-point Dual2 (explicitly non-certified: VERIFIED_NUM max)
  if (typeof map.evaluateDual2 === 'function') {
    const d2 = map.evaluateDual2(varU(point.u), varV(point.v), validParams);
    if (d2.ok && d2.x.values && d2.y.values && d2.z.values) {
      const metrics = computeFloat64PointMetrics(
        point,
        'DUAL2_FLOAT64',
        { x: d2.x.values.val, y: d2.y.values.val, z: d2.z.values.val },
        { x: d2.x.values.du, y: d2.y.values.du, z: d2.z.values.du },
        { x: d2.x.values.dv, y: d2.y.values.dv, z: d2.z.values.dv },
        options
      );
      const ev = createEvidenceRecord({
        tier: 'VERIFIED_NUM',
        methodId: `${methodId}.dual2`,
        independenceLevel: 'SELF_CONSISTENCY',
        claimScope: 'POINT_VALUE',
        validityAssumptions: ['POINTWISE_DUAL2_FLOAT64_NO_INTERVAL_ENCLOSURE'],
        errorBound: 1e-12,
        limitations: ['UNCERTIFIED_FLOAT64_DERIVATIVES_NOT_INTERVAL_PROVEN'],
      });
      return Object.freeze({
        ok: true,
        status: metrics.isIllConditioned ? 'DEGRADED_CONDITIONING' : 'OK',
        value: metrics,
        errors: Object.freeze([]),
        warnings: Object.freeze(metrics.isIllConditioned ? ['ILL_CONDITIONED_METRIC', 'POINTWISE_FLOAT64_ONLY'] : ['POINTWISE_FLOAT64_ONLY']),
        evidence: ev,
      });
    }
  }

  // Path 3: Analytical Jet2 (explicitly non-certified: VERIFIED_NUM max)
  if (typeof map.evaluateJet2Analytical === 'function') {
    const j2 = map.evaluateJet2Analytical(point.u, point.v, validParams);
    if (j2.ok && j2.value) {
      const metrics = computeFloat64PointMetrics(
        point,
        'JET2_ANALYTICAL_FLOAT64',
        j2.value.position,
        j2.value.ru,
        j2.value.rv,
        options
      );
      const ev = createEvidenceRecord({
        tier: 'VERIFIED_NUM',
        methodId: `${methodId}.jet2`,
        independenceLevel: 'SELF_CONSISTENCY',
        claimScope: 'POINT_VALUE',
        validityAssumptions: ['POINTWISE_ANALYTICAL_JET2_FLOAT64'],
        errorBound: 1e-12,
        limitations: ['UNCERTIFIED_FLOAT64_DERIVATIVES_NOT_INTERVAL_PROVEN'],
      });
      return Object.freeze({
        ok: true,
        status: metrics.isIllConditioned ? 'DEGRADED_CONDITIONING' : 'OK',
        value: metrics,
        errors: Object.freeze([]),
        warnings: Object.freeze(metrics.isIllConditioned ? ['ILL_CONDITIONED_METRIC', 'POINTWISE_FLOAT64_ONLY'] : ['POINTWISE_FLOAT64_ONLY']),
        evidence: ev,
      });
    }
  }

  return Object.freeze({
    ok: false,
    status: 'OUT_OF_DOMAIN',
    value: null,
    errors: Object.freeze([
      makeDomainError(
        'INVALID_DOMAIN_BOUNDS',
        `GeometryMap "${map.id}" provides none of evaluateIntervalDual1, evaluateDual2, or evaluateJet2Analytical`
      ),
    ]),
    warnings: Object.freeze([]),
    evidence: makeNotEvaluatedEvidence(methodId, ['NO_DIFFERENTIABLE_EVALUATOR_AVAILABLE']),
  });
}
