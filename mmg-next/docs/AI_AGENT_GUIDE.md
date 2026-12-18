# MMG Next — AI Agent Development Guide

Welcome, AI Agent. If you are reading this document, you have been assigned to develop, maintain, or extend **MMG Next — Universal Mathematical Geometry Core**.

## 1. Architectural Mandates
1. **Never Depend on MMG Classic:** MMG Next is an independent mathematical core. Do not import code from `src/` or any legacy folders outside `mmg-next/`.
2. **Strict Package Boundaries:** Maintain the unidirectional dependency DAG (`contracts` $\leftarrow$ `evidence` $\leftarrow$ `numerics`). Verify with `npx tsx scripts/checkImportBoundaries.ts`.
3. **No Hidden NaN or Unverified Shortcuts:** All numerical functions must handle singularities and boundaries explicitly via `Dual2Status` or interval status flags. Never suppress errors with hidden `NaN` or unverified defaults.
4. **Preserve Mathematical Tests:** Never weaken, disable, or delete existing tests (44/44 tests must always pass).
5. **Evidence Guard Integrity:** Do not bypass the Evidence promotion guard (`@mmg-next/evidence`). Proofs and certifications must satisfy lattice axioms.

## 2. Required Reading Sequence
Before making any code modifications, you MUST read:
1. `README.md`
2. `ARCHITECTURE.md`
3. `PROJECT_STATUS.md`
4. Relevant specifications in `docs/specifications/`
5. The latest implementation report in `mmg-next/R1_1_IMPLEMENTATION_REPORT.md`

## 3. How to Add a New Geometric Model
Refer to `docs/GEOMETRIC_MODEL_INTERFACE.md`. Implement `SurfaceModel<P>` from `@mmg-next/contracts` without modifying core numerical libraries.
