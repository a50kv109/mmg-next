import { createHash } from 'node:crypto';
import { CONTRACT_VERSION } from './version.js';
import type { UVPoint, Vec3 } from './mathPrimitives.js';
import type { EvidenceRecord } from './evidence.js';
import type { MapRegularityProfile } from './geometryMap.js';
import {
  canonicalizeValue,
  type CanonicalStateId,
} from './canonicalStateId.js';
import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
  type DomainError,
} from './uncertainty.js';

declare const IMAGE_STATE_ID_BRAND: unique symbol;

/**
 * Deterministic SHA-256 identifier for a spatial ImageModel state ('mmg-img1:<64-hex>').
 * Intentionally separate from CanonicalStateId ('mmg1:<64-hex>') so existing TV-01..TV-06
 * vectors remain bit-for-bit invariant.
 */
export type ImageStateId = string & { readonly [IMAGE_STATE_ID_BRAND]: true };

export const IMAGE_STATE_SCHEMA_VERSION = 'mmg-img1' as const;

/**
 * Dimensional strata allowed inside a spatial ImageModel F(Omega) subset R^3.
 * Explicitly supports non-manifold spatial images: self-intersection curves,
 * fold curves, collapse points, and singular points.
 */
export type ImageStratumKind =
  | 'REGULAR_2D_PATCH'
  | 'SELF_INTERSECTION_CURVE_1D'
  | 'FOLD_CURVE_1D'
  | 'BOUNDARY_CURVE_1D'
  | 'COLLAPSE_POINT_0D'
  | 'SINGULAR_POINT_0D';

export type PreimageMultiplicity =
  | 'SINGLE'
  | 'FINITE_MULTIPLE'
  | 'CONTINUUM_COLLAPSE'
  | 'UNKNOWN';

export interface ImageStratum {
  readonly id: string;
  readonly kind: ImageStratumKind;
  readonly dimension: 0 | 1 | 2;
  readonly preimageMultiplicity: PreimageMultiplicity;
  readonly preimageCount?: number;
  readonly location3D?: Vec3;
  readonly sourceLocusId?: string;
  readonly description: string;
}

/**
 * Local link classification around a vertex or 0D/1D singular point in the spatial image.
 * A valid ImageModel MAY contain disconnected links (e.g. two cycles at P+ and P- of a
 * Spindle Torus) or branched links along a self-intersection curve.
 */
export type VertexLinkKind =
  | 'SINGLE_CYCLE_MANIFOLD'
  | 'SINGLE_PATH_BOUNDARY'
  | 'DISCONNECTED_CYCLES_PINCH'
  | 'BRANCHED_NON_MANIFOLD'
  | 'UNKNOWN';

export interface VertexLinkDescriptor {
  readonly stratumId: string;
  readonly kind: VertexLinkKind;
  readonly connectedComponents: number;
  readonly componentCycleLengths?: readonly number[];
  readonly isManifoldLink: boolean;
}

/**
 * Explicit witness of preimage multiplicity F^{-1}(p) for a spatial image point p in R^3.
 */
export type PreimageFiberKind =
  | 'UNIQUE'
  | 'FINITE_DISCRETE'
  | 'ONE_DIMENSIONAL_CIRCLE'
  | 'UNKNOWN';

export interface PreimageFiberDescriptor {
  readonly id: string;
  readonly imagePoint: Vec3;
  readonly fiberKind: PreimageFiberKind;
  readonly samplePreimages: readonly UVPoint[];
  readonly stratumId?: string;
}

/**
 * Explicit provenance of topological invariants attached to an ImageModel.
 * Prevents silently copying DomainModel invariants into ImageModel.
 */
export type ImageTopologySource =
  | 'UNASSESSED'
  | 'INHERITED_PROVED_EMBEDDING'
  | 'STRATIFIED_IMAGE_DECLARED'
  | 'CELLULAR_COMPLEX_COMPUTED';

/**
 * Topological invariants of the spatial image F(Omega) subset R^3.
 * Separate from DomainModel's TopologyIntrinsicInvariants and supports both
 * rational (Q) and mod-2 (F2) Betti numbers (needed for torsion / non-orientable cases).
 */
export interface ImageTopologyInvariants {
  readonly scope: 'IMAGE_ONLY';
  readonly source: ImageTopologySource;
  readonly isManifold: boolean | null;
  readonly components: number | null;
  readonly eulerCharacteristic: number | null;
  readonly betti0: number | null;
  readonly betti1Rational: number | null;
  readonly betti2Rational: number | null;
  readonly betti1Mod2: number | null;
  readonly betti2Mod2: number | null;
  readonly evidence: EvidenceRecord;
}

export type ImageRepresentationKind =
  | 'DECLARATIVE_STRATIFICATION'
  | 'CELLULAR_DELTA_COMPLEX'
  | 'UNASSESSED';

/**
 * Standalone model of the actual spatial image F(Omega) subset R^3.
 *
 * Key invariants enforced by createImageModel / validateImageModel:
 * 1. Non-manifold spatial images (isManifold === false, disconnected links, multiple preimages)
 *    are first-class valid objects.
 * 2. Image topology MUST NOT be blindly copied from DomainModel:
 *    `source === 'INHERITED_PROVED_EMBEDDING'` is rejected unless `isManifold === true`,
 *    no non-manifold/collapse/self-intersection strata exist, and `evidence.tier` is
 *    `CERTIFIED` or `PROVED`.
 */
export interface ImageModel {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly domainId: string;
  readonly mapId: string;
  readonly mapVersion: string;
  readonly ambientDimension: 3;
  readonly representationKind: ImageRepresentationKind;
  readonly regularityProfile: MapRegularityProfile;
  readonly isManifold: boolean | null;
  readonly strata: readonly ImageStratum[];
  readonly vertexLinks: readonly VertexLinkDescriptor[];
  readonly preimageFibers: readonly PreimageFiberDescriptor[];
  readonly imageTopology: ImageTopologyInvariants;
  readonly evidence: EvidenceRecord;
}

export interface ImageModelInput {
  readonly contractVersion?: typeof CONTRACT_VERSION;
  readonly id: string;
  readonly domainId: string;
  readonly mapId: string;
  readonly mapVersion: string;
  readonly representationKind: ImageRepresentationKind;
  readonly regularityProfile: MapRegularityProfile;
  readonly isManifold: boolean | null;
  readonly strata: readonly ImageStratum[];
  readonly vertexLinks?: readonly VertexLinkDescriptor[];
  readonly preimageFibers?: readonly PreimageFiberDescriptor[];
  readonly imageTopology: ImageTopologyInvariants;
  readonly evidence: EvidenceRecord;
}

const VALID_STRATUM_DIMENSIONS: Readonly<Record<ImageStratumKind, 0 | 1 | 2>> = Object.freeze({
  REGULAR_2D_PATCH: 2,
  SELF_INTERSECTION_CURVE_1D: 1,
  FOLD_CURVE_1D: 1,
  BOUNDARY_CURVE_1D: 1,
  COLLAPSE_POINT_0D: 0,
  SINGULAR_POINT_0D: 0,
});

const NON_EMBEDDING_STRATUM_KINDS = new Set<ImageStratumKind>([
  'SELF_INTERSECTION_CURVE_1D',
  'FOLD_CURVE_1D',
  'COLLAPSE_POINT_0D',
  'SINGULAR_POINT_0D',
]);

function isFiniteVec3(v: Vec3 | undefined): boolean {
  if (!v) return false;
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

function freezeStratum(s: ImageStratum): ImageStratum {
  const out: {
    id: string;
    kind: ImageStratumKind;
    dimension: 0 | 1 | 2;
    preimageMultiplicity: PreimageMultiplicity;
    preimageCount?: number;
    location3D?: Vec3;
    sourceLocusId?: string;
    description: string;
  } = {
    id: s.id,
    kind: s.kind,
    dimension: s.dimension,
    preimageMultiplicity: s.preimageMultiplicity,
    description: s.description,
  };
  if (s.preimageCount !== undefined) out.preimageCount = s.preimageCount;
  if (s.location3D !== undefined) {
    out.location3D = Object.freeze({
      x: Object.is(s.location3D.x, -0) ? 0 : s.location3D.x,
      y: Object.is(s.location3D.y, -0) ? 0 : s.location3D.y,
      z: Object.is(s.location3D.z, -0) ? 0 : s.location3D.z,
    });
  }
  if (s.sourceLocusId !== undefined) out.sourceLocusId = s.sourceLocusId;
  return Object.freeze(out);
}

function freezeLink(l: VertexLinkDescriptor): VertexLinkDescriptor {
  const out: {
    stratumId: string;
    kind: VertexLinkKind;
    connectedComponents: number;
    componentCycleLengths?: readonly number[];
    isManifoldLink: boolean;
  } = {
    stratumId: l.stratumId,
    kind: l.kind,
    connectedComponents: l.connectedComponents,
    isManifoldLink: l.isManifoldLink,
  };
  if (l.componentCycleLengths !== undefined) {
    out.componentCycleLengths = Object.freeze([...l.componentCycleLengths]);
  }
  return Object.freeze(out);
}

function freezeFiber(f: PreimageFiberDescriptor): PreimageFiberDescriptor {
  const out: {
    id: string;
    imagePoint: Vec3;
    fiberKind: PreimageFiberKind;
    samplePreimages: readonly UVPoint[];
    stratumId?: string;
  } = {
    id: f.id,
    imagePoint: Object.freeze({
      x: Object.is(f.imagePoint.x, -0) ? 0 : f.imagePoint.x,
      y: Object.is(f.imagePoint.y, -0) ? 0 : f.imagePoint.y,
      z: Object.is(f.imagePoint.z, -0) ? 0 : f.imagePoint.z,
    }),
    fiberKind: f.fiberKind,
    samplePreimages: Object.freeze(
      f.samplePreimages.map((pt) =>
        Object.freeze({
          u: Object.is(pt.u, -0) ? 0 : pt.u,
          v: Object.is(pt.v, -0) ? 0 : pt.v,
        })
      )
    ),
  };
  if (f.stratumId !== undefined) out.stratumId = f.stratumId;
  return Object.freeze(out);
}

/**
 * Total, non-throwing constructor and validator for ImageModel.
 * Accepts non-manifold spatial images while forbidding unverified domain->image
 * topology copying and structural contradictions.
 */
export function createImageModel(
  input: ImageModelInput | null | undefined
): ComputeResult<ImageModel> {
  const methodId = 'contracts.createImageModel';
  const errors: DomainError[] = [];
  const warnings: string[] = [];

  if (!input || typeof input !== 'object') {
    errors.push(makeDomainError('INVALID_IMAGE_MODEL', 'ImageModelInput must be a non-null object'));
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_IMAGE_MODEL_INPUT']),
    });
  }

  const version = input.contractVersion ?? CONTRACT_VERSION;
  if (version !== CONTRACT_VERSION) {
    errors.push(
      makeDomainError(
        'INVALID_IMAGE_MODEL',
        `Expected contractVersion "${CONTRACT_VERSION}", received "${String(version)}"`,
        'contractVersion'
      )
    );
  }

  for (const [field, val] of [
    ['id', input.id],
    ['domainId', input.domainId],
    ['mapId', input.mapId],
    ['mapVersion', input.mapVersion],
  ] as const) {
    if (typeof val !== 'string' || val.trim().length === 0) {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', `ImageModel "${field}" must be a non-empty string`, field));
    }
  }

  if (!Array.isArray(input.strata)) {
    errors.push(makeDomainError('INVALID_IMAGE_MODEL', 'ImageModel strata must be an array', 'strata'));
  }

  const stratumIds = new Set<string>();
  let hasNonEmbeddingStratum = false;
  const strataList: readonly ImageStratum[] = Array.isArray(input.strata) ? input.strata : [];

  for (let i = 0; i < strataList.length; i++) {
    const s = strataList[i];
    if (!s || typeof s !== 'object') {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', `Stratum at index ${i} must be an object`, `strata[${i}]`));
      continue;
    }
    if (typeof s.id !== 'string' || s.id.trim().length === 0) {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', `Stratum at index ${i} requires a non-empty id`, `strata[${i}].id`));
    } else if (stratumIds.has(s.id)) {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', `Duplicate stratum id "${s.id}"`, `strata[${i}].id`));
    } else {
      stratumIds.add(s.id);
    }

    const expectedDim = (VALID_STRATUM_DIMENSIONS as Readonly<Record<string, 0 | 1 | 2>>)[s.kind];
    if (expectedDim === undefined) {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', `Unsupported stratum kind "${String(s.kind)}"`, `strata[${i}].kind`));
    } else if (s.dimension !== expectedDim) {
      errors.push(
        makeDomainError(
          'INVALID_IMAGE_MODEL',
          `Stratum "${s.id}" of kind "${s.kind}" must have dimension ${expectedDim}, got ${String(s.dimension)}`,
          `strata[${i}].dimension`
        )
      );
    }

    if (NON_EMBEDDING_STRATUM_KINDS.has(s.kind)) {
      hasNonEmbeddingStratum = true;
    }

    if (s.preimageMultiplicity === 'FINITE_MULTIPLE') {
      if (s.preimageCount !== undefined && (!Number.isInteger(s.preimageCount) || s.preimageCount < 2)) {
        errors.push(
          makeDomainError(
            'INVALID_IMAGE_MODEL',
            `Stratum "${s.id}" with FINITE_MULTIPLE preimages must have integer preimageCount >= 2`,
            `strata[${i}].preimageCount`
          )
        );
      }
    }

    if (s.location3D !== undefined && !isFiniteVec3(s.location3D)) {
      errors.push(
        makeDomainError('NON_FINITE_INPUT', `Stratum "${s.id}" location3D must have finite coordinates`, `strata[${i}].location3D`)
      );
    }
  }

  const links = input.vertexLinks ?? [];
  let hasNonManifoldLink = false;
  for (let i = 0; i < links.length; i++) {
    const link = links[i];
    if (!link || typeof link !== 'object') {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', `VertexLink at index ${i} must be an object`, `vertexLinks[${i}]`));
      continue;
    }
    if (!stratumIds.has(link.stratumId)) {
      errors.push(
        makeDomainError(
          'INVALID_IMAGE_MODEL',
          `VertexLink references unknown stratumId "${link.stratumId}"`,
          `vertexLinks[${i}].stratumId`
        )
      );
    }
    if (!Number.isInteger(link.connectedComponents) || link.connectedComponents < 0) {
      errors.push(
        makeDomainError(
          'INVALID_IMAGE_MODEL',
          `VertexLink connectedComponents must be a non-negative integer`,
          `vertexLinks[${i}].connectedComponents`
        )
      );
    }
    if (
      (link.kind === 'DISCONNECTED_CYCLES_PINCH' && link.connectedComponents < 2) ||
      (link.kind === 'DISCONNECTED_CYCLES_PINCH' && link.isManifoldLink) ||
      (link.kind === 'BRANCHED_NON_MANIFOLD' && link.isManifoldLink)
    ) {
      errors.push(
        makeDomainError(
          'INVALID_TOPOLOGY_SPEC',
          `VertexLink "${link.stratumId}" has contradictory non-manifold link metadata`,
          `vertexLinks[${i}]`
        )
      );
    }
    if (!link.isManifoldLink) {
      hasNonManifoldLink = true;
    }
  }

  const fibers = input.preimageFibers ?? [];
  for (let i = 0; i < fibers.length; i++) {
    const fiber = fibers[i];
    if (!fiber || typeof fiber !== 'object') {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', `PreimageFiber at index ${i} must be an object`, `preimageFibers[${i}]`));
      continue;
    }
    if (!isFiniteVec3(fiber.imagePoint)) {
      errors.push(
        makeDomainError('NON_FINITE_INPUT', `PreimageFiber "${fiber.id}" imagePoint must be finite`, `preimageFibers[${i}].imagePoint`)
      );
    }
    for (const pt of fiber.samplePreimages) {
      if (!Number.isFinite(pt.u) || !Number.isFinite(pt.v)) {
        errors.push(
          makeDomainError('NON_FINITE_INPUT', `PreimageFiber "${fiber.id}" contains non-finite UV sample`, `preimageFibers[${i}].samplePreimages`)
        );
        break;
      }
    }
    if (fiber.stratumId !== undefined && !stratumIds.has(fiber.stratumId)) {
      errors.push(
        makeDomainError(
          'INVALID_IMAGE_MODEL',
          `PreimageFiber "${fiber.id}" references unknown stratumId "${fiber.stratumId}"`,
          `preimageFibers[${i}].stratumId`
        )
      );
    }
  }

  // Consistency between isManifold and strata/links
  if (input.isManifold === true && hasNonManifoldLink) {
    errors.push(
      makeDomainError(
        'INVALID_TOPOLOGY_SPEC',
        'ImageModel cannot declare isManifold=true while containing non-manifold vertex links',
        'isManifold'
      )
    );
  }

  const topo = input.imageTopology;
  if (!topo || typeof topo !== 'object') {
    errors.push(makeDomainError('INVALID_IMAGE_MODEL', 'imageTopology is required', 'imageTopology'));
  } else {
    if (topo.scope !== 'IMAGE_ONLY') {
      errors.push(
        makeDomainError('INVALID_TOPOLOGY_SPEC', 'imageTopology.scope must be "IMAGE_ONLY"', 'imageTopology.scope')
      );
    }

    if (input.isManifold !== null && topo.isManifold !== null && input.isManifold !== topo.isManifold) {
      errors.push(
        makeDomainError(
          'INVALID_TOPOLOGY_SPEC',
          `ImageModel.isManifold (${String(input.isManifold)}) contradicts imageTopology.isManifold (${String(topo.isManifold)})`,
          'imageTopology.isManifold'
        )
      );
    }

    // Anti-copy invariant: domain invariants CANNOT be copied into ImageModel unless
    // the map is a verified/proved manifold embedding with zero non-embedding strata!
    if (topo.source === 'INHERITED_PROVED_EMBEDDING') {
      const hasProvedOrCertifiedEvidence =
        topo.evidence &&
        (topo.evidence.tier === 'PROVED' || topo.evidence.tier === 'CERTIFIED');
      if (
        input.isManifold !== true ||
        hasNonEmbeddingStratum ||
        hasNonManifoldLink ||
        !hasProvedOrCertifiedEvidence
      ) {
        errors.push(
          makeDomainError(
            'INVALID_TOPOLOGY_SPEC',
            'DOMAIN_TO_IMAGE_COPY_FORBIDDEN: INHERITED_PROVED_EMBEDDING requires isManifold=true, zero singular/collapse/self-intersection strata, and PROVED or CERTIFIED evidence',
            'imageTopology.source'
          )
        );
      }
    }
  }

  if (errors.length > 0 || !topo) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['IMAGE_MODEL_VALIDATION_FAILED']),
    });
  }

  if (input.isManifold === false) {
    warnings.push('NON_MANIFOLD_SPATIAL_IMAGE');
  }
  if (topo.source === 'UNASSESSED') {
    warnings.push('IMAGE_TOPOLOGY_UNASSESSED');
  }

  const frozenModel: ImageModel = Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: input.id.trim(),
    domainId: input.domainId.trim(),
    mapId: input.mapId.trim(),
    mapVersion: input.mapVersion.trim(),
    ambientDimension: 3 as const,
    representationKind: input.representationKind,
    regularityProfile: input.regularityProfile,
    isManifold: input.isManifold,
    strata: Object.freeze(input.strata.map(freezeStratum)),
    vertexLinks: Object.freeze(links.map(freezeLink)),
    preimageFibers: Object.freeze(fibers.map(freezeFiber)),
    imageTopology: Object.freeze({ ...topo }),
    evidence: Object.freeze({ ...input.evidence }),
  });

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: frozenModel,
    errors: Object.freeze([]),
    warnings: Object.freeze(warnings),
    evidence: makeVerifiedContractEvidence(methodId, [
      'IMAGE_MODEL_SEPARATED_FROM_DOMAIN',
      'NON_MANIFOLD_STRATIFICATION_SUPPORTED',
    ]),
  });
}

export function validateImageModel(
  model: ImageModel | null | undefined
): ComputeResult<ImageModel> {
  if (!model || typeof model !== 'object') {
    return createImageModel(null);
  }
  return createImageModel(model);
}

/**
 * Declarative payload for computing ImageStateId ('mmg-img1:<64-hex>').
 * Anchored to a CanonicalStateId ('mmg1:...') plus image-level stratification data,
 * leaving CanonicalStateId itself completely unchanged.
 */
export interface ImageStatePayload {
  readonly schemaVersion?: typeof IMAGE_STATE_SCHEMA_VERSION;
  readonly canonicalStateId: CanonicalStateId | string;
  readonly imageId: string;
  readonly representationKind: ImageRepresentationKind;
  readonly regularityProfile: MapRegularityProfile;
  readonly isManifold: boolean | null;
  readonly topologySource: ImageTopologySource;
  readonly strata: readonly Pick<
    ImageStratum,
    'id' | 'kind' | 'dimension' | 'preimageMultiplicity' | 'preimageCount' | 'location3D' | 'sourceLocusId'
  >[];
}

export function serializeImageStatePayload(payload: ImageStatePayload): string {
  const sortedStrata = [...payload.strata]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => ({
      dimension: s.dimension,
      id: s.id,
      kind: s.kind,
      location3D: s.location3D,
      preimageCount: s.preimageCount,
      preimageMultiplicity: s.preimageMultiplicity,
      sourceLocusId: s.sourceLocusId,
    }));

  const declarative = {
    canonicalStateId: payload.canonicalStateId,
    imageId: payload.imageId,
    isManifold: payload.isManifold,
    regularityProfile: payload.regularityProfile,
    representationKind: payload.representationKind,
    schemaVersion: payload.schemaVersion ?? IMAGE_STATE_SCHEMA_VERSION,
    strata: sortedStrata,
    topologySource: payload.topologySource,
  };

  return JSON.stringify(canonicalizeValue(declarative));
}

export function computeImageStateId(payload: ImageStatePayload): ImageStateId {
  const canonicalJson = serializeImageStatePayload(payload);
  const digest = createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
  return `${IMAGE_STATE_SCHEMA_VERSION}:${digest}` as ImageStateId;
}

export function computeImageStateIdSafe(
  payload: ImageStatePayload | null | undefined
): ComputeResult<ImageStateId> {
  const methodId = 'contracts.computeImageStateIdSafe';
  const errors: DomainError[] = [];

  if (!payload || typeof payload !== 'object') {
    errors.push(makeDomainError('INVALID_IMAGE_MODEL', 'ImageStatePayload must be a non-null object'));
  } else {
    if (
      typeof payload.canonicalStateId !== 'string' ||
      !/^mmg1:[0-9a-f]{64}$/.test(payload.canonicalStateId)
    ) {
      errors.push(
        makeDomainError(
          'INVALID_IMAGE_MODEL',
          'canonicalStateId must match mmg1:<64-hex> format',
          'canonicalStateId'
        )
      );
    }
    if (typeof payload.imageId !== 'string' || payload.imageId.trim().length === 0) {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', 'imageId must be a non-empty string', 'imageId'));
    }
    if (!Array.isArray(payload.strata)) {
      errors.push(makeDomainError('INVALID_IMAGE_MODEL', 'strata must be an array', 'strata'));
    }
  }

  if (errors.length > 0 || !payload) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_IMAGE_STATE_PAYLOAD']),
    });
  }

  return Object.freeze({
    ok: true,
    status: 'OK',
    value: computeImageStateId(payload),
    errors: Object.freeze([]),
    warnings: Object.freeze([]),
    evidence: makeVerifiedContractEvidence(methodId, ['CANONICAL_SHA256_IMAGE_STATE_MMG_IMG1']),
  });
}
