import { CONTRACT_VERSION } from './version.js';
import {
  validateParameterDomain,
  type ParameterDomainSpec,
} from './domain.js';
import {
  createQuotientTopology,
  type QuotientTopologyData,
  type QuotientTopologySpec,
  type TopologyIntrinsicInvariants,
} from './topology.js';
import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
  type DomainError,
} from './uncertainty.js';

/**
 * Compactness classification of the abstract parameter domain.
 * Additive hook for future non-compact models (e.g. catenoid, paraboloid)
 * without breaking finite rectangular ParameterDomainSpec.
 */
export type DomainCompactness =
  | 'COMPACT'
  | 'NON_COMPACT_TRUNCATED'
  | 'NON_COMPACT_UNBOUNDED';

/**
 * Intrinsic topological invariants strictly belonging to the parameter domain
 * quotient (Omega / ~_dom), never to the spatial image F(Omega) in R^3.
 */
export interface DomainTopologyInvariants extends TopologyIntrinsicInvariants {
  readonly scope: 'DOMAIN_ONLY';
}

/**
 * Standalone mathematical model of the abstract parameter domain:
 * its coordinate rectangle, compactness declaration, and boundary quotient gluing.
 *
 * DomainModel knows nothing about the embedding/immersion map F: Omega -> R^3
 * or any spatial self-intersections / interior collapses of the image.
 */
export interface DomainModel {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly dimension: 2;
  readonly compactness: DomainCompactness;
  readonly parameterDomain: ParameterDomainSpec;
  readonly quotientTopology: QuotientTopologySpec;
}

export interface DomainModelInput {
  readonly contractVersion?: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly compactness?: DomainCompactness;
  readonly parameterDomain: ParameterDomainSpec;
  readonly quotientTopology: QuotientTopologyData | QuotientTopologySpec;
}

const VALID_COMPACTNESS = new Set<DomainCompactness>([
  'COMPACT',
  'NON_COMPACT_TRUNCATED',
  'NON_COMPACT_UNBOUNDED',
]);

/**
 * Extracts domain-only topological invariants with an explicit scope tag
 * preventing accidental conflation with spatial image topology.
 */
export function extractDomainTopologyInvariants(domain: DomainModel): DomainTopologyInvariants {
  const inv = domain.quotientTopology.intrinsicInvariants;
  return Object.freeze({
    scope: 'DOMAIN_ONLY' as const,
    components: inv.components,
    boundaryComponents: inv.boundaryComponents,
    orientable: inv.orientable,
    eulerCharacteristic: inv.eulerCharacteristic,
    betti1: inv.betti1,
  });
}

/**
 * Total, non-throwing constructor and validator for DomainModel.
 * Validates ParameterDomainSpec and QuotientTopologySpec independently and returns
 * a deeply frozen DomainModel.
 */
export function createDomainModel(
  input: DomainModelInput | null | undefined
): ComputeResult<DomainModel> {
  const methodId = 'contracts.createDomainModel';
  const errors: DomainError[] = [];

  if (!input || typeof input !== 'object') {
    errors.push(makeDomainError('INVALID_DOMAIN_BOUNDS', 'DomainModelInput must be a non-null object'));
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_DOMAIN_MODEL_INPUT']),
    });
  }

  const version = input.contractVersion ?? CONTRACT_VERSION;
  if (version !== CONTRACT_VERSION) {
    errors.push(
      makeDomainError(
        'INVALID_DOMAIN_BOUNDS',
        `Expected contractVersion "${CONTRACT_VERSION}", received "${String(version)}"`,
        'contractVersion'
      )
    );
  }

  if (typeof input.id !== 'string' || input.id.trim().length === 0) {
    errors.push(makeDomainError('INVALID_DOMAIN_BOUNDS', 'DomainModel id must be a non-empty string', 'id'));
  }

  const compactness: DomainCompactness = input.compactness ?? 'COMPACT';
  if (!VALID_COMPACTNESS.has(compactness)) {
    errors.push(
      makeDomainError(
        'INVALID_DOMAIN_BOUNDS',
        `Unsupported DomainCompactness "${String(compactness)}"`,
        'compactness'
      )
    );
  }

  const domainRes = validateParameterDomain(input.parameterDomain);
  if (!domainRes.ok || !domainRes.value) {
    errors.push(...domainRes.errors);
  }

  const topoRes = createQuotientTopology(input.quotientTopology);
  if (!topoRes.ok || !topoRes.value) {
    errors.push(...topoRes.errors);
  }

  if (errors.length > 0 || !domainRes.value || !topoRes.value) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['DOMAIN_MODEL_VALIDATION_FAILED']),
    });
  }

  const model: DomainModel = Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: input.id.trim(),
    dimension: 2 as const,
    compactness,
    parameterDomain: domainRes.value,
    quotientTopology: topoRes.value,
  });

  const warnings: string[] = [];
  if (compactness !== 'COMPACT') {
    warnings.push(`DOMAIN_COMPACTNESS_${compactness}`);
  }

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: model,
    errors: Object.freeze([]),
    warnings: Object.freeze(warnings),
    evidence: makeVerifiedContractEvidence(methodId, [
      'PARAMETER_DOMAIN_VALIDATED',
      'DOMAIN_QUOTIENT_TOPOLOGY_VALIDATED',
    ]),
  });
}

/**
 * Validates an existing DomainModel instance without throwing.
 */
export function validateDomainModel(
  model: DomainModel | null | undefined
): ComputeResult<DomainModel> {
  if (!model || typeof model !== 'object') {
    return createDomainModel(null);
  }
  return createDomainModel({
    contractVersion: model.contractVersion,
    id: model.id,
    compactness: model.compactness,
    parameterDomain: model.parameterDomain,
    quotientTopology: model.quotientTopology,
  });
}
