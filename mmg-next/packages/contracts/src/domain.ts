import { CONTRACT_VERSION } from './version.js';
import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
  type DomainError,
} from './uncertainty.js';

export type BoundarySide = 'uMin' | 'uMax' | 'vMin' | 'vMax';

export const BOUNDARY_SIDES: readonly BoundarySide[] = Object.freeze([
  'uMin',
  'uMax',
  'vMin',
  'vMax',
]);

export interface ParameterDomainSpec {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly kind: 'rectangle';
  readonly uMin: number;
  readonly uMax: number;
  readonly vMin: number;
  readonly vMax: number;
}

export function validateParameterDomain(
  domain: ParameterDomainSpec | null | undefined
): ComputeResult<ParameterDomainSpec> {
  const methodId = 'contracts.validateParameterDomain';
  const errors: DomainError[] = [];

  if (!domain || typeof domain !== 'object') {
    errors.push(makeDomainError('INVALID_DOMAIN_BOUNDS', 'ParameterDomainSpec must be a non-null object'));
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_DOMAIN_OBJECT']),
    });
  }

  if (domain.contractVersion !== CONTRACT_VERSION) {
    errors.push(
      makeDomainError(
        'INVALID_DOMAIN_BOUNDS',
        `Expected contractVersion "${CONTRACT_VERSION}", received "${String(domain.contractVersion)}"`,
        'contractVersion'
      )
    );
  }

  if (domain.kind !== 'rectangle') {
    errors.push(
      makeDomainError('INVALID_DOMAIN_BOUNDS', `Unsupported domain kind "${String(domain.kind)}"`, 'kind')
    );
  }

  const bounds: readonly (readonly ['uMin' | 'uMax' | 'vMin' | 'vMax', number])[] = [
    ['uMin', domain.uMin],
    ['uMax', domain.uMax],
    ['vMin', domain.vMin],
    ['vMax', domain.vMax],
  ];
  for (const [field, val] of bounds) {
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      errors.push(makeDomainError('NON_FINITE_INPUT', `Domain bound "${field}" must be finite`, field));
    }
  }

  if (Number.isFinite(domain.uMin) && Number.isFinite(domain.uMax) && !(domain.uMin < domain.uMax)) {
    errors.push(
      makeDomainError(
        'INVALID_DOMAIN_BOUNDS',
        `Domain requires strict inequality uMin < uMax (got ${domain.uMin} >= ${domain.uMax})`,
        'uMin'
      )
    );
  }

  if (Number.isFinite(domain.vMin) && Number.isFinite(domain.vMax) && !(domain.vMin < domain.vMax)) {
    errors.push(
      makeDomainError(
        'INVALID_DOMAIN_BOUNDS',
        `Domain requires strict inequality vMin < vMax (got ${domain.vMin} >= ${domain.vMax})`,
        'vMin'
      )
    );
  }

  if (errors.length > 0) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['DOMAIN_VALIDATION_FAILED']),
    });
  }

  const frozenDomain: ParameterDomainSpec = Object.freeze({
    contractVersion: CONTRACT_VERSION,
    kind: 'rectangle',
    uMin: Object.is(domain.uMin, -0) ? 0 : domain.uMin,
    uMax: Object.is(domain.uMax, -0) ? 0 : domain.uMax,
    vMin: Object.is(domain.vMin, -0) ? 0 : domain.vMin,
    vMax: Object.is(domain.vMax, -0) ? 0 : domain.vMax,
  });

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: frozenDomain,
    errors: Object.freeze([]),
    warnings: Object.freeze([]),
    evidence: makeVerifiedContractEvidence(methodId, ['RECTANGLE_BOUNDS_FINITE_AND_STRICT']),
  });
}
