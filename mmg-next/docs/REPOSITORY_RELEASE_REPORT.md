# MMG Next — Repository Release & Release Report

## 1. Repository Identity
- **Repository Name:** `mmg-next`
- **Full Title:** MMG Next — Universal Mathematical Geometry Core
- **Description:** Universal mathematical core for parametric geometry, numerical computation, verification, and future geometry research environments.
- **Visibility:** Public (Pending GitHub push)

## 2. Transferred Packages (R1.1)
- `@mmg-next/contracts`: Pure math primitives, interval types, topology, surface model contracts, and SHA-256 `CanonicalStateId`.
- `@mmg-next/evidence`: Certification lattice and promotion guard.
- `@mmg-next/numerics`: IEEE-754 primitives, interval arithmetic (9-case division, BigInt rational oracle), and `Dual2` automatic differentiation (8 benchmarks, 60 Classic R2.1 regression points).

## 3. Verification Summary
- **TypeScript Strict Compilation:** `tsc -b` & typecheck pass with **0 errors**.
- **Import Boundary Checks:** `checkImportBoundaries.ts` passes with **0 violations and 0 cycles across 29 files**.
- **Unit Tests:** **44/44 tests PASS** (`0 fail`, `0 skipped`).
- **Classic Independence:** 0 code files imported from MMG Classic. Classic R2.1 regression fixture verified (`SHA-256 = 97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`).

## 4. Documentation & Future Stubs
- Full documentation suite (`ARCHITECTURE.md`, `PROJECT_STATUS.md`, `ROADMAP.md`, `AI_AGENT_GUIDE.md`, `GEOMETRIC_MODEL_INTERFACE.md`, `LICENSING_DECISION.md`).
- Future research stubs prepared (`docs/future/R1_2_NUMERICAL_EXTENSION.md` through `R6_RESEARCH_AUTOMATION.md`) marked `NOT IMPLEMENTED`, `EXPERIMENTAL`, and `UNVERIFIED`.
- GitHub workflows and templates (`.github/workflows/ci.yml`, issue and PR templates).
