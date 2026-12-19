import {
  CONTRACT_VERSION,
  EVIDENCE_CLAIM_SCOPE_RANK,
  EVIDENCE_TIER_RANK,
  type CertificationProof,
  type EvidenceClaimScope,
  type EvidenceRecord,
  type EvidenceRejectionCode,
  type EvidenceTier,
  type IndependenceLevel,
  type PromotionResult,
  type RegisteredTheoremId,
} from '@mmg-next/contracts';
import {
  freezeEvidenceRecord,
  isEvidenceRecordValid,
  isValidCertificationProof,
  sanitizeEvidence,
} from './lattice.js';

const THEOREM_REGISTRY_BRAND = Symbol('mmg-next.FrozenTheoremRegistry');

export interface TheoremRegistryEntry {
  readonly id: string;
  readonly statement: string;
  readonly reference: string;
}

export interface TheoremRegistry {
  readonly [THEOREM_REGISTRY_BRAND]: true;
  has(theoremId: string): boolean;
  get(theoremId: string): TheoremRegistryEntry | undefined;
  listIds(): readonly RegisteredTheoremId[];
}

/**
 * Creates a sealed, immutable build-time theorem whitelist.
 * External callers cannot add or mutate theorems at runtime.
 */
export function createFrozenTheoremRegistry(
  entries: readonly TheoremRegistryEntry[]
): TheoremRegistry {
  const internalMap = new Map<string, TheoremRegistryEntry>();
  for (const entry of entries) {
    if (typeof entry.id === 'string' && entry.id.trim().length > 0) {
      internalMap.set(
        entry.id,
        Object.freeze({
          id: entry.id,
          statement: entry.statement,
          reference: entry.reference,
        })
      );
    }
  }
  const frozenIds = Object.freeze([...internalMap.keys()].sort() as RegisteredTheoremId[]);

  return Object.freeze({
    [THEOREM_REGISTRY_BRAND]: true as const,
    has(theoremId: string): boolean {
      return internalMap.has(theoremId);
    },
    get(theoremId: string): TheoremRegistryEntry | undefined {
      return internalMap.get(theoremId);
    },
    listIds(): readonly RegisteredTheoremId[] {
      return frozenIds;
    },
  });
}

function isAuthenticTheoremRegistry(
  registry: TheoremRegistry | null | undefined
): registry is TheoremRegistry {
  return (
    registry !== null &&
    registry !== undefined &&
    typeof registry === 'object' &&
    registry[THEOREM_REGISTRY_BRAND] === true &&
    Object.isFrozen(registry)
  );
}

export interface PromotionContext {
  readonly theoremRegistry?: TheoremRegistry;
  readonly theoremId?: string;
  readonly predicateVerified?: boolean;
  readonly certificationProof?: CertificationProof;
  readonly verificationSummary?: string;
  readonly independenceLevel?: IndependenceLevel;
  readonly claimScope?: EvidenceClaimScope;
  readonly errorBound?: number;
}

function rejectPromotion(
  record: EvidenceRecord,
  rejectionCode: EvidenceRejectionCode,
  reason: string
): PromotionResult {
  return Object.freeze({
    allowed: false,
    record,
    rejectionCode,
    reason,
  });
}

/**
 * Controlled, non-throwing evidence tier promotion guard (AUD-04).
 * Rejects any unauthorized escalation to PROVED, CERTIFIED, or lower tiers via PromotionResult.
 */
export function requestPromotion(
  record: EvidenceRecord | null | undefined,
  targetTier: EvidenceTier,
  context: PromotionContext | null | undefined
): PromotionResult {
  if (!isEvidenceRecordValid(record)) {
    return rejectPromotion(
      sanitizeEvidence(record),
      'CORRUPTED_EVIDENCE_RECORD',
      'Input EvidenceRecord is missing or violates structural invariants'
    );
  }

  const currentRank = EVIDENCE_TIER_RANK[record.tier];
  const targetRank = EVIDENCE_TIER_RANK[targetTier];
  if (targetRank === undefined) {
    return rejectPromotion(
      sanitizeEvidence(record),
      'CORRUPTED_EVIDENCE_RECORD',
      `Unknown target EvidenceTier "${String(targetTier)}"`
    );
  }

  if (targetRank <= currentRank) {
    return rejectPromotion(
      freezeEvidenceRecord(record),
      'RUNTIME_ESCALATION_FORBIDDEN',
      `Target tier "${targetTier}" is not strictly higher than current tier "${record.tier}"`
    );
  }

  if (!context || typeof context !== 'object') {
    return rejectPromotion(
      freezeEvidenceRecord(record),
      'RUNTIME_ESCALATION_FORBIDDEN',
      'PromotionContext is required for any evidence tier escalation'
    );
  }

  if (targetTier === 'PROVED') {
    if (
      !isAuthenticTheoremRegistry(context.theoremRegistry) ||
      typeof context.theoremId !== 'string' ||
      !context.theoremRegistry.has(context.theoremId)
    ) {
      return rejectPromotion(
        freezeEvidenceRecord(record),
        'PROVED_REQUIRES_REGISTERED_THEOREM',
        'Promotion to PROVED requires a registered theoremId from a sealed TheoremRegistry'
      );
    }

    if (context.predicateVerified !== true) {
      return rejectPromotion(
        freezeEvidenceRecord(record),
        'RUNTIME_ESCALATION_FORBIDDEN',
        'Promotion to PROVED requires predicateVerified === true for the theorem applicability predicate'
      );
    }

    const resolvedScope = context.claimScope ?? record.claimScope;
    const promotedCandidate: {
      contractVersion: typeof CONTRACT_VERSION;
      tier: 'PROVED';
      methodId: string;
      independenceLevel: 'ANALYTICAL_ORACLE';
      claimScope?: EvidenceClaimScope;
      theoremId: RegisteredTheoremId;
      validityAssumptions: readonly string[];
      errorBound: number;
      limitations: readonly string[];
    } = {
      contractVersion: CONTRACT_VERSION,
      tier: 'PROVED',
      methodId: record.methodId,
      independenceLevel: 'ANALYTICAL_ORACLE',
      theoremId: context.theoremId as RegisteredTheoremId,
      validityAssumptions: [
        ...record.validityAssumptions,
        `THEOREM_VERIFIED:${context.theoremId}`,
      ],
      errorBound: 0,
      limitations: record.limitations,
    };
    if (resolvedScope !== undefined) {
      promotedCandidate.claimScope = resolvedScope;
    }

    const promoted = freezeEvidenceRecord(promotedCandidate);

    return Object.freeze({ allowed: true, record: promoted });
  }

  // Non-PROVED promotions MUST NOT silently widen an existing claimScope.
  if (
    record.claimScope !== undefined &&
    context.claimScope !== undefined &&
    EVIDENCE_CLAIM_SCOPE_RANK[context.claimScope] > EVIDENCE_CLAIM_SCOPE_RANK[record.claimScope]
  ) {
    return rejectPromotion(
      freezeEvidenceRecord(record),
      'SCOPE_REQUIREMENT_UNMET',
      `Cannot widen claimScope from "${record.claimScope}" to "${context.claimScope}" without a registered PROVED theorem`
    );
  }

  const preservedScope = context.claimScope ?? record.claimScope;

  if (targetTier === 'CERTIFIED') {
    const proof = context.certificationProof;
    if (!proof || typeof proof !== 'object') {
      return rejectPromotion(
        freezeEvidenceRecord(record),
        'CERTIFIED_REQUIRES_VALID_PROOF',
        'Promotion to CERTIFIED requires a CertificationProof'
      );
    }

    if ((proof as { unresolvedCount: number }).unresolvedCount !== 0) {
      return rejectPromotion(
        freezeEvidenceRecord(record),
        'UNRESOLVED_CERTIFICATION_REGIONS',
        `Promotion to CERTIFIED forbidden with unresolvedCount=${String(
          (proof as { unresolvedCount: number }).unresolvedCount
        )}`
      );
    }

    if (!isValidCertificationProof(proof)) {
      return rejectPromotion(
        freezeEvidenceRecord(record),
        'CERTIFIED_REQUIRES_VALID_PROOF',
        'CertificationProof failed outwardRoundingVerified/combinatorial checks, proofKind, or certificateDigest'
      );
    }

    const promotedCandidate: {
      contractVersion: typeof CONTRACT_VERSION;
      tier: 'CERTIFIED';
      methodId: string;
      independenceLevel: IndependenceLevel;
      claimScope?: EvidenceClaimScope;
      certificationProof: CertificationProof;
      validityAssumptions: readonly string[];
      errorBound?: number;
      limitations: readonly string[];
    } = {
      contractVersion: CONTRACT_VERSION,
      tier: 'CERTIFIED',
      methodId: record.methodId,
      independenceLevel: context.independenceLevel ?? record.independenceLevel,
      certificationProof: proof,
      validityAssumptions: [
        ...record.validityAssumptions,
        `CERTIFIED_PROOF:${proof.proofKind}`,
      ],
      limitations: record.limitations,
    };

    if (preservedScope !== undefined) {
      promotedCandidate.claimScope = preservedScope;
    }
    if (context.errorBound !== undefined && Number.isFinite(context.errorBound) && context.errorBound >= 0) {
      promotedCandidate.errorBound = context.errorBound;
    } else if (record.errorBound !== undefined) {
      promotedCandidate.errorBound = record.errorBound;
    }

    return Object.freeze({
      allowed: true,
      record: freezeEvidenceRecord(promotedCandidate),
    });
  }

  if (targetTier === 'VERIFIED_NUM') {
    if (
      typeof context.errorBound !== 'number' ||
      !Number.isFinite(context.errorBound) ||
      context.errorBound < 0 ||
      typeof context.verificationSummary !== 'string' ||
      context.verificationSummary.trim().length === 0
    ) {
      return rejectPromotion(
        freezeEvidenceRecord(record),
        'RUNTIME_ESCALATION_FORBIDDEN',
        'Promotion to VERIFIED_NUM requires a finite non-negative errorBound and non-empty verificationSummary'
      );
    }

    const verifiedCandidate: {
      contractVersion: typeof CONTRACT_VERSION;
      tier: 'VERIFIED_NUM';
      methodId: string;
      independenceLevel: IndependenceLevel;
      claimScope?: EvidenceClaimScope;
      validityAssumptions: readonly string[];
      errorBound: number;
      limitations: readonly string[];
    } = {
      contractVersion: CONTRACT_VERSION,
      tier: 'VERIFIED_NUM',
      methodId: record.methodId,
      independenceLevel: context.independenceLevel ?? record.independenceLevel,
      validityAssumptions: [...record.validityAssumptions, context.verificationSummary],
      errorBound: context.errorBound,
      limitations: record.limitations,
    };
    if (preservedScope !== undefined) {
      verifiedCandidate.claimScope = preservedScope;
    }

    return Object.freeze({
      allowed: true,
      record: freezeEvidenceRecord(verifiedCandidate),
    });
  }

  // EXPERIMENTAL or HEURISTIC
  if (
    typeof context.verificationSummary !== 'string' ||
    context.verificationSummary.trim().length === 0
  ) {
    return rejectPromotion(
      freezeEvidenceRecord(record),
      'RUNTIME_ESCALATION_FORBIDDEN',
      `Promotion to ${targetTier} requires a non-empty verificationSummary`
    );
  }

  const lowerCandidate: {
    contractVersion: typeof CONTRACT_VERSION;
    tier: EvidenceTier;
    methodId: string;
    independenceLevel: IndependenceLevel;
    claimScope?: EvidenceClaimScope;
    validityAssumptions: readonly string[];
    limitations: readonly string[];
  } = {
    contractVersion: CONTRACT_VERSION,
    tier: targetTier,
    methodId: record.methodId,
    independenceLevel: context.independenceLevel ?? record.independenceLevel,
    validityAssumptions: [...record.validityAssumptions, context.verificationSummary],
    limitations: record.limitations,
  };
  if (preservedScope !== undefined) {
    lowerCandidate.claimScope = preservedScope;
  }

  return Object.freeze({
    allowed: true,
    record: freezeEvidenceRecord(lowerCandidate),
  });
}

/**
 * Total, non-throwing scope gate ensuring an EvidenceRecord meets at least `minimumScope`.
 * Prevents a localized verification (e.g. FINITE_MESH_COMPLEX on 12x12) from satisfying
 * a claim that requires COMPACT_DOMAIN or GLOBAL_PARAMETER_FAMILY scope.
 */
export function requireScope(
  record: EvidenceRecord | null | undefined,
  minimumScope: EvidenceClaimScope
): PromotionResult {
  if (!isEvidenceRecordValid(record)) {
    return rejectPromotion(
      sanitizeEvidence(record),
      'CORRUPTED_EVIDENCE_RECORD',
      'Input EvidenceRecord is missing or violates structural invariants'
    );
  }

  const requiredRank = EVIDENCE_CLAIM_SCOPE_RANK[minimumScope];
  if (requiredRank === undefined) {
    return rejectPromotion(
      freezeEvidenceRecord(record),
      'SCOPE_REQUIREMENT_UNMET',
      `Unknown required EvidenceClaimScope "${String(minimumScope)}"`
    );
  }

  if (record.claimScope === undefined) {
    return rejectPromotion(
      freezeEvidenceRecord(record),
      'SCOPE_REQUIREMENT_UNMET',
      `EvidenceRecord has no explicit claimScope; minimum required scope is "${minimumScope}"`
    );
  }

  const actualRank = EVIDENCE_CLAIM_SCOPE_RANK[record.claimScope];
  if (actualRank < requiredRank) {
    return rejectPromotion(
      freezeEvidenceRecord(record),
      'SCOPE_REQUIREMENT_UNMET',
      `EvidenceRecord claimScope "${record.claimScope}" is narrower than required "${minimumScope}"`
    );
  }

  return Object.freeze({
    allowed: true,
    record: freezeEvidenceRecord(record),
  });
}

/**
 * Programming-error exception class strictly isolated to debug/test invariant assertions.
 * Never thrown by requestPromotion, combineEvidence, downgradeEvidence, or sanitizeEvidence.
 */
export class EvidenceInvariantError extends Error {
  public readonly code: EvidenceRejectionCode;

  constructor(code: EvidenceRejectionCode, message: string) {
    super(message);
    this.name = 'EvidenceInvariantError';
    this.code = code;
  }
}

/**
 * Debug/test programming-contract assertion. Throws EvidenceInvariantError if record
 * violates any structural or theorem-registry invariant.
 */
export function assertValidEvidenceInvariant(
  record: EvidenceRecord | null | undefined,
  theoremRegistry?: TheoremRegistry
): asserts record is EvidenceRecord {
  if (!isEvidenceRecordValid(record)) {
    throw new EvidenceInvariantError(
      'CORRUPTED_EVIDENCE_RECORD',
      'EvidenceRecord failed structural invariant check'
    );
  }
  if (record.tier === 'PROVED' && theoremRegistry !== undefined) {
    if (!isAuthenticTheoremRegistry(theoremRegistry)) {
      throw new EvidenceInvariantError(
        'PROVED_REQUIRES_REGISTERED_THEOREM',
        'Provided TheoremRegistry is not a sealed registry instance'
      );
    }
    const idParts = (record.theoremId ?? '').split('&');
    for (const part of idParts) {
      if (!theoremRegistry.has(part)) {
        throw new EvidenceInvariantError(
          'PROVED_REQUIRES_REGISTERED_THEOREM',
          `Theorem "${part}" is not registered in the sealed TheoremRegistry`
        );
      }
    }
  }
}
