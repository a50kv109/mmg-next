# MMG Core Architecture Specification v1.0 (Target Architecture)

> **Document Status:** `SPECIFIED` (Target Architecture Baseline — derived from architectural design milestones `Z-01.1`–`Z-01.3`)
> **Implementation Status:** **NOT YET IMPLEMENTED IN CODE.** The current `mmg-next` workspace implements the 5-package transitional mathematical core (`contracts`, `evidence`, `numerics`, `topology`, `geometry` oriented around `SurfaceModel` / `DomainModel -> GeometryMap -> ImageModel`). None of the `MMG Core v1.0` constructs defined below (`CoreObject`, `RepresentationRecord`, split `VerificationRecord` / `EvidenceRecord`, `WorkspaceContext`, `PatternLibrary`, or SPIs) exist as runtime packages yet.

---

## 1. Purpose, Scope, and Explicit Boundaries

### 1.1 Compact Universal Mathematical Core for 2D and 3D
**MMG Core** is a compact, domain-agnostic mathematical foundation for building specialized interactive geometric research stands in **2D and 3D**.

Its role is to understand, track, and verify at a foundational level:
- which typed geometric objects exist in a study;
- which constituent elements (`vertices`, `edges`, `faces`, `charts`, `strata`) compose them;
- which mathematical relations and constraints hold among them;
- which states and configurations are **admissible**, **inadmissible**, or **degenerate**; and
- what the geometry and topology of the locus where a condition vanishes, fails, or becomes impossible looks like.

### 1.2 Non-Goal Boundary: Not a CAS or Universal Solver
**MMG Core is NOT a general-purpose Computer Algebra System (CAS), an automated theorem prover, or a universal equation solver.**
- It does **not** attempt to symbolically solve arbitrary systems, replace domain-specific research logic, or swallow rendering/UI concerns.
- Heavy symbolic algebra, arbitrary-precision external evaluation, and domain-specific heuristics are delegated through strict Service Provider Interfaces (`ObjectAdapter`, `MathOracle`, `KnowledgePack`) to external oracles and specialized Tier 2/Tier 3 stands.

---

## 2. Core Data Model: Immutable `CoreObject` and Versioned Representations

### 2.1 Immutable `CoreObject`
Every geometric entity registered in MMG Core is represented by an immutable **`CoreObject`** anchored by a stable **`objectId`**:
- `objectId`: canonical deterministic identifier.
- `ambientDimension`: `2` (2D) or `3` (3D).
- `objectKind`: typed geometric category (point set, curve, parametric/implicit surface, planar/spatial figure, cell complex, constraint system, or family descriptor).
- `constitutiveSpec`: intrinsic topological/structural contract (e.g., boundary/quotient structure, constituent elements, parameter domain schema).

### 2.2 Multiple Simultaneous Representations via Separate Versioned Records
A single `CoreObject` may simultaneously possess multiple mathematical representations, including:
- **Coordinate** (discrete coordinates, vertices, sampled frames);
- **Constructive** (stepwise geometric constructions, relations, incidence constraints);
- **Parametric** (charts, maps $D \to \mathbb{R}^d$, jets);
- **Implicit** (level sets $F(x) = 0$, inequality regions);
- **Combinatorial / Topological** (cell complexes, chain complexes, quotient identifications).

**Critical Architectural Invariant (Non-Mutation of `CoreObject`):**
> **An immutable `CoreObject` MUST NEVER be mutated by attaching, converting, or refining representations.**
> Each representation is stored as a separate, immutable, versioned **`RepresentationRecord`** referencing `objectId` (`representationId`, `objectId`, `representationVersion`, `representationKind`, equivalence/derivation provenance, and approximation tolerances if applicable).

This guarantees that adding an implicit or cellular representation alongside an existing parametric representation preserves full provenance and never invalidates earlier verification references.

---

## 3. Verification Semantics: Orthogonal Outcomes, Scope, Claim Kind, and Stratification

### 3.1 Separation of `VerificationRecord` and `EvidenceRecord`
MMG Core strictly separates **what was claimed and concluded** from **what justification supports it**:

- **`VerificationRecord`** (immutable check verdict):
  - `verificationId`, `workspaceContextId`, `objectId`, `representationVersion` (exact version evaluated);
  - `claimKind` and `targetScope` (see §3.3);
  - `outcome`: one of the four formal outcomes (see §3.2);
  - `stratumPartition` / sub-domain references when an object or domain splits into regular and degenerate regions (see §3.4);
  - references (`evidenceIds[]`) to supporting `EvidenceRecord`s.
- **`EvidenceRecord`** (immutable mathematical provenance & justification):
  - `evidenceId`, certification tier (`NOT_EVALUATED`, `EMPIRICAL`, `ANALYTICAL`, `PROVED`, `CERTIFIED`), independence level, method/oracle identity, exact proof/witness payload, and cryptographic claim binding digest;
  - does **not** hold the domain-level pass/fail verdict itself and cannot silently re-interpret a chart-level defect as a global geometric proof.

### 3.2 Four Verification Outcomes
Every `VerificationRecord` yields exactly one of four unambiguous outcomes:

| Outcome | Mathematical Meaning |
| :--- | :--- |
| **`CONFIRMED`** | The claim is established under the declared `targetScope`, `claimKind`, `representationVersion`, and tolerance/oracle regime with admissible provenance. |
| **`REFUTED`** | A valid counterexample, violating sub-domain, or rigorous contradiction establishes that the claim fails. |
| **`UNDECIDED`** | Available representations, numerical precision, or oracle budgets cannot conclusively confirm or refute the claim (e.g., interval enclosure brackets zero without sign separation). |
| **`DEGENERATE_OR_UNDEFINED`** | The geometric object, coordinate chart, or constraint evaluation is singular, undefined, or structurally degenerate on the tested domain/stratum (preventing false `CONFIRMED`/`REFUTED` conflation). |

### 3.3 Orthogonal Dimensions: `targetScope` and `claimKind`
To keep the outcome enum compact while eliminating semantic ambiguity, every verification query MUST explicitly declare two orthogonal dimensions:

1. **`targetScope`** — distinguishes **single-instance**, **existential**, and **universal** claims:
   - `SINGLE_OBJECT`: checks whether the condition holds on one concrete object/configuration (`objectId` at fixed parameters).
   - `FAMILY_EXISTENCE`: checks whether **at least one** admissible object or parameter configuration in a family satisfies the target condition (existential witness).
   - `FAMILY_UNIVERSAL`: checks whether the condition holds for **every** admissible object or parameter configuration across the family or domain.
   *(A single existential witness confirms `FAMILY_EXISTENCE`, not `FAMILY_UNIVERSAL`; failing for one member refutes `FAMILY_UNIVERSAL`, not `FAMILY_EXISTENCE`.)*

2. **`claimKind`** — distinguishes **condition satisfaction** from **zero-set / failure-locus existence**:
   - `GEOMETRIC_CONDITION`: verifies a structural or geometric property (e.g., local immersion, smoothness, injectivity, constraint satisfaction, non-intersection).
   - `ZERO_SET_EXISTENCE`: investigates whether and where a scalar/vector defect, obstruction, Jacobian determinant, or constraint residual **vanishes, changes sign, or becomes impossible** (characterizing the geometry of failure/degeneracy sets rather than treating them merely as errors).

### 3.4 Mixed Admissible and Degenerate Configurations
When a single object, domain, or parameter family exhibits **both** admissible (regular) regions and degenerate/undefined subsets (e.g., poles, pinch points, seam folds, boundary singularities alongside smooth interior strata):
- MMG Core **MUST NOT** collapse the mixed configuration into a single undifferentiated status.
- The evaluator partitions the domain or family into explicit **strata** (`admissible` strata vs `degenerate/boundary/singularity` loci) and records **separate `VerificationRecord` entries** per stratum, preserving each sub-region's own `outcome`, `claimKind`, and supporting `EvidenceRecord`s.

---

## 4. Iterative Exploration: `Workspace / Query Context`

Geometric research is iterative (refining meshes, narrowing interval boxes, switching from parametric to implicit representations, exploring parameter families). MMG Core models this via an explicit, versioned **`Workspace / Query Context`**:
- captures active tolerance policy, interval/root subdivision depth, oracle selection, parameter domain slice, and selected `representationVersion`s;
- allows incremental re-querying and progressive narrowing without mutating `CoreObject`, `RepresentationRecord`, or historical `VerificationRecord` / `EvidenceRecord` snapshots;
- enables reproducible cross-run comparisons and experimental audit trails (supporting future `Z-01`–`Z-04` research studies).

---

## 5. Cumulative `Pattern Library`

MMG Core accumulates mathematical research experience across specialized stands in a structured **`Pattern Library`** (degeneration signatures, canonical counterexample families, invariant recognition patterns, and certified decision templates).

Every entry in the Pattern Library carries an explicit, strictly guarded status:

| Pattern Status | Meaning & Promotion Requirements |
| :--- | :--- |
| **`UNVERIFIED_HEURISTIC`** | Exploratory pattern, empirical indicator, or conjectured signature observed during research. Useful for search guidance and stand diagnostics; **cannot** justify `CONFIRMED` or `REFUTED` verification verdicts. |
| **`VERIFIED_ALGORITHM`** | Reproducible computational/interval/topological detection algorithm with explicit error bounds, tested failure modes, and passing automated verification/oracle benchmarks. |
| **`MATHEMATICAL_THEOREM`** | Proven mathematical statement or structural invariant with formally documented preconditions, explicit domain/scope bounds, and auditable proof/oracle provenance. |

Heuristic observations (`UNVERIFIED_HEURISTIC`) never automatically graduate into theorems (`MATHEMATICAL_THEOREM`); promotion requires independent mathematical proof or certified validation protocols.

---

## 6. Extension Architecture: Three Service Provider Interfaces (SPIs)

MMG Core remains compact by exposing exactly three clean extension points:

1. **`ObjectAdapter` (Domain-to-Core Bridge)**
   - Translates domain-specific geometric definitions (2D constructions, 3D parametric surfaces, implicit level sets, meshes, or transitional `SurfaceModel` instances) into immutable `CoreObject`s and versioned `RepresentationRecord`s without leaking stand/UI dependencies into the core.
2. **`MathOracle` (External Solver / Verifier Bridge)**
   - Connects external exact, symbolic, or arbitrary-precision tools (e.g., SymPy, mpmath, external SMT/CAD or specialized root/quadrature solvers) to verify claims or refine intervals, returning verifiable artifacts packaged into `EvidenceRecord`s.
3. **`KnowledgePack` (Domain Knowledge & Pattern Bridge)**
   - Registers domain-specific theorem registries, degeneration catalogs, and curated entries into the `Pattern Library` with explicit initial statuses (`UNVERIFIED_HEURISTIC`, `VERIFIED_ALGORITHM`, `MATHEMATICAL_THEOREM`) and provenance metadata.

---

## 7. Transition Mapping: Current `mmg-next` Codebase vs. Target MMG Core v1.0

| Capability Area | Current Codebase (`mmg-next/packages/*`) | Status | Target `MMG Core v1.0` Architecture |
| :--- | :--- | :--- | :--- |
| Core contracts & identifiers | `SurfaceModel<P>`, `DomainModel`, `GeometryMap`, `ImageModel`, `CanonicalStateId`, `ImageStateId` | `IMPLEMENTED` / `PARTIALLY IMPLEMENTED` (for 2D parametric surfaces) | Immutable `CoreObject` + separate versioned `RepresentationRecord`s (`Coordinate`, `Constructive`, `Parametric`, `Implicit`) for 2D & 3D |
| Verification & Evidence | `EvidenceRecord`, `lattice.ts`, `guard.ts` (including local M3.1.3-B.3 provenance WeakMap + `claimBindingDigest`) | `IMPLEMENTED` (B.3 local, pending GitHub clean-clone audit) | Split `VerificationRecord` vs `EvidenceRecord`, `Workspace / Query Context`, 4 orthogonal outcomes + `targetScope` × `claimKind` + mixed-stratum splitting |
| Numerics & Solvers | `ieee754`, `intervalBasic`, `intervalTrig`, `intervalDual1`, `dual2`, `intervalAdapter` (`numerics/root` empty) | `IMPLEMENTED` (`primitives` + `intervalAdapter`); `PLANNED` (`numerics/root`, `GK7_15`, SymPy/mpmath) | Pluggable `MathOracle` SPI + certified interval root / quadrature / zero-set solvers |
| Topology & Geometry | `@mmg-next/topology` (`cellComplex`, `chainComplex`, `homology`, `vertexLink`); `@mmg-next/geometry` (`differentialMetrics`, `regularityEngine`, `legacyCompat`, `controlModels`) | `IMPLEMENTED` (requires independent verification of local B.3 & new packages) | Generalized 2D/3D topological & geometric engines operating over `CoreObject` representations and reporting stratified `VerificationRecord`s |
| Knowledge & Extensions | Domain control models (Sphere, Torus, Klein Figure-8); legacy Möbius KB in `docs/research/knowledge-base/` | `SPECIFIED` / `RESEARCH` (Möbius `SurfaceModel` adapter not yet in `mmg-next`) | `Pattern Library` (`UNVERIFIED_HEURISTIC` / `VERIFIED_ALGORITHM` / `MATHEMATICAL_THEOREM`) + `ObjectAdapter`, `MathOracle`, `KnowledgePack` SPIs |
