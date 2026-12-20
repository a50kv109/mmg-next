import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTRACT_VERSION,
  createValidatedParams,
  makeVerifiedContractEvidence,
  type GeometryMap,
  type RegisteredTheoremId,
  type ValidatedParams,
} from '@mmg-next/contracts';
import { requireScope } from '@mmg-next/evidence';
import {
  addDual2,
  constDual2,
  cosDual2,
  makeVec3Dual2Result,
  mulDual2,
  sinDual2,
} from '@mmg-next/numerics';
import { readFileSync } from 'node:fs';
import {
  createEvidenceRecord,
  createFrozenTheoremRegistry,
  requestPromotion,
  type TheoremRegistry,
} from '@mmg-next/evidence';
import {
  analyzeMapRegularity,
  bracketSpindleRootInFirstHalf,
  bracketSpindleRootInSecondHalf,
  buildImageModelFromRegularityAnalysis,
  computeImageSmoothnessClaimDigest,
  createKleinFigure8DomainModel,
  createKleinFigure8GeometryMap,
  createSphereDomainModel,
  createSphereGeometryMap,
  createTorusDomainModel,
  createTorusFamilyGeometryMap,
  evaluateIntervalDifferentialMetrics,
  evaluatePointDifferentialMetrics,
  makeCustomFalseLocus,
  normalizeLegacyLocusVerificationStatus,
  type ImageSmoothnessClaimBinding,
  type IndependentImageSmoothnessProof,
  type RegularityAnalysisReport,
  type TorusFamilyParams,
} from './index.js';

function totalBlocksArea(report: RegularityAnalysisReport): number {
  let area = 0;
  for (const b of report.blocks) {
    area += (b.box.u.hi - b.box.u.lo) * (b.box.v.hi - b.box.v.lo);
  }
  return area;
}

// ---------------------------------------------------------------------------
// 1. Differential Metrics, Singular Values, Conditioning & Dual2 vs IntervalDual1
// ---------------------------------------------------------------------------

test('Differential metrics compute exact certified J, g=J^T J, det(g), singular values, conditioning, and never over-certify Dual2', () => {
  const map = createTorusFamilyGeometryMap();
  const params = map.validateParams({ R: 2, r: 0.5 }).value!;

  // Certified IntervalDual1 point evaluation at (u = 0.7, v = pi/3)
  // Exact values: rho = 2 + 0.5*0.5 = 2.25 => E = 5.0625, F = 0, G = 0.25, det(g) = 1.265625
  // sigma1 = 2.25, sigma2 = 0.5, sin(angle) = 1, kappa_2(J) = 4.5
  const ptRes = evaluatePointDifferentialMetrics(map, params, { u: 0.7, v: Math.PI / 3 });
  assert.equal(ptRes.ok, true);
  assert.ok(ptRes.value);
  assert.equal(ptRes.value.source, 'INTERVAL_DUAL1_CERTIFIED');
  assert.equal(ptRes.evidence.tier, 'CERTIFIED');
  assert.equal(ptRes.evidence.claimScope, 'POINT_VALUE');
  assert.equal(ptRes.value.isCertifiedRank2, true);
  assert.deepEqual(ptRes.value.rankBounds, { min: 2, max: 2 });
  assert.equal(ptRes.value.isIllConditioned, false);
  assert.ok(Math.abs(ptRes.value.E - 5.0625) < 1e-13);
  assert.ok(Math.abs(ptRes.value.F) < 1e-13);
  assert.ok(Math.abs(ptRes.value.G - 0.25) < 1e-13);
  assert.ok(Math.abs(ptRes.value.detG - 1.265625) < 1e-13);
  assert.ok(Math.abs(ptRes.value.sigma1 - 2.25) < 1e-13);
  assert.ok(Math.abs(ptRes.value.sigma2 - 0.5) < 1e-13);
  assert.ok(Math.abs(ptRes.value.sinAngle - 1) < 1e-13);
  assert.ok(Math.abs(ptRes.value.jacobianConditionNumber - 4.5) < 1e-12);

  // Conditioning check: Sphere near North Pole (v = 1e-8) has rank=2 mathematically,
  // yet kappa_2(J) ~ 1e8 >> 1e6 -> MUST flag isIllConditioned = true!
  const sphereMap = createSphereGeometryMap();
  const sphereParams = sphereMap.validateParams({ R: 2 }).value!;
  const nearPole = evaluatePointDifferentialMetrics(sphereMap, sphereParams, { u: 0.5, v: 1e-8 });
  assert.equal(nearPole.ok, true);
  assert.ok(nearPole.value);
  assert.equal(nearPole.value.isCertifiedRank2, true);
  assert.equal(nearPole.value.isIllConditioned, true);
  assert.equal(nearPole.status, 'DEGRADED_CONDITIONING');
  assert.ok(nearPole.warnings.includes('ILL_CONDITIONED_METRIC'));

  // Dual2-only map (no evaluateIntervalDual1): MUST stay VERIFIED_NUM, NEVER CERTIFIED,
  // and analyzeMapRegularity must reject certified interval analysis cleanly without throwing.
  const dual2OnlyMap: GeometryMap<TorusFamilyParams> = Object.freeze({
    contractVersion: CONTRACT_VERSION,
    id: 'torus-dual2-only',
    version: '1.0.0',
    domainDimension: 2 as const,
    ambientDimension: 3 as const,
    parameterSchema: map.parameterSchema,
    validateParams(p: TorusFamilyParams) {
      return Object.freeze({
        ok: true,
        status: 'OK' as const,
        value: createValidatedParams('torus-dual2-only', '1.0.0', p),
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence('test.dual2Only', ['OK']),
      });
    },
    getCharacteristicScales: map.getCharacteristicScales,
    evaluatePosition: (u: number, v: number, p: ValidatedParams<TorusFamilyParams>) => {
      const { R, r } = p.raw;
      const rho = R + r * Math.cos(v);
      return Object.freeze({
        ok: true,
        status: 'OK' as const,
        value: Object.freeze({ x: rho * Math.cos(u), y: rho * Math.sin(u), z: r * Math.sin(v) }),
        errors: Object.freeze([]),
        warnings: Object.freeze([]),
        evidence: makeVerifiedContractEvidence('test.dual2Only.pos', ['F64']),
      });
    },
    evaluateDual2(u: ReturnType<typeof constDual2>, v: ReturnType<typeof constDual2>, p: ValidatedParams<TorusFamilyParams>) {
      const R = constDual2(p.raw.R);
      const r = constDual2(p.raw.r);
      const rho = addDual2(R, mulDual2(r, cosDual2(v)));
      return makeVec3Dual2Result(mulDual2(rho, cosDual2(u)), mulDual2(rho, sinDual2(u)), mulDual2(r, sinDual2(v)));
    },
  });

  const d2Params: ValidatedParams<TorusFamilyParams> = dual2OnlyMap.validateParams({ R: 2, r: 0.5 }).value!;
  const d2Pt = evaluatePointDifferentialMetrics(dual2OnlyMap, d2Params, { u: 0.7, v: Math.PI / 3 });
  assert.equal(d2Pt.ok, true);
  assert.ok(d2Pt.value);
  assert.equal(d2Pt.value.source, 'DUAL2_FLOAT64');
  assert.equal(d2Pt.value.isCertifiedRank2, false);
  assert.equal(d2Pt.evidence.tier, 'VERIFIED_NUM');

  const d2Box = evaluateIntervalDifferentialMetrics(dual2OnlyMap, d2Params, {
    u: { lo: 0, hi: 0.1 },
    v: { lo: 0, hi: 0.1 },
  });
  assert.equal(d2Box.ok, false);
  assert.equal(d2Box.evidence.tier, 'NOT_EVALUATED');
});

// ---------------------------------------------------------------------------
// 2. Control Model 1: Sphere S^2 — regular away from poles, unverified pole smoothness
// ---------------------------------------------------------------------------

test('Control Model 1 (Sphere S^2): regular away from poles, poles confirmed as chart rank drop with IMAGE_SMOOTHNESS_UNVERIFIED', () => {
  const domain = createSphereDomainModel('sphere-s2::domain', true);
  const map = createSphereGeometryMap({ encloseExactPi: true });
  const params = map.validateParams({ R: 2 }).value!;

  // Part A: Strict interior subdomain away from poles [0, 2pi] x [0.05, pi - 0.05]
  const subRes = analyzeMapRegularity(domain, map, params, {
    subdomain: { u: { lo: 0, hi: 2 * Math.PI }, v: { lo: 0.05, hi: Math.PI - 0.05 } },
  });
  assert.equal(subRes.ok, true);
  assert.ok(subRes.value);
  assert.equal(subRes.value.verdict, 'CERTIFIED_REGULAR_ON_SUBDOMAIN');
  assert.equal(subRes.value.coverage, 'PARTIAL_SUBDOMAIN');
  assert.equal(subRes.value.counts.unresolved, 0);
  assert.equal(subRes.value.counts.declaredSingular, 0);
  assert.equal(subRes.value.counts.potentiallySingular, 0);
  assert.equal(subRes.value.counts.certifiedRegular, subRes.value.counts.total);
  assert.equal(subRes.value.evidence.tier, 'CERTIFIED');
  // Scope integrity: subdomain MUST NOT escalate to COMPACT_DOMAIN!
  assert.equal(subRes.value.evidence.claimScope, 'FINITE_MESH_COMPLEX');
  assert.equal(requireScope(subRes.value.evidence, 'COMPACT_DOMAIN').allowed, false);

  // Part B: Full Sphere domain [0, 2pi] x [0, nextUp(pi)]
  const fullRes = analyzeMapRegularity(domain, map, params, { minBoxWidth: 1e-3 });
  assert.equal(fullRes.ok, true);
  assert.ok(fullRes.value);
  const rep = fullRes.value;

  assert.equal(rep.coverage, 'FULL_DOMAIN');
  assert.equal(rep.counts.unresolved, 0);
  assert.equal(rep.counts.potentiallySingular, 0);
  assert.ok(rep.counts.declaredSingular > 0);
  assert.ok(rep.counts.certifiedRegular > 0);
  assert.equal(rep.complementCertifiedRegular, true);
  assert.equal(rep.verdict, 'CHART_DEGENERACY_ONLY_REGULAR_INTERIOR');
  assert.equal(rep.discrepancies.length, 0);
  assert.equal(rep.evidence.tier, 'CERTIFIED');
  assert.equal(rep.evidence.claimScope, 'COMPACT_DOMAIN');

  // Both poles verified as chart rank drop with explicit IMAGE_SMOOTHNESS_UNVERIFIED status and machine-readable Evidence limitation
  const north = rep.declaredLocusVerifications.find((v) => v.locusId === 'sphere-north-pole-v0');
  const south = rep.declaredLocusVerifications.find((v) => v.locusId === 'sphere-south-pole-vpi');
  assert.ok(north && south);
  assert.equal(north.status, 'CHART_RANK_DROP_CONFIRMED');
  assert.equal(north.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_UNVERIFIED');
  assert.equal(north.proofMethod, 'EXACT_CERTIFIED_ZERO');
  assert.equal(south.status, 'CHART_RANK_DROP_CONFIRMED');
  assert.equal(south.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_UNVERIFIED');
  assert.equal(south.proofMethod, 'CERTIFIED_IVT_TANGENT_SIGN_CHANGE');
  assert.ok(rep.evidence.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'));

  // Gap-free partition area conservation
  const expectedArea = (domain.parameterDomain.uMax - domain.parameterDomain.uMin) *
    (domain.parameterDomain.vMax - domain.parameterDomain.vMin);
  assert.ok(Math.abs(totalBlocksArea(rep) - expectedArea) < 1e-11);

  // ImageModel projection: Sphere poles MUST NOT be emitted as spatial image singularities!
  const imgRes = buildImageModelFromRegularityAnalysis({
    id: 'sphere-s2::image',
    domain,
    map,
    params,
    regularity: rep,
  });
  assert.equal(imgRes.ok, true);
  assert.ok(imgRes.value);
  assert.equal(imgRes.value.isManifold, null);
  assert.equal(imgRes.value.imageTopology.source, 'UNASSESSED');
  assert.equal(
    imgRes.value.strata.some((s) => s.kind === 'SINGULAR_POINT_0D' || s.kind === 'COLLAPSE_POINT_0D'),
    false,
    'Declared coordinate chart rank-drop poles on Sphere must NOT be automatically emitted as spatial image singularities'
  );
  const regularSheet = imgRes.value.strata.find((s) => s.kind === 'REGULAR_2D_PATCH');
  assert.ok(regularSheet);
  assert.ok(
    regularSheet.description.includes('unverified spatial image smoothness'),
    'ImageModel regular-sheet description must state when spatial image smoothness is unverified'
  );
  assert.ok(
    imgRes.value.imageTopology.evidence.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'),
    'ImageModel topology evidence must record IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'
  );
});

// ---------------------------------------------------------------------------
// 3. Control Model 2: Ring Torus (R > r > 0) — globally certified regular
// ---------------------------------------------------------------------------

test('Control Model 2 (Ring Torus R=2, r=0.5): 100% CERTIFIED_REGULAR across full compact domain [0, 2pi]^2', () => {
  const domain = createTorusDomainModel('ring-torus::domain');
  const map = createTorusFamilyGeometryMap();
  const params = map.validateParams({ R: 2, r: 0.5 }).value!;

  const res = analyzeMapRegularity(domain, map, params);
  assert.equal(res.ok, true);
  assert.equal(res.status, 'OK');
  assert.ok(res.value);
  const rep = res.value;

  assert.equal(rep.coverage, 'FULL_DOMAIN');
  assert.equal(rep.verdict, 'CERTIFIED_REGULAR_ON_DOMAIN');
  assert.equal(rep.counts.unresolved, 0);
  assert.equal(rep.counts.declaredSingular, 0);
  assert.equal(rep.counts.potentiallySingular, 0);
  assert.equal(rep.counts.certifiedRegular, rep.counts.total);
  assert.equal(rep.discrepancies.length, 0);
  assert.ok(rep.minCertifiedDetG !== null && rep.minCertifiedDetG > 0);
  assert.ok(rep.minCertifiedSigma2 !== null && rep.minCertifiedSigma2 > 0);
  assert.equal(rep.evidence.tier, 'CERTIFIED');
  assert.equal(rep.evidence.claimScope, 'COMPACT_DOMAIN');

  // Finer 16x16 grid strictly tightens certified lower bound toward analytical min (1.5*0.5)^2 = 0.5625
  const fineRes = analyzeMapRegularity(domain, map, params, { initialGridU: 16, initialGridV: 16 });
  assert.equal(fineRes.ok, true);
  assert.ok(fineRes.value && fineRes.value.minCertifiedDetG !== null);
  assert.ok(fineRes.value.minCertifiedDetG > rep.minCertifiedDetG);
  assert.ok(fineRes.value.minCertifiedDetG > 0.15);

  // Scope gate: meets COMPACT_DOMAIN, does NOT meet GLOBAL_PARAMETER_FAMILY
  assert.equal(requireScope(rep.evidence, 'COMPACT_DOMAIN').allowed, true);
  assert.equal(requireScope(rep.evidence, 'GLOBAL_PARAMETER_FAMILY').allowed, false);
});

// ---------------------------------------------------------------------------
// 4. Control Model 3: Horn Torus (R = r = 1) — honest tangential locus at v = pi
// ---------------------------------------------------------------------------

test('Control Model 3 (Horn Torus R=1, r=1): localizes v=pi collapse cleanly without faking IVT proof on double zero', () => {
  const domain = createTorusDomainModel('horn-torus::domain');
  const map = createTorusFamilyGeometryMap();
  const params = map.validateParams({ R: 1, r: 1 }).value!;

  const res = analyzeMapRegularity(domain, map, params, { minBoxWidth: 1e-3 });
  assert.equal(res.ok, true);
  assert.equal(res.status, 'SINGULAR_OR_DEGENERATE');
  assert.ok(res.value);
  const rep = res.value;

  assert.equal(rep.counts.unresolved, 0);
  assert.equal(rep.counts.potentiallySingular, 0);
  assert.ok(rep.counts.declaredSingular > 0);
  assert.ok(rep.counts.certifiedRegular > 0);
  assert.equal(rep.complementCertifiedRegular, true);
  assert.equal(rep.verdict, 'DECLARED_SINGULARITY_LOCALIZED');
  assert.equal(rep.discrepancies.length, 0);

  // Every declared-singular box must tightly bracket v = pi
  for (const blk of rep.blocks) {
    if (blk.classification === 'DECLARED_SINGULAR') {
      assert.ok(blk.box.v.lo <= Math.PI + 1e-12 && blk.box.v.hi >= Math.PI - 1e-12);
      assert.ok(blk.box.v.hi - blk.box.v.lo <= 1e-3 + 1e-12);
    }
  }

  // Honest non-transverse status: 1 + cos(v) >= 0 has no sign change, so IVT proof is NOT faked!
  const pinch = rep.declaredLocusVerifications.find((v) => v.locusId === 'horn-pinch-v-pi');
  assert.ok(pinch);
  assert.equal(pinch.status, 'CONSISTENT_NONTRANSVERSE_UNPROVED');
  assert.equal(pinch.proofMethod, 'TANGENTIAL_ENCLOSURE_ONLY');

  // ImageModel projection records COLLAPSE_POINT_0D at origin with circle fiber & UNASSESSED topology
  const imgRes = buildImageModelFromRegularityAnalysis({
    id: 'horn-torus::image',
    domain,
    map,
    params,
    regularity: rep,
  });
  assert.equal(imgRes.ok, true);
  assert.ok(imgRes.value);
  assert.equal(imgRes.value.regularityProfile, 'SINGULAR_DEGENERACY_PRESENT');
  assert.equal(imgRes.value.isManifold, null);
  assert.equal(imgRes.value.imageTopology.source, 'UNASSESSED');
  const collapseStratum = imgRes.value.strata.find((s) => s.kind === 'COLLAPSE_POINT_0D');
  assert.ok(collapseStratum);
  assert.deepEqual(collapseStratum.location3D, { x: 0, y: 0, z: 0 });
  assert.equal(imgRes.value.preimageFibers.length, 1);
  assert.equal(imgRes.value.preimageFibers[0]?.fiberKind, 'ONE_DIMENSIONAL_CIRCLE');
});

// ---------------------------------------------------------------------------
// 5. Control Model 4: Spindle Torus (R < r) — grid-aligned AND non-grid-aligned!
// ---------------------------------------------------------------------------

test('Control Model 4 (Spindle Torus R < r): confirms both R+r*cos(v)=0 loci on grid-aligned (1,2) and irrational non-grid-aligned (1,3) & (0.7,2.3)', () => {
  const domain = createTorusDomainModel('spindle-torus::domain');
  const cases = [
    { label: 'grid-aligned R=1, r=2 (2pi/3, 4pi/3)', R: 1, r: 2, useConst: true },
    { label: 'irrational non-grid R=1, r=3 (arccos(-1/3))', R: 1, r: 3, useConst: false },
    { label: 'irrational non-grid R=0.7, r=2.3 (arccos(-7/23))', R: 0.7, r: 2.3, useConst: false },
  ];

  for (const c of cases) {
    const map = createTorusFamilyGeometryMap({ useConstantSpindleConstraint: c.useConst });
    const params = map.validateParams({ R: c.R, r: c.r }).value!;
    const v1Exact = Math.acos(-c.R / c.r);
    const v2Exact = 2 * Math.PI - v1Exact;

    // Verify certified brackets strictly enclose exact irrational roots
    const b1 = bracketSpindleRootInFirstHalf(c.R, c.r);
    const b2 = bracketSpindleRootInSecondHalf(c.R, c.r);
    assert.ok(b1.lo <= v1Exact && v1Exact <= b1.hi, `${c.label}: v1 not bracketed`);
    assert.ok(b2.lo <= v2Exact && v2Exact <= b2.hi, `${c.label}: v2 not bracketed`);
    assert.ok(b1.hi - b1.lo < 1e-12, `${c.label}: v1 bracket too wide`);
    assert.ok(b2.hi - b2.lo < 1e-12, `${c.label}: v2 bracket too wide`);

    const res = analyzeMapRegularity(domain, map, params, { minBoxWidth: 1e-3 });
    assert.equal(res.ok, true, c.label);
    assert.ok(res.value, c.label);
    const rep = res.value;

    assert.equal(rep.counts.unresolved, 0, `${c.label}: expected 0 unresolved`);
    assert.equal(rep.counts.potentiallySingular, 0, `${c.label}: expected 0 undeclared potential`);
    assert.ok(rep.counts.declaredSingular > 0, `${c.label}: expected declared singular boxes`);
    assert.ok(rep.counts.certifiedRegular > 0, `${c.label}: expected certified regular complement`);
    assert.equal(rep.complementCertifiedRegular, true, c.label);
    assert.equal(rep.verdict, 'SINGULARITY_CONFIRMED', c.label);
    assert.equal(rep.discrepancies.length, 0, `${c.label}: unexpected discrepancies`);
    assert.equal(rep.evidence.tier, 'CERTIFIED', c.label);
    assert.equal(rep.evidence.claimScope, 'COMPACT_DOMAIN', c.label);

    const north = rep.declaredLocusVerifications.find((v) => v.locusId === 'spindle-pinch-v1-north');
    const south = rep.declaredLocusVerifications.find((v) => v.locusId === 'spindle-pinch-v2-south');
    assert.ok(north && south, c.label);
    assert.equal(north.status, 'CONFIRMED_SINGULAR_CERTIFIED', c.label);
    assert.equal(north.proofMethod, 'CERTIFIED_IVT_TANGENT_SIGN_CHANGE', c.label);
    assert.equal(south.status, 'CONFIRMED_SINGULAR_CERTIFIED', c.label);
    assert.equal(south.proofMethod, 'CERTIFIED_IVT_TANGENT_SIGN_CHANGE', c.label);

    // Every declared-singular box must lie within minBoxWidth of v1 or v2
    for (const blk of rep.blocks) {
      if (blk.classification === 'DECLARED_SINGULAR') {
        const nearV1 = blk.box.v.lo - 1e-9 <= v1Exact && v1Exact <= blk.box.v.hi + 1e-9;
        const nearV2 = blk.box.v.lo - 1e-9 <= v2Exact && v2Exact <= blk.box.v.hi + 1e-9;
        assert.ok(nearV1 || nearV2, `${c.label}: singular box not bracketing v1 or v2`);
        assert.ok(blk.box.v.hi - blk.box.v.lo <= 1e-3 + 1e-12);
      }
    }

    // Gap-free area conservation across full [0, 2pi]^2
    const fullArea = 4 * Math.PI * Math.PI;
    assert.ok(Math.abs(totalBlocksArea(rep) - fullArea) < 1e-10, `${c.label}: partition area mismatch`);

    // ImageModel projection has 2 COLLAPSE_POINT_0D strata at P+ and P-
    const imgRes = buildImageModelFromRegularityAnalysis({
      id: `spindle-${c.R}-${c.r}::image`,
      domain,
      map,
      params,
      regularity: rep,
    });
    assert.equal(imgRes.ok, true, c.label);
    assert.ok(imgRes.value, c.label);
    const collapses = imgRes.value.strata.filter((s) => s.kind === 'COLLAPSE_POINT_0D');
    assert.equal(collapses.length, 2, c.label);
    assert.equal(imgRes.value.preimageFibers.length, 2, c.label);
  }
});

// ---------------------------------------------------------------------------
// 6. Discrepancy Detection: Refuted False Loci & Undeclared Real Singularities
// ---------------------------------------------------------------------------

test('Independent locus verifier refutes false declared singularities and detects omitted real singularities', () => {
  const domain = createTorusDomainModel('discrepancy-torus::domain');

  // Case A: Ring Torus falsely declares a singularity at v = pi/2 -> REFUTED_REGULAR!
  const fakeLocus = makeCustomFalseLocus(
    'false-singularity-v-half-pi',
    'v',
    Math.PI / 2,
    'Deliberately false singularity declaration on regular Ring Torus'
  );
  const ringWithFake = createTorusFamilyGeometryMap({ extraDeclaredLoci: [fakeLocus] });
  const ringParams = ringWithFake.validateParams({ R: 2, r: 0.5 }).value!;
  const fakeRes = analyzeMapRegularity(domain, ringWithFake, ringParams);
  assert.equal(fakeRes.ok, true);
  assert.ok(fakeRes.value);
  assert.equal(fakeRes.value.verdict, 'CERTIFIED_REGULAR_ON_DOMAIN');
  const fakeCheck = fakeRes.value.declaredLocusVerifications.find(
    (v) => v.locusId === 'false-singularity-v-half-pi'
  );
  assert.ok(fakeCheck);
  assert.equal(fakeCheck.status, 'REFUTED_REGULAR');
  assert.equal(fakeCheck.proofMethod, 'INTERVAL_EXCLUSION_REGULAR');
  assert.ok(
    fakeRes.value.discrepancies.some(
      (d) =>
        d.kind === 'DECLARED_SINGULARITY_REFUTED_REGULAR' &&
        d.locusId === 'false-singularity-v-half-pi'
    )
  );

  // Case B: Spindle Torus (R=1, r=3) OMITS its declared singularities -> detected & IVT-confirmed as undeclared!
  const silentSpindle = createTorusFamilyGeometryMap({ omitDeclaredSingularities: true });
  const spindleParams = silentSpindle.validateParams({ R: 1, r: 3 }).value!;
  const silentRes = analyzeMapRegularity(domain, silentSpindle, spindleParams, { minBoxWidth: 1e-3 });
  assert.equal(silentRes.ok, true);
  assert.ok(silentRes.value);
  assert.equal(silentRes.value.counts.declaredSingular, 0);
  assert.ok(silentRes.value.counts.potentiallySingular > 0);
  assert.equal(silentRes.value.verdict, 'SINGULARITY_CONFIRMED');
  const undeclaredConfirmed = silentRes.value.discrepancies.filter(
    (d) => d.kind === 'UNDECLARED_CONFIRMED_SINGULARITY'
  );
  assert.equal(undeclaredConfirmed.length, 2, 'Both omitted Spindle critical circles must be independently discovered and confirmed');

  // Case C: Horn Torus OMITS v = pi -> reported as POTENTIALLY_SINGULAR (NOT falsely claimed as proved!)
  const silentHorn = createTorusFamilyGeometryMap({ omitDeclaredSingularities: true });
  const hornParams = silentHorn.validateParams({ R: 1, r: 1 }).value!;
  const silentHornRes = analyzeMapRegularity(domain, silentHorn, hornParams, { minBoxWidth: 1e-3 });
  assert.equal(silentHornRes.ok, true);
  assert.ok(silentHornRes.value);
  assert.equal(silentHornRes.value.verdict, 'POTENTIALLY_SINGULAR_UNDECLARED');
  assert.ok(
    silentHornRes.value.discrepancies.some((d) => d.kind === 'UNDECLARED_POTENTIAL_SINGULARITY')
  );
  assert.equal(
    silentHornRes.value.discrepancies.some((d) => d.kind === 'UNDECLARED_CONFIRMED_SINGULARITY'),
    false
  );
});

// ---------------------------------------------------------------------------
// 7. Budget Exhaustion (UNRESOLVED) & Regular Self-Intersecting Immersion (Klein)
// ---------------------------------------------------------------------------

test('Budget exhaustion marks UNRESOLVED (never CERTIFIED) and Klein bottle distinguishes regular immersion from embedding', () => {
  // Part A: Tiny maxBoxes on Spindle Torus -> UNRESOLVED, evidence MUST NOT be CERTIFIED!
  const torusDomain = createTorusDomainModel('budget-torus::domain');
  const spindleMap = createTorusFamilyGeometryMap();
  const spindleParams = spindleMap.validateParams({ R: 1, r: 2 }).value!;
  const budgetRes = analyzeMapRegularity(torusDomain, spindleMap, spindleParams, {
    initialGridU: 4,
    initialGridV: 4,
    minBoxWidth: 1e-5,
    maxBoxes: 24,
  });
  assert.equal(budgetRes.ok, true);
  assert.equal(budgetRes.status, 'BUDGET_EXHAUSTED');
  assert.ok(budgetRes.value);
  assert.ok(budgetRes.value.counts.unresolved > 0);
  assert.equal(budgetRes.value.unresolvedBlocks.length, budgetRes.value.counts.unresolved);
  assert.equal(budgetRes.value.verdict, 'UNRESOLVED');
  assert.notEqual(budgetRes.value.evidence.tier, 'CERTIFIED');
  assert.ok(budgetRes.warnings.includes('UNRESOLVED_REGULARITY_BLOCKS'));

  // Part B: Figure-8 Klein Bottle (r = 3) -> globally CERTIFIED_REGULAR immersion,
  // yet ImageModel preserves SELF_INTERSECTION_CURVE_1D & never claims embedding!
  const kleinDomain = createKleinFigure8DomainModel();
  const kleinMap = createKleinFigure8GeometryMap();
  const kleinParams = kleinMap.validateParams({ r: 3 }).value!;
  const kleinRes = analyzeMapRegularity(kleinDomain, kleinMap, kleinParams, {
    initialGridU: 16,
    initialGridV: 16,
  });
  assert.equal(kleinRes.ok, true);
  assert.ok(kleinRes.value);
  assert.equal(kleinRes.value.counts.unresolved, 0);
  assert.equal(kleinRes.value.verdict, 'CERTIFIED_REGULAR_ON_DOMAIN');
  assert.equal(kleinRes.value.evidence.tier, 'CERTIFIED');
  assert.equal(kleinRes.value.discrepancies.length, 0);

  for (const v of kleinRes.value.declaredLocusVerifications) {
    assert.equal(v.status, 'REGULAR_IMMERSION_CONFIRMED');
  }

  const kleinImg = buildImageModelFromRegularityAnalysis({
    id: 'klein-figure8::image',
    domain: kleinDomain,
    map: kleinMap,
    params: kleinParams,
    regularity: kleinRes.value,
  });
  assert.equal(kleinImg.ok, true);
  assert.ok(kleinImg.value);
  assert.equal(kleinImg.value.regularityProfile, 'REGULAR_IMMERSION_WITH_SELF_INTERSECTION');
  assert.equal(kleinImg.value.imageTopology.source, 'UNASSESSED');
  assert.ok(kleinImg.value.strata.some((s) => s.kind === 'SELF_INTERSECTION_CURVE_1D'));
});

// ---------------------------------------------------------------------------
// 7. M3.1.3-B: Legacy status isolation & orthogonal image smoothness semantics
// ---------------------------------------------------------------------------

test('M3.1.3-B: Legacy status adapter conservatively migrates without fabricating image smoothness verification', () => {
  const migrated = normalizeLegacyLocusVerificationStatus('CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE');
  assert.equal(migrated.migratedFromLegacy, true);
  assert.equal(migrated.legacyStatus, 'CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE');
  assert.equal(migrated.status, 'CHART_RANK_DROP_CONFIRMED');
  assert.equal(migrated.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_UNVERIFIED');
  assert.ok(migrated.limitations.includes('LEGACY_STATUS_MIGRATED_WITHOUT_SMOOTHNESS_PROOF'));
  assert.ok(migrated.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'));

  const passthrough = normalizeLegacyLocusVerificationStatus('CHART_RANK_DROP_CONFIRMED');
  assert.equal(passthrough.migratedFromLegacy, false);
  assert.equal(passthrough.status, 'CHART_RANK_DROP_CONFIRMED');
  assert.equal(passthrough.imageSmoothnessStatus, undefined);
  assert.equal(passthrough.limitations.length, 0);
});

test('M3.1.3-B: Active engine files contain zero references to legacy CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE', () => {
  const activeFiles = [
    new URL('./regularityEngine.ts', import.meta.url),
    new URL('./imageIntegration.ts', import.meta.url),
    new URL('./controlModels.ts', import.meta.url),
  ];
  for (const fileUrl of activeFiles) {
    const src = readFileSync(fileUrl, 'utf8');
    assert.equal(
      src.includes('CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE'),
      false,
      `Active file ${fileUrl.pathname} must not reference deprecated legacy status`
    );
  }
});

test('M3.1.3-B.1: Positive PROVED and CERTIFIED smoothness verification procedures (and verifier requirement)', () => {
  const domain = createSphereDomainModel('sphere-s2::smooth-proof-test', true);
  const map = createSphereGeometryMap({ encloseExactPi: true });
  const params = map.validateParams({ R: 2 }).value!;

  const makeBinding = (
    locusId: string,
    methodId: string
  ): ImageSmoothnessClaimBinding => ({
    claim: 'IMAGE_SMOOTHNESS',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    locusId,
    methodId,
    requiredScope: 'COMPACT_DOMAIN',
  });

  // Positive A: PROVED via sealed TheoremRegistry + requestPromotion
  const registry = createFrozenTheoremRegistry([
    {
      id: 'THM_SPHERE_STEREOGRAPHIC_ATLAS_CINF',
      statement: 'Stereographic charts cover S^2 smoothly around poles v=0 and v=pi.',
      reference: 'Do Carmo, Differential Geometry of Curves and Surfaces, Sec. 2-2',
    },
  ]);

  const makeProvedProof = (locusId: string, label: string): IndependentImageSmoothnessProof => {
    const methodId = `atlas.stereographicTheorem.${label}`;
    const binding = makeBinding(locusId, methodId);
    const base = createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    });
    const promo = requestPromotion(base, 'PROVED', {
      theoremRegistry: registry,
      theoremId: 'THM_SPHERE_STEREOGRAPHIC_ATLAS_CINF',
      predicateVerified: true,
      claimScope: 'COMPACT_DOMAIN',
      claimBindingDigest: computeImageSmoothnessClaimDigest(binding),
    });
    assert.equal(promo.allowed, true);
    return {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId,
      methodId,
      evidence: promo.record,
    };
  };

  const provedRes = analyzeMapRegularity(domain, map, params, {
    minBoxWidth: 1e-3,
    smoothnessTheoremRegistry: registry,
    independentImageSmoothnessProofs: [
      makeProvedProof('sphere-north-pole-v0', 'north'),
      makeProvedProof('sphere-south-pole-vpi', 'south'),
    ],
  });
  assert.equal(provedRes.ok, true);
  assert.ok(provedRes.value);
  const provedNorth = provedRes.value.declaredLocusVerifications.find((v) => v.locusId === 'sphere-north-pole-v0')!;
  const provedSouth = provedRes.value.declaredLocusVerifications.find((v) => v.locusId === 'sphere-south-pole-vpi')!;
  assert.equal(provedNorth.status, 'CHART_RANK_DROP_CONFIRMED');
  assert.equal(provedNorth.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_VERIFIED');
  assert.ok(provedNorth.imageSmoothnessEvidence);
  assert.equal(provedSouth.status, 'CHART_RANK_DROP_CONFIRMED');
  assert.equal(provedSouth.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_VERIFIED');
  assert.ok(provedSouth.imageSmoothnessEvidence);
  assert.equal(
    provedRes.value.evidence.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'),
    false
  );

  // ImageModel reflects independent smoothness verification honestly
  const imgRes = buildImageModelFromRegularityAnalysis({
    id: 'sphere-s2::verified-smooth-image',
    domain,
    map,
    params,
    regularity: provedRes.value,
  });
  assert.equal(imgRes.ok, true);
  assert.ok(imgRes.value);
  const regularSheet = imgRes.value.strata.find((s) => s.kind === 'REGULAR_2D_PATCH')!;
  assert.ok(regularSheet.description.includes('independently verified smooth spatial image'));
  assert.equal(
    imgRes.value.imageTopology.evidence.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'),
    false
  );

  // Positive B: CERTIFIED via canonical claim digest + injected smoothnessCertificateVerifier
  const makeCertifiedProof = (locusId: string, label: string): IndependentImageSmoothnessProof => {
    const methodId = `atlas.stereographicCert.${label}`;
    const binding = makeBinding(locusId, methodId);
    const digest = computeImageSmoothnessClaimDigest(binding);
    const base = createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    });
    const promo = requestPromotion(base, 'CERTIFIED', {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: digest,
      },
      claimScope: 'COMPACT_DOMAIN',
    });
    assert.equal(promo.allowed, true);
    return {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId,
      methodId,
      evidence: promo.record,
    };
  };

  const certProofs = [
    makeCertifiedProof('sphere-north-pole-v0', 'north'),
    makeCertifiedProof('sphere-south-pole-vpi', 'south'),
  ];

  // Without smoothnessCertificateVerifier, even a valid requestPromotion CERTIFIED record stays DECLARED
  const noVerifierRes = analyzeMapRegularity(domain, map, params, {
    minBoxWidth: 1e-3,
    independentImageSmoothnessProofs: certProofs,
  });
  assert.equal(noVerifierRes.ok, true);
  const nvNorth = noVerifierRes.value!.declaredLocusVerifications.find((v) => v.locusId === 'sphere-north-pole-v0')!;
  assert.equal(nvNorth.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_DECLARED');
  assert.ok(nvNorth.notes.some((n) => n.includes('SMOOTHNESS_CERT_VERIFIER_MISSING')));
  assert.ok(noVerifierRes.value!.evidence.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'));

  // With trusted smoothnessCertificateVerifier checking canonical digest & binding -> VERIFIED
  const trustedDigests = new Set(
    certProofs.map((p) => p.evidence.certificationProof!.certificateDigest)
  );
  const certVerifiedRes = analyzeMapRegularity(domain, map, params, {
    minBoxWidth: 1e-3,
    independentImageSmoothnessProofs: certProofs,
    smoothnessCertificateVerifier: (proof, expectedBinding) => {
      const digest = proof.evidence.certificationProof?.certificateDigest;
      return (
        typeof digest === 'string' &&
        digest === computeImageSmoothnessClaimDigest(expectedBinding) &&
        trustedDigests.has(digest)
      );
    },
  });
  assert.equal(certVerifiedRes.ok, true);
  const cvNorth = certVerifiedRes.value!.declaredLocusVerifications.find((v) => v.locusId === 'sphere-north-pole-v0')!;
  const cvSouth = certVerifiedRes.value!.declaredLocusVerifications.find((v) => v.locusId === 'sphere-south-pole-vpi')!;
  assert.equal(cvNorth.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_VERIFIED');
  assert.equal(cvSouth.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_VERIFIED');
  assert.equal(
    certVerifiedRes.value!.evidence.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'),
    false
  );

  // Weak / self-consistent proof for north pole -> DECLARED; missing south pole -> UNVERIFIED
  const weakNorthEv = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId: 'atlas.chartCheck',
    independenceLevel: 'SELF_CONSISTENCY',
    claimScope: 'COMPACT_DOMAIN',
    limitations: ['NOT_CERTIFIED_ATLAS_PROOF'],
  });
  const weakRes = analyzeMapRegularity(domain, map, params, {
    minBoxWidth: 1e-3,
    independentImageSmoothnessProofs: [
      {
        claim: 'IMAGE_SMOOTHNESS',
        domainId: domain.id,
        mapId: map.id,
        mapVersion: map.version,
        locusId: 'sphere-north-pole-v0',
        methodId: 'atlas.chartCheck',
        evidence: weakNorthEv,
      },
    ],
  });
  assert.equal(weakRes.ok, true);
  const weakNorth = weakRes.value!.declaredLocusVerifications.find((v) => v.locusId === 'sphere-north-pole-v0')!;
  const weakSouth = weakRes.value!.declaredLocusVerifications.find((v) => v.locusId === 'sphere-south-pole-vpi')!;
  assert.equal(weakNorth.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_DECLARED');
  assert.equal(weakSouth.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_UNVERIFIED');
  assert.ok(weakRes.value!.evidence.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'));
});

test('M3.1.3-B.1: All 8 negative provenance scenarios MUST NOT yield IMAGE_SMOOTHNESS_VERIFIED', () => {
  const domain = createSphereDomainModel('sphere-s2::negative-provenance', true);
  const map = createSphereGeometryMap({ encloseExactPi: true });
  const params = map.validateParams({ R: 2 }).value!;
  const northLocusId = 'sphere-north-pole-v0';
  const southLocusId = 'sphere-south-pole-vpi';

  const registry = createFrozenTheoremRegistry([
    {
      id: 'THM_VALID_ATLAS',
      statement: 'Valid registered smooth atlas theorem for S^2.',
      reference: 'Do Carmo, Sec. 2-2',
    },
  ]);

  const acceptAllVerifier = () => true;

  const assertRejected = (
    label: string,
    proof: IndependentImageSmoothnessProof,
    expectedCode: string,
    extraOptions?: {
      smoothnessTheoremRegistry?: TheoremRegistry;
      smoothnessCertificateVerifier?: (
        p: IndependentImageSmoothnessProof,
        b: ImageSmoothnessClaimBinding
      ) => boolean;
    }
  ) => {
    const res = analyzeMapRegularity(domain, map, params, {
      minBoxWidth: 1e-3,
      independentImageSmoothnessProofs: [proof],
      ...extraOptions,
    });
    assert.equal(res.ok, true, `${label}: analysis should succeed`);
    const north = res.value!.declaredLocusVerifications.find((v) => v.locusId === northLocusId)!;
    assert.notEqual(
      north.imageSmoothnessStatus,
      'IMAGE_SMOOTHNESS_VERIFIED',
      `${label}: MUST NOT yield IMAGE_SMOOTHNESS_VERIFIED`
    );
    assert.equal(
      north.imageSmoothnessStatus,
      'IMAGE_SMOOTHNESS_DECLARED',
      `${label}: expected IMAGE_SMOOTHNESS_DECLARED`
    );
    assert.ok(
      north.notes.some((n) => n.includes(expectedCode)),
      `${label}: expected note containing "${expectedCode}", got: ${north.notes.join(' | ')}`
    );
    assert.ok(
      res.value!.evidence.limitations.includes('IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED'),
      `${label}: limitation IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED must remain`
    );
  };

  const canonicalBinding = (methodId: string, locusId = northLocusId): ImageSmoothnessClaimBinding => ({
    claim: 'IMAGE_SMOOTHNESS',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    locusId,
    methodId,
    requiredScope: 'COMPACT_DOMAIN',
  });

  // 1. Forged CERTIFIED EvidenceRecord (plain object bypassing requestPromotion / missing marker)
  const forgedCertMethod = 'atlas.forgedCert';
  const forgedCertDigest = computeImageSmoothnessClaimDigest(canonicalBinding(forgedCertMethod));
  assertRejected(
    'Negative 1a: forged CERTIFIED missing promotion marker',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: forgedCertMethod,
      evidence: {
        contractVersion: CONTRACT_VERSION,
        tier: 'CERTIFIED',
        methodId: forgedCertMethod,
        independenceLevel: 'INDEPENDENT_EXTERNAL',
        claimScope: 'COMPACT_DOMAIN',
        certificationProof: {
          proofKind: 'IEEE754_INTERVAL_THEOREM',
          unresolvedCount: 0,
          outwardRoundingVerified: true,
          certificateDigest: forgedCertDigest,
        },
        validityAssumptions: [],
        limitations: [],
      },
    },
    'SMOOTHNESS_PROVENANCE_UNAUTHENTICATED',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  assertRejected(
    'Negative 1b: forged CERTIFIED invalid contractVersion',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: forgedCertMethod,
      evidence: {
        contractVersion: '0.0.0-fake' as typeof CONTRACT_VERSION,
        tier: 'CERTIFIED',
        methodId: forgedCertMethod,
        independenceLevel: 'INDEPENDENT_EXTERNAL',
        claimScope: 'COMPACT_DOMAIN',
        certificationProof: {
          proofKind: 'IEEE754_INTERVAL_THEOREM',
          unresolvedCount: 0,
          outwardRoundingVerified: true,
          certificateDigest: forgedCertDigest,
        },
        validityAssumptions: ['CERTIFIED_PROOF:IEEE754_INTERVAL_THEOREM'],
        limitations: [],
      },
    },
    'SMOOTHNESS_EVIDENCE_INVALID',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  // 2. Forged PROVED EvidenceRecord (plain object bypassing requestPromotion / missing THEOREM_VERIFIED marker)
  const forgedProvedMethod = 'atlas.forgedProved';
  assertRejected(
    'Negative 2: forged PROVED missing THEOREM_VERIFIED marker',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: forgedProvedMethod,
      evidence: {
        contractVersion: CONTRACT_VERSION,
        tier: 'PROVED',
        methodId: forgedProvedMethod,
        independenceLevel: 'ANALYTICAL_ORACLE',
        claimScope: 'COMPACT_DOMAIN',
        theoremId: 'THM_VALID_ATLAS' as RegisteredTheoremId,
        errorBound: 0,
        validityAssumptions: [],
        limitations: [],
      },
    },
    'SMOOTHNESS_PROVENANCE_UNAUTHENTICATED',
    { smoothnessTheoremRegistry: registry }
  );

  // 3. Mismatch between proof.methodId and evidence.methodId
  const evMethod = 'atlas.evidenceMethod';
  const mismatchPromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId: evMethod,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    }),
    'CERTIFIED',
    {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: computeImageSmoothnessClaimDigest(canonicalBinding(evMethod)),
      },
      claimScope: 'COMPACT_DOMAIN',
    }
  );
  assert.equal(mismatchPromo.allowed, true);
  assertRejected(
    'Negative 3: proof.methodId !== evidence.methodId',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: 'atlas.differentProofMethod',
      evidence: mismatchPromo.record,
    },
    'SMOOTHNESS_METHOD_ID_MISMATCH',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  // 4. Empty, unregistered theoremId, and forged/unsealed TheoremRegistry
  const unregMethod = 'atlas.unregTheorem';
  assertRejected(
    'Negative 4a: empty theoremId',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: unregMethod,
      evidence: {
        contractVersion: CONTRACT_VERSION,
        tier: 'PROVED',
        methodId: unregMethod,
        independenceLevel: 'ANALYTICAL_ORACLE',
        claimScope: 'COMPACT_DOMAIN',
        theoremId: '   ' as RegisteredTheoremId,
        errorBound: 0,
        validityAssumptions: [],
        limitations: [],
      },
    },
    'SMOOTHNESS_EVIDENCE_INVALID',
    { smoothnessTheoremRegistry: registry }
  );

  assertRejected(
    'Negative 4b: unregistered theoremId',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: unregMethod,
      evidence: {
        contractVersion: CONTRACT_VERSION,
        tier: 'PROVED',
        methodId: unregMethod,
        independenceLevel: 'ANALYTICAL_ORACLE',
        claimScope: 'COMPACT_DOMAIN',
        theoremId: 'THM_NOT_IN_REGISTRY' as RegisteredTheoremId,
        errorBound: 0,
        validityAssumptions: ['THEOREM_VERIFIED:THM_NOT_IN_REGISTRY'],
        limitations: [],
      },
    },
    'SMOOTHNESS_PROVENANCE_UNAUTHENTICATED',
    { smoothnessTheoremRegistry: registry }
  );

  const validProvedPromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId: 'atlas.validProvedForFakeRegistry',
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    }),
    'PROVED',
    {
      theoremRegistry: registry,
      theoremId: 'THM_VALID_ATLAS',
      predicateVerified: true,
      claimScope: 'COMPACT_DOMAIN',
    }
  );
  assert.equal(validProvedPromo.allowed, true);
  const forgedRegistry = {
    [Symbol('fake')]: true,
    has: () => true,
    get: (id: string) => ({ id, statement: 'fake', reference: 'fake' }),
    listIds: () => ['THM_VALID_ATLAS'],
  } as unknown as TheoremRegistry;
  assertRejected(
    'Negative 4c: unsealed/forged TheoremRegistry',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: 'atlas.validProvedForFakeRegistry',
      evidence: validProvedPromo.record,
    },
    'SMOOTHNESS_THEOREM_UNVERIFIED',
    { smoothnessTheoremRegistry: forgedRegistry }
  );

  // 5. Untrusted/invalid certificationProof (arbitrary digest, unresolvedCount !== 0, verifier rejects)
  const arbMethod = 'atlas.arbitraryDigest';
  const arbPromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId: arbMethod,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    }),
    'CERTIFIED',
    {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: 'a'.repeat(64),
      },
      claimScope: 'COMPACT_DOMAIN',
    }
  );
  assert.equal(arbPromo.allowed, true);
  assertRejected(
    'Negative 5a: arbitrary digest not matching canonical claim binding',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: arbMethod,
      evidence: arbPromo.record,
    },
    'SMOOTHNESS_CERT_DIGEST_MISMATCH',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  const unresolvedMethod = 'atlas.unresolvedCert';
  assertRejected(
    'Negative 5b: certificationProof with unresolvedCount !== 0',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: unresolvedMethod,
      evidence: {
        contractVersion: CONTRACT_VERSION,
        tier: 'CERTIFIED',
        methodId: unresolvedMethod,
        independenceLevel: 'INDEPENDENT_EXTERNAL',
        claimScope: 'COMPACT_DOMAIN',
        certificationProof: {
          proofKind: 'IEEE754_INTERVAL_THEOREM',
          unresolvedCount: 1 as 0,
          outwardRoundingVerified: true,
          certificateDigest: computeImageSmoothnessClaimDigest(canonicalBinding(unresolvedMethod)),
        },
        validityAssumptions: ['CERTIFIED_PROOF:IEEE754_INTERVAL_THEOREM'],
        limitations: [],
      },
    },
    'SMOOTHNESS_EVIDENCE_INVALID',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  const rejectedVerifierMethod = 'atlas.rejectedByVerifier';
  const rejectedVerifierPromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId: rejectedVerifierMethod,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    }),
    'CERTIFIED',
    {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: computeImageSmoothnessClaimDigest(canonicalBinding(rejectedVerifierMethod)),
      },
      claimScope: 'COMPACT_DOMAIN',
    }
  );
  assert.equal(rejectedVerifierPromo.allowed, true);
  assertRejected(
    'Negative 5c: smoothnessCertificateVerifier rejects certificate',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: rejectedVerifierMethod,
      evidence: rejectedVerifierPromo.record,
    },
    'SMOOTHNESS_CERT_VERIFIER_REJECTED',
    { smoothnessCertificateVerifier: () => false }
  );

  // 6. Insufficient/missing claimScope (POINT_VALUE and undefined where COMPACT_DOMAIN is required)
  const lowScopeMethod = 'atlas.lowScope';
  const lowScopePromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId: lowScopeMethod,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'POINT_VALUE',
    }),
    'CERTIFIED',
    {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: computeImageSmoothnessClaimDigest(canonicalBinding(lowScopeMethod)),
      },
      claimScope: 'POINT_VALUE',
    }
  );
  assert.equal(lowScopePromo.allowed, true);
  assertRejected(
    'Negative 6a: insufficient claimScope POINT_VALUE for COMPACT_DOMAIN pole',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: lowScopeMethod,
      evidence: lowScopePromo.record,
    },
    'SMOOTHNESS_SCOPE_UNMET',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  const missingScopeMethod = 'atlas.missingScope';
  const missingScopePromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId: missingScopeMethod,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
    }),
    'CERTIFIED',
    {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: computeImageSmoothnessClaimDigest(canonicalBinding(missingScopeMethod)),
      },
    }
  );
  assert.equal(missingScopePromo.allowed, true);
  assertRejected(
    'Negative 6b: missing claimScope (undefined)',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: missingScopeMethod,
      evidence: missingScopePromo.record,
    },
    'SMOOTHNESS_SCOPE_UNMET',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  // 7. Proof belonging to another locusId / domainId / mapId / mapVersion / claim
  const replayMethod = 'atlas.replay';
  const southDigest = computeImageSmoothnessClaimDigest(canonicalBinding(replayMethod, southLocusId));
  const southPromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId: replayMethod,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    }),
    'CERTIFIED',
    {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: southDigest,
      },
      claimScope: 'COMPACT_DOMAIN',
    }
  );
  assert.equal(southPromo.allowed, true);
  assertRejected(
    'Negative 7a: south pole proof replayed for north pole (digest mismatch)',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: replayMethod,
      evidence: southPromo.record,
    },
    'SMOOTHNESS_CERT_DIGEST_MISMATCH',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  assertRejected(
    'Negative 7b: wrong domainId binding',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: 'other-domain',
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: replayMethod,
      evidence: southPromo.record,
    },
    'SMOOTHNESS_CLAIM_BINDING_MISMATCH',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  assertRejected(
    'Negative 7c: wrong mapId / mapVersion binding',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: 'other-map',
      mapVersion: '9.9.9',
      locusId: northLocusId,
      methodId: replayMethod,
      evidence: southPromo.record,
    },
    'SMOOTHNESS_CLAIM_BINDING_MISMATCH',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  assertRejected(
    'Negative 7d: wrong claim kind',
    {
      claim: 'REGULARITY' as 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: replayMethod,
      evidence: southPromo.record,
    },
    'SMOOTHNESS_CLAIM_BINDING_MISMATCH',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );

  // 8. Proof produced by same methodId as regularity analyzer (geometry.analyzeMapRegularity)
  const sameMethodId = 'geometry.analyzeMapRegularity';
  const sameMethodPromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId: sameMethodId,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    }),
    'CERTIFIED',
    {
      certificationProof: {
        proofKind: 'IEEE754_INTERVAL_THEOREM',
        unresolvedCount: 0,
        outwardRoundingVerified: true,
        certificateDigest: computeImageSmoothnessClaimDigest(canonicalBinding(sameMethodId)),
      },
      claimScope: 'COMPACT_DOMAIN',
    }
  );
  assert.equal(sameMethodPromo.allowed, true);
  assertRejected(
    'Negative 8: proof produced by same methodId as regularity analysis',
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: northLocusId,
      methodId: sameMethodId,
      evidence: sameMethodPromo.record,
    },
    'SMOOTHNESS_METHOD_NOT_INDEPENDENT',
    { smoothnessCertificateVerifier: acceptAllVerifier }
  );
});

test('M3.1.3-B.3 (D-1): Order-independent multi-proof resolution and conflict detection', () => {
  const domain = createSphereDomainModel('sphere-s2::b3-multiproof', true);
  const map = createSphereGeometryMap({ encloseExactPi: true });
  const params = map.validateParams({ R: 2 }).value!;
  const north = 'sphere-north-pole-v0';
  const acceptAll = () => true;

  const registry = createFrozenTheoremRegistry([
    {
      id: 'THM_B3_MULTI',
      statement: 'Stereographic atlas is smooth around S^2 poles.',
      reference: 'Do Carmo, Sec. 2-2',
    },
  ]);

  const makeBinding = (methodId: string, locusId = north): ImageSmoothnessClaimBinding => ({
    claim: 'IMAGE_SMOOTHNESS',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    locusId,
    methodId,
    requiredScope: 'COMPACT_DOMAIN',
  });

  const makeValidCert = (methodId: string): IndependentImageSmoothnessProof => {
    const digest = computeImageSmoothnessClaimDigest(makeBinding(methodId));
    const promo = requestPromotion(
      createEvidenceRecord({
        tier: 'VERIFIED_NUM',
        methodId,
        independenceLevel: 'INDEPENDENT_EXTERNAL',
        claimScope: 'COMPACT_DOMAIN',
      }),
      'CERTIFIED',
      {
        certificationProof: {
          proofKind: 'IEEE754_INTERVAL_THEOREM',
          unresolvedCount: 0,
          outwardRoundingVerified: true,
          certificateDigest: digest,
        },
        claimScope: 'COMPACT_DOMAIN',
      }
    );
    assert.equal(promo.allowed, true);
    return {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: north,
      methodId,
      evidence: promo.record,
    };
  };

  const makeValidProved = (methodId: string): IndependentImageSmoothnessProof => {
    const promo = requestPromotion(
      createEvidenceRecord({
        tier: 'VERIFIED_NUM',
        methodId,
        independenceLevel: 'INDEPENDENT_EXTERNAL',
        claimScope: 'COMPACT_DOMAIN',
      }),
      'PROVED',
      {
        theoremRegistry: registry,
        theoremId: 'THM_B3_MULTI',
        predicateVerified: true,
        claimScope: 'COMPACT_DOMAIN',
        claimBindingDigest: computeImageSmoothnessClaimDigest(makeBinding(methodId)),
      }
    );
    assert.equal(promo.allowed, true);
    return {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domain.id,
      mapId: map.id,
      mapVersion: map.version,
      locusId: north,
      methodId,
      evidence: promo.record,
    };
  };

  const inspect = (proofs: IndependentImageSmoothnessProof[]) => {
    const res = analyzeMapRegularity(domain, map, params, {
      minBoxWidth: 1e-3,
      smoothnessTheoremRegistry: registry,
      smoothnessCertificateVerifier: acceptAll,
      independentImageSmoothnessProofs: proofs,
    });
    assert.equal(res.ok, true);
    return res.value!.declaredLocusVerifications.find((v) => v.locusId === north)!;
  };

  const validCert = makeValidCert('atlas.validCert');
  const validProved = makeValidProved('atlas.validProved');
  const invalidOtherMethod: IndependentImageSmoothnessProof = {
    ...makeValidCert('atlas.invalidOther'),
    methodId: 'atlas.invalidOtherMismatch',
  };
  const invalidSecondOther: IndependentImageSmoothnessProof = {
    claim: 'IMAGE_SMOOTHNESS',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    locusId: north,
    methodId: 'atlas.forgedOther',
    evidence: Object.freeze({
      contractVersion: CONTRACT_VERSION,
      tier: 'CERTIFIED' as const,
      methodId: 'atlas.forgedOther',
      independenceLevel: 'INDEPENDENT_EXTERNAL' as const,
      claimScope: 'COMPACT_DOMAIN' as const,
      certificationProof: Object.freeze({
        proofKind: 'IEEE754_INTERVAL_THEOREM' as const,
        unresolvedCount: 0 as const,
        outwardRoundingVerified: true as const,
        certificateDigest: computeImageSmoothnessClaimDigest(makeBinding('atlas.forgedOther')),
      }),
      validityAssumptions: Object.freeze(['CERTIFIED_PROOF:IEEE754_INTERVAL_THEOREM']),
      limitations: Object.freeze([]),
    }),
  };

  // 1. Invalid before valid -> VERIFIED + rejected duplicate recorded
  const badThenGood = inspect([invalidOtherMethod, validCert]);
  assert.equal(badThenGood.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_VERIFIED');
  assert.equal(badThenGood.imageSmoothnessEvidence, validCert.evidence);
  assert.ok(badThenGood.notes.some((n) => n.includes('Rejected duplicates (1)')));
  assert.ok(badThenGood.notes.some((n) => n.includes('SMOOTHNESS_METHOD_ID_MISMATCH')));

  // 2. Valid before invalid -> IDENTICAL status, evidence, and diagnostics
  const goodThenBad = inspect([validCert, invalidOtherMethod]);
  assert.equal(goodThenBad.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_VERIFIED');
  assert.equal(goodThenBad.imageSmoothnessEvidence, validCert.evidence);
  assert.deepEqual(goodThenBad.notes, badThenGood.notes);

  // 3. Multiple valid proofs -> deterministic canonical winner (PROVED over CERTIFIED) independent of order
  const multiAB = inspect([validCert, validProved]);
  const multiBA = inspect([validProved, validCert]);
  assert.equal(multiAB.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_VERIFIED');
  assert.equal(multiAB.imageSmoothnessEvidence, validProved.evidence);
  assert.equal(multiBA.imageSmoothnessEvidence, validProved.evidence);
  assert.deepEqual(multiAB.notes, multiBA.notes);
  assert.ok(multiAB.notes.some((n) => n.includes('Additional valid proofs: 1')));

  // 4. All invalid -> DECLARED with all rejection diagnostics in deterministic order
  const allBadAB = inspect([invalidOtherMethod, invalidSecondOther]);
  const allBadBA = inspect([invalidSecondOther, invalidOtherMethod]);
  assert.equal(allBadAB.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_DECLARED');
  assert.deepEqual(allBadAB.notes, allBadBA.notes);
  assert.ok(allBadAB.notes.some((n) => n.includes('All rejected (2)')));
  assert.ok(allBadAB.notes.some((n) => n.includes('SMOOTHNESS_PROVENANCE_UNAUTHENTICATED')));
  assert.ok(allBadAB.notes.some((n) => n.includes('SMOOTHNESS_METHOD_ID_MISMATCH')));

  // 5. Conflicting proofs (same locusId & same methodId, one valid and one rejected) -> DECLARED CONFLICT in both orders
  const conflictingSameMethod: IndependentImageSmoothnessProof = {
    claim: 'IMAGE_SMOOTHNESS',
    domainId: domain.id,
    mapId: map.id,
    mapVersion: map.version,
    locusId: north,
    methodId: 'atlas.validCert',
    evidence: Object.freeze({
      contractVersion: CONTRACT_VERSION,
      tier: 'CERTIFIED' as const,
      methodId: 'atlas.validCert',
      independenceLevel: 'INDEPENDENT_EXTERNAL' as const,
      claimScope: 'COMPACT_DOMAIN' as const,
      certificationProof: Object.freeze({
        proofKind: 'IEEE754_INTERVAL_THEOREM' as const,
        unresolvedCount: 0 as const,
        outwardRoundingVerified: true as const,
        certificateDigest: computeImageSmoothnessClaimDigest(makeBinding('atlas.validCert')),
      }),
      validityAssumptions: Object.freeze(['CERTIFIED_PROOF:IEEE754_INTERVAL_THEOREM']),
      limitations: Object.freeze([]),
    }),
  };
  const conflictAB = inspect([validCert, conflictingSameMethod]);
  const conflictBA = inspect([conflictingSameMethod, validCert]);
  assert.equal(conflictAB.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_DECLARED');
  assert.equal(conflictBA.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_DECLARED');
  assert.ok(conflictAB.notes.some((n) => n.includes('SMOOTHNESS_PROOF_CONFLICT')));
  assert.deepEqual(conflictAB.notes, conflictBA.notes);
});

test('M3.1.3-B.3 (D-3, R-1): PROVED claim binding blocks cross-target replay, forged markers, and host verifier rejection', () => {
  const domainA = createSphereDomainModel('sphere-s2::b3-domain-a', true);
  const domainB = createSphereDomainModel('sphere-s2::b3-domain-b', true);
  const mapA = createSphereGeometryMap({ encloseExactPi: true });
  const mapB = { ...mapA, id: 'sphere-s2-different-map' };
  const mapV2 = { ...mapA, version: '2.0.0-different' };
  const paramsA = mapA.validateParams({ R: 2 }).value!;
  const paramsB = createValidatedParams(mapB.id, mapB.version, { R: 2 });
  const paramsV2 = createValidatedParams(mapV2.id, mapV2.version, { R: 2 });
  const north = 'sphere-north-pole-v0';
  const south = 'sphere-south-pole-vpi';
  const methodId = 'atlas.b3ProvedBinding';

  const registry = createFrozenTheoremRegistry([
    {
      id: 'THM_B3_BINDING',
      statement: 'Smooth atlas exists around poles for bound target.',
      reference: 'Do Carmo, Sec. 2-2',
    },
  ]);

  const northBindingA: ImageSmoothnessClaimBinding = {
    claim: 'IMAGE_SMOOTHNESS',
    domainId: domainA.id,
    mapId: mapA.id,
    mapVersion: mapA.version,
    locusId: north,
    methodId,
    requiredScope: 'COMPACT_DOMAIN',
  };

  const boundProvedPromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    }),
    'PROVED',
    {
      theoremRegistry: registry,
      theoremId: 'THM_B3_BINDING',
      predicateVerified: true,
      claimScope: 'COMPACT_DOMAIN',
      claimBindingDigest: computeImageSmoothnessClaimDigest(northBindingA),
    }
  );
  assert.equal(boundProvedPromo.allowed, true);

  const unboundProvedPromo = requestPromotion(
    createEvidenceRecord({
      tier: 'VERIFIED_NUM',
      methodId,
      independenceLevel: 'INDEPENDENT_EXTERNAL',
      claimScope: 'COMPACT_DOMAIN',
    }),
    'PROVED',
    {
      theoremRegistry: registry,
      theoremId: 'THM_B3_BINDING',
      predicateVerified: true,
      claimScope: 'COMPACT_DOMAIN',
    }
  );
  assert.equal(unboundProvedPromo.allowed, true);

  const assertBlocked = (
    label: string,
    targetDomain: typeof domainA,
    targetMap: typeof mapA,
    targetParams: typeof paramsA,
    targetLocusId: string,
    proof: IndependentImageSmoothnessProof,
    expectedCode: string,
    extraVerifier?: (p: IndependentImageSmoothnessProof, b: ImageSmoothnessClaimBinding) => boolean
  ) => {
    const res = analyzeMapRegularity(targetDomain, targetMap, targetParams, {
      minBoxWidth: 1e-3,
      smoothnessTheoremRegistry: registry,
      smoothnessCertificateVerifier: () => true,
      ...(extraVerifier ? { smoothnessTheoremBindingVerifier: extraVerifier } : {}),
      independentImageSmoothnessProofs: [proof],
    });
    assert.equal(res.ok, true, `${label}: analysis should succeed`);
    const v = res.value!.declaredLocusVerifications.find((x) => x.locusId === targetLocusId)!;
    assert.equal(v.imageSmoothnessStatus, 'IMAGE_SMOOTHNESS_DECLARED', `${label}: must stay DECLARED`);
    assert.ok(
      v.notes.some((n) => n.includes(expectedCode)),
      `${label}: expected "${expectedCode}", got ${v.notes.join(' | ')}`
    );
  };

  // 1. Cross-locus replay (north -> south)
  assertBlocked(
    'PROVED replay north -> south',
    domainA,
    mapA,
    paramsA,
    south,
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domainA.id,
      mapId: mapA.id,
      mapVersion: mapA.version,
      locusId: south,
      methodId,
      evidence: boundProvedPromo.record,
    },
    'SMOOTHNESS_PROVED_BINDING_MISMATCH'
  );

  // 2. Cross-domain replay (domainA -> domainB)
  assertBlocked(
    'PROVED replay domainA -> domainB',
    domainB,
    mapA,
    paramsA,
    north,
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domainB.id,
      mapId: mapA.id,
      mapVersion: mapA.version,
      locusId: north,
      methodId,
      evidence: boundProvedPromo.record,
    },
    'SMOOTHNESS_PROVED_BINDING_MISMATCH'
  );

  // 3. Cross-map replay (mapA -> mapB)
  assertBlocked(
    'PROVED replay mapA -> mapB',
    domainA,
    mapB,
    paramsB,
    north,
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domainA.id,
      mapId: mapB.id,
      mapVersion: mapB.version,
      locusId: north,
      methodId,
      evidence: boundProvedPromo.record,
    },
    'SMOOTHNESS_PROVED_BINDING_MISMATCH'
  );

  // 4. Cross-mapVersion replay (v1 -> v2)
  assertBlocked(
    'PROVED replay mapVersion v1 -> v2',
    domainA,
    mapV2,
    paramsV2,
    north,
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domainA.id,
      mapId: mapV2.id,
      mapVersion: mapV2.version,
      locusId: north,
      methodId,
      evidence: boundProvedPromo.record,
    },
    'SMOOTHNESS_PROVED_BINDING_MISMATCH'
  );

  // 5. Unbound authentic PROVED record rejected
  assertBlocked(
    'PROVED without claimBindingDigest',
    domainA,
    mapA,
    paramsA,
    north,
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domainA.id,
      mapId: mapA.id,
      mapVersion: mapA.version,
      locusId: north,
      methodId,
      evidence: unboundProvedPromo.record,
    },
    'SMOOTHNESS_PROVED_BINDING_MISMATCH'
  );

  // 6. Plain frozen object WITH forged THEOREM_VERIFIED marker rejected (R-1)
  assertBlocked(
    'Forged plain frozen PROVED with marker string',
    domainA,
    mapA,
    paramsA,
    north,
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domainA.id,
      mapId: mapA.id,
      mapVersion: mapA.version,
      locusId: north,
      methodId,
      evidence: Object.freeze({
        contractVersion: CONTRACT_VERSION,
        tier: 'PROVED' as const,
        methodId,
        independenceLevel: 'ANALYTICAL_ORACLE' as const,
        claimScope: 'COMPACT_DOMAIN' as const,
        theoremId: 'THM_B3_BINDING' as RegisteredTheoremId,
        errorBound: 0,
        validityAssumptions: Object.freeze(['THEOREM_VERIFIED:THM_B3_BINDING']),
        limitations: Object.freeze([]),
      }),
    },
    'SMOOTHNESS_PROVENANCE_UNAUTHENTICATED'
  );

  // 7. Plain frozen object WITH forged CERTIFIED_PROOF marker rejected even with accept-all verifier (R-1)
  assertBlocked(
    'Forged plain frozen CERTIFIED with marker string',
    domainA,
    mapA,
    paramsA,
    north,
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domainA.id,
      mapId: mapA.id,
      mapVersion: mapA.version,
      locusId: north,
      methodId,
      evidence: Object.freeze({
        contractVersion: CONTRACT_VERSION,
        tier: 'CERTIFIED' as const,
        methodId,
        independenceLevel: 'INDEPENDENT_EXTERNAL' as const,
        claimScope: 'COMPACT_DOMAIN' as const,
        certificationProof: Object.freeze({
          proofKind: 'IEEE754_INTERVAL_THEOREM' as const,
          unresolvedCount: 0 as const,
          outwardRoundingVerified: true as const,
          certificateDigest: computeImageSmoothnessClaimDigest(northBindingA),
        }),
        validityAssumptions: Object.freeze(['CERTIFIED_PROOF:IEEE754_INTERVAL_THEOREM']),
        limitations: Object.freeze([]),
      }),
    },
    'SMOOTHNESS_PROVENANCE_UNAUTHENTICATED'
  );

  // 8. Optional host smoothnessTheoremBindingVerifier rejecting valid bound PROVED record
  assertBlocked(
    'PROVED rejected by smoothnessTheoremBindingVerifier',
    domainA,
    mapA,
    paramsA,
    north,
    {
      claim: 'IMAGE_SMOOTHNESS',
      domainId: domainA.id,
      mapId: mapA.id,
      mapVersion: mapA.version,
      locusId: north,
      methodId,
      evidence: boundProvedPromo.record,
    },
    'SMOOTHNESS_PROVED_BINDING_VERIFIER_REJECTED',
    () => false
  );

  // 9. Exact matching bound PROVED record passes with host verifier returning true
  const okRes = analyzeMapRegularity(domainA, mapA, paramsA, {
    minBoxWidth: 1e-3,
    smoothnessTheoremRegistry: registry,
    smoothnessTheoremBindingVerifier: () => true,
    independentImageSmoothnessProofs: [
      {
        claim: 'IMAGE_SMOOTHNESS',
        domainId: domainA.id,
        mapId: mapA.id,
        mapVersion: mapA.version,
        locusId: north,
        methodId,
        evidence: boundProvedPromo.record,
      },
    ],
  });
  assert.equal(okRes.ok, true);
  assert.equal(
    okRes.value!.declaredLocusVerifications.find((x) => x.locusId === north)!.imageSmoothnessStatus,
    'IMAGE_SMOOTHNESS_VERIFIED'
  );
});


