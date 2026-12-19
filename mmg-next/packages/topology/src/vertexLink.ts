import { createHash } from 'node:crypto';
import {
  makeNotEvaluatedEvidence,
  type ComputeResult,
  type EvidenceRecord,
} from '@mmg-next/contracts';
import {
  createEvidenceRecord,
  requestPromotion,
} from '@mmg-next/evidence';
import {
  indexCellComplex2D,
  validateCellComplex2D,
  type CellComplex2D,
} from './cellComplex.js';
import { buildChainComplex2D } from './chainComplex.js';

/**
 * Combinatorial classification of the local vertex link Lk(v) around a 0-cell v
 * in a finite 2D cell complex (computed purely from half-edge/corner incidence,
 * never from geometric coordinates or distances).
 */
export type TopologyVertexLinkClass =
  | 'SINGLE_CYCLE_MANIFOLD'
  | 'DISCONNECTED_CYCLES_PINCH'
  | 'BRANCHED_NON_MANIFOLD'
  | 'BOUNDARY_LINK'
  | 'UNRESOLVED';

export type LinkComponentKind = 'CYCLE' | 'PATH' | 'BRANCHED' | 'DEGENERATE';

export interface VertexLinkComponentSummary {
  readonly kind: LinkComponentKind;
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly minDegree: number;
  readonly maxDegree: number;
}

export interface VertexLinkAnalysis {
  readonly vertexId: string;
  readonly classification: TopologyVertexLinkClass;
  readonly incidentHalfEdgeCount: number;
  readonly cornerCount: number;
  readonly connectedComponents: number;
  readonly componentSummaries: readonly VertexLinkComponentSummary[];
  readonly componentCycleLengths: readonly number[];
  readonly maxLinkNodeDegree: number;
  readonly hasSelfLoopCorner: boolean;
  readonly isInteriorManifoldVertex: boolean;
  readonly isManifoldWithBoundaryVertex: boolean;
  readonly diagnosticReason?: string;
}

export interface EdgeIncidenceSummary {
  readonly totalEdges: number;
  readonly isolatedEdges: number;
  readonly boundaryEdges: number;
  readonly manifoldInteriorEdges: number;
  readonly nonManifoldBranchedEdges: number;
  readonly branchedEdgeIds: readonly string[];
}

export interface ManifoldClassificationSummary {
  readonly isClosedManifold: boolean | null;
  readonly isManifoldWithBoundary: boolean | null;
  readonly isManifold: boolean | null;
  readonly totalVertices: number;
  readonly singleCycleManifoldCount: number;
  readonly boundaryLinkCount: number;
  readonly disconnectedPinchCount: number;
  readonly branchedNonManifoldCount: number;
  readonly unresolvedCount: number;
  readonly applicability: string;
}

export interface LocalLinkAnalysisReport {
  readonly complexId: string;
  readonly vertexLinks: readonly VertexLinkAnalysis[];
  readonly edgeIncidence: EdgeIncidenceSummary;
  readonly manifoldSummary: ManifoldClassificationSummary;
  readonly certificateDigest: string;
}

interface LinkHalfEdgeNode {
  readonly key: string;
  readonly neighbors: string[];
  hasSelfLoop: boolean;
}

function classifySingleVertexLink(
  vertexId: string,
  nodes: ReadonlyMap<string, LinkHalfEdgeNode>,
  cornerCount: number
): VertexLinkAnalysis {
  const incidentHalfEdgeCount = nodes.size;

  if (incidentHalfEdgeCount === 0) {
    return Object.freeze({
      vertexId,
      classification: 'UNRESOLVED' as const,
      incidentHalfEdgeCount: 0,
      cornerCount,
      connectedComponents: 0,
      componentSummaries: Object.freeze([]),
      componentCycleLengths: Object.freeze([]),
      maxLinkNodeDegree: 0,
      hasSelfLoopCorner: false,
      isInteriorManifoldVertex: false,
      isManifoldWithBoundaryVertex: false,
      diagnosticReason: 'ISOLATED_VERTEX_NO_INCIDENT_EDGES',
    });
  }

  const visited = new Set<string>();
  const componentSummaries: VertexLinkComponentSummary[] = [];
  const componentCycleLengths: number[] = [];
  let maxLinkNodeDegree = 0;
  let hasSelfLoopCorner = false;
  let hasBranched = false;
  let hasDegenerate = false;

  const sortedNodeKeys = [...nodes.keys()].sort();
  for (const startKey of sortedNodeKeys) {
    if (visited.has(startKey)) continue;

    const compNodes: LinkHalfEdgeNode[] = [];
    const queue: string[] = [startKey];
    visited.add(startKey);

    let head = 0;
    while (head < queue.length) {
      const key = queue[head++];
      if (key === undefined) break;
      const node = nodes.get(key);
      if (!node) continue;
      compNodes.push(node);
      for (const nxt of node.neighbors) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    let sumDeg = 0;
    let minDeg = Number.POSITIVE_INFINITY;
    let maxDeg = 0;
    let deg1Count = 0;
    let deg2Count = 0;
    let compSelfLoop = false;

    for (const node of compNodes) {
      const deg = node.neighbors.length;
      sumDeg += deg;
      if (deg < minDeg) minDeg = deg;
      if (deg > maxDeg) maxDeg = deg;
      if (deg > maxLinkNodeDegree) maxLinkNodeDegree = deg;
      if (deg === 1) deg1Count += 1;
      if (deg === 2) deg2Count += 1;
      if (node.hasSelfLoop) {
        compSelfLoop = true;
        hasSelfLoopCorner = true;
      }
    }

    const nodeCount = compNodes.length;
    const edgeCount = sumDeg / 2;

    let kind: LinkComponentKind;
    if (compSelfLoop || minDeg === 0) {
      kind = 'DEGENERATE';
      hasDegenerate = true;
    } else if (maxDeg >= 3) {
      kind = 'BRANCHED';
      hasBranched = true;
    } else if (deg2Count === nodeCount && nodeCount >= 2) {
      kind = 'CYCLE';
      componentCycleLengths.push(nodeCount);
    } else if (deg1Count === 2 && deg2Count === nodeCount - 2) {
      kind = 'PATH';
    } else {
      kind = 'DEGENERATE';
      hasDegenerate = true;
    }

    componentSummaries.push(
      Object.freeze({
        kind,
        nodeCount,
        edgeCount,
        minDegree: Number.isFinite(minDeg) ? minDeg : 0,
        maxDegree: maxDeg,
      })
    );
  }

  componentCycleLengths.sort((a, b) => a - b);
  const compCount = componentSummaries.length;

  let classification: TopologyVertexLinkClass;
  let diagnosticReason: string | undefined;

  if (hasDegenerate) {
    classification = 'UNRESOLVED';
    diagnosticReason = hasSelfLoopCorner
      ? 'DEGENERATE_SELF_LOOP_CORNER_IN_VERTEX_LINK'
      : 'INCIDENT_EDGE_WITHOUT_2CELL_ATTACHMENT';
  } else if (hasBranched) {
    classification = 'BRANCHED_NON_MANIFOLD';
    diagnosticReason = `NON_MANIFOLD_LINK_NODE_DEGREE_${maxLinkNodeDegree}`;
  } else if (compCount === 1 && componentSummaries[0]?.kind === 'CYCLE') {
    classification = 'SINGLE_CYCLE_MANIFOLD';
  } else if (compCount === 1 && componentSummaries[0]?.kind === 'PATH') {
    classification = 'BOUNDARY_LINK';
  } else if (compCount >= 2 && componentSummaries.every((c) => c.kind === 'CYCLE')) {
    classification = 'DISCONNECTED_CYCLES_PINCH';
    diagnosticReason = `PINCH_VERTEX_WITH_${compCount}_DISJOINT_CYCLES`;
  } else {
    classification = 'UNRESOLVED';
    diagnosticReason = 'DISCONNECTED_NON_CYCLE_LINK_COMPONENTS';
  }

  const out: {
    vertexId: string;
    classification: TopologyVertexLinkClass;
    incidentHalfEdgeCount: number;
    cornerCount: number;
    connectedComponents: number;
    componentSummaries: readonly VertexLinkComponentSummary[];
    componentCycleLengths: readonly number[];
    maxLinkNodeDegree: number;
    hasSelfLoopCorner: boolean;
    isInteriorManifoldVertex: boolean;
    isManifoldWithBoundaryVertex: boolean;
    diagnosticReason?: string;
  } = {
    vertexId,
    classification,
    incidentHalfEdgeCount,
    cornerCount,
    connectedComponents: compCount,
    componentSummaries: Object.freeze(componentSummaries),
    componentCycleLengths: Object.freeze(componentCycleLengths),
    maxLinkNodeDegree,
    hasSelfLoopCorner,
    isInteriorManifoldVertex: classification === 'SINGLE_CYCLE_MANIFOLD',
    isManifoldWithBoundaryVertex:
      classification === 'SINGLE_CYCLE_MANIFOLD' || classification === 'BOUNDARY_LINK',
  };

  if (diagnosticReason !== undefined) {
    out.diagnosticReason = diagnosticReason;
  }

  return Object.freeze(out);
}

/**
 * Pure combinatorial local vertex-link and edge-incidence analyzer for a finite 2D cell complex.
 *
 * Half-edge link construction:
 * - Each 1-cell e: u -> v contributes two distinct half-edge ends: (e.id, OUT) at u and (e.id, IN) at v.
 *   (Thus self-loops contribute 2 distinct half-edge ends at the same vertex, and parallel edges
 *   contribute distinct link nodes without colliding on vertex pairs.)
 * - Each corner (step k -> step (k+1) mod m) in an oriented 2-cell boundary walk adds an undirected
 *   link edge between the incoming half-edge end and the outgoing half-edge end at that vertex.
 *
 * Applicability:
 * - Valid for finite 2D cell complexes whose 2-cells represent embedded topological disks with
 *   non-degenerate corners. Never infers global manifoldness from a majority of manifold vertices.
 */
export function analyzeLocalLinks2D(
  complex: CellComplex2D | null | undefined
): ComputeResult<LocalLinkAnalysisReport> {
  const methodId = 'topology.analyzeLocalLinks2D';
  const validation = validateCellComplex2D(complex);
  if (!validation.ok || !validation.value) {
    return Object.freeze({
      ok: false,
      status: validation.status,
      value: null,
      errors: validation.errors,
      warnings: validation.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_CELL_COMPLEX_FOR_LINKS']),
    });
  }

  const valid = validation.value;
  const chainRes = buildChainComplex2D(valid);
  if (!chainRes.ok || !chainRes.value) {
    return Object.freeze({
      ok: false,
      status: chainRes.status,
      value: null,
      errors: chainRes.errors,
      warnings: chainRes.warnings,
      evidence: makeNotEvaluatedEvidence(methodId, ['CHAIN_CONDITION_REQUIRED_FOR_LINK_CERTIFICATION']),
    });
  }

  const idx = indexCellComplex2D(valid);

  // Initialize per-vertex half-edge link maps
  const linkGraphByVertex = new Map<string, Map<string, LinkHalfEdgeNode>>();
  const cornerCountByVertex = new Map<string, number>();
  for (const v of valid.vertices) {
    linkGraphByVertex.set(v.id, new Map());
    cornerCountByVertex.set(v.id, 0);
  }

  const edgeIncidenceCount = new Map<string, number>();
  for (const e of valid.edges) {
    edgeIncidenceCount.set(e.id, 0);
    const outKey = `${e.id}:OUT`;
    const inKey = `${e.id}:IN`;
    linkGraphByVertex.get(e.from)?.set(outKey, { key: outKey, neighbors: [], hasSelfLoop: false });
    linkGraphByVertex.get(e.to)?.set(inKey, { key: inKey, neighbors: [], hasSelfLoop: false });
  }

  // Traverse every 2-cell boundary walk to record edge incidences and vertex corners
  for (const face of valid.faces) {
    const m = face.boundary.length;
    for (let k = 0; k < m; k++) {
      const curRef = face.boundary[k];
      const nxtRef = face.boundary[(k + 1) % m];
      if (!curRef || !nxtRef) continue;

      const curEdge = idx.edgeById.get(curRef.edgeId);
      const nxtEdge = idx.edgeById.get(nxtRef.edgeId);
      if (!curEdge || !nxtEdge) continue;

      // Count how many 2-cell boundary occurrences attach to curEdge
      edgeIncidenceCount.set(curEdge.id, (edgeIncidenceCount.get(curEdge.id) ?? 0) + 1);

      // Corner vertex is the end of curRef (= start of nxtRef)
      const vertexId = curRef.orientation === 1 ? curEdge.to : curEdge.from;
      const incomingEndKey = curRef.orientation === 1 ? `${curEdge.id}:IN` : `${curEdge.id}:OUT`;
      const outgoingEndKey = nxtRef.orientation === 1 ? `${nxtEdge.id}:OUT` : `${nxtEdge.id}:IN`;

      const vNodes = linkGraphByVertex.get(vertexId);
      if (!vNodes) continue;
      cornerCountByVertex.set(vertexId, (cornerCountByVertex.get(vertexId) ?? 0) + 1);

      const nodeA = vNodes.get(incomingEndKey);
      const nodeB = vNodes.get(outgoingEndKey);
      if (!nodeA || !nodeB) continue;

      if (incomingEndKey === outgoingEndKey) {
        nodeA.hasSelfLoop = true;
        nodeA.neighbors.push(incomingEndKey, incomingEndKey);
      } else {
        nodeA.neighbors.push(outgoingEndKey);
        nodeB.neighbors.push(incomingEndKey);
      }
    }
  }

  // Classify every vertex link
  const vertexLinks: VertexLinkAnalysis[] = [];
  let singleCycleManifoldCount = 0;
  let boundaryLinkCount = 0;
  let disconnectedPinchCount = 0;
  let branchedNonManifoldCount = 0;
  let unresolvedCount = 0;

  for (const v of valid.vertices) {
    const vNodes = linkGraphByVertex.get(v.id) ?? new Map<string, LinkHalfEdgeNode>();
    const corners = cornerCountByVertex.get(v.id) ?? 0;
    const analysis = classifySingleVertexLink(v.id, vNodes, corners);
    vertexLinks.push(analysis);

    switch (analysis.classification) {
      case 'SINGLE_CYCLE_MANIFOLD':
        singleCycleManifoldCount += 1;
        break;
      case 'BOUNDARY_LINK':
        boundaryLinkCount += 1;
        break;
      case 'DISCONNECTED_CYCLES_PINCH':
        disconnectedPinchCount += 1;
        break;
      case 'BRANCHED_NON_MANIFOLD':
        branchedNonManifoldCount += 1;
        break;
      case 'UNRESOLVED':
        unresolvedCount += 1;
        break;
    }
  }

  // Summarize edge incidences
  let isolatedEdges = 0;
  let boundaryEdges = 0;
  let manifoldInteriorEdges = 0;
  let nonManifoldBranchedEdges = 0;
  const branchedEdgeIds: string[] = [];

  for (const e of valid.edges) {
    const count = edgeIncidenceCount.get(e.id) ?? 0;
    if (count === 0) isolatedEdges += 1;
    else if (count === 1) boundaryEdges += 1;
    else if (count === 2) manifoldInteriorEdges += 1;
    else {
      nonManifoldBranchedEdges += 1;
      branchedEdgeIds.push(e.id);
    }
  }

  const edgeIncidence: EdgeIncidenceSummary = Object.freeze({
    totalEdges: valid.edges.length,
    isolatedEdges,
    boundaryEdges,
    manifoldInteriorEdges,
    nonManifoldBranchedEdges,
    branchedEdgeIds: Object.freeze(branchedEdgeIds),
  });

  // Strict global manifold verdict: NEVER infers global manifoldness from a majority of vertices!
  let isClosedManifold: boolean | null;
  let isManifoldWithBoundary: boolean | null;
  let isManifold: boolean | null;

  if (valid.vertices.length === 0) {
    isClosedManifold = null;
    isManifoldWithBoundary = null;
    isManifold = null;
  } else if (
    disconnectedPinchCount > 0 ||
    branchedNonManifoldCount > 0 ||
    nonManifoldBranchedEdges > 0
  ) {
    isClosedManifold = false;
    isManifoldWithBoundary = false;
    isManifold = false;
  } else if (unresolvedCount > 0 || isolatedEdges > 0) {
    isClosedManifold = null;
    isManifoldWithBoundary = null;
    isManifold = null;
  } else if (boundaryLinkCount === 0 && boundaryEdges === 0 && singleCycleManifoldCount === valid.vertices.length) {
    isClosedManifold = true;
    isManifoldWithBoundary = false;
    isManifold = true;
  } else if (
    boundaryLinkCount > 0 &&
    singleCycleManifoldCount + boundaryLinkCount === valid.vertices.length &&
    nonManifoldBranchedEdges === 0 &&
    isolatedEdges === 0
  ) {
    isClosedManifold = false;
    isManifoldWithBoundary = true;
    isManifold = true;
  } else {
    isClosedManifold = null;
    isManifoldWithBoundary = null;
    isManifold = null;
  }

  const manifoldSummary: ManifoldClassificationSummary = Object.freeze({
    isClosedManifold,
    isManifoldWithBoundary,
    isManifold,
    totalVertices: valid.vertices.length,
    singleCycleManifoldCount,
    boundaryLinkCount,
    disconnectedPinchCount,
    branchedNonManifoldCount,
    unresolvedCount,
    applicability:
      'Combinatorial half-edge vertex-link criterion on finite 2D cell complexes (FINITE_MESH_COMPLEX); requires every 2-cell to represent a non-degenerate topological disk and does not assert ambient R^3 embedding of a continuous surface.',
  });

  const digestPayload = [
    'mmg-topology-links-v1',
    valid.id,
    ...vertexLinks.map(
      (vl) =>
        `${vl.vertexId}:${vl.classification}:c=${vl.connectedComponents}:cyc=[${vl.componentCycleLengths.join(',')}]`
    ),
    `edges:${isolatedEdges},${boundaryEdges},${manifoldInteriorEdges},${nonManifoldBranchedEdges}`,
  ].join('|');
  const certificateDigest = createHash('sha256').update(digestPayload, 'utf8').digest('hex');

  const report: LocalLinkAnalysisReport = Object.freeze({
    complexId: valid.id,
    vertexLinks: Object.freeze(vertexLinks),
    edgeIncidence,
    manifoldSummary,
    certificateDigest,
  });

  const warnings: string[] = [...validation.warnings];
  if (disconnectedPinchCount > 0) {
    warnings.push(`PINCH_VERTICES_DETECTED:${disconnectedPinchCount}`);
  }
  if (branchedNonManifoldCount > 0 || nonManifoldBranchedEdges > 0) {
    warnings.push(`NON_MANIFOLD_BRANCHING_DETECTED:v=${branchedNonManifoldCount},e=${nonManifoldBranchedEdges}`);
  }
  if (unresolvedCount > 0) {
    warnings.push(`UNRESOLVED_VERTEX_LINKS:${unresolvedCount}`);
  }

  const baseEv = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId,
    independenceLevel: 'INDEPENDENT_INTERNAL',
    claimScope: 'FINITE_MESH_COMPLEX',
    validityAssumptions: [
      'COMBINATORIAL_HALF_EDGE_INCIDENCE_ONLY',
      'NO_GEOMETRIC_DISTANCE_HEURISTICS',
      'CHAIN_CONDITION_D1_D2_ZERO_VERIFIED',
    ],
    errorBound: 0,
    limitations:
      unresolvedCount > 0
        ? ['FINITE_COMPLEX_ONLY_NOT_CONTINUOUS_SURFACE', 'UNRESOLVED_VERTEX_LINKS_PRESENT']
        : ['FINITE_COMPLEX_ONLY_NOT_CONTINUOUS_SURFACE'],
  });

  // Only promote to CERTIFIED (COMBINATORIAL_WITNESS) when unresolvedCount === 0!
  let evidence: EvidenceRecord = baseEv;
  if (unresolvedCount === 0) {
    const promoted = requestPromotion(baseEv, 'CERTIFIED', {
      certificationProof: {
        proofKind: 'COMBINATORIAL_WITNESS',
        unresolvedCount: 0,
        exactArithmeticVerified: true,
        chainConditionVerified: true,
        certificateDigest,
      },
      claimScope: 'FINITE_MESH_COMPLEX',
      errorBound: 0,
    });
    if (promoted.allowed) {
      evidence = promoted.record;
    }
  }

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: report,
    errors: Object.freeze([]),
    warnings: Object.freeze(warnings),
    evidence,
  });
}
