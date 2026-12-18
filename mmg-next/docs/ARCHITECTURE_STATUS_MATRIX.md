# MMG Next — Architecture Status Matrix

| Component / Subsystem | Architectural Tier | Implementation Status | Verification Level | Evidence / Artifacts |
| :--- | :--- | :--- | :--- | :--- |
| **`@mmg-next/contracts`** | Tier 1 (Core) | IMPLEMENTED | TESTED & VERIFIED | `contracts.test.ts`, `canonicalStateId.test.ts` (13 tests) |
| **`@mmg-next/evidence`** | Tier 1 (Core) | IMPLEMENTED | TESTED & VERIFIED | `evidence.test.ts` (6 tests) |
| **`@mmg-next/numerics`** | Tier 1 (Core) | IMPLEMENTED | TESTED & VERIFIED | `ieee754.test.ts`, `intervalBasic.test.ts`, `dual2.test.ts` (25 tests, >1,800 oracle checks, Classic regression) |
| **Import Boundary Checker** | Tier 1 (Core) | IMPLEMENTED | TESTED & VERIFIED | `checkImportBoundaries.test.ts` (6 tests, 0 violations) |
| **Möbius Geometric Model** | Tier 2 (Models) | PLANNED / SPECIFIED | UNVERIFIED | Interface specified in `docs/GEOMETRIC_MODEL_INTERFACE.md` (Not yet integrated with core at runtime) |
| **Sphere / Torus Models** | Tier 2 (Models) | PLANNED | UNVERIFIED | Roadmap R2 |
| **Möbius Classic Stand** | Tier 3 (Apps) | IMPLEMENTED (Historical) | HISTORICAL VERIFICATION ONLY (Classic R2.1) | Legacy codebase + read-only regression fixtures (`fixtures/classic-regression/`, SHA-256 `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`). *Does not imply geometric model adapter verification.* |
| **Möbius Refactored Stand** | Tier 3 (Apps) | PLANNED | UNVERIFIED | Roadmap R5 |
