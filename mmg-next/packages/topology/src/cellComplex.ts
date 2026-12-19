import {
  CONTRACT_VERSION,
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
  type DomainError,
  type Vec3,
} from '@mmg-next/contracts';

/**
 * Combinatorial category of a finite oriented 2D cell complex:
 * - GENERAL_CW_2D: arbitrary finite 2D cell complex (allows self-loops, parallel edges,
 *   monogons/bigons/polygons, and multiple cells sharing identical boundary vertices).
 * - DELTA_COMPLEX_2D: all 2-cells have 3 oriented boundary edges (still permits parallel
 *   edges, self-loops, and non-manifold identifications, unlike strict simplicial complexes).
 */
export type CellComplexKind = 'GENERAL_CW_2D' | 'DELTA_COMPLEX_2D';

export interface CellVertex {
  readonly id: string;
  readonly label?: string;
  /**
   * Optional spatial coordinate annotation for provenance / ImageModel reporting only.
   * NEVER used by @mmg-next/topology for adjacency, homology, or vertex link classification.
   */
  readonly coordinates3D?: Vec3;
}

/**
 * Oriented 1-cell (edge) with its own independent identifier.
 * Edges are NEVER identified solely by (from, to) vertex pairs:
 * - Parallel / multiple edges between the same vertices are first-class valid cells.
 * - Self-loops (from === to) are first-class valid cells.
 */
export interface CellEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly label?: string;
}

export interface OrientedEdgeRef {
  readonly edgeId: string;
  readonly orientation: 1 | -1;
}

/**
 * Oriented 2-cell (face) defined by an ordered cyclic boundary walk of oriented 1-cells.
 * Distinct 2-cells may share identical boundary vertices or even identical boundary edges.
 */
export interface CellFace {
  readonly id: string;
  readonly boundary: readonly OrientedEdgeRef[];
  readonly label?: string;
}

export interface CellComplex2D {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly kind: CellComplexKind;
  readonly vertices: readonly CellVertex[];
  readonly edges: readonly CellEdge[];
  readonly faces: readonly CellFace[];
}

export interface CellComplex2DInput {
  readonly contractVersion?: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly kind?: CellComplexKind;
  readonly vertices: readonly CellVertex[];
  readonly edges: readonly CellEdge[];
  readonly faces: readonly CellFace[];
}

export interface CellComplexIndexMaps {
  readonly vertexIndex: ReadonlyMap<string, number>;
  readonly edgeIndex: ReadonlyMap<string, number>;
  readonly faceIndex: ReadonlyMap<string, number>;
  readonly edgeById: ReadonlyMap<string, CellEdge>;
}

/**
 * Returns the directed start and end vertex IDs when traversing an edge with orientation (+1 or -1).
 */
export function getDirectedEdgeEndpoints(
  edge: CellEdge,
  orientation: 1 | -1
): { readonly start: string; readonly end: string } {
  if (orientation === 1) {
    return { start: edge.from, end: edge.to };
  }
  return { start: edge.to, end: edge.from };
}

/**
 * Builds fast read-only lookup indices for a validated CellComplex2D.
 */
export function indexCellComplex2D(complex: CellComplex2D): CellComplexIndexMaps {
  const vertexIndex = new Map<string, number>();
  for (let i = 0; i < complex.vertices.length; i++) {
    const v = complex.vertices[i];
    if (v) vertexIndex.set(v.id, i);
  }
  const edgeIndex = new Map<string, number>();
  const edgeById = new Map<string, CellEdge>();
  for (let i = 0; i < complex.edges.length; i++) {
    const e = complex.edges[i];
    if (e) {
      edgeIndex.set(e.id, i);
      edgeById.set(e.id, e);
    }
  }
  const faceIndex = new Map<string, number>();
  for (let i = 0; i < complex.faces.length; i++) {
    const f = complex.faces[i];
    if (f) faceIndex.set(f.id, i);
  }
  return { vertexIndex, edgeIndex, faceIndex, edgeById };
}

function freezeVertex(v: CellVertex): CellVertex {
  const out: { id: string; label?: string; coordinates3D?: Vec3 } = { id: v.id.trim() };
  if (v.label !== undefined) out.label = v.label;
  if (v.coordinates3D !== undefined) {
    out.coordinates3D = Object.freeze({
      x: Object.is(v.coordinates3D.x, -0) ? 0 : v.coordinates3D.x,
      y: Object.is(v.coordinates3D.y, -0) ? 0 : v.coordinates3D.y,
      z: Object.is(v.coordinates3D.z, -0) ? 0 : v.coordinates3D.z,
    });
  }
  return Object.freeze(out);
}

function freezeEdge(e: CellEdge): CellEdge {
  const out: { id: string; from: string; to: string; label?: string } = {
    id: e.id.trim(),
    from: e.from.trim(),
    to: e.to.trim(),
  };
  if (e.label !== undefined) out.label = e.label;
  return Object.freeze(out);
}

function freezeFace(f: CellFace): CellFace {
  const out: { id: string; boundary: readonly OrientedEdgeRef[]; label?: string } = {
    id: f.id.trim(),
    boundary: Object.freeze(
      f.boundary.map((ref) =>
        Object.freeze({
          edgeId: ref.edgeId.trim(),
          orientation: ref.orientation,
        })
      )
    ),
  };
  if (f.label !== undefined) out.label = f.label;
  return Object.freeze(out);
}

/**
 * Total, non-throwing constructor and structural validator for a finite 2D cell complex.
 *
 * Enforces:
 * - unique non-empty IDs for vertices, edges, and faces;
 * - valid vertex references for all edge endpoints (self-loops and parallel edges ARE permitted);
 * - valid edge references and orientation signs (+1 | -1) for every 2-cell boundary walk;
 * - closed-loop continuity of every 2-cell boundary walk (end vertex of step k equals
 *   start vertex of step (k+1) mod m);
 * - DELTA_COMPLEX_2D enforces exactly 3 oriented boundary edges per 2-cell when explicitly requested.
 */
export function createCellComplex2D(
  input: CellComplex2DInput | null | undefined
): ComputeResult<CellComplex2D> {
  const methodId = 'topology.createCellComplex2D';
  const errors: DomainError[] = [];
  const warnings: string[] = [];

  if (!input || typeof input !== 'object') {
    errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'CellComplex2DInput must be a non-null object'));
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_CELL_COMPLEX_INPUT']),
    });
  }

  const version = input.contractVersion ?? CONTRACT_VERSION;
  if (version !== CONTRACT_VERSION) {
    errors.push(
      makeDomainError(
        'INVALID_TOPOLOGY_SPEC',
        `Expected contractVersion "${CONTRACT_VERSION}", received "${String(version)}"`,
        'contractVersion'
      )
    );
  }

  if (typeof input.id !== 'string' || input.id.trim().length === 0) {
    errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'CellComplex2D id must be a non-empty string', 'id'));
  }

  const verticesList: readonly CellVertex[] = Array.isArray(input.vertices) ? input.vertices : [];
  const edgesList: readonly CellEdge[] = Array.isArray(input.edges) ? input.edges : [];
  const facesList: readonly CellFace[] = Array.isArray(input.faces) ? input.faces : [];

  if (!Array.isArray(input.vertices)) {
    errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'vertices must be an array', 'vertices'));
  }
  if (!Array.isArray(input.edges)) {
    errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'edges must be an array', 'edges'));
  }
  if (!Array.isArray(input.faces)) {
    errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'faces must be an array', 'faces'));
  }

  const vertexIds = new Set<string>();
  for (let i = 0; i < verticesList.length; i++) {
    const v = verticesList[i];
    if (!v || typeof v !== 'object') {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Vertex at index ${i} must be an object`, `vertices[${i}]`));
      continue;
    }
    if (typeof v.id !== 'string' || v.id.trim().length === 0) {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Vertex at index ${i} requires a non-empty id`, `vertices[${i}].id`));
    } else {
      const id = v.id.trim();
      if (vertexIds.has(id)) {
        errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Duplicate vertex id "${id}"`, `vertices[${i}].id`));
      } else {
        vertexIds.add(id);
      }
    }
    if (v.coordinates3D !== undefined) {
      const c = v.coordinates3D;
      if (
        !c ||
        typeof c !== 'object' ||
        !Number.isFinite(c.x) ||
        !Number.isFinite(c.y) ||
        !Number.isFinite(c.z)
      ) {
        errors.push(
          makeDomainError('NON_FINITE_INPUT', `Vertex "${v.id}" coordinates3D must have finite coordinates`, `vertices[${i}].coordinates3D`)
        );
      }
    }
  }

  const edgeById = new Map<string, CellEdge>();
  let selfLoopCount = 0;
  const endpointPairCounts = new Map<string, number>();

  for (let i = 0; i < edgesList.length; i++) {
    const e = edgesList[i];
    if (!e || typeof e !== 'object') {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Edge at index ${i} must be an object`, `edges[${i}]`));
      continue;
    }
    if (typeof e.id !== 'string' || e.id.trim().length === 0) {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Edge at index ${i} requires a non-empty id`, `edges[${i}].id`));
      continue;
    }
    const id = e.id.trim();
    if (edgeById.has(id)) {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Duplicate edge id "${id}"`, `edges[${i}].id`));
      continue;
    }
    const fromId = typeof e.from === 'string' ? e.from.trim() : '';
    const toId = typeof e.to === 'string' ? e.to.trim() : '';
    if (!vertexIds.has(fromId)) {
      errors.push(
        makeDomainError('INVALID_TOPOLOGY_SPEC', `Edge "${id}" references unknown from-vertex "${fromId}"`, `edges[${i}].from`)
      );
    }
    if (!vertexIds.has(toId)) {
      errors.push(
        makeDomainError('INVALID_TOPOLOGY_SPEC', `Edge "${id}" references unknown to-vertex "${toId}"`, `edges[${i}].to`)
      );
    }
    const frozenE = freezeEdge(e);
    edgeById.set(id, frozenE);

    if (fromId === toId && fromId.length > 0) {
      selfLoopCount += 1;
    } else if (fromId.length > 0 && toId.length > 0) {
      const pairKey = fromId < toId ? `${fromId}::${toId}` : `${toId}::${fromId}`;
      endpointPairCounts.set(pairKey, (endpointPairCounts.get(pairKey) ?? 0) + 1);
    }
  }

  let hasParallelEdges = false;
  for (const count of endpointPairCounts.values()) {
    if (count > 1) {
      hasParallelEdges = true;
      break;
    }
  }

  let allFacesAreTriangles = facesList.length > 0;
  const faceIds = new Set<string>();

  for (let i = 0; i < facesList.length; i++) {
    const f = facesList[i];
    if (!f || typeof f !== 'object') {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Face at index ${i} must be an object`, `faces[${i}]`));
      continue;
    }
    if (typeof f.id !== 'string' || f.id.trim().length === 0) {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Face at index ${i} requires a non-empty id`, `faces[${i}].id`));
      continue;
    }
    const id = f.id.trim();
    if (faceIds.has(id)) {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', `Duplicate face id "${id}"`, `faces[${i}].id`));
      continue;
    }
    faceIds.add(id);

    const walk: readonly OrientedEdgeRef[] = Array.isArray(f.boundary) ? f.boundary : [];
    if (!Array.isArray(f.boundary) || walk.length === 0) {
      errors.push(
        makeDomainError('INVALID_TOPOLOGY_SPEC', `Face "${id}" must have a non-empty boundary walk`, `faces[${i}].boundary`)
      );
      allFacesAreTriangles = false;
      continue;
    }
    if (walk.length !== 3) {
      allFacesAreTriangles = false;
    }
    if (input.kind === 'DELTA_COMPLEX_2D' && walk.length !== 3) {
      errors.push(
        makeDomainError(
          'INVALID_TOPOLOGY_SPEC',
          `DELTA_COMPLEX_2D face "${id}" must have exactly 3 oriented boundary edges, got ${walk.length}`,
          `faces[${i}].boundary`
        )
      );
    }

    const directedSteps: { start: string; end: string; edgeId: string }[] = [];
    let walkRefsValid = true;

    for (let k = 0; k < walk.length; k++) {
      const ref = walk[k];
      if (!ref || typeof ref !== 'object') {
        errors.push(
          makeDomainError('INVALID_TOPOLOGY_SPEC', `Face "${id}" boundary step ${k} must be an object`, `faces[${i}].boundary[${k}]`)
        );
        walkRefsValid = false;
        continue;
      }
      if (ref.orientation !== 1 && ref.orientation !== -1) {
        errors.push(
          makeDomainError(
            'INVALID_TOPOLOGY_SPEC',
            `Face "${id}" boundary step ${k} orientation must be 1 or -1`,
            `faces[${i}].boundary[${k}].orientation`
          )
        );
        walkRefsValid = false;
        continue;
      }
      const edgeId = typeof ref.edgeId === 'string' ? ref.edgeId.trim() : '';
      const edge = edgeById.get(edgeId);
      if (!edge) {
        errors.push(
          makeDomainError(
            'INVALID_TOPOLOGY_SPEC',
            `Face "${id}" boundary step ${k} references unknown edge "${edgeId}"`,
            `faces[${i}].boundary[${k}].edgeId`
          )
        );
        walkRefsValid = false;
        continue;
      }
      const endpoints = getDirectedEdgeEndpoints(edge, ref.orientation);
      directedSteps.push({ start: endpoints.start, end: endpoints.end, edgeId });
    }

    if (walkRefsValid && directedSteps.length === walk.length) {
      for (let k = 0; k < directedSteps.length; k++) {
        const cur = directedSteps[k];
        const next = directedSteps[(k + 1) % directedSteps.length];
        if (cur && next && cur.end !== next.start) {
          errors.push(
            makeDomainError(
              'INVALID_TOPOLOGY_SPEC',
              `Face "${id}" boundary walk is disconnected between step ${k} ("${cur.edgeId}" ends at "${cur.end}") and step ${(k + 1) % directedSteps.length} ("${next.edgeId}" starts at "${next.start}")`,
              `faces[${i}].boundary`
            )
          );
        }
      }
    }
  }

  const resolvedKind: CellComplexKind =
    input.kind ?? (allFacesAreTriangles ? 'DELTA_COMPLEX_2D' : 'GENERAL_CW_2D');

  if (resolvedKind !== 'GENERAL_CW_2D' && resolvedKind !== 'DELTA_COMPLEX_2D') {
    errors.push(
      makeDomainError('INVALID_TOPOLOGY_SPEC', `Unsupported CellComplexKind "${String(resolvedKind)}"`, 'kind')
    );
  }

  if (errors.length > 0) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['CELL_COMPLEX_VALIDATION_FAILED']),
    });
  }

  if (selfLoopCount > 0) {
    warnings.push(`SELF_LOOPS_PRESENT:${selfLoopCount}`);
  }
  if (hasParallelEdges) {
    warnings.push('PARALLEL_EDGES_PRESENT');
  }

  const complex: CellComplex2D = Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: input.id.trim(),
    kind: resolvedKind,
    vertices: Object.freeze(verticesList.map(freezeVertex)),
    edges: Object.freeze(edgesList.map(freezeEdge)),
    faces: Object.freeze(facesList.map(freezeFace)),
  });

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: complex,
    errors: Object.freeze([]),
    warnings: Object.freeze(warnings),
    evidence: makeVerifiedContractEvidence(methodId, [
      'CELL_COMPLEX_2D_STRUCTURALLY_VALID',
      'CLOSED_ORIENTED_FACE_WALKS_VERIFIED',
    ]),
  });
}

export function validateCellComplex2D(
  complex: CellComplex2D | null | undefined
): ComputeResult<CellComplex2D> {
  if (!complex || typeof complex !== 'object') {
    return createCellComplex2D(null);
  }
  return createCellComplex2D(complex);
}
