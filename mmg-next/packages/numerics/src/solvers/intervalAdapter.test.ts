import test from 'node:test';
import assert from 'node:assert/strict';
import { assertValidEvidenceInvariant } from '@mmg-next/evidence';
import {
  TRIG_CERTIFIED_RANGE_LIMIT,
  addInterval,
  cosCertified,
  divInterval,
  makeInterval,
  makeVec3IntervalResult,
  pointInterval,
  sinCertified,
  sqrtInterval,
} from '../primitives/index.js';
import {
  intervalResultToComputeResult,
  vec3IntervalToComputeResult,
} from './intervalAdapter.js';

test('intervalResultToComputeResult matches all 7 rows of R1_NUMERICAL_FOUNDATION.md §1.3 mapping table', () => {
  // Row 1: VALID (finite) + CERTIFIED -> OK + CERTIFIED
  const r1 = intervalResultToComputeResult(addInterval(pointInterval(1), pointInterval(2)), 'iv.add');
  assert.equal(r1.ok, true);
  assert.equal(r1.status, 'OK');
  assert.equal(r1.evidence.tier, 'CERTIFIED');
  assert.equal(r1.evidence.certificationProof?.unresolvedCount, 0);
  assertValidEvidenceInvariant(r1.evidence);

  // Row 2: VALID (OVERFLOW_BOUND) + CERTIFIED -> DEGRADED_CONDITIONING + CERTIFIED (NON_COMPACT_OVERFLOW_BOUND)
  const r2 = intervalResultToComputeResult(
    addInterval(pointInterval(1e308), pointInterval(1e308)),
    'iv.overflow'
  );
  assert.equal(r2.ok, true);
  assert.equal(r2.status, 'DEGRADED_CONDITIONING');
  assert.equal(r2.evidence.tier, 'CERTIFIED');
  assert.ok(r2.evidence.limitations.includes('NON_COMPACT_OVERFLOW_BOUND'));
  assertValidEvidenceInvariant(r2.evidence);

  // Row 3: VALID + UNCERTIFIED_FALLBACK -> OK + HEURISTIC
  const r3 = intervalResultToComputeResult(
    makeInterval(0, 1, 'UNCERTIFIED_FALLBACK'),
    'iv.fallback'
  );
  assert.equal(r3.ok, true);
  assert.equal(r3.status, 'OK');
  assert.equal(r3.evidence.tier, 'HEURISTIC');
  assertValidEvidenceInvariant(r3.evidence);

  // Row 4: VALID + UNKNOWN -> UNKNOWN + NOT_EVALUATED
  const r4 = intervalResultToComputeResult(makeInterval(0, 1, 'UNKNOWN'), 'iv.unknown');
  assert.equal(r4.ok, false);
  assert.equal(r4.status, 'UNKNOWN');
  assert.equal(r4.evidence.tier, 'NOT_EVALUATED');
  assertValidEvidenceInvariant(r4.evidence);

  // Row 5: PARTIAL_DOMAIN -> UNKNOWN + NOT_EVALUATED (with PARTIAL_DOMAIN_CLIPPED)
  const r5 = intervalResultToComputeResult(sqrtInterval(makeInterval(-0.5, 4)), 'iv.sqrtPartial');
  assert.equal(r5.ok, false);
  assert.equal(r5.status, 'UNKNOWN');
  assert.equal(r5.evidence.tier, 'NOT_EVALUATED');
  assert.ok(r5.warnings.includes('PARTIAL_DOMAIN_CLIPPED'));
  assertValidEvidenceInvariant(r5.evidence);

  // Row 6: EMPTY + CERTIFIED -> OUT_OF_DOMAIN + CERTIFIED (proven empty image)
  const r6 = intervalResultToComputeResult(sqrtInterval(makeInterval(-4, -1)), 'iv.sqrtEmpty');
  assert.equal(r6.ok, false);
  assert.equal(r6.status, 'OUT_OF_DOMAIN');
  assert.equal(r6.value, null);
  assert.equal(r6.evidence.tier, 'CERTIFIED');
  assertValidEvidenceInvariant(r6.evidence);

  // Row 7: INDETERMINATE -> UNKNOWN + NOT_EVALUATED
  const r7 = intervalResultToComputeResult(
    divInterval(pointInterval(0), pointInterval(0)),
    'iv.zeroByZero'
  );
  assert.equal(r7.ok, false);
  assert.equal(r7.status, 'UNKNOWN');
  assert.equal(r7.value, null);
  assert.equal(r7.evidence.tier, 'NOT_EVALUATED');
  assertValidEvidenceInvariant(r7.evidence);
});

test('vec3IntervalToComputeResult aggregates worst status and certification across (x, y, z)', () => {
  const cleanVec = makeVec3IntervalResult(
    pointInterval(1),
    makeInterval(2, 3),
    addInterval(pointInterval(0.1), pointInterval(0.2))
  );
  const okRes = vec3IntervalToComputeResult(cleanVec, 'iv.vec3.ok');
  assert.equal(okRes.ok, true);
  assert.equal(okRes.status, 'OK');
  assert.equal(okRes.evidence.tier, 'CERTIFIED');
  assert.ok(okRes.value);
  assertValidEvidenceInvariant(okRes.evidence);

  const partialVec = makeVec3IntervalResult(
    pointInterval(1),
    sqrtInterval(makeInterval(-1, 2)),
    pointInterval(3)
  );
  const partialRes = vec3IntervalToComputeResult(partialVec, 'iv.vec3.partial');
  assert.equal(partialRes.ok, false);
  assert.equal(partialRes.status, 'UNKNOWN');
  assert.equal(partialRes.evidence.tier, 'NOT_EVALUATED');
  assertValidEvidenceInvariant(partialRes.evidence);
});

test('intervalResultToComputeResult integrates sinCertified/cosCertified with Evidence and RANGE_REDUCTION_EXCEEDED', () => {
  const okTrig = intervalResultToComputeResult(
    cosCertified(makeInterval(2.09, 2.10)),
    'numerics.cosCertified'
  );
  assert.equal(okTrig.ok, true);
  assert.equal(okTrig.status, 'OK');
  assert.equal(okTrig.evidence.tier, 'CERTIFIED');
  assert.equal(okTrig.evidence.certificationProof?.proofKind, 'IEEE754_INTERVAL_THEOREM');
  assert.equal(okTrig.evidence.limitations.includes('RANGE_REDUCTION_EXCEEDED'), false);
  assertValidEvidenceInvariant(okTrig.evidence);

  const exceededTrig = intervalResultToComputeResult(
    sinCertified(pointInterval(TRIG_CERTIFIED_RANGE_LIMIT + 1)),
    'numerics.sinCertified.large'
  );
  assert.equal(exceededTrig.ok, true);
  assert.deepEqual(exceededTrig.value, { lo: -1, hi: 1 });
  assert.equal(exceededTrig.evidence.tier, 'CERTIFIED');
  assert.ok(exceededTrig.warnings.includes('RANGE_REDUCTION_EXCEEDED'));
  assert.ok(exceededTrig.evidence.limitations.includes('RANGE_REDUCTION_EXCEEDED'));
  assertValidEvidenceInvariant(exceededTrig.evidence);

  const infTrig = intervalResultToComputeResult(
    sinCertified(pointInterval(Number.POSITIVE_INFINITY)),
    'numerics.sinCertified.inf'
  );
  assert.equal(infTrig.ok, false);
  assert.equal(infTrig.status, 'UNKNOWN');
  assert.equal(infTrig.evidence.tier, 'NOT_EVALUATED');
  assertValidEvidenceInvariant(infTrig.evidence);
});
