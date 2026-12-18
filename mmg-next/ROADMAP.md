# MMG Next — Development Roadmap

## R1.1 — Mathematical Foundation (COMPLETED)
- **Status:** COMPLETED according to `mmg-next/R1_1_IMPLEMENTATION_REPORT.md`.
- **Delivered:** `@mmg-next/contracts`, `@mmg-next/evidence`, `@mmg-next/numerics`, import boundary checker, 44 passing unit tests, and Classic R2.1 regression fixtures.

## R1.2 — Numerical Extension (PLANNED)
- Certified transcendental evaluations (`sinCertified`, `cosCertified`).
- Gauss-Kronrod adaptive quadrature (`GK7_15`).
- External numerical oracle integration (`SymPy` / `mpmath`).
- Advanced enclosure benchmarking and stress testing.

## R2 — Geometry Engine (PLANNED)
- Surface differential geometry invariants: First and second fundamental forms, Gauss and mean curvature, principal directions, asymptotic curves.
- Surface normal vector fields and tangent plane projections.

## R3 — Verification Engine (PLANNED)
- Automated theorem proof assistants for parametric properties.
- Extended evidence protocol verification across multi-step computations.

## R4 — Intersection Engine (PLANNED)
- Rigorous interval Newton and subdivision methods for surface self-intersection and curve-surface intersection.
- Certified topology extraction of intersection manifolds.

## R5 — Visualization Integration (PLANNED)
- Decoupled visualization adapter interfaces for WebGL, Three.js, and native rendering pipelines.
- Triangulation and mesh generation adapters.

## R6 — Research Automation (PLANNED)
- Automated experiment runners, parameter scan protocols, and AI agent integration harness.
