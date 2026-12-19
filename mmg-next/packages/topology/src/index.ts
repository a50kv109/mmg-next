export {
  createCellComplex2D,
  validateCellComplex2D,
  indexCellComplex2D,
  getDirectedEdgeEndpoints,
  type CellComplexKind,
  type CellVertex,
  type CellEdge,
  type OrientedEdgeRef,
  type CellFace,
  type CellComplex2D,
  type CellComplex2DInput,
  type CellComplexIndexMaps,
} from './cellComplex.js';

export {
  buildChainComplex2D,
  buildChainComplexFromMatrices,
  verifyChainCondition,
  toDenseBigIntMatrix,
  type SparseBigIntEntry,
  type ExactIntegerMatrix,
  type ChainConditionViolation,
  type ChainConditionCheckResult,
  type ChainComplex2D,
} from './chainComplex.js';

export {
  computeExactRankOverQ,
  computeExactRankOverZ2,
  type ExactRankResult,
} from './exactLinearAlgebra.js';

export {
  computeCellularHomology,
  computeCellularHomologyFromChain,
  countOneSkeletonComponents,
  type BettiNumbers2D,
  type BoundaryOperatorRanks,
  type CellularHomologyReport,
} from './homology.js';

export {
  analyzeLocalLinks2D,
  type TopologyVertexLinkClass,
  type LinkComponentKind,
  type VertexLinkComponentSummary,
  type VertexLinkAnalysis,
  type EdgeIncidenceSummary,
  type ManifoldClassificationSummary,
  type LocalLinkAnalysisReport,
} from './vertexLink.js';

export {
  analyzeCellComplex2D,
  mapTopologyLinkClassToContractKind,
  buildImageModelFromCellComplexAnalysis,
  type CellComplexAnalysisReport,
  type BuildImageModelFromAnalysisInput,
} from './imageIntegration.js';
