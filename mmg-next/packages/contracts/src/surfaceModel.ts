import type { CONTRACT_VERSION } from './version.js';
import type { ParameterDomainSpec } from './domain.js';
import type { QuotientTopologySpec } from './topology.js';
import type { SurfaceJet2, Vec3 } from './mathPrimitives.js';
import type { Dual2, Vec3Dual2Result } from './dual2Types.js';
import type { Interval, Vec3IntervalResult } from './interval.js';
import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
} from './uncertainty.js';

const VALIDATED_BRAND = Symbol('mmg-next.ValidatedParams');

export interface ValidatedParams<P extends Record<string, unknown>> {
  readonly [VALIDATED_BRAND]: true;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly raw: Readonly<P>;
}

function deepFreezeClone<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    const copy = value.map((item) => deepFreezeClone(item));
    return Object.freeze(copy) as unknown as T;
  }
  const obj = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(obj)) {
    out[key] = deepFreezeClone(obj[key]);
  }
  return Object.freeze(out) as T;
}

/**
 * Creates an immutable runtime-branded ValidatedParams<P> token.
 * Should only be called inside a SurfaceModel.validateParams implementation after
 * all parameter, domain, and topology checks succeed.
 */
export function createValidatedParams<P extends Record<string, unknown>>(
  modelId: string,
  modelVersion: string,
  raw: P
): ValidatedParams<P> {
  const frozenRaw = deepFreezeClone(raw);
  return Object.freeze({
    [VALIDATED_BRAND]: true as const,
    modelId,
    modelVersion,
    raw: frozenRaw,
  });
}

/**
 * Verifies at runtime that a ValidatedParams token was created by createValidatedParams,
 * is frozen, and matches the target modelId and modelVersion (defends against `as any`
 * tampering or cross-model token substitution per AUD-06).
 */
export function verifyValidatedParamsForModel<P extends Record<string, unknown>>(
  params: ValidatedParams<P> | null | undefined,
  expectedModelId: string,
  expectedModelVersion: string
): ComputeResult<ValidatedParams<P>> {
  const methodId = 'contracts.verifyValidatedParamsForModel';

  if (
    !params ||
    typeof params !== 'object' ||
    params[VALIDATED_BRAND] !== true ||
    !Object.isFrozen(params) ||
    !params.raw ||
    typeof params.raw !== 'object' ||
    !Object.isFrozen(params.raw)
  ) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'UNVALIDATED_PARAMS',
          'Parameters were not created via validateParams or are not frozen'
        ),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['UNVALIDATED_OR_UNFROZEN_PARAMS']),
    });
  }

  if (params.modelId !== expectedModelId || params.modelVersion !== expectedModelVersion) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError(
          'UNVALIDATED_PARAMS',
          `ValidatedParams belong to "${params.modelId}@${params.modelVersion}", expected "${expectedModelId}@${expectedModelVersion}"`,
          'modelId'
        ),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['CROSS_MODEL_PARAMS_MISMATCH']),
    });
  }

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: params,
    errors: Object.freeze([]),
    warnings: Object.freeze([]),
    evidence: makeVerifiedContractEvidence(methodId, ['VALIDATED_BRAND_AND_MODEL_IDENTITY_MATCH']),
  });
}

export interface ParameterDescriptor {
  readonly name: string;
  readonly kind: 'real' | 'integer' | 'enum';
  readonly min?: number;
  readonly max?: number;
  readonly allowedValues?: readonly (number | string)[];
  readonly defaultValue: number | string;
}

export interface SpatialTransformSpec {
  readonly kind: string;
  readonly preservesEmbedding: boolean;
  readonly params: Readonly<Record<string, number | string | boolean>>;
}

export interface CharacteristicScales {
  readonly Lu: number;
  readonly Lv: number;
  readonly Lglobal: number;
}

export interface SurfaceModel<P extends Record<string, unknown> = Record<string, unknown>> {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly manifoldDimension: 2;
  readonly ambientDimension: 3;
  readonly id: string;
  readonly version: string;
  readonly parameterSchema: readonly ParameterDescriptor[];

  validateParams(params: P): ComputeResult<ValidatedParams<P>>;

  getDomain(params: ValidatedParams<P>): ParameterDomainSpec;
  getTopology(params: ValidatedParams<P>): QuotientTopologySpec;
  getCharacteristicScales(params: ValidatedParams<P>): CharacteristicScales;

  evaluatePosition(u: number, v: number, params: ValidatedParams<P>): ComputeResult<Vec3>;
  evaluateDual2?(u: Dual2, v: Dual2, params: ValidatedParams<P>): Vec3Dual2Result;
  evaluateJet2Analytical?(u: number, v: number, params: ValidatedParams<P>): ComputeResult<SurfaceJet2>;
  evaluateInterval?(u: Interval, v: Interval, params: ValidatedParams<P>): Vec3IntervalResult;
}
