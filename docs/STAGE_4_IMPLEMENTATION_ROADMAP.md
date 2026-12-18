# MMG Stage 4 — Implementation Roadmap (Поэтапный план реализации)

**Статус:** Approved Design Plan (реализация не начата; код Stage 3A заморожен)  
**Базовый документ:** [`STAGE_4_TECHNICAL_DESIGN.md`](./STAGE_4_TECHNICAL_DESIGN.md)  
**Стратегия тестирования:** [`STAGE_4_UI_TEST_STRATEGY.md`](./STAGE_4_UI_TEST_STRATEGY.md)  
**Реестр рисков:** [`STAGE_4_RISK_REGISTER.md`](./STAGE_4_RISK_REGISTER.md)

---

## 1. Принципы декомпозиции Stage 4

Stage 4 разбивается на **11 малых, независимо поставляемых и проверяемых подэтапов** в трёх группах приоритета, при этом стартовый фундамент строго разделён на **две независимые части** (`S4.0-A` и `S4.0-B`):
- **P0 — Фундамент и обязательная корректность (`S4.0-A`, `S4.0-B`, `S4.1`–`S4.3`):**
  - `S4.0-A` — фундамент UI-слоя **строго без изменения математического ядра**;
  - `S4.0-B` — независимый аудит целостности ядра Stage 3A (только анализ и диагностические тесты, без правки формул; вырабатывает отдельное решение Go/No-Go по опциональному патчу `Stage 3A.1`);
  - `S4.1`–`S4.3` — устранение всех 7 UI-дефектов (`CODE_CONFIRMED → REPRODUCED → TEST_CONFIRMED → FIX_VERIFIED`) и запуск автоматического регрессионного щита (`Test UI-01`..`UI-14`).
- **P1 — Новые аналитические и визуальные возможности (`S4.4`–`S4.7`):** перенос репера/нормали, раздельные геометрические тепловые карты ($K$, $H/|H|$, $J$, критические локусы vs `HEURISTIC` BVH), интерактивная `ParameterSpaceStateMap` и режим сравнения `Compare A/B`.
- **P2 — Автоматизация исследований и AI-интерфейс (`S4.8`–`S4.9`):** цикл `Geometry Experiment`, `Research Journal` и программно ограниченный `AI Research Interface`.

**Общее правило для всех UI-подэтапов Stage 4 (`S4.0-A`, `S4.1`–`S4.9`):** файлы замороженного математического ядра (`src/math/*`, `BASELINE_MANIFEST.json`, `EXTENDED_ARCHITECTURE_MANIFEST.json`) **не изменяются**; `npm run verify:extended` и `npm run test:golden` обязаны оставаться 100% зелёными после каждого подэтапа.

### Сводная карта зависимостей

```
                     ┌─────────────────────────────────────────────────────────┐
                     │             STAGE 3A FROZEN BASELINE                    │
                     └──────────────┬───────────────────────────┬──────────────┘
                                    │                           │
            (НЕ трогает ядро)       ▼                           ▼  (Только аудит и диагностика)
P0:                       [S4.0-A UI Foundation]      [S4.0-B Core Integrity Audit]
                            │                 │                 │
                            ▼                 ▼                 ▼
                    [S4.1 Fix UI-P1..P5] [S4.2 Fix UI-P6..P7]  [Decision Gate: нужен ли Stage 3A.1?]
                            │                 │                 │ (отдельное согласование;
                            └────────┬────────┘                 │  НЕ блокирует S4.0-A..S4.9)
                                     ▼                          ▼
                          [S4.3 Automated UI Test Gate]    [Optional Stage 3A.1 Core Patch]
                           (UI-01..UI-14) ◄── P0 GATE      (B1b, B2, B3 + manifest refresh)
                                     │
            ┌────────────────────────┼───────────────┬──────────────────┐
            ▼                        ▼               ▼                  ▼
P1:   [S4.4 Transport]        [S4.5 Heatmaps]  [S4.6 State Map]  [S4.7 Compare A/B]
            └────────────────────────┴───────────────┴──────────────────┘
                                                     │
                                                     ▼
P2:                                 [S4.8 Experiment & Research Journal]
                                                     │
                                                     ▼
                                      [S4.9 AI Research Interface]
```

---

## 2. Приоритет P0 — Фундамент, аудит ядра и обязательная корректность UI

### Подэтап S4.0-A — UI Foundation (РЕКОМЕНДУЕМЫЙ ПЕРВЫЙ ШАГ, строго без правки ядра)

1. **Цель:** создать единый источник топологической и эпистемической истины для UI (`TopologyUiViewModel` + `EvidenceAdapter`), изолировать интерфейс от краша `RangeError` при несогласованных `(n, topologyMode)`, защитить `localStorage`, закрыть коллизию кэш-ключей `uiConfigKey` и убрать синхронный вызов `runGoldenTests` с критического пути слайдеров — **без единого изменения в `src/math/*`**.
2. **Конкретные задачи:**
   - Реализовать чистый адаптер `src/utils/topologyUiAdapter.ts` (`buildTopologyUiViewModel`, `evaluateHolonomyPresentation`, `getWidthCriticalMarkers`, `uiConfigKey`).
   - Реализовать `src/utils/evidenceAdapter.ts` (единый 5-уровневый словарь `EvidenceStatus`, матрица разрешённых переходов с запретом автоматического повышения статуса, раздельные оговорки для `twistOffset ≠ 0` и анизотропии).
   - Реализовать `src/utils/paramSanitizer.ts` (`sanitizePersistedParams`, атомарные переходы `switchTopologyMode`, запрет неявного `n = 2`, блокировка `n = 4`).
   - Добавить `src/components/ErrorBoundary.tsx` и `src/components/EvidenceBadge.tsx`.
   - Подключить санитизацию `localStorage`, `buildTopologyUiViewModel`, `ErrorBoundary` и ленивый расчёт `runGoldenTests` (только при открытой вкладке Verification или экспорте Geometry Passport) в `src/App.tsx`.
   - Добавить unit-тесты Tier 1 (`src/utils/topologyUiAdapter.test.ts`, `src/utils/paramSanitizer.test.ts`).
3. **Затрагиваемые файлы и компоненты:**
   - **Новые файлы:** `src/utils/topologyUiAdapter.ts`, `src/utils/evidenceAdapter.ts`, `src/utils/paramSanitizer.ts`, `src/components/ErrorBoundary.tsx`, `src/components/EvidenceBadge.tsx`, `src/utils/topologyUiAdapter.test.ts`, `src/utils/paramSanitizer.test.ts`.
   - **Изменяемые файлы:** `src/App.tsx` (единственный изменяемый существующий исходный файл; `src/math/*`, `scripts/*`, манифесты не трогаются).
4. **Зависимости:** Stage 3A baseline (выполнено). **Не зависит от `S4.0-B` и `Stage 3A.1`.**
5. **Риски:** неполный учёт устаревших ключей `localStorage` (`mmg_state_v2`); расхождение формулировок `EN/RU`.
6. **Критерии приёмки:**
   - `buildTopologyUiViewModel` возвращает согласованные с `SurfaceTopologySpec` инварианты для `n=1` (`b=1, ω=1, orientable=false`) и `n=2` (`b=2, ω=0, orientable=true`).
   - Битое состояние `{ n: 2, topologyMode: 'mobius' }` или `{ n: 1, topologyMode: 'orientable-annulus' }` в `localStorage` восстанавливается без `RangeError`.
   - Движение ползунков в `App.tsx` не вызывает `runGoldenTests` при закрытой вкладке Verification.
   - `npm run verify:extended` (`27/27 MATCH`), `npm run test:golden` (`14/14 PASSED`), `npm test`, `npm run lint`, `npm run build` — 0 ошибок.
7. **Автоматические тесты:** `Test UI-11`, `Test UI-12`, `Test UI-13`, `Test UI-14` (Tier 1 через `tsx --test`).
8. **Ожидаемый результат:** безопасный, 100% протестированный фундамент UI-слоя поверх замороженного ядра Stage 3A.

---

### Подэтап S4.0-B — Core Integrity Audit (независимый ограниченный аудит ядра)

1. **Цель:** документально и тестово проверить три обнаруженные проблемы в ядре Stage 3A (`B1a/B1b` в `mobius.ts:313-318`, `B2` в `canonicalState.ts:142-159`, `B3` в `canonicalState.ts:66-79`), оценить их влияние на исторические тесты и манифесты, и вынести обоснованное решение Go/No-Go о необходимости отдельного исправительного этапа `Stage 3A.1`. **В рамках `S4.0-B` математическое ядро и манифесты НЕ изменяются.**
2. **Конкретные задачи:**
   - Проверить **`B1a` (`n=2` + `twistOffset ≠ 0` / анизотропия)** и **`B1b` (асимметрия `ratio < 2.0` на $[2 - 10^{-6}, 2)$)**: формально зафиксировать, что `B1a` математически корректен и прямо закреплён в `src/math/n2.test.ts:187, 231-323` (менять запрещено!), тогда как `B1b` — реальный дефект порядка проверки допуска.
   - Проверить **`B2` (`createSurfaceTopologySpec` до `validateInputs` в `buildCanonicalState` и `buildSemanticId`)**: воспроизвести `RangeError` в изолированном диагностическом скрипте/тесте на конфликтных парах `{ n: 2, topologyMode: 'mobius' }` и `{ n: 1, topologyMode: 'orientable-annulus' }`, сверить влияние на `topologyMode.test.ts:113-116` и `n2.test.ts:96-104`.
   - Проверить **`B3` (отсутствие `topologyMode` в `buildConfigurationId`)**: зафиксировать коллизию `configurationId`/`cacheKey` между `{ n: 2, topologyMode: undefined }` и `{ n: 2, topologyMode: 'orientable-annulus' }`, оценить влияние потенциального изменения формата строки на `GT-09` (`verification.ts:546-561`), `topology.test.ts:88-107` и `contentDigest` исторических паспортов.
   - Оформить итоговый отчёт `docs/verification/STAGE_3A_CORE_INTEGRITY_AUDIT.md` с точным планом патча `Stage 3A.1` (только если принято решение Go).
3. **Затрагиваемые файлы и компоненты:**
   - **Новые файлы:** `docs/verification/STAGE_3A_CORE_INTEGRITY_AUDIT.md` (опционально — read-only диагностический скрипт проверки без правки `src/math/*`).
   - **Изменяемые файлы ядра:** **НЕТ (0 файлов в `src/math/*`, `BASELINE_MANIFEST.json`, `EXTENDED_ARCHITECTURE_MANIFEST.json`)**.
4. **Зависимости:** Stage 3A baseline (может выполняться независимо от `S4.0-A`, до или параллельно с ним).
5. **Риски:** попытка исправить `B1a` сломает доказанный контракт E-02B (`n2.test.ts:187`); изменение `buildConfigurationId` (`B3`) без версионирования нарушит сопоставимость `contentDigest` старых паспортов.
6. **Критерии приёмки:**
   - По каждой из проблем (`B1a`, `B1b`, `B2`, `B3`) зафиксированы: воспроизводящие входы, статус (дефект / намеренное поведение), список затронутых тестов, оценка влияния на `BASELINE_MANIFEST.json` / `EXTENDED_ARCHITECTURE_MANIFEST.json` и решение Go/No-Go для `Stage 3A.1`.
   - `npm run verify:extended` остаётся `27/27 MATCH`.
7. **Автоматические тесты:** воспроизводящие диагностические проверки (read-only) + полная прогонка существующих `npm test` и `npm run test:golden`.
8. **Ожидаемый результат:** однозначное, доказательно подкреплённое решение по объёму опционального патча `Stage 3A.1`, полностью отделённое от разработки UI.

---

### Подэтап S4.1 — Исправление 5 не-3D UI-дефектов (`UI-P1`..`UI-P5`) и явное переключение `n=1 / n=2`

1. **Цель:** перевести `UI-P1`..`UI-P5` из `CODE_CONFIRMED` через `REPRODUCED` и `TEST_CONFIRMED` в `FIX_VERIFIED`, устранив все топологические несоответствия в `ParameterSpace2D.tsx`, `AnalysisConsole.tsx`, `ParameterRail.tsx` и `Navbar.tsx`.
2. **Конкретные задачи:**
   - **`ParameterSpace2D.tsx` (UI-P1):** перевести стрелки шва на `spec.vGlueJacobianSign`, точку-двойник на `spec.mapV(selectedPoint.v)`, раскраску краёв $v = \pm 1$ на `spec.boundaryComponents` (1 цвет при $b=1$, 2 цвета при $b=2$).
   - **`AnalysisConsole.tsx` (UI-P2, UI-P3):** заменить хардкод `(0, v) ~ (2π, -v)` на `topologyUiViewModel.seamGluingFormula`; перевести вкладку Holonomy на `holonomyVerdict` (статус `360° Restoration / NUMERICALLY_VERIFIED` для `n=2` вместо ложного `OPEN-QUESTION`, убрать хардкод `+`); расширить Reference comparison пресетами `n=2` и полями `b`, `ω`, `topologyMode`; добавить `EvidenceBadge`.
   - **`ParameterRail.tsx` (UI-P4):** добавить явный селектор `Topology Mode` (`Möbius Surface` vs `Orientable Annulus`), ограничить `<select id="param-n">` валидными значениями режима (`n=4` отключён с пояснением), перевести критические маркеры `W` на `widthMarkers` (убрать `4R` для `n=2` и `n≥3`), добавить 3 UI-пресета `n=2`.
   - **`Navbar.tsx` (UI-P5):** разделить отображение геометрического класса (`Orientable Annulus (n=2, K < 0)`) и комбинаторной склейки (`Periodic/Cylinder seam`), заменить аварийный янтарный `Experimental` для поддерживаемого `n=2` (`tw=0`) на спокойный статус `SUPPORTED_ANNULUS`.
   - Обновить словари локализации `src/locales/en.ts` и `src/locales/ru.ts`.
3. **Затрагиваемые файлы и компоненты:**
   - **Новые файлы:** нет.
   - **Изменяемые файлы:** `src/components/ParameterSpace2D.tsx`, `src/components/AnalysisConsole.tsx`, `src/components/ParameterRail.tsx`, `src/components/Navbar.tsx`, `src/App.tsx`, `src/locales/en.ts`, `src/locales/ru.ts`.
4. **Зависимости:** `S4.0-A`.
5. **Риски:** перегрузка `Navbar` на узких экранах; нарушение паритета ключей локализации (контролируется `src/locales/locales.test.ts`).
6. **Критерии приёмки:**
   - Переключение `Möbius (n=1)` $\leftrightarrow$ `Orientable Annulus (n=2)` происходит атомарно в 1 клик без ошибок консоли.
   - Все 5 дефектов `UI-P1`..`UI-P5` воспроизведены до правки (`REPRODUCED`) и верифицированы после правки (`FIX_VERIFIED`).
   - `locales.test.ts`, `verify:extended`, `test:golden` — 100% зелёные.
7. **Автоматические тесты:** `Test UI-01`, `Test UI-02`, `Test UI-03`, `Test UI-04`, `Test UI-05` (2D), `Test UI-06`, `Test UI-07`, `Test UI-08`, `Test UI-14`.
8. **Ожидаемый результат:** все панели управления, 2D-карта параметров и аналитическая консоль строго согласованы с `SurfaceTopologySpec` и Evidence Layer.

---

### Подэтап S4.2 — Топологическая 3D-визуализация и синхронизация кривой сечения (`UI-P6`, `UI-P7`)

1. **Цель:** перевести `UI-P6` и `UI-P7` в `FIX_VERIFIED`, сделав различия `n=1` и `n=2` наглядными в 3D (`Front/Back`, $b=1$ vs $b=2$, шевроны шва) и устранив отрыв 3D-кривой сечения от деформированной сетки.
2. **Конкретные задачи:**
   - Реализовать чистые адаптеры `src/utils/boundaryOverlay.ts` и `src/utils/sliceSampler.ts` (плюс их unit-тесты `boundaryOverlay.test.ts`, `sliceSampler.test.ts`).
   - В `src/components/View3D.tsx`:
     - добавить двусторонний рендер (`THREE.FrontSide` + `THREE.BackSide`) для `spec.orientable === true` с переключателем в тулбаре (заблокированным с tooltip для `mobius`);
     - отрисовывать граничные контуры из `boundaryOverlay` (1 цвет для $b=1$, 2 цвета для $b=2$ синхронно с 2D);
     - добавить 3D-шевроны направления склейки вдоль шва по `spec.vGlueJacobianSign`;
     - перевести построение `sliceCurve` на `sliceSampler` с зависимостью от `visualBundle` и `visualSettings.spatialTestMode`;
     - гарантировать корректный `dispose()` всех создаваемых `BufferGeometry` и `Material`.
   - В `src/components/AnalysisConsole.tsx` (вкладка Sections): явно маркировать профиль сечения (`Canonical Analytical` vs `Deformed Mesh Sample`).
3. **Затрагиваемые файлы и компоненты:**
   - **Новые файлы:** `src/utils/boundaryOverlay.ts`, `src/utils/sliceSampler.ts`, `src/utils/boundaryOverlay.test.ts`, `src/utils/sliceSampler.test.ts`.
   - **Изменяемые файлы:** `src/components/View3D.tsx`, `src/components/AnalysisConsole.tsx`, `src/locales/en.ts`, `src/locales/ru.ts`.
4. **Зависимости:** `S4.0-A` (может разрабатываться параллельно с `S4.1`).
5. **Риски:** z-fighting между `FrontSide`/`BackSide` (исключается отсутствием перекрытия при правильной ориентации граней) или между граничной петлёй и поверхностью (решается `polygonOffset` / малым смещением `renderOrder`).
6. **Критерии приёмки:**
   - На `n=2` при включённом `Front/Back` чётко различимы две стороны и два раздельных края разного цвета; на `n=1` `Front/Back` заблокирован, край единый.
   - При активации `radial_pull`, `shear_twist`, `normal_bend`, `intentional_cut` кривая сечения в 3D лежит строго на деформированной поверхности.
7. **Автоматические тесты:** unit-тесты `boundaryOverlay.test.ts` и `sliceSampler.test.ts` + `Test UI-05` (3D), `Test UI-09`, `Test UI-10`.
8. **Ожидаемый результат:** 3D-стенд визуально и геометрически достоверен для обоих топологических режимов и всех режимов пространственной деформации.

---

### Подэтап S4.3 — Автоматический регрессионный щит UI (`Test UI-01`..`UI-14`) — P0 Release Gate

1. **Цель:** закрепить корректность UI автоматическими тестами трёх уровней (Unit Adapter, Component DOM, Headless Browser E2E) и подключить их в `npm`-скрипты.
2. **Конкретные задачи:**
   - Настроить легковесное окружение компонентных тестов (см. `STAGE_4_UI_TEST_STRATEGY.md`) и добавить стабильные `data-testid` атрибуты в ключевые UI-компоненты.
   - Реализовать полную матрицу тестов `Test UI-01`..`UI-14`, напрямую сверяющих DOM и ViewModel с `createSurfaceTopologySpec`.
   - Добавить smoke E2E-скрипт Playwright для проверки рендера `View3D`, переключения `n=1 ↔ n=2` и отсутствия ошибок консоли.
   - Добавить команду `test:ui` в `package.json` (на этапе реализации S4.3).
3. **Затрагиваемые файлы и компоненты:** `src/components/__tests__/*`, `tests/e2e/stage4-ui.spec.ts`, минимальные `data-testid` в `ParameterSpace2D.tsx`, `AnalysisConsole.tsx`, `ParameterRail.tsx`, `Navbar.tsx`, `View3D.tsx`, `package.json`.
4. **Зависимости:** `S4.1`, `S4.2`.
5. **Риски:** нестабильность WebGL в headless-среде (решается software SwiftShader флагами и проверкой DOM + экспортированного инспектора сцены).
6. **Критерии приёмки:** 14/14 тестов `UI-01..UI-14` стабильно зелёные; `npm run test`, `npm run test:golden`, `npm run verify:extended`, `npm run lint`, `npm run build` — 0 ошибок.
7. **Автоматические тесты:** полный пакет `Test UI-01`..`Test UI-14`.
8. **Ожидаемый результат:** завершение **P0 (Stage 4 Baseline Release)** — полностью исправленный и защищённый тестами топологически корректный стенд.

---

## 3. Приоритет P1 — Новые аналитические и визуальные возможности

### Подэтап S4.4 — Интерактивный выбор точки и анимация переноса нормали/репера

1. **Цель:** реализовать интерактивную 3D/2D демонстрацию голономии нормали и репера Дарбу $(T, B, N)$ при замкнутом обходе на $2\pi$ и $4\pi$.
2. **Конкретные задачи:**
   - Реализовать чистый математический модуль `src/utils/frameTransport.ts` (`computeTransportFrames`) с непрерывным отслеживанием знака нормали (согласованным с `src/math/holonomy.ts`) и защитой от сингулярности ($J < 10^{-5} \to$ `SINGULAR_FRAME_UNDEFINED`).
   - В `View3D.tsx` и `ParameterSpace2D.tsx` добавить режим `Frame Transport`: клик по точке $(u_0, v_0)$, ползунок/анимация $\theta \in [0, 4\pi]$, 3D-триада + «призрак» $N(0)$, живой HUD с $\langle N(0), N(\theta)\rangle$ и статусом Evidence (`NUMERICALLY_VERIFIED` при $v_0 = 0$, `HEURISTIC` при $v_0 \neq 0$).
3. **Затрагиваемые файлы и компоненты:** `src/utils/frameTransport.ts`, `src/utils/frameTransport.test.ts`, `src/components/View3D.tsx`, `src/components/ParameterSpace2D.tsx`, `src/components/AnalysisConsole.tsx`.
4. **Зависимости:** `S4.3`.
5. **Риски:** визуальная перегрузка 3D-сцены при одновременном включении статического поля нормалей (решается автоматическим приглушением статических нормалей в режиме анимации).
6. **Критерии приёмки:** на `n=1, v0=0` на $2\pi$ отображается $\langle N(0), N(2\pi)\rangle \approx -1$ (переворот), на $4\pi$ $\approx +1$; на `n=2, v0=0` на $2\pi$ отображается $\approx +1$ без разрыва; при $J < 10^{-5}$ анимация безопасно останавливается с предупреждением.
7. **Автоматические тесты:** `frameTransport.test.ts` (инварианты $2\pi/4\pi$ для `n=1, 2, 3`, детектор сингулярности) + E2E проверка HUD.
8. **Ожидаемый результат:** наглядный интерактивный инструмент исследования ориентируемости и голономии.

---

### Подэтап S4.5 — Расширенные геометрические тепловые карты (Heatmaps, Jacobian $J$, $|H|$, критические локусы)

1. **Цель:** превратить существующие 12 цветовых режимов MMGV в полноценную научную систему тепловых карт с Jacobian $J$, $|H|$, оценкой погрешности дискретизации, нуль-якорными палитрами и критическими локусами.
2. **Конкретные задачи:**
   - Реализовать `src/utils/heatmapEvaluator.ts`: вычисление `jacobian_regularity` ($J = \sqrt{EG - F^2}$), `mean_magnitude` ($|H|$), `gaussian_discretization_error` ($|K_{\text{disc}} - K_{\text{analyt}}|$), квантилей `[p02, p98]`, детекцию `NaN`/сингулярностей и нуль-центрированную diverging LUT-мапу.
   - Реализовать аналитические маркеры критических точек оси $Z$ (при $W/R \ge 2$ для `n=1, 2`) и самокасания ($W/R = 4$ для `n=1`).
   - Добавить в Web Worker опциональный `HEURISTIC` BVH-слой подсветки пересекающихся несмежных треугольников сетки.
   - Добавить компонент `src/components/HeatmapLegend.tsx` с точной шкалой, квантилями, предупреждением о локальном знаке $H$ на `mobius`, методом расчёта и `EvidenceBadge`.
   - Оптимизировать `View3D.tsx` на обновление `BufferAttribute('color')` без пересоздания `BufferGeometry`.
3. **Затрагиваемые файлы и компоненты:** `src/utils/heatmapEvaluator.ts`, `src/utils/heatmapEvaluator.test.ts`, `src/workers/sweepWorker.ts`, `src/components/HeatmapLegend.tsx`, `src/components/View3D.tsx`, `src/components/ParameterRail.tsx`.
4. **Зависимости:** `S4.3`.
5. **Риски:** замедление кадра на сетках `> 20k` вершин при расчёте `J` в главном потоке (решается кэшированием по `uiConfigKey` и выносом BVH в Web Worker).
6. **Критерии приёмки:** переключение палитры и clamping происходит за `< 16 ms` без пересоздания меша; для `H` на `n=1` всегда виден баннер о локальном знаке; эвристическая подсветка контактов строго маркирована `HEURISTIC`.
7. **Автоматические тесты:** `heatmapEvaluator.test.ts` (симметрия нулевого якоря, обработка `NaN`, корректность $J$ на канонической ленте) + компонентные тесты `HeatmapLegend`.
8. **Ожидаемый результат:** научно строгие тепловые карты с явной визуализацией погрешностей, сингулярностей и эпистемического статуса.

---

### Подэтап S4.6 — Интерактивная карта пространства параметров (Parameter Space State Map)

1. **Цель:** дать исследователю интерактивную 2D фазовую диаграмму $(W/R, R)$ (со срезами по `n`, `twistOffset`, анизотропии) со строгим разделением режимов `n=1` (5 состояний) и `n=2` (3 состояния, без `4R`).
2. **Конкретные задачи:**
   - Расширить `src/workers/sweepWorker.ts` для асинхронного сканирования сетки `64×32` / `128×64` с поддержкой отмены и возвратом состояния, `EvidenceStatus` и скалярного фона ($K_{\min}, J_{\min}, \text{Area}$).
   - Реализовать `src/components/ParameterSpaceStateMap.tsx` (Canvas 2D / SVG-оверлей): отображение границ `W/R = 2` (и `W/R = 4` строго только для `n=1, tw=0`), штриховка `EXPERIMENTAL` для `n=3, 5` и `n=1, tw≠0`, явный баннер `Phase-shifted / Anisotropic Slice` для `n=2` с `tw≠0` или анизотропией (без автоматического переноса изотропных эталонных формул кривизны), запрет `n=4` (`NOT_EVALUATED`).
   - Реализовать интерактивность: hover-инспектор, выбор 1 точки → «Открыть в 3D», выбор 2 соседних точек → панель дельт и кнопка «Открыть в Compare A/B», экспорт скана (JSON/CSV/PNG).
3. **Затрагиваемые файлы и компоненты:** `src/workers/sweepWorker.ts`, `src/utils/stateMapModel.ts`, `src/utils/stateMapModel.test.ts`, `src/components/ParameterSpaceStateMap.tsx`, `src/App.tsx`.
4. **Зависимости:** `S4.3`, `S4.5` (общий Web Worker и палитры).
5. **Риски:** перегрузка памяти при частых переключениях осей скана (решается отменой предыдущего `requestId` и LRU-кэшем).
6. **Критерии приёмки:** на карте `n=2` полностью отсутствует линия `4R` и состояния `AXIS_CROSSED_EMBEDDED` / `SELF_CONTACT`; для `n=3, 5` и `n=1, tw≠0` карта заштрихована `EXPERIMENTAL`; клик открывает точку в 3D с точным сохранением `topologyMode`.
7. **Автоматические тесты:** `stateMapModel.test.ts` (проверка разбиения областей `n=1` vs `n=2` и `EXPERIMENTAL` guard) + компонентный тест карты.
8. **Ожидаемый результат:** интерактивный фазовый навигатор пространства параметров стенда.

---

### Подэтап S4.7 — Режим сравнения конфигураций (Configuration Comparison Mode: A vs B)

1. **Цель:** обеспечить одновременное 3D- и аналитическое сравнение двух конфигураций (прежде всего `A: n=1` vs `B: n=2`) с синхронизацией камеры и корректным сравнением несовместимых топологий.
2. **Конкретные задачи:**
   - Расширить `src/state/standReducer.ts` состоянием `compareSlotB` и режимом отображения `single | compare`.
   - Реализовать `src/components/CompareView3D.tsx` на **едином `THREE.WebGLRenderer`** с `setScissor` / `setViewport` для двух независимых сцен (`sceneA`, `sceneB`) и переключателем `Link Cameras`.
   - Реализовать `src/components/CompareSummaryTable.tsx` с раздельными секциями топологических инвариантов (`MATCH / TOPOLOGICALLY DISTINCT`) и геометрических дельт ($\Delta\text{Area}, \Delta K, \Delta\text{State}$) + кнопка `Sync R, W (A → B)`.
3. **Затрагиваемые файлы и компоненты:** `src/state/standReducer.ts`, `src/components/CompareView3D.tsx`, `src/components/CompareSummaryTable.tsx`, `src/App.tsx`, `src/components/Navbar.tsx`.
4. **Зависимости:** `S4.3`, желательно `S4.5`.
5. **Риски:** расхождение `pixelRatio` / resize в scissor-вьюпортах (решается единым `ResizeObserver` и проверкой размеров перед каждым `render`).
6. **Критерии приёмки:** одновременный рендер `n=1` и `n=2` в одном WebGL-контексте при `≥ 45 FPS`; при `Link Cameras = true` вращение A синхронно вращает B; при сравнении `n=1` vs `n=2` выводится баннер `Cross-Topology Comparison` без бессмысленной «ошибки по $b$».
7. **Автоматические тесты:** unit-тест `compareSummaryModel.test.ts` (разделение cross-topology и same-topology диффов) + E2E smoke test режима Compare.
8. **Ожидаемый результат:** полноценный инструмент сравнительного геометрического анализа A/B.

---

## 4. Приоритет P2 — Исследовательская автоматизация и AI-интерфейс

### Подэтап S4.8 — Сценарий `Geometry Experiment` и `Research Journal`

1. **Цель:** превратить разрозненные сеансы визуализации в воспроизводимые документированные эксперименты с локальным журналом, экспортом и генерацией исследовательских отчётов (подробная спецификация — в [`STAGE_4_RESEARCH_ENVIRONMENT.md`](./STAGE_4_RESEARCH_ENVIRONMENT.md)).
2. **Конкретные задачи:**
   - Реализовать `src/utils/journalStorage.ts` (версионированная JSON-схема `ResearchJournalEntry`, детерминированный SHA-256 дайджест параметров, версионирование ядра `coreVersion`, `EvidenceStatus`, `methodRef`, импорт/экспорт JSON и Markdown-отчёта).
   - Реализовать `src/components/ResearchJournalPanel.tsx` и пошаговый мастер `Geometry Experiment` (baseline $\to$ вариация $\to$ расчёт $\to$ сохранение $\to$ сравнение $\to$ экспорт $\to$ отчёт).
3. **Затрагиваемые файлы и компоненты:** `src/utils/journalStorage.ts`, `src/utils/journalStorage.test.ts`, `src/components/ResearchJournalPanel.tsx`, `src/components/ExperimentWizard.tsx`, `src/App.tsx`.
4. **Зависимости:** `S4.6`, `S4.7`.
5. **Риски:** переполнение квоты `localStorage` при хранении больших сканов (решается хранением сводных матриц / сжатием или IndexedDB-обёрткой для тяжелых артефактов скана).
6. **Критерии приёмки:** любая запись журнала воспроизводится в 1 клик с точным восстановлением `topologyMode` и параметров; сгенерированный Markdown-отчёт содержит все обязательные метаданные (`EvidenceStatus`, `coreVersion`, `methodRef`, timestamp).
7. **Автоматические тесты:** `journalStorage.test.ts` (round-trip сериализация, миграция схем, запрет коллизии ключей `n=2`).
8. **Ожидаемый результат:** воспроизводимая локальная память геометрических экспериментов исследователя.

---

### Подэтап S4.9 — Интеграция `AI Research Interface` (строго ограниченный ассистент)

1. **Цель:** подключить опциональный исследовательский AI-интерфейс (поверх серверного API-прокси, строго по запросу пользователя), способный формулировать гипотезы, запускать разрешённые эксперименты и анализировать журнальные записи **без права объявлять гипотезы аналитически доказанными**.
2. **Конкретные задачи:**
   - Определить строгий контракт команд (`AiResearchAction`: `PROPOSE_HYPOTHESIS`, `QUEUE_ALLOWED_SWEEP`, `COMPARE_JOURNAL_ENTRIES`, `DRAFT_EXPERIMENT_NOTE`), валидируемый на клиенте и сервере.
   - Внедрить жёсткий эпистемический фильтр `enforceAiEpistemicCeiling`: максимальный статус любого утверждения, порождённого AI, программно ограничен уровнем `EXPERIMENTAL` / `HEURISTIC` (попытка присвоить `ANALYTICALLY_PROVEN` отклоняется кодом!).
   - Запретить AI обходить ограничения стенда (включать `n=4`, отключать `validateInputs` или подменять `SurfaceTopologySpec`).
3. **Затрагиваемые файлы и компоненты:** `src/utils/aiResearchGuard.ts`, `src/utils/aiResearchGuard.test.ts`, `src/components/AiResearchDrawer.tsx`, серверный прокси-маршрут (при активации на P2).
4. **Зависимости:** `S4.8`.
5. **Риски:** галлюцинации математических доказательств со стороны LLM; утечка секретов API (закрывается server-side proxy и программным потолком `EvidenceStatus`).
6. **Критерии приёмки:** любой вывод AI помечен `AI-GENERATED` и имеет `EvidenceStatus <= EXPERIMENTAL`; попытка запустить запрещённый `n=4` или пометить гипотезу как `ANALYTICALLY_PROVEN` перехватывается unit-тестами `aiResearchGuard.test.ts`.
7. **Автоматические тесты:** `aiResearchGuard.test.ts` (негативные тесты на эскалацию статуса до `ANALYTICALLY_PROVEN` и обход `n=4`).
8. **Ожидаемый результат:** безопасный исследовательский помощник, усиливающий поиск закономерностей при нулевом риске подмены математических доказательств.

---

## 5. Сводная карта создаваемых и изменяемых файлов по этапам

| Этап | Создаваемые файлы | Изменяемые существующие файлы | Затрагивает ядро `src/math/*`? |
|---|---|---|---|
| **`S4.0-A` (UI Foundation)** | `src/utils/topologyUiAdapter.ts`, `src/utils/evidenceAdapter.ts`, `src/utils/paramSanitizer.ts`, `src/components/ErrorBoundary.tsx`, `src/components/EvidenceBadge.tsx`, `src/utils/topologyUiAdapter.test.ts`, `src/utils/paramSanitizer.test.ts` | `src/App.tsx` | **Нет** |
| **`S4.0-B` (Core Integrity Audit)** | `docs/verification/STAGE_3A_CORE_INTEGRITY_AUDIT.md` | **Нет** | **Нет (только аудит)** |
| *`Stage 3A.1` (Опциональный патч ядра, только после отдельного согласования по итогам `S4.0-B`)* | Дополнительные регрессионные тесты для `B1b`, `B2`, `B3` | `src/math/mobius.ts` (`B1b`), `src/math/canonicalState.ts` (`B2`, опц. `B3`), `src/math/n2.test.ts`, `src/math/topologyMode.test.ts`, `EXTENDED_ARCHITECTURE_MANIFEST.json` | **Да (отдельный релиз ядра!)** |
| **`S4.1` (UI-P1..P5)** | Нет | `src/components/ParameterSpace2D.tsx`, `src/components/AnalysisConsole.tsx`, `src/components/ParameterRail.tsx`, `src/components/Navbar.tsx`, `src/App.tsx`, `src/locales/en.ts`, `src/locales/ru.ts` | **Нет** |
| **`S4.2` (UI-P6..P7)** | `src/utils/boundaryOverlay.ts`, `src/utils/sliceSampler.ts`, `src/utils/boundaryOverlay.test.ts`, `src/utils/sliceSampler.test.ts` | `src/components/View3D.tsx`, `src/components/AnalysisConsole.tsx`, `src/locales/en.ts`, `src/locales/ru.ts` | **Нет** |
| **`S4.3` (P0 Test Gate)** | `src/components/__tests__/*`, `tests/e2e/stage4-ui.spec.ts` | `ParameterSpace2D.tsx`, `AnalysisConsole.tsx`, `ParameterRail.tsx`, `Navbar.tsx`, `View3D.tsx` (`data-testid`), `package.json` (`test:ui`) | **Нет** |
| **`S4.4` (Frame Transport)** | `src/utils/frameTransport.ts`, `src/utils/frameTransport.test.ts` | `src/components/View3D.tsx`, `src/components/ParameterSpace2D.tsx`, `src/components/AnalysisConsole.tsx` | **Нет** |
| **`S4.5` (Heatmaps & BVH)** | `src/utils/heatmapEvaluator.ts`, `src/utils/heatmapEvaluator.test.ts`, `src/workers/sweepWorker.ts`, `src/components/HeatmapLegend.tsx` | `src/components/View3D.tsx`, `src/components/ParameterRail.tsx` | **Нет** |
| **`S4.6` (State Map)** | `src/utils/stateMapModel.ts`, `src/utils/stateMapModel.test.ts`, `src/components/ParameterSpaceStateMap.tsx` | `src/workers/sweepWorker.ts`, `src/App.tsx` | **Нет** |
| **`S4.7` (Compare A/B)** | `src/state/standReducer.ts`, `src/components/CompareView3D.tsx`, `src/components/CompareSummaryTable.tsx`, `src/utils/compareSummaryModel.test.ts` | `src/App.tsx`, `src/components/Navbar.tsx` | **Нет** |
| **`S4.8` (Journal)** | `src/utils/journalStorage.ts`, `src/utils/journalStorage.test.ts`, `src/components/ResearchJournalPanel.tsx`, `src/components/ExperimentWizard.tsx` | `src/App.tsx` | **Нет** |
| **`S4.9` (AI Interface)** | `src/utils/aiResearchGuard.ts`, `src/utils/aiResearchGuard.test.ts`, `src/components/AiResearchDrawer.tsx` | Серверный API-прокси (при активации P2) | **Нет** |

---

## 6. Рекомендуемый порядок старта

1. **Согласовать разделение `S4.0-A` и `S4.0-B`** (выполнено в рамках Design Reconciliation).
2. **Начать реализацию с `S4.0-A` (UI Foundation)** — строго без изменения математического ядра; одновременно или сразу после выполнить **`S4.0-B` (Core Integrity Audit)**.
3. Продолжить UI-ветку **`S4.1` + `S4.2` $\to$ `S4.3` (P0 Release Gate)** на замороженном ядре Stage 3A.
4. Переходить к опциональному патчу ядра **`Stage 3A.1`** (для `B1b`, `B2` и при необходимости `B3`) **только** после отдельного утверждения отчёта `S4.0-B` и независимых регрессионных тестов.

