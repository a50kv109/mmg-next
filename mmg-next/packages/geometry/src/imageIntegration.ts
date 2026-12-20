import {
  createImageModel,
  makeDomainError,
  makeNotEvaluatedEvidence,
  type ComputeResult,
  type DeclaredSingularityLocus,
  type DomainModel,
  type GeometryMap,
  type ImageModel,
  type ImageStratum,
  type MapRegularityProfile,
  type PreimageFiberDescriptor,
  type UVPoint,
  type ValidatedParams,
} from '@mmg-next/contracts';
import { createEvidenceRecord } from '@mmg-next/evidence';
import type {
  DeclaredLocusVerificationEntry,
  RegularityAnalysisReport,
} from './regularityEngine.js';

export interface BuildImageModelFromRegularityInput<
  P extends Record<string, unknown> = Record<string, unknown>,
> {
  readonly id: string;
  readonly domain: DomainModel;
  readonly map: GeometryMap<P>;
  readonly params: ValidatedParams<P>;
  readonly regularity: RegularityAnalysisReport;
}

function samplePreimagesForLocus(
  locus: DeclaredSingularityLocus,
  domain: DomainModel
): readonly UVPoint[] {
  const pd = domain.parameterDomain;
  const c = locus.parameterConstraint;
  const uMid = 0.5 * (pd.uMin + pd.uMax);
  const vMid = 0.5 * (pd.vMin + pd.vMax);

  switch (c.kind) {
    case 'ISOPARAM_CONSTANT':
      return c.axis === 'v'
        ? [
            { u: pd.uMin, v: c.value },
            { u: uMid, v: c.value },
          ]
        : [
            { u: c.value, v: pd.vMin },
            { u: c.value, v: vMid },
          ];
    case 'ISOPARAM_INTERVAL': {
      const mid = 0.5 * (c.range.lo + c.range.hi);
      return c.axis === 'v'
        ? [
            { u: pd.uMin, v: mid },
            { u: uMid, v: mid },
          ]
        : [
            { u: mid, v: pd.vMin },
            { u: mid, v: vMid },
          ];
    }
    case 'POINT':
      return [{ u: c.u, v: c.v }];
    case 'IMPLICIT_DESCRIPTION':
      return [];
  }
}

function classifyProfileFromRegularity(
  regularity: RegularityAnalysisReport,
  declaredLoci: readonly DeclaredSingularityLocus[]
): MapRegularityProfile {
  if (regularity.verdict === 'UNRESOLVED' || regularity.verdict === 'POTENTIALLY_SINGULAR_UNDECLARED') {
    return 'UNKNOWN';
  }
  if (
    regularity.verdict === 'SINGULARITY_CONFIRMED' ||
    regularity.verdict === 'DECLARED_SINGULARITY_LOCALIZED'
  ) {
    return 'SINGULAR_DEGENERACY_PRESENT';
  }
  if (regularity.verdict === 'CHART_DEGENERACY_ONLY_REGULAR_INTERIOR') {
    // Confirmed coordinate chart rank drop is distinct from a confirmed spatial image singularity,
    // and does NOT by itself prove image smoothness or global injectivity. Stay conservative
    // unless a self-intersection locus is declared.
    const hasSelfIntersection = declaredLoci.some(
      (l) => l.expectedRegularity === 'REGULAR_IMMERSION_MULTIPLE_PREIMAGE'
    );
    return hasSelfIntersection ? 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION' : 'UNKNOWN';
  }
  // CERTIFIED_REGULAR_ON_DOMAIN or CERTIFIED_REGULAR_ON_SUBDOMAIN:
  // Map is a regular immersion on the inspected region; still distinguish immersion vs embedding!
  const hasSelfIntersection = declaredLoci.some(
    (l) => l.expectedRegularity === 'REGULAR_IMMERSION_MULTIPLE_PREIMAGE'
  );
  if (hasSelfIntersection) {
    return 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION';
  }
  return 'UNKNOWN';
}

/**
 * Projects a RegularityAnalysisReport into a P0 @mmg-next/contracts ImageModel while strictly
 * respecting the five conceptual distinctions of M3 §7:
 *
 * 1. Confirmed Jacobian singularity (SINGULAR_JACOBIAN_ZERO) != declared coordinate chart rank-drop pole (CHART_SINGULARITY_SMOOTH_IMAGE).
 *    Chart poles (e.g. Sphere v=0, pi) are never automatically emitted as spatial image singularities,
 *    nor are they labelled smooth unless independently verified (`IMAGE_SMOOTHNESS_VERIFIED`).
 * 2. Collapse of a parametric set (e.g. circle -> point) is represented with CONTINUUM_COLLAPSE preimage multiplicity.
 * 3. Regular immersion self-intersection (e.g. Klein bottle) keeps Jacobian regularity distinct from injectivity.
 * 4. Differential regularity alone NEVER sets imageTopology.source = 'INHERITED_PROVED_EMBEDDING'
 *    and NEVER sets isManifold = true or false without topological link / intersection analysis.
 * 5. Claim scope is inherited directly from regularity.evidence without any upward escalation.
 */
export function buildImageModelFromRegularityAnalysis<P extends Record<string, unknown>>(
  input: BuildImageModelFromRegularityInput<P> | null | undefined
): ComputeResult<ImageModel> {
  const methodId = 'geometry.buildImageModelFromRegularityAnalysis';

  if (!input || typeof input !== 'object') {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze([
        makeDomainError('INVALID_IMAGE_MODEL', 'BuildImageModelFromRegularityInput must be a non-null object'),
      ]),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_REGULARITY_IMAGE_INPUT']),
    });
  }

  const { id, domain, map, params, regularity } = input;
  const declaredLoci = map.getDeclaredSingularities?.(params) ?? [];
  const locusById = new Map(declaredLoci.map((l) => [l.id, l]));
  const verifById = new Map<string, DeclaredLocusVerificationEntry>(
    regularity.declaredLocusVerifications.map((v) => [v.locusId, v])
  );

  const chartPoleEntries = regularity.declaredLocusVerifications.filter(
    (v) => v.status === 'CHART_RANK_DROP_CONFIRMED'
  );
  const chartPoleCount = chartPoleEntries.length;
  const verifiedSmoothChartPoleCount = chartPoleEntries.filter(
    (v) => v.imageSmoothnessStatus === 'IMAGE_SMOOTHNESS_VERIFIED'
  ).length;
  const unverifiedSmoothChartPoleCount = chartPoleCount - verifiedSmoothChartPoleCount;

  const strata: ImageStratum[] = [
    {
      id: `${map.id}::regular-2d-sheet`,
      kind: 'REGULAR_2D_PATCH',
      dimension: 2,
      preimageMultiplicity: 'UNKNOWN',
      description:
        chartPoleCount > 0
          ? unverifiedSmoothChartPoleCount === 0
            ? `Regular 2D sheet on ${regularity.counts.certifiedRegular} certified interval block(s); ${chartPoleCount} coordinate chart pole(s) with confirmed Jacobian rank drop and independently verified smooth spatial image`
            : `Regular 2D sheet on ${regularity.counts.certifiedRegular} certified interval block(s); ${chartPoleCount} coordinate chart pole(s) with confirmed Jacobian rank drop (${verifiedSmoothChartPoleCount} independently verified smooth, ${unverifiedSmoothChartPoleCount} with unverified spatial image smoothness — not certified smooth and not confirmed as image singularities)`
          : `Regular 2D sheet on ${regularity.counts.certifiedRegular}/${regularity.counts.total} certified interval block(s) (coverage=${regularity.coverage})`,
    },
  ];

  const preimageFibers: PreimageFiberDescriptor[] = [];

  for (const verif of regularity.declaredLocusVerifications) {
    const locus = locusById.get(verif.locusId);
    if (!locus) continue;

    // 1. Refuted loci are NOT singularities -> omit from singular strata
    if (verif.status === 'REFUTED_REGULAR') {
      continue;
    }

    // 2. Declared coordinate chart rank-drop poles (e.g. Sphere poles):
    //    Not emitted as confirmed spatial image singularities; image smoothness status is
    //    reported separately via regularity verification and ImageModel limitations.
    if (locus.expectedRegularity === 'CHART_SINGULARITY_SMOOTH_IMAGE') {
      continue;
    }

    // 3. Regular immersion self-intersection locus (e.g. Klein bottle): distinct from Jacobian singularity
    if (locus.expectedRegularity === 'REGULAR_IMMERSION_MULTIPLE_PREIMAGE') {
      strata.push({
        id: `${map.id}::locus::${locus.id}`,
        kind: 'SELF_INTERSECTION_CURVE_1D',
        dimension: 1,
        preimageMultiplicity: 'FINITE_MULTIPLE',
        sourceLocusId: locus.id,
        description: `Declared regular immersion self-intersection locus "${locus.id}" (Jacobian verification status: ${verif.status}; self-intersection multiplicity not certified by M3 regularity alone)`,
      });
      continue;
    }

    // 4. Genuine Jacobian singularity / collapse locus (confirmed or tightly localized tangential)
    if (
      verif.status === 'CONFIRMED_SINGULAR_CERTIFIED' ||
      verif.status === 'CONSISTENT_NONTRANSVERSE_UNPROVED'
    ) {
      const isCollapse =
        locus.kind === 'INTERIOR_ISOPARAM_V_COLLAPSE' ||
        locus.kind === 'INTERIOR_ISOPARAM_U_COLLAPSE' ||
        locus.kind === 'BOUNDARY_POLE_COLLAPSE';

      const stratumId = `${map.id}::locus::${locus.id}`;
      const stratumKind = isCollapse
        ? ('COLLAPSE_POINT_0D' as const)
        : locus.kind === 'FOLD_CURVE'
          ? ('FOLD_CURVE_1D' as const)
          : ('SINGULAR_POINT_0D' as const);

      const stratumBase: {
        id: string;
        kind: 'COLLAPSE_POINT_0D' | 'FOLD_CURVE_1D' | 'SINGULAR_POINT_0D';
        dimension: 0 | 1;
        preimageMultiplicity: 'CONTINUUM_COLLAPSE' | 'UNKNOWN';
        location3D?: { readonly x: number; readonly y: number; readonly z: number };
        sourceLocusId: string;
        description: string;
      } = {
        id: stratumId,
        kind: stratumKind,
        dimension: stratumKind === 'FOLD_CURVE_1D' ? 1 : 0,
        preimageMultiplicity: isCollapse ? 'CONTINUUM_COLLAPSE' : 'UNKNOWN',
        sourceLocusId: locus.id,
        description: `Parametric singularity locus "${locus.id}" (${verif.status}, method=${verif.proofMethod}): ${locus.description}`,
      };

      if (locus.collapsesToImagePoint !== undefined) {
        stratumBase.location3D = locus.collapsesToImagePoint;
      }
      strata.push(stratumBase);

      if (isCollapse && locus.collapsesToImagePoint !== undefined) {
        preimageFibers.push({
          id: `${stratumId}::fiber`,
          imagePoint: locus.collapsesToImagePoint,
          fiberKind: 'ONE_DIMENSIONAL_CIRCLE',
          samplePreimages: samplePreimagesForLocus(locus, domain),
          stratumId,
        });
      }
    }
  }

  // Undeclared confirmed singularities also enter as SINGULAR_POINT_0D strata so they cannot be hidden
  let undeclaredIdx = 0;
  for (const disc of regularity.discrepancies) {
    if (disc.kind === 'UNDECLARED_CONFIRMED_SINGULARITY') {
      strata.push({
        id: `${map.id}::undeclared-singular-${undeclaredIdx++}`,
        kind: 'SINGULAR_POINT_0D',
        dimension: 0,
        preimageMultiplicity: 'UNKNOWN',
        description: disc.message,
      });
    }
  }

  const unassessedTopoEv = createEvidenceRecord({
    tier: 'NOT_EVALUATED',
    methodId: `${methodId}.topologyUnassessed`,
    independenceLevel: 'SELF_CONSISTENCY',
    claimScope: regularity.evidence.claimScope ?? 'FINITE_MESH_COMPLEX',
    limitations: [
      'DIFFERENTIAL_REGULARITY_DOES_NOT_COMPUTE_IMAGE_HOMOLOGY_OR_GLOBAL_MANIFOLDNESS',
      ...(chartPoleCount > 0 ? ['CHART_POLE_DEGENERACY_DISTINGUISHED_FROM_IMAGE_SINGULARITY'] : []),
      ...(unverifiedSmoothChartPoleCount > 0 ? ['IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'] : []),
    ],
  });

  // Note: M3 regularity analysis alone leaves isManifold = null (differential Jacobian rank
  // does not prove absence of global self-intersections, nor does a coordinate pole break manifoldness).
  const regularityProfile = classifyProfileFromRegularity(regularity, declaredLoci);

  // Preserve verifById lookup usage cleanly for auditability
  const verifiedCount = verifById.size;
  const extraWarnings: string[] = [];
  if (verifiedCount !== declaredLoci.length) {
    extraWarnings.push('LOCUS_VERIFICATION_COUNT_MISMATCH');
  }

  const imageRes = createImageModel({
    id,
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    representationKind: 'DECLARATIVE_STRATIFICATION',
    regularityProfile,
    isManifold: null,
    strata,
    vertexLinks: [],
    preimageFibers,
    imageTopology: {
      scope: 'IMAGE_ONLY',
      source: 'UNASSESSED',
      isManifold: null,
      components: null,
      eulerCharacteristic: null,
      betti0: null,
      betti1Rational: null,
      betti2Rational: null,
      betti1Mod2: null,
      betti2Mod2: null,
      evidence: unassessedTopoEv,
    },
    evidence: regularity.evidence,
  });

  if (!imageRes.ok || !imageRes.value) {
    return imageRes;
  }

  return Object.freeze({
    ok: true,
    status: imageRes.status,
    value: imageRes.value,
    errors: imageRes.errors,
    warnings: Object.freeze([...new Set([...imageRes.warnings, ...extraWarnings])]),
    evidence: regularity.evidence,
  });
}
