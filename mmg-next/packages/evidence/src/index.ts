export {
  isValidCertificationProof,
  isEvidenceRecordValid,
  freezeEvidenceRecord,
  sanitizeEvidence,
  createEvidenceRecord,
  combineEvidence,
  downgradeEvidence,
  type BaseEvidenceInput,
} from './lattice.js';

export {
  createFrozenTheoremRegistry,
  getPromotedEvidenceProvenance,
  isAuthenticPromotedEvidence,
  requestPromotion,
  requireScope,
  EvidenceInvariantError,
  assertValidEvidenceInvariant,
  type PromotedEvidenceProvenance,
  type TheoremRegistryEntry,
  type TheoremRegistry,
  type PromotionContext,
} from './guard.js';
