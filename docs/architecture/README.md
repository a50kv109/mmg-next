# Application Architecture (`docs/architecture/`)

## 1. Core Architectural Principle

**`ONE GEOMETRY — ONE CANONICAL GEOMETRY STATE — MANY REPRESENTATIONS`**

Every viewport, inspector, chart, verification suite, and passport derives from a single immutable `MobiusCanonicalState` computed via `buildCanonicalState(params)` (`src/math/canonicalState.ts`) with explicit `TopologySpec` (`src/math/topologyMode.ts`), linked across analytical, material, spatial ($\mathbb{R}^3$), and discrete mesh representations by `GeometryRepresentationBus` (`src/mmgv/representationBus.ts`).

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                   UI & Interactive Layer (Stage 4 PENDING)                 │
│  src/components/: Navbar · ParameterRail · View3D · ParameterSpace2D       │
│                   AnalysisConsole · ElementInspectorPanel · Modals         │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ reads CanonicalState & MMGV / dispatches MobiusParams
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│             MMGV, Localization & Utilities (Stage 2/3A Aware)              │
│  src/mmgv/   : representationBus · materialSpatialMetrics · seamAudit      │
│                provenanceRegistry · visualGeometry                         │
│  src/locales/: RU/EN/UK i18n     │  src/utils/: geometryCompare · layout   │
└───────────────┬────────────────────────────────────────┬───────────────────┘
                │ read-only calls                        │ read-only validation
                ▼                                        ▼
┌──────────────────────────────────────────┐  ┌──────────────────────────────┐
│  Extended Math & Material Core (Stage 3A)│  │  GRVL v0.1.1 (src/grvl/)     │
│  src/math/        (18 files, TopologySpec│  │  5 validation groups (17     │
│                    + n=2 annulus core)   │  │  checks), Provenance Auditor │
│  src/developable/ ( 8 files, frozen R2.1)│  │  & experiments/ (E-01)       │
│  src/cutting/     ( 5 files, Stage 2/3A) │  │                              │
└──────────────────────────────────────────┘  └──────────────────────────────┘
```

## 2. Directory Index (`docs/architecture/`)

| Document | Role |
|---|---|
| [`ARCHITECTURE_OVERVIEW.md`](ARCHITECTURE_OVERVIEW.md) | **Canonical Stage 3A architecture overview**, dual manifests, and 9-subsystem target research stand blueprint |
| [`AI_RESEARCH_INTERFACE.md`](AI_RESEARCH_INTERFACE.md) | **Canonical specification** of the 8-step AI research cycle and headless JSON/CLI research interface |
| [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md) | Historical integrated MMG 2.4 system architecture across all layers |
| [`DATA_FLOW_AND_INTEGRATION.md`](DATA_FLOW_AND_INTEGRATION.md) | Data flow from `MobiusParams` through `CanonicalState` and `GeometryRepresentationBus` to UI |
| [`MODULE_CONTRACTS.md`](MODULE_CONTRACTS.md) | Contracts between core, MMGV, and UI components |
| [`GRVL_V0_1_SPEC.md`](GRVL_V0_1_SPEC.md) | Authoritative specification of **GRVL v0.1.1** (M1 / M1.0.1), Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`), and split pairwise residuals |
| [`GEOMETRY_RESULT_VALIDATION_LAYER.md`](GEOMETRY_RESULT_VALIDATION_LAYER.md) | Conceptual design document for GRVL (M0) |
| [`MULTI_METHOD_GEOMETRY_ENGINE.md`](MULTI_METHOD_GEOMETRY_ENGINE.md) | Architectural concept for **M2** (`PLANNED`, NOT STARTED) |
| [`GEOMETRY_RESEARCH_ENVIRONMENT_FOR_AI.md`](GEOMETRY_RESEARCH_ENVIRONMENT_FOR_AI.md) | Initial M0 concept for **M3** AI research environment (superseded in detail by `AI_RESEARCH_INTERFACE.md`) |
| [`VERIFICATION_STATUS.md`](VERIFICATION_STATUS.md) | Current verification suite summary (Stage 3A: 112 unit tests + 14 Golden Tests + dual manifests) |
| [`WORKSPACE_GUIDE.md`](WORKSPACE_GUIDE.md) | Workspace layout and interactive inspection guide |
| [`PROJECT_CHECKPOINT.md`](PROJECT_CHECKPOINT.md) | Historical MMG 2.4 consolidation checkpoint |

## 3. Module Responsibility Boundaries

| Directory | Responsibility | Restrictions |
|---|---|---|
| `src/math/`, `src/cutting/` | Extended Stage 1–3A mathematical & material core: `TopologySpec`, analytical geometry, `n=2` orientable annulus core, topology, quadrature, holonomy, discrete cross-check, material identity | Protected by `EXTENDED_ARCHITECTURE_MANIFEST.json` (`npm run verify:extended`); historical R2.1 locked at git commit `40499de4...` (`npm run verify:baseline`); zero React/DOM dependencies |
| `src/developable/` | Frozen R2.1 developable strip engine (8 files, presets D1–D6) | Frozen (`BASELINE_MANIFEST.json`) |
| `src/grvl/` | Isolated Geometry Result Validation Layer (`GRVL v0.1.1`), Provenance Auditor, and research experiments (`experiments/E01ParityExperiment.ts`) | Read-only access to core; must never fabricate independent methods or hide `PENDING` items |
| `src/mmgv/` | `GeometryRepresentationBus`, material vs spatial deformation channels, topology-aware `MobiusSeam` audit, visual geometry bundle, provenance registry | Must preserve strict separation between material strain and rigid/spatial motion |
| `src/utils/` | Non-core UI calculation helpers (`buildSliceProfile`, `compareCanonicalStates`, `workspaceLayout`) | Calls `src/math/` without duplicating formulas |
| `src/locales/` | `ru`, `en`, `uk` dictionaries, `I18nProvider`, `localStorage` persistence | Preserves machine codes and mathematical symbols |
| `src/components/` | Presentation, 3D/2D rendering, split-pane controls, element inspector, modals | Never re-implements mathematical invariants; Stage 4 adaptation for `topologyMode`/`n=2` is NOT STARTED |
| `scripts/` | Reproducible headless CLI runners (`runGoldenTests.ts`, `r2_1Baseline.ts`, `verifyBaselineManifest.ts`, `verifyExtendedArchitectureManifest.ts`) | Read-only verification runners; no mutation of core logic |
| `prototypes/` | `PLANNED` research module stubs only | No production code or unverified math |
