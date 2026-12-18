# MMG Next — Architecture Specification

## 1. Architectural Philosophy
MMG Next is built on the principle of **Universal Mathematical Core → Parametric Surface Models → Specialized Research Stands**. 

The core provides rigorous numerical and symbolic primitives, certification lattices, and canonical state management without binding to any specific geometric shape or UI framework.

---

## 2. Package Topology & Import Boundaries

MMG Next enforces a strict acyclic dependency DAG:

```text
@mmg-next/contracts (Leaf)
       ▲
       │
@mmg-next/evidence
       ▲
       │
@mmg-next/numerics (Root)
```

- **`@mmg-next/contracts`**: Zero dependencies. Defines pure data interfaces, types, math primitives, interval types, topology rules, surface model specs, and `CanonicalStateId`.
- **`@mmg-next/evidence`**: Depends only on `@mmg-next/contracts`. Implements the certification lattice, promotion guard, and theorem registry.
- **`@mmg-next/numerics`**: Depends on `@mmg-next/contracts` and `@mmg-next/evidence`. Implements IEEE-754 interval arithmetic (`intervalBasic`), interval adapters (`intervalAdapter`), and dual number automatic differentiation (`dual2`).
- **`scripts/checkImportBoundaries.ts`**: Static AST-based boundary validator that fails builds on any circular or unauthorized cross-package imports.

---

## 3. Mathematical & Numerical Subsystems

### 3.1 Dual2 Automatic Differentiation (`dual2.ts`)
Implements bivariate second-order dual numbers $f(u, v) + f_u \epsilon_1 + f_v \epsilon_2 + f_{uu} \frac{\epsilon_1^2}{2} + f_{uv} \epsilon_1 \epsilon_2 + f_{vv} \frac{\epsilon_2^2}{2}$.
- Exact algebraic closure for polynomials, rational functions, and transcendental functions (`sin`, `cos`, `tan`, `exp`, `log`, `sqrt`, `sinh`, `cosh`, `tanh`, `atan`, `atan2`, `hypot`).
- Zero hidden `NaN` propagation via explicit `Dual2Status` checking.

### 3.2 Interval Arithmetic (`intervalBasic.ts`)
Rigorous enclosure of real arithmetic with directed rounding (`nextUp`, `nextDown`):
- 9-case division without `1/d` overflow vulnerabilities.
- Theorem 1a sign-preserving underflow handling.
- BigInt exact rational oracle test suite (>1,800 random rational checks).

### 3.3 Evidence Lattice (`lattice.ts`, `guard.ts`)
- Certification tiers: `NOT_EVALUATED` < `EMPIRICAL` < `ANALYTICAL` < `PROVED` < `CERTIFIED`.
- Guard prevents unauthorized promotion without satisfying mathematical invariants.

---

## 4. Decoupling from MMG Classic
MMG Classic is an external historical codebase. MMG Next imports zero files from Classic. Classic R2.1 numerical samples are stored strictly as read-only regression fixtures (`fixtures/classic-regression/`) with SHA-256 provenance hashes.
