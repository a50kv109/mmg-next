# Status: IMPLEMENTED

> **Note:** `IMPLEMENTED` means typed source modules exist in `mmg-next/`. See [`VERIFIED.md`](VERIFIED.md) for what is verified on GitHub CI vs. pending independent audit.

The following packages and subsystems are implemented in `mmg-next/`:

- **`@mmg-next/contracts`**: `version`, `mathPrimitives`, `evidence`, `uncertainty`, `interval`, `intervalDual1Types`, `dual2Types`, `domain`, `topology`, `domainModel`, `surfaceModel`, `geometryMap`, `imageModel`, `canonicalStateId`, `stubs`.
- **`@mmg-next/evidence`**: `lattice` (certification tiers, sanitization, combination/downgrade) and `guard` (theorem registry, anti-escalation promotion guard; plus local M3.1.3-B.3 `PromotedEvidenceProvenance` WeakMap & `claimBindingDigest`).
- **`@mmg-next/numerics`** (`PARTIALLY IMPLEMENTED` overall):
  - `primitives/`: `ieee754`, `intervalBasic` (9-case division, Theorem 1a underflow), `intervalTrig` (`sinCertified`, `cosCertified`), `intervalDual1`, `dual2`;
  - `solvers/`: `intervalAdapter`.
  - *(Not implemented: `numerics/root/`, adaptive quadrature `GK7_15`, SymPy/mpmath oracle integration.)*
- **`@mmg-next/topology`**: `cellComplex`, `chainComplex`, `exactLinearAlgebra` (exact rank over $\mathbb{Q}$ and $\mathbb{Z}_2$), `homology` (cellular Betti numbers), `vertexLink`, `imageIntegration`.
- **`@mmg-next/geometry`**: `differentialMetrics`, `regularityEngine`, `legacyCompat` (isolation of legacy `CONFIRMED_CHART_DEGENERACY_SMOOTH_IMAGE`), `imageIntegration`, `controlModels` (Sphere, Torus family, Klein Figure-8).
- **Tooling (`scripts/`)**: 7-layer static AST import boundary and DAG cycle validator (`scripts/checkImportBoundaries.ts`).

