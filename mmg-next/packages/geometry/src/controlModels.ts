import {
  CONTRACT_VERSION,
  createDomainModel,
  createValidatedParams,
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  verifyValidatedParamsForModel,
  type CharacteristicScales,
  type ComputeResult,
  type DeclaredSingularityLocus,
  type DomainModel,
  type Dual2,
  type EvidenceRecord,
  type GeometryMap,
  type Interval,
  type IntervalResult,
  type MapRegularityProfile,
  type ValidatedParams,
  type Vec3,
  type Vec3Dual2Result,
  type Vec3IntervalDual1Result,
} from '@mmg-next/contracts';
import { createEvidenceRecord } from '@mmg-next/evidence';
import {
  addDual2,
  addInterval,
  addIntervalDual1,
  constDual2,
  constIntervalDual1,
  cosCertified,
  cosDual2,
  cosIntervalDual1,
  makeInterval,
  makeVec3Dual2Result,
  makeVec3IntervalDual1Result,
  mulDual2,
  mulInterval,
  mulIntervalDual1,
  nextUp,
  pointInterval,
  sinDual2,
  sinIntervalDual1,
  subDual2,
  subIntervalDual1,
  varUIntervalDual1,
  varVIntervalDual1,
} from '@mmg-next/numerics';

function makeDeclaredLocusEvidence(methodId: string): EvidenceRecord {
  return createEvidenceRecord({
    tier: 'HEURISTIC',
    methodId,
    independenceLevel: 'SELF_CONSISTENCY',
    claimScope: 'COMPACT_DOMAIN',
    validityAssumptions: ['MODEL_DECLARATION_REQUIRES_INDEPENDENT_M3_VERIFICATION'],
    limitations: ['DECLARATION_IS_NOT_PROOF'],
  });
}

/**
 * Computes a certified interval enclosure [vLo, vHi] strictly containing the unique root
 * of R + r * cos(v) = 0 in (0, pi) for 0 < R < r using certified R1.2A cosCertified bisection
 * (ZERO reliance on uncertified Math.acos).
 */
export function bracketSpindleRootInFirstHalf(R: number, r: number): Interval {
  let lo = 0;
  let hi = nextUp(Math.PI);

  const evalRho = (v: number): IntervalResult =>
    addInterval(pointInterval(R), mulInterval(pointInterval(r), cosCertified(pointInterval(v))));

  for (let iter = 0; iter < 60; iter++) {
    const mid = 0.5 * (lo + hi);
    if (mid <= lo || mid >= hi) break;
    const rhoMid = evalRho(mid);
    if (!rhoMid.interval || rhoMid.status !== 'VALID') break;
    if (rhoMid.interval.lo > 0) {
      lo = mid;
    } else if (rhoMid.interval.hi < 0) {
      hi = mid;
    } else {
      // Midpoint itself encloses 0 -> keep [lo, hi] safely straddling sign change
      break;
    }
  }
  return Object.freeze({ lo, hi });
}

/**
 * Computes a certified interval enclosure [vLo, vHi] strictly containing the unique root
 * of R + r * cos(v) = 0 in (pi, 2*pi) for 0 < R < r using certified R1.2A cosCertified bisection.
 */
export function bracketSpindleRootInSecondHalf(R: number, r: number): Interval {
  let lo = Math.PI;
  let hi = 2 * Math.PI;

  const evalRho = (v: number): IntervalResult =>
    addInterval(pointInterval(R), mulInterval(pointInterval(r), cosCertified(pointInterval(v))));

  for (let iter = 0; iter < 60; iter++) {
    const mid = 0.5 * (lo + hi);
    if (mid <= lo || mid >= hi) break;
    const rhoMid = evalRho(mid);
    if (!rhoMid.interval || rhoMid.status !== 'VALID') break;
    if (rhoMid.interval.hi < 0) {
      lo = mid;
    } else if (rhoMid.interval.lo > 0) {
      hi = mid;
    } else {
      break;
    }
  }
  return Object.freeze({ lo, hi });
}

// ===========================================================================
// 1. Sphere S^2(R): F(u, v) = (R sin(v) cos(u), R sin(v) sin(u), R cos(v))
//    Domain: u in [0, 2*pi], v in [0, pi] (or [0, nextUp(pi)] to enclose exact pi)
//    Poles v = 0, pi are declared coordinate chart rank-drop poles;
//    spatial image smoothness on S^2 requires independent verification beyond chart rank.
// ===========================================================================

export interface SphereParams extends Record<string, unknown> {
  readonly R: number;
}

export interface SphereModelOptions {
  /** If true, sets vMax = nextUp(Math.PI) so the domain rectangle encloses exact mathematical pi. */
  readonly encloseExactPi?: boolean;
  /** Optional test hook to omit declared poles (for discrepancy testing). */
  readonly omitDeclaredSingularities?: boolean;
  /** Optional test hook to inject a false declared singularity (for refutation testing). */
  readonly extraDeclaredLoci?: readonly DeclaredSingularityLocus[];
}

export function createSphereDomainModel(
  id = 'sphere-s2::domain',
  encloseExactPi = false
): DomainModel {
  const res = createDomainModel({
    id,
    compactness: 'COMPACT',
    parameterDomain: {
      contractVersion: CONTRACT_VERSION,
      kind: 'rectangle',
      uMin: 0,
      uMax: 2 * Math.PI,
      vMin: 0,
      vMax: encloseExactPi ? nextUp(Math.PI) : Math.PI,
    },
    quotientTopology: {
      contractVersion: CONTRACT_VERSION,
      id: 'sphere-s2-chart',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'POLE_COLLAPSE' },
        vMax: { kind: 'POLE_COLLAPSE' },
      },
      intrinsicInvariants: {
        components: 1,
        boundaryComponents: 0,
        orientable: true,
        eulerCharacteristic: 2,
        betti1: 0,
      },
    },
  });
  if (!res.ok || !res.value) {
    throw new Error(`Failed to create sphere domain model: ${res.errors.map((e) => e.message).join('; ')}`);
  }
  return res.value;
}

export function createSphereGeometryMap(
  options?: SphereModelOptions
): GeometryMap<SphereParams> {
  const modelId = 'sphere-s2';
  const modelVersion = '1.0.0';

  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: modelId,
    version: modelVersion,
    domainDimension: 2 as const,
    ambientDimension: 3 as const,
    parameterSchema: Object.freeze([
      { name: 'R', kind: 'real' as const, min: 1e-6, defaultValue: 1 },
    ]),

    validateParams(params: SphereParams): ComputeResult<ValidatedParams<SphereParams>> {
      const methodId = 'geometry.sphere.validateParams';
      if (!params || typeof params.R !== 'number' || !Number.isFinite(params.R) || params.R <= 0) {
        return Object.freeze({
          ok: false,
          status: 'OUT_OF_DOMAIN',
          value: null,
          errors: Object.freeze([makeDomainError('INVALID_DOMAIN_BOUNDS', 'Sphere radius R must be finite and > 0')]),
          warnings: Object.freeze([]),
          evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_SPHERE_PARAMS']),
        });
      }
      return Object.freeze({
        ok: true,
        status: 'OK',
        value: createValidatedParams(modelId, modelVersion, { R: params.R }),
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence(methodId, ['SPHERE_PARAMS_VALIDATED']),
      });
    },

    getCharacteristicScales(params: ValidatedParams<SphereParams>): CharacteristicScales {
      const { R } = params.raw;
      return Object.freeze({ Lu: R, Lv: R, Lglobal: R });
    },

    evaluatePosition(u: number, v: number, params: ValidatedParams<SphereParams>): ComputeResult<Vec3> {
      const check = verifyValidatedParamsForModel(params, modelId, modelVersion);
      if (!check.ok || !check.value) {
        return Object.freeze({
          ok: false,
          status: check.status,
          value: null,
          errors: check.errors,
          warnings: check.warnings,
          evidence: check.evidence,
        });
      }
      const { R } = check.value.raw;
      const sinV = Math.sin(v);
      return Object.freeze({
        ok: true,
        status: 'OK',
        value: Object.freeze({
          x: R * sinV * Math.cos(u),
          y: R * sinV * Math.sin(u),
          z: R * Math.cos(v),
        }),
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence('geometry.sphere.evaluatePosition', ['EXACT_FORMULA_F64']),
      });
    },

    evaluateDual2(u: Dual2, v: Dual2, params: ValidatedParams<SphereParams>): Vec3Dual2Result {
      const R = constDual2(params.raw.R);
      const sv = sinDual2(v);
      const cv = cosDual2(v);
      const rSinV = mulDual2(R, sv);
      return makeVec3Dual2Result(
        mulDual2(rSinV, cosDual2(u)),
        mulDual2(rSinV, sinDual2(u)),
        mulDual2(R, cv)
      );
    },

    evaluateIntervalDual1(
      u: IntervalResult,
      v: IntervalResult,
      params: ValidatedParams<SphereParams>
    ): Vec3IntervalDual1Result {
      const uD = varUIntervalDual1(u);
      const vD = varVIntervalDual1(v);
      const R = constIntervalDual1(params.raw.R);
      const sv = sinIntervalDual1(vD);
      const cv = cosIntervalDual1(vD);
      const rSinV = mulIntervalDual1(R, sv);
      return makeVec3IntervalDual1Result(
        mulIntervalDual1(rSinV, cosIntervalDual1(uD)),
        mulIntervalDual1(rSinV, sinIntervalDual1(uD)),
        mulIntervalDual1(R, cv)
      );
    },

    getDeclaredRegularityProfile(): MapRegularityProfile {
      return 'REGULAR_EMBEDDING_DECLARED';
    },

    getDeclaredSingularities(params: ValidatedParams<SphereParams>): readonly DeclaredSingularityLocus[] {
      const extras = options?.extraDeclaredLoci ?? [];
      if (options?.omitDeclaredSingularities) {
        return Object.freeze([...extras]);
      }
      const { R } = params.raw;
      const ev = makeDeclaredLocusEvidence('geometry.sphere.declaredSingularities');
      return Object.freeze([
        Object.freeze({
          id: 'sphere-north-pole-v0',
          kind: 'BOUNDARY_POLE_COLLAPSE' as const,
          domainLocation: 'BOUNDARY' as const,
          isInteriorToParameterRect: false,
          parameterConstraint: Object.freeze({
            kind: 'ISOPARAM_CONSTANT' as const,
            axis: 'v' as const,
            value: 0,
          }),
          expectedRegularity: 'CHART_SINGULARITY_SMOOTH_IMAGE' as const,
          collapsesToImagePoint: Object.freeze({ x: 0, y: 0, z: R }),
          description: 'North coordinate pole v = 0: spherical chart has rank(J)=1; spatial image smoothness on S^2 is declared (requires independent verification)',
          evidence: ev,
        }),
        Object.freeze({
          id: 'sphere-south-pole-vpi',
          kind: 'BOUNDARY_POLE_COLLAPSE' as const,
          domainLocation: 'BOUNDARY' as const,
          isInteriorToParameterRect: false,
          parameterConstraint: Object.freeze({
            kind: 'ISOPARAM_CONSTANT' as const,
            axis: 'v' as const,
            value: Math.PI,
          }),
          expectedRegularity: 'CHART_SINGULARITY_SMOOTH_IMAGE' as const,
          collapsesToImagePoint: Object.freeze({ x: 0, y: 0, z: -R }),
          description: 'South coordinate pole v = pi: spherical chart has rank(J)=1; spatial image smoothness on S^2 is declared (requires independent verification)',
          evidence: ev,
        }),
        ...extras,
      ]);
    },
  });
}

// ===========================================================================
// 2. Torus Family (Ring R > r, Horn R = r, Spindle R < r):
//    F(u, v) = ((R + r cos(v)) cos(u), (R + r cos(v)) sin(u), r sin(v))
//    Domain: [0, 2*pi] x [0, 2*pi]
// ===========================================================================

export interface TorusFamilyParams extends Record<string, unknown> {
  readonly R: number;
  readonly r: number;
}

export interface TorusFamilyModelOptions {
  /** Optional test hook to omit declared critical loci (for undeclared singularity detection tests). */
  readonly omitDeclaredSingularities?: boolean;
  /** Optional test hook to inject extra (e.g. false) declared loci for refutation tests. */
  readonly extraDeclaredLoci?: readonly DeclaredSingularityLocus[];
  /** If true, use ISOPARAM_CONSTANT (float64 acos) instead of certified ISOPARAM_INTERVAL for Spindle roots. */
  readonly useConstantSpindleConstraint?: boolean;
}

export function createTorusDomainModel(id = 'torus-family::domain'): DomainModel {
  const res = createDomainModel({
    id,
    compactness: 'COMPACT',
    parameterDomain: {
      contractVersion: CONTRACT_VERSION,
      kind: 'rectangle',
      uMin: 0,
      uMax: 2 * Math.PI,
      vMin: 0,
      vMax: 2 * Math.PI,
    },
    quotientTopology: {
      contractVersion: CONTRACT_VERSION,
      id: 'torus-t2',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: 1 },
        vMax: { kind: 'IDENTIFIED', partner: 'vMin', orientationSign: 1 },
      },
      intrinsicInvariants: {
        components: 1,
        boundaryComponents: 0,
        orientable: true,
        eulerCharacteristic: 0,
        betti1: 2,
      },
    },
  });
  if (!res.ok || !res.value) {
    throw new Error(`Failed to create torus domain model: ${res.errors.map((e) => e.message).join('; ')}`);
  }
  return res.value;
}

export function createTorusFamilyGeometryMap(
  options?: TorusFamilyModelOptions
): GeometryMap<TorusFamilyParams> {
  const modelId = 'torus-family';
  const modelVersion = '1.0.0';

  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: modelId,
    version: modelVersion,
    domainDimension: 2 as const,
    ambientDimension: 3 as const,
    parameterSchema: Object.freeze([
      { name: 'R', kind: 'real' as const, min: 1e-6, defaultValue: 2 },
      { name: 'r', kind: 'real' as const, min: 1e-6, defaultValue: 0.5 },
    ]),

    validateParams(params: TorusFamilyParams): ComputeResult<ValidatedParams<TorusFamilyParams>> {
      const methodId = 'geometry.torusFamily.validateParams';
      if (
        !params ||
        typeof params.R !== 'number' ||
        typeof params.r !== 'number' ||
        !Number.isFinite(params.R) ||
        !Number.isFinite(params.r) ||
        params.R <= 0 ||
        params.r <= 0
      ) {
        return Object.freeze({
          ok: false,
          status: 'OUT_OF_DOMAIN',
          value: null,
          errors: Object.freeze([makeDomainError('INVALID_DOMAIN_BOUNDS', 'Torus parameters R and r must be finite and > 0')]),
          warnings: Object.freeze([]),
          evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_TORUS_PARAMS']),
        });
      }
      return Object.freeze({
        ok: true,
        status: 'OK',
        value: createValidatedParams(modelId, modelVersion, { R: params.R, r: params.r }),
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence(methodId, ['TORUS_PARAMS_VALIDATED']),
      });
    },

    getCharacteristicScales(params: ValidatedParams<TorusFamilyParams>): CharacteristicScales {
      const { R, r } = params.raw;
      return Object.freeze({ Lu: R + r, Lv: r, Lglobal: R + r });
    },

    evaluatePosition(u: number, v: number, params: ValidatedParams<TorusFamilyParams>): ComputeResult<Vec3> {
      const check = verifyValidatedParamsForModel(params, modelId, modelVersion);
      if (!check.ok || !check.value) {
        return Object.freeze({
          ok: false,
          status: check.status,
          value: null,
          errors: check.errors,
          warnings: check.warnings,
          evidence: check.evidence,
        });
      }
      const { R, r } = check.value.raw;
      const rho = R + r * Math.cos(v);
      return Object.freeze({
        ok: true,
        status: 'OK',
        value: Object.freeze({
          x: rho * Math.cos(u),
          y: rho * Math.sin(u),
          z: r * Math.sin(v),
        }),
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence('geometry.torusFamily.evaluatePosition', ['EXACT_FORMULA_F64']),
      });
    },

    evaluateDual2(u: Dual2, v: Dual2, params: ValidatedParams<TorusFamilyParams>): Vec3Dual2Result {
      const R = constDual2(params.raw.R);
      const r = constDual2(params.raw.r);
      const rho = addDual2(R, mulDual2(r, cosDual2(v)));
      return makeVec3Dual2Result(
        mulDual2(rho, cosDual2(u)),
        mulDual2(rho, sinDual2(u)),
        mulDual2(r, sinDual2(v))
      );
    },

    evaluateIntervalDual1(
      u: IntervalResult,
      v: IntervalResult,
      params: ValidatedParams<TorusFamilyParams>
    ): Vec3IntervalDual1Result {
      const uD = varUIntervalDual1(u);
      const vD = varVIntervalDual1(v);
      const R = constIntervalDual1(params.raw.R);
      const r = constIntervalDual1(params.raw.r);
      const rho = addIntervalDual1(R, mulIntervalDual1(r, cosIntervalDual1(vD)));
      return makeVec3IntervalDual1Result(
        mulIntervalDual1(rho, cosIntervalDual1(uD)),
        mulIntervalDual1(rho, sinIntervalDual1(uD)),
        mulIntervalDual1(r, sinIntervalDual1(vD))
      );
    },

    getDeclaredRegularityProfile(params: ValidatedParams<TorusFamilyParams>): MapRegularityProfile {
      const { R, r } = params.raw;
      if (R > r) return 'REGULAR_EMBEDDING_DECLARED';
      return 'SINGULAR_DEGENERACY_PRESENT';
    },

    getDeclaredSingularities(params: ValidatedParams<TorusFamilyParams>): readonly DeclaredSingularityLocus[] {
      const extras = options?.extraDeclaredLoci ?? [];
      if (options?.omitDeclaredSingularities) {
        return Object.freeze([...extras]);
      }

      const { R, r } = params.raw;
      if (R > r) {
        return Object.freeze([...extras]);
      }

      const ev = makeDeclaredLocusEvidence('geometry.torusFamily.declaredSingularities');

      if (R === r) {
        return Object.freeze([
          Object.freeze({
            id: 'horn-pinch-v-pi',
            kind: 'INTERIOR_ISOPARAM_V_COLLAPSE' as const,
            domainLocation: 'INTERIOR' as const,
            isInteriorToParameterRect: true,
            parameterConstraint: Object.freeze({
              kind: 'ISOPARAM_CONSTANT' as const,
              axis: 'v' as const,
              value: Math.PI,
            }),
            expectedRegularity: 'SINGULAR_JACOBIAN_ZERO' as const,
            collapsesToImagePoint: Object.freeze({ x: 0, y: 0, z: 0 }),
            description: 'Horn Torus (R = r): interior circle v = pi collapses to the origin pinch point (0, 0, 0)',
            evidence: ev,
          }),
          ...extras,
        ]);
      }

      // Spindle Torus (R < r): R + r*cos(v) = 0 has two strictly interior circles v1 in (0, pi), v2 in (pi, 2pi)
      const zPinch = Math.sqrt(r * r - R * R);
      const v1Bracket = bracketSpindleRootInFirstHalf(R, r);
      const v2Bracket = bracketSpindleRootInSecondHalf(R, r);
      const v1Approx = Math.acos(-R / r);
      const v2Approx = 2 * Math.PI - v1Approx;

      const c1 = options?.useConstantSpindleConstraint
        ? Object.freeze({ kind: 'ISOPARAM_CONSTANT' as const, axis: 'v' as const, value: v1Approx })
        : Object.freeze({ kind: 'ISOPARAM_INTERVAL' as const, axis: 'v' as const, range: v1Bracket });
      const c2 = options?.useConstantSpindleConstraint
        ? Object.freeze({ kind: 'ISOPARAM_CONSTANT' as const, axis: 'v' as const, value: v2Approx })
        : Object.freeze({ kind: 'ISOPARAM_INTERVAL' as const, axis: 'v' as const, range: v2Bracket });

      return Object.freeze([
        Object.freeze({
          id: 'spindle-pinch-v1-north',
          kind: 'INTERIOR_ISOPARAM_V_COLLAPSE' as const,
          domainLocation: 'INTERIOR' as const,
          isInteriorToParameterRect: true,
          parameterConstraint: c1,
          expectedRegularity: 'SINGULAR_JACOBIAN_ZERO' as const,
          collapsesToImagePoint: Object.freeze({ x: 0, y: 0, z: zPinch }),
          description: `Spindle Torus (R=${R} < r=${r}): interior circle R + r*cos(v) = 0 in (0, pi) collapses to P+ = (0, 0, +sqrt(r^2 - R^2))`,
          evidence: ev,
        }),
        Object.freeze({
          id: 'spindle-pinch-v2-south',
          kind: 'INTERIOR_ISOPARAM_V_COLLAPSE' as const,
          domainLocation: 'INTERIOR' as const,
          isInteriorToParameterRect: true,
          parameterConstraint: c2,
          expectedRegularity: 'SINGULAR_JACOBIAN_ZERO' as const,
          collapsesToImagePoint: Object.freeze({ x: 0, y: 0, z: -zPinch }),
          description: `Spindle Torus (R=${R} < r=${r}): interior circle R + r*cos(v) = 0 in (pi, 2pi) collapses to P- = (0, 0, -sqrt(r^2 - R^2))`,
          evidence: ev,
        }),
        ...extras,
      ]);
    },
  });
}

// ===========================================================================
// 3. Figure-8 Klein Bottle Immersion (Regular Immersion WITH Self-Intersection)
//    Demonstrates §7 distinction: rank(J) = 2 certified everywhere on [0, 2pi]^2,
//    yet the spatial image self-intersects (regularity != embedding).
// ===========================================================================

export interface KleinFigure8Params extends Record<string, unknown> {
  readonly r: number;
}

export function createKleinFigure8DomainModel(id = 'klein-figure8::domain'): DomainModel {
  const res = createDomainModel({
    id,
    compactness: 'COMPACT',
    parameterDomain: {
      contractVersion: CONTRACT_VERSION,
      kind: 'rectangle',
      uMin: 0,
      uMax: 2 * Math.PI,
      vMin: 0,
      vMax: 2 * Math.PI,
    },
    quotientTopology: {
      contractVersion: CONTRACT_VERSION,
      id: 'klein-bottle-k2',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: -1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: -1 },
        vMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: 1 },
        vMax: { kind: 'IDENTIFIED', partner: 'vMin', orientationSign: 1 },
      },
      intrinsicInvariants: {
        components: 1,
        boundaryComponents: 0,
        orientable: false,
        eulerCharacteristic: 0,
        betti1: 1,
      },
    },
  });
  if (!res.ok || !res.value) {
    throw new Error(`Failed to create Klein domain model: ${res.errors.map((e) => e.message).join('; ')}`);
  }
  return res.value;
}

export function createKleinFigure8GeometryMap(): GeometryMap<KleinFigure8Params> {
  const modelId = 'klein-figure8';
  const modelVersion = '1.0.0';

  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: modelId,
    version: modelVersion,
    domainDimension: 2 as const,
    ambientDimension: 3 as const,
    parameterSchema: Object.freeze([
      { name: 'r', kind: 'real' as const, min: 2.0, defaultValue: 3 },
    ]),

    validateParams(params: KleinFigure8Params): ComputeResult<ValidatedParams<KleinFigure8Params>> {
      const methodId = 'geometry.kleinFigure8.validateParams';
      if (!params || typeof params.r !== 'number' || !Number.isFinite(params.r) || params.r <= 2.0) {
        return Object.freeze({
          ok: false,
          status: 'OUT_OF_DOMAIN',
          value: null,
          errors: Object.freeze([makeDomainError('INVALID_DOMAIN_BOUNDS', 'Klein figure-8 r must be finite and > 2.0')]),
          warnings: Object.freeze([]),
          evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_KLEIN_PARAMS']),
        });
      }
      return Object.freeze({
        ok: true,
        status: 'OK',
        value: createValidatedParams(modelId, modelVersion, { r: params.r }),
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence(methodId, ['KLEIN_PARAMS_VALIDATED']),
      });
    },

    getCharacteristicScales(params: ValidatedParams<KleinFigure8Params>): CharacteristicScales {
      return Object.freeze({ Lu: params.raw.r, Lv: 1, Lglobal: params.raw.r + 1.5 });
    },

    evaluatePosition(u: number, v: number, params: ValidatedParams<KleinFigure8Params>): ComputeResult<Vec3> {
      const check = verifyValidatedParamsForModel(params, modelId, modelVersion);
      if (!check.ok || !check.value) {
        return Object.freeze({
          ok: false,
          status: check.status,
          value: null,
          errors: check.errors,
          warnings: check.warnings,
          evidence: check.evidence,
        });
      }
      const { r } = check.value.raw;
      const halfU = 0.5 * u;
      const rho = r + Math.cos(halfU) * Math.sin(v) - Math.sin(halfU) * Math.sin(2 * v);
      return Object.freeze({
        ok: true,
        status: 'OK',
        value: Object.freeze({
          x: rho * Math.cos(u),
          y: rho * Math.sin(u),
          z: Math.sin(halfU) * Math.sin(v) + Math.cos(halfU) * Math.sin(2 * v),
        }),
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence('geometry.kleinFigure8.evaluatePosition', ['EXACT_FORMULA_F64']),
      });
    },

    evaluateDual2(u: Dual2, v: Dual2, params: ValidatedParams<KleinFigure8Params>): Vec3Dual2Result {
      const r = constDual2(params.raw.r);
      const halfU = mulDual2(constDual2(0.5), u);
      const twoV = mulDual2(constDual2(2), v);
      const ch = cosDual2(halfU);
      const sh = sinDual2(halfU);
      const sv = sinDual2(v);
      const s2v = sinDual2(twoV);
      const rho = subDual2(addDual2(r, mulDual2(ch, sv)), mulDual2(sh, s2v));
      return makeVec3Dual2Result(
        mulDual2(rho, cosDual2(u)),
        mulDual2(rho, sinDual2(u)),
        addDual2(mulDual2(sh, sv), mulDual2(ch, s2v))
      );
    },

    evaluateIntervalDual1(
      u: IntervalResult,
      v: IntervalResult,
      params: ValidatedParams<KleinFigure8Params>
    ): Vec3IntervalDual1Result {
      const uD = varUIntervalDual1(u);
      const vD = varVIntervalDual1(v);
      const r = constIntervalDual1(params.raw.r);
      const halfU = mulIntervalDual1(constIntervalDual1(0.5), uD);
      const twoV = mulIntervalDual1(constIntervalDual1(2), vD);
      const ch = cosIntervalDual1(halfU);
      const sh = sinIntervalDual1(halfU);
      const sv = sinIntervalDual1(vD);
      const s2v = sinIntervalDual1(twoV);
      const rho = subIntervalDual1(addIntervalDual1(r, mulIntervalDual1(ch, sv)), mulIntervalDual1(sh, s2v));
      return makeVec3IntervalDual1Result(
        mulIntervalDual1(rho, cosIntervalDual1(uD)),
        mulIntervalDual1(rho, sinIntervalDual1(uD)),
        addIntervalDual1(mulIntervalDual1(sh, sv), mulIntervalDual1(ch, s2v))
      );
    },

    getDeclaredRegularityProfile(): MapRegularityProfile {
      return 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION';
    },

    getDeclaredSingularities(): readonly DeclaredSingularityLocus[] {
      const ev = makeDeclaredLocusEvidence('geometry.kleinFigure8.declaredSingularities');
      return Object.freeze([
        Object.freeze({
          id: 'klein-self-intersection-v0',
          kind: 'SELF_INTERSECTION_LOCUS' as const,
          domainLocation: 'GLOBAL_PAIR' as const,
          isInteriorToParameterRect: true,
          parameterConstraint: Object.freeze({
            kind: 'ISOPARAM_CONSTANT' as const,
            axis: 'v' as const,
            value: 0,
          }),
          expectedRegularity: 'REGULAR_IMMERSION_MULTIPLE_PREIMAGE' as const,
          description: 'Regular immersion self-intersection branch v = 0 (meets v = pi in R^3 with rank(J) = 2)',
          evidence: ev,
        }),
        Object.freeze({
          id: 'klein-self-intersection-vpi',
          kind: 'SELF_INTERSECTION_LOCUS' as const,
          domainLocation: 'GLOBAL_PAIR' as const,
          isInteriorToParameterRect: true,
          parameterConstraint: Object.freeze({
            kind: 'ISOPARAM_CONSTANT' as const,
            axis: 'v' as const,
            value: Math.PI,
          }),
          expectedRegularity: 'REGULAR_IMMERSION_MULTIPLE_PREIMAGE' as const,
          description: 'Regular immersion self-intersection branch v = pi (meets v = 0 in R^3 with rank(J) = 2)',
          evidence: ev,
        }),
      ]);
    },
  });
}

export function makeCustomFalseLocus(
  id: string,
  axis: 'u' | 'v',
  value: number,
  description: string
): DeclaredSingularityLocus {
  return Object.freeze({
    id,
    kind: axis === 'v' ? ('INTERIOR_ISOPARAM_V_COLLAPSE' as const) : ('INTERIOR_ISOPARAM_U_COLLAPSE' as const),
    domainLocation: 'INTERIOR' as const,
    isInteriorToParameterRect: true,
    parameterConstraint: Object.freeze({
      kind: 'ISOPARAM_CONSTANT' as const,
      axis,
      value,
    }),
    expectedRegularity: 'SINGULAR_JACOBIAN_ZERO' as const,
    description,
    evidence: makeDeclaredLocusEvidence('geometry.test.falseLocus'),
  });
}

// Re-export helper for creating custom interval boxes in tests/callers
export { makeInterval };
