import { createHash } from 'node:crypto';
import { float64ToHex } from './mathPrimitives.js';
import type { ParameterDomainSpec } from './domain.js';
import type { QuotientTopologyData, QuotientTopologySpec } from './topology.js';
import type { SpatialTransformSpec } from './surfaceModel.js';
import {
  makeDomainError,
  makeNotEvaluatedEvidence,
  makeVerifiedContractEvidence,
  type ComputeResult,
  type DomainError,
} from './uncertainty.js';

declare const CANONICAL_STATE_ID_BRAND: unique symbol;

export type CanonicalStateId = string & { readonly [CANONICAL_STATE_ID_BRAND]: true };

export type CanonicalDomainInput = Pick<
  ParameterDomainSpec,
  'kind' | 'uMin' | 'uMax' | 'vMin' | 'vMax'
>;

export type CanonicalTopologyInput = Pick<QuotientTopologyData, 'id' | 'sides'>;

export interface CanonicalStatePayload {
  readonly contractVersion: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly domain: CanonicalDomainInput;
  readonly topology: CanonicalTopologyInput | QuotientTopologyData | QuotientTopologySpec;
  readonly params: Readonly<Record<string, unknown>>;
  readonly transforms?: readonly SpatialTransformSpec[];
}

export type CanonicalJsonValue =
  | string
  | boolean
  | null
  | { readonly $f64: string }
  | readonly CanonicalJsonValue[]
  | { readonly [key: string]: CanonicalJsonValue };

/**
 * Recursively transforms any JS value into the canonical JSON representation per
 * R1_MATHEMATICAL_CONTRACTS §2.5:
 * - finite numbers -> {"$f64":"0x..."} with -0 normalized to +0
 * - non-finite numbers -> "NaN" | "+Infinity" | "-Infinity"
 * - undefined properties & functions -> omitted
 * - object keys -> lexicographically sorted (UTF-16 code units)
 */
export function canonicalizeValue(value: unknown): CanonicalJsonValue | undefined {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'NaN';
    if (value === Infinity) return '+Infinity';
    if (value === -Infinity) return '-Infinity';
    return { $f64: float64ToHex(value) };
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'bigint') {
    return value.toString(10);
  }
  if (Array.isArray(value)) {
    const out: CanonicalJsonValue[] = [];
    for (const item of value) {
      const canon = canonicalizeValue(item);
      out.push(canon === undefined ? null : canon);
    }
    return out;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const out: Record<string, CanonicalJsonValue> = {};
    for (const key of keys) {
      const canon = canonicalizeValue(record[key]);
      if (canon !== undefined) {
        out[key] = canon;
      }
    }
    return out;
  }
  return undefined;
}

/**
 * Extracts only the deterministic declarative fields of CanonicalStatePayload
 * (stripping domain.contractVersion, topology.intrinsicInvariants, and methods like mapAcrossSeam)
 * and produces the compact UTF-8 canonical JSON string.
 */
export function serializeCanonicalPayload(payload: CanonicalStatePayload): string {
  const declarative = {
    contractVersion: payload.contractVersion,
    domain: {
      kind: payload.domain.kind,
      uMin: payload.domain.uMin,
      uMax: payload.domain.uMax,
      vMin: payload.domain.vMin,
      vMax: payload.domain.vMax,
    },
    modelId: payload.modelId,
    modelVersion: payload.modelVersion,
    params: payload.params,
    topology: {
      id: payload.topology.id,
      sides: payload.topology.sides,
    },
    transforms: payload.transforms ?? [],
  };

  const canonicalized = canonicalizeValue(declarative);
  return JSON.stringify(canonicalized);
}

/**
 * Computes the deterministic SHA-256 CanonicalStateId ('mmg1:<64-hex>') per AUD-03.
 */
export function computeCanonicalStateId(payload: CanonicalStatePayload): CanonicalStateId {
  const canonicalJson = serializeCanonicalPayload(payload);
  const digest = createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
  return `mmg1:${digest}` as CanonicalStateId;
}

/**
 * Total, non-throwing variant of computeCanonicalStateId that validates structural
 * fields and rejects malformed/empty payloads with OUT_OF_DOMAIN.
 */
export function computeCanonicalStateIdSafe(
  payload: CanonicalStatePayload | null | undefined
): ComputeResult<CanonicalStateId> {
  const methodId = 'contracts.computeCanonicalStateIdSafe';
  const errors: DomainError[] = [];

  if (!payload || typeof payload !== 'object') {
    errors.push(makeDomainError('PARAMETER_OUT_OF_RANGE', 'CanonicalStatePayload must be a non-null object'));
  } else {
    if (typeof payload.contractVersion !== 'string' || payload.contractVersion.trim().length === 0) {
      errors.push(makeDomainError('PARAMETER_OUT_OF_RANGE', 'contractVersion must be a non-empty string', 'contractVersion'));
    }
    if (typeof payload.modelId !== 'string' || payload.modelId.trim().length === 0) {
      errors.push(makeDomainError('PARAMETER_OUT_OF_RANGE', 'modelId must be a non-empty string', 'modelId'));
    }
    if (typeof payload.modelVersion !== 'string' || payload.modelVersion.trim().length === 0) {
      errors.push(makeDomainError('PARAMETER_OUT_OF_RANGE', 'modelVersion must be a non-empty string', 'modelVersion'));
    }
    if (!payload.domain || typeof payload.domain !== 'object') {
      errors.push(makeDomainError('INVALID_DOMAIN_BOUNDS', 'domain is required', 'domain'));
    } else {
      const { uMin, uMax, vMin, vMax } = payload.domain;
      if (!Number.isFinite(uMin) || !Number.isFinite(uMax) || !Number.isFinite(vMin) || !Number.isFinite(vMax)) {
        errors.push(makeDomainError('NON_FINITE_INPUT', 'domain bounds must be finite', 'domain'));
      } else if (!(uMin < uMax) || !(vMin < vMax)) {
        errors.push(makeDomainError('INVALID_DOMAIN_BOUNDS', 'domain bounds must satisfy uMin < uMax and vMin < vMax', 'domain'));
      }
    }
    if (
      !payload.topology ||
      typeof payload.topology !== 'object' ||
      typeof payload.topology.id !== 'string' ||
      payload.topology.id.trim().length === 0 ||
      !payload.topology.sides ||
      typeof payload.topology.sides !== 'object'
    ) {
      errors.push(makeDomainError('INVALID_TOPOLOGY_SPEC', 'declarative topology { id, sides } is required', 'topology'));
    }
    if (!payload.params || typeof payload.params !== 'object' || Array.isArray(payload.params)) {
      errors.push(makeDomainError('PARAMETER_OUT_OF_RANGE', 'params must be a plain record object', 'params'));
    }
  }

  if (errors.length > 0 || !payload) {
    return Object.freeze({
      ok: false,
      status: 'OUT_OF_DOMAIN',
      value: null,
      errors: Object.freeze(errors),
      warnings: Object.freeze([]),
      evidence: makeNotEvaluatedEvidence(methodId, ['INVALID_CANONICAL_STATE_PAYLOAD']),
    });
  }

  const id = computeCanonicalStateId(payload);
  return Object.freeze({
    ok: true,
    status: 'OK',
    value: id,
    errors: Object.freeze([]),
    warnings: Object.freeze([]),
    evidence: makeVerifiedContractEvidence(methodId, ['CANONICAL_SHA256_SERIALIZATION_MMG1']),
  });
}
