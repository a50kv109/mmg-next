import type { CONTRACT_VERSION } from './version.js';

export type EvidenceTier =
  | 'NOT_EVALUATED'
  | 'EXPERIMENTAL'
  | 'HEURISTIC'
  | 'VERIFIED_NUM'
  | 'CERTIFIED'
  | 'PROVED';

export const EVIDENCE_TIER_RANK: Readonly<Record<EvidenceTier, number>> = Object.freeze({
  NOT_EVALUATED: 0,
  EXPERIMENTAL: 1,
  HEURISTIC: 2,
  VERIFIED_NUM: 3,
  CERTIFIED: 4,
  PROVED: 5,
});

export type IndependenceLevel =
  | 'INDEPENDENT_EXTERNAL'
  | 'INDEPENDENT_INTERNAL'
  | 'ANALYTICAL_ORACLE'
  | 'SELF_CONSISTENCY';

export const INDEPENDENCE_LEVEL_RANK: Readonly<Record<IndependenceLevel, number>> = Object.freeze({
  SELF_CONSISTENCY: 0,
  INDEPENDENT_INTERNAL: 1,
  INDEPENDENT_EXTERNAL: 2,
  ANALYTICAL_ORACLE: 3,
});

declare const THEOREM_ID_BRAND: unique symbol;

export type RegisteredTheoremId = string & { readonly [THEOREM_ID_BRAND]: true };

export type EvidenceClaimScope =
  | 'POINT_VALUE'
  | 'FINITE_MESH_COMPLEX'
  | 'COMPACT_DOMAIN'
  | 'GLOBAL_PARAMETER_FAMILY';

export const EVIDENCE_CLAIM_SCOPE_RANK: Readonly<Record<EvidenceClaimScope, number>> = Object.freeze({
  POINT_VALUE: 0,
  FINITE_MESH_COMPLEX: 1,
  COMPACT_DOMAIN: 2,
  GLOBAL_PARAMETER_FAMILY: 3,
});

export type IntervalCertificationProofKind =
  | 'IEEE754_INTERVAL_THEOREM'
  | 'INTERVAL_BVH_EXCLUSION'
  | 'KRAWCZYK_EXISTENCE';

export type CombinatorialCertificationProofKind =
  | 'COMBINATORIAL_WITNESS'
  | 'CELLULAR_HOMOLOGY_WITNESS';

export type CertificationProofKind =
  | IntervalCertificationProofKind
  | CombinatorialCertificationProofKind;

export interface IntervalCertificationProof {
  readonly proofKind: IntervalCertificationProofKind;
  readonly unresolvedCount: 0;
  readonly outwardRoundingVerified: true;
  readonly certificateDigest: string;
}

export interface CombinatorialCertificationProof {
  readonly proofKind: CombinatorialCertificationProofKind;
  readonly unresolvedCount: 0;
  readonly exactArithmeticVerified: true;
  readonly chainConditionVerified: true;
  readonly certificateDigest: string;
}

export type CertificationProof =
  | IntervalCertificationProof
  | CombinatorialCertificationProof;

export interface EvidenceRecord {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly tier: EvidenceTier;
  readonly methodId: string;
  readonly independenceLevel: IndependenceLevel;
  readonly claimScope?: EvidenceClaimScope;
  readonly theoremId?: RegisteredTheoremId;
  readonly certificationProof?: CertificationProof;
  readonly validityAssumptions: readonly string[];
  readonly errorBound?: number;
  readonly limitations: readonly string[];
}

export type EvidenceRejectionCode =
  | 'PROVED_REQUIRES_REGISTERED_THEOREM'
  | 'CERTIFIED_REQUIRES_VALID_PROOF'
  | 'UNRESOLVED_CERTIFICATION_REGIONS'
  | 'RUNTIME_ESCALATION_FORBIDDEN'
  | 'SCOPE_REQUIREMENT_UNMET'
  | 'CORRUPTED_EVIDENCE_RECORD';

export interface PromotionResult {
  readonly allowed: boolean;
  readonly record: EvidenceRecord;
  readonly rejectionCode?: EvidenceRejectionCode;
  readonly reason?: string;
}
