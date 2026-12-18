import { CONTRACT_VERSION } from './version.js';
import {
  BOUNDARY_SIDES,
  validateParameterDomain,
  type BoundarySide,
  type ParameterDomainSpec,
} from './domain.js';
import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
  type DomainError,
} from './uncertainty.js';

export type EdgeTopologyRule =
  | { readonly kind: 'FREE_BOUNDARY' }
  | { readonly kind: 'POLE_COLLAPSE' }
  | {
      readonly kind: 'IDENTIFIED';
      readonly partner: BoundarySide;
      readonly orientationSign: 1 | -1;
    };

export interface TopologyIntrinsicInvariants {
  readonly components: number;
  readonly boundaryComponents: number;
  readonly orientable: boolean;
  readonly eulerCharacteristic: number;
  readonly betti1: number;
}

export interface QuotientTopologyData {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly sides: {
    readonly uMin: EdgeTopologyRule;
    readonly uMax: EdgeTopologyRule;
    readonly vMin: EdgeTopologyRule;
    readonly vMax: EdgeTopologyRule;
  };
  readonly intrinsicInvariants: TopologyIntrinsicInvariants;
}

export interface SeamTransition {
  readonly mappedU: number;
  readonly mappedV: number;
  readonly jacobianDetSign: 1 | -1;
  readonly transitionMatrix: readonly [number, number, number, number];
  readonly collapsedToPole: boolean;
}

export interface QuotientTopologySpec extends QuotientTopologyData {
  mapAcrossSeam(
    u: number,
    v: number,
    crossedSide: BoundarySide,
    domain: ParameterDomainSpec
  ): ComputeResult<SeamTransition | null>;
}

const OPPOSITE_SIDE: Readonly<Record<BoundarySide, BoundarySide>> = Object.freeze({
  uMin: 'uMax',
  uMax: 'uMin',
  vMin: 'vMax',
  vMax: 'vMin',
});

function freezeRule(rule: EdgeTopologyRule): EdgeTopologyRule {
  if (rule.kind === 'IDENTIFIED') {
    return Object.freeze({
      kind: 'IDENTIFIED',
      partner: rule.partner,
      orientationSign: rule.orientationSign,
    });
  }
  return Object.freeze({ kind: rule.kind });
}

export function validateTopologySpec(
  data: QuotientTopologyData | null | undefined
): ComputeResult<QuotientTopologyData> {
  const methodId = 'contracts.validateTopologySpec';
  const errors: DomainError[] = [];

  if (!data || typeof data !== 'object') {
    errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'QuotientTopologyData must be a non-null object'));
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_TOPOLOGY_OBJECT']),
    });
  }

  if (data.contractVersion !== CONTRACT_VERSION) {
    errors.push(
      makeDomainError(
        'INVALID_TOPOLOGY_SPEC',
        `Expected contractVersion "${CONTRACT_VERSION}", received "${String(data.contractVersion)}"`,
        'contractVersion'
      )
    );
  }

  if (typeof data.id !== 'string' || data.id.trim().length === 0) {
    errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'Topology id must be a non-empty string', 'id'));
  }

  if (!data.sides || typeof data.sides !== 'object') {
    errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'Topology sides object is required', 'sides'));
  } else {
    let hasAntiPeriodic = false;

    for (const side of BOUNDARY_SIDES) {
      const rule = data.sides[side];
      if (!rule || typeof rule !== 'object') {
        errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Missing rule for side "${side}"`, `sides.${side}`));
        continue;
      }

      if (rule.kind === 'FREE_BOUNDARY' || rule.kind === 'POLE_COLLAPSE') {
        continue;
      }

      if (rule.kind === 'IDENTIFIED') {
        const expectedPartner = OPPOSITE_SIDE[side];
        if (rule.partner !== expectedPartner) {
          errors.push(
            makeDomainError(
              'INVALID_TOPOLOGY_SPEC',
              `Side "${side}" can only be identified with opposite side "${expectedPartner}", got "${String(rule.partner)}"`,
              `sides.${side}.partner`
            )
          );
        }
        if (rule.orientationSign !== 1 && rule.orientationSign !== -1) {
          errors.push(
            makeDomainError(
              'INVALID_TOPOLOGY_SPEC',
              `Side "${side}" orientationSign must be 1 or -1`,
              `sides.${side}.orientationSign`
            )
          );
        }
        if (rule.orientationSign === -1) {
          hasAntiPeriodic = true;
        }
        const partnerRule = data.sides[expectedPartner];
        if (
          !partnerRule ||
          partnerRule.kind !== 'IDENTIFIED' ||
          partnerRule.partner !== side ||
          partnerRule.orientationSign !== rule.orientationSign
        ) {
          errors.push(
            makeDomainError(
              'INVALID_TOPOLOGY_SPEC',
              `Side "${side}" identification with "${expectedPartner}" is not symmetric (partner rule or orientationSign mismatch)`,
              `sides.${side}`
            )
          );
        }
      } else {
        errors.push(
          makeDomainError(
            'INVALID_TOPOLOGY_SPEC',
            `Unsupported EdgeTopologyRule kind on side "${side}"`,
            `sides.${side}.kind`
          )
        );
      }
    }

    const inv = data.intrinsicInvariants;
    if (!inv || typeof inv !== 'object') {
      errors.push(
        makeDomainError('INVALID_TOPOLOGY_SPEC', 'intrinsicInvariants object is required', 'intrinsicInvariants')
      );
    } else {
      const expectedOrientable = !hasAntiPeriodic;
      if (inv.orientable !== expectedOrientable) {
        errors.push(
          makeDomainError(
            'INVALID_TOPOLOGY_SPEC',
            `intrinsicInvariants.orientable (${String(inv.orientable)}) contradicts side orientation signs (expected ${String(expectedOrientable)})`,
            'intrinsicInvariants.orientable'
          )
        );
      }
      if (!Number.isInteger(inv.components) || inv.components < 1) {
        errors.push(
          makeDomainError('INVALID_TOPOLOGY_SPEC', 'components must be an integer >= 1', 'intrinsicInvariants.components')
        );
      }
      if (!Number.isInteger(inv.boundaryComponents) || inv.boundaryComponents < 0) {
        errors.push(
          makeDomainError(
            'INVALID_TOPOLOGY_SPEC',
            'boundaryComponents must be an integer >= 0',
            'intrinsicInvariants.boundaryComponents'
          )
        );
      }
      if (!Number.isInteger(inv.eulerCharacteristic)) {
        errors.push(
          makeDomainError(
            'INVALID_TOPOLOGY_SPEC',
            'eulerCharacteristic must be an integer',
            'intrinsicInvariants.eulerCharacteristic'
          )
        );
      }
      if (!Number.isInteger(inv.betti1) || inv.betti1 < 0) {
        errors.push(
          makeDomainError('INVALID_TOPOLOGY_SPEC', 'betti1 must be an integer >= 0', 'intrinsicInvariants.betti1')
        );
      }
    }
  }

  if (errors.length > 0) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['TOPOLOGY_VALIDATION_FAILED']),
    });
  }

  const frozenData: QuotientTopologyData = Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: data.id,
    sides: Object.freeze({
      uMin: freezeRule(data.sides.uMin),
      uMax: freezeRule(data.sides.uMax),
      vMin: freezeRule(data.sides.vMin),
      vMax: freezeRule(data.sides.vMax),
    }),
    intrinsicInvariants: Object.freeze({
      components: data.intrinsicInvariants.components,
      boundaryComponents: data.intrinsicInvariants.boundaryComponents,
      orientable: data.intrinsicInvariants.orientable,
      eulerCharacteristic: data.intrinsicInvariants.eulerCharacteristic,
      betti1: data.intrinsicInvariants.betti1,
    }),
  });

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: frozenData,
    errors: Object.freeze([]),
    warnings: Object.freeze([]),
    evidence: makeVerifiedContractEvidence(methodId, ['SYMMETRIC_SIDE_RULES', 'ORIENTABILITY_CONSISTENT']),
  });
}

export function createQuotientTopology(
  data: QuotientTopologyData
): ComputeResult<QuotientTopologySpec> {
  const methodId = 'contracts.createQuotientTopology';
  const validation = validateTopologySpec(data);
  if (!validation.ok || !validation.value) {
    return Object.freeze({
      ok: false,
      status: validation.status,
      value: null,
      errors: validation.errors,
      warnings: validation.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['TOPOLOGY_VALIDATION_FAILED']),
    });
  }

  const validated = validation.value;

  const spec: QuotientTopologySpec = Object.freeze({
    ...validated,
    mapAcrossSeam(
      u: number,
      v: number,
      crossedSide: BoundarySide,
      domain: ParameterDomainSpec
    ): ComputeResult<SeamTransition | null> {
      const seamMethodId = 'contracts.QuotientTopologySpec.mapAcrossSeam';
      const seamErrors: DomainError[] = [];

      if (typeof u !== 'number' || !Number.isFinite(u)) {
        seamErrors.push(makeDomainError('NON_FINITE_INPUT', 'Coordinate u must be finite', 'u'));
      }
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        seamErrors.push(makeDomainError('NON_FINITE_INPUT', 'Coordinate v must be finite', 'v'));
      }
      if (!BOUNDARY_SIDES.includes(crossedSide)) {
        seamErrors.push(
          makeDomainError('INVALID_TOPOLOGY_SPEC', `Invalid boundary side "${String(crossedSide)}"`, 'crossedSide')
        );
      }

      const domainCheck = validateParameterDomain(domain);
      if (!domainCheck.ok || !domainCheck.value) {
        seamErrors.push(...domainCheck.errors);
      }

      if (seamErrors.length > 0 || !domainCheck.value) {
        return Object.freeze({
          ok: false,
          status: 'OUT_OF_DOMAIN',
          value: null,
          errors: Object.freeze(seamErrors),
          warnings: Object.freeze([]),
          evidence: makeNotEvaluatedEvidence(seamMethodId, ['INVALID_SEAM_TRANSITION_INPUT']),
        });
      }

      const dom = domainCheck.value;
      const rule = validated.sides[crossedSide];

      if (rule.kind === 'FREE_BOUNDARY') {
        return Object.freeze({
          ok: true,
          status: 'OK',
          value: null,
          errors: Object.freeze([]),
          warnings: Object.freeze([]),
          evidence: makeVerifiedContractEvidence(seamMethodId, ['FREE_BOUNDARY_NO_TRANSITION']),
        });
      }

      if (rule.kind === 'POLE_COLLAPSE') {
        const transition: SeamTransition = Object.freeze({
          mappedU: Object.is(u, -0) ? 0 : u,
          mappedV: Object.is(v, -0) ? 0 : v,
          jacobianDetSign: 1,
          transitionMatrix: Object.freeze([1, 0, 0, 1] as const),
          collapsedToPole: true,
        });
        return Object.freeze({
          ok: true,
          status: 'OK',
          value: transition,
          errors: Object.freeze([]),
          warnings: Object.freeze([]),
          evidence: makeVerifiedContractEvidence(seamMethodId, ['POLE_COLLAPSE_EQUIVALENCE']),
        });
      }

      const s = rule.orientationSign;
      let mappedU: number;
      let mappedV: number;
      let transitionMatrix: readonly [number, number, number, number];

      switch (crossedSide) {
        case 'uMax':
          mappedU = dom.uMin;
          mappedV = s === 1 ? v : dom.vMin + dom.vMax - v;
          transitionMatrix = Object.freeze([1, 0, 0, s] as const);
          break;
        case 'uMin':
          mappedU = dom.uMax;
          mappedV = s === 1 ? v : dom.vMin + dom.vMax - v;
          transitionMatrix = Object.freeze([1, 0, 0, s] as const);
          break;
        case 'vMax':
          mappedV = dom.vMin;
          mappedU = s === 1 ? u : dom.uMin + dom.uMax - u;
          transitionMatrix = Object.freeze([s, 0, 0, 1] as const);
          break;
        case 'vMin':
          mappedV = dom.vMax;
          mappedU = s === 1 ? u : dom.uMin + dom.uMax - u;
          transitionMatrix = Object.freeze([s, 0, 0, 1] as const);
          break;
      }

      const transition: SeamTransition = Object.freeze({
        mappedU: Object.is(mappedU, -0) ? 0 : mappedU,
        mappedV: Object.is(mappedV, -0) ? 0 : mappedV,
        jacobianDetSign: s,
        transitionMatrix,
        collapsedToPole: false,
      });

      return Object.freeze({
        ok: true,
        status: 'OK',
        value: transition,
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence(seamMethodId, ['EXACT_QUOTIENT_SEAM_TRANSITION']),
      });
    },
  });

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: spec,
    errors: Object.freeze([]),
    warnings: Object.freeze([]),
    evidence: makeVerifiedContractEvidence(methodId, ['QUOTIENT_TOPOLOGY_SPEC_CONSTRUCTED']),
  });
}
