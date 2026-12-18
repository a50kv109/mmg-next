# Möbius Geometry Stand (`mobius-geometry-stand`)

**Интерактивная вычислительная лаборатория и исследовательский стенд для дифференциальной геометрии, топологии и верификации результатов на примере ленты Мёбиуса.**

- **Версия приложения (`package.json`):** `2.4.0-r2.1`
- **Текущий этап:** `Stage 3A — n=2 Computational Core` + `Documentation Update & Stand Capability Review` (поверх `Stage 1 — TopologySpec Foundation`, `Stage 2 — TopologySpec Production Integration`, `E-02B`, `M1.0.1`, `GRVL v0.1.1`)
- **Двойная верификация целостности:**
  - Исторический замороженный baseline `R2.1` (28 файлов в git-коммите `40499de4934811c47b5932f0359c73accb1dc2ad`, SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`): `npm run verify:baseline`
  - Расширенная архитектура `Stage 1–3A` (27 файлов в рабочем дереве, SHA-256 `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`): `npm run verify:extended`
- **Главные точки входа в документацию:**
  - [Текущее состояние проекта (`docs/PROJECT_STATUS.md`)](docs/PROJECT_STATUS.md)
  - [Обзорный анализ возможностей стенда (`docs/STAND_CAPABILITY_REVIEW.md`)](docs/STAND_CAPABILITY_REVIEW.md)
  - [Руководство для ИИ-агентов (`docs/AI_AGENT_GUIDE.md`)](docs/AI_AGENT_GUIDE.md) и [Порядок участия (`CONTRIBUTING.md`)](CONTRIBUTING.md)

---

## 1. Назначение проекта

**Möbius Geometry Stand (MMG)** — это интерактивная вычислительная и исследовательская лаборатория, предназначенная для:

- исследования дифференциальной геометрии (первой и второй квадратичных форм, гауссовой кривизны $K$, средней кривизны $H$ / $|H|$, главных кривизн $(k_1, k_2)$);
- синхронной 3D-визуализации поверхностей и 2D-атласа параметров;
- изучения топологии фактор-поверхностей с явным разделением топологических режимов (`topologyMode`: неориентируемая лента Мёбиуса `mobius` при нечётных $n$, ориентируемый аннулюс `orientable-annulus` при $n=2$ в вычислительном ядре, и контрольный цилиндр `control-cylinder`);
- численного вычисления интегральных геометрических величин (квадратуры Гаусса–Лежандра и 2D-метод Симпсона);
- дискретно-геометрической кросс-проверки на триангулированной сетке;
- исследования материальных деформаций, изометрического изгибания и разрезания шва с контролем материальной идентичности;
- проверки математических гипотез и верификации результатов вычислений (слой GRVL);
- проведения воспроизводимых вычислительных экспериментов с участием человека и ИИ и накопления научной памяти (`docs/research/knowledge-base/`).

> **Честные границы проекта:** MMG **не является** универсальной системой компьютерной алгебры (CAS) или автоматическим доказателем теорем. В текущей версии **Stage 3A** поддержка чётного $n = 2$ (`orientable-annulus`) реализована **в вычислительном ядре** (`src/math/`, `src/cutting/`, `src/mmgv/`), но **ещё не выведена в UI** (Stage 4 не начат), а режим $n = 4$ (Stage 3B) **не включён в код** (доказан аналитически в `E-02B`, но не реализован в runtime).

---

## 2. Ключевая концепция

В основе архитектуры стенда лежит принцип:

**`ONE GEOMETRY — ONE CANONICAL GEOMETRY STATE — MANY REPRESENTATIONS`**

Все визуализации, инспекторы, графики, паспорта и проверки строятся от единого неизменяемого канонического состояния `MobiusCanonicalState` (`src/math/canonicalState.ts`), параметризованного с явным `topologyMode` (`TopologySpec` из `src/math/topologyMode.ts`) и связываемого через шину представлений `GeometryRepresentationBus` (`src/mmgv/representationBus.ts`) в четырёх представлениях:

| Представление | Основные модули | Реальные возможности | Ограничения |
|---|---|---|---|
| **Аналитическое** | `src/math/topologyMode.ts`, `mobius.ts`, `quadrature.ts`, `holonomy.ts`, `inverseMap.ts` | Точные частные производные ($r_u, r_v, r_{uu}, r_{uv}, r_{vv}$), формы I/II, кривизны, квадратуры GL/Simpson, голономия $2\pi/4\pi$, локальная обратная проекция, `TopologySpec`, классификация состояний для `mobius` ($n=1$) и `orientable-annulus` ($n=2$, изотропный `twistOffset=0`) | Классификатор для `mobius` доказан строго при $n=1, \text{twistOffset}=0$; для `orientable-annulus` при $n=2$ — в изотропном случае ($s_x=s_y=s_z$, $\text{twistOffset}=0$); $n=4$ (Stage 3B) не включён; `inverseMap` локальный (не исчерпывающий детектор самопересечений) |
| **Материальное** | `src/cutting/materialIdentity.ts`, `chartAdapter.ts`, `seamGlue.ts`, `src/mmgv/materialSpatialMetrics.ts`, `seamAudit.ts` | Идентичность узлов/граней (`MaterialNodeID`, `MaterialFaceID`, `MaterialAddress`), склейка с учётом `TopologySpec` (`orientable-annulus` / `mobius`), разделение материальной деформации и пространственного движения, аудит шва и намеренного разреза (`intentional_cut`) | Разрез шва (`intentional_cut`) диагностирует остаточную деформацию переходной зоны (48 граничных треугольников); не является общим конечно-элементным солвером |
| **Пространственное ($\mathbb{R}^3$)** | `src/components/View3D.tsx`, `ParameterSpace2D.tsx`, `ElementInspectorPanel.tsx`, `src/mmgv/visualGeometry.ts` | Интерактивная WebGL-сцена Three.js, выбор треугольников с паспортом элемента, 2D-атлас $[0,2\pi]\times[-1,1]$, тестовые пространственные режимы (`normal_bend`, `radial_pull`, `shear_twist`, `intentional_cut`) | **UI не адаптирован под `orientable-annulus` ($n=2$)** (отложено до Stage 4): в `ParameterRail` доступны только нечётные $n \in \{1,3,5\}$, 2D-атлас и вкладка голономии содержат жёсткие допущения `mobius` (см. [`VISUALIZATION_CAPABILITIES.md`](docs/ui-design/VISUALIZATION_CAPABILITIES.md)) |
| **Дискретная сетка** | `src/math/mesh.ts`, `topology.ts`, `discreteGeometry.ts`, `crossVerification.ts` | Фактор-сетка `GlueMap` с поддержкой антипериодической (`mobius`, $b=1, \omega=1$) и периодической (`orientable-annulus`, $b=2, \omega=0$) склейки, смешанные площади Вороного, дискретная $K$ по дефекту угла, котангенсная $|H_{\text{disc}}|$, Гаусса–Бонне, $M_{\text{dist}}$ | Разделяет координатный корень с R2.1 (`PARTIAL_SHARED_ROOT`, не внешняя независимость); точность зависит от разрешения сетки $(N_u, N_v)$ |

---

## 3. Архитектура и фактическая структура проекта

```text
mobius-geometry-stand/
├── src/
│   ├── math/                     # [EXTENDED STAGE 3A — 18 файлов] TopologySpec (topologyMode.ts),
│   │                             #   каноническая модель R2.1 + n=2 orientable-annulus, производные,
│   │                             #   квадратуры, топология, голономия, дискретная геометрия,
│   │                             #   обратное отображение, 14 Golden Tests, 6 тестовых файлов (вкл. topologyMode.test.ts, n2.test.ts)
│   ├── developable/              # [FROZEN R2.1 — 8 файлов] Развёртываемые полосы (пресеты D1–D6),
│   │                             #   интегратор репера Френе/Дарбу, верификация развёртываемости
│   ├── cutting/                  # [EXTENDED STAGE 2/3A — 5 файлов] Материальная идентичность, симплициальные
│   │                             #   карты с учётом TopologySpec, склейка шва, сценарии Stage C1.1 (testC1.ts)
│   ├── grvl/                     # [M1 / M1.0.1 / STAGE 2 — 10 файлов] Geometry Result Validation Layer:
│   │   ├── experiments/          #   E01ParityExperiment.ts + E01ParityExperiment.test.ts
│   │   └── *.ts                  #   5 групп проверок, Provenance Auditor, grvl.test.ts (14 тестов)
│   ├── mmgv/                     # [EXTENDED STAGE 2/3A — 12 файлов] Шина представлений, материально-пространственные
│   │                             #   метрики, реестр происхождения, topology-aware аудит шва, визуальный бандл (38 тестов)
│   ├── components/               # [UI — 9 компонентов, Stage 4 НЕ НАЧАТ] Navbar, ParameterRail, View3D,
│   │                             #   ParameterSpace2D, AnalysisConsole, ElementInspectorPanel, VerificationPanel, Modals
│   ├── locales/                  # [i18n — 7 файлов] Словари RU / EN / UK, I18nProvider, i18n.test.ts
│   ├── utils/                    # [Утилиты — 4 файла] geometryCompare, workspaceLayout + unit-тесты
│   ├── App.tsx, main.tsx, types.ts, index.css
├── scripts/                      # Headless CLI-скрипты воспроизводимости
│   ├── runGoldenTests.ts         #   Запуск 14 Golden Tests (npm run test:golden)
│   ├── r2_1Baseline.ts           #   Git-проверка исторического коммита R2.1 (40499de4...)
│   ├── verifyBaselineManifest.ts #   Проверка 28 файлов R2.1 (npm run verify:baseline)
│   └── verifyExtendedArchitectureManifest.ts # Проверка 27 файлов Stage 1–3A (npm run verify:extended)
├── .github/workflows/ci.yml      # Автоматический CI (baseline, extended, lint, test, grvl, e01, golden, build)
├── docs/
│   ├── PROJECT_STATUS.md         # Единый актуальный статус проекта (Stage 3A)
│   ├── STAND_CAPABILITY_REVIEW.md # Итоговый 10-раздельный обзор возможностей и развития стенда
│   ├── RESEARCH_CAPABILITIES_ROADMAP.md # Дорожная карта исследовательских функций (треки A–D, P0/P1/P2)
│   ├── AI_AGENT_GUIDE.md         # Руководство по работе с лабораторией для ИИ-агентов
│   ├── ROADMAP_RESEARCH.md       # Исследовательская дорожная карта M0–M5 + Stage 1–4
│   ├── architecture/             # ARCHITECTURE_OVERVIEW, AI_RESEARCH_INTERFACE, GRVL_V0_1_SPEC, контракты
│   ├── mathematics/              # MATHEMATICAL_MODEL, TOPOLOGY_MODES, спецификация R2.1
│   ├── ui-design/                # VISUALIZATION_CAPABILITIES (10-пунктовый аудит 3D/2D UI), компоновка
│   ├── research/                 # Манифесты, knowledge-base/, E02B_RESULTS/, EVEN_N_SUPPORT_IMPLEMENTATION/, GRVL, E-01
│   └── verification/             # Навигация по верификации, двойным манифестам и Golden Tests
├── prototypes/                   # Будущие модули (только PLANNED-заглушки, не реализованы)
├── CONTRIBUTING.md               # Правила внесения изменений, экспериментов и provenance
├── CHANGELOG.md                  # Полная история этапов (от R1 до Stage 3A и Capability Review)
├── ROADMAP.md                    # Завершённые, открытые PENDING и запланированные этапы
└── MOBIUS_*.md                   # Исторические отчёты аудита фаз R1 / R1.2 / R2.1 / UI (сохранены)
```

---

## 4. Возможности лаборатории: `IMPLEMENTED` / `VERIFIED` / `PLANNED`

### `IMPLEMENTED` (реализовано в кодовой базе)
- **Расширенное математическое ядро (`src/math/` — R2.1 + Stage 1–3A):**
  - Явная спецификация топологии `TopologySpec` (`src/math/topologyMode.ts`) с тремя режимами: `mobius` (нечётные $n$, антипериодическая склейка), `orientable-annulus` (реализован вычислительный контур для $n=2$, периодическая склейка) и `control-cylinder` (плоский контрольный цилиндр, $K \equiv 0$).
  - Каноническая параметризация $r(u,v)$, точные производные 1–2 порядка, формы I/II, $K$, $H$, $|H|$, $(k_1, k_2)$, $J$, $\kappa(I)$, квадратуры GL (16/32/64) и 2D Simpson, фактор-топология `GlueMap`, голономия $2\pi/4\pi$, дискретная геометрия, обратная проекция, паспорта с Web Crypto SHA-256 и `configurationId`, включающим `topologyMode`.
  - Аналитическая классификация критических состояний для `mobius` ($n=1, \text{twistOffset}=0$: $W/R \in \{2, 4\}$) и для изотропного `orientable-annulus` ($n=2, \text{twistOffset}=0$: $W/R < 2 \to \text{VALID}$, $W/R = 2 \to \text{AXIS\_TOUCH}$, $W/R > 2 \to \text{SELF\_INTERSECTING}$ по теоремам E-02B).
- **Модули развёртываемых полос (`src/developable/`)** и **topology-aware материальная идентичность / разрезание (`src/cutting/`)**.
- **Слой визуальной и материально-пространственной геометрии MMGV (`src/mmgv/`):** `GeometryRepresentationBus`, разделение материальных и пространственных деформаций, topology-aware аудит шва `MobiusSeam`, инспектор элемента.
- **Слой валидации результатов GRVL v0.1.1 (`src/grvl/`):** 5 групп проверок (17 проверок), раздельные попарные остатки, Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`), эксперимент E-01.
- **Научная память (`docs/research/knowledge-base/` и `E02B_RESULTS/`):** реестр доказанных теорем (`E02B-T1..T5`, `E02B-P1..P2`, `E02B-C1..C3`), численные таблицы, методологические ограничения и протокол знаний ИИ.
- **Интерактивное рабочее пространство (`src/components/`):** 3D-сцена Three.js, 2D-атлас, Focus 3D, паспорт треугольника, 8 вкладок аналитической консоли, локализация `RU | EN | UK` *(UI пока работает только в режиме нечётных $n \in \{1,3,5\}$; адаптация под `topologyMode` и $n=2$ относится к Stage 4)*.

### `VERIFIED` (подтверждено реальными тестами и экспериментами)
- **112/112 headless unit-тестов (`node:test`) + 4/4 сценария Stage C1.1** (`npm run test` в полном git-клоне; в изолированной среде без `.git` проходят `111/112`, поскольку `GRVL-11` сверяет коммит `40499de4...` через `git show`): `19 math R2.1` + `7 topologyMode` + `7 n=2` + `10 developable` + `38 mmgv` + `9 utils` + `4 locales` + `14 grvl` + `4 E-01`.
- **14/14 Golden Tests (`GT-01..GT-14`)** (`npm run test:golden`).
- **27/27 файлов расширенной архитектуры Stage 1–3A** верифицированы по SHA-256 (`npm run verify:extended`, агрегированный хеш `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`).
- **28/28 файлов исторического замороженного ядра R2.1** верифицированы в git-коммите `40499de4934811c47b5932f0359c73accb1dc2ad` (`npm run verify:baseline`, агрегированный хеш `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`).
- **15 PASS / 0 FAIL / 2 PENDING** в сводном прогоне `runGrvlValidationSuite` (0 нарушений Provenance Auditor; см. [`docs/research/GRVL_VALIDATION_REPORT.md`](docs/research/GRVL_VALIDATION_REPORT.md)).
- **Эксперименты E-01 и E-02B:** подтверждена природа коллизии чётности $n$ (`E-01`) и аналитически доказана полная классификация осевых и горизонтальных самопересечений для чётных $n = 2m$ (`E-02B`).
- **TypeScript (`npm run lint`) и Production Build (`npm run build`)**: 0 ошибок.

### `PLANNED` (запланировано, НЕ реализовано)
- **Stage 3B — Поддержка `n = 4` (`orientable-annulus`, 4 полуоборота):** не включена в `validateInputs` и `classifyGeometryState` (доказана теоретически в E-02B, ожидает отдельной реализации и тестов).
- **Stage 4 — UI / Визуализация для `topologyMode` и $n = 2$:** переключатель `topologyMode`, пресеты $n = 2$, адаптация 2D-атласа, голономии, маркеров $2R/4R$ и визуальных признаков ориентируемости (детальный аудит: [`docs/ui-design/VISUALIZATION_CAPABILITIES.md`](docs/ui-design/VISUALIZATION_CAPABILITIES.md)).
- **M2 — Multi-Method Geometry Engine** (`docs/architecture/MULTI_METHOD_GEOMETRY_ENGINE.md`): полностью независимые внешние вычислительные методы (`INDEPENDENT_EXTERNAL = 0`, статус `GRVL-PI-03 = PENDING`).
- **Общий 3D-детектор самопересечений** для произвольных $n \ge 3$, $\text{twistOffset} \neq 0$ и анизотропии (`GRVL-CS-04 = PENDING`).
- **M3 — AI Research Interface** ([`docs/architecture/AI_RESEARCH_INTERFACE.md`](docs/architecture/AI_RESEARCH_INTERFACE.md)), **M4 — Reproducible Geometry Experiments** и **M5 — New Geometry Objects**.
- **Модули в `prototypes/`**: `local-deformation`, `geometric-scanner`, `extended-analytical-tools` (только документационные заглушки).

---

## 5. Карта канонической документации и исследований

| Направление | Суть зафиксированного результата | Первичный документ |
|---|---|---|
| **Статус проекта (Stage 3A)** | Единая сводка реализованного, проверенного, теоретического и незавершённого | [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md) |
| **Итоговый обзор возможностей стенда** | 10-раздельный аудит стенда, ограничений UI, P0/P1/P2 и дорожная карта среды человек+ИИ | [`docs/STAND_CAPABILITY_REVIEW.md`](docs/STAND_CAPABILITY_REVIEW.md) |
| **Архитектура системы (Stage 3A)** | 4 представления, `TopologySpec`, `EXTENDED_ARCHITECTURE_MANIFEST`, целевая 9-подсистемная модель | [`docs/architecture/ARCHITECTURE_OVERVIEW.md`](docs/architecture/ARCHITECTURE_OVERVIEW.md) |
| **Математическая модель** | Формулы R2.1 + E-02B (классификация для чётных $n$), границы применимости и `PENDING` | [`docs/mathematics/MATHEMATICAL_MODEL.md`](docs/mathematics/MATHEMATICAL_MODEL.md) |
| **Топологические режимы (`topologyMode`)** | Полная спецификация `mobius`, `orientable-annulus`, `control-cylinder`, склейки, голономии и $n=2$ vs $n=4$ | [`docs/mathematics/TOPOLOGY_MODES.md`](docs/mathematics/TOPOLOGY_MODES.md) |
| **Аудит 3D/2D визуализации и UI** | 10-пунктовый разбор `View3D` / `ParameterSpace2D` / `AnalysisConsole` и карта вводящих в заблуждение индикаторов | [`docs/ui-design/VISUALIZATION_CAPABILITIES.md`](docs/ui-design/VISUALIZATION_CAPABILITIES.md) |
| **Дорожная карта исследовательских функций** | Треки A–D и матрица P0/P1/P2 с рисками и зависимостями от Stage 3B / Stage 4 | [`docs/RESEARCH_CAPABILITIES_ROADMAP.md`](docs/RESEARCH_CAPABILITIES_ROADMAP.md) |
| **Интерфейс для ИИ-агента** | 8-шаговый цикл агента и headless JSON/CLI-контракт с provenance и эпистемической уверенностью | [`docs/architecture/AI_RESEARCH_INTERFACE.md`](docs/architecture/AI_RESEARCH_INTERFACE.md) |
| **Слой валидации GRVL v0.1.1** | 5 групп проверок (17 проверок), раздельные попарные остатки, `STRUCTURAL_INDEPENDENCE_AUDIT` | [`docs/architecture/GRVL_V0_1_SPEC.md`](docs/architecture/GRVL_V0_1_SPEC.md), [`docs/research/GRVL_VALIDATION_REPORT.md`](docs/research/GRVL_VALIDATION_REPORT.md) |
| **Эксперименты E-01, E-02B и База знаний** | E-01 (чётность $n$), E-02B (аналитическая классификация чётных $n$), реестр теорем и отчёты Stage 1–3A | [`docs/research/README.md`](docs/research/README.md), [`docs/research/knowledge-base/README.md`](docs/research/knowledge-base/README.md) |

---

## 6. E-01 и E-02B как эволюция исследовательской методологии MMG

1. **Эксперимент E-01 — Parity and Geometric Closure of Parameter `n`** ([`E01_PARITY_EXPERIMENT_REPORT.md`](docs/research/E01_PARITY_EXPERIMENT_REPORT.md)): выявил и локализовал коллизию обозначений «нечётное $n=2k$» в документации, подтвердил антипериодическое замыкание при нечётных $n$ и периодическое замыкание аннулюса при чётных $n$, не нарушая замороженное ядро R2.1.
2. **Аналитическое исследование E-02B — Self-Intersection Classification for Even `n`** ([`docs/research/E02B_RESULTS/E02B_FINAL_REPORT.md`](docs/research/E02B_RESULTS/E02B_FINAL_REPORT.md)): опровергло наивную гипотезу E-02A о «внеосевых самопересечениях», доказало отсутствие внеосевых пересечений вне плоскости $z=0$ для чётных $n = 2m$, установило точный порог осевого контакта $W/R = 2$ и полную структуру звездообразных осевых/горизонтальных ветвей пересечений, что стало математическим фундаментом для реализации **Stage 1 → Stage 2 → Stage 3A (`n=2`)**.

> **Методологический принцип:** *Исследовательская среда должна не только проверять заранее известные свойства, но и помогать обнаруживать противоречия, формулировать гипотезы, проводить аналитико-численную проверку и превращать доказанные факты в защищённую архитектуру стенда.*

---

## 7. Слой валидации результатов — GRVL (`src/grvl/`)

**GRVL (Geometry Result Validation Layer)** создан как изолированный слой проверки численных результатов и качества эпистемических оснований каждого вывода:

- **Аналитические инварианты (`GRVL-AI-01..04`):** строгий знак $K < 0$, регулярность/конечность полей, тождества I/II форм ($g = 0$, тождество Лагранжа), замкнутые формулы средней линии $v = 0$.
- **Безразмерный контроль (`GRVL-DIM-01..03`):** проверка $A / (R \cdot W)$ в доказанных границах Йенсена, защита от смешения полной ширины $W$ и полуширины $w = W/2$.
- **Масштабная инвариантность (`GRVL-SI-01..03`):** закон $A(\lambda R, \lambda W) = \lambda^2 A(R, W)$ и раздельные попарные остатки (`GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`).
- **Критические состояния (`GRVL-CS-01..04`):** пороги $W/R = 2$ и $W/R = 4$ (строго для $n=1, \text{twistOffset}=0$), изоляция экспериментальных режимов и явный `PENDING` для отсутствующего общего 3D-детектора самопересечений.
- **Provenance Auditor (`src/grvl/provenanceValidator.ts`):** проверяет 10 классов нарушений контракта в декларативном режиме `STRUCTURAL_INDEPENDENCE_AUDIT`, различая `NONE_SELF_CONSISTENCY`, `PARTIAL_SHARED_ROOT`, `INDEPENDENT_EXTERNAL` (сейчас `0`, ждёт M2) и `NOT_APPLICABLE_PENDING`.

Подробности: [`docs/architecture/GRVL_V0_1_SPEC.md`](docs/architecture/GRVL_V0_1_SPEC.md) и [`docs/research/GRVL_VALIDATION_REPORT.md`](docs/research/GRVL_VALIDATION_REPORT.md).

---

## 8. Каноническая параметризация и топологические режимы

Для $u \in [0, 2\pi]$, $v \in [-1, 1]$, полной ширины $W > 0$, полуширины $w = W/2$, $q = w \cdot v$, положительных масштабов $(s_x, s_y, s_z) > 0$, целого числа полуоборотов $n \in \mathbb{Z}_{\ge 1}$ и угловой частоты закручивания $k_{\text{rate}} = \frac{n}{2}$:

$$\theta(u) = k_{\text{rate}} (u + \text{twistOffset}), \qquad r(u, v) = \begin{pmatrix} s_x (R + q\cos\theta(u))\cos u \\ s_y (R + q\cos\theta(u))\sin u \\ s_z \, q\sin\theta(u) \end{pmatrix}.$$

- **`mobius` (нечётные $n = 2m + 1$):** антипериодическая склейка $(0, v) \sim (2\pi, -v)$, неориентируемая **лента Мёбиуса** ($b=1, \omega=1, \chi=0$, $\det(H_{2\pi}) = -1$, восстановление на $4\pi$). Доказанные пороги критических состояний при $n = 1, \text{twistOffset} = 0$: $W/R = 2$ (`AXIS_TOUCH`), $W/R = 4$ (`SELF_CONTACT`).
- **`orientable-annulus` (чётные $n = 2m$; в runtime Stage 3A реализовано строго $n = 2$):** периодическая склейка $(0, v) \sim (2\pi, +v)$, **ориентируемая полоса с топологией аннулюса** ($S^1 \times [-1,1]$, $b=2, \omega=0, \chi=0$, $\det(H_{2\pi}) = +1$). Геометрически это скрученная линейчатая поверхность с $K < 0$ (не плоский цилиндр $K \equiv 0$). При $n=2$, изотропии и $\text{twistOffset}=0$: $W/R < 2 \to \text{VALID}$, $W/R = 2 \to \text{AXIS\_TOUCH}$, $W/R > 2 \to \text{SELF\_INTERSECTING}$. Режим $n = 4$ (Stage 3B) пока отклоняется как `INVALID_DOMAIN`.
- **`control-cylinder` ($n = 0$):** контрольный эталон плоского цилиндра ($K \equiv 0$, $b=2, \omega=0, \chi=0$), строго отделённый от скрученного аннулюса.

Подробные математические спецификации: [`docs/mathematics/MATHEMATICAL_MODEL.md`](docs/mathematics/MATHEMATICAL_MODEL.md) и [`docs/mathematics/TOPOLOGY_MODES.md`](docs/mathematics/TOPOLOGY_MODES.md).

---

## 9. Быстрый старт и воспроизводимость

В репозитории используется lock-файл `bun.lock` (дополнительный `package-lock.json` не создаётся). Все проверки выполняются без браузера в headless-режиме:

```bash
# Установка зависимостей (воспроизводимо по bun.lock, либо npm install локально)
bun install --frozen-lockfile

# Запуск интерактивной лаборатории (http://localhost:3000)
npm run dev

# Проверка типов TypeScript (tsc --noEmit)
npm run lint

# Полный набор headless unit-тестов (112 node:test в git-клоне) + Stage C1.1 (4 сценария)
npm run test

# Отдельный запуск тестов Stage 1–3A (TopologySpec и n=2)
npx tsx --test src/math/topologyMode.test.ts src/math/n2.test.ts

# Отдельный запуск тестов GRVL (14 тестов)
npm run test:grvl

# Отдельный запуск тестов эксперимента E-01 (4 теста) и печать таблиц E-01
npm run test:e01
npm run run:e01

# Отдельный запуск 14 Golden Tests (GT-01..GT-14)
npm run test:golden

# Проверка SHA-256 всех 27 файлов расширенной архитектуры Stage 1–3A
npm run verify:extended

# Проверка SHA-256 всех 28 файлов исторического замороженного ядра R2.1 (требует .git с коммитом 40499de4...)
npm run verify:baseline

# Производственная сборка (Vite)
npm run build
```

Автоматический запуск проверок при `push` и `pull_request` настроен в [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

---

## 10. Лицензия

Выбор и публикация официальной лицензии (`LICENSE`) **ожидает решения владельца проекта**. Файл `LICENSE` намеренно не создавался автоматически. В отдельных файлах исходного кода присутствуют шаблонные заголовки `SPDX-License-Identifier: Apache-2.0`; финальный лицензионный статус определяется владельцем репозитория.
