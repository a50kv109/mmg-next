import type { CONTRACT_VERSION } from './version.js';
import type { ComputeResult } from './uncertainty.js';
import type { SurfaceModel, ValidatedParams } from './surfaceModel.js';
import type { UVPoint, Vec3 } from './mathPrimitives.js';
import type { CanonicalStateId } from './canonicalStateId.js';

/**
 * Thin read-only contract interfaces for future R2–R4 subsystems.
 * No runtime implementations belong in R1.1.
 */

export interface LocalDifferentialMetrics {
  readonly E: number;
  readonly F: number;
  readonly G: number;
  readonly L: number;
  readonly M: number;
  readonly N: number;
  readonly areaElement: number;
  readonly gaussianCurvature: number;
  readonly meanCurvature: number;
  readonly sinAngle: number;
  readonly metricConditionNumber: number;
  readonly normal: Vec3;
}

export interface GeometryEngineContract {
  readonly contractVersion: typeof CONTRACT_VERSION;
  evaluateLocalMetrics<P extends Record<string, unknown>>(
    model: SurfaceModel<P>,
    params: ValidatedParams<P>,
    point: UVPoint
  ): ComputeResult<LocalDifferentialMetrics>;
}

export type RegularityVerdict =
  | 'REGULAR_IMMERSION'
  | 'SINGULAR_DETECTED'
  | 'DEGENERATE_CONDITIONING'
  | 'UNKNOWN';

export interface RegularityReport {
  readonly stateId: CanonicalStateId;
  readonly verdict: RegularityVerdict;
  readonly minSinAngle: number;
  readonly maxConditionNumber: number;
}

export interface RegularityEngineContract {
  readonly contractVersion: typeof CONTRACT_VERSION;
  analyzeRegularity<P extends Record<string, unknown>>(
    model: SurfaceModel<P>,
    params: ValidatedParams<P>
  ): ComputeResult<RegularityReport>;
}

export type SelfIntersectionVerdict =
  | 'NO_SELF_INTERSECTION'
  | 'SELF_INTERSECTION_FOUND'
  | 'UNKNOWN';

export interface IntersectionReport {
  readonly stateId: CanonicalStateId;
  readonly verdict: SelfIntersectionVerdict;
  readonly witnessCount: number;
  readonly unresolvedRegionCount: number;
}

export interface IntersectionEngineContract {
  readonly contractVersion: typeof CONTRACT_VERSION;
  analyzeSelfIntersections<P extends Record<string, unknown>>(
    model: SurfaceModel<P>,
    params: ValidatedParams<P>
  ): ComputeResult<IntersectionReport>;
}

export type GlobalGeometricClass =
  | 'EMBEDDED_REGULAR'
  | 'IMMERSED_SELF_INTERSECTING'
  | 'SINGULAR'
  | 'UNKNOWN';

export interface ClassificationReport {
  readonly stateId: CanonicalStateId;
  readonly geometricClass: GlobalGeometricClass;
  readonly regularity: RegularityVerdict;
  readonly selfIntersection: SelfIntersectionVerdict;
}

export interface ClassificationEngineContract {
  readonly contractVersion: typeof CONTRACT_VERSION;
  classifyState<P extends Record<string, unknown>>(
    model: SurfaceModel<P>,
    params: ValidatedParams<P>
  ): ComputeResult<ClassificationReport>;
}

export type DiscrepancyVerdict =
  | 'PASS'
  | 'FAIL_SOUNDNESS_VIOLATION'
  | 'FAIL_ACCURACY_EXCEEDED'
  | 'FAIL_TIGHTNESS_EXCEEDED'
  | 'FAIL_STATUS_MISMATCH'
  | 'INTENTIONAL_DIVERGENCE';

export interface DiscrepancyEntry {
  readonly caseId: string;
  readonly component:
    | 'Dual2'
    | 'IntervalBasic'
    | 'IntervalTrig'
    | 'Quadrature2D'
    | 'EvidenceEngine'
    | 'CanonicalStateId';
  readonly metric: string;
  readonly verdict: DiscrepancyVerdict;
  readonly referenceSource:
    | 'SYMPY_MPMATH_60DPS'
    | 'ANALYTICAL_CLOSED_FORM'
    | 'BIGINT_EXACT_RATIONAL'
    | 'MMG_CLASSIC_SNAPSHOT';
  readonly expectedValueStr: string;
  readonly actualValue: number | string;
  readonly absError: number;
  readonly relError: number;
  readonly tolerance: { readonly absTol: number; readonly relTol: number };
  readonly justificationRef?: string;
}
