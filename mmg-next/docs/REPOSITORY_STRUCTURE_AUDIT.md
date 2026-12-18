# Repository Structure Audit & Architectural Boundaries

## 1. Scope and Findings of the Audit
An inspection of the repository reveals two historical layers coexisting in the workspace:
1. **Classic Stand / Root Layer (`src/`, root `package.json`, etc.):** The historical Möbius Geometry Stand application.
2. **MMG Next Core Layer (`mmg-next/`):** The newly developed, independent mathematical core (`contracts`, `evidence`, `numerics`) developed during Stage R1.1.

## 2. Decoupling Rules & Boundaries
- **No Circular Imports:** MMG Next core packages (`@mmg-next/*`) import zero files from the Classic stand (`src/` or root application code).
- **Classic as Regression Fixture:** Historical derivative samples from Classic R2.1 are preserved strictly as read-only regression fixtures (`mmg-next/fixtures/classic-regression/`) with SHA-256 provenance hashes (`97971adb...`).
- **Unified Vision:** As established in architectural alignment, Classic is not an enemy or foreign body; it is the historical predecessor and the first reference research application that will eventually integrate with MMG Next core contracts.
