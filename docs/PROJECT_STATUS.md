# Статус проекта Möbius Geometry Stand (`PROJECT_STATUS.md`)

**Дата актуализации:** 18 декабря 2026  
**Репозиторий GitHub:** `https://github.com/a50kv109/mobius-geometry-stand`  
**Опубликованный рубеж кодовой базы:** `Stage 3A — n=2 Computational Core` (после `Stage 1 — TopologySpec Foundation` и `Stage 2 — TopologySpec Production Integration`, GitHub commit `e85a639ac120f2c7036fc6e74fb6fcbf8c2abe09`, базовый исторический коммит R2.1 `40499de4934811c47b5932f0359c73accb1dc2ad`)  
**Версия `package.json`:** `2.4.0-r2.1`  
**Текущий этап документации:** `MMG — Documentation Update & Stand Capability Review` (только аудит и документация; математическое ядро и UI не изменялись)

---

## 1. Сводная картина: что реально реализовано, а что — нет

Проект **Möbius Geometry Stand (MMG)** перерос формат однорежимной 3D-демонстрации ленты Мёбиуса и включает:
1. каноническое вычислительное ядро (с сохранённым историческим baseline `R2.1`);
2. слой геометрических представлений и материально-пространственного аудита **MMGV**;
3. слой эпистемической валидации **GRVL v0.1.1**;
4. накопительную исследовательскую базу знаний (`docs/research/knowledge-base/`) и доказательный цикл **E-01 → E-02 → E-02A → E-02B**;
5. расширенную топологическую архитектуру **Stage 1 → Stage 2 → Stage 3A**, вводящую явную спецификацию `SurfaceTopologySpec` и вычислительную поддержку ориентируемого аннулюса при $n=2$.

При этом **графический интерфейс (UI)** и **многорежимная визуализация** ещё не адаптированы под Stage 3A (`n=2`, `topologyMode`), а этапы **Stage 3B (`n=4`)**, **Stage 4** и **M2–M5** не начаты.

---

## 2. Матрица готовности по этапам

| Этап | Статус | Краткое содержание | Ключевые артефакты |
|---|---|---|---|
| **R1 / R1.2 / R2.1** | `COMPLETED` / `HISTORICAL_BASELINE` | Аналитические производные, формы I/II, квадратуры GL/Simpson, фактор-топология `GlueMap`, голономия $2\pi/4\pi$, дискретная кросс-проверка, 14 Golden Tests, SHA-256 паспорт | `src/math/*`, `MOBIUS_R2_1_*.md` |
| **MMG 2.4 / 2.4.1** | `COMPLETED` | Развёртываемые полосы (`src/developable/`), Stage C1.1 (`src/cutting/`), шина `GeometryRepresentationBus`, Material/Spatial каналы, `SeamAudit`, 3D/2D UI (`RU/EN/UK`) | `src/mmgv/*`, `src/components/*` |
| **M0 (`MMG 2.4.2`)** | `FROZEN_BASELINE` | Фиксация 28-файлового манифеста R2.1 (`BASELINE_MANIFEST.json`), документирование сессий Grok, дорожная карта M0–M5 | `docs/research/BASELINE_MANIFEST.json`, `MMG_RESEARCH_BASELINE.md` |
| **M1 Phase 1 + E-01 + M1.0.1 + Onboarding v1.0** | `COMPLETED` | Слой валидации `GRVL v0.1.1` (17 проверок, раздельные остатки, Provenance Auditor), эксперимент E-01 (чётность $n$), реестр экспериментов, `AI_AGENT_GUIDE.md`, CI | `src/grvl/*`, `docs/research/EXPERIMENT_REGISTRY.md` |
| **Knowledge Base + E-02 / E-02A / E-02B** | `COMPLETED` (Research) | 12 карточек знаний (`MMG-KB-001..012`), аудит и строгое аналитическое доказательство классификации самопересечений для всех чётных $n=2m\ge 2$ + 4 численных контура | `docs/research/knowledge-base/`, `docs/research/E02B_PREPARATION/`, `docs/research/E02B_RESULTS/` |
| **Stage 1 — TopologySpec Foundation** | `COMPLETED` / `PUBLISHED` | Введение `SurfaceTopologyMode`, `SurfaceTopologySpec`, `resolveTopologyMode`, `createSurfaceTopologySpec` | `src/math/topologyMode.ts`, `src/math/topologyMode.test.ts`, `STAGE_1_REPORT.md` |
| **Stage 2 — TopologySpec Production Integration** | `COMPLETED` / `PUBLISHED` | Сквозная интеграция `SurfaceTopologySpec` в `topology.ts`, `inverseMap.ts`, `holonomy.ts`, `mesh.ts`, `canonicalState.ts`, `cutting/*`, `mmgv/*` при сохранении `n=1` без изменений | `STAGE_2_REPORT.md`, `scripts/r2_1Baseline.ts` |
| **Stage 3A — `n=2` Computational Core** | `COMPLETED` / `PUBLISHED` | Явный `topologyMode?: SurfaceTopologyMode` в `MobiusParams`, допуск `n=2` строго с `topologyMode='orientable-annulus'`, ветка классификатора `n=2` ($W/R < 2, =2, >2$), проверка свидетелей E-02B, расширенный манифест (`27/27`) | `src/math/n2.test.ts`, `EXTENDED_ARCHITECTURE_MANIFEST.json`, `STAGE_3A_REPORT.md`, `STAGE_3A_FINAL_RECONCILIATION_REPORT.md` |
| **Stage 3B — `n=4` Computational Support** | `NOT_STARTED` | Вычислительное расширение на $n=4$ (`orientable-annulus`, 3-лучевая звезда самопересечений и $\delta_\perp$); сейчас `validateInputs` намеренно отклоняет `n=4` | Требует отдельного решения владельца |
| **Stage 4 — UI / Interactive Research Stand** | `NOT_STARTED` | Адаптация 3D/2D интерфейса под `topologyMode`, визуализация ориентируемости, ветвей самопересечений, критических состояний и `twistOffset` | Описано в `VISUALIZATION_CAPABILITIES.md` и `RESEARCH_CAPABILITIES_ROADMAP.md` |
| **M2 — Multi-Method Geometry Engine** | `PLANNED` / `NOT_STARTED` | Полностью независимые внешние вычислители (`INDEPENDENT_EXTERNAL` для закрытия `GRVL-PI-03`) | `docs/architecture/MULTI_METHOD_GEOMETRY_ENGINE.md` |
| **M3 — Agent Research Interface** | `PLANNED` / `NOT_STARTED` | Headless JSON API, батч-исследования и структурированный исследовательский протокол для ИИ-агентов | `docs/architecture/AI_RESEARCH_INTERFACE.md` |
| **M4 / M5 — Reproducible Experiments & New Objects** | `PLANNED` / `NOT_STARTED` | Менеджер экспериментов, журнал исследований, новые классы поверхностей (сфера, тор, геликоид и др.) | `docs/ROADMAP_RESEARCH.md` |

---

## 3. Актуальный статус верификации и манифестов

| Проверка | Команда | Ожидаемый результат (полный Git-репозиторий) | Примечание по среде исполнения |
|---|---|---|---|
| **Extended Architecture Manifest (Stage 3A)** | `npm run verify:extended` | **27/27 MATCH**, `0` расхождений (`f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`) | Проверено локально на рабочем дереве: **PASS (27/27)** |
| **Historical R2.1 Baseline Manifest** | `npm run verify:baseline` | **28/28 MATCH**, `0` расхождений (`a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`) | После Stage 2–3A читает исторический коммит `40499de4934811c47b5932f0359c73accb1dc2ad` через `git show` (`scripts/r2_1Baseline.ts`); в контейнере без `.git` завершается ошибкой `not a git repository`, в полном Git-клоне подтверждено **28/28** |
| **Golden Tests (`GT-01..GT-14`)** | `npm run test:golden` | **14/14 PASSED** | Проверено локально: **14/14 PASSED** |
| **Полный набор unit-тестов** | `npm test` | **112/112 PASS** (включая `topologyMode.test.ts`, `n2.test.ts`, `grvl.test.ts`, `E01ParityExperiment.test.ts` + 4 сценария Stage C1.1) | В контейнере без `.git` проходят **111/112**; единственный сбой — `GRVL-11`, вызывающий `git show 40499de4...` |
| **Целевые тесты Stage 1–3A** | `npx tsx --test src/math/topologyMode.test.ts src/math/n2.test.ts` | **14/14 PASS** | Проверено локально: **PASS** |
| **TypeScript & Vite Build** | `npm run lint` / `npm run build` | **0 ошибок** | Проверено локально: **PASS** |

---

## 4. Строгое разделение эпистемических статусов

### 4.1. Реализовано в production-коде (`IMPLEMENTED & TESTED`)
- Классическая лента Мёбиуса ($n = 1$, $\text{twistOffset} = 0$, 5-состояний классификатор `VALID` / `AXIS_TOUCH` / `AXIS_CROSSED_EMBEDDED` / `SELF_CONTACT` / `SELF_INTERSECTING`).
- Экспериментальные нечётные ленты Мёбиуса ($n = 3, 5, \dots$, `UNCLASSIFIED_EXPERIMENTAL`).
- **Ориентируемый аннулюс при $n = 2$** в вычислительном контуре строго при явном `topologyMode: 'orientable-annulus'`: `validateInputs`, `classifyGeometryState` ($W/R < 2 \to \text{VALID}$, $W/R = 2 \to \text{AXIS\_TOUCH}$, $W/R > 2 \to \text{SELF\_INTERSECTING}$), периодический шов $(2\pi, v) \sim (0, +v)$, $b = 2, \omega = 0, \chi = 0$, голономия $\det(H_{2\pi}) = +1$, MMGV `RepresentationBus` и `SeamAudit`.
- Слой валидации `GRVL v0.1.1` (15 `PASS`, 0 `FAIL`, 2 `PENDING`: `GRVL-CS-04`, `GRVL-PI-03`).

### 4.2. Доказано математически, но НЕ перенесено в production runtime (`PROVED_THEORY_ONLY`)
- Полная аналитическая классификация самопересечений для **всех чётных $n = 2m \ge 2$** (включая $n = 4, 6, 8, \dots$), формула угла пересечения $\sin\alpha(\delta)$, порог прямого пересечения $\alpha = 90^\circ$ для $m \ge 2$ ($W/R = 2(1 + m/\sqrt{m^2-1})$), структура $(m+1)$-лучевой 3D-звезды и пустота внеосевых коллизий при $z \neq 0$ (см. [`docs/research/E02B_RESULTS/E02B_FINAL_REPORT.md`](research/E02B_RESULTS/E02B_FINAL_REPORT.md)).
- В production runtime включён **только $n = 2$**; значения $n = 4, 6, \dots$ намеренно отклоняются `validateInputs` статусом `INVALID_DOMAIN`.

### 4.3. Численные наблюдения и открытые гипотезы (`NUMERICALLY_OBSERVED` / `HYPOTHESIS` / `PENDING`)
- `E02B-C11` (`PENDING`): локальный характер касания 2-го и 3-го порядка вдоль линии параллельности касательных плоскостей на оси $Z$ для чётных $n$.
- `MMG-KB-011` (`HYPOTHESIS`): точная топология внеосевых ветвей самопересечения для **нечётных $n \ge 5$ при $W/R > 4$**.
- `MMG-KB-012` (`PENDING`): перенос порогов самопересечения на развёртываемые (`src/developable/`) и пространственно деформированные (`src/mmgv/`) полосы.
- `GRVL-CS-04` (`PENDING`): универсальный 3D-детектор самопересечений отсутствует (`findPreimageSet` остаётся эвристическим с флагом `isExhaustiveProof: false`).
- `GRVL-PI-03` (`PENDING`): `INDEPENDENT_EXTERNAL = 0` (внешние независимые вычислительные методы отложены до M2).

### 4.4. Не реализовано в UI (`UI_NOT_ADAPTED`)
- В пользовательском интерфейсе (`src/components/*`) **не добавлены**:
  - выбор `topologyMode` и выбор `n = 2` (в `ParameterRail.tsx` доступны только `n ∈ {1, 3, 5}`);
  - элемент управления `twistOffset`;
  - адаптация критических маркеров `W/R` (UI всегда рисует маркеры `2R` и `4R` от $n=1$);
  - адаптация 2D-атласа (`ParameterSpace2D.tsx` жёстко рисует антипериодические стрелки и двойника `(2π, -v)`);
  - визуальное различение ориентируемости (2-сторонней полосы против 1-сторонней), шва, двух компонент края $b=2$, критических точек и осевой/горизонтальных ветвей самопересечения.

Полный 10-пунктный аудит визуализации приведён в [`docs/ui-design/VISUALIZATION_CAPABILITIES.md`](ui-design/VISUALIZATION_CAPABILITIES.md).

---

## 5. Карта ключевой документации

| Документ | Назначение |
|---|---|
| [`docs/STAND_CAPABILITY_REVIEW.md`](STAND_CAPABILITY_REVIEW.md) | Итоговый обзор возможностей стенда и стратегия перехода к исследовательской среде человек + ИИ |
| [`docs/PROJECT_STATUS.md`](PROJECT_STATUS.md) | Настоящий документ: актуальное состояние проекта после Stage 1–3A |
| [`docs/architecture/ARCHITECTURE_OVERVIEW.md`](architecture/ARCHITECTURE_OVERVIEW.md) | Текущая и целевая 9-подсистемная архитектура стенда |
| [`docs/mathematics/MATHEMATICAL_MODEL.md`](mathematics/MATHEMATICAL_MODEL.md) | Математическая модель поверхностей (нечётные $n$, $n=2$, обобщённая теория чётных $n$ из E-02B) |
| [`docs/mathematics/TOPOLOGY_MODES.md`](mathematics/TOPOLOGY_MODES.md) | Спецификация топологических режимов (`mobius` vs `orientable-annulus`), склеек и контрактов |
| [`docs/ui-design/VISUALIZATION_CAPABILITIES.md`](ui-design/VISUALIZATION_CAPABILITIES.md) | 10-пунктный аудит текущего 3D/2D стенда и рисков вводящего в заблуждение UI |
| [`docs/RESEARCH_CAPABILITIES_ROADMAP.md`](RESEARCH_CAPABILITIES_ROADMAP.md) | Дорожная карта исследовательских возможностей (треки A–D, приоритеты P0 / P1 / P2) |
| [`docs/architecture/AI_RESEARCH_INTERFACE.md`](architecture/AI_RESEARCH_INTERFACE.md) | Спецификация будущего интерфейса ИИ-исследователя и контракта структурированных данных |
