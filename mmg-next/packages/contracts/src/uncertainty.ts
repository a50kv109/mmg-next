import type { EvidenceRecord } from './evidence.js';
import { CONTRACT_VERSION } from './version.js';

export type NumericalStatus =
  | 'OK'
  | 'DEGRADED_CONDITIONING'
  | 'SINGULAR_OR_DEGENERATE'
  | 'OUT_OF_DOMAIN'
  | 'BUDGET_EXHAUSTED'
  | 'UNKNOWN';

export type DomainErrorCode =
  | 'NON_FINITE_INPUT'
  | 'PARAMETER_OUT_OF_RANGE'
  | 'TOPOLOGY_PARAM_CONFLICT'
  | 'INVALID_DOMAIN_BOUNDS'
  | 'INVALID_TOPOLOGY_SPEC'
  | 'INVALID_IMAGE_MODEL'
  | 'DISCONTINUOUS_SEAM'
  | 'UNVALIDATED_PARAMS';

export interface DomainError {
  readonly code: DomainErrorCode;
  readonly field?: string;
  readonly message: string;
}

export interface ComputeResult<T> {
  readonly ok: boolean;
  readonly status: NumericalStatus;
  readonly value: T | null;
  readonly errors: readonly DomainError[];
  readonly warnings: readonly string[];
  readonly evidence: EvidenceRecord;
}

export function makeDomainError(code: DomainErrorCode, message: string, field?: string): DomainError {
  const err: DomainError =
    field !== undefined ? { code, field, message } : { code, message };
  return Object.freeze(err);
}

export function makeNotEvaluatedEvidence(methodId: string, limitations: readonly string[]): EvidenceRecord {
  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    tier: 'NOT_EVALUATED',
    methodId,
    independenceLevel: 'SELF_CONSISTENCY',
    validityAssumptions: Object.freeze([]),
    limitations: Object.freeze([...limitations]),
  });
}

export function makeVerifiedContractEvidence(
  methodId: string,
  assumptions: readonly string[],
  limitations: readonly string[] = []
): EvidenceRecord {
  return Object.freeze({
    contractVersion: CONTRACT_VERSION,
    tier: 'VERIFIED_NUM',
    methodId,
    independenceLevel: 'SELF_CONSISTENCY',
    validityAssumptions: Object.freeze([...assumptions]),
    errorBound: 0,
    limitations: Object.freeze([...limitations]),
  });
}
