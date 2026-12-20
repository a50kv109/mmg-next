export {
  computeIntervalMetricsFromJet1,
  evaluateIntervalDifferentialMetrics,
  evaluatePointDifferentialMetrics,
  type IntervalBox2D,
  type IntervalJacobian3x2,
  type IntervalFirstFundamentalForm,
  type RankIntervalBounds,
  type IntervalRegularityIndicators,
  type IntervalDifferentialEvaluation,
  type DifferentialConditioningOptions,
  type PointDifferentialMetrics,
} from './differentialMetrics.js';

export {
  analyzeMapRegularity,
  computeImageSmoothnessClaimDigest,
  type BlockRegularityClass,
  type RegularityBlockResult,
  type ImageSmoothnessStatus,
  type ImageSmoothnessClaimBinding,
  type ImageSmoothnessCertificateVerifier,
  type ImageSmoothnessTheoremBindingVerifier,
  type IndependentImageSmoothnessProof,
  type LocusVerificationStatus,
  type LocusProofMethod,
  type DeclaredLocusVerificationEntry,
  type RegularityDiscrepancyKind,
  type RegularityDiscrepancy,
  type GlobalRegularityVerdict,
  type DomainCoverageKind,
  type RegularityBlockCounts,
  type RegularityAnalysisOptions,
  type RegularityAnalysisReport,
} from './regularityEngine.js';

export {
  normalizeLegacyLocusVerificationStatus,
  type LegacyLocusVerificationStatus,
  type AnyLocusVerificationStatus,
  type LegacyStatusMigrationResult,
} from './legacyCompat.js';

export {
  buildImageModelFromRegularityAnalysis,
  type BuildImageModelFromRegularityInput,
} from './imageIntegration.js';

export {
  bracketSpindleRootInFirstHalf,
  bracketSpindleRootInSecondHalf,
  createSphereDomainModel,
  createSphereGeometryMap,
  createTorusDomainModel,
  createTorusFamilyGeometryMap,
  createKleinFigure8DomainModel,
  createKleinFigure8GeometryMap,
  makeCustomFalseLocus,
  type SphereParams,
  type SphereModelOptions,
  type TorusFamilyParams,
  type TorusFamilyModelOptions,
  type KleinFigure8Params,
} from './controlModels.js';
