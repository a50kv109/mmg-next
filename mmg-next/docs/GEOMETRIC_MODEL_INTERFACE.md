# MMG Next — Geometric Model Interface Specification

## 1. Core Principle
The geometric model defines the shape; MMG Next provides the universal mathematical, numerical, and verification engine.

$$\text{Geometry Model} (\text{Formulas, Parameters, Domain}) \xrightarrow{\text{SurfaceModel Interface}} \text{MMG Next Core} (\text{Diff, Interval Enclosure, Evidence})$$

## 2. Responsibilities

### Geometric Model Responsibilities:
- Mathematical parametrization equations $(x(u,v), y(u,v), z(u,v))$.
- Parameter domain specification (`ParameterDomainSpec`).
- Quotient topology and seam rules (`QuotientTopologySpec`).
- Validated parameter constraints (`ValidatedParams<P>`).

### MMG Next Core Responsibilities:
- Automatic differentiation (`Dual2`).
- Rigorous interval arithmetic and enclosure.
- Numerical stability and uncertainty analysis.
- Evidence tracking and certification proofs.

## 3. Interface Contracts (`@mmg-next/contracts`)
- `SurfaceModel<P>`
- `ParameterDomainSpec`
- `QuotientTopologySpec`
- `ValidatedParams<P>`
- `EvaluateSurface`
- `ComputeResult`
