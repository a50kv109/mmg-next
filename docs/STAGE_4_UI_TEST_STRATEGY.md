# MMG Stage 4 — UI Test Strategy (Стратегия автоматического тестирования UI)

**Статус:** Design Specification (тесты проектируются для реализации в `S4.0-A`–`S4.3`)  
**Базовый документ:** [`STAGE_4_TECHNICAL_DESIGN.md`](./STAGE_4_TECHNICAL_DESIGN.md)  
**План реализации:** [`STAGE_4_IMPLEMENTATION_ROADMAP.md`](./STAGE_4_IMPLEMENTATION_ROADMAP.md)

---

## 1. Цели и ключевой принцип тестирования UI

Главная причина появления 7 топологических ошибок UI на рубеже Stage 3A — **отсутствие автоматической проверки согласованности между `SurfaceTopologySpec` (вычислительным ядром) и тем, что фактически рендерит React/Three.js**. Математические тесты (`14/14` Golden Tests и `14/14` Stage 1–3A тестов) были зелёными, пока интерфейс продолжал показывать `(0, v) ~ (2π, -v)`, маркер `4R` и ложный `OPEN-QUESTION` для `n = 2`.

**Инвариант стратегии тестирования Stage 4:**  
Каждый UI-тест получает эталонный объект `spec = createSurfaceTopologySpec(params.n, params.topologyMode)` и `canonical = buildCanonicalState(params)` непосредственно из замороженного ядра Stage 3A и **утверждает (asserts)**, что ViewModel, DOM-элементы и 3D/2D оверлеи строго совпадают со свойствами `spec` (`mode`, `orientable`, `boundaryComponents`, `vGlueJacobianSign`, `mapV`) и `EvidenceStatus`.

---

## 2. Трёхуровневая пирамида тестирования на существующем стеке

Стек проекта: React `19.0.1`, Vite `8.3.0`, Three.js `0.187.0`, TypeScript `7.0.2`, `tsx 4.21.0` (уже используется для `node:test` в `npm test`).

| Уровень | Инструменты | Что проверяет | Время прогона | Когда запускается |
|---|---|---|---|---|
| **Tier 1: Pure Adapter & ViewModel Unit Tests** | Встроенный `node:test` + `tsx --test` (**0 новых зависимостей**) | `topologyUiAdapter`, `evidenceAdapter`, `paramSanitizer`, `boundaryOverlay`, `sliceSampler`, `frameTransport`, `heatmapEvaluator`, `stateMapModel`, `journalStorage` | `< 1.5 сек` | Каждый коммит / `npm test` (с подэтапа `S4.0-A`) |
| **Tier 2: React Component Contract Tests** | `tsx --test` + `happy-dom` (или `jsdom`) + `@testing-library/react` (минимальные devDependencies в `S4.3`) | Фактический рендер DOM компонентов `ParameterSpace2D`, `AnalysisConsole`, `ParameterRail`, `Navbar`, `HeatmapLegend` с проверкой `data-testid`, текста, CSS-статусов и `disabled`-состояний | `2–5 сек` | `npm run test:ui` (с подэтапа `S4.3`) |
| **Tier 3: Headless Browser / WebGL E2E Smoke** | Playwright CLI (`playwright-cli` / `@playwright/test`) против `http://localhost:3000` | Реальная сборка приложения, Three.js WebGL-рендер, синхронизация `sliceCurve`, отсутствие `console.error` / `pageerror`, восстановление битого `localStorage`, визуальная верификация скриншотов | `10–25 сек` | Перед закрытием подэтапов `S4.2`, `S4.3`, P1/P2 |

---

## 3. Контракт тестовых якорей (`data-testid`) и наблюдаемости 3D-сцены

Чтобы тесты не ломались при изменении стилей Tailwind или переключении языка `EN / RU`, в Stage 4 вводятся стабильные семантические атрибуты:

- `data-testid="topology-mode-selector"`, `data-testid="topology-mode-mobius"`, `data-testid="topology-mode-annulus"`
- `data-testid="param-n-select"`, `data-testid="param-n-option-4"` (`disabled`)
- `data-testid="width-marker-2R"`, `data-testid="width-marker-4R"`
- `data-testid="seam-gluing-formula"` (`data-gluing-sign="-1" | "+1"`)
- `data-testid="holonomy-status-badge"` (`data-holonomy-verdict="PASS_NON_ORIENTABLE_720" | "PASS_ORIENTABLE_360" | "OPEN_QUESTION"`)
- `data-testid="navbar-geometric-class"`, `data-testid="navbar-combinatorial-kind"`, `data-testid="navbar-regime-tier"`
- `data-testid="evidence-badge"` (`data-evidence-status="ANALYTICALLY_PROVEN" | ...`)
- `data-testid="view3d-frontback-toggle"` (`disabled` когда `spec.orientable === false`)
- `data-testid="param-space-2d-canvas"` (`data-seam-sign`, `data-boundary-count`, `data-twin-v`)

**Наблюдаемость Three.js (`View3D`) в тестах:**  
Для тестирования 3D-инвариантов без хрупкого попиксельного сравнения в dev/test-режиме (или через чистый debug-хук `window.__MMG_VIEW3D_INSPECTOR__`, не отображаемый в UI!) экспортируется read-only снимок геометрии:
- `orientableFrontBackActive: boolean`;
- `boundaryLoopCount: 1 | 2`;
- `boundaryLoopColors: string[]`;
- `sliceCurveSource: 'CANONICAL_ANALYTICAL' | 'DEFORMED_MESH_SAMPLE'`;
- `sliceMaxMeshDeviation: number` (максимальное расстояние от точек `sliceCurve` до поверхности `visualBundle.positions`).

---

## 4. Спецификация обязательных тестов (`Test UI-01` — `Test UI-10`)

### `Test UI-01` — Согласованность базовых топологических инвариантов UI с `SurfaceTopologySpec` (`n=1` vs `n=2`)
- **Уровень:** Tier 1 + Tier 2.
- **Сценарий:**
  1. Рендер `AnalysisConsole` (вкладка Topology) и `TopologyUiViewModel` для `P1 = { R: 1, W: 0.8, n: 1, topologyMode: 'mobius' }`.
  2. Переключение на `P2 = { R: 1, W: 0.8, n: 2, topologyMode: 'orientable-annulus' }`.
- **Проверки (Assertions):**
  - Для `P1` сверка с `spec1 = createSurfaceTopologySpec(1, 'mobius')` и `canonical.topologySignature`: UI отображает `b = spec1.boundaryComponents (1)`, `ω = 1 (Non-orientable)`, `orientable === false` (в соответствии с `GT-08`).
  - Для `P2` сверка с `spec2 = createSurfaceTopologySpec(2, 'orientable-annulus')` и `canonical.topologySignature`: UI отображает `b = spec2.boundaryComponents (2)`, `ω = 0 (Orientable)`, `orientable === true` (в соответствии с `n2.test.ts:362-363`).

### `Test UI-02` — `ParameterSpace2D`: направление стрелок склейки и точка-двойник
- **Уровень:** Tier 1 + Tier 2.
- **Сценарий:**
  1. Выбрать точку `(u = 0.0, v = 0.6)` на `ParameterSpace2D` при `n = 1` (`mobius`).
  2. Повторить при `n = 2` (`orientable-annulus`).
- **Проверки (Assertions):**
  - При `n = 1` (`spec.vGlueJacobianSign === -1`): стрелки на `u = 0` и `u = 2π` имеют противоположные направления (`data-seam-sign="-1"`), координата точки-двойника равна `spec.mapV(0.6) === -0.6`.
  - При `n = 2` (`spec.vGlueJacobianSign === +1`): стрелки на `u = 0` и `u = 2π` сонаправлены (`data-seam-sign="+1"`), координата точки-двойника равна `spec.mapV(0.6) === +0.6`.

### `Test UI-03` — `AnalysisConsole`: формула склейки шва (Seam Residual)
- **Уровень:** Tier 2.
- **Сценарий:** открыть карточку Seam Residual для `n = 1`, затем для `n = 2`.
- **Проверки (Assertions):**
  - При `n = 1`: `data-testid="seam-gluing-formula"` содержит `(0, v) ~ (2π, -v)` и `data-gluing-sign="-1"`.
  - При `n = 2`: `data-testid="seam-gluing-formula"` содержит `(0, v) ~ (2π, +v)`, `data-gluing-sign="+1"`, и **НЕ содержит** подстроку `(2π, -v)`.

### `Test UI-04` — `AnalysisConsole`: интерпретация голономии (`n=1` vs `n=2`, запрет ложного `OPEN-QUESTION`)
- **Уровень:** Tier 1 + Tier 2.
- **Сценарий:** вычислить `buildCanonicalState` и отрендерить вкладку Holonomy для валидных `n = 1` (`W=0.8`) и `n = 2` (`W=0.8`, `topologyMode: 'orientable-annulus'`).
- **Проверки (Assertions):**
  - Для `n = 1`: `det(H_2π) = -1`, `det(H_4π) = +1`, `data-holonomy-verdict="PASS_NON_ORIENTABLE_720"`, статус Evidence = `NUMERICALLY_VERIFIED`.
  - Для `n = 2`: `det(H_2π) = +1`, `seamNormalDot > 0.999`, `data-holonomy-verdict="PASS_ORIENTABLE_360"`, статус Evidence = `NUMERICALLY_VERIFIED` (зелёный/синий индикатор); **строго запрещён** статус `OPEN_QUESTION` и строка `+-1`.

### `Test UI-05` — Различие числа компонент края ($b = 1$ vs $b = 2$) в 2D и 3D-оверлее
- **Уровень:** Tier 1 + Tier 2 + Tier 3.
- **Сценарий:** построить `boundaryOverlay` и отрендерить `ParameterSpace2D` для `n = 1` и `n = 2`.
- **Проверки (Assertions):**
  - Для `n = 1` (`spec.boundaryComponents === 1`): `boundaryOverlay` возвращает 1 логическую петлю (`loops.length === 1`), оба края $v = \pm 1$ в 2D имеют один цвет.
  - Для `n = 2` (`spec.boundaryComponents === 2`): `boundaryOverlay` возвращает 2 раздельных буфера (`loops.length === 2`) с двумя контрастными цветами (`loops[0].color !== loops[1].color`), совпадающими с цветами краёв в `ParameterSpace2D`.

### `Test UI-06` — `ParameterRail`: критические маркеры ширины `2R` и `4R`
- **Уровень:** Tier 1 + Tier 2.
- **Сценарий:** рендер `ParameterRail` для четырёх конфигураций:
  1. `n = 1, mode = 'mobius', tw = 0, isotropic`;
  2. `n = 2, mode = 'orientable-annulus', tw = 0, isotropic`;
  3. `n = 3, mode = 'mobius', tw = 0, isotropic`;
  4. `n = 1, mode = 'mobius', tw = 0.3, isotropic`.
- **Проверки (Assertions):**
  - (1): в DOM присутствуют оба маркера `width-marker-2R` и `width-marker-4R` со статусом `ANALYTICALLY_PROVEN`.
  - (2): в DOM присутствует `width-marker-2R` (`ANALYTICALLY_PROVEN`), а `width-marker-4R` **полностью отсутствует** (`queryByTestId('width-marker-4R') === null`).
  - (3) и (4): маркеры `2R`/`4R` не рендерятся как доказанные бифуркации (`ANALYTICALLY_PROVEN` отсутствует).

### `Test UI-07` — Блокировка `n = 4` и неподдерживаемых чётных `n`
- **Уровень:** Tier 1 + Tier 2.
- **Сценарий:** проверить селектор `n` в обоих режимах `Topology Mode` и попытаться передать `n = 4` в `paramSanitizer` / reducer.
- **Проверки (Assertions):**
  - В DOM нет активной опции `n = 4` (если показана для справки — имеет `disabled = true` и статус `NOT_EVALUATED`).
  - Попытка `dispatch({ type: 'SET_N', n: 4 })` отклоняется без мутации состояния в валидный режим `n = 4`.

### `Test UI-08` — `Navbar`: разделение комбинаторной и геометрической топологии + статус режима
- **Уровень:** Tier 2.
- **Сценарий:** рендер `Navbar` для `n = 1` (`mobius`, `tw = 0`), `n = 2` (`orientable-annulus`, `tw = 0`, isotropic) и `n = 3` (`mobius`).
- **Проверки (Assertions):**
  - Для `n = 2` (изотропный, `tw = 0`): `navbar-geometric-class` указывает `Orientable Annulus` (и не называет геометрию «плоским цилиндром»), `navbar-combinatorial-kind` отдельно указывает `Periodic / Cylinder seam`, а `navbar-regime-tier` равен `SUPPORTED_ANNULUS` (не аварийный `EXPERIMENTAL`).
  - Для `n = 3`: `navbar-regime-tier` равен `EXPERIMENTAL`.

### `Test UI-09` — `View3D`: двусторонняя дифференциация сторон (Front/Back Orientability)
- **Уровень:** Tier 2 + Tier 3.
- **Сценарий:** проверить тулбар `View3D` и инспектор сцены для `n = 1` и `n = 2`.
- **Проверки (Assertions):**
  - При `n = 1` (`spec.orientable === false`): `view3d-frontback-toggle` имеет `disabled = true`, `orientableFrontBackActive === false`, в tooltip объяснена неориентируемость.
  - При `n = 2` (`spec.orientable === true`): `view3d-frontback-toggle` активен; при включении `orientableFrontBackActive === true` и в сцене задействована пара материалов `FrontSide` + `BackSide`.

### `Test UI-10` — `View3D`: синхронизация 3D-кривой сечения при пространственных деформациях
- **Уровень:** Tier 1 (`sliceSampler.test.ts`) + Tier 3 (Playwright).
- **Сценарий:** для каждого режима `spatialTestMode ∈ {'canonical', 'radial_pull', 'shear_twist', 'normal_bend', 'intentional_cut'}` построить кривую сечения $u = \text{const}$ и $v = \text{const}$ на `n = 1` и `n = 2`.
- **Проверки (Assertions):**
  - При `spatialTestMode === 'canonical'`: `sliceCurveSource === 'CANONICAL_ANALYTICAL'`.
  - При `spatialTestMode !== 'canonical'`: `sliceCurveSource === 'DEFORMED_MESH_SAMPLE'`, и максимальное расстояние `sliceMaxMeshDeviation` от каждой вершины кривой сечения до деформированной поверхности `visualBundle.positions` строго `< 1e-3` (при том, что аналитическая кривая отклоняется на `> 0.05`).

---

## 5. Дополнительные обязательные тесты (`Test UI-11` — `Test UI-14`, закрывающие находки аудита Stage 3A)

### `Test UI-11` — Запрет неявной активации `n = 2` без `topologyMode = 'orientable-annulus'`
- **Уровень:** Tier 1 + Tier 2.
- **Сценарий:** передать в адаптер/UI параметры `{ R: 1, W: 0.8, n: 2, topologyMode: undefined }`.
- **Проверки:** `validateInputs` возвращает `'INVALID_DOMAIN'`, UI **не** подставляет молча `'orientable-annulus'`, отображает `EvidenceStatus = NOT_EVALUATED` и предлагает явное действие пользователя для переключения режима.

### `Test UI-12` — Эпистемическая дисциплина Evidence Layer (запрет автоповышения статуса и оговорки для `twistOffset ≠ 0` / анизотропии)
- **Уровень:** Tier 1 + Tier 2.
- **Сценарий:**
  1. Подать `{ R: 1, W: 0.8, n: 2, topologyMode: 'orientable-annulus', twistOffset: 0.25 }` и анизотропный `{ ..., twistOffset: 0, scaleX: 1.4, scaleY: 1, scaleZ: 1 }`;
  2. Проверить функцию переходов `EvidenceAdapter` при попытке повысить `HEURISTIC` или `EXPERIMENTAL` до `ANALYTICALLY_PROVEN`.
- **Проверки:**
  - В (1) порог вложения `2R` согласован с `n2.test.ts` (E-02B), при этом `regimeTier === 'EXPERIMENTAL'`, а дифференциально-геометрический статус НЕ переносится автоматически на изотропный эталон (`caveat !== null`).
  - В (2) любые несанкционированные переходы вверх (`HEURISTIC → ANALYTICALLY_PROVEN`, `EXPERIMENTAL → ANALYTICALLY_PROVEN`, `NUMERICALLY_VERIFIED → ANALYTICALLY_PROVEN`) программно отклоняются.

### `Test UI-13` — Защита от необработанного `RangeError` при битом `localStorage`
- **Уровень:** Tier 1 + Tier 3.
- **Сценарий:** записать в `localStorage['mmg_state_v2']` заведомо конфликтную пару `{"n":2,"topologyMode":"mobius"}` и `{"n":1,"topologyMode":"orientable-annulus"}`, затем инициализировать `sanitizePersistedParams` / открыть приложение в браузере.
- **Проверки:** приложение запускается без `RangeError` и без пустого экрана (`pageerror === 0`), состояние санитизируется к валидной паре `(n, topologyMode)` с уведомлением пользователя.

### `Test UI-14` — Уникальность составного ключа `uiConfigKey` и кросс-топологическое сравнение
- **Уровень:** Tier 1 + Tier 2.
- **Сценарий:** сравнить `uiConfigKey` для `{ R:1, W:0.8, n:2, topologyMode: undefined }` и `{ R:1, W:0.8, n:2, topologyMode: 'orientable-annulus' }`; проверить таблицу Reference-vs-Active при сравнении `n=1` и `n=2`.
- **Проверки:** ключи строго различны (`keyA !== keyB`, нет коллизии кэша и подсветки пресетов); таблица сравнения отображает различия по `topologyMode`, `b` и `ω` отдельно от геометрических метрик.

---

## 6. Критерий готовности P0 по тестам

Подэтап P0 считается завершённым **только** при одновременном выполнении всех условий:
1. `npm run verify:extended` — `27/27 MATCH` (ядро не затронуто);
2. `npm run test:golden` — `14/14 PASSED`;
3. `npm test` (включая `topologyMode.test.ts`, `n2.test.ts` и новые Tier 1 адаптер-тесты) — `100% PASS`;
4. `npm run test:ui` (`Test UI-01`..`UI-14`) — `14/14 PASS`;
5. `npm run lint` и `npm run build` — `0 errors`;
6. Headless Playwright E2E smoke test — `0 console.error`, `0 pageerror`.
