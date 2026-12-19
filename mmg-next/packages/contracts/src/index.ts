export { CONTRACT_VERSION } from './version.js';

export {
  float64ToHex,
  float64ToRawHex,
  hexToFloat64,
  type Vec3,
  type UVPoint,
  type SurfaceJet2,
} from './mathPrimitives.js';

export {
  EVIDENCE_TIER_RANK,
  INDEPENDENCE_LEVEL_RANK,
  EVIDENCE_CLAIM_SCOPE_RANK,
  type EvidenceTier,
  type IndependenceLevel,
  type EvidenceClaimScope,
  type RegisteredTheoremId,
  type IntervalCertificationProofKind,
  type CombinatorialCertificationProofKind,
  type CertificationProofKind,
  type IntervalCertificationProof,
  type CombinatorialCertificationProof,
  type CertificationProof,
  type EvidenceRecord,
  type EvidenceRejectionCode,
  type PromotionResult,
} from './evidence.js';

export {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type NumericalStatus,
  type DomainErrorCode,
  type DomainError,
  type ComputeResult,
} from './uncertainty.js';

export {
  type IntervalCertification,
  type IntervalStatus,
  type IntervalFlag,
  type Interval,
  type IntervalResult,
  type Vec3IntervalResult,
} from './interval.js';

export {
  type IntervalDual1,
  type Vec3IntervalDual1Result,
} from './intervalDual1Types.js';

export {
  type Dual2Status,
  type Dual2Flag,
  type Dual2Values,
  type Dual2,
  type Vec3Dual2Result,
} from './dual2Types.js';

export {
  BOUNDARY_SIDES,
  validateParameterDomain,
  type BoundarySide,
  type ParameterDomainSpec,
} from './domain.js';

export {
  validateTopologySpec,
  createQuotientTopology,
  type EdgeTopologyRule,
  type TopologyIntrinsicInvariants,
  type QuotientTopologyData,
  type SeamTransition,
  type QuotientTopologySpec,
} from './topology.js';

export {
  createDomainModel,
  validateDomainModel,
  extractDomainTopologyInvariants,
  type DomainCompactness,
  type DomainTopologyInvariants,
  type DomainModel,
  type DomainModelInput,
} from './domainModel.js';

export {
  createValidatedParams,
  verifyValidatedParamsForModel,
  type ValidatedParams,
  type ParameterDescriptor,
  type SpatialTransformSpec,
  type CharacteristicScales,
  type SurfaceModel,
} from './surfaceModel.js';

export {
  decomposeSurfaceModel,
  composeSurfaceModelFromDomainAndMap,
  type SingularityLocusKind,
  type LocusDomainLocation,
  type LocusRegularityNature,
  type LocusParameterConstraint,
  type DeclaredSingularityLocus,
  type MapRegularityProfile,
  type GeometryMap,
  type SurfaceModelDecomposition,
} from './geometryMap.js';

export {
  IMAGE_STATE_SCHEMA_VERSION,
  createImageModel,
  validateImageModel,
  serializeImageStatePayload,
  computeImageStateId,
  computeImageStateIdSafe,
  type ImageStateId,
  type ImageStratumKind,
  type PreimageMultiplicity,
  type ImageStratum,
  type VertexLinkKind,
  type VertexLinkDescriptor,
  type PreimageFiberKind,
  type PreimageFiberDescriptor,
  type ImageTopologySource,
  type ImageTopologyInvariants,
  type ImageRepresentationKind,
  type ImageModel,
  type ImageModelInput,
  type ImageStatePayload,
} from './imageModel.js';

export {
  canonicalizeValue,
  serializeCanonicalPayload,
  computeCanonicalStateId,
  computeCanonicalStateIdSafe,
  type CanonicalStateId,
  type CanonicalDomainInput,
  type CanonicalTopologyInput,
  type CanonicalStatePayload,
  type CanonicalJsonValue,
} from './canonicalStateId.js';

export {
  type LocalDifferentialMetrics,
  type GeometryEngineContract,
  type RegularityVerdict,
  type RegularityReport,
  type RegularityEngineContract,
  type SelfIntersectionVerdict,
  type IntersectionReport,
  type IntersectionEngineContract,
  type GlobalGeometricClass,
  type ClassificationReport,
  type ClassificationEngineContract,
  type DiscrepancyVerdict,
  type DiscrepancyEntry,
} from './stubs.js';
