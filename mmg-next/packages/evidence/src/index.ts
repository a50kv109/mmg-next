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
  requestPromotion,
  requireScope,
  EvidenceInvariantError,
  assertValidEvidenceInvariant,
  type TheoremRegistryEntry,
  type TheoremRegistry,
  type PromotionContext,
} from './guard.js';
