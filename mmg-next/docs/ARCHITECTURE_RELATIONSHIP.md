# Architectural Relationship: Core, Geometric Models, and Research Stands

## 1. The Three-Tier Architecture
MMG Next is designed as a universal, modular mathematical computational engine. To understand how the repository components interoperate, we define three strict architectural tiers:

```text
┌─────────────────────────────────────────────────────────────┐
│ Tier 3: Specialized Research Stands & Applications           │
│ (Interactive UI, 3D Viewers, Experiments, Visualization)    │
└──────────────────────────────▲──────────────────────────────┘
                               │ uses (Planned)
┌──────────────────────────────┴──────────────────────────────┐
│ Tier 2: Geometric Models                                    │
│ (Möbius Surface, Torus, Sphere, Catenoid, Paraboloid)       │
└──────────────────────────────▲──────────────────────────────┘
                               │ interfaces with (Specified)
┌──────────────────────────────┴──────────────────────────────┐
│ Tier 1: Universal Mathematical Core (`@mmg-next/*`)         │
│ (Contracts, Evidence, Numerics, Dual2, Interval Arithmetic) │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Tier 1: Universal Mathematical Core (`mmg-next/packages/`)
The core is entirely agnostic to any specific geometric surface or visualization framework. It provides:
- **`@mmg-next/contracts`**: Pure types, math primitives, interval definitions, topology seam mapping rules, and deterministic `CanonicalStateId` (SHA-256).
- **`@mmg-next/evidence`**: Certification lattice and promotion guard verifying analytical/proved/certified invariants.
- **`@mmg-next/numerics`**: IEEE-754 precision primitives, rigorous interval arithmetic (9-case division, rational oracles), and bivariate second-order automatic differentiation (`Dual2`).

---

## 3. Tier 2: Geometric Models
Geometric models describe specific mathematical manifolds and map them to MMG Next core contracts.
- **Role:** Provide parametric surface equations $(x(u,v), y(u,v), z(u,v))$, parameter domain specs, and quotient topology rules.
- **Möbius Geometric Model for MMG Next:** **PLANNED / SPECIFIED**. The formal mathematical parametrization of the Möbius strip intended to interface with MMG Next contracts. (Note: The Classic application does **not** currently consume MMG Next core services at runtime).
- **Future Models:** Torus, Sphere, Catenoid, and Paraboloid are planned to implement the `SurfaceModel` interface.

---

## 4. Tier 3: Specialized Research Stands & Applications
Research applications provide interactive exploration, visualization (e.g., Three.js / WebGL / React), parameter sliders, and diagnostic reporting.
- **Möbius Classic Stand:** **IMPLEMENTED / PRESERVED** as a historical reference application. It serves as an empirical verification baseline and source of read-only regression fixtures (SHA-256 `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`), but does not have a runtime dependency on MMG Next core packages.
- **Möbius Research Stand (Integrated with MMG Next):** **PLANNED**. A future refactored application integrating MMG Next core services.
