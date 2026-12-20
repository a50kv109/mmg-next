import type {
  ImageSmoothnessStatus,
  LocusVerificationStatus,
} from './regularityEngine.js';

/**
 * Deprecated legacy locus verification status that previously conflated two distinct
 * mathematical claims:
 *   1. Confirmed parametrization/chart Jacobian rank drop.
 *   2. Independently verified smoothness of the spatial image.
 *
 * Isolated here strictly for backward-compatible migration of persisted/external records.
 * Active engine paths (`regularityEngine.ts`, `imageIntegration.ts`, `controlModels.ts`)
 * must NOT emit or branch on this literal.
 *
 * @deprecated Use `status: 'CHART_RANK_DROP_CONFIRMED'` paired with
 *   `imageSmoothnessStatus: 'IMAGE_SMOOTHNESS_UNVERIFIED'` (or independently verified
 *   `'IMAGE_SMOOTHNESS_VERIFIED'` only when supported by separate certified evidence).
 */
export type LegacyLocusVerificationStatus = 'CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE';

/**
 * @deprecated Migration input union accepting active statuses or the deprecated legacy status.
 */
export type AnyLocusVerificationStatus =
  | LocusVerificationStatus
  | LegacyLocusVerificationStatus;

export interface LegacyStatusMigrationResult {
  readonly status: LocusVerificationStatus;
  readonly imageSmoothnessStatus?: ImageSmoothnessStatus;
  readonly migratedFromLegacy: boolean;
  readonly legacyStatus?: LegacyLocusVerificationStatus;
  readonly limitations: readonly string[];
}

/**
 * Conservatively migrates a deprecated `CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE` status
 * into the separated active contract without fabricating image smoothness verification.
 *
 * - Always preserves the confirmed chart rank drop (`CHART_RANK_DROP_CONFIRMED`).
 * - Always downgrades spatial image smoothness to `IMAGE_SMOOTHNESS_UNVERIFIED`.
 * - Never promotes a legacy status to `IMAGE_SMOOTHNESS_VERIFIED`.
 *
 * @deprecated Only for migrating legacy records into the active verification schema.
 */
export function normalizeLegacyLocusVerificationStatus(
  status: AnyLocusVerificationStatus
): LegacyStatusMigrationResult {
  if (status === 'CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE') {
    return Object.freeze({
      status: 'CHART_RANK_DROP_CONFIRMED',
      imageSmoothnessStatus: 'IMAGE_SMOOTHNESS_UNVERIFIED',
      migratedFromLegacy: true,
      legacyStatus: 'CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE',
      limitations: Object.freeze([
        'LEGACY_STATUS_MIGRATED_WITHOUT_SMOOTHNESS_PROOF',
        'IMAGE_SMOOTHNESS_NOT_INDEPENDENTLY_VERIFIED',
      ]),
    });
  }

  return Object.freeze({
    status,
    migratedFromLegacy: false,
    limitations: Object.freeze([]),
  });
}
