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
