# MMG Next — Universal Mathematical Geometry Core

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Status](https://img.shields.io/badge/Stage-R1.1_Completed-green.svg)](mmg-next/PROJECT_STATUS.md)
[![Tests](https://img.shields.io/badge/Tests-44%2F44_Core_PASS-success.svg)](mmg-next/packages/)

> **A universal, modular mathematical core for computational geometry research. Designed to support multiple geometric models, rigorous numerical computation, evidence-aware verification, and the development of specialized interactive research environments. Includes the Möbius Geometry Stand as the first historical reference application and source of read-only regression fixtures.**

---

## 1. Core Architectural Principle: The Three-Tier Architecture

MMG Next is structured around three distinct architectural tiers, enforcing a clean separation between foundational mathematics, geometric surface definitions, and interactive applications:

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

1. **Tier 1 — Universal Mathematical Core (`mmg-next/packages/`):**
   Surface-agnostic computational engine providing mathematical contracts (`@mmg-next/contracts`), certification lattices & promotion guards (`@mmg-next/evidence`), IEEE-754 interval arithmetic, and second-order automatic differentiation (`@mmg-next/numerics`).
2. **Tier 2 — Geometric Models:**
   Parametric surface specifications defining domain bounds, quotient topology seam rules, and evaluation functions mapping parameters to 3D geometry. *(Note: The Möbius geometric adapter for MMG Next is currently **PLANNED / SPECIFIED**, not yet implemented).*
3. **Tier 3 — Specialized Research Stands & Applications:**
   Interactive user applications and visualization environments.

---

## 2. Role of the Möbius Project & Regression Fixtures

The historical **Möbius Geometry Stand** (`mobius-geometry-stand`, version `2.4.0-r2.1`) is preserved in this repository as:
- **First Historical Reference Application:** An independent interactive laboratory demonstrating differential geometry of the Möbius strip.
- **Source of Read-Only Regression Fixtures:** Historical numerical derivative samples are stored as regression fixtures in `mmg-next/fixtures/classic-regression/` (provenance commit `40499de4934811c47b5932f0359c73accb1dc2ad`, SHA-256 `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`). 
- **Important Note:** The Classic application does **not** have a runtime dependency on, nor does it consume, MMG Next core packages. Core numerics and contracts are independently tested and verified.

---

## 3. Implemented Core Capabilities (Stage R1.1)

| Package | Module / Feature | Status | Verification |
| :--- | :--- | :--- | :--- |
| **`@mmg-next/contracts`** | Primitives, Topology, Surface Contracts, `CanonicalStateId` | IMPLEMENTED | 13/13 tests pass, SHA-256 vectors `TV-01`–`TV-06` |
| **`@mmg-next/evidence`** | Certification Lattice & Guard | IMPLEMENTED | 6/6 tests pass, anti-escalation & sanitization verified |
| **`@mmg-next/numerics`** | IEEE-754, Interval Arithmetic, `Dual2` AD | IMPLEMENTED | 25/25 tests pass, >1,800 oracle checks, $\text{relErr} \le 1\text{e-}14$ |
| **`scripts/`** | Static Import Boundary Checker | IMPLEMENTED | 6/6 tests pass, 0 violations across 29 files |

---

## 4. Getting Started & Running Tests

### 4.1 Running MMG Next Core Workspace (`mmg-next/`)
```bash
# Install core workspace dependencies
npm install --prefix mmg-next

# Run type check and core tests (44/44 pass)
npm --prefix mmg-next run typecheck
npm --prefix mmg-next run test
```

### 4.2 Running the Möbius Reference Stand (`mobius-geometry-stand`)
```bash
# Install root dependencies
bun install --frozen-lockfile # or npm install

# Start interactive development server
npm run dev

# Run root geometry and validation tests
npm run test
```

---

## 5. Key Documentation Links
- **MMG Next Architecture:** [MMG Next Architecture Overview](mmg-next/ARCHITECTURE.md)
- **Architectural Relationship:** [3-Tier Architecture Relationship](mmg-next/docs/ARCHITECTURE_RELATIONSHIP.md)
- **Möbius Reference Model:** [Möbius Reference Model](mmg-next/docs/MOBIUS_REFERENCE_MODEL.md)
- **Geometric Model Integration:** [Geometric Model Integration Guide](mmg-next/docs/GEOMETRIC_MODEL_INTEGRATION_GUIDE.md)
- **Architecture Status Matrix:** [Architecture Status Matrix](mmg-next/docs/ARCHITECTURE_STATUS_MATRIX.md)
- **AI Agent Guide:** [mmg-next AI Agent Guide](mmg-next/docs/AI_AGENT_GUIDE.md)
- **Classic Stand Status:** [Project Status (Classic)](docs/PROJECT_STATUS.md)
