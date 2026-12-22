# MMG Next — Project Status & Capability Registry

This document maintains the canonical capability registry of modules, implemented packages, verification grounds, and planned architectural evolutions in `mmg-next/`.

> **Historical Classic Stand:** Status of the legacy `mobius-geometry-stand` (`2.4.0-r2.1` + Stage 3A) is maintained separately in [`../docs/PROJECT_STATUS.md`](../docs/PROJECT_STATUS.md).

## Canonical Status Definitions
- **`IMPLEMENTED`**: Source code exists in the repository with typed module exports. *(Does NOT by itself imply verification.)*
- **`VERIFIED`**: Confirmed by explicitly cited automated tests, independent mathematical oracles/benchmarks, and/or reproducible CI runs.
- **`PARTIALLY IMPLEMENTED`**: Some specified components or sub-layers exist in code while sibling parts remain unimplemented.
- **`SPECIFIED`**: Formalized in a design/architecture specification document, without runtime code yet.
- **`PLANNED`**: Scheduled in the roadmap, without a complete implementation yet.
- **`RESEARCH`**: Exploratory architectural/mathematical research (e.g., `Z-01`–`Z-04`), not yet ready for production runtime claims.

---

## Verification Baseline Summary
- **Confirmed on GitHub `main` (M3.1.3-A):** Commit `487005938c66876c229251985a6c71e18a8cae8c`, GitHub Actions Run #16 (`SUCCESS`, **83/83 tests** across `contracts`, `evidence`, `numerics`, `topology`, `geometry`, and boundary checks).
- **Local Workspace State (`M3.1.3-B.1`–`B.3`):** Present in this workspace snapshot (**91 tests across 13 test files**). Because those B.1–B.3 hardening edits have not yet undergone independent clean-clone verification against GitHub `main`, they are recorded below as **`IMPLEMENTED` (local M3.1.3-B.3; pending independent clean-clone audit)** rather than unconditionally `VERIFIED` on `main`.

---

## Capability Registry

| Capability / Module | Package / Location | Status | Verification Basis & Evidence | Known Gaps / Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Math Primitives, Domain/Map/Image Separation, `SurfaceModel`, `CanonicalStateId`, `stubs`** | `@mmg-next/contracts` | `IMPLEMENTED` / `VERIFIED` (M3.1.3-A CI) | `canonicalStateId.test.ts` (7, incl. `TV-01`–`TV-06`), `contracts.test.ts` (6), `domainImageSeparation.test.ts` (7) — **20 tests** in local snapshot | `stubs.ts` retains placeholder interfaces (`IntersectionEngineContract`, `ClassificationEngineContract`); does not yet implement `CoreObject` v1.0 |
| **Evidence Lattice, Promotion Guard & Theorem Registry** | `@mmg-next/evidence` (`lattice.ts`, `guard.ts`) | `IMPLEMENTED` (M3.1.3-A `VERIFIED`; B.3 local) | GitHub CI Run #16 verified M3.1.3-A baseline; local `evidence.test.ts` (**10 tests**) covers B.3 `PromotedEvidenceProvenance` WeakMap + `claimBindingDigest` | Local B.3 hardening requires independent clean-clone verification |
| **IEEE-754 & Basic Interval Arithmetic (9-case div)** | `@mmg-next/numerics` (`primitives/ieee754.ts`, `intervalBasic.ts`, `solvers/intervalAdapter.ts`) | `IMPLEMENTED` / `VERIFIED` | `ieee754.test.ts` (3), `intervalBasic.test.ts` (7, >1,800 BigInt rational oracle checks), `intervalAdapter.test.ts` (3) — **13 tests** + CI Run #16 | Standard `float64` precision floor |
| **Certified Trig & Interval First-Order AD (`IntervalDual1`)** | `@mmg-next/numerics` (`primitives/intervalTrig.ts`, `intervalDual1.ts`) | `IMPLEMENTED` / `VERIFIED` (M3.1.3-A CI) | `intervalTrig.test.ts` (7), `intervalDual1.test.ts` (4) — **11 tests** + CI Run #16 | Trigonometric range bounded by `TRIG_CERTIFIED_RANGE_LIMIT` |
| **Dual2 Second-Order Automatic Differentiation** | `@mmg-next/numerics` (`primitives/dual2.ts`) | `IMPLEMENTED` / `VERIFIED` | `dual2.test.ts` (**7 tests**, 8 analytical benchmarks, 60-point Classic R2.1 regression with $\text{relErr} \le 1\text{e-}14$) + CI Run #16 | Bivariate jets $(u, v)$ only |
| **Exact Cellular Complexes, Homology & Vertex Links** | `@mmg-next/topology` (`cellComplex`, `chainComplex`, `exactLinearAlgebra`, `homology`, `vertexLink`, `imageIntegration`) | `IMPLEMENTED` / `VERIFIED` (M3.1.3-A CI) | `topology.test.ts` (**9 tests** verifying exact $\mathbb{Q}/\mathbb{Z}_2$ rank, $\partial_1 \circ \partial_2 = 0$, Betti numbers, vertex links) + CI Run #16 | 2D cell complexes integrated with `ImageModel`; 3D complexes not yet added |
| **Differential Metrics, Regularity Engine, Legacy Isolation & Control Models** | `@mmg-next/geometry` (`differentialMetrics`, `regularityEngine`, `legacyCompat`, `imageIntegration`, `controlModels`) | `IMPLEMENTED` (M3.1.3-A `VERIFIED`; B.1–B.3 local) | GitHub CI Run #16 verified M3.1.3-A (`83/83`); local `geometry.test.ts` (**13 tests**) covers B.1–B.3 legacy isolation & multi-proof claim-bound smoothness | Control models cover Sphere, Torus family, Klein Figure-8; local B.1–B.3 edits await clean-clone audit on `main` |
| **7-Layer Static Import Boundary Checker** | `scripts/checkImportBoundaries.ts` | `IMPLEMENTED` / `VERIFIED` | `checkImportBoundaries.test.ts` (**8 tests**), enforced in GitHub CI (`npm run typecheck` & `npm run test`) | Reserves `numerics/root` slot, which is currently empty |
| **Adaptive Quadrature (`GK7_15`), `numerics/root`, SymPy/mpmath Oracles** | `@mmg-next/numerics` (`root/` — absent) | `SPECIFIED` / `PLANNED` | Described in `docs/future/R1_2_NUMERICAL_EXTENSION.md` | Not implemented in current workspace |
| **Intersection & Classification Engines (`stubs.ts`)** | `packages/contracts/src/stubs.ts` (interfaces only) | `SPECIFIED` / `PLANNED` | Interfaces in `stubs.ts`; design notes in `docs/future/R3_VERIFICATION_ENGINE.md` & `docs/future/R4_INTERSECTION_ENGINE.md` | No runtime packages exist (`@mmg-next/intersection` / `verification` are still blocked in `checkImportBoundaries.ts`) |
| **Möbius `SurfaceModel` Adapter & Refactored Stand** | `docs/MOBIUS_REFERENCE_MODEL.md` | `SPECIFIED` / `PLANNED` | Design docs (`docs/MOBIUS_REFERENCE_MODEL.md`, `docs/future/R5_VISUALIZATION_INTEGRATION.md`); Classic fixtures in `fixtures/classic-regression/` | No Möbius `SurfaceModel` adapter implemented in `mmg-next/` |
| **MMG Core v1.0 Architecture (`CoreObject`, split `VerificationRecord`/`EvidenceRecord`, `WorkspaceContext`, `PatternLibrary`, 3 SPIs)** | `docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md` | `SPECIFIED` / `RESEARCH` | Architectural baseline `Z-01.1`–`Z-01.3` documented in `docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md` | Preceded by `Z-01`–`Z-04` experiments; **no v1.0 runtime implementation exists** |

