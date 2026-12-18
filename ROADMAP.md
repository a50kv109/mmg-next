# Project Roadmap (`mobius-geometry-stand`)

This roadmap reflects the verified state of **Möbius Geometry Stand (MMG)**, separating completed stages, the active checkpoint, items remaining `PENDING`, and planned future tracks.

---

## 1. Current Research Checkpoint

- **Checkpoint:** `Stage 3A — n=2 Computational Core` + `Documentation Update & Stand Capability Review` (built upon `Stage 1`, `Stage 2`, `E-02B`, `M1.0.1`, and frozen historical `R2.1`)
- **Dual Integrity Verification:**
  - Historical frozen R2.1 baseline (28 files at git commit `40499de4934811c47b5932f0359c73accb1dc2ad`): aggregate SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` (`npm run verify:baseline`)
  - Extended Stage 1–3A architecture (27 files in working tree): aggregate SHA-256 `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7` (`npm run verify:extended`)
- **Next Major Phases (`Stage 3B`, `Stage 4`, `M2`):** **NOT STARTED** — await explicit owner decision. See [`docs/RESEARCH_CAPABILITIES_ROADMAP.md`](docs/RESEARCH_CAPABILITIES_ROADMAP.md) and [`docs/STAND_CAPABILITY_REVIEW.md`](docs/STAND_CAPABILITY_REVIEW.md).

---

## 2. Completed Stages

- **Phase R1 / R1.2 / R2.1 (`src/math/`)**: Exact analytical derivatives, fundamental forms, Gaussian/mean/principal curvatures, Gauss-Legendre & 2D Simpson quadratures, quotient topology (`GlueMap`), holonomy & $4\pi$ ($720^\circ$) restoration, discrete triangle-mesh cross-check, inverse projection, 14 Golden Tests (`GT-01..GT-14`), Web Crypto SHA-256 passport.
- **Integrated Geometry Stand `MMG 2.4` / `2.4.1`**: Developable strip engine (`src/developable/`), Stage C1.1 cutting/material identity (`src/cutting/`), MMGV representation bus, material/spatial separation, `MobiusSeam` audit, `ElementInspectorPanel`, Focus 3D workspace, and `RU | EN | UK` localization.
- **M0 — Research Baseline Freeze (`MMG 2.4.2`)**: 28-file SHA-256 manifest (`docs/research/BASELINE_MANIFEST.json`), documentation of independent Grok sessions (`docs/research/INDEPENDENT_AI_EXPERIMENT_GROK.md`), and research roadmap (`docs/ROADMAP_RESEARCH.md`).
- **M1 Phase 1 — GRVL v0.1 (`src/grvl/`)**: Isolated validation layer with 5 check groups (17 checks), provenance tracking, and initial validation report (`docs/research/GRVL_VALIDATION_REPORT.md`).
- **Experiment E-01 (`src/grvl/experiments/E01ParityExperiment.ts`)**: Parity & geometric closure experiment for $n \in \{1..6, 1.5\}$ separating documentation errors from R2.1 code behavior (`docs/research/E01_PARITY_EXPERIMENT_REPORT.md`).
- **M1.0.1 — Documentation & Validation Refinement**: Exhaustive 10-code Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`), epistemic taxonomy mapping, split pairwise residuals (`GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`), annulus terminology clarification for even $n$, and `docs/research/EXPERIMENT_REGISTRY.md` (`docs/research/M1_0_1_REFINEMENT_REPORT.md`).
- **Documentation & Research Onboarding v1.0**: Updated `README.md`, navigation docs, `docs/AI_AGENT_GUIDE.md`, `CONTRIBUTING.md`, reproducible `package.json` scripts (`scripts/`), and headless GitHub Actions CI (`.github/workflows/ci.yml`).
- **Scientific Memory (`docs/research/knowledge-base/`)**: Structured registry of theorems, geometric patterns, numerical benchmarks, open questions, and `AI_RESEARCH_KNOWLEDGE_PROTOCOL.md`.
- **Experiment E-02 / E-02A / E-02B (`docs/research/E02B_RESULTS/`)**: Complete analytical classification of self-intersections for even $n = 2m$ (`E02B-T1..T5`, `E02B-P1..P2`, `E02B-C1..C3`), refuting naive off-axis intersections and proving exact axial/horizontal intersection structure and $W/R = 2$ contact threshold.
- **Stage 1 — TopologySpec Foundation (`src/math/topologyMode.ts`)**: Introduced explicit `TopologyMode` (`'mobius' | 'orientable-annulus' | 'control-cylinder'`), `TopologySpec`, and dedicated tests (`topologyMode.test.ts`, expanded through Stage 2 to 7 tests).
- **Stage 2 — TopologySpec Production Integration**: Propagated `topologyMode` and `TopologySpec` across `canonicalState`, `topology`, `holonomy`, `mesh`, `cutting`, `mmgv/seamAudit`, `mmgv/visualGeometry`, and dual manifest verification (`verify:baseline` + `verify:extended`), preserving full backward compatibility for odd $n$.
- **Stage 3A — `n = 2` Computational Core (`src/math/n2.test.ts`)**: Enabled computational support for `orientable-annulus` with $n = 2$ (periodic gluing, $b = 2, \omega = 0, \det(H_{2\pi}) = +1$, isotropic `twistOffset = 0` classification at $W/R = 2$, 7 dedicated tests, 27-file `EXTENDED_ARCHITECTURE_MANIFEST.json`, `112/112` unit tests in git clone + `14/14` Golden Tests).
- **Documentation Update & Stand Capability Review**: Consolidated `PROJECT_STATUS.md`, `ARCHITECTURE_OVERVIEW.md`, `MATHEMATICAL_MODEL.md`, `TOPOLOGY_MODES.md`, `VISUALIZATION_CAPABILITIES.md`, `RESEARCH_CAPABILITIES_ROADMAP.md`, `AI_RESEARCH_INTERFACE.md`, and `STAND_CAPABILITY_REVIEW.md`.

---

## 3. Items Remaining `PENDING` / Requiring Verification

- **`GRVL-PI-03` (`PENDING`) — True External Independent Confirmation (`INDEPENDENT_EXTERNAL = 0`)**: Current cross-checks share the R2.1 coordinate root (`PARTIAL_SHARED_ROOT`). Genuine external independence is deferred to **M2**.
- **`GRVL-CS-04` (`PENDING`) — General 3D Self-Intersection Detector & Non-Canonical Thresholds**: Self-contact/self-intersection thresholds are implemented only for `mobius` ($n = 1, \text{twistOffset} = 0$) and isotropic `orientable-annulus` ($n = 2, \text{twistOffset} = 0$). Odd $n \ge 3$, even $n \ge 4$ in runtime, anisotropic $n = 2$, and $\text{twistOffset} \neq 0$ remain `UNCLASSIFIED_EXPERIMENTAL` / `PENDING`.
- **UI/UX Topology Desynchronization (Awaiting Stage 4)**: Interactive UI (`ParameterRail`, `View3D`, `ParameterSpace2D`, `AnalysisConsole`, `Navbar`) is not yet adapted for `topologyMode` or `n = 2` (see `docs/ui-design/VISUALIZATION_CAPABILITIES.md`).
- **Static / Runtime Code Independence Auditing**: `auditGrvlResults()` performs declarative structural auditing (`STRUCTURAL_INDEPENDENCE_AUDIT`), not AST or runtime call-graph verification.
- **Repository Licensing (`LICENSE`)**: Formal license selection and publication awaits project owner decision.
- **Extended Cross-Device & High-Density Mesh Stress Testing**: Systematic hardware testing on mobile/tablet touchscreens and grids beyond slider defaults ($N_u > 240, N_v > 48$).

---

## 4. Planned Research & Engineering Stages (NOT STARTED)

See also [`docs/ROADMAP_RESEARCH.md`](docs/ROADMAP_RESEARCH.md) and [`docs/RESEARCH_CAPABILITIES_ROADMAP.md`](docs/RESEARCH_CAPABILITIES_ROADMAP.md):

1. **Stage 3B — `n = 4` Computational Core Support** (`PLANNED`, NOT STARTED): Enable `orientable-annulus` with $n = 4$ based on E-02B analytical classification (dual axial/horizontal star intersection branches, dedicated tests, updated manifest).
2. **Stage 4 — UI, 3D/2D Visualization & Topology-Aware Workspace** (`PLANNED`, NOT STARTED): Expose `topologyMode` and `n = 2` safely in UI, fix misleading antiperiodic/holonomy/threshold indicators, add visual orientability cues (distinct front/back faces, boundary loops $b=1$ vs $b=2$, normal transport animation), and render critical points and intersection loci.
3. **M2 — Multi-Method Geometry Engine** (`PLANNED`, NOT STARTED): Independent alternative computational representations/solvers enabling `INDEPENDENT_EXTERNAL` confirmation in GRVL (`docs/architecture/MULTI_METHOD_GEOMETRY_ENGINE.md`).
4. **M3 — Agent Research Interface** (`PLANNED`, NOT STARTED): Stable headless JSON/CLI protocol (`inspect`, `sweep`, `intersections`, `compare`, `run-experiment`) for external AI agents (`docs/architecture/AI_RESEARCH_INTERFACE.md`).
5. **M4 — Reproducible Geometry Experiments** (`PLANNED`, NOT STARTED): Standardized experiment bundles, passports, and reproducible execution archives building on `EXPERIMENT_REGISTRY.md`.
6. **M5 — New Geometry Objects** (`PLANNED`, NOT STARTED): Extending the architecture to additional surfaces (sphere, torus, right circular cylinder, helicoid/catenoid, etc.).
7. **Prototype Research Modules (`prototypes/` — `PLANNED` stubs only)**:
   - `prototypes/local-deformation/` — visually driven local deformation with verified mathematical parameter recording.
   - `prototypes/geometric-scanner/` — standalone virtual geometric surface inspection tool.
   - `prototypes/extended-analytical-tools/` — extended plotting, dependency analysis, and extrema search.
