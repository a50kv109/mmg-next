# MMG Next — Universal Mathematical Geometry Core

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Core Packages](https://img.shields.io/badge/MMG_Next-5_Core_Packages-blue.svg)](mmg-next/PROJECT_STATUS.md)
[![CI Baseline](https://img.shields.io/badge/GitHub_CI-83%2F83_M3.1.3--A-success.svg)](mmg-next/PROJECT_STATUS.md)
[![Target Architecture](https://img.shields.io/badge/Target_Spec-MMG_Core_v1.0-informational.svg)](mmg-next/docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md)

> **MMG Next** is the active computational geometry foundation of this repository, currently implemented across five decoupled core packages (`contracts`, `evidence`, `numerics`, `topology`, `geometry`). **MMG Core v1.0** (`mmg-next/docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`) defines the next target architectural level—a compact universal 2D/3D foundation for specialized research stands (`SPECIFIED`, not yet implemented in code). The historical **Möbius Geometry Stand** (`mobius-geometry-stand`, R2.1 / Stage 3A) is preserved alongside it as the origin stand and source of read-only regression fixtures.

---

## 1. Active Foundation vs. Target Architecture (MMG Core v1.0)

1. **Current Software Foundation (`mmg-next/packages/` — `IMPLEMENTED` / `PARTIALLY IMPLEMENTED`):**
   A five-package headless mathematical kernel currently focused on parametric 2D surface domains (`DomainModel -> GeometryMap -> ImageModel`), IEEE-754 interval enclosures, first- and second-order automatic differentiation, exact cellular homology (`@mmg-next/topology`), and differential regularity analysis (`@mmg-next/geometry`), guarded by `@mmg-next/evidence` and a 7-layer AST boundary checker.
2. **Target Architecture Level (`MMG Core v1.0` — `SPECIFIED`, Not Yet Implemented):**
   Defined in [MMG Core Architecture Specification v1.0](mmg-next/docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md), positioning the next architectural evolution as a compact universal 2D/3D mathematical foundation (not a general-purpose CAS or universal solver) built around immutable `CoreObject`s, separate versioned representations, separated `VerificationRecord` / `EvidenceRecord` entities, `Workspace / Query Context`, four orthogonal outcomes, a `Pattern Library`, and three extension SPIs (`ObjectAdapter`, `MathOracle`, `KnowledgePack`).
3. **Domain Models & Research Stands (Tier 2 / Tier 3):**
   Control models for Sphere, Torus family, and Klein Figure-8 exist inside `@mmg-next/geometry` (`controlModels.ts`), while the formal MMG Next Möbius `SurfaceModel` adapter (`R5`), `IntersectionEngine` (`R3`), `ClassificationEngine` (`R4`), and integrated 2D/3D stands remain `SPECIFIED` / `PLANNED`.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Specialized 2D / 3D Research Stands (Tier 3)                            │
│ Interactive stands & visualization (Möbius Classic preserved; new PLANNED) │
└────────────────────────────────────▲────────────────────────────────────┘
                                     │ future SPIs / adapters
┌────────────────────────────────────┴────────────────────────────────────┐
│ Geometric Models & Domain Packs (Tier 2)                                │
│ Sphere / Torus / Klein control models IMPLEMENTED; Möbius adapter PLANNED│
└────────────────────────────────────▲────────────────────────────────────┘
                                     │
┌────────────────────────────────────┴────────────────────────────────────┐
│ MMG Next Active Core (`mmg-next/packages/*` — 5 Packages)               │
│ contracts · evidence · numerics · topology · geometry                   │
│ (Next target evolution: MMG Core v1.0 — SPECIFIED in docs/)             │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Role of the Historical Möbius Project & Regression Fixtures

The historical **Möbius Geometry Stand** (`mobius-geometry-stand`, version `2.4.0-r2.1` + Stage 3A) is preserved in this repository as:
- **First Historical Reference Application:** An independent interactive laboratory for differential geometry of the Möbius strip (tracked historically in [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md)).
- **Source of Read-Only Regression Fixtures:** Historical numerical derivative samples are stored as read-only fixtures in `mmg-next/fixtures/classic-regression/` (provenance commit `40499de4934811c47b5932f0359c73accb1dc2ad`, SHA-256 `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`).
- **Strict Decoupling:** The Classic application does **not** import or depend on `@mmg-next/*` at runtime, and `@mmg-next/*` imports zero files from Classic `src/`.

---

## 3. Actual Composition & Status of MMG Next (`mmg-next/`)

| Package / Tool | Actual Modules in Source Code | Status | Verification Basis & Scope |
| :--- | :--- | :--- | :--- |
| **`@mmg-next/contracts`** | `version`, `mathPrimitives`, `evidence`, `uncertainty`, `interval`, `intervalDual1Types`, `dual2Types`, `domain`, `topology`, `domainModel`, `surfaceModel`, `geometryMap`, `imageModel`, `canonicalStateId`, `stubs` | `IMPLEMENTED` / `VERIFIED` (baseline) | SHA-256 vectors `TV-01`–`TV-06`; domain/image separation & contract suite (20 tests across 3 local test files; baseline verified in CI at M3.1.3-A `83/83`) |
| **`@mmg-next/evidence`** | `lattice`, `guard` (including local M3.1.3-B.3 provenance `WeakMap` + `claimBindingDigest`), `index` | `IMPLEMENTED` (B.3 local; B.0/A `VERIFIED` in CI) | Anti-escalation & sanitization verified in CI (`M3.1.3-A`); local B.1–B.3 provenance hardening (`10` local tests) awaits independent clean-clone audit on GitHub `main` |
| **`@mmg-next/numerics`** | `primitives/` (`ieee754`, `intervalBasic`, `intervalTrig`, `intervalDual1`, `dual2`), `solvers/` (`intervalAdapter`); *`root/` and `GK7_15` not yet implemented* | `PARTIALLY IMPLEMENTED` / `VERIFIED` (implemented primitives) | IEEE-754 rounding, >1,800 BigInt rational oracle checks, 60-point Classic R2.1 `Dual2` regression ($\text{relErr} \le 1\text{e-}14$), certified trig & `IntervalDual1` (`31` local tests across 6 files); `numerics/root`, `GK7_15`, SymPy/mpmath remain `PLANNED` |
| **`@mmg-next/topology`** | `cellComplex`, `chainComplex`, `exactLinearAlgebra` ($\mathbb{Q}, \mathbb{Z}_2$), `homology`, `vertexLink`, `imageIntegration` | `IMPLEMENTED` / `VERIFIED` (M3.1.3-A CI) | Exact cellular homology, chain $\partial \circ \partial = 0$ checks, vertex-link analysis (`9` tests; included in GitHub Actions Run #16 `83/83`) |
| **`@mmg-next/geometry`** | `differentialMetrics`, `regularityEngine`, `legacyCompat`, `imageIntegration`, `controlModels` (Sphere, Torus family, Klein Figure-8) | `IMPLEMENTED` (B.3 local; M3.1.3-A `VERIFIED` in CI) | M3.1.3-A regularity & control models verified in GitHub CI (`83/83`); M3.1.3-B.1–B.3 legacy isolation & multi-proof provenance hardening (`13` local tests) await independent clean-clone audit |
| **`scripts/checkImportBoundaries.ts`** | 7-layer AST DAG & cycle validator (`contracts`, `evidence`, `numerics/primitives`, `numerics/solvers`, `numerics/root`, `topology`, `geometry`) | `IMPLEMENTED` / `VERIFIED` | Static import boundary tests (`8` local tests; enforced in GitHub CI `typecheck` & `test`) |
| **`MMG Core v1.0` Layer** | `CoreObject`, versioned representations, split `VerificationRecord`/`EvidenceRecord`, `WorkspaceContext`, `PatternLibrary`, SPIs | `SPECIFIED` / `RESEARCH` | Design specification in `mmg-next/docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md`; `Z-01`–`Z-04` and implementation not started |

> **Verification Note:** GitHub Actions Run #16 on commit `487005938c66876c229251985a6c71e18a8cae8c` verified the **M3.1.3-A** baseline (**83/83 tests**). Subsequent **M3.1.3-B.1–B.3** hardening edits present in this snapshot (bringing the workspace total to **91 tests across 13 test files**) are **NOT yet verified on GitHub `main`** and require independent clean-clone execution and audit.

---

## 4. Getting Started & Running Commands

### 4.1 MMG Next Core Workspace (`mmg-next/`)
```bash
# Install core workspace dependencies
npm install --prefix mmg-next

# Build, verify 7-layer import boundaries, typecheck, and run unit tests
npm --prefix mmg-next run typecheck
npm --prefix mmg-next run check:boundaries
npm --prefix mmg-next run test
```

### 4.2 Historical Möbius Reference Stand (`mobius-geometry-stand`)
```bash
# Install root dependencies
bun install --frozen-lockfile # or npm install

# Start interactive development server
npm run dev

# Run Classic stand verification tests
npm run test
```

---

## 5. Key Documentation Links
- **MMG Core v1.0 Target Architecture:** [MMG Core Architecture Specification v1.0](mmg-next/docs/MMG_CORE_ARCHITECTURE_SPEC_V1.md)
- **MMG Next Workspace Overview:** [mmg-next README](mmg-next/README.md)
- **Current 5-Package Architecture:** [MMG Next Architecture](mmg-next/ARCHITECTURE.md)
- **Project Status & Capability Registry:** [MMG Next Project Status](mmg-next/PROJECT_STATUS.md)
- **MMG Next Roadmap:** [MMG Next Development Roadmap](mmg-next/ROADMAP.md)
- **Architecture Status Matrix:** [Architecture Status Matrix](mmg-next/docs/ARCHITECTURE_STATUS_MATRIX.md)
- **Architectural Relationship:** [Architecture Relationship](mmg-next/docs/ARCHITECTURE_RELATIONSHIP.md)
- **Möbius Reference Model:** [Möbius Reference Model](mmg-next/docs/MOBIUS_REFERENCE_MODEL.md)
- **Geometric Model Interface & Guide:** [Geometric Model Interface](mmg-next/docs/GEOMETRIC_MODEL_INTERFACE.md) · [Integration Guide](mmg-next/docs/GEOMETRIC_MODEL_INTEGRATION_GUIDE.md)
- **AI Agent Guide (MMG Next):** [mmg-next AI Agent Guide](mmg-next/docs/AI_AGENT_GUIDE.md)
- **Historical Classic Stand Status:** [Classic Project Status](docs/PROJECT_STATUS.md)

