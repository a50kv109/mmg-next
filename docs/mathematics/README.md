# Mathematical Specification (`docs/mathematics/`)

> **Канонические документы раздела (актуализированы под Stage 3A):**
> - [`MATHEMATICAL_MODEL.md`](MATHEMATICAL_MODEL.md) — полная математическая модель (ядро R2.1 + результаты E-02B + границы применимости и `PENDING`).
> - [`TOPOLOGY_MODES.md`](TOPOLOGY_MODES.md) — спецификация топологических режимов (`mobius`, `orientable-annulus`, `control-cylinder`), склейки, голономии и статуса $n = 2$ (Stage 3A) vs $n = 4$ (Stage 3B — не реализован).

## 1. Canonical Parameterization

Let $u \in [0, 2\pi]$ be the longitudinal angle and $v \in [-1, 1]$ be the dimensionless transverse coordinate. With full strip width $W > 0$, half-width $w = W / 2$, $q = w \cdot v$, positive scale factors $(s_x, s_y, s_z) > 0$, integer half-twist count $n$, explicit `topologyMode` (`'mobius' | 'orientable-annulus' | 'control-cylinder'`), and phase `twistOffset`:

$$\theta(u) = \frac{n}{2} \left(u + \text{twistOffset}\right)$$

$$\begin{aligned}
x(u, v) &= s_x \left(R + q \cos\theta(u)\right) \cos u \\
y(u, v) &= s_y \left(R + q \cos\theta(u)\right) \sin u \\
z(u, v) &= s_z \, q \sin\theta(u)
\end{aligned}$$

- **Classical Möbius domain (`topologyMode = 'mobius'`, default):** odd $n \in \{1, 3, 5, \dots\}$, antiperiodic seam identification $(0, v) \sim (2\pi, -v)$, canonical MVP at $n = 1, \text{twistOffset} = 0$.
- **Stage 3A Orientable Annulus domain (`topologyMode = 'orientable-annulus'`):** computational core currently accepts strictly **$n = 2$** (even $n = 4$ belongs to unimplemented Stage 3B), periodic seam identification $(0, v) \sim (2\pi, +v)$, $b = 2, \omega = 0, \chi = 0$, twisted ruled surface with $K < 0$ (not a flat cylinder).
- **Control Cylinder (`topologyMode = 'control-cylinder'`):** $n = 0$, $K \equiv 0$, flat reference cylinder.
- **Discrete grid bounds (`validateGridParams`)**: $N_u \ge 16$, $N_v \ge 4$, $N_v$ even.

## 2. Mathematical Contracts & Orthogonal Statuses

Evaluated in `src/math/topologyMode.ts`, `src/math/mobius.ts`, `src/math/topology.ts`, and `src/math/canonicalState.ts`:

1. **`InputValidationStatus`**: `'OK'` or `'INVALID_DOMAIN'`. Invalid inputs yield `'NOT_EVALUATED'` for `geometryState` and `numericalCondition`. Even $n = 2$ is accepted only under `topologyMode = 'orientable-annulus'`; $n \ge 4$ even is currently rejected (`INVALID_DOMAIN`) until Stage 3B.
2. **`MeshValidationStatus`**: `'OK'`, `'INVALID_GRID_PARAMS'`, or `'NON_MANIFOLD_TOPOLOGY'`.
3. **`GeometryState`**:
   - For canonical `mobius` MVP ($n = 1, \text{twistOffset} = 0$) and regular surface:
     - `VALID`: $W / R < 2$
     - `AXIS_TOUCH`: $|W / R - 2| \le 10^{-6}$
     - `AXIS_CROSSED_EMBEDDED`: $2 < W / R < 4$
     - `SELF_CONTACT`: $|W / R - 4| \le 10^{-6}$
     - `SELF_INTERSECTING`: $W / R > 4$
   - For isotropic `orientable-annulus` ($n = 2, \text{twistOffset} = 0, s_x = s_y = s_z$) per E-02B:
     - `VALID`: $W / R < 2$
     - `AXIS_TOUCH`: $|W / R - 2| \le 10^{-6}$
     - `SELF_INTERSECTING`: $W / R > 2$ *(no `AXIS_CROSSED_EMBEDDED` regime; $W/R = 4$ is NOT first self-contact)*
   - `DEGENERATE`: genuine loss of surface regularity ($J \le \varepsilon$ or $EG - F^2 \le \varepsilon^2$).
   - `UNCLASSIFIED_EXPERIMENTAL`: odd $n \ge 3$, $\text{twistOffset} \neq 0$, or anisotropic $n = 2$.
   - `NOT_EVALUATED`: invalid continuous domain.
4. **`NumericalConditionStatus`**: `'WELL_CONDITIONED'`, `'ILL_CONDITIONED_METRIC'` ($\kappa(I) > 10^{10}$), `'SEAM_DISCONTINUITY_WARN'`, or `'NOT_EVALUATED'`.
5. **`TopologyConformanceStatus`**: `'CONFORMS_MOBIUS'`, `'CYLINDER_TOPOLOGY'`, `'NON_CONFORMING'`, or `'PENDING'`. *(В `src/math/topology.ts` комбинаторный токен `'CYLINDER_TOPOLOGY'` соответствует классу склейки $b=2, \omega=0, \chi=0$ — как для скрученного `orientable-annulus` ($K < 0$), так и для плоского `control-cylinder` ($K \equiv 0$); их геометрическое различие фиксируется через `TopologySpec` и кривизну $K$.)*
6. **Four-Tier Identity**:
   - `semanticId`: invariant entity ID reflecting mode and $n$ (e.g., `classical-mobius-n1`, `orientable-annulus-n2`, `experimental-mobius-n{n}`).
   - `configurationId`: strictly injective IEEE-754 representation across all `MobiusParams` fields including `topologyMode`.
   - `cacheKey`: 32-bit FNV-1a key (for memoization only).
   - `contentDigest`: Web Crypto SHA-256 hex digest over canonical sorted JSON payload (excluding `timestamp` and `contentDigest`).

## 3. Core Geometric Characteristics

- **Analytical Partial Derivatives (`evaluateMobiusDerivatives`)**: exact $r_u, r_v, r_{uu}, r_{uv}, r_{vv}$ (where $r_{vv} \equiv 0$ for the ruled surface).
- **First & Second Fundamental Forms (`computeLocalMetrics`)**:
  - $E = r_u \cdot r_u$, $F = r_u \cdot r_v$, $G = r_v \cdot r_v$, $D = EG - F^2$, $J = \|r_u \times r_v\|_2$.
  - Metric condition number $\kappa(I) = \lambda_{\max} / \lambda_{\min}$.
  - Unit normal $\mathbf{n} = (r_u \times r_v) / J$ (returns `NaN` when regularity is lost; no synthetic fallback normal is fabricated).
  - $e = r_{uu} \cdot \mathbf{n}$, $f = r_{uv} \cdot \mathbf{n}$, $g = r_{vv} \cdot \mathbf{n} = 0$.
- **Curvatures**:
  - Gaussian curvature: $K = (eg - f^2) / D$.
  - Signed local mean curvature: $H = (eG - 2fF + gE) / (2D)$; orientation-invariant $|H|$.
  - Principal curvatures: $k_{1,2} = H \pm \sqrt{\max(0, H^2 - K)}$.
- **Quadrature (`quadrature.ts`)**: 32×32 Gauss-Legendre area, 16×16 / 32×32 / 64×64 bending energy $E_{\text{bend}} = \int (k_1^2 + k_2^2) J \, du \, dv$, plus 2D Simpson quadrature cross-check.
- **Quotient Topology (`topology.ts`)**: `GlueMap` $(N_u, j) \sim (0, N_v - j)$ verifying 2-manifold vertex stars, connected components $c$, Euler characteristic $\chi = |V| - |E| + |F|$, $\beta_1 = 1 - \chi$ (strictly when $c = 1, b \ge 1$), boundary loops $b = 1$, and non-orientability $\omega = 1$.
- **Holonomy & Parallel Transport (`holonomy.ts`, R2.1 A1)**: distinguishes seam normal flip $\mathbf{n}(2\pi, -v) = -\mathbf{n}(0, v)$ and $\det(H_{2\pi}) = -1$ from $4\pi$ ($720^\circ$) identity restoration ($\det(H_{4\pi}) = +1$) and intrinsic Levi-Civita rotation $\Delta\theta_{\text{LC}}$.
- **Discrete Geometry Cross-Check (`discreteGeometry.ts`, `crossVerification.ts`, R2.1 B1)**: isolated triangle-mesh computations (mixed Voronoi areas, angle-defect $K$, cotangent mean curvature normal $|H_{\text{disc}}|$, discrete Gauss-Bonnet sum $= 2\pi\chi$, and Mismatch Principle $M_{\text{dist}} = 1 - |\langle H_{\text{disc}}, \mathbf{n}_{\text{ana}} \rangle| / \|H_{\text{disc}}\|$).
