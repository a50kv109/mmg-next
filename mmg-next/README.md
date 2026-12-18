# MMG Next — Universal Mathematical Geometry Core

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Status](https://img.shields.io/badge/Stage-R1.1_Completed-green.svg)](PROJECT_STATUS.md)
[![Tests](https://img.shields.io/badge/Tests-44%2F44_PASS-success.svg)](packages/)

> **A universal, modular mathematical core for computational geometry research. Designed to support multiple geometric models, rigorous numerical computation, evidence-aware verification, and the development of specialized interactive research environments. Includes the Möbius Geometry Stand as an example of a geometric model and research application.**

---

## 1. Architectural Principles & 3-Tier Structure

MMG Next is structured around three distinct architectural tiers:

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

1. **Tier 1 (Core):** Universal mathematical foundation (`contracts`, `evidence`, `numerics`), entirely surface-agnostic.
2. **Tier 2 (Models):** Parametric geometric models (such as Möbius, Torus, Sphere) implementing core interfaces.
3. **Tier 3 (Applications):** Specialized research stands (such as the Möbius Geometry Stand) providing interactive visualization and experimentation.

---

## 2. Implemented Capabilities (Stage R1.1)

| Package / Module | Status | Verification |
| :--- | :--- | :--- |
| **`@mmg-next/contracts`** | IMPLEMENTED | 13/13 tests pass, bit-for-bit SHA-256 vectors `TV-01`–`TV-06` |
| **`@mmg-next/evidence`** | IMPLEMENTED | 6/6 tests pass, anti-escalation & sanitization verified |
| **`@mmg-next/numerics`** | IMPLEMENTED | 25/25 tests pass, >1,800 oracle checks, $\text{relErr} \le 1\text{e-}14$ |
| **`scripts/` (Import Boundary Checker)** | IMPLEMENTED | 6/6 tests pass, 0 violations across 29 files |

---

## 3. Getting Started & Tests

```bash
# Install dependencies
npm install --prefix mmg-next

# Run type check and tests
npm --prefix mmg-next run typecheck
npm --prefix mmg-next run test
```

---

## 4. Documentation
- [Architecture Relationship](docs/ARCHITECTURE_RELATIONSHIP.md)
- [Project Status Matrix](docs/ARCHITECTURE_STATUS_MATRIX.md)
- [Möbius Reference Model](docs/MOBIUS_REFERENCE_MODEL.md)
- [Geometric Model Integration Guide](docs/GEOMETRIC_MODEL_INTEGRATION_GUIDE.md)
- [AI Agent Guide](docs/AI_AGENT_GUIDE.md)
- [Implementation Report](R1_1_IMPLEMENTATION_REPORT.md)
