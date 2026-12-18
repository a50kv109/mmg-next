# Geometric Model Integration Guide

## 1. How to Connect a New Parametric Surface Model
To connect a new geometric model (e.g., Sphere, Torus, Catenoid, Paraboloid) to MMG Next:

1. **Implement `SurfaceModel<P>`:**
   - Define parameter space bounds $(u, v) \in [u_{\min}, u_{\max}] \times [v_{\min}, v_{\max}]$.
   - Specify manifold dimension ($2$) and ambient dimension ($3$).
2. **Define Topology Seam Rules:**
   - Specify quotient topology and seam boundary transitions (`QuotientTopologySpec`).
3. **Provide Evaluation Function:**
   - Implement evaluation mapping parameters to position and automatic differentiation jets (`Dual2`) without depending on core numerics internals.
4. **Leverage Core Services:**
   - Automatically gain rigorous interval enclosures, derivative computation, evidence tracking, and canonical state hashing (`CanonicalStateId`).
