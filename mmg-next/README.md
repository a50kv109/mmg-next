# MMG Next — Universal Mathematical Geometry Core

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Packages](https://img.shields.io/badge/Packages-5_Implemented-blue.svg)](PROJECT_STATUS.md)
[![CI Baseline](https://img.shields.io/badge/GitHub_CI-83%2F83_M3.1.3--A-success.svg)](PROJECT_STATUS.md)
[![Target Spec](https://img.shields.io/badge/Target_Architecture-MMG_Core_v1.0-informational.svg)](docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md)

> **MMG Next** is the active, modular mathematical foundation of this repository, currently organized as five decoupled workspace packages (`contracts`, `evidence`, `numerics`, `topology`, `geometry`). **MMG Core v1.0** (`docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`) defines the next architectural generation—a compact universal 2D/3D foundation for specialized research stands (`SPECIFIED`, not yet implemented in code).

---

## 1. Current Architecture vs. Target MMG Core v1.0

1. **Active Codebase (`packages/*` — `IMPLEMENTED` / `PARTIALLY IMPLEMENTED`):**
   Provides surface-agnostic contracts (`@mmg-next/contracts`), certification lattices and promotion provenance (`@mmg-next/evidence`), IEEE-754 interval/dual numerics (`@mmg-next/numerics`), exact cellular topology & homology (`@mmg-next/topology`), and differential regularity analysis with Sphere/Torus/Klein control models (`@mmg-next/geometry`), enforced by a 7-layer DAG boundary validator.
2. **Domain Adapters & Research Stands (Tier 2 / Tier 3):**
   Control surface models exist in `@mmg-next/geometry` (`controlModels.ts`). The formal MMG Next Möbius `SurfaceModel` adapter (`R5`), `IntersectionEngine` (`R3`), `ClassificationEngine` (`R4`), and integrated stands remain `SPECIFIED` / `PLANNED`.
3. **Target Next Level ([MMG Core Architecture Specification v1.0](docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md) — `SPECIFIED`):**
   Establishes the compact universal 2D/3D architecture (immutable `CoreObject`, separate versioned representation records, `VerificationRecord` vs `EvidenceRecord` separation, `Workspace / Query Context`, four orthogonal outcomes, `Pattern Library`, and `ObjectAdapter` / `MathOracle` / `KnowledgePack` SPIs). It is a target specification, not an implemented runtime feature set.

---

## 2. Implemented Packages & Verification Status

| Package / Tool | Implemented Modules | Status | Verification Summary |
| :--- | :--- | :--- | :--- |
| **`@mmg-next/contracts`** | `mathPrimitives`, `evidence`, `uncertainty`, `interval`, `intervalDual1Types`, `dual2Types`, `domain`, `topology`, `domainModel`, `surfaceModel`, `geometryMap`, `imageModel`, `canonicalStateId`, `stubs` | `IMPLEMENTED` / `VERIFIED` (baseline) | `TV-01`–`TV-06` SHA-256 vectors, contracts & domain/image separation (`20` local tests across 3 files) |
| **`@mmg-next/evidence`** | `lattice`, `guard` (with local M3.1.3-B.3 provenance & claim binding) | `IMPLEMENTED` (B.3 local; M3.1.3-A `VERIFIED` in CI) | Anti-escalation verified in CI; local B.1–B.3 provenance hardening (`10` tests) pending clean-clone GitHub audit |
| **`@mmg-next/numerics`** | `primitives/` (`ieee754`, `intervalBasic`, `intervalTrig`, `intervalDual1`, `dual2`), `solvers/` (`intervalAdapter`) | `PARTIALLY IMPLEMENTED` / `VERIFIED` (implemented primitives) | IEEE-754, >1,800 BigInt rational oracle checks, 60-pt Classic `Dual2` regression ($\text{relErr} \le 1\text{e-}14$), certified trig & `IntervalDual1` (`31` tests across 6 files); `numerics/root`, `GK7_15`, SymPy/mpmath remain `PLANNED` |
| **`@mmg-next/topology`** | `cellComplex`, `chainComplex`, `exactLinearAlgebra` ($\mathbb{Q}, \mathbb{Z}_2$), `homology`, `vertexLink`, `imageIntegration` | `IMPLEMENTED` / `VERIFIED` (M3.1.3-A CI) | Exact chain/homology & link analysis (`9` tests; covered in GitHub Actions Run #16 `83/83`) |
| **`@mmg-next/geometry`** | `differentialMetrics`, `regularityEngine`, `legacyCompat`, `imageIntegration`, `controlModels` (Sphere, Torus, Klein) | `IMPLEMENTED` (B.3 local; M3.1.3-A `VERIFIED` in CI) | M3.1.3-A verified in GitHub CI (`83/83`); M3.1.3-B.1–B.3 legacy isolation & multi-proof resolution (`13` tests) pending clean-clone audit |
| **`scripts/checkImportBoundaries.ts`** | 7-layer AST DAG & cycle validator | `IMPLEMENTED` / `VERIFIED` | `8` tests; enforced in GitHub CI |

> **Audit Scope Note:** GitHub Actions Run #16 (`487005938c66876c229251985a6c71e18a8cae8c`) verified **83/83 tests** at stage **M3.1.3-A**. Local **M3.1.3-B.1–B.3** updates (91 test cases across 13 test files in this snapshot) are pending independent clean-clone verification before being marked verified on `main`.

---

## 3. Getting Started & Checks

```bash
# Install dependencies
npm install --prefix mmg-next

# Build, check 7-layer import boundaries, typecheck, and run tests
npm --prefix mmg-next run typecheck
npm --prefix mmg-next run check:boundaries
npm --prefix mmg-next run test
```

---

## 4. Documentation
- [MMG Core Architecture Spec v1.0 (Target)](docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md)
- [Current Package Architecture](ARCHITECTURE.md)
- [Project Status & Capability Registry](PROJECT_STATUS.md)
- [Development Roadmap](ROADMAP.md)
- [Architecture Relationship](docs/ARCHITECTURE_RELATIONSHIP.md)
- [Architecture Status Matrix](docs/ARCHITECTURE_STATUS_MATRIX.md)
- [Möbius Reference Model](docs/MOBIUS_REFERENCE_MODEL.md)
- [Geometric Model Interface](docs/GEOMETRIC_MODEL_INTERFACE.md) · [Integration Guide](docs/GEOMETRIC_MODEL_INTEGRATION_GUIDE.md)
- [AI Agent Guide](docs/AI_AGENT_GUIDE.md)
- [R1.1 Historical Implementation Report](R1_1_IMPLEMENTATION_REPORT.md)

