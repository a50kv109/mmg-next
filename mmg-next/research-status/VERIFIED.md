# Status: VERIFIED

> **Verification Discipline:** Capabilities are listed as `VERIFIED` only with explicit mathematical, test, or CI grounds.

## 1. Confirmed on GitHub `main` (M3.1.3-A Baseline)
- **GitHub Commit & CI Basis:** Commit `487005938c66876c229251985a6c71e18a8cae8c`, GitHub Actions Run #16 (`SUCCESS`, **83/83 tests** passing).
- **Verified Capabilities & Independent Benchmarks:**
  - `CanonicalStateId` SHA-256 bit-for-bit determinism (`TV-01`–`TV-06`) and `DomainModel`/`GeometryMap`/`ImageModel` separation invariants (`@mmg-next/contracts`).
  - Evidence lattice promotion axioms and sanitization (`@mmg-next/evidence`, baseline M3.1.3-A).
  - IEEE-754 directed rounding & BigInt exact rational oracle verification (>1,800 checks), `Dual2` analytical benchmarks (8 functions) and 60-point Classic R2.1 regression ($\text{relErr} \le 1\text{e-}14$), certified trig (`sinCertified`/`cosCertified`), and `IntervalDual1` (`@mmg-next/numerics`).
  - Exact 2D cellular homology ($\partial_1 \circ \partial_2 = 0$, exact $\mathbb{Q}/\mathbb{Z}_2$ ranks) and vertex-link analysis (`@mmg-next/topology`).
  - Differential metrics, block regularity engine, and Sphere/Torus/Klein control models up to stage M3.1.3-A (`@mmg-next/geometry`).
  - Static 7-layer import boundary & DAG cycle check enforced in GitHub CI (`scripts/checkImportBoundaries.ts`).

## 2. Local Changes Pending Independent Clean-Clone Verification
- **M3.1.3-B.1–B.3 Hardening (this workspace snapshot — 91 tests across 13 test files):**
  - `@mmg-next/evidence/guard.ts`: `PromotedEvidenceProvenance` WeakMap + `claimBindingDigest` verification.
  - `@mmg-next/geometry/legacyCompat.ts` and `regularityEngine.ts`: legacy status isolation and multi-proof image smoothness claim binding.
  - **Status:** **`IMPLEMENTED` locally**; **NOT yet `VERIFIED` on GitHub `main`** until executed and audited on a clean Git clone.

