# Architectural Relationship: Core, Geometric Models, and Research Stands

## 1. The Three-Tier Architecture
MMG Next separates foundational mathematical machinery from specific geometric models and interactive research stands across three tiers:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Tier 3: Specialized 2D / 3D Research Stands & Applications              │
│ (Interactive UI, 3D Viewers, Experiments — Classic preserved; new PLANNED)│
└────────────────────────────────────▲────────────────────────────────────┘
                                     │ uses (Planned / future SPIs)
┌────────────────────────────────────┴────────────────────────────────────┐
│ Tier 2: Geometric Models & Domain Packs                                 │
│ (Sphere/Torus/Klein control models IMPLEMENTED; Möbius adapter PLANNED) │
└────────────────────────────────────▲────────────────────────────────────┘
                                     │ interfaces with (`SurfaceModel` / `GeometryMap`)
┌────────────────────────────────────┴────────────────────────────────────┐
│ Tier 1: Active Mathematical Core (`mmg-next/packages/*` — 5 Packages)  │
│ contracts · evidence · numerics · topology · geometry                   │
│ (Target next architecture: MMG Core v1.0 — SPECIFIED, not implemented)  │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Tier 1: Active Mathematical Core (`mmg-next/packages/`)
The core is decoupled from UI frameworks and Legacy Classic source code. Today it consists of **five implemented packages** governed by a 7-layer AST boundary checker (`scripts/checkImportBoundaries.ts`):
- **`@mmg-next/contracts`**: Math primitives, interval/dual types, `DomainModel` / `GeometryMap` / `ImageModel` separation, `SurfaceModel`, `CanonicalStateId` (SHA-256), and transitional engine interface stubs.
- **`@mmg-next/evidence`**: Certification lattice, anti-escalation promotion guard, theorem registry, and provenance/claim-binding utilities.
- **`@mmg-next/numerics`**: IEEE-754 directed-rounding primitives, 9-case interval arithmetic, `sinCertified` / `cosCertified`, `IntervalDual1`, bivariate `Dual2` automatic differentiation, and solver adapters (`numerics/root` and `GK7_15` remain `PLANNED`).
- **`@mmg-next/topology`**: 2D cell complexes, chain complexes, exact $\mathbb{Q}/\mathbb{Z}_2$ linear algebra, cellular homology, and vertex-link analysis.
- **`@mmg-next/geometry`**: Differential metrics, block regularity engine, legacy status isolation (`legacyCompat`), image integration, and control surface models (`controlModels.ts`).

**Target Evolution — MMG Core v1.0 (`SPECIFIED`):**
Defined in [`MMG_CORE_ARCHITECTURE_SPEC_V1.md`](MMG_CORE_ARCHITECTURE_SPEC_V1.md), the target v1.0 architecture generalizes Tier 1 into a compact 2D/3D foundation with immutable `CoreObject`s, separate versioned representations, `VerificationRecord` vs `EvidenceRecord` separation, `Workspace / Query Context`, four orthogonal check outcomes, a cumulative `Pattern Library`, and three SPIs (`ObjectAdapter`, `MathOracle`, `KnowledgePack`). Those v1.0 mechanisms are **not yet implemented**.

---

## 3. Tier 2: Geometric Models
Geometric models describe concrete mathematical objects/manifolds and connect them to Tier 1 contracts:
- **Implemented Control Models (`@mmg-next/geometry/controlModels.ts`):** Sphere, Torus family (spindle/horn/ring), and Klein Figure-8 reference models (`IMPLEMENTED` for regularity & homology testing).
- **Möbius Geometric Model for MMG Next:** **`SPECIFIED` / `PLANNED`** (documented in [`GEOMETRIC_MODEL_INTERFACE.md`](GEOMETRIC_MODEL_INTERFACE.md) and [`MOBIUS_REFERENCE_MODEL.md`](MOBIUS_REFERENCE_MODEL.md); no runtime Möbius `SurfaceModel` exists in `mmg-next/` yet).
- **Future MMG Core v1.0 Model Integration:** Arbitrary 2D/3D geometric models (coordinate, constructive, parametric, implicit) will attach through the `ObjectAdapter` and `KnowledgePack` SPIs (`SPECIFIED` / `PLANNED`).

---

## 4. Tier 3: Specialized Research Stands & Applications
Research stands provide interactive exploration, 2D/3D visualization, parameter controls, and structured diagnostics:
- **Möbius Classic Stand (`mobius-geometry-stand`):** **`IMPLEMENTED` (Historical Reference)** — preserved legacy codebase acting as an empirical origin stand and source of read-only regression fixtures (`fixtures/classic-regression/`, SHA-256 `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`), with zero runtime dependency on `@mmg-next/*`.
- **Specialized 2D/3D Stands on MMG Core (`R5` / `R6` / Phase 5):** **`PLANNED`** — future interactive stands built atop MMG Core v1.0.

