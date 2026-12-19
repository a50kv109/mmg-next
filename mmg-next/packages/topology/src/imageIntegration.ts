import {
  createImageModel,
  makeNotEvaluatedEvidence,
  type ComputeResult,
  type EvidenceRecord,
  type ImageModel,
  type ImageStratum,
  type MapRegularityProfile,
  type VertexLinkDescriptor,
  type VertexLinkKind,
} from '@mmg-next/contracts';
import { combineEvidence } from '@mmg-next/evidence';
import { validateCellComplex2D, type CellComplex2D } from './cellComplex.js';
import { buildChainComplex2D, type ChainComplex2D } from './chainComplex.js';
import {
  computeCellularHomologyFromChain,
  countOneSkeletonComponents,
  type CellularHomologyReport,
} from './homology.js';
import {
  analyzeLocalLinks2D,
  type LocalLinkAnalysisReport,
  type TopologyVertexLinkClass,
} from './vertexLink.js';

export interface CellComplexAnalysisReport {
  readonly complex: CellComplex2D;
  readonly chainComplex: ChainComplex2D;
  readonly homology: CellularHomologyReport;
  readonly localLinks: LocalLinkAnalysisReport;
  readonly homologyEvidence: EvidenceRecord;
  readonly linkEvidence: EvidenceRecord;
  readonly combinedEvidence: EvidenceRecord;
}

/**
 * Full structural topology analysis pipeline for a finite oriented 2D cell complex:
 * 1. Validates combinatorial structure and closed oriented face boundary walks;
 * 2. Builds exact BigInt boundary operators d1, d2 and independently verifies d1 o d2 = 0;
 * 3. Computes exact ranks and Betti numbers over Q (Bareiss) and Z_2 (bitwise GF(2));
 * 4. Classifies every vertex link purely from half-edge/corner incidence;
 * 5. Certifies results strictly under claimScope = 'FINITE_MESH_COMPLEX' via @mmg-next/evidence.
 */
export function analyzeCellComplex2D(
  complex: CellComplex2D | null | undefined
): ComputeResult<CellComplexAnalysisReport> {
  const methodId = 'topology.analyzeCellComplex2D';

  const valRes = validateCellComplex2D(complex);
  if (!valRes.ok || !valRes.value) {
    return Object.freeze({
      ok: false,
      status: valRes.status,
      value: null,
      errors: valRes.errors,
      warnings: valRes.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['CELL_COMPLEX_VALIDATION_FAILED']),
    });
  }
  const validComplex = valRes.value;

  const chainRes = buildChainComplex2D(validComplex);
  if (!chainRes.ok || !chainRes.value) {
    return Object.freeze({
      ok: false,
      status: chainRes.status,
      value: null,
      errors: chainRes.errors,
      warnings: chainRes.warnings,
      evidence: chainRes.evidence,
    });
  }

  const components = countOneSkeletonComponents(validComplex);
  const homRes = computeCellularHomologyFromChain(chainRes.value, components);
  if (!homRes.ok || !homRes.value) {
    return Object.freeze({
      ok: false,
      status: homRes.status,
      value: null,
      errors: homRes.errors,
      warnings: homRes.warnings,
      evidence: homRes.evidence,
    });
  }

  const linkRes = analyzeLocalLinks2D(validComplex);
  if (!linkRes.ok || !linkRes.value) {
    return Object.freeze({
      ok: false,
      status: linkRes.status,
      value: null,
      errors: linkRes.errors,
      warnings: linkRes.warnings,
      evidence: linkRes.evidence,
    });
  }

  const combinedEvidence = combineEvidence(
    [homRes.evidence, linkRes.evidence],
    methodId
  );

  const report: CellComplexAnalysisReport = Object.freeze({
    complex: validComplex,
    chainComplex: chainRes.value,
    homology: homRes.value,
    localLinks: linkRes.value,
    homologyEvidence: homRes.evidence,
    linkEvidence: linkRes.evidence,
    combinedEvidence,
  });

  const warnings = [...new Set([...valRes.warnings, ...homRes.warnings, ...linkRes.warnings])];

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: report,
    errors: Object.freeze([]),
    warnings: Object.freeze(warnings),
    evidence: combinedEvidence,
  });
}

/**
 * Projects a @mmg-next/topology vertex link class onto the P0 @mmg-next/contracts VertexLinkKind.
 */
export function mapTopologyLinkClassToContractKind(
  cls: TopologyVertexLinkClass
): VertexLinkKind {
  switch (cls) {
    case 'SINGLE_CYCLE_MANIFOLD':
      return 'SINGLE_CYCLE_MANIFOLD';
    case 'BOUNDARY_LINK':
      return 'SINGLE_PATH_BOUNDARY';
    case 'DISCONNECTED_CYCLES_PINCH':
      return 'DISCONNECTED_CYCLES_PINCH';
    case 'BRANCHED_NON_MANIFOLD':
      return 'BRANCHED_NON_MANIFOLD';
    case 'UNRESOLVED':
      return 'UNKNOWN';
  }
}

export interface BuildImageModelFromAnalysisInput {
  readonly id: string;
  readonly domainId: string;
  readonly mapId: string;
  readonly mapVersion: string;
  readonly regularityProfile: MapRegularityProfile;
  readonly analysis: CellComplexAnalysisReport;
}

/**
 * Projects a verified CellComplexAnalysisReport into a P0 @mmg-next/contracts ImageModel.
 *
 * Strictly preserves:
 * - representationKind = 'CELLULAR_DELTA_COMPLEX'
 * - imageTopology.scope = 'IMAGE_ONLY'
 * - imageTopology.source = 'CELLULAR_COMPLEX_COMPUTED'
 * - evidence.claimScope = 'FINITE_MESH_COMPLEX' (never escalated to continuous surface claims)
 */
export function buildImageModelFromCellComplexAnalysis(
  input: BuildImageModelFromAnalysisInput
): ComputeResult<ImageModel> {
  const { analysis } = input;
  const vertexById = new Map(analysis.complex.vertices.map((v) => [v.id, v]));

  const strata: ImageStratum[] = [
    {
      id: `${analysis.complex.id}::cells-2d`,
      kind: 'REGULAR_2D_PATCH',
      dimension: 2,
      preimageMultiplicity: 'UNKNOWN',
      description: `Finite 2D cell complex "${analysis.complex.id}" (${analysis.homology.n0} vertices, ${analysis.homology.n1} edges, ${analysis.homology.n2} faces)`,
    },
  ];

  const vertexLinks: VertexLinkDescriptor[] = [];

  for (const vl of analysis.localLinks.vertexLinks) {
    if (vl.classification === 'SINGLE_CYCLE_MANIFOLD') {
      continue;
    }

    const vertexObj = vertexById.get(vl.vertexId);
    const stratumId = `${analysis.complex.id}::vertex::${vl.vertexId}`;
    const stratumKind =
      vl.classification === 'DISCONNECTED_CYCLES_PINCH'
        ? ('COLLAPSE_POINT_0D' as const)
        : ('SINGULAR_POINT_0D' as const);

    const stratumBase: {
      id: string;
      kind: 'COLLAPSE_POINT_0D' | 'SINGULAR_POINT_0D';
      dimension: 0;
      preimageMultiplicity: 'CONTINUUM_COLLAPSE' | 'UNKNOWN';
      location3D?: { readonly x: number; readonly y: number; readonly z: number };
      description: string;
    } = {
      id: stratumId,
      kind: stratumKind,
      dimension: 0,
      preimageMultiplicity:
        vl.classification === 'DISCONNECTED_CYCLES_PINCH' ? 'CONTINUUM_COLLAPSE' : 'UNKNOWN',
      description: `Vertex "${vl.vertexId}" classified as ${vl.classification} (components=${vl.connectedComponents})`,
    };

    if (vertexObj?.coordinates3D !== undefined) {
      stratumBase.location3D = vertexObj.coordinates3D;
    }
    strata.push(stratumBase);

    const linkDesc: {
      stratumId: string;
      kind: VertexLinkKind;
      connectedComponents: number;
      componentCycleLengths?: readonly number[];
      isManifoldLink: boolean;
    } = {
      stratumId,
      kind: mapTopologyLinkClassToContractKind(vl.classification),
      connectedComponents: vl.connectedComponents,
      isManifoldLink: vl.isManifoldWithBoundaryVertex,
    };

    if (vl.componentCycleLengths.length > 0) {
      linkDesc.componentCycleLengths = vl.componentCycleLengths;
    }
    vertexLinks.push(linkDesc);
  }

  return createImageModel({
    id: input.id,
    domainId: input.domainId,
    mapId: input.mapId,
    mapVersion: input.mapVersion,
    representationKind: 'CELLULAR_DELTA_COMPLEX',
    regularityProfile: input.regularityProfile,
    isManifold: analysis.localLinks.manifoldSummary.isManifold,
    strata,
    vertexLinks,
    imageTopology: {
      scope: 'IMAGE_ONLY',
      source: 'CELLULAR_COMPLEX_COMPUTED',
      isManifold: analysis.localLinks.manifoldSummary.isManifold,
      components: analysis.homology.connectedComponents,
      eulerCharacteristic: analysis.homology.eulerCharacteristic,
      betti0: analysis.homology.bettiQ.b0,
      betti1Rational: analysis.homology.bettiQ.b1,
      betti2Rational: analysis.homology.bettiQ.b2,
      betti1Mod2: analysis.homology.bettiZ2.b1,
      betti2Mod2: analysis.homology.bettiZ2.b2,
      evidence: analysis.homologyEvidence,
    },
    evidence: analysis.combinedEvidence,
  });
}
