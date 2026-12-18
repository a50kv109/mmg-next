# Обзор архитектуры Möbius Geometry Stand (`ARCHITECTURE_OVERVIEW.md`)

**Дата актуализации:** 18 декабря 2026  
**Охватываемый рубеж:** `Stage 1 (TopologySpec) → Stage 2 (Production Integration) → Stage 3A (n=2 Computational Core)` + целевая расширенная исследовательская архитектура  
**Связанные исторические документы:** [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md) (консолидация MMG 2.4), [`MODULE_CONTRACTS.md`](MODULE_CONTRACTS.md), [`DATA_FLOW_AND_INTEGRATION.md`](DATA_FLOW_AND_INTEGRATION.md)

---

## 1. Фундаментальный архитектурный инвариант

Вся система строится вокруг принципа:

> **`ONE GEOMETRY — ONE CANONICAL GEOMETRY STATE — MANY REPRESENTATIONS`**

Ни один UI-компонент не должен дублировать математические формулы или правила склейки. Единственным источником истины служит неизменяемый объект `MobiusCanonicalState` (`src/math/canonicalState.ts`), а согласование аналитического, материального, дискретного и пространственного ($\mathbb{R}^3$) представлений выполняет шина `GeometryRepresentationBus` (`src/mmgv/representationBus.ts`).

Начиная со **Stage 1–3A**, вторым системообразующим контрактом стал **`SurfaceTopologySpec`** (`src/math/topologyMode.ts`), который централизует правило склейки шва `mapV`, знак якобиана склейки `vGlueJacobianSign`, число компонент края `boundaryComponents`, ориентируемость `orientable`, комбинаторный тип `combinatorialKind` и `semanticId` сразу для всех нижележащих модулей.

---

## 2. Фактическая архитектура опубликованной версии (Stage 3A)

```mermaid
flowchart TB
    subgraph PARAMS["Конфигурация и домен (src/types.ts)"]
        P["MobiusParams\nR, W, n, nu, nv, scaleX/Y/Z,\ntwistOffset, topologyMode?"]
    end

    subgraph TOPO["Топологический контракт (Stage 1–2)"]
        TM["src/math/topologyMode.ts\nSurfaceTopologySpec:\nmobius | orientable-annulus"]
    end

    subgraph CORE["Вычислительное ядро (src/math/, src/developable/, src/cutting/)"]
        M["mobius.ts\nvalidateInputs (n=1, odd, n=2+annulus),\nposition, exact derivatives, I/II, K, H,\nclassifyGeometryState (n=1 и n=2)"]
        Q["quadrature.ts\nGL 16/32/64, 2D Simpson"]
        T["topology.ts + mesh.ts\nGlueMapForTopology, QuotientMesh,\nMESH-03 (c, chi, beta1, b, omega)"]
        H["holonomy.ts + inverseMap.ts\nLevi-Civita 2pi/4pi, wrapSurfaceDomain,\nfindPreimageSet (heuristic)"]
        DG["discreteGeometry.ts + crossVerification.ts\nVoronoi area, angle defect, GB, M_dist"]
        CS["canonicalState.ts\nMobiusCanonicalState + SHA-256 Passport"]
        DC["src/developable/* & src/cutting/*\nРазвёртываемые полосы D1-D6,\nMaterialAddress, SeamGlueTable"]
    end

    subgraph MMGV["Шина представлений и аудит (src/mmgv/)"]
        BUS["representationBus.ts\nANALYTICAL | MATERIAL | SPATIAL_R3 | DISCRETE_MESH"]
        MS["materialSpatialMetrics.ts\nCST E, J vs Spatial normals/dihedral"]
        SA["seamAudit.ts\n5 групп проверок (CLOSED_SEAM / INTENTIONAL_CUT)"]
        VG["visualGeometry.ts\nVisualGeometryBundle (3 цветовых канала)"]
    end

    subgraph GRVL["Слой валидации и экспериментов (src/grvl/)"]
        GV["analyticalInvariants · dimensionless · scaleInvariance\ncriticalState · provenanceValidator (17 проверок)"]
        EXP["experiments/E01ParityExperiment.ts"]
    end

    subgraph UI["Интерактивный стенд (src/App.tsx + src/components/) — НЕ обновлён под Stage 3A"]
        UI1["Navbar · ParameterRail (только n=1,3,5, нет twistOffset/topologyMode)"]
        UI2["View3D (Three.js, DoubleSide) · ParameterSpace2D (жёсткий -v шов)"]
        UI3["AnalysisConsole (9 вкладок) · ElementInspector · Verification · Modals"]
    end

    P --> TM
    P --> M
    TM --> M
    TM --> T
    TM --> H
    TM --> CS
    TM --> DC
    TM --> BUS
    M --> Q
    M --> CS
    T --> CS
    H --> CS
    DG --> CS
    M --> BUS
    DC --> BUS
    MS --> BUS
    BUS --> SA
    BUS --> VG
    M --> GV
    CS --> UI1
    CS --> UI3
    VG --> UI2
    VG --> UI3
```

### Ключевой архитектурный сдвиг Stage 1–3A
- **Двойной контур целостности:**
  1. Исторический `R2.1` baseline (`28` файлов) верифицируется по коммиту `40499de4934811c47b5932f0359c73accb1dc2ad` через `scripts/verifyBaselineManifest.ts` (`npm run verify:baseline`).
  2. Актуальная расширенная архитектура Stage 3A (`27` файлов) верифицируется на рабочем дереве через `scripts/verifyExtendedArchitectureManifest.ts` (`npm run verify:extended`, агрегированный SHA-256 `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`).
- **Разделение вычислительного ядра и UI:** в Stage 3A сознательно не трогали `src/components/` и `src/App.tsx`, чтобы сохранить стабильность интерфейса до отдельного этапа UI-адаптации (Stage 4). В результате ядро уже вычисляет `n=2` с `orientable-annulus`, но UI этого режима не открывает и содержит жёсткие допущения `n=1` (подробно разобрано в [`../ui-design/VISUALIZATION_CAPABILITIES.md`](../ui-design/VISUALIZATION_CAPABILITIES.md)).

---

## 3. Целевая логическая архитектура исследовательского стенда (9 подсистем)

Чтобы стенд эволюционировал в полноценную исследовательскую платформу для совместной работы человека и ИИ без потери чистоты ядра, целевая архитектура логически разбивается на **9 слабосвязанных подсистем**:

| # | Подсистема | Текущий статус | Что уже существует в коде | Что отсутствует / требуется создать |
|---|---|---|---|---|
| **1** | **Mathematical Core** | **Реализовано (ядро) / расширение по плану** | `src/math/mobius.ts`, `quadrature.ts`, `discreteGeometry.ts`, `crossVerification.ts`, `canonicalState.ts`, `src/developable/*` — точные производные, формы I/II, $K, H, |H|, k_1, k_2$, GL/Simpson, дискретная геометрия | Подключение альтернативных независимых вычислительных методов (**M2**, `INDEPENDENT_EXTERNAL`), расширение на `n=4` (**Stage 3B**) и новые классы поверхностей (**M5**) |
| **2** | **Topology Engine** | **Реализовано (Stage 1–3A)** | `src/math/topologyMode.ts`, `topology.ts`, `holonomy.ts`, `src/cutting/*`, `src/mmgv/seamAudit.ts` — `SurfaceTopologySpec`, `GlueMapForTopology`, инспектор `MESH-03` ($c, \chi, \beta_1, b, \omega$), голономия $2\pi/4\pi$, аудит шва | Явная семантика статуса `CONFORMS_ORIENTABLE_ANNULUS` (отдельно от `CYLINDER_TOPOLOGY`), адаптация критериев голономии для ориентируемых полос (отдельно от `passesTwoTurnNonOrientability`), пошаговая визуализация переноса репера |
| **3** | **Geometry State Classifier** | **Частично реализовано** | `classifyGeometryState` (`src/math/mobius.ts:285-331`): доказанная 5-режимная классификация для `n=1, twistOffset=0`; 3-режимная ветка для `n=2, orientable-annulus`; `DEGENERATE`, `UNCLASSIFIED_EXPERIMENTAL`, `NOT_EVALUATED` | Классификатор для `n=4` и произвольных чётных $n=2m$ (включая порог прямого пересечения $\alpha=90^\circ$ при $m\ge 2$), режимные статусы для нечётных $n\ge 3$ (после доказательства), структурированный объект «причина состояния + свидетели» вместо одной строки |
| **4** | **Surface Visualization** | **Частично реализовано (нужна адаптация Stage 4)** | `src/mmgv/visualGeometry.ts`, `src/components/View3D.tsx`, `ParameterSpace2D.tsx`, `ElementInspectorPanel.tsx` — WebGL-сцена, 5 режимов сетки, 12 цветовых карт (3 канала), синхронный 2D-атлас, подсветка выбранного треугольника | Визуализация ориентируемости (раздельный front/back цвет или двухстороннее затенение для аннулюса, визуализация $b=1$ vs $b=2$ краёв), адаптивные стрелки склейки в 2D/3D, рендер критических точек и лучей самопересечения, 3D-плоскость сечения (clipping plane), автофрейминг камеры и ортографический вид |
| **5** | **Intersection Analysis** | **Минимально / частично реализовано** | Локальный `solveLocalInverseMap` и эвристический `findPreimageSet` (`src/math/inverseMap.ts`, `isExhaustiveProof: false`); тестовые аналитические свидетели E-02B в `src/math/n2.test.ts` | Продуктовый модуль `src/math/intersectionAnalysis.ts`: (а) аналитический генератор ветвей самопересечений для доказанных режимов ($n=1$, $n=2$, затем $n=4$); (б) универсальный 3D-детектор самопересечений (`GRVL-CS-04`); (в) вычисление кратностей, углов между касательными плоскостями и прообразов в $(u,v)$ |
| **6** | **Parameter Exploration** | **Частично реализовано (базовый UI)** | `ParameterRail.tsx` (слайдеры $R, W, s_x, s_y, s_z, N_u, N_v$, выбор $n\in\{1,3,5\}$), `compareCanonicalStates` и профили сечений (`src/utils/geometryCompare.ts`), `Undo/Redo` | Управление `topologyMode` и `twistOffset`, 1D/2D параметрические развёртки (sweeps по $W/R$, $\phi$, $(s_x, s_y, s_z)$), фазовая диаграмма $(W/R, n, \phi)$, side-by-side сравнение двух 3D-конфигураций (например, `n=1` vs `n=2`), поиск экстремумов и критических переходов |
| **7** | **Experiment Manager** | **Начальный уровень (скрипты)** | Изолированный экспериментальный скрипт `E01ParityExperiment.ts`, CLI-скрипты `scripts/`, реестр `docs/research/EXPERIMENT_REGISTRY.md` | Унифицированный движок воспроизводимых экспериментов (`src/experiments/`): декларативная спецификация эксперимента (JSON), детерминированный запуск в headless и браузере, пакет артефактов (параметры + результаты + остатки + SHA-256 + ссылки на GRVL) |
| **8** | **Research Journal** | **Только ручной Markdown** | Богатая текстовая база знаний (`docs/research/knowledge-base/`, 12 карточек `MMG-KB-001..012`), `EXPERIMENT_REGISTRY.md`, отчёты E-01 / E-02B / Stage 1–3A | Машиночитаемый индекс гипотез, доказательств, опровержений и `PENDING`-вопросов (JSON/YAML + Markdown-проекция), связывающий `configurationId`, `GeometryPassport`, GRVL-отчёты и карточки базы знаний с историей ревизий |
| **9** | **AI Research Interface** | **Не реализовано (концепция M3)** | Концептуальный документ `GEOMETRY_RESEARCH_ENVIRONMENT_FOR_AI.md`, ручное руководство `docs/AI_AGENT_GUIDE.md` и протокол `AI_RESEARCH_KNOWLEDGE_PROTOCOL.md` | Стабильный headless CLI / JSON API (`inspect`, `sweep`, `intersections`, `validate-grvl`, `compare`, `run-experiment`, `export-passport`), возвращающий структурированные численные данные, остатки, provenance и эпистемическую уверенность (см. [`AI_RESEARCH_INTERFACE.md`](AI_RESEARCH_INTERFACE.md)) |

---

## 4. Границы зависимостей между подсистемами

Чтобы развитие исследовательских инструментов не разрушало верифицированное ядро, вводятся жёсткие правила зависимостей:

1. **`Mathematical Core` и `Topology Engine`** не имеют зависимостей от React, Three.js, DOM и UI-состояний.
2. **`Geometry State Classifier` и `Intersection Analysis`** зависят только от `Mathematical Core` и `Topology Engine`; их выводы обязаны нести эпистемический тег (`PROVEN` / `VERIFIED-NUM` / `HEURISTIC` / `PENDING`) и область применимости.
3. **`Surface Visualization`** получает готовые структуры из `CanonicalState`, `GeometryRepresentationBus` и `Intersection Analysis` — никогда не вычисляет собственные пороги $W/R$ и не хардкодит знак склейки шва.
4. **`Parameter Exploration`, `Experiment Manager`, `Research Journal` и `AI Research Interface`** работают поверх одного и того же headless-контракта: любой эксперимент, запущенный человеком в UI, должен быть на 100% воспроизводим ИИ-агентом из CLI по тому же JSON-пакету, и наоборот.
5. **Слой `GRVL` (`src/grvl/`)** остаётся независимым аудитором: он проверяет результаты `Mathematical Core`, `Intersection Analysis` и `Experiment Manager`, отслеживая происхождение и не позволяя подменять самосогласованность независимым подтверждением.
