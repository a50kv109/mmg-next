import {
  CONTRACT_VERSION,
  EVIDENCE_CLAIM_SCOPE_RANK,
  EVIDENCE_TIER_RANK,
  INDEPENDENCE_LEVEL_RANK,
  type CertificationProof,
  type CombinatorialCertificationProofKind,
  type EvidenceClaimScope,
  type EvidenceRecord,
  type EvidenceTier,
  type IndependenceLevel,
  type IntervalCertificationProofKind,
  type RegisteredTheoremId,
} from '@mmg-next/contracts';

const VALID_INTERVAL_PROOF_KINDS = new Set<IntervalCertificationProofKind>([
  'IEEE754_INTERVAL_THEOREM',
  'INTERVAL_BVH_EXCLUSION',
  'KRAWCZYK_EXISTENCE',
]);

const VALID_COMBINATORIAL_PROOF_KINDS = new Set<CombinatorialCertificationProofKind>([
  'COMBINATORIAL_WITNESS',
  'CELLULAR_HOMOLOGY_WITNESS',
]);

function uniqueSorted(items: readonly string[]): readonly string[] {
  return Object.freeze([...new Set(items)].sort());
}

export function isValidCertificationProof(
  proof: CertificationProof | null | undefined
): proof is CertificationProof {
  if (!proof || typeof proof !== 'object') return false;
  if (proof.unresolvedCount !== 0) return false;
  if (typeof proof.certificateDigest !== 'string' || proof.certificateDigest.trim().length < 8) {
    return false;
  }
  if (VALID_INTERVAL_PROOF_KINDS.has(proof.proofKind as IntervalCertificationProofKind)) {
    return (proof as { outwardRoundingVerified?: unknown }).outwardRoundingVerified === true;
  }
  if (VALID_COMBINATORIAL_PROOF_KINDS.has(proof.proofKind as CombinatorialCertificationProofKind)) {
    const comb = proof as {
      exactArithmeticVerified?: unknown;
      chainConditionVerified?: unknown;
    };
    return comb.exactArithmeticVerified === true && comb.chainConditionVerified === true;
  }
  return false;
}

export function isEvidenceRecordValid(
  record: EvidenceRecord | null | undefined
): record is EvidenceRecord {
  if (!record || typeof record !== 'object') return false;
  if (record.contractVersion !== CONTRACT_VERSION) return false;
  if (typeof record.tier !== 'string' || !(record.tier in EVIDENCE_TIER_RANK)) return false;
  if (typeof record.methodId !== 'string' || record.methodId.trim().length === 0) return false;
  if (
    typeof record.independenceLevel !== 'string' ||
    !(record.independenceLevel in INDEPENDENCE_LEVEL_RANK)
  ) {
    return false;
  }
  if (
    !Array.isArray(record.validityAssumptions) ||
    !record.validityAssumptions.every((item) => typeof item === 'string') ||
    !Array.isArray(record.limitations) ||
    !record.limitations.every((item) => typeof item === 'string')
  ) {
    return false;
  }
  if (
    record.claimScope !== undefined &&
    (typeof record.claimScope !== 'string' || !(record.claimScope in EVIDENCE_CLAIM_SCOPE_RANK))
  ) {
    return false;
  }
  if (
    record.errorBound !== undefined &&
    (typeof record.errorBound !== 'number' ||
      !Number.isFinite(record.errorBound) ||
      record.errorBound < 0)
  ) {
    return false;
  }
  if (record.tier === 'PROVED') {
    if (typeof record.theoremId !== 'string' || record.theoremId.trim().length === 0) {
      return false;
    }
  }
  if (record.tier === 'CERTIFIED') {
    if (!isValidCertificationProof(record.certificationProof)) {
      return false;
    }
  }
  return true;
}

export function freezeEvidenceRecord(record: EvidenceRecord): EvidenceRecord {
  const base: {
    contractVersion: typeof CONTRACT_VERSION;
    tier: EvidenceTier;
    methodId: string;
    independenceLevel: IndependenceLevel;
    claimScope?: EvidenceClaimScope;
    validityAssumptions: readonly string[];
    limitations: readonly string[];
    theoremId?: RegisteredTheoremId;
    certificationProof?: CertificationProof;
    errorBound?: number;
  } = {
    contractVersion: CONTRACT_VERSION,
    tier: record.tier,
    methodId: record.methodId,
    independenceLevel: record.independenceLevel,
    validityAssumptions: uniqueSorted(record.validityAssumptions),
    limitations: uniqueSorted(record.limitations),
  };

  if (record.claimScope !== undefined) {
    base.claimScope = record.claimScope;
  }
  if (record.tier === 'PROVED' && record.theoremId !== undefined) {
    base.theoremId = record.theoremId;
  }
  if (record.tier === 'CERTIFIED' && record.certificationProof !== undefined) {
    base.certificationProof = Object.freeze({ ...record.certificationProof });
  }
  if (record.errorBound !== undefined) {
    base.errorBound = record.errorBound;
  }

  return Object.freeze(base);
}

/**
 * Total sanitizer: validates an EvidenceRecord and forcibly downgrades any
 * missing/corrupted record to NOT_EVALUATED with CORRUPTED_EVIDENCE_RECORD (0 throw).
 */
export function sanitizeEvidence(record: EvidenceRecord | null | undefined): EvidenceRecord {
  if (isEvidenceRecordValid(record)) {
    return freezeEvidenceRecord(record);
  }
  const raw = record as Partial<EvidenceRecord> | null | undefined;
  const fallbackMethod =
    raw && typeof raw === 'object' && typeof raw.methodId === 'string' && raw.methodId.trim().length > 0
      ? raw.methodId
      : 'evidence.unknown';
  const existingLimitations =
    raw && typeof raw === 'object' && Array.isArray(raw.limitations)
      ? raw.limitations.filter((x: unknown): x is string => typeof x === 'string')
      : [];
  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    tier: 'NOT_EVALUATED',
    methodId: fallbackMethod,
    independenceLevel: 'SELF_CONSISTENCY',
    validityAssumptions: Object.freeze([]),
    limitations: uniqueSorted([...existingLimitations, 'CORRUPTED_EVIDENCE_RECORD']),
  });
}

export interface BaseEvidenceInput {
  readonly tier: 'NOT_EVALUATED' | 'EXPERIMENTAL' | 'HEURISTIC' | 'VERIFIED_NUM';
  readonly methodId: string;
  readonly independenceLevel: IndependenceLevel;
  readonly claimScope?: EvidenceClaimScope;
  readonly validityAssumptions?: readonly string[];
  readonly errorBound?: number;
  readonly limitations?: readonly string[];
}

/**
 * Safe factory for non-privileged evidence tiers (<= VERIFIED_NUM).
 * Privileged tiers (CERTIFIED, PROVED) MUST be obtained through requestPromotion.
 */
export function createEvidenceRecord(input: BaseEvidenceInput): EvidenceRecord {
  const rank = EVIDENCE_TIER_RANK[input.tier];
  if (rank === undefined || rank > EVIDENCE_TIER_RANK.VERIFIED_NUM) {
    return sanitizeEvidence(null);
  }
  const candidate: {
    contractVersion: typeof CONTRACT_VERSION;
    tier: 'NOT_EVALUATED' | 'EXPERIMENTAL' | 'HEURISTIC' | 'VERIFIED_NUM';
    methodId: string;
    independenceLevel: IndependenceLevel;
    claimScope?: EvidenceClaimScope;
    validityAssumptions: readonly string[];
    errorBound?: number;
    limitations: readonly string[];
  } = {
    contractVersion: CONTRACT_VERSION,
    tier: input.tier,
    methodId: input.methodId,
    independenceLevel: input.independenceLevel,
    validityAssumptions: input.validityAssumptions ?? [],
    limitations: input.limitations ?? [],
  };
  if (input.claimScope !== undefined) {
    candidate.claimScope = input.claimScope;
  }
  if (input.errorBound !== undefined) {
    candidate.errorBound = input.errorBound;
  }
  return sanitizeEvidence(candidate);
}

/**
 * Lattice meet operation on EvidenceRecord[] per R1_MATHEMATICAL_CONTRACTS §2.4:
 * - Idempotent, commutative, associative
 * - Dominated by minimum tier and minimum independence level
 * - Empty input or any corrupted record -> NOT_EVALUATED + CORRUPTED_EVIDENCE_RECORD
 */
export function combineEvidence(
  records: readonly (EvidenceRecord | null | undefined)[],
  methodId: string
): EvidenceRecord {
  const safeMethodId =
    typeof methodId === 'string' && methodId.trim().length > 0 ? methodId : 'evidence.combine';

  if (!Array.isArray(records) || records.length === 0) {
    return Object.freeze({
      contractVersion: CONTRACT_VERSION,
      tier: 'NOT_EVALUATED',
      methodId: safeMethodId,
      independenceLevel: 'SELF_CONSISTENCY',
      validityAssumptions: Object.freeze([]),
      limitations: Object.freeze(['CORRUPTED_EVIDENCE_RECORD', 'EMPTY_EVIDENCE_INPUT']),
    });
  }

  for (const r of records) {
    if (!isEvidenceRecordValid(r)) {
      return Object.freeze({
        contractVersion: CONTRACT_VERSION,
        tier: 'NOT_EVALUATED',
        methodId: safeMethodId,
        independenceLevel: 'SELF_CONSISTENCY',
        validityAssumptions: Object.freeze([]),
        limitations: Object.freeze(['CORRUPTED_EVIDENCE_RECORD']),
      });
    }
  }

  const validRecords = records as readonly EvidenceRecord[];
  let minTier: EvidenceTier = 'PROVED';
  let minTierRank = EVIDENCE_TIER_RANK.PROVED;
  let minIndep: IndependenceLevel = 'ANALYTICAL_ORACLE';
  let minIndepRank = INDEPENDENCE_LEVEL_RANK.ANALYTICAL_ORACLE;

  const allAssumptions: string[] = [];
  const allLimitations: string[] = [];
  let maxErrorBound: number | undefined = undefined;
  let minScope: EvidenceClaimScope | undefined = undefined;
  let minScopeRank = Number.POSITIVE_INFINITY;

  for (const r of validRecords) {
    const tr = EVIDENCE_TIER_RANK[r.tier];
    if (tr < minTierRank) {
      minTierRank = tr;
      minTier = r.tier;
    }
    const ir = INDEPENDENCE_LEVEL_RANK[r.independenceLevel];
    if (ir < minIndepRank) {
      minIndepRank = ir;
      minIndep = r.independenceLevel;
    }
    if (r.claimScope !== undefined) {
      const sr = EVIDENCE_CLAIM_SCOPE_RANK[r.claimScope];
      if (sr < minScopeRank) {
        minScopeRank = sr;
        minScope = r.claimScope;
      }
    }
    allAssumptions.push(...r.validityAssumptions);
    allLimitations.push(...r.limitations);
    if (r.errorBound !== undefined) {
      maxErrorBound = maxErrorBound === undefined ? r.errorBound : Math.max(maxErrorBound, r.errorBound);
    }
  }

  let combinedTheoremId: RegisteredTheoremId | undefined;
  let combinedProof: CertificationProof | undefined;

  if (minTier === 'PROVED') {
    const theoremParts = new Set<string>();
    for (const r of validRecords) {
      if (r.theoremId) {
        for (const part of r.theoremId.split('&')) {
          theoremParts.add(part);
        }
      }
    }
    combinedTheoremId = [...theoremParts].sort().join('&') as RegisteredTheoremId;
  } else if (minTier === 'CERTIFIED') {
    const digestParts = new Set<string>();
    const kinds = new Set<CertificationProof['proofKind']>();
    for (const r of validRecords) {
      if (r.certificationProof) {
        kinds.add(r.certificationProof.proofKind);
        for (const part of r.certificationProof.certificateDigest.split('+')) {
          digestParts.add(part);
        }
      }
    }
    const sortedKinds = [...kinds].sort();
    const chosenKind: CertificationProof['proofKind'] =
      sortedKinds[0] ?? 'IEEE754_INTERVAL_THEOREM';
    const digest = [...digestParts].sort().join('+');
    if (VALID_COMBINATORIAL_PROOF_KINDS.has(chosenKind as CombinatorialCertificationProofKind)) {
      combinedProof = Object.freeze({
        proofKind: chosenKind as CombinatorialCertificationProofKind,
        unresolvedCount: 0 as const,
        exactArithmeticVerified: true as const,
        chainConditionVerified: true as const,
        certificateDigest: digest,
      });
    } else {
      combinedProof = Object.freeze({
        proofKind: chosenKind as IntervalCertificationProofKind,
        unresolvedCount: 0 as const,
        outwardRoundingVerified: true as const,
        certificateDigest: digest,
      });
    }
  }

  const out: {
    contractVersion: typeof CONTRACT_VERSION;
    tier: EvidenceTier;
    methodId: string;
    independenceLevel: IndependenceLevel;
    claimScope?: EvidenceClaimScope;
    validityAssumptions: readonly string[];
    limitations: readonly string[];
    theoremId?: RegisteredTheoremId;
    certificationProof?: CertificationProof;
    errorBound?: number;
  } = {
    contractVersion: CONTRACT_VERSION,
    tier: minTier,
    methodId: safeMethodId,
    independenceLevel: minIndep,
    validityAssumptions: uniqueSorted(allAssumptions),
    limitations: uniqueSorted(allLimitations),
  };

  if (minScope !== undefined) out.claimScope = minScope;
  if (combinedTheoremId !== undefined) out.theoremId = combinedTheoremId;
  if (combinedProof !== undefined) out.certificationProof = combinedProof;
  if (maxErrorBound !== undefined) out.errorBound = maxErrorBound;

  return Object.freeze(out);
}

/**
 * Monotone downgrade of an EvidenceRecord.
 * Never escalates: if targetTier has a higher rank than record.tier, keeps current tier
 * and appends DOWNGRADE_ESCALATION_IGNORED + reason.
 */
export function downgradeEvidence(
  record: EvidenceRecord | null | undefined,
  targetTier: EvidenceTier,
  reason: string
): EvidenceRecord {
  const clean = sanitizeEvidence(record);
  const currentRank = EVIDENCE_TIER_RANK[clean.tier];
  const targetRank = EVIDENCE_TIER_RANK[targetTier];

  if (targetRank === undefined) {
    return Object.freeze({
      contractVersion: CONTRACT_VERSION,
      tier: 'NOT_EVALUATED',
      methodId: clean.methodId,
      independenceLevel: 'SELF_CONSISTENCY',
      validityAssumptions: clean.validityAssumptions,
      limitations: uniqueSorted([...clean.limitations, 'CORRUPTED_EVIDENCE_RECORD', reason]),
    });
  }

  if (targetRank > currentRank) {
    return freezeEvidenceRecord({
      ...clean,
      limitations: [...clean.limitations, 'DOWNGRADE_ESCALATION_IGNORED', reason],
    });
  }

  const downgraded: {
    contractVersion: typeof CONTRACT_VERSION;
    tier: EvidenceTier;
    methodId: string;
    independenceLevel: IndependenceLevel;
    claimScope?: EvidenceClaimScope;
    validityAssumptions: readonly string[];
    limitations: readonly string[];
    theoremId?: RegisteredTheoremId;
    certificationProof?: CertificationProof;
    errorBound?: number;
  } = {
    contractVersion: CONTRACT_VERSION,
    tier: targetTier,
    methodId: clean.methodId,
    independenceLevel: clean.independenceLevel,
    validityAssumptions: clean.validityAssumptions,
    limitations: uniqueSorted([...clean.limitations, reason]),
  };

  if (clean.claimScope !== undefined) {
    downgraded.claimScope = clean.claimScope;
  }
  if (targetTier === 'PROVED' && clean.theoremId !== undefined) {
    downgraded.theoremId = clean.theoremId;
  }
  if (targetTier === 'CERTIFIED' && clean.certificationProof !== undefined) {
    downgraded.certificationProof = clean.certificationProof;
  }
  if (clean.errorBound !== undefined && targetRank >= EVIDENCE_TIER_RANK.VERIFIED_NUM) {
    downgraded.errorBound = clean.errorBound;
  }

  return Object.freeze(downgraded);
}
