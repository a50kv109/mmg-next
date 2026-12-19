import { CONTRACT_VERSION } from './version.js';
import type { ParameterDomainSpec } from './domain.js';
import type { QuotientTopologySpec } from './topology.js';
import { createDomainModel, type DomainCompactness, type DomainModel } from './domainModel.js';
import type { SurfaceJet2, Vec3 } from './mathPrimitives.js';
import type { Dual2, Vec3Dual2Result } from './dual2Types.js';
import type { Interval, IntervalResult, Vec3IntervalResult } from './interval.js';
import type { Vec3IntervalDual1Result } from './intervalDual1Types.js';
import type { EvidenceRecord } from './evidence.js';
import {
  verifyValidatedParamsForModel,
  type CharacteristicScales,
  type ParameterDescriptor,
  type SurfaceModel,
  type ValidatedParams,
} from './surfaceModel.js';
import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
} from './uncertainty.js';

/**
 * Structural classification of critical / singular / self-intersecting loci
 * of a GeometryMap F: Omega -> R^3.
 */
export type SingularityLocusKind =
  | 'INTERIOR_ISOPARAM_V_COLLAPSE'
  | 'INTERIOR_ISOPARAM_U_COLLAPSE'
  | 'BOUNDARY_POLE_COLLAPSE'
  | 'ISOLATED_SINGULAR_POINT'
  | 'FOLD_CURVE'
  | 'SELF_INTERSECTION_LOCUS'
  | 'SELF_CONTACT_POINT';

export type LocusDomainLocation = 'INTERIOR' | 'BOUNDARY' | 'GLOBAL_PAIR';

export type LocusRegularityNature =
  | 'SINGULAR_JACOBIAN_ZERO'
  | 'REGULAR_IMMERSION_MULTIPLE_PREIMAGE'
  | 'CHART_SINGULARITY_SMOOTH_IMAGE';

export type LocusParameterConstraint =
  | { readonly kind: 'ISOPARAM_CONSTANT'; readonly axis: 'u' | 'v'; readonly value: number }
  | { readonly kind: 'ISOPARAM_INTERVAL'; readonly axis: 'u' | 'v'; readonly range: Interval }
  | { readonly kind: 'POINT'; readonly u: number; readonly v: number }
  | { readonly kind: 'IMPLICIT_DESCRIPTION'; readonly description: string };

/**
 * Declarative specification of a singularity, collapse circle, or self-intersection
 * locus belonging to a GeometryMap.
 *
 * Crucially, interior loci (e.g. R + r*cos(v) = 0 on the Spindle Torus or v = pi
 * on the Horn Torus) cannot be represented solely by rectangle-boundary rules in
 * QuotientTopologySpec; this contract captures them explicitly at the GeometryMap level.
 */
export interface DeclaredSingularityLocus {
  readonly id: string;
  readonly kind: SingularityLocusKind;
  readonly domainLocation: LocusDomainLocation;
  readonly isInteriorToParameterRect: boolean;
  readonly parameterConstraint: LocusParameterConstraint;
  readonly expectedRegularity: LocusRegularityNature;
  readonly collapsesToImagePoint?: Vec3;
  readonly description: string;
  readonly evidence: EvidenceRecord;
}

/**
 * High-level map regularity declaration (distinct from ImageModel topology).
 */
export type MapRegularityProfile =
  | 'REGULAR_EMBEDDING_DECLARED'
  | 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION'
  | 'SINGULAR_DEGENERACY_PRESENT'
  | 'UNKNOWN';

/**
 * Standalone mathematical map F: Omega -> R^3 decoupled from DomainModel and ImageModel.
 *
 * GeometryMap owns parameter validation, scales, coordinate/jet/Dual2/interval evaluation,
 * and optional declarative singularity loci. It does NOT claim that its spatial image
 * is a 2-manifold or shares the intrinsic topology of the parameter domain.
 */
export interface GeometryMap<P extends Record<string, unknown> = Record<string, unknown>> {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly version: string;
  readonly domainDimension: 2;
  readonly ambientDimension: 3;
  readonly parameterSchema: readonly ParameterDescriptor[];

  validateParams(params: P): ComputeResult<ValidatedParams<P>>;
  getCharacteristicScales(params: ValidatedParams<P>): CharacteristicScales;

  evaluatePosition(u: number, v: number, params: ValidatedParams<P>): ComputeResult<Vec3>;
  evaluateDual2?(u: Dual2, v: Dual2, params: ValidatedParams<P>): Vec3Dual2Result;
  evaluateJet2Analytical?(u: number, v: number, params: ValidatedParams<P>): ComputeResult<SurfaceJet2>;
  evaluateInterval?(u: Interval, v: Interval, params: ValidatedParams<P>): Vec3IntervalResult;
  evaluateIntervalDual1?(
    u: IntervalResult,
    v: IntervalResult,
    params: ValidatedParams<P>
  ): Vec3IntervalDual1Result;

  getDeclaredSingularities?(params: ValidatedParams<P>): readonly DeclaredSingularityLocus[];
  getDeclaredRegularityProfile?(params: ValidatedParams<P>): MapRegularityProfile;
}

export interface SurfaceModelDecomposition<P extends Record<string, unknown>> {
  readonly domain: DomainModel;
  readonly map: GeometryMap<P>;
}

/**
 * Backward-compatible adapter decomposing an existing SurfaceModel<P> + ValidatedParams<P>
 * into separate DomainModel and GeometryMap<P> instances without modifying SurfaceModel<P>.
 */
export function decomposeSurfaceModel<P extends Record<string, unknown>>(
  model: SurfaceModel<P> | null | undefined,
  params: ValidatedParams<P> | null | undefined,
  options?: { readonly compactness?: DomainCompactness }
): ComputeResult<SurfaceModelDecomposition<P>> {
  const methodId = 'contracts.decomposeSurfaceModel';

  if (!model || typeof model !== 'object') {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError('INVALID_DOMAIN_BOUNDS', 'SurfaceModel must be a non-null object'),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_SURFACE_MODEL']),
    });
  }

  const paramCheck = verifyValidatedParamsForModel(params, model.id, model.version);
  if (!paramCheck.ok || !paramCheck.value) {
    return Object.freeze({
      ok: false,
      status: paramCheck.status,
      value: null,
      errors: paramCheck.errors,
      warnings: paramCheck.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['SURFACE_MODEL_PARAMS_VERIFICATION_FAILED']),
    });
  }

  const validParams = paramCheck.value;
  const parameterDomain: ParameterDomainSpec = model.getDomain(validParams);
  const quotientTopology: QuotientTopologySpec = model.getTopology(validParams);

  const domainInput =
    options?.compactness !== undefined
      ? {
          id: `${model.id}::domain`,
          compactness: options.compactness,
          parameterDomain,
          quotientTopology,
        }
      : {
          id: `${model.id}::domain`,
          parameterDomain,
          quotientTopology,
        };

  const domainRes = createDomainModel(domainInput);
  if (!domainRes.ok || !domainRes.value) {
    return Object.freeze({
      ok: false,
      status: domainRes.status,
      value: null,
      errors: domainRes.errors,
      warnings: domainRes.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['DECOMPOSED_DOMAIN_VALIDATION_FAILED']),
    });
  }

  const mapBase: {
    contractVersion: typeof CONTRACT_VERSION;
    id: string;
    version: string;
    domainDimension: 2;
    ambientDimension: 3;
    parameterSchema: readonly ParameterDescriptor[];
    validateParams(p: P): ComputeResult<ValidatedParams<P>>;
    getCharacteristicScales(p: ValidatedParams<P>): CharacteristicScales;
    evaluatePosition(u: number, v: number, p: ValidatedParams<P>): ComputeResult<Vec3>;
    evaluateDual2?: (u: Dual2, v: Dual2, p: ValidatedParams<P>) => Vec3Dual2Result;
    evaluateJet2Analytical?: (u: number, v: number, p: ValidatedParams<P>) => ComputeResult<SurfaceJet2>;
    evaluateInterval?: (u: Interval, v: Interval, p: ValidatedParams<P>) => Vec3IntervalResult;
    getDeclaredRegularityProfile: () => MapRegularityProfile;
  } = {
    contractVersion: model.contractVersion,
    id: model.id,
    version: model.version,
    domainDimension: model.manifoldDimension,
    ambientDimension: model.ambientDimension,
    parameterSchema: model.parameterSchema,
    validateParams: (p) => model.validateParams(p),
    getCharacteristicScales: (p) => model.getCharacteristicScales(p),
    evaluatePosition: (u, v, p) => model.evaluatePosition(u, v, p),
    getDeclaredRegularityProfile: () => 'UNKNOWN',
  };

  if (model.evaluateDual2 !== undefined) {
    const evalDual2 = model.evaluateDual2.bind(model);
    mapBase.evaluateDual2 = evalDual2;
  }
  if (model.evaluateJet2Analytical !== undefined) {
    const evalJet2 = model.evaluateJet2Analytical.bind(model);
    mapBase.evaluateJet2Analytical = evalJet2;
  }
  if (model.evaluateInterval !== undefined) {
    const evalInterval = model.evaluateInterval.bind(model);
    mapBase.evaluateInterval = evalInterval;
  }

  const decomposition: SurfaceModelDecomposition<P> = Object.freeze({
    domain: domainRes.value,
    map: Object.freeze(mapBase),
  });

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: decomposition,
    errors: Object.freeze([]),
    warnings: domainRes.warnings,
    evidence: makeVerifiedContractEvidence(methodId, [
      'SURFACE_MODEL_DECOMPOSED_TO_DOMAIN_AND_MAP',
      'IMAGE_TOPOLOGY_NOT_ASSUMED_FROM_DOMAIN',
    ]),
  });
}

/**
 * Backward-compatible facade composing a legacy SurfaceModel<P> from a separate
 * DomainModel factory and GeometryMap<P>. Preserves full SurfaceModel<P> contract
 * without merging domain and image semantics internally.
 */
export function composeSurfaceModelFromDomainAndMap<P extends Record<string, unknown>>(
  getDomainModel: (params: ValidatedParams<P>) => DomainModel,
  map: GeometryMap<P>
): SurfaceModel<P> {
  const facade: {
    contractVersion: typeof CONTRACT_VERSION;
    manifoldDimension: 2;
    ambientDimension: 3;
    id: string;
    version: string;
    parameterSchema: readonly ParameterDescriptor[];
    validateParams(params: P): ComputeResult<ValidatedParams<P>>;
    getDomain(params: ValidatedParams<P>): ParameterDomainSpec;
    getTopology(params: ValidatedParams<P>): QuotientTopologySpec;
    getCharacteristicScales(params: ValidatedParams<P>): CharacteristicScales;
    evaluatePosition(u: number, v: number, params: ValidatedParams<P>): ComputeResult<Vec3>;
    evaluateDual2?: (u: Dual2, v: Dual2, params: ValidatedParams<P>) => Vec3Dual2Result;
    evaluateJet2Analytical?: (u: number, v: number, params: ValidatedParams<P>) => ComputeResult<SurfaceJet2>;
    evaluateInterval?: (u: Interval, v: Interval, params: ValidatedParams<P>) => Vec3IntervalResult;
  } = {
    contractVersion: map.contractVersion,
    manifoldDimension: 2,
    ambientDimension: map.ambientDimension,
    id: map.id,
    version: map.version,
    parameterSchema: map.parameterSchema,
    validateParams: (params) => map.validateParams(params),
    getDomain: (params) => getDomainModel(params).parameterDomain,
    getTopology: (params) => getDomainModel(params).quotientTopology,
    getCharacteristicScales: (params) => map.getCharacteristicScales(params),
    evaluatePosition: (u, v, params) => map.evaluatePosition(u, v, params),
  };

  if (map.evaluateDual2 !== undefined) {
    const evalDual2 = map.evaluateDual2.bind(map);
    facade.evaluateDual2 = evalDual2;
  }
  if (map.evaluateJet2Analytical !== undefined) {
    const evalJet2 = map.evaluateJet2Analytical.bind(map);
    facade.evaluateJet2Analytical = evalJet2;
  }
  if (map.evaluateInterval !== undefined) {
    const evalInterval = map.evaluateInterval.bind(map);
    facade.evaluateInterval = evalInterval;
  }

  return Object.freeze(facade);
}
