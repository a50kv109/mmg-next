# MMG Next — AI Agent Development Guide

Welcome, AI Agent. If you are reading this document, you have been assigned to document, verify, maintain, or extend **MMG Next — Universal Mathematical Geometry Core**.

## 1. Architectural Mandates
1. **Never Depend on MMG Classic:** MMG Next is an independent mathematical core. Do not import code from `src/` or any legacy folders outside `mmg-next/`.
2. **Strict 7-Layer Package Boundaries:** Maintain the acyclic dependency DAG across the five packages (`contracts`, `evidence`, `numerics/primitives`, `numerics/solvers`, `numerics/root`, `topology`, `geometry`). Verify with `npm --prefix mmg-next run check:boundaries`.
3. **No Hidden NaN or Unverified Shortcuts:** All numerical functions must handle singularities and boundaries explicitly via `Dual2Status`, interval status flags, or `BlockRegularityClass`. Never suppress errors with hidden `NaN` or conflate chart degeneracy with spatial image smoothness.
4. **Preserve & Audit Tests Honestly:** Never weaken, disable, or delete existing tests. Distinguish verified CI baselines (M3.1.3-A `83/83` on GitHub `main`) from unverified local changes (M3.1.3-B.1–B.3 `91` tests in the local workspace).
5. **Evidence Guard Integrity:** Do not bypass the Evidence promotion guard (`@mmg-next/evidence`). Proofs and certifications must satisfy lattice axioms and claim-binding invariants.

## 2. Required Reading Sequence
Before making architectural or code modifications, read:
1. `mmg-next/README.md`
2. `mmg-next/ARCHITECTURE.md`
3. `mmg-next/PROJECT_STATUS.md`
4. `mmg-next/ROADMAP.md`
5. `mmg-next/docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md` *(target v1.0 architecture — not yet implemented)*
6. `mmg-next/docs/ARCHITECTURE_STATUS_MATRIX.md`
7. `mmg-next/R1_1_IMPLEMENTATION_REPORT.md` *(historical R1.1 snapshot)*

## 3. How to Connect a Geometric Model
Refer to `mmg-next/docs/GEOMETRIC_MODEL_INTERFACE.md` and `mmg-next/docs/GEOMETRIC_MODEL_INTEGRATION_GUIDE.md` for current `SurfaceModel<P>` / `DomainModel -> GeometryMap` integration (`@mmg-next/contracts`). Target future adapters (`ObjectAdapter` SPI) are specified in `mmg-next/docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`.

