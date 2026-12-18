# MMG Next — Universal Mathematical Geometry Core

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Status](https://img.shields.io/badge/Stage-R1.1_Completed-green.svg)](PROJECT_STATUS.md)
[![Tests](https://img.shields.io/badge/Tests-44%2F44_PASS-success.svg)](packages/)

> **Universal mathematical core for parametric geometry, numerical computation, verification, and future geometry research environments.**

---

## 1. What is MMG Next?

**MMG Next** is an independent, universal, headless mathematical and computational engine designed for parametric surfaces, differential geometry, certified interval arithmetic, rigorous evidence tracking, and canonical state identification.

The core architectural principle of MMG Next is strict separation of concerns:

$$\text{One Universal Mathematical Core} \longrightarrow \text{Multiple Geometric Models} \longrightarrow \text{Multiple Specialized Research Stands}$$

MMG Next **does not** depend on any specific geometric surface (such as the Möbius strip, torus, or sphere) or any visualization framework (like Three.js or React). Instead, it provides the fundamental mathematical infrastructure upon which any parametric geometric model and interactive research stand can be built.

---

## 2. Core Architectural Principles

1. **Universal Mathematical Foundation:** Primitives, dual numbers (`Dual2`), interval arithmetic, and verification proofs are entirely surface-agnostic.
2. **Strict Package Boundaries & DAG:** Unidirectional dependency flow (`contracts` $\leftarrow$ `evidence` $\leftarrow$ `numerics`), enforced statically via AST inspection (`scripts/checkImportBoundaries.ts`).
3. **Certified Evidence Lattice:** A formal promotion lattice (`NOT_EVALUATED` $\to$ `EMPIRICAL` $\to$ `ANALYTICAL` $\to$ `PROVED` $\to$ `CERTIFIED`) protected by a sealed compile-time Guard (`@mmg-next/evidence`).
4. **Reproducible Canonical States:** Deterministic 6-step SHA-256 state hashing (`CanonicalStateId`) ensuring unique fingerprints for parameter configurations.
5. **Decoupled from Classic:** MMG Classic is treated strictly as a historical source of regression fixtures (`fixtures/classic-regression/`); it is neither a dependency nor part of MMG Next architecture.

---

## 3. Architecture Overview

```text
             MMG NEXT
      Universal Mathematical Core
                   │
       ┌───────────┼───────────┐
       │           │           │
   Contracts    Evidence    Numerics
  (@contracts) (@evidence)  (@numerics)
       │           │           │
       └───────────┼───────────┘
                   │
          Future Geometry APIs
                   │
       ┌───────────┼───────────┐
       │           │           │
     Möbius       Torus      Sphere
       │           │           │
       └───────────┼───────────┘
                   │
       Specialized Research Stands
```

---

## 4. Implemented Capabilities (Stage R1.1)

| Package | Module / Feature | Status | Verification |
| :--- | :--- | :--- | :--- |
| **`@mmg-next/contracts`** | `mathPrimitives`, `uncertainty`, `interval`, `dual2Types`, `domain`, `topology`, `surfaceModel`, `canonicalStateId` | IMPLEMENTED | 13/13 tests pass, bit-for-bit SHA-256 vectors `TV-01`–`TV-06` |
| **`@mmg-next/evidence`** | Certification Lattice (`isValidCertificationProof`, `combineEvidence`), Guard (`createFrozenTheoremRegistry`, `requestPromotion`) | IMPLEMENTED | 6/6 tests pass, anti-escalation & sanitization verified |
| **`@mmg-next/numerics`** | IEEE-754 primitives (`nextUp`/`nextDown`, Theorem 1a), Interval Arithmetic (9-case division, underflow, rational oracle), `Dual2` (8 universal benchmarks, 60-point Classic R2.1 regression) | IMPLEMENTED | 25/25 tests pass, >1,800 oracle checks, $\text{relErr} \le 1\text{e-}14$ |
| **`scripts/`** | Static Import Boundary & DAG Cycle Checker | IMPLEMENTED | 6/6 tests pass, 0 violations across 29 files |

---

## 5. Getting Started & Installation

### Requirements
- Node.js $\ge$ 18.x
- npm $\ge$ 9.x

### Install Dependencies & Build
```bash
# Install dependencies for workspace root and packages
npm install --prefix mmg-next

# Run type checking and tests across all packages
npm --prefix mmg-next run typecheck
npm --prefix mmg-next run test
```

---

## 6. How to Connect a New Geometric Model

To connect a new geometric model (e.g., Torus, Sphere, Catenoid) to MMG Next:
1. Implement `SurfaceModel<P>` from `@mmg-next/contracts`.
2. Define `ParameterDomainSpec` and `QuotientTopologySpec`.
3. Provide an evaluation function mapping validated parameters to 3D position, tangent vectors, and derivative jets.
4. Let the core handle numerical differentiation, interval enclosure, and verification proofs.

See [docs/GEOMETRIC_MODEL_INTERFACE.md](docs/GEOMETRIC_MODEL_INTERFACE.md) for full interface contracts.

---

## 7. Documentation & AI Agent Guide

- **Project Status & Registry:** [PROJECT_STATUS.md](PROJECT_STATUS.md)
- **Architecture Specification:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Roadmap & Future Modules:** [ROADMAP.md](ROADMAP.md)
- **AI Agent Instructions:** [docs/AI_AGENT_GUIDE.md](docs/AI_AGENT_GUIDE.md)
- **Geometric Model Interface:** [docs/GEOMETRIC_MODEL_INTERFACE.md](docs/GEOMETRIC_MODEL_INTERFACE.md)
- **Implementation Report:** [mmg-next/R1_1_IMPLEMENTATION_REPORT.md](docs/R1_1_IMPLEMENTATION_REPORT.md)

---

## 8. License & Licensing Decision

See [docs/LICENSING_DECISION.md](docs/LICENSING_DECISION.md) for licensing options and owner review instructions.
