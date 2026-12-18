# Contributing to MMG Next

Thank you for your interest in contributing to MMG Next! Please follow these guidelines to ensure mathematical rigor, architectural integrity, and clean engineering standards.

## 1. Core Principles
- **Mathematical Rigor First:** Every numerical change or primitive modification must be accompanied by rigorous unit tests and interval bounds verification.
- **Strict Package DAG:** Never violate the unidirectional dependency flow (`contracts` $\leftarrow$ `evidence` $\leftarrow$ `numerics`).
- **No Classic Dependencies:** MMG Next is fully independent. Do not import code from MMG Classic.

## 2. Development Workflow
1. Fork the repository and create your feature branch.
2. Ensure TypeScript strict rules (`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`) are fully respected with 0 errors.
3. Run import boundary checks: `npx tsx scripts/checkImportBoundaries.ts`.
4. Run tests: `npm test`.
5. Submit a pull request with a detailed description of mathematical proofs or numerical checks.
