import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTRACT_VERSION,
  type CertificationProof,
  type EvidenceRecord,
  type RegisteredTheoremId,
} from '@mmg-next/contracts';
import {
  assertValidEvidenceInvariant,
  combineEvidence,
  createEvidenceRecord,
  createFrozenTheoremRegistry,
  downgradeEvidence,
  EvidenceInvariantError,
  getPromotedEvidenceProvenance,
  isAuthenticPromotedEvidence,
  isEvidenceRecordValid,
  requestPromotion,
  requireScope,
  sanitizeEvidence,
  type TheoremRegistry,
} from './index.js';

const REGISTRY = createFrozenTheoremRegistry([
  {
    id: 'THM_IEEE754_OUTWARD_ROUNDING_V1',
    statement: 'Correctly rounded RN binary64 operations satisfy nextDown(y) <= x <= nextUp(y)',
    reference: 'R1_NUMERICAL_FOUNDATION.md §1.2 Theorem 1',
  },
  {
    id: 'THM_TORUS_EMBEDDING_CONDITION_V1',
    statement: 'Standard torus with 0 < r < R is smoothly embedded in R^3',
    reference: 'Classical differential geometry',
  },
]);

const VALID_CERT_PROOF: CertificationProof = {
  proofKind: 'IEEE754_INTERVAL_THEOREM',
  unresolvedCount: 0,
  outwardRoundingVerified: true,
  certificateDigest: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
};

test('Lattice axioms: idempotence, commutativity, associativity, and minimum tier dominance', () => {
  const heuristic = createEvidenceRecord({
    tier: 'HEURISTIC',
    methodId: 'm.heuristic',
    independenceLevel: 'SELF_CONSISTENCY',
    validityAssumptions: ['A1'],
    limitations: ['L1'],
  });
  const verified = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.verified',
    independenceLevel: 'INDEPENDENT_INTERNAL',
    validityAssumptions: ['A2'],
    errorBound: 1e-14,
    limitations: ['L2'],
  });
  const certProm = requestPromotion(verified, 'CERTIFIED', {
    certificationProof: VALID_CERT_PROOF,
    independenceLevel: 'INDEPENDENT_EXTERNAL',
    errorBound: 1e-15,
  });
  assert.equal(certProm.allowed, true);
  const certified = certProm.record;

  // Idempotence
  const idem = combineEvidence([verified, verified], 'm.verified');
  assert.deepEqual(idem, verified);

  // Commutativity
  const c1 = combineEvidence([heuristic, verified, certified], 'm.joint');
  const c2 = combineEvidence([certified, heuristic, verified], 'm.joint');
  assert.deepEqual(c1, c2);
  assert.equal(c1.tier, 'HEURISTIC');
  assert.equal(c1.independenceLevel, 'SELF_CONSISTENCY');
  assert.equal(c1.errorBound, 1e-14);

  // Associativity
  const left = combineEvidence([combineEvidence([heuristic, verified], 'tmp'), certified], 'm.assoc');
  const right = combineEvidence([heuristic, combineEvidence([verified, certified], 'tmp')], 'm.assoc');
  assert.deepEqual(left, right);

  // Combining two PROVED records with distinct theorems remains valid, commutative, associative
  const p1 = requestPromotion(verified, 'PROVED', {
    theoremRegistry: REGISTRY,
    theoremId: 'THM_IEEE754_OUTWARD_ROUNDING_V1',
    predicateVerified: true,
  }).record;
  const p2 = requestPromotion(verified, 'PROVED', {
    theoremRegistry: REGISTRY,
    theoremId: 'THM_TORUS_EMBEDDING_CONDITION_V1',
    predicateVerified: true,
  }).record;
  const pCombAB = combineEvidence([p1, p2], 'm.proved');
  const pCombBA = combineEvidence([p2, p1], 'm.proved');
  assert.deepEqual(pCombAB, pCombBA);
  assert.equal(pCombAB.tier, 'PROVED');
  assert.equal(isEvidenceRecordValid(pCombAB), true);
  assertValidEvidenceInvariant(pCombAB, REGISTRY);
});

test('Forbidden promotions to PROVED are rejected via PromotionResult without throw', () => {
  const base = createEvidenceRecord({
    tier: 'HEURISTIC',
    methodId: 'm.test',
    independenceLevel: 'SELF_CONSISTENCY',
  });

  // 1. Unregistered theorem
  const r1 = requestPromotion(base, 'PROVED', {
    theoremRegistry: REGISTRY,
    theoremId: 'UNREGISTERED_FAKE_THEOREM',
    predicateVerified: true,
  });
  assert.equal(r1.allowed, false);
  assert.equal(r1.rejectionCode, 'PROVED_REQUIRES_REGISTERED_THEOREM');
  assert.equal(r1.record.tier, 'HEURISTIC');

  // 2. Registered theorem, but applicability predicate NOT verified
  const r2 = requestPromotion(base, 'PROVED', {
    theoremRegistry: REGISTRY,
    theoremId: 'THM_TORUS_EMBEDDING_CONDITION_V1',
    predicateVerified: false,
  });
  assert.equal(r2.allowed, false);
  assert.equal(r2.rejectionCode, 'RUNTIME_ESCALATION_FORBIDDEN');
  assert.equal(r2.record.tier, 'HEURISTIC');

  // 3. Forged/spoofed TheoremRegistry bypassing createFrozenTheoremRegistry
  const forgedRegistry = Object.freeze({
    has: () => true,
    get: () => undefined,
    listIds: () => [],
  }) as unknown as TheoremRegistry;
  const r3 = requestPromotion(base, 'PROVED', {
    theoremRegistry: forgedRegistry,
    theoremId: 'ANY_ID',
    predicateVerified: true,
  });
  assert.equal(r3.allowed, false);
  assert.equal(r3.rejectionCode, 'PROVED_REQUIRES_REGISTERED_THEOREM');
});

test('Forbidden promotions to CERTIFIED are rejected via PromotionResult without throw', () => {
  const base = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.interval',
    independenceLevel: 'INDEPENDENT_INTERNAL',
    errorBound: 1e-12,
  });

  // 1. Missing CertificationProof
  const r1 = requestPromotion(base, 'CERTIFIED', {});
  assert.equal(r1.allowed, false);
  assert.equal(r1.rejectionCode, 'CERTIFIED_REQUIRES_VALID_PROOF');
  assert.equal(r1.record.tier, 'VERIFIED_NUM');

  // 2. unresolvedCount > 0
  const r2 = requestPromotion(base, 'CERTIFIED', {
    certificationProof: {
      ...VALID_CERT_PROOF,
      unresolvedCount: 3 as unknown as 0,
    },
  });
  assert.equal(r2.allowed, false);
  assert.equal(r2.rejectionCode, 'UNRESOLVED_CERTIFICATION_REGIONS');

  // 3. outwardRoundingVerified !== true
  const r3 = requestPromotion(base, 'CERTIFIED', {
    certificationProof: {
      ...VALID_CERT_PROOF,
      outwardRoundingVerified: false as unknown as true,
    },
  });
  assert.equal(r3.allowed, false);
  assert.equal(r3.rejectionCode, 'CERTIFIED_REQUIRES_VALID_PROOF');

  // 4. Empty certificateDigest
  const r4 = requestPromotion(base, 'CERTIFIED', {
    certificationProof: {
      ...VALID_CERT_PROOF,
      certificateDigest: '',
    },
  });
  assert.equal(r4.allowed, false);
  assert.equal(r4.rejectionCode, 'CERTIFIED_REQUIRES_VALID_PROOF');
});

test('Corrupted EvidenceRecords are sanitized to NOT_EVALUATED and cannot bypass Guard', () => {
  const fakeProvedWithoutTheorem: EvidenceRecord = {
    contractVersion: CONTRACT_VERSION,
    tier: 'PROVED',
    methodId: 'm.spoof',
    independenceLevel: 'SELF_CONSISTENCY',
    validityAssumptions: [],
    limitations: [],
  };
  assert.equal(isEvidenceRecordValid(fakeProvedWithoutTheorem), false);

  const sanitized = sanitizeEvidence(fakeProvedWithoutTheorem);
  assert.equal(sanitized.tier, 'NOT_EVALUATED');
  assert.ok(sanitized.limitations.includes('CORRUPTED_EVIDENCE_RECORD'));

  const combinedWithCorrupt = combineEvidence([fakeProvedWithoutTheorem], 'm.combine');
  assert.equal(combinedWithCorrupt.tier, 'NOT_EVALUATED');
  assert.ok(combinedWithCorrupt.limitations.includes('CORRUPTED_EVIDENCE_RECORD'));

  const emptyCombine = combineEvidence([], 'm.empty');
  assert.equal(emptyCombine.tier, 'NOT_EVALUATED');
  assert.ok(emptyCombine.limitations.includes('CORRUPTED_EVIDENCE_RECORD'));

  // Trying to smuggle PROVED through createEvidenceRecord fails cleanly to NOT_EVALUATED
  const smuggled = createEvidenceRecord({
    tier: 'PROVED' as unknown as 'VERIFIED_NUM',
    methodId: 'm.smuggle',
    independenceLevel: 'SELF_CONSISTENCY',
  });
  assert.equal(smuggled.tier, 'NOT_EVALUATED');
});

test('downgradeEvidence strips privileged artifacts and never escalates', () => {
  const base = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.test',
    independenceLevel: 'INDEPENDENT_INTERNAL',
    errorBound: 1e-12,
  });
  const proved = requestPromotion(base, 'PROVED', {
    theoremRegistry: REGISTRY,
    theoremId: 'THM_IEEE754_OUTWARD_ROUNDING_V1',
    predicateVerified: true,
  }).record;

  const down = downgradeEvidence(proved, 'HEURISTIC', 'FALLBACK_USED');
  assert.equal(down.tier, 'HEURISTIC');
  assert.equal(down.theoremId, undefined);
  assert.equal(down.certificationProof, undefined);
  assert.ok(down.limitations.includes('FALLBACK_USED'));

  // Calling downgradeEvidence with a HIGHER tier must NOT escalate
  const noEscalate = downgradeEvidence(down, 'CERTIFIED', 'ATTEMPT_UP');
  assert.equal(noEscalate.tier, 'HEURISTIC');
  assert.ok(noEscalate.limitations.includes('DOWNGRADE_ESCALATION_IGNORED'));
});

test('assertValidEvidenceInvariant throws EvidenceInvariantError on programming contract violation', () => {
  const fakeProved: EvidenceRecord = {
    contractVersion: CONTRACT_VERSION,
    tier: 'PROVED',
    methodId: 'm.bad',
    independenceLevel: 'ANALYTICAL_ORACLE',
    theoremId: 'NOT_IN_REGISTRY' as RegisteredTheoremId,
    validityAssumptions: [],
    limitations: [],
  };

  assert.throws(
    () => assertValidEvidenceInvariant(fakeProved, REGISTRY),
    (err: unknown) =>
      err instanceof EvidenceInvariantError && err.code === 'PROVED_REQUIRES_REGISTERED_THEOREM'
  );

  assert.throws(
    () => assertValidEvidenceInvariant(null),
    (err: unknown) =>
      err instanceof EvidenceInvariantError && err.code === 'CORRUPTED_EVIDENCE_RECORD'
  );
});

test('Combinatorial and cellular homology witnesses are accepted for CERTIFIED and validated strictly', () => {
  const base = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.topology.homology',
    independenceLevel: 'INDEPENDENT_INTERNAL',
    claimScope: 'FINITE_MESH_COMPLEX',
    errorBound: 0,
  });

  const validHomologyProof: CertificationProof = {
    proofKind: 'CELLULAR_HOMOLOGY_WITNESS',
    unresolvedCount: 0,
    exactArithmeticVerified: true,
    chainConditionVerified: true,
    certificateDigest: 'b2c3d4e5f60718293a4b5c6d7e8f90a1',
  };

  const okHomology = requestPromotion(base, 'CERTIFIED', {
    certificationProof: validHomologyProof,
    independenceLevel: 'INDEPENDENT_EXTERNAL',
    errorBound: 0,
  });
  assert.equal(okHomology.allowed, true);
  assert.equal(okHomology.record.tier, 'CERTIFIED');
  assert.equal(okHomology.record.claimScope, 'FINITE_MESH_COMPLEX');
  assert.equal(okHomology.record.certificationProof?.proofKind, 'CELLULAR_HOMOLOGY_WITNESS');
  assert.equal(isEvidenceRecordValid(okHomology.record), true);

  const validCombProof: CertificationProof = {
    proofKind: 'COMBINATORIAL_WITNESS',
    unresolvedCount: 0,
    exactArithmeticVerified: true,
    chainConditionVerified: true,
    certificateDigest: 'c3d4e5f60718293a4b5c6d7e8f90a1b2',
  };
  const okComb = requestPromotion(base, 'CERTIFIED', {
    certificationProof: validCombProof,
  });
  assert.equal(okComb.allowed, true);
  assert.equal(okComb.record.tier, 'CERTIFIED');

  // Missing exactArithmeticVerified or chainConditionVerified MUST be rejected
  const badChain = requestPromotion(base, 'CERTIFIED', {
    certificationProof: {
      proofKind: 'CELLULAR_HOMOLOGY_WITNESS',
      unresolvedCount: 0,
      exactArithmeticVerified: true,
      chainConditionVerified: false as unknown as true,
      certificateDigest: 'b2c3d4e5f60718293a4b5c6d7e8f90a1',
    },
  });
  assert.equal(badChain.allowed, false);
  assert.equal(badChain.rejectionCode, 'CERTIFIED_REQUIRES_VALID_PROOF');

  const badExact = requestPromotion(base, 'CERTIFIED', {
    certificationProof: {
      proofKind: 'COMBINATORIAL_WITNESS',
      unresolvedCount: 0,
      exactArithmeticVerified: false as unknown as true,
      chainConditionVerified: true,
      certificateDigest: 'c3d4e5f60718293a4b5c6d7e8f90a1b2',
    },
  });
  assert.equal(badExact.allowed, false);
  assert.equal(badExact.rejectionCode, 'CERTIFIED_REQUIRES_VALID_PROOF');
});

test('EvidenceClaimScope narrows under combineEvidence, blocks silent widening, and enforces requireScope', () => {
  const meshRec = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.mesh12x12',
    independenceLevel: 'INDEPENDENT_INTERNAL',
    claimScope: 'FINITE_MESH_COMPLEX',
    errorBound: 0,
  });
  const compactRec = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.domain',
    independenceLevel: 'INDEPENDENT_INTERNAL',
    claimScope: 'COMPACT_DOMAIN',
    errorBound: 1e-12,
  });

  // combineEvidence narrows claimScope to the strictest (minimum rank) scope
  const combined = combineEvidence([compactRec, meshRec], 'm.joint.scope');
  assert.equal(combined.claimScope, 'FINITE_MESH_COMPLEX');

  // Non-PROVED promotion MUST NOT silently widen FINITE_MESH_COMPLEX -> GLOBAL_PARAMETER_FAMILY
  const widenDenied = requestPromotion(meshRec, 'CERTIFIED', {
    claimScope: 'GLOBAL_PARAMETER_FAMILY',
    certificationProof: {
      proofKind: 'COMBINATORIAL_WITNESS',
      unresolvedCount: 0,
      exactArithmeticVerified: true,
      chainConditionVerified: true,
      certificateDigest: 'd4e5f60718293a4b5c6d7e8f90a1b2c3',
    },
  });
  assert.equal(widenDenied.allowed, false);
  assert.equal(widenDenied.rejectionCode, 'SCOPE_REQUIREMENT_UNMET');
  assert.equal(widenDenied.record.claimScope, 'FINITE_MESH_COMPLEX');

  // Registered PROVED theorem MAY establish GLOBAL_PARAMETER_FAMILY scope
  const provedGlobal = requestPromotion(meshRec, 'PROVED', {
    theoremRegistry: REGISTRY,
    theoremId: 'THM_TORUS_EMBEDDING_CONDITION_V1',
    predicateVerified: true,
    claimScope: 'GLOBAL_PARAMETER_FAMILY',
  });
  assert.equal(provedGlobal.allowed, true);
  assert.equal(provedGlobal.record.claimScope, 'GLOBAL_PARAMETER_FAMILY');

  // requireScope gate tests
  const meshCheck = requireScope(meshRec, 'FINITE_MESH_COMPLEX');
  assert.equal(meshCheck.allowed, true);

  const tooBroad = requireScope(meshRec, 'COMPACT_DOMAIN');
  assert.equal(tooBroad.allowed, false);
  assert.equal(tooBroad.rejectionCode, 'SCOPE_REQUIREMENT_UNMET');

  const globalSatisfiesCompact = requireScope(provedGlobal.record, 'COMPACT_DOMAIN');
  assert.equal(globalSatisfiesCompact.allowed, true);

  const missingScopeRec = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.noScope',
    independenceLevel: 'INDEPENDENT_INTERNAL',
    errorBound: 1e-12,
  });
  const missingScopeRes = requireScope(missingScopeRec, 'POINT_VALUE');
  assert.equal(missingScopeRes.allowed, false);
  assert.equal(missingScopeRes.rejectionCode, 'SCOPE_REQUIREMENT_UNMET');

  const corruptScopeRes = requireScope(null, 'POINT_VALUE');
  assert.equal(corruptScopeRes.allowed, false);
  assert.equal(corruptScopeRes.rejectionCode, 'CORRUPTED_EVIDENCE_RECORD');
});

test('M3.1.3-B.3 (D-2, R-2): TheoremRegistry hides brand in WeakSet and resists symbol extraction, property cloning, and mutation', () => {
  const inputEntries = [
    {
      id: 'THM_IMMUTABLE_V1',
      statement: 'Original theorem statement.',
      reference: 'Original reference',
    },
    {
      id: 'THM_BAD_NESTED_OBJ',
      statement: { nested: 'mutable' } as unknown as string,
      reference: 'bad',
    },
    {
      id: 'THM_BAD_NESTED_REF',
      statement: 'ok',
      reference: ['mutable'] as unknown as string,
    },
  ];
  const reg = createFrozenTheoremRegistry(inputEntries);

  // 1. Zero symbols exposed — brand cannot be extracted
  assert.deepEqual(Object.getOwnPropertySymbols(reg), []);

  // 2. Copying all own properties/descriptors into a new frozen object cannot forge a registry
  const cloned = Object.freeze(
    Object.defineProperties({}, Object.getOwnPropertyDescriptors(reg))
  ) as unknown as TheoremRegistry;
  const base = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.brandTest',
    independenceLevel: 'INDEPENDENT_EXTERNAL',
    claimScope: 'COMPACT_DOMAIN',
  });
  const clonedPromo = requestPromotion(base, 'PROVED', {
    theoremRegistry: cloned,
    theoremId: 'THM_IMMUTABLE_V1',
    predicateVerified: true,
    claimScope: 'COMPACT_DOMAIN',
  });
  assert.equal(clonedPromo.allowed, false);
  assert.equal(clonedPromo.rejectionCode, 'PROVED_REQUIRES_REGISTERED_THEOREM');

  // 3. Forged registry with arbitrary methods fails both requestPromotion and assertValidEvidenceInvariant
  const fakeReg = Object.freeze({
    has: () => true,
    get: (id: string) => ({ id, statement: 'fake', reference: 'fake' }),
    listIds: () => ['THM_FAKE' as RegisteredTheoremId],
  }) as unknown as TheoremRegistry;
  assert.equal(
    requestPromotion(base, 'PROVED', {
      theoremRegistry: fakeReg,
      theoremId: 'THM_FAKE',
      predicateVerified: true,
    }).allowed,
    false
  );
  const validProved = requestPromotion(base, 'PROVED', {
    theoremRegistry: reg,
    theoremId: 'THM_IMMUTABLE_V1',
    predicateVerified: true,
    claimScope: 'COMPACT_DOMAIN',
  });
  assert.equal(validProved.allowed, true);
  assert.throws(
    () => assertValidEvidenceInvariant(validProved.record, cloned),
    (err: unknown) =>
      err instanceof EvidenceInvariantError && err.code === 'PROVED_REQUIRES_REGISTERED_THEOREM'
  );
  assert.throws(
    () => assertValidEvidenceInvariant(validProved.record, fakeReg),
    (err: unknown) =>
      err instanceof EvidenceInvariantError && err.code === 'PROVED_REQUIRES_REGISTERED_THEOREM'
  );

  // 4. Non-string nested statement/reference entries are rejected at registration time (R-2)
  assert.equal(reg.has('THM_BAD_NESTED_OBJ'), false);
  assert.equal(reg.has('THM_BAD_NESTED_REF'), false);

  // 5. Mutating original input array/entries after registration does not affect registry
  inputEntries[0]!.statement = 'MUTATED';
  inputEntries[0]!.reference = 'MUTATED_REF';
  inputEntries.push({ id: 'THM_INJECTED', statement: 'evil', reference: 'evil' });
  const stored = reg.get('THM_IMMUTABLE_V1')!;
  assert.equal(stored.statement, 'Original theorem statement.');
  assert.equal(stored.reference, 'Original reference');
  assert.equal(reg.has('THM_INJECTED'), false);

  // 6. Registry, entry, and listIds() are frozen
  assert.equal(Object.isFrozen(reg), true);
  assert.equal(Object.isFrozen(stored), true);
  assert.equal(Object.isFrozen(reg.listIds()), true);
  assert.throws(() => {
    (stored as { statement: string }).statement = 'tampered';
  });
  assert.throws(() => {
    (reg.listIds() as unknown as string[]).push('TAMPERED');
  });
});

test('M3.1.3-B.3 (R-1, R-3): Unforgeable requestPromotion provenance and strict string-array validation', () => {
  const base = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'm.prov',
    independenceLevel: 'INDEPENDENT_EXTERNAL',
    claimScope: 'COMPACT_DOMAIN',
  });
  const bindingDigest = '1234567890abcdef'.repeat(4);

  // Plain frozen objects with forged marker strings are NOT authentic promoted records (R-1)
  const forgedProved = Object.freeze({
    contractVersion: CONTRACT_VERSION,
    tier: 'PROVED' as const,
    methodId: 'm.prov',
    independenceLevel: 'ANALYTICAL_ORACLE' as const,
    claimScope: 'COMPACT_DOMAIN' as const,
    theoremId: 'THM_IEEE754_OUTWARD_ROUNDING_V1' as RegisteredTheoremId,
    errorBound: 0,
    validityAssumptions: Object.freeze(['THEOREM_VERIFIED:THM_IEEE754_OUTWARD_ROUNDING_V1']),
    limitations: Object.freeze([]),
  });
  assert.equal(isAuthenticPromotedEvidence(forgedProved), false);
  assert.equal(getPromotedEvidenceProvenance(forgedProved), undefined);

  const forgedCert = Object.freeze({
    contractVersion: CONTRACT_VERSION,
    tier: 'CERTIFIED' as const,
    methodId: 'm.prov',
    independenceLevel: 'INDEPENDENT_EXTERNAL' as const,
    claimScope: 'COMPACT_DOMAIN' as const,
    certificationProof: Object.freeze({
      proofKind: 'IEEE754_INTERVAL_THEOREM' as const,
      unresolvedCount: 0 as const,
      outwardRoundingVerified: true as const,
      certificateDigest: bindingDigest,
    }),
    validityAssumptions: Object.freeze(['CERTIFIED_PROOF:IEEE754_INTERVAL_THEOREM']),
    limitations: Object.freeze([]),
  });
  assert.equal(isAuthenticPromotedEvidence(forgedCert), false);
  assert.equal(getPromotedEvidenceProvenance(forgedCert), undefined);

  // Authentic PROVED with valid claimBindingDigest records unforgeable metadata
  const provedPromo = requestPromotion(base, 'PROVED', {
    theoremRegistry: REGISTRY,
    theoremId: 'THM_IEEE754_OUTWARD_ROUNDING_V1',
    predicateVerified: true,
    claimScope: 'COMPACT_DOMAIN',
    claimBindingDigest: bindingDigest,
  });
  assert.equal(provedPromo.allowed, true);
  assert.equal(isAuthenticPromotedEvidence(provedPromo.record), true);
  const provedProv = getPromotedEvidenceProvenance(provedPromo.record)!;
  assert.equal(provedProv.tier, 'PROVED');
  assert.equal(provedProv.theoremId, 'THM_IEEE754_OUTWARD_ROUNDING_V1');
  assert.equal(provedProv.claimBindingDigest, bindingDigest);

  // Shallow clone loses WeakMap provenance!
  const clonedRecord = Object.freeze({ ...provedPromo.record });
  assert.equal(isAuthenticPromotedEvidence(clonedRecord), false);
  assert.equal(getPromotedEvidenceProvenance(clonedRecord), undefined);

  // Invalid claimBindingDigest format rejected cleanly
  const badDigestPromo = requestPromotion(base, 'PROVED', {
    theoremRegistry: REGISTRY,
    theoremId: 'THM_IEEE754_OUTWARD_ROUNDING_V1',
    predicateVerified: true,
    claimScope: 'COMPACT_DOMAIN',
    claimBindingDigest: 'NOT_A_SHA256',
  });
  assert.equal(badDigestPromo.allowed, false);

  // R-3: non-string elements inside validityAssumptions or limitations fail isEvidenceRecordValid
  assert.equal(
    isEvidenceRecordValid({
      ...base,
      validityAssumptions: [123 as unknown as string],
    }),
    false
  );
  assert.equal(
    isEvidenceRecordValid({
      ...base,
      limitations: [{} as unknown as string],
    }),
    false
  );
});

