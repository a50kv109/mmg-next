import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTRACT_VERSION,
  createQuotientTopology,
  createValidatedParams,
  float64ToHex,
  float64ToRawHex,
  hexToFloat64,
  validateParameterDomain,
  validateTopologySpec,
  verifyValidatedParamsForModel,
  type ParameterDomainSpec,
  type QuotientTopologyData,
  type ValidatedParams,
} from './index.js';

const UNIT_RECT: ParameterDomainSpec = {
  contractVersion: CONTRACT_VERSION,
  kind: 'rectangle',
  uMin: 0,
  uMax: 2 * Math.PI,
  vMin: -1,
  vMax: 3,
};

test('float64ToHex / hexToFloat64 round-trip and -0 normalization', () => {
  assert.equal(float64ToHex(0), '0x0000000000000000');
  assert.equal(float64ToHex(-0), '0x0000000000000000');
  assert.equal(float64ToRawHex(-0), '0x8000000000000000');
  assert.equal(float64ToHex(1), '0x3ff0000000000000');
  assert.equal(float64ToHex(-1), '0xbff0000000000000');
  assert.equal(float64ToHex(Number.MIN_VALUE), '0x0000000000000001');
  assert.equal(float64ToHex(Number.MAX_VALUE), '0x7fefffffffffffff');
  assert.equal(float64ToHex(Number.POSITIVE_INFINITY), '+Infinity');
  assert.equal(float64ToHex(Number.NEGATIVE_INFINITY), '-Infinity');
  assert.equal(float64ToHex(Number.NaN), 'NaN');

  const samples = [0, 1, -1, Math.PI, -Math.E, Number.MIN_VALUE, Number.MAX_VALUE, 2 ** -1022, 2 ** -1070];
  for (const x of samples) {
    assert.equal(hexToFloat64(float64ToHex(x)), x);
  }
  assert.equal(Number.isNaN(hexToFloat64('invalid')), true);
});

test('validateParameterDomain accepts valid frozen rectangle and rejects invalid bounds without throw', () => {
  const okRes = validateParameterDomain({
    contractVersion: CONTRACT_VERSION,
    kind: 'rectangle',
    uMin: -0,
    uMax: 1,
    vMin: -2,
    vMax: 2,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.status, 'OK');
  assert.ok(okRes.value);
  assert.equal(Object.isFrozen(okRes.value), true);
  assert.equal(Object.is(okRes.value.uMin, 0), true);

  const invertedRes = validateParameterDomain({
    contractVersion: CONTRACT_VERSION,
    kind: 'rectangle',
    uMin: 2,
    uMax: 1,
    vMin: 0,
    vMax: 0,
  });
  assert.equal(invertedRes.ok, false);
  assert.equal(invertedRes.status, 'OUT_OF_DOMAIN');
  assert.equal(invertedRes.errors.length, 2);

  const nanRes = validateParameterDomain({
    contractVersion: CONTRACT_VERSION,
    kind: 'rectangle',
    uMin: Number.NaN,
    uMax: Number.POSITIVE_INFINITY,
    vMin: 0,
    vMax: 1,
  });
  assert.equal(nanRes.ok, false);
  assert.ok(nanRes.errors.some((e) => e.code === 'NON_FINITE_INPUT'));

  const nullRes = validateParameterDomain(null);
  assert.equal(nullRes.ok, false);
  assert.equal(nullRes.status, 'OUT_OF_DOMAIN');
});

test('validateTopologySpec validates all 7 canonical surface topologies (including single-pole Cone)', () => {
  const topologies: readonly QuotientTopologyData[] = [
    {
      contractVersion: CONTRACT_VERSION,
      id: 'cone-single-pole',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'POLE_COLLAPSE' },
        vMax: { kind: 'FREE_BOUNDARY' },
      },
      intrinsicInvariants: { components: 1, boundaryComponents: 1, orientable: true, eulerCharacteristic: 1, betti1: 0 },
    },
    {
      contractVersion: CONTRACT_VERSION,
      id: 'sphere-s2',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'POLE_COLLAPSE' },
        vMax: { kind: 'POLE_COLLAPSE' },
      },
      intrinsicInvariants: { components: 1, boundaryComponents: 0, orientable: true, eulerCharacteristic: 2, betti1: 0 },
    },
    {
      contractVersion: CONTRACT_VERSION,
      id: 'torus-t2',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: 1 },
        vMax: { kind: 'IDENTIFIED', partner: 'vMin', orientationSign: 1 },
      },
      intrinsicInvariants: { components: 1, boundaryComponents: 0, orientable: true, eulerCharacteristic: 0, betti1: 2 },
    },
    {
      contractVersion: CONTRACT_VERSION,
      id: 'klein-bottle',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: -1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: -1 },
        vMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: 1 },
        vMax: { kind: 'IDENTIFIED', partner: 'vMin', orientationSign: 1 },
      },
      intrinsicInvariants: { components: 1, boundaryComponents: 0, orientable: false, eulerCharacteristic: 0, betti1: 1 },
    },
    {
      contractVersion: CONTRACT_VERSION,
      id: 'rp2',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: -1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: -1 },
        vMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: -1 },
        vMax: { kind: 'IDENTIFIED', partner: 'vMin', orientationSign: -1 },
      },
      intrinsicInvariants: { components: 1, boundaryComponents: 0, orientable: false, eulerCharacteristic: 1, betti1: 0 },
    },
    {
      contractVersion: CONTRACT_VERSION,
      id: 'orientable-annulus',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'FREE_BOUNDARY' },
        vMax: { kind: 'FREE_BOUNDARY' },
      },
      intrinsicInvariants: { components: 1, boundaryComponents: 2, orientable: true, eulerCharacteristic: 0, betti1: 1 },
    },
    {
      contractVersion: CONTRACT_VERSION,
      id: 'mobius-band',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: -1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: -1 },
        vMin: { kind: 'FREE_BOUNDARY' },
        vMax: { kind: 'FREE_BOUNDARY' },
      },
      intrinsicInvariants: { components: 1, boundaryComponents: 1, orientable: false, eulerCharacteristic: 0, betti1: 1 },
    },
  ];

  for (const topo of topologies) {
    const res = validateTopologySpec(topo);
    assert.equal(res.ok, true, `Topology ${topo.id} failed: ${JSON.stringify(res.errors)}`);
    assert.ok(res.value);
    assert.equal(Object.isFrozen(res.value.sides), true);
  }
});

test('validateTopologySpec rejects asymmetric partner, wrong axis partner, and orientable contradiction', () => {
  const asymmetric: QuotientTopologyData = {
    contractVersion: CONTRACT_VERSION,
    id: 'broken-asym',
    sides: {
      uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
      uMax: { kind: 'FREE_BOUNDARY' },
      vMin: { kind: 'FREE_BOUNDARY' },
      vMax: { kind: 'FREE_BOUNDARY' },
    },
    intrinsicInvariants: { components: 1, boundaryComponents: 1, orientable: true, eulerCharacteristic: 1, betti1: 0 },
  };
  assert.equal(validateTopologySpec(asymmetric).ok, false);

  const wrongAxis: QuotientTopologyData = {
    contractVersion: CONTRACT_VERSION,
    id: 'broken-axis',
    sides: {
      uMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: 1 },
      uMax: { kind: 'FREE_BOUNDARY' },
      vMin: { kind: 'FREE_BOUNDARY' },
      vMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
    },
    intrinsicInvariants: { components: 1, boundaryComponents: 1, orientable: true, eulerCharacteristic: 1, betti1: 0 },
  };
  assert.equal(validateTopologySpec(wrongAxis).ok, false);

  const orientMismatch: QuotientTopologyData = {
    contractVersion: CONTRACT_VERSION,
    id: 'broken-orient',
    sides: {
      uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: -1 },
      uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: -1 },
      vMin: { kind: 'FREE_BOUNDARY' },
      vMax: { kind: 'FREE_BOUNDARY' },
    },
    intrinsicInvariants: { components: 1, boundaryComponents: 1, orientable: true, eulerCharacteristic: 0, betti1: 1 },
  };
  const orientRes = validateTopologySpec(orientMismatch);
  assert.equal(orientRes.ok, false);
  assert.ok(orientRes.errors.some((e) => e.field === 'intrinsicInvariants.orientable'));
});

test('mapAcrossSeam verifies all 4 transitions, involutivity, POLE_COLLAPSE, FREE_BOUNDARY, and non-finite guards', () => {
  // RP2 exercises antiperiodic transitions on BOTH u and v axes in all 4 directions
  const rp2Res = createQuotientTopology({
    contractVersion: CONTRACT_VERSION,
    id: 'rp2',
    sides: {
      uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: -1 },
      uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: -1 },
      vMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: -1 },
      vMax: { kind: 'IDENTIFIED', partner: 'vMin', orientationSign: -1 },
    },
    intrinsicInvariants: { components: 1, boundaryComponents: 0, orientable: false, eulerCharacteristic: 1, betti1: 0 },
  });
  assert.equal(rp2Res.ok, true);
  const rp2 = rp2Res.value!;

  // uMax -> uMin then uMin -> uMax (involutive!)
  const t1 = rp2.mapAcrossSeam(UNIT_RECT.uMax, 0.25, 'uMax', UNIT_RECT);
  assert.equal(t1.ok, true);
  assert.deepEqual(t1.value, {
    mappedU: UNIT_RECT.uMin,
    mappedV: UNIT_RECT.vMin + UNIT_RECT.vMax - 0.25,
    jacobianDetSign: -1,
    transitionMatrix: [1, 0, 0, -1],
    collapsedToPole: false,
  });
  const t1Back = rp2.mapAcrossSeam(t1.value!.mappedU, t1.value!.mappedV, 'uMin', UNIT_RECT);
  assert.equal(t1Back.value!.mappedU, UNIT_RECT.uMax);
  assert.equal(t1Back.value!.mappedV, 0.25);

  // vMax -> vMin then vMin -> vMax (involutive!)
  const t2 = rp2.mapAcrossSeam(1.5, UNIT_RECT.vMax, 'vMax', UNIT_RECT);
  assert.equal(t2.ok, true);
  assert.deepEqual(t2.value, {
    mappedU: UNIT_RECT.uMin + UNIT_RECT.uMax - 1.5,
    mappedV: UNIT_RECT.vMin,
    jacobianDetSign: -1,
    transitionMatrix: [-1, 0, 0, 1],
    collapsedToPole: false,
  });
  const t2Back = rp2.mapAcrossSeam(t2.value!.mappedU, t2.value!.mappedV, 'vMin', UNIT_RECT);
  assert.equal(t2Back.value!.mappedU, 1.5);
  assert.equal(t2Back.value!.mappedV, UNIT_RECT.vMax);

  // Cone: vMin = POLE_COLLAPSE, vMax = FREE_BOUNDARY
  const cone = createQuotientTopology({
    contractVersion: CONTRACT_VERSION,
    id: 'cone-single-pole',
    sides: {
      uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
      uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
      vMin: { kind: 'POLE_COLLAPSE' },
      vMax: { kind: 'FREE_BOUNDARY' },
    },
    intrinsicInvariants: { components: 1, boundaryComponents: 1, orientable: true, eulerCharacteristic: 1, betti1: 0 },
  }).value!;

  const poleRes = cone.mapAcrossSeam(1.0, UNIT_RECT.vMin, 'vMin', UNIT_RECT);
  assert.equal(poleRes.ok, true);
  assert.equal(poleRes.value?.collapsedToPole, true);

  const freeRes = cone.mapAcrossSeam(1.0, UNIT_RECT.vMax, 'vMax', UNIT_RECT);
  assert.equal(freeRes.ok, true);
  assert.equal(freeRes.value, null);

  // Non-finite inputs return OUT_OF_DOMAIN without throw
  const badRes = cone.mapAcrossSeam(Number.NaN, 0, 'uMax', UNIT_RECT);
  assert.equal(badRes.ok, false);
  assert.equal(badRes.status, 'OUT_OF_DOMAIN');
  assert.ok(badRes.errors.some((e) => e.code === 'NON_FINITE_INPUT'));
});

test('ValidatedParams enforces deep immutability, brand integrity, and rejects cross-model substitution (AUD-06)', () => {
  const vp = createValidatedParams('torus', '1.0.0', { R: 2, r: 0.5, nested: { a: 1 } });
  assert.equal(Object.isFrozen(vp), true);
  assert.equal(Object.isFrozen(vp.raw), true);
  assert.equal(Object.isFrozen(vp.raw.nested), true);

  const okCheck = verifyValidatedParamsForModel(vp, 'torus', '1.0.0');
  assert.equal(okCheck.ok, true);

  const wrongModel = verifyValidatedParamsForModel(vp, 'sphere', '1.0.0');
  assert.equal(wrongModel.ok, false);
  assert.equal(wrongModel.status, 'OUT_OF_DOMAIN');
  assert.equal(wrongModel.errors[0]?.code, 'UNVALIDATED_PARAMS');

  const wrongVersion = verifyValidatedParamsForModel(vp, 'torus', '2.0.0');
  assert.equal(wrongVersion.ok, false);
  assert.equal(wrongVersion.errors[0]?.code, 'UNVALIDATED_PARAMS');

  // Forged object cast via `as unknown as ValidatedParams<...>` MUST fail at runtime!
  const forged = Object.freeze({
    modelId: 'torus',
    modelVersion: '1.0.0',
    raw: Object.freeze({ R: -999, r: -1 }),
  }) as unknown as ValidatedParams<{ R: number; r: number }>;

  const forgedCheck = verifyValidatedParamsForModel(forged, 'torus', '1.0.0');
  assert.equal(forgedCheck.ok, false);
  assert.equal(forgedCheck.status, 'OUT_OF_DOMAIN');
  assert.equal(forgedCheck.errors[0]?.code, 'UNVALIDATED_PARAMS');
});
