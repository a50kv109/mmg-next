import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  validateDomainModel,
  verifyValidatedParamsForModel,
  type ComputeResult,
  type DeclaredSingularityLocus,
  type DomainModel,
  type EvidenceClaimScope,
  type EvidenceRecord,
  type GeometryMap,
  type Interval,
  type IntervalResult,
  type LocusDomainLocation,
  type LocusRegularityNature,
  type SingularityLocusKind,
  type ValidatedParams,
} from '@mmg-next/contracts';
import {
  assertValidEvidenceInvariant,
  createEvidenceRecord,
  getPromotedEvidenceProvenance,
  isEvidenceRecordValid,
  isValidCertificationProof,
  requestPromotion,
  requireScope,
  type TheoremRegistry,
} from '@mmg-next/evidence';
import {
  makeInterval,
  nextDown,
  nextUp,
  pointInterval,
} from '@mmg-next/numerics';
import { createHash } from 'node:crypto';
import {
  computeIntervalMetricsFromJet1,
  type DifferentialConditioningOptions,
  type IntervalBox2D,
  type IntervalDifferentialEvaluation,
  type RankIntervalBounds,
} from './differentialMetrics.js';

/**
 * Per-block regularity classification per M3 specification §5.
 * - CERTIFIED_REGULAR: interval arithmetic strictly proved det(g).lo > 0 and sigma2(J).lo > 0 everywhere on the box.
 * - DECLARED_SINGULAR: 0 in det(g) at leaf resolution on a box intersecting a declared Jacobian-singular locus.
 * - POTENTIALLY_SINGULAR: 0 in det(g) at leaf resolution on an UNDECLARED region (NOT treated as a proved singularity).
 * - UNRESOLVED: evaluation was not CERTIFIED (e.g. UNKNOWN / RANGE_REDUCTION_EXCEEDED) or budget exhausted before leaf resolution.
 */
export type BlockRegularityClass =
  | 'CERTIFIED_REGULAR'
  | 'DECLARED_SINGULAR'
  | 'POTENTIALLY_SINGULAR'
  | 'UNRESOLVED';

export interface RegularityBlockResult {
  readonly id: string;
  readonly box: IntervalBox2D;
  readonly depth: number;
  readonly classification: BlockRegularityClass;
  readonly matchedLocusIds: readonly string[];
  readonly detG: IntervalResult;
  readonly sigma1: IntervalResult;
  readonly sigma2: IntervalResult;
  readonly sinAngle: IntervalResult;
  readonly rankBounds: RankIntervalBounds;
  readonly isIllConditioned: boolean;
  readonly unresolvedReason?: string;
}

/**
 * Orthogonal verification status for spatial image smoothness at a locus where the
 * parametrization/chart Jacobian drops rank. Never inferred from Jacobian rank drop alone.
 */
export type ImageSmoothnessStatus =
  | 'IMAGE_SMOOTHNESS_DECLARED'
  | 'IMAGE_SMOOTHNESS_VERIFIED'
  | 'IMAGE_SMOOTHNESS_UNVERIFIED';

/**
 * Canonical claim-binding metadata tying an image smoothness proof to a specific
 * mathematical target and claim kind. Prevents cross-locus, cross-map, cross-domain,
 * and cross-claim replay of certificates.
 */
export interface ImageSmoothnessClaimBinding {
  readonly claim: 'IMAGE_SMOOTHNESS';
  readonly domainId: string;
  readonly mapId: string;
  readonly mapVersion: string;
  readonly locusId: string;
  readonly methodId: string;
  readonly requiredScope: EvidenceClaimScope;
}

/**
 * Computes the canonical SHA-256 digest binding an image smoothness claim to its
 * exact target (domainId, mapId, mapVersion, locusId, claim, methodId, requiredScope).
 *
 * NOTE: By itself this digest binds a certificate to its target; authenticity of a
 * `CERTIFIED` proof still requires verification by a trusted `smoothnessCertificateVerifier`.
 */
export function computeImageSmoothnessClaimDigest(
  binding: ImageSmoothnessClaimBinding
): string {
  const payload = JSON.stringify([
    'mmg-next:image-smoothness-claim-v1',
    binding.claim,
    binding.domainId,
    binding.mapId,
    binding.mapVersion,
    binding.locusId,
    binding.methodId,
    binding.requiredScope,
  ]);
  return createHash('sha256').update(payload).digest('hex');
}

/**
 * Optional host-provided verifier that authenticates `CERTIFIED` image smoothness
 * proofs against the exact expected claim binding. Without this verifier, a
 * `CERTIFIED` record (even one produced by `requestPromotion`) cannot be promoted
 * to `IMAGE_SMOOTHNESS_VERIFIED`.
 */
export type ImageSmoothnessCertificateVerifier = (
  proof: IndependentImageSmoothnessProof,
  expectedBinding: ImageSmoothnessClaimBinding
) => boolean;

/**
 * Optional host-provided verifier confirming that an authentic `PROVED` theorem
 * application is validly bound to `expectedBinding` (domain, map, mapVersion, locus, scope).
 */
export type ImageSmoothnessTheoremBindingVerifier = (
  proof: IndependentImageSmoothnessProof,
  expectedBinding: ImageSmoothnessClaimBinding
) => boolean;

/**
 * Optional independently verified proof of spatial image smoothness at a declared
 * coordinate chart rank-drop locus.
 *
 * `IMAGE_SMOOTHNESS_VERIFIED` is NEVER inferred from mere field presence or from
 * `requestPromotion` alone. All of the following are required:
 * 1. `isEvidenceRecordValid(evidence)` passes.
 * 2. `claim === 'IMAGE_SMOOTHNESS'` and `(domainId, mapId, mapVersion, locusId)` match exactly.
 * 3. `methodId === evidence.methodId`, non-empty, distinct from `geometry.analyzeMapRegularity`,
 *    and `evidence.independenceLevel !== 'SELF_CONSISTENCY'`.
 * 4. `requireScope(evidence, requiredScope)` passes for the locus geometry and domain compactness.
 * 5. Provenance authentication succeeds:
 *    - for `PROVED`: `assertValidEvidenceInvariant(evidence, smoothnessTheoremRegistry)` passes
 *      with a sealed `TheoremRegistry`, every `&`-separated theoremId is registered with a
 *      non-empty statement, `validityAssumptions` contains `THEOREM_VERIFIED:<id>`,
 *      `independenceLevel === 'ANALYTICAL_ORACLE'`, and `errorBound === 0`;
 *    - for `CERTIFIED`: `isValidCertificationProof` passes, `certificateDigest` is a 64-char hex
 *      SHA-256 matching `computeImageSmoothnessClaimDigest(expectedBinding)`,
 *      `validityAssumptions` contains `CERTIFIED_PROOF:<proofKind>`, and an injected
 *      `smoothnessCertificateVerifier(proof, expectedBinding)` explicitly returns `true`.
 */
export interface IndependentImageSmoothnessProof {
  readonly claim: 'IMAGE_SMOOTHNESS';
  readonly domainId: string;
  readonly mapId: string;
  readonly mapVersion: string;
  readonly locusId: string;
  readonly methodId: string;
  readonly evidence: EvidenceRecord;
}

export type LocusVerificationStatus =
  | 'CONFIRMED_SINGULAR_CERTIFIED'
  | 'CHART_RANK_DROP_CONFIRMED'
  | 'IMAGE_SMOOTHNESS_DECLARED'
  | 'IMAGE_SMOOTHNESS_VERIFIED'
  | 'IMAGE_SMOOTHNESS_UNVERIFIED'
  | 'CONSISTENT_NONTRANSVERSE_UNPROVED'
  | 'REGULAR_IMMERSION_CONFIRMED'
  | 'REFUTED_REGULAR'
  | 'UNVERIFIED_IMPLICIT_LOCUS'
  | 'UNRESOLVED';

export type LocusProofMethod =
  | 'EXACT_CERTIFIED_ZERO'
  | 'CERTIFIED_IVT_TANGENT_SIGN_CHANGE'
  | 'INTERVAL_EXCLUSION_REGULAR'
  | 'TANGENTIAL_ENCLOSURE_ONLY'
  | 'NONE';

export interface DeclaredLocusVerificationEntry {
  readonly locusId: string;
  readonly kind: SingularityLocusKind;
  readonly domainLocation: LocusDomainLocation;
  readonly expectedRegularity: LocusRegularityNature;
  readonly status: LocusVerificationStatus;
  readonly imageSmoothnessStatus?: ImageSmoothnessStatus;
  readonly imageSmoothnessEvidence?: EvidenceRecord;
  readonly proofMethod: LocusProofMethod;
  readonly witnessBracket?: IntervalBox2D;
  readonly minDetGLo: number;
  readonly maxDetGHi: number;
  readonly intersectingBoxCount: number;
  readonly notes: readonly string[];
}

export type RegularityDiscrepancyKind =
  | 'DECLARED_SINGULARITY_REFUTED_REGULAR'
  | 'UNDECLARED_CONFIRMED_SINGULARITY'
  | 'UNDECLARED_POTENTIAL_SINGULARITY'
  | 'DECLARED_REGULAR_IMMERSION_HAS_SINGULARITY'
  | 'UNVERIFIED_IMPLICIT_DECLARATION';

export interface RegularityDiscrepancy {
  readonly kind: RegularityDiscrepancyKind;
  readonly locusId?: string;
  readonly region?: IntervalBox2D;
  readonly proofMethod?: LocusProofMethod;
  readonly message: string;
}

export type GlobalRegularityVerdict =
  | 'CERTIFIED_REGULAR_ON_DOMAIN'
  | 'CERTIFIED_REGULAR_ON_SUBDOMAIN'
  | 'SINGULARITY_CONFIRMED'
  | 'CHART_DEGENERACY_ONLY_REGULAR_INTERIOR'
  | 'DECLARED_SINGULARITY_LOCALIZED'
  | 'POTENTIALLY_SINGULAR_UNDECLARED'
  | 'UNRESOLVED';

export type DomainCoverageKind = 'FULL_DOMAIN' | 'PARTIAL_SUBDOMAIN';

export interface RegularityBlockCounts {
  readonly total: number;
  readonly certifiedRegular: number;
  readonly declaredSingular: number;
  readonly potentiallySingular: number;
  readonly unresolved: number;
  readonly illConditionedRegular: number;
}

export interface RegularityAnalysisOptions extends DifferentialConditioningOptions {
  /** Initial uniform grid cells along u (default 8). */
  readonly initialGridU?: number;
  /** Initial uniform grid cells along v (default 8). */
  readonly initialGridV?: number;
  /** Maximum adaptive bisection depth per initial cell (default 14). */
  readonly maxDepth?: number;
  /** Target leaf box width along singular axes before stopping bisection (default 1e-3). */
  readonly minBoxWidth?: number;
  /** Hard upper bound on total leaf + active boxes to guarantee bounded runtime (default 2048). */
  readonly maxBoxes?: number;
  /**
   * Optional sub-rectangle strictly inside domain.parameterDomain.
   * When provided and strictly smaller than the full domain, claimScope is strictly capped
   * below COMPACT_DOMAIN so local regularity is never promoted to a global claim.
   */
  readonly subdomain?: IntervalBox2D;
  /**
   * Optional independently verified spatial image smoothness proofs keyed by locusId.
   * Without a qualifying independent proof, chart rank-drop poles always receive
   * `IMAGE_SMOOTHNESS_UNVERIFIED`.
   */
  readonly independentImageSmoothnessProofs?: readonly IndependentImageSmoothnessProof[];
  /**
   * Sealed `@mmg-next/evidence` TheoremRegistry used to verify `PROVED` image smoothness
   * records via `assertValidEvidenceInvariant`. Required for `PROVED` smoothness verification.
   */
  readonly smoothnessTheoremRegistry?: TheoremRegistry;
  /**
   * Optional trusted external verifier authenticating `CERTIFIED` image smoothness proofs
   * against their canonical claim binding. Required for `CERTIFIED` smoothness verification.
   */
  readonly smoothnessCertificateVerifier?: ImageSmoothnessCertificateVerifier;
  /**
   * Optional trusted external verifier providing additional host confirmation that a
   * `PROVED` image smoothness proof is validly bound to the target claim binding.
   */
  readonly smoothnessTheoremBindingVerifier?: ImageSmoothnessTheoremBindingVerifier;
}

export interface RegularityAnalysisReport {
  readonly domainId: string;
  readonly mapId: string;
  readonly mapVersion: string;
  readonly inspectedRegion: IntervalBox2D;
  readonly coverage: DomainCoverageKind;
  readonly inspectedAreaFraction: number;
  readonly verdict: GlobalRegularityVerdict;
  readonly counts: RegularityBlockCounts;
  readonly blocks: readonly RegularityBlockResult[];
  readonly unresolvedBlocks: readonly RegularityBlockResult[];
  readonly declaredLocusVerifications: readonly DeclaredLocusVerificationEntry[];
  readonly discrepancies: readonly RegularityDiscrepancy[];
  readonly minCertifiedDetG: number | null;
  readonly minCertifiedSigma2: number | null;
  readonly complementCertifiedRegular: boolean;
  readonly evidence: EvidenceRecord;
}

const DEFAULT_GRID_U = 8;
const DEFAULT_GRID_V = 8;
const DEFAULT_MAX_DEPTH = 14;
const DEFAULT_MIN_BOX_WIDTH = 1e-3;
const DEFAULT_MAX_BOXES = 2048;

function intervalsOverlap(a: Interval, b: Interval): boolean {
  return a.lo <= b.hi && b.lo <= a.hi;
}

function constantEnclosure(val: number): Interval {
  if (val === 0) return { lo: 0, hi: 0 };
  return { lo: nextDown(val), hi: nextUp(val) };
}

function getLocusFootprintBox(
  locus: DeclaredSingularityLocus,
  domainBox: IntervalBox2D
): IntervalBox2D | null {
  const c = locus.parameterConstraint;
  switch (c.kind) {
    case 'ISOPARAM_CONSTANT': {
      const enc = constantEnclosure(c.value);
      return c.axis === 'u'
        ? { u: enc, v: domainBox.v }
        : { u: domainBox.u, v: enc };
    }
    case 'ISOPARAM_INTERVAL': {
      const range: Interval = { lo: c.range.lo, hi: c.range.hi };
      return c.axis === 'u'
        ? { u: range, v: domainBox.v }
        : { u: domainBox.u, v: range };
    }
    case 'POINT': {
      return {
        u: constantEnclosure(c.u),
        v: constantEnclosure(c.v),
      };
    }
    case 'IMPLICIT_DESCRIPTION':
      return null;
  }
}

function boxIntersectsLocus(
  box: IntervalBox2D,
  locus: DeclaredSingularityLocus,
  domainBox: IntervalBox2D
): boolean {
  const footprint = getLocusFootprintBox(locus, domainBox);
  if (!footprint) return false;
  return intervalsOverlap(box.u, footprint.u) && intervalsOverlap(box.v, footprint.v);
}

function isJacobianSingularLocus(locus: DeclaredSingularityLocus): boolean {
  return (
    locus.expectedRegularity === 'SINGULAR_JACOBIAN_ZERO' ||
    locus.expectedRegularity === 'CHART_SINGULARITY_SMOOTH_IMAGE'
  );
}

function isExactZeroInterval(iv: IntervalResult): boolean {
  return (
    iv.status === 'VALID' &&
    iv.certification === 'CERTIFIED' &&
    iv.interval !== null &&
    iv.interval.lo === 0 &&
    iv.interval.hi === 0
  );
}

function isStrictlyPositiveInterval(iv: IntervalResult): boolean {
  return (
    iv.status === 'VALID' &&
    iv.certification === 'CERTIFIED' &&
    iv.interval !== null &&
    iv.interval.lo > 0
  );
}

function isStrictlyNegativeInterval(iv: IntervalResult): boolean {
  return (
    iv.status === 'VALID' &&
    iv.certification === 'CERTIFIED' &&
    iv.interval !== null &&
    iv.interval.hi < 0
  );
}

function hasCertifiedOppositeSign(a: IntervalResult, b: IntervalResult): boolean {
  return (
    (isStrictlyPositiveInterval(a) && isStrictlyNegativeInterval(b)) ||
    (isStrictlyNegativeInterval(a) && isStrictlyPositiveInterval(b))
  );
}

/**
 * Independent certified witness check for rank(J) < 2 inside a box via:
 * 1. Exact certified zero det(g) = [0, 0] on a slice/point, OR
 * 2. Certified 1D Intermediate Value Theorem (IVT) on a tangent vector column:
 *    if along a fixed coordinate slice (e.g. u = u0), two of the three components of ru(u0, v)
 *    are identically [0, 0] across [vLo, vHi] and the remaining component strictly changes sign
 *    between vLo and vHi (all in certified interval arithmetic), then by IVT there strictly exists
 *    v* in (vLo, vHi) with ru(u0, v*) = (0, 0, 0) => rank(J(u0, v*)) <= 1 < 2.
 *    Symmetrically checked for rv(u, v0) along [uLo, uHi].
 */
function attemptCertifiedSingularityWitness<P extends Record<string, unknown>>(
  map: GeometryMap<P>,
  params: ValidatedParams<P>,
  bracket: IntervalBox2D,
  domainBox: IntervalBox2D
): {
  readonly confirmed: boolean;
  readonly proofMethod: LocusProofMethod;
  readonly witnessBracket?: IntervalBox2D;
  readonly note: string;
} {
  if (typeof map.evaluateIntervalDual1 !== 'function') {
    return { confirmed: false, proofMethod: 'NONE', note: 'NO_INTERVAL_DUAL1' };
  }

  // Candidate u0 values inside inspected u-span (prefer exact 0, pi/2, pi, 3pi/2 if inside)
  const uCandidates: number[] = [];
  for (const c of [0, 0.5 * (bracket.u.lo + bracket.u.hi), bracket.u.lo, bracket.u.hi, 0.5 * (domainBox.u.lo + domainBox.u.hi)]) {
    if (c >= domainBox.u.lo && c <= domainBox.u.hi && !uCandidates.includes(c)) {
      uCandidates.push(c);
    }
  }

  const vLo = bracket.v.lo;
  const vHi = bracket.v.hi;

  // Check exact zero at vLo == vHi (e.g. Sphere North Pole v = 0)
  if (vLo === vHi) {
    const u0 = uCandidates[0] ?? 0.5 * (bracket.u.lo + bracket.u.hi);
    const jet = map.evaluateIntervalDual1(pointInterval(u0), pointInterval(vLo), params);
    const metrics = computeIntervalMetricsFromJet1({ u: { lo: u0, hi: u0 }, v: { lo: vLo, hi: vLo } }, jet);
    if (isExactZeroInterval(metrics.firstFundamentalForm.detG)) {
      return {
        confirmed: true,
        proofMethod: 'EXACT_CERTIFIED_ZERO',
        witnessBracket: { u: { lo: u0, hi: u0 }, v: { lo: vLo, hi: vLo } },
        note: `Certified exact det(g) = [0, 0] at (u=${u0}, v=${vLo})`,
      };
    }
  }

  // Check 1D IVT sign-change on ru(u0, v) across [vLo, vHi]
  if (vLo < vHi) {
    const vRangeIv = makeInterval(vLo, vHi);
    const vLoIv = pointInterval(vLo);
    const vHiIv = pointInterval(vHi);

    for (const u0 of uCandidates) {
      const u0Iv = pointInterval(u0);
      const jetSpan = map.evaluateIntervalDual1(u0Iv, vRangeIv, params);
      if (!jetSpan.ok || jetSpan.certification !== 'CERTIFIED') continue;

      const ruSpan: readonly [IntervalResult, IntervalResult, IntervalResult] = [
        jetSpan.x.du,
        jetSpan.y.du,
        jetSpan.z.du,
      ];

      // Exact zero everywhere on the slice?
      if (ruSpan.every(isExactZeroInterval)) {
        return {
          confirmed: true,
          proofMethod: 'EXACT_CERTIFIED_ZERO',
          witnessBracket: { u: { lo: u0, hi: u0 }, v: { lo: vLo, hi: vHi } },
          note: `Certified exact ru = (0,0,0) across v in [${vLo}, ${vHi}] at u=${u0}`,
        };
      }

      // Check if two components of ru are identically [0, 0] and the 3rd strictly changes sign
      const zeroIndices = [0, 1, 2].filter((idx) => isExactZeroInterval(ruSpan[idx]!));
      if (zeroIndices.length === 2) {
        const activeIdx = [0, 1, 2].find((idx) => !zeroIndices.includes(idx))!;
        const jetLo = map.evaluateIntervalDual1(u0Iv, vLoIv, params);
        const jetHi = map.evaluateIntervalDual1(u0Iv, vHiIv, params);
        if (
          jetLo.ok &&
          jetHi.ok &&
          jetLo.certification === 'CERTIFIED' &&
          jetHi.certification === 'CERTIFIED'
        ) {
          const compLo = [jetLo.x.du, jetLo.y.du, jetLo.z.du][activeIdx]!;
          const compHi = [jetHi.x.du, jetHi.y.du, jetHi.z.du][activeIdx]!;
          if (hasCertifiedOppositeSign(compLo, compHi)) {
            const axisName = ['x', 'y', 'z'][activeIdx];
            return {
              confirmed: true,
              proofMethod: 'CERTIFIED_IVT_TANGENT_SIGN_CHANGE',
              witnessBracket: { u: { lo: u0, hi: u0 }, v: { lo: vLo, hi: vHi } },
              note: `Certified IVT sign-change on ru_${axisName}(u=${u0}, v) across v in [${vLo}, ${vHi}] with other two ru components identically [0, 0]`,
            };
          }
        }
      }
    }
  }

  // Symmetric check: 1D IVT sign-change on rv(u, v0) across [uLo, uHi]
  const uLo = bracket.u.lo;
  const uHi = bracket.u.hi;
  const vCandidates: number[] = [];
  for (const c of [0, 0.5 * (bracket.v.lo + bracket.v.hi), bracket.v.lo, bracket.v.hi]) {
    if (c >= domainBox.v.lo && c <= domainBox.v.hi && !vCandidates.includes(c)) {
      vCandidates.push(c);
    }
  }

  if (uLo < uHi) {
    const uRangeIv = makeInterval(uLo, uHi);
    const uLoIv = pointInterval(uLo);
    const uHiIv = pointInterval(uHi);

    for (const v0 of vCandidates) {
      const v0Iv = pointInterval(v0);
      const jetSpan = map.evaluateIntervalDual1(uRangeIv, v0Iv, params);
      if (!jetSpan.ok || jetSpan.certification !== 'CERTIFIED') continue;

      const rvSpan: readonly [IntervalResult, IntervalResult, IntervalResult] = [
        jetSpan.x.dv,
        jetSpan.y.dv,
        jetSpan.z.dv,
      ];

      if (rvSpan.every(isExactZeroInterval)) {
        return {
          confirmed: true,
          proofMethod: 'EXACT_CERTIFIED_ZERO',
          witnessBracket: { u: { lo: uLo, hi: uHi }, v: { lo: v0, hi: v0 } },
          note: `Certified exact rv = (0,0,0) across u in [${uLo}, ${uHi}] at v=${v0}`,
        };
      }

      const zeroIndices = [0, 1, 2].filter((idx) => isExactZeroInterval(rvSpan[idx]!));
      if (zeroIndices.length === 2) {
        const activeIdx = [0, 1, 2].find((idx) => !zeroIndices.includes(idx))!;
        const jetLo = map.evaluateIntervalDual1(uLoIv, v0Iv, params);
        const jetHi = map.evaluateIntervalDual1(uHiIv, v0Iv, params);
        if (
          jetLo.ok &&
          jetHi.ok &&
          jetLo.certification === 'CERTIFIED' &&
          jetHi.certification === 'CERTIFIED'
        ) {
          const compLo = [jetLo.x.dv, jetLo.y.dv, jetLo.z.dv][activeIdx]!;
          const compHi = [jetHi.x.dv, jetHi.y.dv, jetHi.z.dv][activeIdx]!;
          if (hasCertifiedOppositeSign(compLo, compHi)) {
            const axisName = ['x', 'y', 'z'][activeIdx];
            return {
              confirmed: true,
              proofMethod: 'CERTIFIED_IVT_TANGENT_SIGN_CHANGE',
              witnessBracket: { u: { lo: uLo, hi: uHi }, v: { lo: v0, hi: v0 } },
              note: `Certified IVT sign-change on rv_${axisName}(u, v=${v0}) across u in [${uLo}, ${uHi}] with other two rv components identically [0, 0]`,
            };
          }
        }
      }
    }
  }

  return {
    confirmed: false,
    proofMethod: 'TANGENTIAL_ENCLOSURE_ONLY',
    note: 'Interval enclosure contains 0 without a transverse 1D tangent sign change (non-transverse / tangential contact or multi-dimensional degeneracy)',
  };
}

interface PendingBox {
  readonly box: IntervalBox2D;
  readonly depth: number;
  readonly evalData: IntervalDifferentialEvaluation;
}

function splitBoxAlongAxis(
  box: IntervalBox2D,
  axis: 'u' | 'v'
): readonly [IntervalBox2D, IntervalBox2D] {
  if (axis === 'u') {
    const mid = 0.5 * (box.u.lo + box.u.hi);
    return [
      { u: { lo: box.u.lo, hi: mid }, v: box.v },
      { u: { lo: mid, hi: box.u.hi }, v: box.v },
    ];
  }
  const mid = 0.5 * (box.v.lo + box.v.hi);
  return [
    { u: box.u, v: { lo: box.v.lo, hi: mid } },
    { u: box.u, v: { lo: mid, hi: box.v.hi } },
  ];
}

function evalBoxFast<P extends Record<string, unknown>>(
  map: GeometryMap<P>,
  params: ValidatedParams<P>,
  box: IntervalBox2D,
  options?: DifferentialConditioningOptions
): IntervalDifferentialEvaluation {
  const jet = map.evaluateIntervalDual1!(
    makeInterval(box.u.lo, box.u.hi),
    makeInterval(box.v.lo, box.v.hi),
    params
  );
  return computeIntervalMetricsFromJet1(box, jet, options);
}

/**
 * Adaptive directional split selection:
 * Prefers a split axis (u or v) that immediately certifies at least one half as CERTIFIED_REGULAR
 * (dramatically accelerating localization of 1D isoparametric singular curves like v = const without
 * exponential fragmentation along the regular axis). Falls back to bisecting the widest normalized axis.
 * Both halves ALWAYS form an exact, gap-free closed partition of the parent box.
 */
function chooseAdaptiveSplit<P extends Record<string, unknown>>(
  map: GeometryMap<P>,
  params: ValidatedParams<P>,
  box: IntervalBox2D,
  domainSpanU: number,
  domainSpanV: number,
  minBoxWidth: number,
  options?: DifferentialConditioningOptions
): readonly [
  { readonly box: IntervalBox2D; readonly evalData: IntervalDifferentialEvaluation },
  { readonly box: IntervalBox2D; readonly evalData: IntervalDifferentialEvaluation },
] | null {
  const widthU = box.u.hi - box.u.lo;
  const widthV = box.v.hi - box.v.lo;
  const canSplitU = widthU > minBoxWidth && 0.5 * (box.u.lo + box.u.hi) > box.u.lo && 0.5 * (box.u.lo + box.u.hi) < box.u.hi;
  const canSplitV = widthV > minBoxWidth && 0.5 * (box.v.lo + box.v.hi) > box.v.lo && 0.5 * (box.v.lo + box.v.hi) < box.v.hi;

  if (!canSplitU && !canSplitV) return null;

  if (canSplitU && !canSplitV) {
    const [b1, b2] = splitBoxAlongAxis(box, 'u');
    return [
      { box: b1, evalData: evalBoxFast(map, params, b1, options) },
      { box: b2, evalData: evalBoxFast(map, params, b2, options) },
    ];
  }
  if (canSplitV && !canSplitU) {
    const [b1, b2] = splitBoxAlongAxis(box, 'v');
    return [
      { box: b1, evalData: evalBoxFast(map, params, b1, options) },
      { box: b2, evalData: evalBoxFast(map, params, b2, options) },
    ];
  }

  // Both axes splittable: try V split and U split; prefer any split that certifies >= 1 child!
  const [v1, v2] = splitBoxAlongAxis(box, 'v');
  const v1Eval = evalBoxFast(map, params, v1, options);
  const v2Eval = evalBoxFast(map, params, v2, options);
  const vCertCount = (v1Eval.indicators.isCertifiedRank2 ? 1 : 0) + (v2Eval.indicators.isCertifiedRank2 ? 1 : 0);

  if (vCertCount === 2) {
    return [
      { box: v1, evalData: v1Eval },
      { box: v2, evalData: v2Eval },
    ];
  }

  const [u1, u2] = splitBoxAlongAxis(box, 'u');
  const u1Eval = evalBoxFast(map, params, u1, options);
  const u2Eval = evalBoxFast(map, params, u2, options);
  const uCertCount = (u1Eval.indicators.isCertifiedRank2 ? 1 : 0) + (u2Eval.indicators.isCertifiedRank2 ? 1 : 0);

  if (vCertCount > uCertCount) {
    return [
      { box: v1, evalData: v1Eval },
      { box: v2, evalData: v2Eval },
    ];
  }
  if (uCertCount > vCertCount) {
    return [
      { box: u1, evalData: u1Eval },
      { box: u2, evalData: u2Eval },
    ];
  }

  // Tie-breaker: compare tighter worst detG.hi, then wider normalized axis
  const vMinHi = Math.min(
    v1Eval.firstFundamentalForm.detG.interval?.hi ?? Number.POSITIVE_INFINITY,
    v2Eval.firstFundamentalForm.detG.interval?.hi ?? Number.POSITIVE_INFINITY
  );
  const uMinHi = Math.min(
    u1Eval.firstFundamentalForm.detG.interval?.hi ?? Number.POSITIVE_INFINITY,
    u2Eval.firstFundamentalForm.detG.interval?.hi ?? Number.POSITIVE_INFINITY
  );

  if (vMinHi < uMinHi * 0.9) {
    return [
      { box: v1, evalData: v1Eval },
      { box: v2, evalData: v2Eval },
    ];
  }
  if (uMinHi < vMinHi * 0.9) {
    return [
      { box: u1, evalData: u1Eval },
      { box: u2, evalData: u2Eval },
    ];
  }

  const normU = domainSpanU > 0 ? widthU / domainSpanU : widthU;
  const normV = domainSpanV > 0 ? widthV / domainSpanV : widthV;
  if (normV >= normU) {
    return [
      { box: v1, evalData: v1Eval },
      { box: v2, evalData: v2Eval },
    ];
  }
  return [
    { box: u1, evalData: u1Eval },
    { box: u2, evalData: u2Eval },
  ];
}

function makeLeafBlock(
  index: number,
  box: IntervalBox2D,
  depth: number,
  classification: BlockRegularityClass,
  matchedLocusIds: readonly string[],
  evalData: IntervalDifferentialEvaluation,
  unresolvedReason?: string
): RegularityBlockResult {
  const base: {
    id: string;
    box: IntervalBox2D;
    depth: number;
    classification: BlockRegularityClass;
    matchedLocusIds: readonly string[];
    detG: IntervalResult;
    sigma1: IntervalResult;
    sigma2: IntervalResult;
    sinAngle: IntervalResult;
    rankBounds: RankIntervalBounds;
    isIllConditioned: boolean;
    unresolvedReason?: string;
  } = {
    id: `blk-${index}`,
    box: Object.freeze({
      u: Object.freeze({ lo: box.u.lo, hi: box.u.hi }),
      v: Object.freeze({ lo: box.v.lo, hi: box.v.hi }),
    }),
    depth,
    classification,
    matchedLocusIds: Object.freeze([...matchedLocusIds]),
    detG: evalData.firstFundamentalForm.detG,
    sigma1: evalData.indicators.sigma1,
    sigma2: evalData.indicators.sigma2,
    sinAngle: evalData.indicators.sinAngle,
    rankBounds: evalData.indicators.rankBounds,
    isIllConditioned: evalData.indicators.isIllConditioned,
  };
  if (unresolvedReason !== undefined) {
    base.unresolvedReason = unresolvedReason;
  }
  return Object.freeze(base);
}

/**
 * Certified adaptive interval regularity and critical-locus verification engine for
 * a parametric GeometryMap F: Omega -> R^3 over a DomainModel.
 *
 * Guarantees:
 * 1. Never certifies regularity from pointwise sampling or uncertified float64 math.
 * 2. Never treats 0 in det(g) alone as a proved singularity (requires exact zero or IVT sign-change).
 * 3. Independently verifies every declared locus in map.getDeclaredSingularities(params) and reports discrepancies.
 * 4. Strictly scopes Evidence claims to the actually verified domain coverage (never escalates partial subdomains).
 */
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

function requiredScopeForChartPole(
  locus: DeclaredSingularityLocus,
  domainCompactness: DomainModel['compactness']
): EvidenceClaimScope {
  if (locus.parameterConstraint.kind === 'POINT') {
    return 'POINT_VALUE';
  }
  return domainCompactness === 'COMPACT' ? 'COMPACT_DOMAIN' : 'FINITE_MESH_COMPLEX';
}

interface SingleSmoothnessProofOutcome {
  readonly verified: boolean;
  readonly methodKey: string;
  readonly tierRank: number;
  readonly artifactId: string;
  readonly code?: string;
  readonly evidence?: EvidenceRecord;
  readonly note: string;
}

function evaluateSingleChartPoleSmoothnessProof(
  proof: IndependentImageSmoothnessProof,
  locus: DeclaredSingularityLocus,
  domain: DomainModel,
  map: Pick<GeometryMap<Record<string, unknown>>, 'id' | 'version'>,
  regularityMethodId: string,
  options: RegularityAnalysisOptions | undefined
): SingleSmoothnessProofOutcome {
  const methodKey =
    typeof proof.methodId === 'string' && proof.methodId.trim().length > 0
      ? proof.methodId
      : typeof proof.evidence?.methodId === 'string'
        ? proof.evidence.methodId
        : '<empty>';

  const reject = (code: string, detail: string, includeEvidence: boolean): SingleSmoothnessProofOutcome => ({
    verified: false,
    methodKey,
    tierRank: 0,
    artifactId: '',
    code,
    ...(includeEvidence ? { evidence: proof.evidence } : {}),
    note: `IMAGE_SMOOTHNESS_DECLARED (${code}): ${detail}`,
  });

  // 1. Structural & contract validity of EvidenceRecord (via @mmg-next/evidence)
  if (!isEvidenceRecordValid(proof.evidence)) {
    return reject(
      'SMOOTHNESS_EVIDENCE_INVALID',
      'Provided EvidenceRecord failed @mmg-next/evidence isEvidenceRecordValid checks.',
      false
    );
  }

  const ev = proof.evidence;
  const requiredScope = requiredScopeForChartPole(locus, domain.compactness);

  // 2. Claim-kind and target binding (domain, map, mapVersion, locus)
  if (
    proof.claim !== 'IMAGE_SMOOTHNESS' ||
    proof.domainId !== domain.id ||
    proof.mapId !== map.id ||
    proof.mapVersion !== map.version ||
    proof.locusId !== locus.id
  ) {
    return reject(
      'SMOOTHNESS_CLAIM_BINDING_MISMATCH',
      'Proof claim metadata does not match target (IMAGE_SMOOTHNESS, domainId, mapId, mapVersion, locusId).',
      true
    );
  }

  // 3. Strict methodId consistency & independence from regularity analyzer
  if (
    typeof proof.methodId !== 'string' ||
    proof.methodId.trim().length === 0 ||
    proof.methodId !== ev.methodId
  ) {
    return reject(
      'SMOOTHNESS_METHOD_ID_MISMATCH',
      'proof.methodId must be non-empty and match evidence.methodId exactly.',
      true
    );
  }

  if (proof.methodId === regularityMethodId) {
    return reject(
      'SMOOTHNESS_METHOD_NOT_INDEPENDENT',
      `Smoothness proof methodId "${proof.methodId}" must differ from regularity analyzer "${regularityMethodId}".`,
      true
    );
  }

  if (ev.independenceLevel === 'SELF_CONSISTENCY') {
    return reject(
      'SMOOTHNESS_SELF_CONSISTENT_ONLY',
      'Smoothness proof independenceLevel must be stronger than SELF_CONSISTENCY.',
      true
    );
  }

  // 4. Claim scope gate (via @mmg-next/evidence requireScope)
  const scopeCheck = requireScope(ev, requiredScope);
  if (!scopeCheck.allowed) {
    return reject(
      'SMOOTHNESS_SCOPE_UNMET',
      scopeCheck.reason ?? `Evidence claimScope does not meet required "${requiredScope}".`,
      true
    );
  }

  const expectedBinding: ImageSmoothnessClaimBinding = Object.freeze({
    claim: 'IMAGE_SMOOTHNESS',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    locusId: locus.id,
    methodId: proof.methodId,
    requiredScope,
  });
  const expectedDigest = computeImageSmoothnessClaimDigest(expectedBinding);

  // 5. Unforgeable requestPromotion provenance check (R-1)
  // Plain frozen objects — even with forged marker strings — are NOT in the private WeakMap.
  const provenance = getPromotedEvidenceProvenance(ev);
  if (!provenance || provenance.tier !== ev.tier) {
    return reject(
      'SMOOTHNESS_PROVENANCE_UNAUTHENTICATED',
      'EvidenceRecord was not authentically produced by @mmg-next/evidence requestPromotion.',
      true
    );
  }

  // 6. Tier-specific provenance & target claim-binding checks (D-3)
  if (ev.tier === 'PROVED') {
    if (!options?.smoothnessTheoremRegistry) {
      return reject(
        'SMOOTHNESS_THEOREM_REGISTRY_MISSING',
        'PROVED smoothness evidence requires a sealed TheoremRegistry in options.smoothnessTheoremRegistry.',
        true
      );
    }

    try {
      assertValidEvidenceInvariant(ev, options.smoothnessTheoremRegistry);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Theorem registry validation failed';
      return reject('SMOOTHNESS_THEOREM_UNVERIFIED', msg, true);
    }

    if (provenance.theoremId !== ev.theoremId) {
      return reject(
        'SMOOTHNESS_PROVENANCE_UNAUTHENTICATED',
        'PROVED theoremId does not match authenticated requestPromotion provenance.',
        true
      );
    }

    if (ev.independenceLevel !== 'ANALYTICAL_ORACLE' || ev.errorBound !== 0) {
      return reject(
        'SMOOTHNESS_PROVED_INVARIANT_MISMATCH',
        'PROVED smoothness evidence must carry independenceLevel=ANALYTICAL_ORACLE and errorBound=0.',
        true
      );
    }

    const theoremParts = (ev.theoremId ?? '')
      .split('&')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (theoremParts.length === 0) {
      return reject(
        'SMOOTHNESS_THEOREM_ID_EMPTY',
        'PROVED smoothness evidence has an empty theoremId.',
        true
      );
    }

    for (const part of theoremParts) {
      const entry = options.smoothnessTheoremRegistry.get(part);
      if (!entry || entry.statement.trim().length === 0) {
        return reject(
          'SMOOTHNESS_THEOREM_ENTRY_INVALID',
          `Registered theorem "${part}" is missing or has an empty statement.`,
          true
        );
      }
      if (!ev.validityAssumptions.includes(`THEOREM_VERIFIED:${part}`)) {
        return reject(
          'SMOOTHNESS_THEOREM_PROMOTION_MISSING',
          `EvidenceRecord lacks THEOREM_VERIFIED:${part} marker produced by requestPromotion.`,
          true
        );
      }
    }

    // Separate target-binding check (prevents re-wrapping valid PROVED records across targets)
    if (
      typeof provenance.claimBindingDigest !== 'string' ||
      !SHA256_HEX_PATTERN.test(provenance.claimBindingDigest) ||
      provenance.claimBindingDigest !== expectedDigest
    ) {
      return reject(
        'SMOOTHNESS_PROVED_BINDING_MISMATCH',
        'PROVED EvidenceRecord provenance lacks a matching canonical claimBindingDigest for this target (domainId, mapId, mapVersion, locusId, methodId, requiredScope).',
        true
      );
    }

    if (typeof options?.smoothnessTheoremBindingVerifier === 'function') {
      let bindingAccepted = false;
      try {
        bindingAccepted =
          options.smoothnessTheoremBindingVerifier(proof, expectedBinding) === true;
      } catch {
        bindingAccepted = false;
      }
      if (!bindingAccepted) {
        return reject(
          'SMOOTHNESS_PROVED_BINDING_VERIFIER_REJECTED',
          'smoothnessTheoremBindingVerifier rejected the PROVED claim binding for this target.',
          true
        );
      }
    }

    return {
      verified: true,
      methodKey,
      tierRank: 2,
      artifactId: `${ev.theoremId}:${provenance.claimBindingDigest}`,
      evidence: ev,
      note: `IMAGE_SMOOTHNESS_VERIFIED: Independently proved via sealed TheoremRegistry (${ev.theoremId}, scope=${ev.claimScope}).`,
    };
  }

  if (ev.tier === 'CERTIFIED') {
    if (!isValidCertificationProof(ev.certificationProof)) {
      return reject(
        'SMOOTHNESS_CERT_PROOF_INVALID',
        'CERTIFIED smoothness evidence failed isValidCertificationProof.',
        true
      );
    }

    const cert = ev.certificationProof;
    if (
      provenance.proofKind !== cert.proofKind ||
      provenance.certificateDigest !== cert.certificateDigest
    ) {
      return reject(
        'SMOOTHNESS_PROVENANCE_UNAUTHENTICATED',
        'CERTIFIED proof metadata does not match authenticated requestPromotion provenance.',
        true
      );
    }

    if (!ev.validityAssumptions.includes(`CERTIFIED_PROOF:${cert.proofKind}`)) {
      return reject(
        'SMOOTHNESS_CERT_PROMOTION_MISSING',
        `EvidenceRecord lacks CERTIFIED_PROOF:${cert.proofKind} marker produced by requestPromotion.`,
        true
      );
    }

    if (!SHA256_HEX_PATTERN.test(cert.certificateDigest) || cert.certificateDigest !== expectedDigest) {
      return reject(
        'SMOOTHNESS_CERT_DIGEST_MISMATCH',
        'certificateDigest does not match the canonical SHA-256 claim binding digest for this locus/map/domain.',
        true
      );
    }

    if (
      provenance.claimBindingDigest !== undefined &&
      provenance.claimBindingDigest !== expectedDigest
    ) {
      return reject(
        'SMOOTHNESS_CERT_DIGEST_MISMATCH',
        'Authenticated claimBindingDigest does not match the expected canonical claim binding for this target.',
        true
      );
    }

    if (typeof options?.smoothnessCertificateVerifier !== 'function') {
      return reject(
        'SMOOTHNESS_CERT_VERIFIER_MISSING',
        'No trusted smoothnessCertificateVerifier supplied; CERTIFIED digest is not self-authenticating.',
        true
      );
    }

    let verifierAccepted = false;
    try {
      verifierAccepted = options.smoothnessCertificateVerifier(proof, expectedBinding) === true;
    } catch {
      verifierAccepted = false;
    }
    if (!verifierAccepted) {
      return reject(
        'SMOOTHNESS_CERT_VERIFIER_REJECTED',
        'smoothnessCertificateVerifier rejected the certificate authenticity for this claim binding.',
        true
      );
    }

    return {
      verified: true,
      methodKey,
      tierRank: 1,
      artifactId: cert.certificateDigest,
      evidence: ev,
      note: `IMAGE_SMOOTHNESS_VERIFIED: Independently certified and verified via smoothnessCertificateVerifier (${proof.methodId}, scope=${ev.claimScope}).`,
    };
  }

  return reject(
    'SMOOTHNESS_TIER_INSUFFICIENT',
    `Evidence tier "${ev.tier}" is insufficient for IMAGE_SMOOTHNESS_VERIFIED (requires authenticated PROVED or CERTIFIED).`,
    true
  );
}

/**
 * Order-independent resolver evaluating ALL smoothness proofs matching `locus.id` (D-1):
 * - Never stops at the first invalid or first valid proof.
 * - Detects self-contradiction when the same `(locusId, methodId)` has both a verified
 *   proof and a rejected proof, deterministically returning `IMAGE_SMOOTHNESS_DECLARED`
 *   with `SMOOTHNESS_PROOF_CONFLICT`.
 * - When multiple distinct proofs are valid (and non-conflicting), selects the canonical
 *   winner deterministically: `PROVED` over `CERTIFIED`, then lexicographical `methodKey`,
 *   then lexicographical `artifactId`.
 * - Always records rejected duplicate diagnostics deterministically in `note`.
 */
function resolveChartPoleImageSmoothness(
  locus: DeclaredSingularityLocus,
  domain: DomainModel,
  map: Pick<GeometryMap<Record<string, unknown>>, 'id' | 'version'>,
  regularityMethodId: string,
  options: RegularityAnalysisOptions | undefined
): {
  readonly status: ImageSmoothnessStatus;
  readonly evidence?: EvidenceRecord;
  readonly note: string;
} {
  const matchingProofs = (options?.independentImageSmoothnessProofs ?? []).filter(
    (p) => p.locusId === locus.id
  );
  if (matchingProofs.length === 0) {
    return {
      status: 'IMAGE_SMOOTHNESS_UNVERIFIED',
      note: 'IMAGE_SMOOTHNESS_UNVERIFIED: Spatial image smoothness at coordinate pole lacks independent atlas cross-verification.',
    };
  }

  const outcomes = matchingProofs.map((proof) =>
    evaluateSingleChartPoleSmoothnessProof(
      proof,
      locus,
      domain,
      map,
      regularityMethodId,
      options
    )
  );

  const verified = outcomes.filter((o) => o.verified);
  const rejected = outcomes.filter((o) => !o.verified);

  const formatRejectedSummary = (items: readonly SingleSmoothnessProofOutcome[]): string =>
    [...items]
      .map((r) => `${r.methodKey}:${r.code ?? 'REJECTED'}`)
      .sort()
      .join(', ');

  if (verified.length === 0) {
    const sortedRejected = [...rejected].sort((a, b) =>
      a.methodKey !== b.methodKey
        ? a.methodKey.localeCompare(b.methodKey)
        : (a.code ?? '').localeCompare(b.code ?? '')
    );
    const primary = sortedRejected[0]!;
    const duplicateSuffix =
      sortedRejected.length > 1
        ? ` [All rejected (${sortedRejected.length}): ${formatRejectedSummary(sortedRejected)}]`
        : '';
    return {
      status: 'IMAGE_SMOOTHNESS_DECLARED',
      ...(primary.evidence ? { evidence: primary.evidence } : {}),
      note: `${primary.note}${duplicateSuffix}`,
    };
  }

  // Deterministic conflict check: same (locusId, methodId) both verified and rejected
  const verifiedMethods = new Set(verified.map((v) => v.methodKey));
  const conflictingRejected = rejected.filter((r) => verifiedMethods.has(r.methodKey));
  if (conflictingRejected.length > 0) {
    const conflictMethods = [...new Set(conflictingRejected.map((r) => r.methodKey))].sort();
    return {
      status: 'IMAGE_SMOOTHNESS_DECLARED',
      note: `IMAGE_SMOOTHNESS_DECLARED (SMOOTHNESS_PROOF_CONFLICT): Conflicting verified and rejected proofs for methodId [${conflictMethods.join(', ')}] on locus "${locus.id}". [Rejected: ${formatRejectedSummary(rejected)}]`,
    };
  }

  // Canonical order-independent selection among valid proofs
  const sortedVerified = [...verified].sort((a, b) => {
    if (b.tierRank !== a.tierRank) return b.tierRank - a.tierRank;
    if (a.methodKey !== b.methodKey) return a.methodKey.localeCompare(b.methodKey);
    return a.artifactId.localeCompare(b.artifactId);
  });
  const winner = sortedVerified[0]!;
  const extraParts: string[] = [];
  if (sortedVerified.length > 1) {
    extraParts.push(`Additional valid proofs: ${sortedVerified.length - 1}`);
  }
  if (rejected.length > 0) {
    extraParts.push(`Rejected duplicates (${rejected.length}): ${formatRejectedSummary(rejected)}`);
  }
  const suffix = extraParts.length > 0 ? ` [${extraParts.join('; ')}]` : '';

  return {
    status: 'IMAGE_SMOOTHNESS_VERIFIED',
    ...(winner.evidence ? { evidence: winner.evidence } : {}),
    note: `${winner.note}${suffix}`,
  };
}

export function analyzeMapRegularity<P extends Record<string, unknown>>(
  domain: DomainModel | null | undefined,
  map: GeometryMap<P> | null | undefined,
  params: ValidatedParams<P> | null | undefined,
  options?: RegularityAnalysisOptions
): ComputeResult<RegularityAnalysisReport> {
  const methodId = 'geometry.analyzeMapRegularity';

  const domCheck = validateDomainModel(domain);
  if (!domCheck.ok || !domCheck.value) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: domCheck.errors,
      warnings: domCheck.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_DOMAIN_MODEL']),
    });
  }
  const validDomain = domCheck.value;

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
  const validParams = paramCheck.value;

  if (typeof map.evaluateIntervalDual1 !== 'function') {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'INVALID_DOMAIN_BOUNDS',
          `GeometryMap "${map.id}" must implement evaluateIntervalDual1 for certified regularity analysis`
        ),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['MISSING_EVALUATE_INTERVAL_DUAL1']),
    });
  }

  const pd = validDomain.parameterDomain;
  const fullDomainBox: IntervalBox2D = {
    u: { lo: pd.uMin, hi: pd.uMax },
    v: { lo: pd.vMin, hi: pd.vMax },
  };

  let inspectedRegion: IntervalBox2D = fullDomainBox;
  if (options?.subdomain) {
    const sub = options.subdomain;
    if (
      !Number.isFinite(sub.u.lo) ||
      !Number.isFinite(sub.u.hi) ||
      !Number.isFinite(sub.v.lo) ||
      !Number.isFinite(sub.v.hi) ||
      sub.u.lo >= sub.u.hi ||
      sub.v.lo >= sub.v.hi ||
      sub.u.lo < pd.uMin ||
      sub.u.hi > pd.uMax ||
      sub.v.lo < pd.vMin ||
      sub.v.hi > pd.vMax
    ) {
      return Object.freeze({
        ok: false,
        status: 'OUT_OF_DOMAIN',
        value: null,
        errors: Object.freeze([
          makeDomainError(
            'INVALID_DOMAIN_BOUNDS',
            'options.subdomain must be a non-degenerate sub-rectangle contained within DomainModel.parameterDomain'
          ),
        ]),
        warnings: Object.freeze([]),
        evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_SUBDOMAIN_BOUNDS']),
      });
    }
    inspectedRegion = {
      u: { lo: sub.u.lo, hi: sub.u.hi },
      v: { lo: sub.v.lo, hi: sub.v.hi },
    };
  }

  const fullArea = (pd.uMax - pd.uMin) * (pd.vMax - pd.vMin);
  const inspectedArea =
    (inspectedRegion.u.hi - inspectedRegion.u.lo) *
    (inspectedRegion.v.hi - inspectedRegion.v.lo);
  const isFullCoverage =
    inspectedRegion.u.lo === pd.uMin &&
    inspectedRegion.u.hi === pd.uMax &&
    inspectedRegion.v.lo === pd.vMin &&
    inspectedRegion.v.hi === pd.vMax;
  const coverage: DomainCoverageKind = isFullCoverage ? 'FULL_DOMAIN' : 'PARTIAL_SUBDOMAIN';
  const inspectedAreaFraction = fullArea > 0 ? Math.min(1, Math.max(0, inspectedArea / fullArea)) : 0;

  const gridU = Math.max(1, Math.floor(options?.initialGridU ?? DEFAULT_GRID_U));
  const gridV = Math.max(1, Math.floor(options?.initialGridV ?? DEFAULT_GRID_V));
  const maxDepth = Math.max(0, Math.floor(options?.maxDepth ?? DEFAULT_MAX_DEPTH));
  const minBoxWidth = Math.max(1e-12, options?.minBoxWidth ?? DEFAULT_MIN_BOX_WIDTH);
  const maxBoxes = Math.max(gridU * gridV, Math.floor(options?.maxBoxes ?? DEFAULT_MAX_BOXES));

  const declaredLoci: readonly DeclaredSingularityLocus[] =
    map.getDeclaredSingularities?.(validParams) ?? [];
  const declaredJacobianSingularLoci = declaredLoci.filter(isJacobianSingularLocus);

  const spanU = inspectedRegion.u.hi - inspectedRegion.u.lo;
  const spanV = inspectedRegion.v.hi - inspectedRegion.v.lo;

  // Build exact gap-free initial rectangular partition
  const uEdges: number[] = [];
  for (let i = 0; i <= gridU; i++) {
    uEdges.push(i === gridU ? inspectedRegion.u.hi : inspectedRegion.u.lo + (spanU * i) / gridU);
  }
  const vEdges: number[] = [];
  for (let j = 0; j <= gridV; j++) {
    vEdges.push(j === gridV ? inspectedRegion.v.hi : inspectedRegion.v.lo + (spanV * j) / gridV);
  }

  const queue: PendingBox[] = [];
  for (let i = 0; i < gridU; i++) {
    for (let j = 0; j < gridV; j++) {
      const box: IntervalBox2D = {
        u: { lo: uEdges[i]!, hi: uEdges[i + 1]! },
        v: { lo: vEdges[j]!, hi: vEdges[j + 1]! },
      };
      const evalData = evalBoxFast(map, validParams, box, options);
      queue.push({ box, depth: 0, evalData });
    }
  }

  const leafBlocks: RegularityBlockResult[] = [];
  let blockIdCounter = 0;

  while (queue.length > 0) {
    // Breadth-first subdivision (FIFO) guarantees uniform refinement across all candidate loci
    const current = queue.shift()!;
    const { box, depth, evalData } = current;

    // Case 1: Strictly certified regular (det(g).lo > 0 && sigma2.lo > 0 && CERTIFIED)
    if (evalData.indicators.isCertifiedRank2) {
      leafBlocks.push(
        makeLeafBlock(blockIdCounter++, box, depth, 'CERTIFIED_REGULAR', [], evalData)
      );
      continue;
    }

    // Case 2: Uncertified or invalid interval evaluation -> cannot certify regular or singular!
    const detG = evalData.firstFundamentalForm.detG;
    if (
      evalData.certification !== 'CERTIFIED' ||
      detG.status !== 'VALID' ||
      detG.interval === null ||
      evalData.flags.includes('RANGE_REDUCTION_EXCEEDED')
    ) {
      const reason = evalData.flags.includes('RANGE_REDUCTION_EXCEEDED')
        ? 'RANGE_REDUCTION_EXCEEDED'
        : `UNCERTIFIED_INTERVAL_EVALUATION:${evalData.certification}`;
      leafBlocks.push(
        makeLeafBlock(blockIdCounter++, box, depth, 'UNRESOLVED', [], evalData, reason)
      );
      continue;
    }

    // Case 3: det(g) contains 0 (certified evaluation) -> try adaptive bisection if within depth & budget
    const boxWidthU = box.u.hi - box.u.lo;
    const boxWidthV = box.v.hi - box.v.lo;
    const matchedSingularLoci = declaredJacobianSingularLoci.filter((l) =>
      boxIntersectsLocus(box, l, fullDomainBox)
    );
    const matchedIds = matchedSingularLoci.map((l) => l.id);

    // Determine whether this box has reached target leaf resolution:
    // - For an isoparametric v-locus box, once widthV <= minBoxWidth we do NOT need to slice u further!
    // - For an isoparametric u-locus box, once widthU <= minBoxWidth we do NOT need to slice v further!
    // - Otherwise require at least one axis <= minBoxWidth (or max(widthU, widthV) <= minBoxWidth for general points).
    const matchesIsoparamVOnly =
      matchedSingularLoci.length > 0 &&
      matchedSingularLoci.every(
        (l) =>
          (l.parameterConstraint.kind === 'ISOPARAM_CONSTANT' ||
            l.parameterConstraint.kind === 'ISOPARAM_INTERVAL') &&
          l.parameterConstraint.axis === 'v'
      );
    const matchesIsoparamUOnly =
      matchedSingularLoci.length > 0 &&
      matchedSingularLoci.every(
        (l) =>
          (l.parameterConstraint.kind === 'ISOPARAM_CONSTANT' ||
            l.parameterConstraint.kind === 'ISOPARAM_INTERVAL') &&
          l.parameterConstraint.axis === 'u'
      );

    const reachedTargetResolution =
      depth >= maxDepth ||
      (matchesIsoparamVOnly && boxWidthV <= minBoxWidth) ||
      (matchesIsoparamUOnly && boxWidthU <= minBoxWidth) ||
      (boxWidthU <= minBoxWidth && boxWidthV <= minBoxWidth);

    if (!reachedTargetResolution) {
      // Check total budget before bisecting
      if (leafBlocks.length + queue.length + 2 > maxBoxes) {
        leafBlocks.push(
          makeLeafBlock(
            blockIdCounter++,
            box,
            depth,
            'UNRESOLVED',
            matchedIds,
            evalData,
            'SUBDIVISION_BUDGET_EXHAUSTED'
          )
        );
        continue;
      }

      // If matched isoparametric v-locus and widthV > minBoxWidth, split along v directly (or adaptive)
      let splitPair:
        | readonly [
            { readonly box: IntervalBox2D; readonly evalData: IntervalDifferentialEvaluation },
            { readonly box: IntervalBox2D; readonly evalData: IntervalDifferentialEvaluation },
          ]
        | null;

      if (matchesIsoparamVOnly && boxWidthV > minBoxWidth) {
        const [b1, b2] = splitBoxAlongAxis(box, 'v');
        splitPair = [
          { box: b1, evalData: evalBoxFast(map, validParams, b1, options) },
          { box: b2, evalData: evalBoxFast(map, validParams, b2, options) },
        ];
      } else if (matchesIsoparamUOnly && boxWidthU > minBoxWidth) {
        const [b1, b2] = splitBoxAlongAxis(box, 'u');
        splitPair = [
          { box: b1, evalData: evalBoxFast(map, validParams, b1, options) },
          { box: b2, evalData: evalBoxFast(map, validParams, b2, options) },
        ];
      } else {
        splitPair = chooseAdaptiveSplit(
          map,
          validParams,
          box,
          spanU,
          spanV,
          minBoxWidth,
          options
        );
      }

      if (splitPair) {
        queue.push({ box: splitPair[0].box, depth: depth + 1, evalData: splitPair[0].evalData });
        queue.push({ box: splitPair[1].box, depth: depth + 1, evalData: splitPair[1].evalData });
        continue;
      }
    }

    // Reached leaf resolution with 0 in det(g) and CERTIFIED interval evaluation
    if (matchedIds.length > 0) {
      leafBlocks.push(
        makeLeafBlock(blockIdCounter++, box, depth, 'DECLARED_SINGULAR', matchedIds, evalData)
      );
    } else {
      leafBlocks.push(
        makeLeafBlock(blockIdCounter++, box, depth, 'POTENTIALLY_SINGULAR', [], evalData)
      );
    }
  }

  // Aggregate counts and certified lower bounds
  let certifiedRegular = 0;
  let declaredSingular = 0;
  let potentiallySingular = 0;
  let unresolved = 0;
  let illConditionedRegular = 0;
  let minCertifiedDetG: number | null = null;
  let minCertifiedSigma2: number | null = null;
  const unresolvedBlocks: RegularityBlockResult[] = [];

  for (const blk of leafBlocks) {
    switch (blk.classification) {
      case 'CERTIFIED_REGULAR': {
        certifiedRegular += 1;
        if (blk.isIllConditioned) illConditionedRegular += 1;
        const dLo = blk.detG.interval?.lo;
        const s2Lo = blk.sigma2.interval?.lo;
        if (dLo !== undefined) {
          minCertifiedDetG = minCertifiedDetG === null ? dLo : Math.min(minCertifiedDetG, dLo);
        }
        if (s2Lo !== undefined) {
          minCertifiedSigma2 = minCertifiedSigma2 === null ? s2Lo : Math.min(minCertifiedSigma2, s2Lo);
        }
        break;
      }
      case 'DECLARED_SINGULAR':
        declaredSingular += 1;
        break;
      case 'POTENTIALLY_SINGULAR':
        potentiallySingular += 1;
        break;
      case 'UNRESOLVED':
        unresolved += 1;
        unresolvedBlocks.push(blk);
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Independent Verification of Declared Critical Loci & Discrepancy Report
  // -------------------------------------------------------------------------
  const declaredLocusVerifications: DeclaredLocusVerificationEntry[] = [];
  const discrepancies: RegularityDiscrepancy[] = [];

  for (const locus of declaredLoci) {
    const footprint = getLocusFootprintBox(locus, fullDomainBox);

    if (!footprint) {
      declaredLocusVerifications.push(
        Object.freeze({
          locusId: locus.id,
          kind: locus.kind,
          domainLocation: locus.domainLocation,
          expectedRegularity: locus.expectedRegularity,
          status: 'UNVERIFIED_IMPLICIT_LOCUS',
          proofMethod: 'NONE',
          minDetGLo: Number.NaN,
          maxDetGHi: Number.NaN,
          intersectingBoxCount: 0,
          notes: Object.freeze([
            'Locus uses IMPLICIT_DESCRIPTION without explicit coordinate bounds; cannot be automatically verified geometrically',
          ]),
        })
      );
      discrepancies.push(
        Object.freeze({
          kind: 'UNVERIFIED_IMPLICIT_DECLARATION',
          locusId: locus.id,
          message: `Declared locus "${locus.id}" uses IMPLICIT_DESCRIPTION and cannot be independently verified by rectangular interval subdivision`,
        })
      );
      continue;
    }

    // Intersect locus footprint with inspectedRegion
    const overlapU = intervalsOverlap(footprint.u, inspectedRegion.u);
    const overlapV = intervalsOverlap(footprint.v, inspectedRegion.v);
    if (!overlapU || !overlapV) {
      declaredLocusVerifications.push(
        Object.freeze({
          locusId: locus.id,
          kind: locus.kind,
          domainLocation: locus.domainLocation,
          expectedRegularity: locus.expectedRegularity,
          status: 'UNRESOLVED',
          proofMethod: 'NONE',
          minDetGLo: Number.NaN,
          maxDetGHi: Number.NaN,
          intersectingBoxCount: 0,
          notes: Object.freeze(['Declared locus lies outside the inspected subdomain']),
        })
      );
      continue;
    }

    const intersecting = leafBlocks.filter((blk) =>
      boxIntersectsLocus(blk.box, locus, fullDomainBox)
    );
    let minDetGLo = Number.POSITIVE_INFINITY;
    let maxDetGHi = 0;
    for (const blk of intersecting) {
      if (blk.detG.interval) {
        minDetGLo = Math.min(minDetGLo, blk.detG.interval.lo);
        maxDetGHi = Math.max(maxDetGHi, blk.detG.interval.hi);
      }
    }
    if (!Number.isFinite(minDetGLo)) minDetGLo = Number.NaN;

    const hasUnresolved = intersecting.some((b) => b.classification === 'UNRESOLVED');
    const allCertifiedRegular =
      intersecting.length > 0 &&
      intersecting.every((b) => b.classification === 'CERTIFIED_REGULAR');

    // Case A: Model declared a regular immersion locus (e.g. Klein self-intersection)
    if (locus.expectedRegularity === 'REGULAR_IMMERSION_MULTIPLE_PREIMAGE') {
      if (allCertifiedRegular) {
        declaredLocusVerifications.push(
          Object.freeze({
            locusId: locus.id,
            kind: locus.kind,
            domainLocation: locus.domainLocation,
            expectedRegularity: locus.expectedRegularity,
            status: 'REGULAR_IMMERSION_CONFIRMED',
            proofMethod: 'INTERVAL_EXCLUSION_REGULAR',
            minDetGLo,
            maxDetGHi,
            intersectingBoxCount: intersecting.length,
            notes: Object.freeze([
              'Certified rank(J) = 2 along declared regular self-intersection locus (regular immersion verified; self-intersection multiplicity is not tested by Jacobian rank alone)',
            ]),
          })
        );
      } else if (hasUnresolved) {
        declaredLocusVerifications.push(
          Object.freeze({
            locusId: locus.id,
            kind: locus.kind,
            domainLocation: locus.domainLocation,
            expectedRegularity: locus.expectedRegularity,
            status: 'UNRESOLVED',
            proofMethod: 'NONE',
            minDetGLo,
            maxDetGHi,
            intersectingBoxCount: intersecting.length,
            notes: Object.freeze(['Unresolved blocks intersect the declared regular immersion locus']),
          })
        );
      } else {
        declaredLocusVerifications.push(
          Object.freeze({
            locusId: locus.id,
            kind: locus.kind,
            domainLocation: locus.domainLocation,
            expectedRegularity: locus.expectedRegularity,
            status: 'CONSISTENT_NONTRANSVERSE_UNPROVED',
            proofMethod: 'TANGENTIAL_ENCLOSURE_ONLY',
            minDetGLo,
            maxDetGHi,
            intersectingBoxCount: intersecting.length,
            notes: Object.freeze(['Potential Jacobian rank drop detected on a locus declared REGULAR_IMMERSION_MULTIPLE_PREIMAGE']),
          })
        );
        discrepancies.push(
          Object.freeze({
            kind: 'DECLARED_REGULAR_IMMERSION_HAS_SINGULARITY',
            locusId: locus.id,
            message: `Locus "${locus.id}" was declared REGULAR_IMMERSION_MULTIPLE_PREIMAGE, but interval analysis found 0 in det(g)`,
          })
        );
      }
      continue;
    }

    // Case B: Model declared a Jacobian rank drop (SINGULAR_JACOBIAN_ZERO or CHART_SINGULARITY_SMOOTH_IMAGE)
    // First: if EVERY intersecting leaf block in the exact gap-free partition is CERTIFIED_REGULAR,
    // check whether the locus straddles a boundary float (e.g. Math.PI < true pi on Sphere [0, Math.PI]).
    // Otherwise, every point of the locus inside inspectedRegion is strictly regular -> REFUTED_REGULAR!
    const directBracket: IntervalBox2D = {
      u: {
        lo: Math.max(inspectedRegion.u.lo, footprint.u.lo),
        hi: Math.min(inspectedRegion.u.hi, footprint.u.hi),
      },
      v: {
        lo: Math.min(footprint.v.lo, footprint.v.hi),
        hi: Math.max(footprint.v.lo, footprint.v.hi),
      },
    };

    const nonRegularIntersecting = intersecting.filter(
      (b) => b.classification === 'DECLARED_SINGULAR' || b.classification === 'POTENTIALLY_SINGULAR'
    );

    // Build candidate witness brackets:
    // 1. Exact footprint bracket (catches exact zero at v=0 or wider ISOPARAM_INTERVAL)
    // 2. Micro-widened bracket (±1e-11 along the constrained axis) to exceed ~4-ULP R1.2A trig width
    // 3. Bounding box of intersecting non-regular leaf blocks (width <= minBoxWidth)
    const candidateBrackets: IntervalBox2D[] = [directBracket];
    const MICRO_EPS = 1e-11;
    if (locus.parameterConstraint.kind === 'ISOPARAM_CONSTANT' || locus.parameterConstraint.kind === 'ISOPARAM_INTERVAL') {
      if (locus.parameterConstraint.axis === 'v') {
        candidateBrackets.push({
          u: directBracket.u,
          v: { lo: directBracket.v.lo - MICRO_EPS, hi: directBracket.v.hi + MICRO_EPS },
        });
      } else {
        candidateBrackets.push({
          u: { lo: directBracket.u.lo - MICRO_EPS, hi: directBracket.u.hi + MICRO_EPS },
          v: directBracket.v,
        });
      }
    }
    if (nonRegularIntersecting.length > 0) {
      let bULo = Number.POSITIVE_INFINITY;
      let bUHi = Number.NEGATIVE_INFINITY;
      let bVLo = Number.POSITIVE_INFINITY;
      let bVHi = Number.NEGATIVE_INFINITY;
      for (const b of nonRegularIntersecting) {
        bULo = Math.min(bULo, b.box.u.lo);
        bUHi = Math.max(bUHi, b.box.u.hi);
        bVLo = Math.min(bVLo, b.box.v.lo);
        bVHi = Math.max(bVHi, b.box.v.hi);
      }
      candidateBrackets.push({
        u: { lo: bULo, hi: bUHi },
        v: { lo: bVLo, hi: bVHi },
      });
    }

    let witness: ReturnType<typeof attemptCertifiedSingularityWitness> = {
      confirmed: false,
      proofMethod: 'TANGENTIAL_ENCLOSURE_ONLY',
      note: 'Interval enclosure contains 0 without a transverse 1D tangent sign change (non-transverse / tangential contact or multi-dimensional degeneracy)',
    };
    for (const cand of candidateBrackets) {
      const attempt = attemptCertifiedSingularityWitness(map, validParams, cand, fullDomainBox);
      if (attempt.confirmed) {
        witness = attempt;
        break;
      }
    }

    if (witness.confirmed) {
      const isChartPole = locus.expectedRegularity === 'CHART_SINGULARITY_SMOOTH_IMAGE';
      const status: LocusVerificationStatus = isChartPole
        ? 'CHART_RANK_DROP_CONFIRMED'
        : 'CONFIRMED_SINGULAR_CERTIFIED';

      const smoothnessResolution = isChartPole
        ? resolveChartPoleImageSmoothness(
            locus,
            validDomain,
            map as Pick<GeometryMap<Record<string, unknown>>, 'id' | 'version'>,
            methodId,
            options
          )
        : undefined;

      const entryBase: {
        locusId: string;
        kind: SingularityLocusKind;
        domainLocation: LocusDomainLocation;
        expectedRegularity: LocusRegularityNature;
        status: LocusVerificationStatus;
        imageSmoothnessStatus?: ImageSmoothnessStatus;
        imageSmoothnessEvidence?: EvidenceRecord;
        proofMethod: LocusProofMethod;
        witnessBracket?: IntervalBox2D;
        minDetGLo: number;
        maxDetGHi: number;
        intersectingBoxCount: number;
        notes: readonly string[];
      } = {
        locusId: locus.id,
        kind: locus.kind,
        domainLocation: locus.domainLocation,
        expectedRegularity: locus.expectedRegularity,
        status,
        ...(smoothnessResolution
          ? {
              imageSmoothnessStatus: smoothnessResolution.status,
              ...(smoothnessResolution.evidence
                ? { imageSmoothnessEvidence: smoothnessResolution.evidence }
                : {}),
            }
          : {}),
        proofMethod: witness.proofMethod,
        minDetGLo: Number.isFinite(minDetGLo) ? Math.min(minDetGLo, 0) : 0,
        maxDetGHi,
        intersectingBoxCount: intersecting.length,
        notes: Object.freeze(
          isChartPole && smoothnessResolution
            ? [
                witness.note,
                'CHART_RANK_DROP_CONFIRMED: Parametrization Jacobian rank drop confirmed via interval analysis.',
                smoothnessResolution.note,
              ]
            : [witness.note]
        ),
      };
      if (witness.witnessBracket) {
        entryBase.witnessBracket = Object.freeze({
          u: Object.freeze({ lo: witness.witnessBracket.u.lo, hi: witness.witnessBracket.u.hi }),
          v: Object.freeze({ lo: witness.witnessBracket.v.lo, hi: witness.witnessBracket.v.hi }),
        });
      }
      declaredLocusVerifications.push(Object.freeze(entryBase));
      continue;
    }

    // If every intersecting leaf block in the exact gap-free partition is CERTIFIED_REGULAR
    // (and no certified witness exists on the locus), then rank(J) = 2 everywhere on the locus -> REFUTED!
    if (allCertifiedRegular) {
      declaredLocusVerifications.push(
        Object.freeze({
          locusId: locus.id,
          kind: locus.kind,
          domainLocation: locus.domainLocation,
          expectedRegularity: locus.expectedRegularity,
          status: 'REFUTED_REGULAR',
          proofMethod: 'INTERVAL_EXCLUSION_REGULAR',
          minDetGLo,
          maxDetGHi,
          intersectingBoxCount: intersecting.length,
          notes: Object.freeze([
            `Declared singularity "${locus.id}" REFUTED: certified interval arithmetic proved det(g).lo >= ${minDetGLo.toExponential(3)} > 0 across all ${intersecting.length} intersecting partition blocks`,
          ]),
        })
      );
      discrepancies.push(
        Object.freeze({
          kind: 'DECLARED_SINGULARITY_REFUTED_REGULAR',
          locusId: locus.id,
          region: directBracket,
          proofMethod: 'INTERVAL_EXCLUSION_REGULAR',
          message: `Model declared singularity "${locus.id}", but interval certification proved rank(J) = 2 everywhere on the locus`,
        })
      );
      continue;
    }

    if (hasUnresolved) {
      declaredLocusVerifications.push(
        Object.freeze({
          locusId: locus.id,
          kind: locus.kind,
          domainLocation: locus.domainLocation,
          expectedRegularity: locus.expectedRegularity,
          status: 'UNRESOLVED',
          proofMethod: 'NONE',
          minDetGLo,
          maxDetGHi,
          intersectingBoxCount: intersecting.length,
          notes: Object.freeze(['Unresolved blocks intersect the declared critical locus']),
        })
      );
      continue;
    }

    // Consistent tangential / non-transverse degeneracy (e.g. Horn Torus R = r at v = pi):
    // 0 in det(g) tightly localized around the locus, but no transverse sign-change witness exists.
    declaredLocusVerifications.push(
      Object.freeze({
        locusId: locus.id,
        kind: locus.kind,
        domainLocation: locus.domainLocation,
        expectedRegularity: locus.expectedRegularity,
        status: 'CONSISTENT_NONTRANSVERSE_UNPROVED',
        proofMethod: 'TANGENTIAL_ENCLOSURE_ONLY',
        witnessBracket: directBracket,
        minDetGLo,
        maxDetGHi,
        intersectingBoxCount: intersecting.length,
        notes: Object.freeze([
          witness.note,
          'Localized declared locus has 0 in det(g) without transverse sign change; NOT claimed as IVT-proved existence',
        ]),
      })
    );
  }

  // Check undeclared POTENTIALLY_SINGULAR blocks and group them by v-overlap / adjacency for discrepancy reporting
  const undeclaredPotentialBlocks = leafBlocks.filter(
    (b) => b.classification === 'POTENTIALLY_SINGULAR'
  );
  let hasUndeclaredConfirmedSingularity = false;

  if (undeclaredPotentialBlocks.length > 0) {
    // Cluster undeclared blocks by overlapping/touching v-intervals (handles isoparametric strips & isolated spots)
    const sorted = [...undeclaredPotentialBlocks].sort((a, b) => a.box.v.lo - b.box.v.lo);
    const clusters: IntervalBox2D[] = [];

    for (const blk of sorted) {
      const last = clusters[clusters.length - 1];
      if (last && blk.box.v.lo <= last.v.hi + minBoxWidth) {
        clusters[clusters.length - 1] = {
          u: { lo: Math.min(last.u.lo, blk.box.u.lo), hi: Math.max(last.u.hi, blk.box.u.hi) },
          v: { lo: Math.min(last.v.lo, blk.box.v.lo), hi: Math.max(last.v.hi, blk.box.v.hi) },
        };
      } else {
        clusters.push({
          u: { lo: blk.box.u.lo, hi: blk.box.u.hi },
          v: { lo: blk.box.v.lo, hi: blk.box.v.hi },
        });
      }
    }

    for (const cluster of clusters) {
      const witness = attemptCertifiedSingularityWitness(map, validParams, cluster, fullDomainBox);
      if (witness.confirmed) {
        hasUndeclaredConfirmedSingularity = true;
        discrepancies.push(
          Object.freeze({
            kind: 'UNDECLARED_CONFIRMED_SINGULARITY',
            region: cluster,
            proofMethod: witness.proofMethod,
            message: `Undeclared singularity independently confirmed in u=[${cluster.u.lo.toFixed(4)}, ${cluster.u.hi.toFixed(4)}], v=[${cluster.v.lo.toFixed(5)}, ${cluster.v.hi.toFixed(5)}]: ${witness.note}`,
          })
        );
      } else {
        discrepancies.push(
          Object.freeze({
            kind: 'UNDECLARED_POTENTIAL_SINGULARITY',
            region: cluster,
            proofMethod: 'TANGENTIAL_ENCLOSURE_ONLY',
            message: `Undeclared region with 0 in det(g) at leaf resolution in u=[${cluster.u.lo.toFixed(4)}, ${cluster.u.hi.toFixed(4)}], v=[${cluster.v.lo.toFixed(5)}, ${cluster.v.hi.toFixed(5)}] (unproved existence)`,
          })
        );
      }
    }
  }

  // Check declared profile vs actual findings
  const declaredProfile = map.getDeclaredRegularityProfile?.(validParams) ?? 'UNKNOWN';
  if (
    (declaredProfile === 'REGULAR_EMBEDDING_DECLARED' ||
      declaredProfile === 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION') &&
    (hasUndeclaredConfirmedSingularity || undeclaredPotentialBlocks.length > 0)
  ) {
    discrepancies.push(
      Object.freeze({
        kind: 'DECLARED_REGULAR_IMMERSION_HAS_SINGULARITY',
        message: `GeometryMap declared regularityProfile="${declaredProfile}", but interval analysis detected ${undeclaredPotentialBlocks.length} non-regular leaf block(s)`,
      })
    );
  }

  // -------------------------------------------------------------------------
  // Determine Global Regularity Verdict & Evidence Record (via @mmg-next/evidence)
  // -------------------------------------------------------------------------
  const hasConfirmedGenuineSingularity =
    hasUndeclaredConfirmedSingularity ||
    declaredLocusVerifications.some((v) => v.status === 'CONFIRMED_SINGULAR_CERTIFIED');
  const hasConfirmedChartDegeneracy = declaredLocusVerifications.some(
    (v) => v.status === 'CHART_RANK_DROP_CONFIRMED'
  );
  const hasLocalizedDeclaredSingularity = declaredLocusVerifications.some(
    (v) => v.status === 'CONSISTENT_NONTRANSVERSE_UNPROVED'
  );
  const complementCertifiedRegular = unresolved === 0;

  let verdict: GlobalRegularityVerdict;
  if (unresolved > 0) {
    verdict = 'UNRESOLVED';
  } else if (hasConfirmedGenuineSingularity) {
    verdict = 'SINGULARITY_CONFIRMED';
  } else if (undeclaredPotentialBlocks.length > 0) {
    verdict = 'POTENTIALLY_SINGULAR_UNDECLARED';
  } else if (hasLocalizedDeclaredSingularity) {
    verdict = 'DECLARED_SINGULARITY_LOCALIZED';
  } else if (hasConfirmedChartDegeneracy) {
    verdict = 'CHART_DEGENERACY_ONLY_REGULAR_INTERIOR';
  } else {
    verdict =
      coverage === 'FULL_DOMAIN'
        ? 'CERTIFIED_REGULAR_ON_DOMAIN'
        : 'CERTIFIED_REGULAR_ON_SUBDOMAIN';
  }

  // Strict scope rule (§7):
  // - Full coverage of a COMPACT DomainModel -> 'COMPACT_DOMAIN'
  // - Partial subdomain or non-compact domain -> 'FINITE_MESH_COMPLEX' (never escalated to COMPACT_DOMAIN!)
  const claimScope: EvidenceClaimScope =
    coverage === 'FULL_DOMAIN' && validDomain.compactness === 'COMPACT'
      ? 'COMPACT_DOMAIN'
      : 'FINITE_MESH_COMPLEX';

  const limitations: string[] = [];
  const warnings: string[] = [];

  if (coverage === 'PARTIAL_SUBDOMAIN') {
    limitations.push('PARTIAL_SUBDOMAIN_ONLY_NOT_GLOBAL_DOMAIN');
    warnings.push('PARTIAL_SUBDOMAIN_COVERAGE');
  }
  if (validDomain.compactness !== 'COMPACT') {
    limitations.push(`DOMAIN_COMPACTNESS_${validDomain.compactness}`);
  }
  if (unresolved > 0) {
    limitations.push(`UNRESOLVED_SUBDIVISION_BLOCKS:${unresolved}`);
    warnings.push('UNRESOLVED_REGULARITY_BLOCKS');
  }
  if (illConditionedRegular > 0) {
    warnings.push('ILL_CONDITIONED_REGULAR_BLOCKS');
    limitations.push(`ILL_CONDITIONED_REGULAR_BLOCKS:${illConditionedRegular}`);
  }
  if (discrepancies.length > 0) {
    warnings.push('DECLARED_VS_VERIFIED_LOCUS_DISCREPANCY');
  }
  if (hasLocalizedDeclaredSingularity) {
    limitations.push('NONTRANSVERSE_TANGENTIAL_SINGULARITY_EXISTENCE_UNPROVED_BY_IVT');
  }
  if (undeclaredPotentialBlocks.length > 0 && !hasUndeclaredConfirmedSingularity) {
    limitations.push('POTENTIALLY_SINGULAR_ZERO_CONTAINMENT_IS_NOT_EXISTENCE_PROOF');
  }
  limitations.push('REGULARITY_DOES_NOT_CERTIFY_GLOBAL_INJECTIVITY_OR_EMBEDDING');
  const hasUnverifiedChartPoleSmoothness = declaredLocusVerifications.some(
    (v) =>
      v.status === 'CHART_RANK_DROP_CONFIRMED' &&
      v.imageSmoothnessStatus !== 'IMAGE_SMOOTHNESS_VERIFIED'
  );
  if (hasUnverifiedChartPoleSmoothness) {
    limitations.push('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED');
  }

  // Build EvidenceRecord via @mmg-next/evidence (never bypass requestPromotion!)
  let evidence: EvidenceRecord;
  if (unresolved === 0) {
    const digestPayload = JSON.stringify({
      domainId: validDomain.id,
      mapId: map.id,
      mapVersion: map.version,
      inspectedRegion,
      verdict,
      counts: { certifiedRegular, declaredSingular, potentiallySingular, unresolved },
      minCertifiedDetG,
      verifications: declaredLocusVerifications.map((v) => [
        v.locusId,
        v.status,
        v.imageSmoothnessStatus ?? null,
        v.proofMethod,
      ]),
    });
    const digest = createHash('sha256').update(digestPayload).digest('hex');

    const baseEv = createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId,
      independenceLevel: 'INDEPENDENT_INTERNAL',
      claimScope,
      validityAssumptions: [
        'IEEE754_OUTWARD_ROUNDED_INTERVAL_DUAL1',
        'R1_2A_CERTIFIED_TRIGONOMETRY',
        'EXACT_RECTANGULAR_PARTITION_WITHOUT_GAPS',
        'GRAM_AND_LAGRANGE_DET_INTERSECTED',
      ],
      errorBound: minBoxWidth,
      limitations,
    });

    const promo = requestPromotion(baseEv, 'CERTIFIED', {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: digest,
      },
      claimScope,
      errorBound: minBoxWidth,
    });
    evidence = promo.record;
  } else {
    // Unresolved blocks present -> STRICTLY forbidden from CERTIFIED!
    evidence = createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId,
      independenceLevel: 'SELF_CONSISTENCY',
      claimScope,
      validityAssumptions: ['PARTIAL_INTERVAL_SUBDIVISION_WITH_UNRESOLVED_BLOCKS'],
      errorBound: minBoxWidth,
      limitations,
    });
  }

  const report: RegularityAnalysisReport = Object.freeze({
    domainId: validDomain.id,
    mapId: map.id,
    mapVersion: map.version,
    inspectedRegion: Object.freeze({
      u: Object.freeze({ lo: inspectedRegion.u.lo, hi: inspectedRegion.u.hi }),
      v: Object.freeze({ lo: inspectedRegion.v.lo, hi: inspectedRegion.v.hi }),
    }),
    coverage,
    inspectedAreaFraction,
    verdict,
    counts: Object.freeze({
      total: leafBlocks.length,
      certifiedRegular,
      declaredSingular,
      potentiallySingular,
      unresolved,
      illConditionedRegular,
    }),
    blocks: Object.freeze(leafBlocks),
    unresolvedBlocks: Object.freeze(unresolvedBlocks),
    declaredLocusVerifications: Object.freeze(declaredLocusVerifications),
    discrepancies: Object.freeze(discrepancies),
    minCertifiedDetG,
    minCertifiedSigma2,
    complementCertifiedRegular,
    evidence,
  });

  const hasBudgetExhausted = unresolvedBlocks.some(
    (b) => b.unresolvedReason === 'SUBDIVISION_BUDGET_EXHAUSTED'
  );
  const numStatus =
    unresolved > 0
      ? hasBudgetExhausted
        ? ('BUDGET_EXHAUSTED' as const)
        : ('UNKNOWN' as const)
      : verdict === 'SINGULARITY_CONFIRMED' ||
          verdict === 'DECLARED_SINGULARITY_LOCALIZED' ||
          verdict === 'POTENTIALLY_SINGULAR_UNDECLARED'
        ? ('SINGULAR_OR_DEGENERATE' as const)
        : ('OK' as const);

  return Object.freeze({
    ok: true,
    status: numStatus,
    value: report,
    errors: Object.freeze([]),
    warnings: Object.freeze(warnings),
    evidence,
  });
}
