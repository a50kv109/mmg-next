# Status: IMPLEMENTED

The following capabilities are fully implemented in MMG Next R1.1:
- `@mmg-next/contracts`: mathPrimitives, uncertainty, interval, dual2Types, domain, topology, surfaceModel, canonicalStateId.
- `@mmg-next/evidence`: Certification lattice, promotion guard, theorem registry.
- `@mmg-next/numerics`: IEEE-754 primitives, interval arithmetic (9-case division, BigInt rational oracle), Dual2 automatic differentiation (8 benchmarks, Classic R2.1 regression).
- Static import boundary & DAG cycle checker (`scripts/checkImportBoundaries.ts`).
