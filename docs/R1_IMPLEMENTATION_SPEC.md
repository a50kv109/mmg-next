# MMG Next — Спецификация реализации этапа R1 (`R1_IMPLEMENTATION_SPEC`)

**Статус документа:** R1 Implementation Design Review — **Remediated v1.1** (закрыты `AUD-03`, `AUD-04`, `AUD-10`, `AUD-11`; полностью согласовано с `R1_MATHEMATICAL_CONTRACTS.md`, `R1_NUMERICAL_FOUNDATION.md`, `R1_VERIFICATION_PLAN.md`, `R1_BENCHMARK_PLAN.md`)  
**Главный архитектурный постулат:** **Одно универсальное математическое ядро (`mmg-next`) $\longrightarrow$ множество геометрических моделей $\longrightarrow$ множество специализированных исследовательских стендов.**  
**Базовый аудит:** [`REMIX_MATHEMATICAL_AUDIT.md`](./REMIX_MATHEMATICAL_AUDIT.md), [`REMIX_CORE_ARCHITECTURE.md`](./REMIX_CORE_ARCHITECTURE.md), [`R1_PRE_IMPLEMENTATION_AUDIT.md`](./R1_PRE_IMPLEMENTATION_AUDIT.md).

---

## 1. Архитектурная организация: отдельный репозиторий `mmg-next`

- **`mobius-geometry-stand` (`MMG Classic`, Stage 1–3A)** сохраняется **полностью нетронутым** как независимый исторический контрольный репозиторий (SHA-256 `f8a4ca2b...`).
- **`mmg-next` (`MMG Next — Research Core`)** создаётся как **самостоятельный репозиторий** универсального headless-ядра, без каких-либо кодовых зависимостей от `MMG Classic` и без UI/графических библиотек на этапе `R1`.

### 1.1. Структура репозитория `mmg-next`
```text
mmg-next/
├── package.json                       # Workspace root (Node >= 22, strict TS, node:test)
├── tsconfig.base.json                 # strict, exactOptionalPropertyTypes, noUncheckedIndexedAccess
├── README.md
├── docs/                              # Спецификации и математические контракты
├── packages/                          # Headless-пакеты (0 зависимостей от React/DOM/Three.js)
│   ├── contracts/                     # @mmg-next/contracts — контракты 10 подсистем + CanonicalStateId + Errors
│   ├── evidence/                      # @mmg-next/evidence — EvidenceEngine (решётка + безисключительный Guard)
│   ├── numerics/                      # @mmg-next/numerics — чистые примитивы (Dual2, Interval) + адаптеры (Quadrature)
│   ├── core/                          # @mmg-next/core — Domain, Topology, Geometry, Regularity, Models (R2)
│   ├── intersection/                  # @mmg-next/intersection — Hybrid Intersection & Classification (R4)
│   └── verification/                  # @mmg-next/verification — V1–V8 suites, external comparator (R1.2/R3)
├── external/reference-oracle/         # Независимый Python-контур (SymPy + mpmath, dps=60) (R1.2)
├── fixtures/classic-regression/       # Неизменяемый read-only JSON-снапшот с manifest.json (SHA-256)
├── benchmarks/                        # 6-осевой воспроизводимый benchmark harness (R1.2+)
├── scripts/
│   ├── checkImportBoundaries.ts       # Статический контроль DAG импортов (вкл. чистоту горячих циклов numerics)
│   └── verifyDatasetChecksums.ts      # Проверка SHA-256 всех эталонов (R1.2)
└── apps/                              # Создаётся только на этапе R5 (специализированные исследовательские стенды)
```

### 1.2. Граф зависимостей 10 подсистем и внутренняя граница `@mmg-next/numerics` (закрывает `AUD-11`)

Чтобы исключить ненужные аллокации `EvidenceRecord` в горячих арифметических циклах, пакет `@mmg-next/numerics` строго разделяется на **два внутренних подслоя** (контролируется `scripts/checkImportBoundaries.ts`):
- **`numerics/primitives`** (`ieee754.ts`, `dual2.ts`, `intervalBasic.ts`, `intervalTrig.ts`): зависит **ТОЛЬКО от `@mmg-next/contracts`** (0 импортов `@mmg-next/evidence`, 0 аллокаций `EvidenceRecord` внутри арифметики!).
- **`numerics/solvers`** (`quadrature.ts`, адаптер `intervalAdapter.ts`): зависит от `numerics/primitives`, `@mmg-next/contracts` и `@mmg-next/evidence` — формирует `ComputeResult<T>` с прикреплённым `EvidenceRecord` на границе высокоуровневых операций.

| # | Подсистема | Пакет / Модуль | Этап реализации | Разрешённые зависимости | Запрещённые зависимости |
|---|---|---|---|---|---|
| 1 | `Evidence Engine` | `@mmg-next/evidence` | **R1.1** | `@mmg-next/contracts` | Всё остальное |
| 2a | `Numerical Primitives` (`Dual2`, `Interval`) | `@mmg-next/numerics/primitives` | **R1.1** (`Dual2`, `intervalBasic`), **R1.2** (`intervalTrig`) | `@mmg-next/contracts` | `@mmg-next/evidence`, `core`, `intersection`, UI |
| 2b | `Numerical Solvers` (`Quadrature`, адаптеры) | `@mmg-next/numerics/solvers` | **R1.1** (адаптер `Interval→ComputeResult`), **R1.2** (`Quadrature2D`) | `@mmg-next/contracts`, `numerics/primitives`, `@mmg-next/evidence` | `core`, `intersection`, UI |
| 3 | `Parameter Domain` | `@mmg-next/core/domain` | Контракт: **R1.1**; Реализация: **R2** | `@mmg-next/contracts` | `intersection`, UI |
| 4 | `Surface Model` | `@mmg-next/core/models` | Контракт: **R1.1**; Модели: **R2** | `@mmg-next/contracts`, `@mmg-next/numerics` | `intersection`, `verification`, UI |
| 5 | `Topology Engine` | `@mmg-next/core/topology` | Контракт + валидатор: **R1.1**; Движок: **R2** | `@mmg-next/contracts`, `core/domain`, `@mmg-next/evidence` | `intersection`, UI |
| 6 | `Geometry Engine` | `@mmg-next/core/geometry` | Тонкий контракт: **R1.1**; Движок: **R2** | `@mmg-next/contracts`, `@mmg-next/numerics`, `core/*`, `@mmg-next/evidence` | `intersection`, UI |
| 7 | `Regularity Engine` | `@mmg-next/core/regularity` | Тонкий контракт: **R1.1**; Движок: **R2** | `core/geometry`, `@mmg-next/numerics`, `@mmg-next/evidence` | `intersection`, UI |
| 8 | `Intersection Engine` | `@mmg-next/intersection` | Тонкий контракт: **R1.1**; Движок: **R4** | `core/*`, `@mmg-next/numerics`, `@mmg-next/evidence` | UI |
| 9 | `Classification Engine` | `@mmg-next/intersection/classify` | Тонкий контракт: **R1.1**; Движок: **R4** | `core/topology`, `core/regularity`, `@mmg-next/intersection`, `@mmg-next/evidence` | UI |
| 10 | `Verification Engine` | `@mmg-next/verification` | Каркас + V1/V3: **R1.2**; Полный V1–V8: **R3** | Внешние эталоны `external/`, `fixtures/`, **только публичные входы** тестируемых пакетов | Приватные внутренние файлы `numerics`/`core` |

### 1.3. Правила версионирования математических контрактов
- Двойная версия: `packageVersion` (SemVer) + `CONTRACT_VERSION = '1.0.0'` в каждом контракте.
- **MAJOR:** изменение математического определения, знаков, склеек, правил `EvidenceTier` или формата `CanonicalStateId` (требует ADR и регенерации эталонов).
- **MINOR:** добавление опциональной возможности/модели/функции без изменения существующей семантики.
- **PATCH:** багфикс или оптимизация в пределах контракта.

---

## 2. Разделение этапа R1 на `R1.1` и `R1.2`

- **`R1.1 — Mathematical Foundation`:** минимальные контракты (`SurfaceModel` с `manifoldDimension: 2` / `ambientDimension: 3` и `ValidatedParams<P>`, `ParameterDomainSpec`, посторонняя `QuotientTopologySpec` с `validateTopologySpec`), алгоритм `CanonicalStateId` (SHA-256 + 6 тестовых векторов), единая модель `ComputeResult`/`NumericalStatus`/`UNKNOWN`, `EvidenceEngine` (решётка + безисключительный `requestPromotion`), `Dual2` (с разделением `Dual2Values` и `Dual2Status` + полный `powConst`), базовая интервальная арифметика (`+,-,*,/,sqr,sqrt` по Теореме 1 + 1a, прямой 9-случайный алгоритм деления, строгий `0/0 → INDETERMINATE`, `Vec3IntervalResult` и адаптер в `ComputeResult`).
- **`R1.2 — Numerical Foundation`:** сертифицированная 4-словная редукция Коди–Уэйта `sinCertified`/`cosCertified` (`|x| ≤ 2^20`), адаптивная 2D-квадратура `GK7_15` с анизотропными ошибками $E_u, E_v$ и контрольными `GL-32/64` + `Simpson`, внешний Python-контур `SymPy`/`mpmath` с направленно округлёнными `binary64`-границами, автоматический `DiscrepancyReport` и 6-осевая система бенчмарков.

*Обоснование:* сложные численные алгоритмы (`sinCertified`, `GK7_15`) опираются на доказательно проверенные контракты ошибок, `EvidenceEngine` и базовую интервальную арифметику `R1.1`.

---

## 3. Обновлённая матрица приёмки компонентов R1

| Компонент (Подэтап) | Математический контракт | Вход / Выход | Тесты и независимые эталоны | Критерии корректности | Известные ограничения |
|---|---|---|---|---|---|
| **Contracts, Topology Data & `CanonicalStateId`** (`R1.1`) | `R1_MATHEMATICAL_CONTRACTS.md` §1–2.3, §2.5 | `ValidatedParams<P>`, `QuotientTopologyData`, `CanonicalStateId` (`mmg1:<sha256>`) | 6 верифицированных SHA-256 векторов (`TV-01..TV-06`), тесты конуса (1 полюс), сферы, тора, $\mathbb{R}P^2$, Мёбиуса | 0 `throw` на невалидных входах; `TV-03 !== TV-04`; `TV-02a === TV-02b` | Однокарточная прямоугольная область $\Omega$ на R1–R2 |
| **Evidence Engine** (`R1.1`) | `R1_MATHEMATICAL_CONTRACTS.md` §2.4 | `EvidenceRecord`, `PromotionResult`, `CertificationProof` | Аксиомы решётки + все запрещённые повышения + санитизация повреждённых записей | 100% запрещённых повышений отклоняются через `{ allowed: false }` без `throw` | Проверяет дисциплину доказательств, но не сам текст человеческого доказательства |
| **Dual2 AD** (`R1.1`) | `R1_MATHEMATICAL_CONTRACTS.md` §3 | `Dual2 { status, values, flags }`, `Vec3Dual2Result` | Универсальные эталоны (полиномы, сфера, тор, катеноид, композиция) + read-only снапшот R2.1 (60 точек) | Отн. ошибка $\le 10^{-14}$; 0 скрытых `NaN`; все особые точки (`1/0, sqrt(0), powConst`) возвращают точный `Dual2Status` | Консервативный `SINGULAR_DERIVATIVE` при $t=0$ для любого нецелого $p \notin \mathbb{Z}$ |
| **Basic Interval** (`R1.1`) | `R1_NUMERICAL_FOUNDATION.md` §1 | `IntervalResult`, `Vec3IntervalResult` + адаптер в `ComputeResult` | Доказательство Теоремы 1 + 1a + точный рациональный `BigInt`-оракул + все 9 случаев деления + мутант | 0 нарушений включения; полож. underflow сохраняет `lo = 0`; `0/0 → INDETERMINATE` (`UNKNOWN`) | Расщепление деления `divSplit` при $0 \in (c,d)$ отложено до R4 (в R1.1 возвращается `[-∞,+∞]` + `ZERO_IN_DIVISOR`) |
| **Extended Interval (`sin/cos`)** (`R1.2`) | `R1_NUMERICAL_FOUNDATION.md` §2 | `IntervalResult` (4-словная редукция $P_1..P_4$ + Тейлор 15/16 + остаток Лагранжа) | `mpmath.iv` (`soundnessMaxLoHex`/`soundnessMinHiHex`) + запрет нативного `Math.sin/cos` | 0 нарушений включения; ширина $\le 10^{-13}$ для точечных $|x|\le 2^{20}$; за $2^{20}$ возврат `[-1,1]` | Экзотические `exp/log/atan2` вне R1 (`UNCERTIFIED_FALLBACK` / `UNKNOWN` до реализации) |
| **Adaptive Quadrature** (`R1.2`) | `R1_NUMERICAL_FOUNDATION.md` §3 | `ComputeResult<Quadrature2DResult>` (`GK7_15`, `GL-32/64`, `Simpson`) | `mpmath.quad` (60 знаков) + кросс-сверка `GK` vs `GL-64` vs `Simpson` | Совпадение $\le \max(\text{absTol}, \text{relTol}|I|)$; при лимите — `BUDGET_EXHAUSTED` + `HEURISTIC` | Численный метод: потолок `VERIFIED_NUM` (никогда `PROVED`/`CERTIFIED`) |
| **External Verification & Benchmarks** (`R1.2`) | `R1_VERIFICATION_PLAN.md`, `R1_BENCHMARK_PLAN.md` | `ReferenceDataset.json`, `DiscrepancyReport.json`, `BenchmarkReport.json` | SHA-256 манифест + `checkImportBoundaries.ts` + smoke-прогон 6 осей | 0 нарушений контрольных сумм и графа импортов; воспроизводимые `p50/p95/p99` | Критерии производительности для R2–R5 устанавливаются **после** базовых замеров R1.2 |

---

## 4. Точный перечень файлов нового проекта `mmg-next` для `R1.1`

```text
mmg-next/
├── package.json
├── tsconfig.base.json
├── README.md
├── packages/
│   ├── contracts/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── version.ts               # CONTRACT_VERSION = '1.0.0'
│   │       ├── mathPrimitives.ts        # Vec3, UVPoint, SurfaceJet2, float64ToHex
│   │       ├── canonicalStateId.ts      # Детерминированный SHA-256 алгоритм mmg1:<hash> (AUD-03)
│   │       ├── uncertainty.ts           # ComputeResult<T>, NumericalStatus, DomainError
│   │       ├── evidence.ts              # EvidenceTier, EvidenceRecord, IndependenceLevel, CertificationProof, PromotionResult (AUD-04)
│   │       ├── domain.ts                # ParameterDomainSpec (без poleSides) (AUD-05)
│   │       ├── topology.ts              # EdgeTopologyRule, QuotientTopologyData, QuotientTopologySpec, validateTopologySpec (AUD-05)
│   │       ├── surfaceModel.ts          # ValidatedParams<P>, SurfaceModel<P> (manifoldDim=2, ambientDim=3) (AUD-06)
│   │       ├── stubs.ts                 # Тонкие read-only интерфейсы Geometry/Regularity/Intersection/Classification
│   │       ├── canonicalStateId.test.ts # 6 проверенных SHA-256 векторов TV-01..TV-06
│   │       └── contracts.test.ts        # Тесты валидации топологии (вкл. конус) и ValidatedParams
│   ├── evidence/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── lattice.ts               # combineEvidence, downgradeEvidence, sanitizeEvidence
│   │       ├── guard.ts                 # requestPromotion (без throw) + assertValidEvidenceInvariant (debug)
│   │       └── evidence.test.ts
│   └── numerics/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── primitives/
│           │   ├── ieee754.ts           # nextUp / nextDown (DataView Float64/BigUint64)
│           │   ├── dual2.ts             # Dual2 { status, values, flags }, Vec3Dual2Result, powConst, atan2, hypot (AUD-01)
│           │   ├── intervalBasic.ts     # IntervalResult, Vec3IntervalResult, 9-case div, sign-preserving underflow (AUD-02)
│           │   ├── ieee754.test.ts
│           │   ├── dual2.test.ts        # Универсальные эталоны + фикстура R2.1 + сингулярности
│           │   └── intervalBasic.test.ts # 9-case div + BigInt rational soundness oracle + мутант
│           └── solvers/
│               ├── intervalAdapter.ts   # Маппинг IntervalResult / Vec3IntervalResult -> ComputeResult + EvidenceRecord (AUD-02, AUD-11)
│               └── intervalAdapter.test.ts
├── fixtures/
│   └── classic-regression/
│       ├── manifest.json                # Происхождение из MMG Classic + SHA-256
│       └── r21_derivatives_sample.json  # Read-only контрольная выборка 60 точек (AUD-10)
└── scripts/
    └── checkImportBoundaries.ts         # Проверка DAG пакетов и чистоты numerics/primitives (AUD-11)
```

---

## 5. Критерии готовности к программированию `R1.1`

Все обязательные замечания аудита (`AUD-01`–`AUD-06` для `R1.1` и `AUD-07`–`AUD-08` для `R1.2`) закрыты в документации. Переход к созданию репозитория `mmg-next` и программированию `R1.1` готов к запуску сразу после подтверждения владельца проекта.
