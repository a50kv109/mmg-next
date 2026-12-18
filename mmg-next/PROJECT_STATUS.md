# MMG Next — Project Status & Capability Registry

This document maintains the canonical status registry of all modules, mathematical capabilities, and planned extensions in MMG Next.

## Status Definitions
- **IMPLEMENTED**: Code exists and is fully written in the repository.
- **TESTED**: Automated unit tests exist and pass successfully.
- **VERIFIED**: Independent mathematical or numerical verification (e.g., against rational oracles or analytical benchmarks) has been completed.
- **EXPERIMENTAL**: Implemented for research or exploratory evaluation; subject to change.
- **PLANNED**: Specified in architecture roadmap, but not yet implemented.
- **BLOCKED**: Blocked by unresolved mathematical or engineering dependencies.
- **DEPRECATED**: Superseded and no longer recommended.

---

## Capability Registry

| Capability / Module | Package | Status | Verification Level | Tests / Artifacts | Known Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Math Primitives & Contracts** | `@mmg-next/contracts` | IMPLEMENTED | TESTED & VERIFIED | `contracts.test.ts` (13 tests) | Fixed-precision type branding |
| **CanonicalStateId (SHA-256)** | `@mmg-next/contracts` | IMPLEMENTED | TESTED & VERIFIED | `canonicalStateId.test.ts` (6 vectors `TV-01`–`TV-06`) | Deterministic string serialization |
| **Evidence Lattice & Guard** | `@mmg-next/evidence` | IMPLEMENTED | TESTED & VERIFIED | `evidence.test.ts` (6 tests) | Anti-escalation enforced |
| **IEEE-754 Interval Primitives** | `@mmg-next/numerics` | IMPLEMENTED | TESTED & VERIFIED | `ieee754.test.ts` (3 tests) | Relies on IEEE-754 rounding mode support |
| **Interval Arithmetic (9-case div)** | `@mmg-next/numerics` | IMPLEMENTED | TESTED & VERIFIED | `intervalBasic.test.ts` (7 tests, >1,800 oracle checks) | Standard float64 precision limit |
| **Dual2 Automatic Differentiation** | `@mmg-next/numerics` | IMPLEMENTED | TESTED & VERIFIED | `dual2.test.ts` (7 tests, 8 benchmarks, 60 Classic R2.1 regression points) | Bivariate second-order jets ($u, v$) |
| **Static Import Boundary Checker** | root `scripts/` | IMPLEMENTED | TESTED & VERIFIED | `checkImportBoundaries.test.ts` (6 tests) | AST-based static analysis |
| **Numerical Extension (`sinCertified`, GK7_15)** | `@mmg-next/numerics` | PLANNED | UNVERIFIED | `docs/future/R1_2_NUMERICAL_EXTENSION.md` | Scheduled for R1.2 |
| **Geometry Engine (Curvature, Metrics)** | `packages/geometry` | PLANNED | UNVERIFIED | `docs/future/R2_GEOMETRY_ENGINE.md` | Scheduled for R2 |
| **Verification Engine** | `packages/verification` | PLANNED | UNVERIFIED | `docs/future/R3_VERIFICATION_ENGINE.md` | Scheduled for R3 |
| **Intersection Engine (Interval Roots)** | `packages/intersection` | PLANNED | UNVERIFIED | `docs/future/R4_INTERSECTION_ENGINE.md` | Scheduled for R4 |
| **Visualization Integration APIs** | `packages/viz` | PLANNED | UNVERIFIED | `docs/future/R5_VISUALIZATION_INTEGRATION.md` | Scheduled for R5 |
| **Research Automation Protocols** | `packages/research` | PLANNED | UNVERIFIED | `docs/future/R6_RESEARCH_AUTOMATION.md` | Scheduled for R6 |
