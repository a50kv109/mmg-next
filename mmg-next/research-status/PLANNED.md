# Status: PLANNED / SPECIFIED / RESEARCH

The following items are **not** yet implemented in `mmg-next/`:

- **Remaining Numerical Extensions (`PLANNED` / `SPECIFIED`):** `numerics/src/root/` (certified interval root solvers), adaptive Gauss-Kronrod quadrature (`GK7_15`), external oracle bridge (`SymPy` / `mpmath`).
- **Intersection & Classification Engines (`SPECIFIED` / `PLANNED`):** Runtime implementations for `IntersectionEngineContract` (`R3`) and `ClassificationEngineContract` (`R4`), currently only interface stubs in `packages/contracts/src/stubs.ts`.
- **Exploratory Experiments `Z-01`–`Z-04` (`RESEARCH`):** Validation of multi-representation `CoreObject`s, `ZERO_SET_EXISTENCE` vs `GEOMETRIC_CONDITION`, stratified mixed-regime verdicts, and Pattern Library workflows.
- **MMG Core v1.0 Architecture (`SPECIFIED` — see [`../docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`](../docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md)):**
  - Immutable `CoreObject` + separate versioned `RepresentationRecord`s (2D & 3D);
  - Split `VerificationRecord` and `EvidenceRecord` + `Workspace / Query Context`;
  - Four orthogonal outcomes (`CONFIRMED`, `REFUTED`, `UNDECIDED`, `DEGENERATE_OR_UNDEFINED`) with `targetScope` and `claimKind`;
  - `Pattern Library` (`UNVERIFIED_HEURISTIC`, `VERIFIED_ALGORITHM`, `MATHEMATICAL_THEOREM`);
  - Three SPIs: `ObjectAdapter`, `MathOracle`, `KnowledgePack`.
- **Tier 2 & Tier 3 Adapters / Stands (`PLANNED`):** Formal MMG Next Möbius `SurfaceModel` adapter (`R5`) and specialized 2D/3D interactive research stands (`R6`).

