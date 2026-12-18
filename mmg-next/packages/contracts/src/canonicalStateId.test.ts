import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTRACT_VERSION,
  computeCanonicalStateId,
  computeCanonicalStateIdSafe,
  createQuotientTopology,
  serializeCanonicalPayload,
  type CanonicalStatePayload,
  type QuotientTopologyData,
} from './index.js';

const EXPECTED_TV01 = 'mmg1:5f766323c89c69275acd3ee4b44a34aca1e2a31f56d8b328fd3cb0b2ead3654c';
const EXPECTED_TV02 = 'mmg1:bf011506ed192f8ecfd11fdf54ad124d81dbccddb21f30fd19322a958e6a7f5c';
const EXPECTED_TV03 = 'mmg1:b9c53ae16dcdb332c326661d96fe967006bee6199a2f30c002cef2dc3c422fc5';
const EXPECTED_TV04 = 'mmg1:55c5d8407e306e61d52cfffea93670978e118a625c2642ea6d8168caac1d353d';
const EXPECTED_TV05 = 'mmg1:d4b825041531e0f767092b737436452827b4a6908b6db07eb8ba264c05db9d6a';
const EXPECTED_TV06 = 'mmg1:35cdea7d025f379ceeb4a48ca82b2d6e43d74cc20676552d2b6eeb49435420ca';

const EXPECTED_TV01_JSON =
  '{"contractVersion":"1.0.0","domain":{"kind":"rectangle","uMax":{"$f64":"0x401921fb54442d18"},"uMin":{"$f64":"0x0000000000000000"},"vMax":{"$f64":"0x400921fb54442d18"},"vMin":{"$f64":"0x0000000000000000"}},"modelId":"sphere","modelVersion":"1.0.0","params":{"R":{"$f64":"0x3ff0000000000000"}},"topology":{"id":"sphere-s2","sides":{"uMax":{"kind":"IDENTIFIED","orientationSign":{"$f64":"0x3ff0000000000000"},"partner":"uMin"},"uMin":{"kind":"IDENTIFIED","orientationSign":{"$f64":"0x3ff0000000000000"},"partner":"uMax"},"vMax":{"kind":"POLE_COLLAPSE"},"vMin":{"kind":"POLE_COLLAPSE"}}},"transforms":[]}';

test('TV-01: Sphere canonical JSON and SHA-256 match R1_MATHEMATICAL_CONTRACTS §2.5 bit-for-bit', () => {
  const payload: CanonicalStatePayload = {
    contractVersion: CONTRACT_VERSION,
    modelId: 'sphere',
    modelVersion: '1.0.0',
    domain: { kind: 'rectangle', uMin: 0, uMax: 2 * Math.PI, vMin: 0, vMax: Math.PI },
    topology: {
      id: 'sphere-s2',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'POLE_COLLAPSE' },
        vMax: { kind: 'POLE_COLLAPSE' },
      },
    },
    params: { R: 1 },
    transforms: [],
  };

  assert.equal(serializeCanonicalPayload(payload), EXPECTED_TV01_JSON);
  assert.equal(computeCanonicalStateId(payload), EXPECTED_TV01);
});

test('TV-02: Torus invariance under -0/+0 normalization, key permutation, omitted undefined and functions', () => {
  const torusA: CanonicalStatePayload = {
    contractVersion: '1.0.0',
    modelId: 'torus',
    modelVersion: '1.0.0',
    domain: { kind: 'rectangle', vMax: 2 * Math.PI, uMax: 2 * Math.PI, vMin: -0, uMin: -0 },
    topology: {
      id: 'torus-t2',
      sides: {
        vMax: { kind: 'IDENTIFIED', orientationSign: 1, partner: 'vMin' },
        uMax: { kind: 'IDENTIFIED', orientationSign: 1, partner: 'uMin' },
        vMin: { kind: 'IDENTIFIED', orientationSign: 1, partner: 'vMax' },
        uMin: { kind: 'IDENTIFIED', orientationSign: 1, partner: 'uMax' },
      },
    },
    params: {
      r: 0.5,
      R: 2,
      unusedOpt: undefined,
      ignoredHelper: () => 42,
    },
    transforms: [],
  };

  const torusB: CanonicalStatePayload = {
    contractVersion: '1.0.0',
    modelId: 'torus',
    modelVersion: '1.0.0',
    domain: { kind: 'rectangle', uMin: 0, uMax: 2 * Math.PI, vMin: 0, vMax: 2 * Math.PI },
    topology: {
      id: 'torus-t2',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: 1 },
        vMax: { kind: 'IDENTIFIED', partner: 'vMin', orientationSign: 1 },
      },
    },
    params: { R: 2, r: 0.5 },
  };

  const idA = computeCanonicalStateId(torusA);
  const idB = computeCanonicalStateId(torusB);
  assert.equal(idA, EXPECTED_TV02);
  assert.equal(idB, EXPECTED_TV02);
  assert.equal(idA, idB);
});

test('TV-03 vs TV-04: Identical numeric params with different QuotientTopologyData produce distinct IDs', () => {
  const base = {
    contractVersion: '1.0.0',
    modelId: 'parametric-strip',
    modelVersion: '1.0.0',
    domain: { kind: 'rectangle' as const, uMin: 0, uMax: 2 * Math.PI, vMin: -1, vMax: 1 },
    params: { R: 2, W: 0.8, k: 1 },
    transforms: [],
  };

  const tv03: CanonicalStatePayload = {
    ...base,
    topology: {
      id: 'orientable-annulus',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'FREE_BOUNDARY' },
        vMax: { kind: 'FREE_BOUNDARY' },
      },
    },
  };

  const tv04: CanonicalStatePayload = {
    ...base,
    topology: {
      id: 'mobius-band',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: -1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: -1 },
        vMin: { kind: 'FREE_BOUNDARY' },
        vMax: { kind: 'FREE_BOUNDARY' },
      },
    },
  };

  const id3 = computeCanonicalStateId(tv03);
  const id4 = computeCanonicalStateId(tv04);
  assert.equal(id3, EXPECTED_TV03);
  assert.equal(id4, EXPECTED_TV04);
  assert.notEqual(id3, id4);

  // Even if someone forgot to rename topology.id and only flipped orientationSign, hashes MUST STILL differ
  const tv04SameIdName: CanonicalStatePayload = {
    ...base,
    topology: {
      id: 'orientable-annulus',
      sides: tv04.topology.sides,
    },
  };
  assert.notEqual(computeCanonicalStateId(tv04SameIdName), id3);
});

test('TV-05: Changing contractVersion produces a different CanonicalStateId', () => {
  const torusV2: CanonicalStatePayload = {
    contractVersion: '2.0.0',
    modelId: 'torus',
    modelVersion: '1.0.0',
    domain: { kind: 'rectangle', uMin: 0, uMax: 2 * Math.PI, vMin: 0, vMax: 2 * Math.PI },
    topology: {
      id: 'torus-t2',
      sides: {
        uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
        uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
        vMin: { kind: 'IDENTIFIED', partner: 'vMax', orientationSign: 1 },
        vMax: { kind: 'IDENTIFIED', partner: 'vMin', orientationSign: 1 },
      },
    },
    params: { R: 2, r: 0.5 },
    transforms: [],
  };

  const id5 = computeCanonicalStateId(torusV2);
  assert.equal(id5, EXPECTED_TV05);
  assert.notEqual(id5, EXPECTED_TV02);
});

test('TV-06: Single-pole Cone canonical serialization matches AUD-05 / AUD-03 vector', () => {
  const coneTopologyData: QuotientTopologyData = {
    contractVersion: CONTRACT_VERSION,
    id: 'cone-single-pole',
    sides: {
      uMin: { kind: 'IDENTIFIED', partner: 'uMax', orientationSign: 1 },
      uMax: { kind: 'IDENTIFIED', partner: 'uMin', orientationSign: 1 },
      vMin: { kind: 'POLE_COLLAPSE' },
      vMax: { kind: 'FREE_BOUNDARY' },
    },
    intrinsicInvariants: {
      components: 1,
      boundaryComponents: 1,
      orientable: true,
      eulerCharacteristic: 1,
      betti1: 0,
    },
  };

  const specRes = createQuotientTopology(coneTopologyData);
  assert.equal(specRes.ok, true);
  assert.ok(specRes.value);

  const payloadWithSpec: CanonicalStatePayload = {
    contractVersion: CONTRACT_VERSION,
    modelId: 'cone',
    modelVersion: '1.0.0',
    domain: { kind: 'rectangle', uMin: 0, uMax: 2 * Math.PI, vMin: 0, vMax: 1 },
    topology: specRes.value, // contains mapAcrossSeam function and intrinsicInvariants!
    params: { H: 2, R: 1 },
    transforms: [],
  };

  assert.equal(computeCanonicalStateId(payloadWithSpec), EXPECTED_TV06);
});

test('Number 1.0 cannot collide with string "0x3ff0000000000000" due to $f64 tag', () => {
  const common = {
    contractVersion: '1.0.0',
    modelId: 'test',
    modelVersion: '1.0.0',
    domain: { kind: 'rectangle' as const, uMin: 0, uMax: 1, vMin: 0, vMax: 1 },
    topology: {
      id: 'disk',
      sides: {
        uMin: { kind: 'FREE_BOUNDARY' as const },
        uMax: { kind: 'FREE_BOUNDARY' as const },
        vMin: { kind: 'FREE_BOUNDARY' as const },
        vMax: { kind: 'FREE_BOUNDARY' as const },
      },
    },
  };
  const idNum = computeCanonicalStateId({ ...common, params: { a: 1.0 } });
  const idStr = computeCanonicalStateId({ ...common, params: { a: '0x3ff0000000000000' } });
  assert.notEqual(idNum, idStr);
});

test('computeCanonicalStateIdSafe rejects invalid payloads without throwing', () => {
  const nullRes = computeCanonicalStateIdSafe(null);
  assert.equal(nullRes.ok, false);
  assert.equal(nullRes.status, 'OUT_OF_DOMAIN');
  assert.equal(nullRes.value, null);
  assert.equal(nullRes.evidence.tier, 'NOT_EVALUATED');

  const badDomainRes = computeCanonicalStateIdSafe({
    contractVersion: '1.0.0',
    modelId: '',
    modelVersion: '1.0.0',
    domain: { kind: 'rectangle', uMin: 2, uMax: 1, vMin: 0, vMax: Number.NaN },
    topology: {
      id: 'disk',
      sides: {
        uMin: { kind: 'FREE_BOUNDARY' },
        uMax: { kind: 'FREE_BOUNDARY' },
        vMin: { kind: 'FREE_BOUNDARY' },
        vMax: { kind: 'FREE_BOUNDARY' },
      },
    },
    params: {},
  });
  assert.equal(badDomainRes.ok, false);
  assert.equal(badDomainRes.status, 'OUT_OF_DOMAIN');
  assert.ok(badDomainRes.errors.length >= 2);
});
