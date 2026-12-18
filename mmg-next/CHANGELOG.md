# Changelog

All notable changes to MMG Next will be documented in this file.

## [R1.1] - 2026-12-18
### Added
- Standalone workspace foundation (`mmg-next/`) with isolated packages `@mmg-next/contracts`, `@mmg-next/evidence`, and `@mmg-next/numerics`.
- Mathematical contracts (`mathPrimitives`, `uncertainty`, `interval`, `dual2Types`, `domain`, `topology`, `surfaceModel`, `CanonicalStateId` with SHA-256 vectors `TV-01`–`TV-06`).
- Evidence lattice and promotion guard (`@mmg-next/evidence`).
- IEEE-754 interval primitives (`nextUp`/`nextDown`, Theorem 1a) and interval arithmetic with 9-case division and BigInt rational oracle validation.
- Dual2 automatic differentiation with 8 universal analytical benchmarks and 60-point Classic R2.1 regression.
- Static import boundary & DAG cycle checker (`scripts/checkImportBoundaries.ts`).
