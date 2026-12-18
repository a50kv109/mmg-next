# Repository Structure Audit & Architectural Boundaries

## 1. Scope and Findings of the Audit
An inspection of the repository reveals two historical layers coexisting in the workspace:
1. **Classic Stand / Root Layer (`src/`, root `package.json`, etc.):** The historical Möbius Geometry Stand application.
2. **MMG Next Core Layer (`mmg-next/`):** The newly developed, independent mathematical core (`contracts`, `evidence`, `numerics`) developed during Stage R1.1.

## 2. Decoupling Rules & Boundaries
- **No Circular Imports:** MMG Next core packages (`@mmg-next/*`) import zero files from the Classic stand (`src/` or root application code).
- **Classic as Regression Fixture Source:** Classic remains an independent historical application. Its regression fixtures are read-only data (`mmg-next/fixtures/classic-regression/`, SHA-256 `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`).
- **Independent Future Stand:** Classic itself is not scheduled for runtime integration or upgrade. Instead, a future refactored research stand will be developed as a separate Tier 3 application consuming MMG Next core contracts.
