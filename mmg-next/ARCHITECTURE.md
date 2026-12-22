# MMG Next — Architecture Specification (Current Codebase & Target Evolution)

> **Scope Note:** Sections 1–4 document the **actual implemented architecture** of the five packages currently in `mmg-next/packages/`. Section 5 defines the relationship to the **target `MMG Core v1.0` architecture** specified in [`docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`](docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md), which is **SPECIFIED (not yet implemented)**.

---

## 1. Architectural Philosophy (Current Transitional Codebase)
MMG Next is built on the separation between a universal headless mathematical kernel and domain-specific geometric models and stands:

$$\text{DomainModel} \xrightarrow{\text{GeometryMap}} \text{ImageModel}$$

The current codebase provides rigorous numerical, topological, differential-geometric, and evidence-tracking primitives without coupling to React, Three.js, Vite, or the legacy Classic `src/` codebase.

---

## 2. Package Topology & 7-Layer Import Boundaries

MMG Next currently comprises **five workspace packages** governed by a strict 7-layer acyclic dependency DAG checked by `scripts/checkImportBoundaries.ts`:

```text
                    @mmg-next/contracts (Layer 1 — Leaf)
                       ▲          ▲            ▲
                       │          │            │
         @mmg-next/evidence    numerics/    @mmg-next/topology
             (Layer 2)        primitives       (Layer 6)
                 ▲             (Layer 3)           ▲
                 │                 ▲               │
                 └──────┬──────────┘               │
                        │                          │
                 numerics/solvers                  │
                    (Layer 4)                      │
                        ▲                          │
                        │   [numerics/root: Layer 5 — reserved, empty]
                        │                          │
                        └──────────┬───────────────┘
                                   │
                          @mmg-next/geometry
                              (Layer 7)
```

> Note: `scripts/checkImportBoundaries.ts` permits `geometry` to import `contracts`, `evidence`, `numerics/primitives`, `numerics/solvers`, `numerics/root`, and `topology` (currently `geometry` imports `contracts`, `evidence`, `numerics` — `topology` runs as an independent branch over `contracts`/`evidence`). The `numerics/root` layer slot is reserved in the AST checker (`LayerId`) and is not yet populated on disk.

### Actual Package Inventory

1. **`@mmg-next/contracts`** (`packages/contracts/src/`)
   - Zero internal workspace dependencies (uses `node:crypto` for canonical SHA-256 hashing).
   - Modules: `version.ts`, `mathPrimitives.ts`, `evidence.ts`, `uncertainty.ts`, `interval.ts`, `intervalDual1Types.ts`, `dual2Types.ts`, `domain.ts`, `topology.ts`, `domainModel.ts`, `surfaceModel.ts`, `geometryMap.ts`, `imageModel.ts`, `canonicalStateId.ts`, `stubs.ts`.
   - Enforces structural separation between `DomainModel`, `GeometryMap` (including `DeclaredSingularityLocus`), and `ImageModel` (`ImageStratum`, `VertexLinkDescriptor`, `PreimageFiberDescriptor`, `ImageStateId`).
   - `stubs.ts` defines transitional contract interfaces including `IntersectionEngineContract` and `ClassificationEngineContract` (no runtime intersection/classification packages exist yet).

2. **`@mmg-next/evidence`** (`packages/evidence/src/`)
   - Depends only on `@mmg-next/contracts`.
   - Modules: `lattice.ts`, `guard.ts`, `index.ts`.
   - Implements certification tiers (`NOT_EVALUATED < EMPIRICAL < ANALYTICAL < PROVED < CERTIFIED`), independence levels, `EvidenceClaimScope`, anti-escalation promotion rules, `createFrozenTheoremRegistry`, and (in the local M3.1.3-B.3 snapshot) `PromotedEvidenceProvenance` WeakMap + `claimBindingDigest` verification.

3. **`@mmg-next/numerics`** (`packages/numerics/src/`)
   - Depends on `@mmg-next/contracts` and `@mmg-next/evidence`.
   - **`primitives/`**:
     - `ieee754.ts` (`nextUp`, `nextDown`, directed rounding helpers, hex bit inspection);
     - `intervalBasic.ts` (9-case division, Theorem 1a underflow handling, BigInt rational oracle coverage);
     - `intervalTrig.ts` (`sinCertified`, `cosCertified`, `TRIG_CERTIFIED_RANGE_LIMIT`);
     - `intervalDual1.ts` (bivariate interval first-order automatic differentiation);
     - `dual2.ts` (bivariate second-order `Dual2` automatic differentiation with explicit `Dual2Status` checks).
   - **`solvers/`**: `intervalAdapter.ts` (bridges raw interval results to `ComputeResult` + `EvidenceRecord`).
   - **`root/`**: *Reserved in `checkImportBoundaries.ts`; directory and root-finding / `GK7_15` quadrature solvers are NOT yet implemented.*

4. **`@mmg-next/topology`** (`packages/topology/src/`)
   - Depends only on `node:crypto`, `@mmg-next/contracts`, and `@mmg-next/evidence`.
   - Modules: `cellComplex.ts`, `chainComplex.ts`, `exactLinearAlgebra.ts` (exact matrix rank over $\mathbb{Q}$ and $\mathbb{Z}_2$), `homology.ts` (cellular homology and Betti numbers $b_0, b_1, b_2$), `vertexLink.ts` (manifold/boundary/singular link analysis), `imageIntegration.ts` (`buildImageModelFromCellComplexAnalysis`).

5. **`@mmg-next/geometry`** (`packages/geometry/src/`)
   - Depends on `node:crypto`, `@mmg-next/contracts`, `@mmg-next/evidence`, and `@mmg-next/numerics`.
   - Modules:
     - `differentialMetrics.ts` (pointwise and interval Jacobian, First Fundamental Form, rank bounds, regularity indicators);
     - `regularityEngine.ts` (`analyzeMapRegularity`, block subdivision, image smoothness claim binding & multi-proof resolution, discrepancy reporting);
     - `legacyCompat.ts` (isolates legacy `CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE` status from pure `DEGENERATE` chart verdicts);
     - `imageIntegration.ts` (`buildImageModelFromRegularityAnalysis`);
     - `controlModels.ts` (control models: Sphere, Torus family including spindle/horn/ring transitions, and Klein Figure-8).

6. **`scripts/checkImportBoundaries.ts`**
   - Static TypeScript AST boundary checker enforcing the 7-layer DAG, blocking forbidden external/UI imports (`react`, `three`, `vite`, `mobius-geometry-stand`), and rejecting cycles.

---

## 3. Mathematical Semantics Currently Implemented

- **Explicit Failure & Singularity Propagation:** `Dual2Status`, `IntervalStatus`, `DomainError`, and `BlockRegularityClass` prevent silent `NaN` swallowing.
- **Chart Degeneracy vs. Spatial Image Smoothness Separation (M3.1.3-B):** A confirmed coordinate chart singularity (e.g., Sphere pole) does not by itself prove spatial image smoothness; independent proof provenance is required, while legacy status names are isolated inside `legacyCompat.ts`.
- **Exact Combinatorial Topology:** Boundary operators $\partial_2, \partial_1$ are checked for $\partial_1 \circ \partial_2 = 0$, and Betti numbers are computed via exact integer/rational/$\mathbb{Z}_2$ linear algebra rather than floating-point rank estimation.

---

## 4. Decoupling from MMG Classic
MMG Classic (`src/`, `mobius-geometry-stand`) is a separate historical codebase. MMG Next imports zero files from Classic. Classic R2.1 numerical samples are retained strictly as read-only regression fixtures (`fixtures/classic-regression/`, SHA-256 `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`).

---

## 5. Target Next Architectural Level: MMG Core v1.0 (`SPECIFIED`)
The current 5-package architecture operates primarily over 2D parametric maps (`SurfaceModel<P>`, `DomainModel -> GeometryMap -> ImageModel`). The agreed target evolution (**MMG Core v1.0**, see [`docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`](docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md)) generalizes MMG Next into a compact universal **2D and 3D** mathematical core built on:
- immutable `CoreObject`s with multiple simultaneous, separately versioned representations;
- decoupled `VerificationRecord` and `EvidenceRecord` entities;
- `Workspace / Query Context` for iterative exploration;
- four orthogonal check outcomes (`CONFIRMED`, `REFUTED`, `UNDECIDED`, `DEGENERATE_OR_UNDEFINED`) paired with `targetScope` and `claimKind` plus stratified mixed-region analysis;
- a cumulative `Pattern Library` (`UNVERIFIED_HEURISTIC`, `VERIFIED_ALGORITHM`, `MATHEMATICAL_THEOREM`); and
- three extension SPIs (`ObjectAdapter`, `MathOracle`, `KnowledgePack`).

These MMG Core v1.0 constructs are **SPECIFIED** only and are scheduled after subsystem verification and `Z-01`–`Z-04` research experiments (see [`ROADMAP.md`](ROADMAP.md)).

