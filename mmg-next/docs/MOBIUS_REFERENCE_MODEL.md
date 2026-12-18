# Möbius Reference Model: From Classic to MMG Next

## 1. Overview
The Möbius strip is the inaugural reference geometric model in MMG Next. To maintain clarity and historical integrity, we distinguish three aspects of the Möbius project:

### A. Möbius Classic (Historical Stand)
- **Status:** IMPLEMENTED / PRESERVED.
- **Description:** The legacy single-monolith application (`mobius-geometry-stand`) containing UI, Three.js rendering, and embedded mathematical evaluation. Preserved for historical reference and as the source of read-only regression fixtures (`mmg-next/fixtures/classic-regression/`, SHA-256 `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`).
- **Runtime Dependency:** None. Classic does not consume MMG Next core packages at runtime.

### B. Möbius Geometric Model (Tier 2)
- **Status:** PLANNED / SPECIFIED.
- **Description:** The formal mathematical parametrization of the Möbius strip conforming to the `SurfaceModel<P>` contract defined in `@mmg-next/contracts`. (Not yet implemented).

### C. Möbius Research Stand (Tier 3)
- **Status:** PLANNED.
- **Description:** The future refactored interactive research application that will utilize MMG Next core services and the Möbius geometric model.
