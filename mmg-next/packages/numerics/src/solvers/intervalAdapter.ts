import {
  makeDomainError,
  type CertificationProof,
  type ComputeResult,
  type DomainError,
  type EvidenceRecord,
  type Interval,
  type IntervalResult,
  type NumericalStatus,
  type Vec3IntervalResult,
} from '@mmg-next/contracts';
import {
  createEvidenceRecord,
  requestPromotion,
} from '@mmg-next/evidence';
import {
  float64ToHex,
  mapIntervalToNumericalStatus,
} from '../primitives/index.js';

function buildIntervalCertificateDigest(
  methodId: string,
  intervals: readonly (Interval | null)[],
  flags: readonly string[]
): string {
  const parts = intervals.map((iv) =>
    iv === null ? 'null' : `[${float64ToHex(iv.lo)},${float64ToHex(iv.hi)}]`
  );
  return `iv1:${methodId}:${parts.join('|')}:${flags.join(',')}`;
}

function buildEvidenceForInterval(
  status: 'VALID' | 'PARTIAL_DOMAIN' | 'EMPTY' | 'INDETERMINATE',
  certification: 'CERTIFIED' | 'UNCERTIFIED_FALLBACK' | 'UNKNOWN',
  flags: readonly string[],
  methodId: string,
  intervals: readonly (Interval | null)[]
): EvidenceRecord {
  if (status === 'INDETERMINATE') {
    return createEvidenceRecord({
      tier: 'NOT_EVALUATED',
      methodId,
      independenceLevel: 'SELF_CONSISTENCY',
      limitations: [...flags, 'INDETERMINATE_INTERVAL_RESULT'],
    });
  }

  if (status === 'PARTIAL_DOMAIN') {
    return createEvidenceRecord({
      tier: 'NOT_EVALUATED',
      methodId,
      independenceLevel: 'SELF_CONSISTENCY',
      limitations: [...flags, 'PARTIAL_DOMAIN_CLIPPED'],
    });
  }

  if (certification === 'UNKNOWN') {
    return createEvidenceRecord({
      tier: 'NOT_EVALUATED',
      methodId,
      independenceLevel: 'SELF_CONSISTENCY',
      limitations: [...flags, 'INTERVAL_CERTIFICATION_UNKNOWN'],
    });
  }

  if (certification === 'UNCERTIFIED_FALLBACK') {
    return createEvidenceRecord({
      tier: 'HEURISTIC',
      methodId,
      independenceLevel: 'SELF_CONSISTENCY',
      validityAssumptions: ['UNCERTIFIED_INTERVAL_FALLBACK'],
      limitations: [...flags, 'UNCERTIFIED_FALLBACK'],
    });
  }

  // certification === 'CERTIFIED' (for VALID or EMPTY)
  const limitations: string[] = [];
  if (flags.includes('OVERFLOW_BOUND')) {
    limitations.push('NON_COMPACT_OVERFLOW_BOUND');
  }
  if (flags.includes('RANGE_REDUCTION_EXCEEDED')) {
    limitations.push('RANGE_REDUCTION_EXCEEDED');
  }
  if (status === 'EMPTY') {
    limitations.push('PROVEN_EMPTY_IMAGE');
  }

  const base = createEvidenceRecord({
    tier: 'VERIFIED_NUM',
    methodId,
    independenceLevel: 'INDEPENDENT_INTERNAL',
    validityAssumptions: ['IEEE754_BINARY64_RN_THEOREM_1_AND_1A'],
    errorBound: 0,
    limitations,
  });

  const proof: CertificationProof = {
    proofKind: 'IEEE754_INTERVAL_THEOREM',
    unresolvedCount: 0,
    outwardRoundingVerified: true,
    certificateDigest: buildIntervalCertificateDigest(methodId, intervals, flags),
  };

  const promotion = requestPromotion(base, 'CERTIFIED', {
    certificationProof: proof,
    independenceLevel: 'INDEPENDENT_INTERNAL',
    errorBound: 0,
  });

  return promotion.record;
}

/**
 * Adapts a primitive IntervalResult to a high-level ComputeResult<Interval> with
 * Guard-verified EvidenceRecord strictly per R1_NUMERICAL_FOUNDATION.md §1.3 table (AUD-02, AUD-11).
 */
export function intervalResultToComputeResult(
  res: IntervalResult,
  methodId: string
): ComputeResult<Interval> {
  const status: NumericalStatus = mapIntervalToNumericalStatus(res);
  const evidence = buildEvidenceForInterval(
    res.status,
    res.certification,
    res.flags,
    methodId,
    [res.interval]
  );

  const errors: DomainError[] = [];
  const warnings: string[] = [];

  if (res.status === 'EMPTY') {
    errors.push(makeDomainError('PARAMETER_OUT_OF_RANGE', 'Interval evaluation produced empty domain'));
  } else if (res.status === 'INDETERMINATE') {
    errors.push(
      makeDomainError('NON_FINITE_INPUT', 'Interval evaluation encountered an indeterminate operation')
    );
  } else if (res.status === 'PARTIAL_DOMAIN') {
    warnings.push('PARTIAL_DOMAIN_CLIPPED');
  }

  if (res.flags.includes('OVERFLOW_BOUND')) {
    warnings.push('NON_COMPACT_OVERFLOW_BOUND');
  }
  if (res.flags.includes('SUBNORMAL_UNDERFLOW')) {
    warnings.push('SUBNORMAL_UNDERFLOW');
  }
  if (res.flags.includes('ZERO_IN_DIVISOR')) {
    warnings.push('ZERO_IN_DIVISOR');
  }
  if (res.flags.includes('RANGE_REDUCTION_EXCEEDED')) {
    warnings.push('RANGE_REDUCTION_EXCEEDED');
  }

  const ok = res.status === 'VALID' && res.interval !== null && status !== 'UNKNOWN';

  return Object.freeze({
    ok,
    status,
    value: res.interval,
    errors: Object.freeze(errors),
    warnings: Object.freeze([...new Set(warnings)].sort()),
    evidence,
  });
}

export interface Vec3IntervalValue {
  readonly x: Interval;
  readonly y: Interval;
  readonly z: Interval;
}

/**
 * Adapts a Vec3IntervalResult to ComputeResult<Vec3IntervalValue> with Guard-verified EvidenceRecord.
 */
export function vec3IntervalToComputeResult(
  vecRes: Vec3IntervalResult,
  methodId: string
): ComputeResult<Vec3IntervalValue> {
  const parts = [vecRes.x, vecRes.y, vecRes.z] as const;

  let aggregateIntervalStatus: 'VALID' | 'PARTIAL_DOMAIN' | 'EMPTY' | 'INDETERMINATE' = 'VALID';
  if (parts.some((p) => p.status === 'INDETERMINATE')) {
    aggregateIntervalStatus = 'INDETERMINATE';
  } else if (parts.some((p) => p.status === 'EMPTY')) {
    aggregateIntervalStatus = 'EMPTY';
  } else if (parts.some((p) => p.status === 'PARTIAL_DOMAIN')) {
    aggregateIntervalStatus = 'PARTIAL_DOMAIN';
  }

  const evidence = buildEvidenceForInterval(
    aggregateIntervalStatus,
    vecRes.certification,
    vecRes.flags,
    methodId,
    [vecRes.x.interval, vecRes.y.interval, vecRes.z.interval]
  );

  const errors: DomainError[] = [];
  const warnings: string[] = [];

  if (aggregateIntervalStatus === 'EMPTY') {
    errors.push(makeDomainError('PARAMETER_OUT_OF_RANGE', 'Vec3 interval evaluation produced empty domain'));
  } else if (aggregateIntervalStatus === 'INDETERMINATE') {
    errors.push(makeDomainError('NON_FINITE_INPUT', 'Vec3 interval evaluation is indeterminate'));
  } else if (aggregateIntervalStatus === 'PARTIAL_DOMAIN') {
    warnings.push('PARTIAL_DOMAIN_CLIPPED');
  }

  if (vecRes.flags.includes('OVERFLOW_BOUND')) {
    warnings.push('NON_COMPACT_OVERFLOW_BOUND');
  }
  if (vecRes.flags.includes('RANGE_REDUCTION_EXCEEDED')) {
    warnings.push('RANGE_REDUCTION_EXCEEDED');
  }

  const value: Vec3IntervalValue | null =
    vecRes.x.interval !== null && vecRes.y.interval !== null && vecRes.z.interval !== null
      ? Object.freeze({
          x: vecRes.x.interval,
          y: vecRes.y.interval,
          z: vecRes.z.interval,
        })
      : null;

  const ok = vecRes.ok && value !== null && vecRes.status !== 'UNKNOWN';

  return Object.freeze({
    ok,
    status: vecRes.status,
    value,
    errors: Object.freeze(errors),
    warnings: Object.freeze([...new Set(warnings)].sort()),
    evidence,
  });
}
