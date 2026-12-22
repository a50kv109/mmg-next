# MMG Next — Development Roadmap

> **Note:** Future phases (`Z-01`–`Z-04`, `MMG Core v1.0`, `R3`–`R6`) are **`SPECIFIED` / `PLANNED` / `RESEARCH`** only and are **not** implemented yet.

---

## Phase 1 — Current Baseline: Five-Package MMG Next Core (`IMPLEMENTED` / M3.1.3-A `VERIFIED`)
- **Packages Present in `mmg-next/packages/`:**
  1. `@mmg-next/contracts` (math primitives, `DomainModel` / `GeometryMap` / `ImageModel` separation, `SurfaceModel`, `CanonicalStateId`, transitional stubs)
  2. `@mmg-next/evidence` (certification lattice, promotion guard, theorem registry, claim-binding provenance)
  3. `@mmg-next/numerics` (`ieee754`, `intervalBasic`, `intervalTrig`, `intervalDual1`, `dual2`, `intervalAdapter`)
  4. `@mmg-next/topology` (2D cell/chain complexes, exact $\mathbb{Q}/\mathbb{Z}_2$ linear algebra, cellular homology, vertex links)
  5. `@mmg-next/geometry` (differential metrics, block regularity engine, legacy status isolation, Sphere/Torus/Klein control models)
- **Boundary Enforcement:** 7-layer static AST dependency validator (`scripts/checkImportBoundaries.ts`).
- **Verification Status:** M3.1.3-A verified on GitHub `main` (`487005938c66876c229251985a6c71e18a8cae8c`, CI Run #16, `83/83`); local M3.1.3-B.1–B.3 hardening (`91` tests across 13 files) awaits independent clean-clone verification.

---

## Phase 2 — Strengthening & Verification of Existing Subsystems (`PLANNED`)
- Complete independent clean-clone verification and CI synchronization of M3.1.3-B.3 provenance hardening in `@mmg-next/evidence` and `@mmg-next/geometry`.
- Implement remaining numerical extensions originally scoped for `R1.2`/`R2`:
  - Populate `numerics/src/root/` (certified interval Newton / root bracketing);
  - Adaptive Gauss-Kronrod quadrature (`GK7_15`);
  - External oracle cross-checks (`SymPy` / `mpmath`);
  - Expand curvature / fundamental form invariants and runtime `IntersectionEngine` (`R3`) / `ClassificationEngine` (`R4`) foundations where needed.

---

## Phase 3 — Exploratory Research Experiments `Z-01`–`Z-04` (`RESEARCH`)
- Validate design hypotheses behind [`docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`](docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md) through targeted experiments (`Z-01`–`Z-04`):
  - multi-representation object modeling without mutating `CoreObject`;
  - separating `GEOMETRIC_CONDITION` vs `ZERO_SET_EXISTENCE` and characterizing failure/degeneracy loci;
  - stratified mixed-regime handling (`CONFIRMED`, `REFUTED`, `UNDECIDED`, `DEGENERATE_OR_UNDEFINED`);
  - pattern extraction and promotion guard workflows (`UNVERIFIED_HEURISTIC` → `VERIFIED_ALGORITHM` → `MATHEMATICAL_THEOREM`).

---

## Phase 4 — Gradual Implementation of MMG Core v1.0 (`SPECIFIED` / `PLANNED`)
- Introduce core constructs from [`docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`](docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md) incrementally over the verified 5-package foundation:
  1. Immutable `CoreObject` and separate versioned `RepresentationRecord`s (`Coordinate`, `Constructive`, `Parametric`, `Implicit`, `Combinatorial`);
  2. Strict split between `VerificationRecord` and `EvidenceRecord`, plus `Workspace / Query Context`;
  3. 4-outcome verification semantics with orthogonal `targetScope` (`SINGLE_OBJECT`, `FAMILY_EXISTENCE`, `FAMILY_UNIVERSAL`) and `claimKind`, including stratified mixed configurations;
  4. `Pattern Library` registry with explicit 3-tier status discipline;
  5. Extension SPIs: `ObjectAdapter`, `MathOracle`, and `KnowledgePack`.

---

## Phase 5 — Specialized 2D and 3D Research Stands Built on MMG Core (`PLANNED`)
- Connect domain adapters via `ObjectAdapter` and `KnowledgePack` (including a formal MMG Next Möbius adapter corresponding to `R5`, plus new 2D/3D geometric domains).
- Develop specialized interactive research stands (`R6` / Tier 3) consuming MMG Core v1.0 cleanly without duplicating mathematical or verification logic inside UI codebases.

