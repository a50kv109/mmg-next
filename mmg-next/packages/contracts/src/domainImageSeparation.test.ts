import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTRACT_VERSION,
  IMAGE_STATE_SCHEMA_VERSION,
  composeSurfaceModelFromDomainAndMap,
  computeCanonicalStateId,
  computeImageStateId,
  computeImageStateIdSafe,
  createDomainModel,
  createImageModel,
  createQuotientTopology,
  createValidatedParams,
  decomposeSurfaceModel,
  extractDomainTopologyInvariants,
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  serializeImageStatePayload,
  validateDomainModel,
  validateImageModel,
  verifyValidatedParamsForModel,
  type CanonicalStatePayload,
  type CharacteristicScales,
  type ComputeResult,
  type DeclaredSingularityLocus,
  type DomainModel,
  type EvidenceRecord,
  type GeometryMap,
  type ImageModel,
  type ImageStatePayload,
  type MapRegularityProfile,
  type ParameterDomainSpec,
  type QuotientTopologyData,
  type RegisteredTheoremId,
  type SurfaceModel,
  type ValidatedParams,
  type Vec3,
} from './index.js';

const EXPECTED_TV02_TORUS =
  'mmg1:bf011506ed192f8ecfd11fdf54ad124d81dbccddb21f30fd19322a958e6a7f5c';

// ---------------------------------------------------------------------------
// Minimal test-only verification models (Tier 1 @mmg-next/contracts stays shape-agnostic)
// ---------------------------------------------------------------------------

interface TorusFamilyParams extends Record<string, unknown> {
  readonly R: number;
  readonly r: number;
}

interface KleinParams extends Record<string, unknown> {
  readonly r: number;
}

function makeTorusDomainModel(id: string): DomainModel {
  const topoData: QuotientTopologyData = {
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
  };
  const domainRes = createDomainModel({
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
    quotientTopology: topoData,
  });
  assert.equal(domainRes.ok, true);
  assert.ok(domainRes.value);
  return domainRes.value;
}

function makeKleinDomainModel(id: string): DomainModel {
  const topoData: QuotientTopologyData = {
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
  };
  const domainRes = createDomainModel({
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
    quotientTopology: topoData,
  });
  assert.equal(domainRes.ok, true);
  assert.ok(domainRes.value);
  return domainRes.value;
}

function makeTestProvedEvidence(methodId: string, theoremId: string): EvidenceRecord {
  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    tier: 'PROVED' as const,
    methodId,
    independenceLevel: 'ANALYTICAL_ORACLE' as const,
    claimScope: 'GLOBAL_PARAMETER_FAMILY' as const,
    theoremId: theoremId as RegisteredTheoremId,
    validityAssumptions: [`THEOREM_VERIFIED:${theoremId}`],
    errorBound: 0,
    limitations: [],
  });
}

function makeTestDeclaredEvidence(methodId: string): EvidenceRecord {
  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    tier: 'VERIFIED_NUM' as const,
    methodId,
    independenceLevel: 'ANALYTICAL_ORACLE' as const,
    claimScope: 'COMPACT_DOMAIN' as const,
    validityAssumptions: ['ANALYTICAL_PARAMETRIZATION_DECLARED'],
    errorBound: 1e-14,
    limitations: ['RUNTIME_CELLULAR_HOMOLOGY_NOT_YET_EXECUTED'],
  });
}

function createTorusFamilyGeometryMap(): GeometryMap<TorusFamilyParams> {
  const modelId = 'torus';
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
      const methodId = 'test.torusFamily.validateParams';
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
          errors: Object.freeze([makeDomainError('INVALID_DOMAIN_BOUNDS', 'R and r must be finite positive numbers')]),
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
      const pt: Vec3 = Object.freeze({
        x: rho * Math.cos(u),
        y: rho * Math.sin(u),
        z: r * Math.sin(v),
      });
      return Object.freeze({
        ok: true,
        status: 'OK',
        value: pt,
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence('test.torusFamily.evaluatePosition', ['EXACT_FORMULA_F64']),
      });
    },

    getDeclaredRegularityProfile(params: ValidatedParams<TorusFamilyParams>): MapRegularityProfile {
      const { R, r } = params.raw;
      if (r < R) return 'REGULAR_EMBEDDING_DECLARED';
      return 'SINGULAR_DEGENERACY_PRESENT';
    },

    getDeclaredSingularities(params: ValidatedParams<TorusFamilyParams>): readonly DeclaredSingularityLocus[] {
      const { R, r } = params.raw;
      if (r < R) {
        return Object.freeze([]);
      }
      if (r === R) {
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
            description: 'Interior circle v = pi collapses to the origin P0 = (0,0,0) on the Horn Torus (r = R)',
            evidence: makeTestDeclaredEvidence('test.torusFamily.singularities'),
          }),
        ]);
      }

      // Spindle Torus: r > R => R + r*cos(v) = 0 has two strictly interior solutions in (0, 2*pi)
      const v1 = Math.acos(-R / r);
      const v2 = 2 * Math.PI - v1;
      const zPinch = Math.sqrt(r * r - R * R);
      return Object.freeze([
        Object.freeze({
          id: 'spindle-pinch-v1-north',
          kind: 'INTERIOR_ISOPARAM_V_COLLAPSE' as const,
          domainLocation: 'INTERIOR' as const,
          isInteriorToParameterRect: true,
          parameterConstraint: Object.freeze({
            kind: 'ISOPARAM_CONSTANT' as const,
            axis: 'v' as const,
            value: v1,
          }),
          expectedRegularity: 'SINGULAR_JACOBIAN_ZERO' as const,
          collapsesToImagePoint: Object.freeze({ x: 0, y: 0, z: zPinch }),
          description: 'Interior circle v1 = arccos(-R/r) collapses to north pinch point P+ = (0, 0, +sqrt(r^2 - R^2))',
          evidence: makeTestDeclaredEvidence('test.torusFamily.singularities'),
        }),
        Object.freeze({
          id: 'spindle-pinch-v2-south',
          kind: 'INTERIOR_ISOPARAM_V_COLLAPSE' as const,
          domainLocation: 'INTERIOR' as const,
          isInteriorToParameterRect: true,
          parameterConstraint: Object.freeze({
            kind: 'ISOPARAM_CONSTANT' as const,
            axis: 'v' as const,
            value: v2,
          }),
          expectedRegularity: 'SINGULAR_JACOBIAN_ZERO' as const,
          collapsesToImagePoint: Object.freeze({ x: 0, y: 0, z: -zPinch }),
          description: 'Interior circle v2 = 2pi - arccos(-R/r) collapses to south pinch point P- = (0, 0, -sqrt(r^2 - R^2))',
          evidence: makeTestDeclaredEvidence('test.torusFamily.singularities'),
        }),
      ]);
    },
  });
}

function createFigure8KleinGeometryMap(): GeometryMap<KleinParams> {
  const modelId = 'klein-figure8';
  const modelVersion = '1.0.0';

  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: modelId,
    version: modelVersion,
    domainDimension: 2 as const,
    ambientDimension: 3 as const,
    parameterSchema: Object.freeze([
      { name: 'r', kind: 'real' as const, min: 1.5, defaultValue: 3 },
    ]),

    validateParams(params: KleinParams): ComputeResult<ValidatedParams<KleinParams>> {
      const methodId = 'test.kleinFigure8.validateParams';
      if (!params || typeof params.r !== 'number' || !Number.isFinite(params.r) || params.r <= 1.5) {
        return Object.freeze({
          ok: false,
          status: 'OUT_OF_DOMAIN',
          value: null,
          errors: Object.freeze([makeDomainError('INVALID_DOMAIN_BOUNDS', 'r must be finite and > 1.5')]),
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

    getCharacteristicScales(params: ValidatedParams<KleinParams>): CharacteristicScales {
      return Object.freeze({ Lu: params.raw.r, Lv: 1, Lglobal: params.raw.r + 1.5 });
    },

    evaluatePosition(u: number, v: number, params: ValidatedParams<KleinParams>): ComputeResult<Vec3> {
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
      const halfU = u / 2;
      const cosHalf = Math.cos(halfU);
      const sinHalf = Math.sin(halfU);
      const rho = r + cosHalf * Math.sin(v) - sinHalf * Math.sin(2 * v);
      const pt: Vec3 = Object.freeze({
        x: rho * Math.cos(u),
        y: rho * Math.sin(u),
        z: sinHalf * Math.sin(v) + cosHalf * Math.sin(2 * v),
      });
      return Object.freeze({
        ok: true,
        status: 'OK',
        value: pt,
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence('test.kleinFigure8.evaluatePosition', ['EXACT_FORMULA_F64']),
      });
    },

    getDeclaredRegularityProfile(): MapRegularityProfile {
      return 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION';
    },

    getDeclaredSingularities(): readonly DeclaredSingularityLocus[] {
      return Object.freeze([
        Object.freeze({
          id: 'klein-self-intersection-circle',
          kind: 'SELF_INTERSECTION_LOCUS' as const,
          domainLocation: 'GLOBAL_PAIR' as const,
          isInteriorToParameterRect: true,
          parameterConstraint: Object.freeze({
            kind: 'IMPLICIT_DESCRIPTION' as const,
            description: 'Double curve F(u, 0) = F(u, pi) = (r cos u, r sin u, 0) for u in [0, 2pi)',
          }),
          expectedRegularity: 'REGULAR_IMMERSION_MULTIPLE_PREIMAGE' as const,
          description: 'Regular transverse self-intersection circle of the figure-8 Klein bottle immersion in R^3',
          evidence: makeTestDeclaredEvidence('test.kleinFigure8.singularities'),
        }),
      ]);
    },
  });
}

function vecDist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// ---------------------------------------------------------------------------
// 1. DomainModel standalone contracts & immutability
// ---------------------------------------------------------------------------

test('DomainModel validates independently, preserves DOMAIN_ONLY scope, and flags non-compactness', () => {
  const torusDomain = makeTorusDomainModel('torus::domain');
  assert.equal(Object.isFrozen(torusDomain), true);
  assert.equal(torusDomain.dimension, 2);
  assert.equal(torusDomain.compactness, 'COMPACT');

  const inv = extractDomainTopologyInvariants(torusDomain);
  assert.equal(inv.scope, 'DOMAIN_ONLY');
  assert.equal(inv.orientable, true);
  assert.equal(inv.eulerCharacteristic, 0);
  assert.equal(inv.betti1, 2);
  assert.equal(Object.isFrozen(inv), true);

  const recheck = validateDomainModel(torusDomain);
  assert.equal(recheck.ok, true);
  assert.equal(recheck.warnings.length, 0);

  // Additive non-compact truncated domain hook
  const truncatedRes = createDomainModel({
    id: 'catenoid-truncated::domain',
    compactness: 'NON_COMPACT_TRUNCATED',
    parameterDomain: { contractVersion: CONTRACT_VERSION, kind: 'rectangle', uMin: 0, uMax: 2 * Math.PI, vMin: -2, vMax: 2 },
    quotientTopology: {
      contractVersion: CONTRACT_VERSION,
      id: 'truncated-cylinder',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'FREE_BOUNDARY' },
        vMax: { kind: 'FREE_BOUNDARY' },
      },
      intrinsicInvariants: {
        components: 1,
        boundaryComponents: 2,
        orientable: true,
        eulerCharacteristic: 0,
        betti1: 1,
      },
    },
  });
  assert.equal(truncatedRes.ok, true);
  assert.ok(truncatedRes.warnings.includes('DOMAIN_COMPACTNESS_NON_COMPACT_TRUNCATED'));

  // Non-throwing rejection on invalid inputs
  const badRes = createDomainModel(null);
  assert.equal(badRes.ok, false);
  assert.equal(badRes.status, 'OUT_OF_DOMAIN');
  assert.equal(badRes.evidence.tier, 'NOT_EVALUATED');
});

// ---------------------------------------------------------------------------
// 2. Backward compatibility: SurfaceModel <-> DomainModel + GeometryMap
// ---------------------------------------------------------------------------

test('SurfaceModel facade round-trip preserves evaluation, ValidatedParams security, and TV-02 CanonicalStateId', () => {
  const torusDomain = makeTorusDomainModel('torus::domain');
  const torusMap = createTorusFamilyGeometryMap();

  // Compose a legacy SurfaceModel<TorusFamilyParams> from DomainModel + GeometryMap
  const surfaceFacade: SurfaceModel<TorusFamilyParams> = composeSurfaceModelFromDomainAndMap(
    () => torusDomain,
    torusMap
  );
  assert.equal(Object.isFrozen(surfaceFacade), true);

  const paramsRes = surfaceFacade.validateParams({ R: 2, r: 0.5 });
  assert.equal(paramsRes.ok, true);
  assert.ok(paramsRes.value);
  const validParams = paramsRes.value;

  // Decompose back into DomainModel + GeometryMap
  const decompRes = decomposeSurfaceModel(surfaceFacade, validParams);
  assert.equal(decompRes.ok, true);
  assert.ok(decompRes.value);
  assert.equal(decompRes.value.domain.quotientTopology.id, 'torus-t2');
  assert.equal(decompRes.value.map.id, 'torus');
  assert.equal(decompRes.value.map.getDeclaredRegularityProfile?.(validParams), 'UNKNOWN');

  // Position evaluation matches bit-for-bit across facade and decomposed map
  const pFacade = surfaceFacade.evaluatePosition(0.7, 1.3, validParams);
  const pDecomp = decompRes.value.map.evaluatePosition(0.7, 1.3, validParams);
  assert.equal(pFacade.ok, true);
  assert.equal(pDecomp.ok, true);
  assert.deepEqual(pFacade.value, pDecomp.value);

  // TV-02 CanonicalStateId remains bit-for-bit invariant!
  const canonicalPayload: CanonicalStatePayload = {
    contractVersion: CONTRACT_VERSION,
    modelId: decompRes.value.map.id,
    modelVersion: decompRes.value.map.version,
    domain: decompRes.value.domain.parameterDomain,
    topology: decompRes.value.domain.quotientTopology,
    params: validParams.raw,
    transforms: [],
  };
  assert.equal(computeCanonicalStateId(canonicalPayload), EXPECTED_TV02_TORUS);

  // Tampered ValidatedParams are rejected cleanly without throwing
  const forged = { modelId: 'torus', modelVersion: '1.0.0', raw: { R: 2, r: 0.5 } } as unknown as ValidatedParams<TorusFamilyParams>;
  const forgedDecomp = decomposeSurfaceModel(surfaceFacade, forged);
  assert.equal(forgedDecomp.ok, false);
  assert.equal(forgedDecomp.errors[0]?.code, 'UNVALIDATED_PARAMS');
});

// ---------------------------------------------------------------------------
// 3. Model 1: Ring Torus (R = 2, r = 0.5) — regular embedding
// ---------------------------------------------------------------------------

test('Verification Model 1 (Ring Torus R=2, r=0.5): regular embedding allows INHERITED_PROVED_EMBEDDING', () => {
  const domain = makeTorusDomainModel('ring-torus::domain');
  const map = createTorusFamilyGeometryMap();
  const paramsRes = map.validateParams({ R: 2, r: 0.5 });
  assert.equal(paramsRes.ok, true);
  assert.ok(paramsRes.value);
  const params = paramsRes.value;

  assert.equal(map.getDeclaredRegularityProfile?.(params), 'REGULAR_EMBEDDING_DECLARED');
  assert.deepEqual(map.getDeclaredSingularities?.(params), []);

  // Seam periodicity check
  const pU0 = map.evaluatePosition(0, 1.1, params).value;
  const pU2Pi = map.evaluatePosition(2 * Math.PI, 1.1, params).value;
  assert.ok(pU0 && pU2Pi);
  assert.ok(vecDist(pU0, pU2Pi) < 1e-14);

  const provedEmbedding = makeTestProvedEvidence('test.ringTorus.embedding', 'THM_TORUS_EMBEDDING_CONDITION_V1');
  const imageRes = createImageModel({
    id: 'ring-torus::image',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    representationKind: 'DECLARATIVE_STRATIFICATION',
    regularityProfile: 'REGULAR_EMBEDDING_DECLARED',
    isManifold: true,
    strata: [
      {
        id: 'torus-regular-sheet',
        kind: 'REGULAR_2D_PATCH',
        dimension: 2,
        preimageMultiplicity: 'SINGLE',
        description: 'Smoothly embedded torus image T^2 subset R^3',
      },
    ],
    imageTopology: {
      scope: 'IMAGE_ONLY',
      source: 'INHERITED_PROVED_EMBEDDING',
      isManifold: true,
      components: 1,
      eulerCharacteristic: 0,
      betti0: 1,
      betti1Rational: 2,
      betti2Rational: 1,
      betti1Mod2: 2,
      betti2Mod2: 1,
      evidence: provedEmbedding,
    },
    evidence: provedEmbedding,
  });

  assert.equal(imageRes.ok, true);
  assert.ok(imageRes.value);
  assert.equal(imageRes.warnings.length, 0);
  assert.equal(imageRes.value.isManifold, true);
  assert.equal(imageRes.value.imageTopology.source, 'INHERITED_PROVED_EMBEDDING');
});

// ---------------------------------------------------------------------------
// 4. Model 2: Horn Torus (R = 1, r = 1) — 1 interior collapse circle v = pi
// ---------------------------------------------------------------------------

test('Verification Model 2 (Horn Torus R=1, r=1): interior circle v=pi collapses to origin pinch point', () => {
  const domain = makeTorusDomainModel('horn-torus::domain');
  const map = createTorusFamilyGeometryMap();
  const paramsRes = map.validateParams({ R: 1, r: 1 });
  assert.equal(paramsRes.ok, true);
  assert.ok(paramsRes.value);
  const params = paramsRes.value;

  assert.equal(map.getDeclaredRegularityProfile?.(params), 'SINGULAR_DEGENERACY_PRESENT');
  const singularities = map.getDeclaredSingularities?.(params) ?? [];
  assert.equal(singularities.length, 1);
  const pinchLocus = singularities[0];
  assert.ok(pinchLocus);
  assert.equal(pinchLocus.kind, 'INTERIOR_ISOPARAM_V_COLLAPSE');
  assert.equal(pinchLocus.isInteriorToParameterRect, true);
  assert.equal(pinchLocus.parameterConstraint.kind, 'ISOPARAM_CONSTANT');
  if (pinchLocus.parameterConstraint.kind === 'ISOPARAM_CONSTANT') {
    assert.equal(pinchLocus.parameterConstraint.axis, 'v');
    assert.equal(pinchLocus.parameterConstraint.value, Math.PI);
  }

  // Numerical witness: every u along v = pi maps to (0, 0, 0)
  const origin: Vec3 = { x: 0, y: 0, z: 0 };
  for (const u of [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (5 * Math.PI) / 3]) {
    const pos = map.evaluatePosition(u, Math.PI, params).value;
    assert.ok(pos);
    assert.ok(vecDist(pos, origin) < 1e-14);
  }

  const declaredEv = makeTestDeclaredEvidence('test.hornTorus.image');
  const imageRes = createImageModel({
    id: 'horn-torus::image',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    representationKind: 'DECLARATIVE_STRATIFICATION',
    regularityProfile: 'SINGULAR_DEGENERACY_PRESENT',
    isManifold: false,
    strata: [
      {
        id: 'horn-regular-2d-body',
        kind: 'REGULAR_2D_PATCH',
        dimension: 2,
        preimageMultiplicity: 'SINGLE',
        description: 'Open regular sheet v in (0, pi) U (pi, 2pi)',
      },
      {
        id: 'horn-origin-pinch',
        kind: 'COLLAPSE_POINT_0D',
        dimension: 0,
        preimageMultiplicity: 'CONTINUUM_COLLAPSE',
        location3D: origin,
        sourceLocusId: pinchLocus.id,
        description: 'Origin pinch point P0 = (0,0,0) formed by collapsing interior circle v = pi',
      },
    ],
    vertexLinks: [
      {
        stratumId: 'horn-origin-pinch',
        kind: 'DISCONNECTED_CYCLES_PINCH',
        connectedComponents: 2,
        isManifoldLink: false,
      },
    ],
    preimageFibers: [
      {
        id: 'horn-origin-fiber',
        imagePoint: origin,
        fiberKind: 'ONE_DIMENSIONAL_CIRCLE',
        samplePreimages: [
          { u: 0, v: Math.PI },
          { u: Math.PI / 2, v: Math.PI },
          { u: Math.PI, v: Math.PI },
        ],
        stratumId: 'horn-origin-pinch',
      },
    ],
    imageTopology: {
      scope: 'IMAGE_ONLY',
      source: 'STRATIFIED_IMAGE_DECLARED',
      isManifold: false,
      components: 1,
      eulerCharacteristic: 1,
      betti0: 1,
      betti1Rational: 1,
      betti2Rational: 1,
      betti1Mod2: 1,
      betti2Mod2: 1,
      evidence: declaredEv,
    },
    evidence: declaredEv,
  });

  assert.equal(imageRes.ok, true);
  assert.ok(imageRes.value);
  assert.ok(imageRes.warnings.includes('NON_MANIFOLD_SPATIAL_IMAGE'));
  assert.equal(imageRes.value.isManifold, false);
  assert.equal(imageRes.value.imageTopology.eulerCharacteristic, 1);
  // Domain topology remains strictly T^2 (chi = 0), never overwritten by image topology (chi = 1)
  assert.equal(extractDomainTopologyInvariants(domain).eulerCharacteristic, 0);
});

// ---------------------------------------------------------------------------
// 5. Model 3: Spindle Torus (R = 1, r = 2) — 2 interior collapse circles & anti-copy guard
// ---------------------------------------------------------------------------

test('Verification Model 3 (Spindle Torus R=1, r=2): 2 interior collapse circles and anti-copy invariant', () => {
  const domain = makeTorusDomainModel('spindle-torus::domain');
  const map = createTorusFamilyGeometryMap();
  const paramsRes = map.validateParams({ R: 1, r: 2 });
  assert.equal(paramsRes.ok, true);
  assert.ok(paramsRes.value);
  const params = paramsRes.value;

  const singularities = map.getDeclaredSingularities?.(params) ?? [];
  assert.equal(singularities.length, 2);

  const v1Expected = (2 * Math.PI) / 3;
  const v2Expected = (4 * Math.PI) / 3;
  const pNorth: Vec3 = { x: 0, y: 0, z: Math.sqrt(3) };
  const pSouth: Vec3 = { x: 0, y: 0, z: -Math.sqrt(3) };

  const northLocus = singularities[0];
  const southLocus = singularities[1];
  assert.ok(northLocus && southLocus);
  assert.equal(northLocus.isInteriorToParameterRect, true);
  assert.equal(southLocus.isInteriorToParameterRect, true);
  assert.equal(northLocus.parameterConstraint.kind, 'ISOPARAM_CONSTANT');
  assert.equal(southLocus.parameterConstraint.kind, 'ISOPARAM_CONSTANT');
  if (
    northLocus.parameterConstraint.kind === 'ISOPARAM_CONSTANT' &&
    southLocus.parameterConstraint.kind === 'ISOPARAM_CONSTANT'
  ) {
    assert.ok(Math.abs(northLocus.parameterConstraint.value - v1Expected) < 1e-14);
    assert.ok(Math.abs(southLocus.parameterConstraint.value - v2Expected) < 1e-14);
    // Explicitly strictly interior to [0, 2pi] — cannot be represented by rectangle-side QuotientTopologySpec!
    assert.ok(northLocus.parameterConstraint.value > domain.parameterDomain.vMin);
    assert.ok(southLocus.parameterConstraint.value < domain.parameterDomain.vMax);
  }

  // Verify F(u, v1) == P+ and F(u, v2) == P- across multiple u values
  for (const u of [0, 0.5, Math.PI / 2, Math.PI, 4.7]) {
    const posNorth = map.evaluatePosition(u, v1Expected, params).value;
    const posSouth = map.evaluatePosition(u, v2Expected, params).value;
    assert.ok(posNorth && posSouth);
    assert.ok(vecDist(posNorth, pNorth) < 1e-14);
    assert.ok(vecDist(posSouth, pSouth) < 1e-14);
  }

  const declaredEv = makeTestDeclaredEvidence('test.spindleTorus.image');
  const spindleImageInput = {
    id: 'spindle-torus::image',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    representationKind: 'DECLARATIVE_STRATIFICATION' as const,
    regularityProfile: 'SINGULAR_DEGENERACY_PRESENT' as const,
    isManifold: false,
    strata: [
      {
        id: 'spindle-outer-shell',
        kind: 'REGULAR_2D_PATCH' as const,
        dimension: 2 as const,
        preimageMultiplicity: 'SINGLE' as const,
        description: 'Outer sphere-like sheet v in (-v1, v1) mod 2pi',
      },
      {
        id: 'spindle-inner-lemon',
        kind: 'REGULAR_2D_PATCH' as const,
        dimension: 2 as const,
        preimageMultiplicity: 'SINGLE' as const,
        description: 'Inner lemon sheet v in (v1, v2)',
      },
      {
        id: 'pinch-north',
        kind: 'COLLAPSE_POINT_0D' as const,
        dimension: 0 as const,
        preimageMultiplicity: 'CONTINUUM_COLLAPSE' as const,
        location3D: pNorth,
        sourceLocusId: northLocus.id,
        description: 'North pinch point P+ = (0, 0, +sqrt(3))',
      },
      {
        id: 'pinch-south',
        kind: 'COLLAPSE_POINT_0D' as const,
        dimension: 0 as const,
        preimageMultiplicity: 'CONTINUUM_COLLAPSE' as const,
        location3D: pSouth,
        sourceLocusId: southLocus.id,
        description: 'South pinch point P- = (0, 0, -sqrt(3))',
      },
    ],
    vertexLinks: [
      {
        stratumId: 'pinch-north',
        kind: 'DISCONNECTED_CYCLES_PINCH' as const,
        connectedComponents: 2,
        isManifoldLink: false,
      },
      {
        stratumId: 'pinch-south',
        kind: 'DISCONNECTED_CYCLES_PINCH' as const,
        connectedComponents: 2,
        isManifoldLink: false,
      },
    ],
    preimageFibers: [
      {
        id: 'fiber-north',
        imagePoint: pNorth,
        fiberKind: 'ONE_DIMENSIONAL_CIRCLE' as const,
        samplePreimages: [
          { u: 0, v: v1Expected },
          { u: Math.PI, v: v1Expected },
        ],
        stratumId: 'pinch-north',
      },
      {
        id: 'fiber-south',
        imagePoint: pSouth,
        fiberKind: 'ONE_DIMENSIONAL_CIRCLE' as const,
        samplePreimages: [
          { u: 0, v: v2Expected },
          { u: Math.PI, v: v2Expected },
        ],
        stratumId: 'pinch-south',
      },
    ],
    imageTopology: {
      scope: 'IMAGE_ONLY' as const,
      source: 'STRATIFIED_IMAGE_DECLARED' as const,
      isManifold: false,
      components: 1,
      eulerCharacteristic: 2,
      betti0: 1,
      betti1Rational: 1,
      betti2Rational: 2,
      betti1Mod2: 1,
      betti2Mod2: 2,
      evidence: declaredEv,
    },
    evidence: declaredEv,
  };

  const validSpindle = createImageModel(spindleImageInput);
  assert.equal(validSpindle.ok, true);
  assert.ok(validSpindle.value);
  assert.equal(validSpindle.value.isManifold, false);
  assert.equal(validSpindle.value.imageTopology.eulerCharacteristic, 2);
  assert.equal(validSpindle.value.imageTopology.betti2Rational, 2);
  assert.equal(extractDomainTopologyInvariants(domain).eulerCharacteristic, 0);

  // ANTI-COPY GUARD: Trying to silently inherit domain topology on Spindle Torus MUST BE REJECTED
  const illegalCopy = createImageModel({
    ...spindleImageInput,
    imageTopology: {
      ...spindleImageInput.imageTopology,
      source: 'INHERITED_PROVED_EMBEDDING',
      eulerCharacteristic: 0,
      betti1Rational: 2,
      betti2Rational: 1,
      evidence: makeTestProvedEvidence('test.spindleTorus.illegalCopy', 'THM_TORUS_EMBEDDING_CONDITION_V1'),
    },
  });
  assert.equal(illegalCopy.ok, false);
  assert.equal(illegalCopy.status, 'OUT_OF_DOMAIN');
  assert.ok(
    illegalCopy.errors.some(
      (e) => e.code === 'INVALID_TOPOLOGY_SPEC' && e.message.includes('DOMAIN_TO_IMAGE_COPY_FORBIDDEN')
    )
  );

  // Even claiming isManifold: true while collapse strata or non-manifold links exist MUST BE REJECTED
  const illegalManifoldClaim = createImageModel({
    ...spindleImageInput,
    isManifold: true,
    imageTopology: {
      ...spindleImageInput.imageTopology,
      isManifold: true,
      source: 'INHERITED_PROVED_EMBEDDING',
      evidence: makeTestProvedEvidence('test.spindleTorus.fakeManifold', 'THM_TORUS_EMBEDDING_CONDITION_V1'),
    },
  });
  assert.equal(illegalManifoldClaim.ok, false);
  assert.ok(illegalManifoldClaim.errors.some((e) => e.code === 'INVALID_TOPOLOGY_SPEC'));
});

// ---------------------------------------------------------------------------
// 6. Model 4: Klein Bottle — abstract quotient domain vs R^3 self-intersecting immersion
// ---------------------------------------------------------------------------

test('Verification Model 4 (Klein Bottle): smooth abstract domain separated from R^3 self-intersecting immersion', () => {
  const domain = makeKleinDomainModel('klein-bottle::domain');
  const domainInv = extractDomainTopologyInvariants(domain);
  assert.equal(domainInv.scope, 'DOMAIN_ONLY');
  assert.equal(domainInv.orientable, false);
  assert.equal(domainInv.boundaryComponents, 0);
  assert.equal(domainInv.eulerCharacteristic, 0);
  assert.equal(domainInv.betti1, 1);

  const map = createFigure8KleinGeometryMap();
  const paramsRes = map.validateParams({ r: 3 });
  assert.equal(paramsRes.ok, true);
  assert.ok(paramsRes.value);
  const params = paramsRes.value;

  assert.equal(map.getDeclaredRegularityProfile?.(params), 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION');

  // Verify orientation-reversing seam continuity: F(0, v) == F(2pi, 2pi - v)
  for (const v of [0.3, 1.2, 2.7, 4.9]) {
    const pLeft = map.evaluatePosition(0, v, params).value;
    const pRight = map.evaluatePosition(2 * Math.PI, 2 * Math.PI - v, params).value;
    assert.ok(pLeft && pRight);
    assert.ok(vecDist(pLeft, pRight) < 1e-14);
  }

  // Verify multiple distinct preimages on the self-intersection circle: F(u, 0) == F(u, pi)
  const uSample = Math.PI / 2;
  const pBranchA = map.evaluatePosition(uSample, 0, params).value;
  const pBranchB = map.evaluatePosition(uSample, Math.PI, params).value;
  assert.ok(pBranchA && pBranchB);
  assert.ok(vecDist(pBranchA, pBranchB) < 1e-14);
  assert.ok(vecDist(pBranchA, { x: 0, y: 3, z: 0 }) < 1e-14);

  const declaredEv = makeTestDeclaredEvidence('test.kleinFigure8.image');
  const imageRes = createImageModel({
    id: 'klein-figure8::image',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    representationKind: 'DECLARATIVE_STRATIFICATION',
    regularityProfile: 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION',
    isManifold: false,
    strata: [
      {
        id: 'klein-immersed-sheet',
        kind: 'REGULAR_2D_PATCH',
        dimension: 2,
        preimageMultiplicity: 'SINGLE',
        description: 'Regular immersed complement of the self-intersection curve',
      },
      {
        id: 'klein-double-circle',
        kind: 'SELF_INTERSECTION_CURVE_1D',
        dimension: 1,
        preimageMultiplicity: 'FINITE_MULTIPLE',
        preimageCount: 2,
        sourceLocusId: 'klein-self-intersection-circle',
        description: 'Transverse 1D self-intersection circle where two sheets cross in R^3',
      },
    ],
    vertexLinks: [
      {
        stratumId: 'klein-double-circle',
        kind: 'BRANCHED_NON_MANIFOLD',
        connectedComponents: 1,
        isManifoldLink: false,
      },
    ],
    preimageFibers: [
      {
        id: 'klein-double-point-sample',
        imagePoint: pBranchA,
        fiberKind: 'FINITE_DISCRETE',
        samplePreimages: [
          { u: uSample, v: 0 },
          { u: uSample, v: Math.PI },
        ],
        stratumId: 'klein-double-circle',
      },
    ],
    imageTopology: {
      scope: 'IMAGE_ONLY',
      source: 'STRATIFIED_IMAGE_DECLARED',
      isManifold: false,
      components: 1,
      eulerCharacteristic: 0,
      betti0: 1,
      betti1Rational: 2,
      betti2Rational: 2,
      betti1Mod2: 2,
      betti2Mod2: 2,
      evidence: declaredEv,
    },
    evidence: declaredEv,
  });

  assert.equal(imageRes.ok, true);
  assert.ok(imageRes.value);
  assert.equal(imageRes.value.isManifold, false);
  assert.equal(imageRes.value.strata[1]?.preimageCount, 2);
  assert.equal(imageRes.value.preimageFibers[0]?.samplePreimages.length, 2);
  assert.equal(validateImageModel(imageRes.value).ok, true);
});

// ---------------------------------------------------------------------------
// 7. ImageStateId determinism, strata-order invariance, and distinctness
// ---------------------------------------------------------------------------

test('ImageStateId (mmg-img1) is deterministic, order-invariant, distinct across images, and non-throwing', () => {
  const payloadA: ImageStatePayload = {
    canonicalStateId: EXPECTED_TV02_TORUS,
    imageId: 'spindle-torus::image',
    representationKind: 'DECLARATIVE_STRATIFICATION',
    regularityProfile: 'SINGULAR_DEGENERACY_PRESENT',
    isManifold: false,
    topologySource: 'STRATIFIED_IMAGE_DECLARED',
    strata: [
      {
        id: 'pinch-south',
        kind: 'COLLAPSE_POINT_0D',
        dimension: 0,
        preimageMultiplicity: 'CONTINUUM_COLLAPSE',
        location3D: { x: -0, y: -0, z: -Math.sqrt(3) },
      },
      {
        id: 'pinch-north',
        kind: 'COLLAPSE_POINT_0D',
        dimension: 0,
        preimageMultiplicity: 'CONTINUUM_COLLAPSE',
        location3D: { x: 0, y: 0, z: Math.sqrt(3) },
      },
    ],
  };

  // Reversed strata order and +0 vs -0 must produce the exact same ImageStateId
  const payloadB: ImageStatePayload = {
    ...payloadA,
    strata: [
      {
        id: 'pinch-north',
        kind: 'COLLAPSE_POINT_0D',
        dimension: 0,
        preimageMultiplicity: 'CONTINUUM_COLLAPSE',
        location3D: { x: -0, y: 0, z: Math.sqrt(3) },
      },
      {
        id: 'pinch-south',
        kind: 'COLLAPSE_POINT_0D',
        dimension: 0,
        preimageMultiplicity: 'CONTINUUM_COLLAPSE',
        location3D: { x: 0, y: 0, z: -Math.sqrt(3) },
      },
    ],
  };

  const idA = computeImageStateId(payloadA);
  const idB = computeImageStateId(payloadB);
  assert.equal(idA, idB);
  assert.equal(serializeImageStatePayload(payloadA), serializeImageStatePayload(payloadB));
  assert.match(idA, new RegExp(`^${IMAGE_STATE_SCHEMA_VERSION}:[0-9a-f]{64}$`));

  // Different image stratification (e.g. Ring Torus vs Spindle Torus) produces distinct ImageStateId
  const ringPayload: ImageStatePayload = {
    canonicalStateId: EXPECTED_TV02_TORUS,
    imageId: 'ring-torus::image',
    representationKind: 'DECLARATIVE_STRATIFICATION',
    regularityProfile: 'REGULAR_EMBEDDING_DECLARED',
    isManifold: true,
    topologySource: 'INHERITED_PROVED_EMBEDDING',
    strata: [
      {
        id: 'torus-regular-sheet',
        kind: 'REGULAR_2D_PATCH',
        dimension: 2,
        preimageMultiplicity: 'SINGLE',
      },
    ],
  };
  assert.notEqual(computeImageStateId(ringPayload), idA);

  // computeImageStateIdSafe handles invalid inputs without throwing
  const safeOk = computeImageStateIdSafe(payloadA);
  assert.equal(safeOk.ok, true);
  assert.equal(safeOk.value, idA);

  const safeBad = computeImageStateIdSafe({
    ...payloadA,
    canonicalStateId: 'invalid-prefix',
  });
  assert.equal(safeBad.ok, false);
  assert.equal(safeBad.errors[0]?.code, 'INVALID_IMAGE_MODEL');

  // Verify createQuotientTopology + ParameterDomainSpec still work directly with zero regression
  const rawDomain: ParameterDomainSpec = { contractVersion: CONTRACT_VERSION, kind: 'rectangle', uMin: 0, uMax: 1, vMin: 0, vMax: 1 };
  const rawTopo = createQuotientTopology({
    contractVersion: CONTRACT_VERSION,
    id: 'unit-square',
    sides: {
      uMin: { kind: 'FREE_BOUNDARY' },
      uMax: { kind: 'FREE_BOUNDARY' },
      vMin: { kind: 'FREE_BOUNDARY' },
      vMax: { kind: 'FREE_BOUNDARY' },
    },
    intrinsicInvariants: {
      components: 1,
      boundaryComponents: 1,
      orientable: true,
      eulerCharacteristic: 1,
      betti1: 0,
    },
  });
  assert.equal(rawTopo.ok, true);
  assert.equal(rawDomain.kind, 'rectangle');
});
