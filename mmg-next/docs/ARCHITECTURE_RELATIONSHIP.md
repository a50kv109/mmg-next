# Architectural Relationship: Core, Geometric Models, and Research Stands

## 1. The Three-Tier Architecture
MMG Next is designed as a universal, modular mathematical computational engine. To understand how the repository components interoperate, we define three strict architectural tiers:

```text
┌─────────────────────────────────────────────────────────────┐
│ Tier 3: Specialized Research Stands & Applications           │
│ (Interactive UI, 3D Viewers, Experiments, Visualization)    │
└──────────────────────────────▲──────────────────────────────┘
                               │ uses
┌──────────────────────────────┴──────────────────────────────┐
│ Tier 2: Geometric Models                                    │
│ (Möbius Surface, Torus, Sphere, Catenoid, Paraboloid)       │
└──────────────────────────────▲──────────────────────────────┘
                               │ interfaces with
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
- **Möbius Reference Model:** The Möbius strip is the first concrete geometric model implemented in this architecture, serving to test non-orientable topology and seam mapping. Future models (Torus, Sphere, Catenoid) will implement the same `SurfaceModel` interface without altering Tier 1 code.

---

## 4. Tier 3: Specialized Research Stands & Applications
Research applications provide interactive exploration, visualization (e.g., Three.js / WebGL / React), parameter sliders, and diagnostic reporting.
- **Möbius Geometry Stand (Classic / Next):** Acts as the primary reference research stand demonstrating how UI applications consume mathematical core services and geometric model definitions.
