# MMG Stage 4 — Technical Design: Topology-Aware Research Visualization Environment

**Статус документа:** Technical Design Specification (проектирование, реализация не начата)  
**Базовый рубеж:** Stage 3A (`mobius-geometry-stand`, версия `2.4.0-r2.1`, ядро R2.1 + `TopologySpec` + `n=2` computational core)  
**Связанные документы:**  
- [`STAGE_4_IMPLEMENTATION_ROADMAP.md`](./STAGE_4_IMPLEMENTATION_ROADMAP.md)  
- [`STAGE_4_UI_TEST_STRATEGY.md`](./STAGE_4_UI_TEST_STRATEGY.md)  
- [`STAGE_4_RESEARCH_ENVIRONMENT.md`](./STAGE_4_RESEARCH_ENVIRONMENT.md)  
- [`STAGE_4_RISK_REGISTER.md`](./STAGE_4_RISK_REGISTER.md)  
- [`STAND_CAPABILITY_REVIEW.md`](./STAND_CAPABILITY_REVIEW.md)

---

## 1. Назначение, границы и инварианты Stage 4

Вычислительное ядро стенда Möbius Geometry Stand (MMG) на этапе Stage 3A уже поддерживает два топологически различных режима через единый контракт `SurfaceTopologySpec` (`src/math/topologyMode.ts`):
- `topologyMode = 'mobius'` (нечётные `n`, канонический эталон `n = 1`: неориентируемая поверхность — в соглашении `topologySignature` кодовой базы $\omega = 1$, `spec.orientable = false`, один край $b = 1$, склейка $(0, v) \sim (2\pi, -v)$, см. `GT-08`);
- `topologyMode = 'orientable-annulus'` (явно активируемый `n = 2`: ориентируемая поверхность — в соглашении `topologySignature` кодовой базы $\omega = 0$, `spec.orientable = true`, два края $b = 2$, склейка $(0, v) \sim (2\pi, +v)$, локально отрицательная гауссова кривизна $K < 0$, см. `src/math/n2.test.ts:362-363` и `src/math/topologyMode.test.ts:217-218`).

При этом пользовательский интерфейс (`src/components/*` и часть обвязки в `src/App.tsx`) исторически проектировался под единственную классическую ленту Мёбиуса (`n = 1`), из-за чего в UI обнаружены 7 топологических и визуальных дефектов (`CODE_CONFIRMED`), а также ряд пограничных вопросов интеграции между ядром Stage 3A и React-слоем.

**Цель Stage 4** — спроектировать и поэтапно внедрить **топологически корректную исследовательскую среду визуализации** поверх **полностью замороженного математического ядра Stage 3A**, с жёстким разделением визуального, вычислительного и эпистемического слоёв, вынеся аудит целостности ядра в отдельный независимый этап **`S4.0-B`**.

### 1.1. Жёсткие ограничения Stage 4
1. **Полная заморозка ядра Stage 3A в UI-этапах (`S4.0-A`, `S4.1`–`S4.9`):** файлы математического ядра (`src/math/mobius.ts`, `src/math/topologyMode.ts`, `src/math/holonomy.ts`, `src/math/canonicalState.ts`, `BASELINE_MANIFEST.json`, `EXTENDED_ARCHITECTURE_MANIFEST.json`) **не модифицируются**. Любое изменение ядра допускается **исключительно** после завершения независимого аудита `S4.0-B` и отдельного утверждения исправительного этапа (`Stage 3A.1`).
2. **`n = 4` и произвольные чётные `n ≥ 4` остаются заблокированными** в UI и не могут быть выбраны пользователем.
3. **Запрет неявной активации `n = 2`:** переход к `n = 2` в интерфейсе возможен только через явный выбор `topologyMode = 'orientable-annulus'` (атомарное обновление пары `(topologyMode, n)`).
4. **Единый источник топологической истины:** ни один UI-компонент не вправе самостоятельно вычислять `n % 2 === 0`, хардкодить формулу склейки `(0, v) ~ (2π, -v)` или критические пороги `2R / 4R`. Все компоненты получают топологический и эпистемический контекст через единый read-only адаптер поверх `SurfaceTopologySpec` и `MobiusCanonicalState`.
5. **Сохранение технологического стека:** React `19.0.1`, Vite `8.3.0`, Three.js `0.187.0`, Tailwind CSS `4.3.3`, TypeScript `7.0.2`.

---

## 2. Трёхслойная архитектура среды (Visual / Computational / Evidence)

Чтобы исключить смешение визуальной эвристики с доказанной математикой, Stage 4 закрепляет строгое разделение стенда на три независимых слоя:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  LAYER A: VISUAL LAYER (React 19 + Three.js 0.187 + Canvas 2D)               │
│  • View3D, ParameterSpace2D, AnalysisConsole, ParameterRail, Navbar          │
│  • Interactive Heatmap Legends, Boundary Loops, Frame Transport, Compare A/B │
│  • Никаких локальных правил топологии (n % 2, 4R, -v) — только ViewModel!    │
└───────────────────────────────▲──────────────────────────────▲───────────────┘
                                │ Read-only ViewModel          │ Epistemic badges,
                                │ (Geometry + TopologySpec)    │ guards & warnings
┌───────────────────────────────┴──────────────┐ ┌─────────────┴───────────────┐
│  LAYER B: COMPUTATIONAL LAYER                │ │  LAYER C: EVIDENCE LAYER    │
│  • Frozen Stage 3A Core:                     │ │  • EvidenceAdapter (UI):    │
│    - createSurfaceTopologySpec               │ │    ANALYTICALLY_PROVEN      │
│    - validateInputs, classifyGeometryState   │ │    NUMERICALLY_VERIFIED     │
│    - buildCanonicalState, evaluateHolonomy   │ │    HEURISTIC                │
│    - buildVisualGeometryBundle (MMGV)        │ │    EXPERIMENTAL             │
│  • Stage 4 Off-Main-Thread Compute (P1):     │ │    NOT_EVALUATED            │
│    - Web Worker для Parameter Space Sweep    │ │  • Маппинг EpistemicTag ->  │
│    - Lazy runGoldenTests (по требованию)     │ │    EvidenceStatus + явные   │
│    - BoundaryLoop / FrameTransport adapters  │ │    ограничения применимости │
└──────────────────────────────────────────────┘ └─────────────────────────────┘
```

### 2.1. Контракт Layer C — Evidence Layer

В текущем `src/types.ts` (строки 8–15) определён тип `EpistemicTag`:
`'PROVEN' | 'VERIFIED-NUM' | 'SOURCE-CLAIM' | 'TARGET-SPEC' | 'DESIGN-DECISION' | 'HYPOTHESIS' | 'OPEN-QUESTION'`.

Чтобы не изменять замороженный `src/types.ts`, Stage 4 вводит на уровне UI-адаптера (`src/utils/evidenceAdapter.ts`, проектируется для P0) каноническую 5-уровневую шкалу **EvidenceStatus** с детерминированным маппингом и явным указанием области применимости:

| `EvidenceStatus` | Значение для исследователя | Маппинг из `EpistemicTag` / ядра | Визуальный паттерн UI |
|---|---|---|---|
| `ANALYTICALLY_PROVEN` | Строго доказано аналитически в рамках заявленных допущений (R2.1 / E-02B) | `PROVEN` **только** при соблюдении области применимости теоремы | Изумрудный маркер + иконка щита + ссылка на теорему/документ |
| `NUMERICALLY_VERIFIED` | Подтверждено детерминированным численным расчётом (квадратуры, голономия, дискретная геометрия) с контролируемой погрешностью | `VERIFIED-NUM` (Gauss-Legendre, `evaluateCurveHolonomy`, `auditMobiusSeam`, дискретные метрики) | Синий/циан маркер + погрешность/метод в tooltip |
| `HEURISTIC` | Приближённая визуальная оценка, интерполяция или дискретный индикатор без строгого доказательства (например, BVH-поиск контактов треугольников, офф-центральный транспорт) | `DESIGN-DECISION`, дискретные индикаторы без теоремы сходимости | Нейтрально-фиолетовый маркер + явная пометка `HEURISTIC` |
| `EXPERIMENTAL` | Вычислимый режим вне полностью доказанного домена (`n ∈ {3, 5}`, `twistOffset ≠ 0` для `n=1`, неаналитические метрики при анизотропии) | `HYPOTHESIS`, `SOURCE-CLAIM`, `TARGET-SPEC`, либо понижение при выходе за область теоремы | Янтарный маркер + причина ограничения |
| `NOT_EVALUATED` | Величина не вычислялась (отложенный расчёт, недопустимый ввод `INVALID_DOMAIN`, заблокированный режим `n=4`) | `OPEN-QUESTION` или отсутствие вычисления | Серый штриховой маркер + кнопка запуска (если применимо) |

**Единый словарь:** во всех документах, типах TypeScript и UI-компонентах используется строго этот набор из 5 идентификаторов (`ANALYTICALLY_PROVEN`, `NUMERICALLY_VERIFIED`, `HEURISTIC`, `EXPERIMENTAL`, `NOT_EVALUATED`); любые альтернативные или усечённые написания запрещены.

### 2.2. Правила переходов между статусами Evidence Layer (Запрет автоматического повышения)

**Базовый инвариант (Monotonic Safety Rule):** UI, кэш, визуализатор и будущий AI-ассистент **не имеют права автоматически повышать (promote)** `EvidenceStatus` результата. Любое повышение возможно только при выполнении строгого верифицируемого условия:

| Переход | Разрешён? | Обязательное основание / условие | Кто может выполнить |
|---|---|---|---|
| `NOT_EVALUATED → EXPERIMENTAL` | **Да** | Успешный запуск вычисления на валидном домене (`validateInputs === 'OK'`) вне доказанной области | `Computational Layer` + `EvidenceAdapter` |
| `NOT_EVALUATED → HEURISTIC` | **Да** | Выполнение эвристического алгоритма (например, BVH по `DISCRETE_MESH`, офф-центральный транспорт) | `Computational Layer` + `EvidenceAdapter` |
| `NOT_EVALUATED → NUMERICALLY_VERIFIED` | **Да** | Завершение детерминированного численного расчёта с проверкой точности/невязки (`seamResidual < 1e-12`, сходимость квадратур, `GT-01..GT-14`) | Детерминированное ядро + `EvidenceAdapter` |
| `NOT_EVALUATED → ANALYTICALLY_PROVEN` | **Да (только по белому списку)** | Конфигурация точно попадает в верифицированный домен формальной теоремы (`R2.1` или `E-02B`) с явной ссылкой `theoremRef` | Только детерминированный `EvidenceAdapter` |
| `EXPERIMENTAL / HEURISTIC → NUMERICALLY_VERIFIED` | **Только после нового расчёта** | Выполнение сертифицированного численного алгоритма с явным контролем погрешности (запрещено менять статус существующего числа без пересчёта!) | `Computational Layer` |
| `NUMERICALLY_VERIFIED / HEURISTIC / EXPERIMENTAL → ANALYTICALLY_PROVEN` | **ЗАПРЕЩЕНО в runtime** | Требуется строгое математическое доказательство, рецензия человека и фиксация новой теоремы в коде и тестах репозитория (НИКОГДА не выполняется автоматически UI или AI!) | Только инженерно-математический релиз репозитория |
| Любой статус $\to$ **понижение** (`EXPERIMENTAL` / `HEURISTIC` / `NOT_EVALUATED`) | **Да (автоматически)** | Выход параметров за домен теоремы, активация `spatialTestMode !== 'canonical'`, потеря регулярности $J < \varepsilon$, или `INVALID_DOMAIN` | `EvidenceAdapter` (безусловно) |

**Обязательное правило отображения:** каждый численный блок в `AnalysisConsole`, каждая легенда Heatmap и каждая область `ParameterSpaceStateMap` обязаны отображать:
1. значение и единицы измерения;
2. `EvidenceStatus` (один из 5 статусов);
3. источник данных, метод вычисления (`methodRef`) и модель погрешности / ограничения применимости.

---

## 3. Аудит 7 UI-дефектов и согласование границ S4.0-A / S4.0-B

### 3.1. Статусная матрица 7 UI-дефектов

Для исключения путаницы между статическим анализом исходного кода и живым воспроизведением введена строгая 4-стадийная шкала статуса дефекта:
- **`CODE_CONFIRMED`** — дефект обнаружен и подтверждён прямой инспекцией исходного кода (точные файлы и строки);
- **`REPRODUCED`** — дефект воспроизведён в запущенном веб-приложении;
- **`TEST_CONFIRMED`** — дефект зафиксирован падающим автоматическим тестом;
- **`FIX_VERIFIED`** — исправление внедрено и подтверждено зелёными тестами + проверкой в приложении.

На текущем этапе проектирования все 7 дефектов имеют статус **`CODE_CONFIRMED`** (живое воспроизведение и фиксация тестами выполняются на этапах `S4.1`–`S4.3`).

| # | Компонент и строки | Текущий статус дефекта | Подтверждённое в коде поведение | Первопричина | Существующий интерфейс ядра | Минимальное исправление (`S4.1`–`S4.2`) | Критерий приёмки | Связанные UI-тесты |
|---|---|---|---|---|---|---|---|---|
| **UI-P1** | `src/components/ParameterSpace2D.tsx:243-280, 320-329` | **`CODE_CONFIRMED`** *(не воспроизводился в браузере, т.к. `n=2` ещё недоступен в UI)* | Всегда рисует встречные красные стрелки склейки ($u=0$ вверх, $u=2\pi$ вниз), отображает двойник как `mapV(-selectedPoint.v)` и красит оба края $v=\pm 1$ одним цветом `#38bdf8`. | Хардкод антипериодической склейки и единого цвета границ; компонент не читает `SurfaceTopologySpec`. | `createSurfaceTopologySpec(n, mode)` → `mapV(v)`, `vGlueJacobianSign`, `boundaryComponents`. | Передавать `TopologyUiViewModel`: при `vGlueJacobianSign === +1` стрелки на $u=0$ и $u=2\pi$ сонаправлены; двойник вычисляется через `spec.mapV(selectedPoint.v)`; при `boundaryComponents === 2` края $v=\pm 1$ окрашиваются двумя контрастными цветами. | Для `n=1` стрелки противоположны, двойник в `-v`, один цвет края; для `n=2` стрелки сонаправлены, двойник в `+v`, два цвета краёв. | `Test UI-02`, `Test UI-05` |
| **UI-P2** | `src/components/AnalysisConsole.tsx:471, 520-528, 547-558` | **`CODE_CONFIRMED`** | Карточка Seam Residual хардкодит `(0, v) ~ (2π, -v)` для любого `n`; строка 471 хардкодит `CANONICAL_REFERENCE (R2.1)`; сравнение Reference-vs-Active ограничено пресетами `n=1` и не сравнивает `b`, `ω`, `topologyMode`. | Статические строки в JSX вместо форматирования по `SurfaceTopologySpec` и `EvidenceAdapter`. | `computeGlobalStats` (`mobius.ts:448`) и `auditMobiusSeam` используют `topology.mapV(v)`; `topologySignature` содержит `b`, `omega` (`0` = orientable, `1` = non-orientable). | Выводить формулу склейки из `seamGluingFormula` (`(0, v) ~ (2π, -v)` vs `(0, v) ~ (2π, +v)`); статус режима брать из `EvidenceAdapter`; расширить таблицу сравнения полями `topologyMode`, `b`, `ω` и `n=2` пресетами. | При `n=2` карточка Seam Residual отображает `(0, v) ~ (2π, +v)`, `b = 2`, `ω = 0 (Orientable)`, без упоминания `-v`. | `Test UI-01`, `Test UI-03`, `Test UI-14` |
| **UI-P3** | `src/components/AnalysisConsole.tsx:850-898` (`src/math/holonomy.ts:96-118, 325-336`) | **`CODE_CONFIRMED`** | Вкладка Holonomy использует `holonomy.passesTwoTurnNonOrientability` как единственный зелёный критерий (`restored720` vs янтарный `openQuestion`). Для `n=2` ядро верно считает `seamNormalDot = +1`, `det(H_2π) = +1`, но `passesTwoTurnNonOrientability === false` (подтверждено в `n2.test.ts:352`), из-за чего UI подсветит `n=2` янтарным `OPEN-QUESTION`! Строка 877 хардкодит префикс `+` перед `centerline4Pi.holonomyDeterminant`. | Смешение математического предиката неориентируемости с общим статусом корректности расчёта голономии. | `evaluateCurveHolonomy` возвращает `centerline2Pi.seamNormalDot`, `continuousNormalDot`, `holonomyDeterminant`, `identityRestorationResidual`, `epistemicTag`. | В `topologyUiAdapter.ts` ввести `evaluateHolonomyPresentation(holonomy, spec)`: для `spec.orientable === false` проверять восстановление за `720°` (`det(H_2π)=-1, det(H_4π)=+1`); для `spec.orientable === true` (`n=2`) проверять восстановление за `360°` (`det(H_2π)=+1`, `seamNormalDot ≈ +1`, `residual < 1e-6`, статус `NUMERICALLY_VERIFIED`). Убрать хардкод `+`. | При `n=2` вкладка Holonomy показывает `Orientable 360° Restoration (NUMERICALLY_VERIFIED)`, `det(H_2π) = +1`, без ложного `OPEN-QUESTION`. | `Test UI-04` |
| **UI-P4** | `src/components/ParameterRail.tsx:157-159, 193-221, 343-383, 450-467` | **`CODE_CONFIRMED`** | Ползунок ширины `W` всегда показывает маркеры и кнопки `2R` и `4R` (даже при `n=2`, где `4R` не является бифуркацией, и при `n=3, 5`, где пороги не доказаны); `<select id="param-n">` содержит только `1, 3, 5`; нет селектора `topologyMode` и пресетов `n=2`. | Панель параметров не параметризована по `SurfaceTopologySpec` и области применимости `classifyGeometryState`. | `validateInputs`, `resolveTopologyMode`, `classifyGeometryState`, `SurfaceTopologyMode`. | Добавить явный селектор `topologyMode` с атомарным переключением `(topologyMode, n)`; ограничить `n` допустимыми значениями режима (`4` отключён с пояснением); рендерить критические маркеры из `widthMarkers` (`n=1, tw=0`: `[2R, 4R]`; `n=2`: только `[2R]`; `n≥3` или `n=1, tw≠0`: без доказанных порогов). | Для `n=2` маркер и кнопка `4R` отсутствуют в DOM; присутствует только `2R` (`AXIS_TOUCH`). `n=4` невозможно выбрать. | `Test UI-06`, `Test UI-07`, `Test UI-11` |
| **UI-P5** | `src/components/Navbar.tsx:152-162, 363-375` | **`CODE_CONFIRMED`** | Бейдж `topology-conformance-badge` окрашивает `'CYLINDER_TOPOLOGY'` в янтарный цвет предупреждения и не разделяет комбинаторную склейку (`cylinder`) и геометрический класс (`orientable-annulus`, $K < 0$). Из-за `isExperimentalMode = params.n !== 1 \|\| params.twistOffset !== 0` (`canonicalState.ts:141`) валидный `n=2` получает жёлтый бейдж `Experimental n=2`. | Отсутствие разделения понятий «комбинаторная склейка», «геометрический класс» и «эпистемический статус режима». | `spec.mode`, `spec.combinatorialKind`, `spec.semanticId`, `canonicalState.topologyConformance`, `stats.K_min/K_max`. | Выводить раздельно: 1) **Геометрический класс** (`Möbius Strip (n=1)` / `Orientable Annulus (n=2, K < 0)` / `Experimental Möbius (n=3,5)`); 2) **Комбинаторная склейка** (`Antiperiodic seam` vs `Periodic/Cylinder seam`). Для поддерживаемого `n=2` (`tw=0`) использовать спокойный статус `SUPPORTED_ANNULUS`. | В `Navbar` для `n=2` разделены геометрический класс (`Orientable Annulus`) и комбинаторная склейка (`Periodic seam`), нет аварийного `Experimental` при `tw=0`. | `Test UI-08` |
| **UI-P6** | `src/components/View3D.tsx:464-476, 512-534, 589-611` | **`CODE_CONFIRMED`** | Единый `MeshStandardMaterial({ side: THREE.DoubleSide })` не различает стороны даже на ориентируемом `n=2`; края $v=\pm 1$ не разделены на 1 vs 2 контура; шов не имеет указателей направления склейки; `showNormals` рисует лишь статические штрихи. | 3D-рендер проектировался только под одностороннюю поверхность `n=1`. | `VisualGeometryBundle` (`positions`, `smoothNormals`, `seamEdgePositions`, `bus.getRepresentation('DISCRETE_MESH')`), `SurfaceTopologySpec`. | В `S4.2`: 1) для `spec.orientable === true` добавить режим `Front/Back Contrast` (`FrontSide` + `BackSide`), заблокированный для `mobius`; 2) извлекать граничные петли из `DISCRETE_MESH` (1 цвет для $b=1$, 2 цвета для $b=2$); 3) добавить 3D-шевроны вдоль шва; в `S4.4` — перенос репера. | Для `n=2` визуально различимы стороны Front/Back и два раздельных контура края ($b=2$); для `n=1` Front/Back заблокирован, край единый ($b=1$). | `Test UI-05`, `Test UI-09` |
| **UI-P7** | `src/components/View3D.tsx:629-658`, `AnalysisConsole.tsx:339-342` | **`CODE_CONFIRMED`** | 3D-линия сечения (`sliceCurve`) строится напрямую из аналитической `evaluateMobiusPosition` и не зависит от `visualBundle` и `visualSettings.spatialTestMode`, поэтому при деформациях (`radial_pull`, `shear_twist`, `normal_bend`, `intentional_cut`) отрывается от деформированного меша. | Прямой вызов аналитической параметризации в `useEffect` без ветвления по `spatialTestMode`. | `visualBundle.positions`, `visualBundle.paramCoords`, `params.nu`, `params.nv`, `visualSettings.spatialTestMode`. | При `spatialTestMode === 'canonical'` сохранять аналитическую кривую; при `spatialTestMode !== 'canonical'` сэмплировать 3D-кривую по сетке `visualBundle.positions` (`sliceSampler.ts`), а в `AnalysisConsole` явно маркировать источник профиля. | При активной пространственной деформации 3D-кривая сечения лежит на деформированной поверхности (`maxDeviation < 1e-3`). | `Test UI-10` |

### 3.2. Разделение фундамента (`S4.0-A`) и аудита целостности ядра (`S4.0-B`)

Чтобы полностью исключить противоречие между «заморозкой ядра Stage 3A» и обнаруженными вопросами в `src/math/*`, подготовительный этап разделён на **две независимые ветви**:
- **`S4.0-A — UI Foundation`:** реализуется **строго без изменения математического ядра** (не трогает `src/math/*`, `BASELINE_MANIFEST.json`, `EXTENDED_ARCHITECTURE_MANIFEST.json`). Обеспечивает защитные UI-адаптеры, `EvidenceAdapter`, `paramSanitizer`, `ErrorBoundary` и перевод `runGoldenTests` (`src/App.tsx:213`) из синхронного пути слайдеров в ленивый режим.
- **`S4.0-B — Core Integrity Audit`:** отдельное исследовательское расследование 3 вопросов ядра с проверкой на существующих тестах. Ниже приведена предварительная таблица аудита, составленная по исходному коду и тестам Stage 3A (`src/math/mobius.ts`, `src/math/canonicalState.ts`, `src/math/n2.test.ts`, `src/math/topologyMode.test.ts`, `src/math/verification.ts`, `src/math/topology.test.ts`):

| ID | Проблема в ядре Stage 3A | Реальный ли это дефект? | При каких входах проявляется | Затрагиваемые существующие тесты | Устранимо ли без изменения мат. модели? | Требуется ли отдельный этап правки ядра? |
|---|---|---|---|---|---|---|
| **B1a** | Отсутствие ограничения `twistOffset === 0` и изотропии `(scaleX === scaleY === scaleZ)` в `classifyGeometryState` (`mobius.ts:313-318`) для `n = 2`. | **НЕТ (для классификации вложения/самопересечения — намеренное математически доказанное поведение!).** Положительное диагональное масштабирование — диффеоморфизм $\mathbb{R}^3$, а для `n = 2` при любом $\phi = \text{twistOffset}$ и $W/R < 2$ выполнено $r(u,v) = R + \frac{W}{2}v\cos(u+\phi) > 0$ (строгое вложение), при $W/R = 2$ — касание оси в $(-\phi, -1)$ и $(\pi-\phi, +1)$, при $W/R > 2$ — явные свидетели пересечений. **Оговорка:** дифференциально-геометрические формулы при `twistOffset ≠ 0` или анизотропии не совпадают с изотропным эталоном (`isExperimentalMode = true`). | `n = 2, topologyMode = 'orientable-annulus'`, `twistOffset ≠ 0` и/или `scaleX/Y/Z` неравны. | `src/math/n2.test.ts:187` **прямо утверждает** `classifyGeometryState({ ...above, twistOffset: 0.37 }) === 'SELF_INTERSECTING'`, а `n2.test.ts:231-323` проверяет свидетели E-02B для `phi=0.37, sx=1.7, sy=0.6, sz=2.3`! Запрещать `twistOffset ≠ 0` в `classifyGeometryState` для `n=2` **нельзя** — это сломает `n2.test.ts`! | **Правка ядра НЕ нужна.** В UI (`S4.0-A`) классификация порога `2R` для `n=2` остаётся `ANALYTICALLY_PROVEN` (E-02B), тогда как статус `regimeTier` и дифференциально-геометрических сравнений при `twistOffset ≠ 0` или анизотропии явно помечается оговоркой `EXPERIMENTAL` / `Anisotropic / Phase-shifted`. | **Нет** (закрывается корректной документацией и разделением статусов в `EvidenceAdapter`). |
| **B1b** | Порядок проверки `if (ratio < 2.0) return 'VALID'` **до** `Math.abs(ratio - 2.0) <= CRITICAL_RATIO_TOLERANCE` в `classifyGeometryState` (`mobius.ts:315-316`). | **ДА — реальный дефект асимметрии числового допуска** (в отличие от симметричной ветки `n = 1` на строках `322–323`). | `n = 2, topologyMode = 'orientable-annulus'`, $W/R \in [2 - 10^{-6}, 2)$ (например, `R=2, W=3.999999`): возвращает `'VALID'` вместо `'AXIS_TOUCH'`. | Существующие тесты (`n2.test.ts:178-198` проверяют `1.99, 2, 2.5, 4`) и `GT-01..GT-14` не ломаются. | **Да** — чистая перестановка 2 строк в `mobius.ts:315-316` без изменения математической модели (требует пересчёта `EXTENDED_ARCHITECTURE_MANIFEST.json`). | **Опционально** — вынести в отдельный согласованный патч `Stage 3A.1` по итогам `S4.0-B`; не блокирует `S4.0-A`. |
| **B2** | Вызов `createSurfaceTopologySpec(params.n, params.topologyMode)` **до** `validateInputs(params)` в `buildCanonicalState` (`canonicalState.ts:142-159`) и без проверки нечётного конфликта в `buildSemanticId` (`canonicalState.ts:47-55`). | **ДА — реальный дефект защитной валидации** (бросает неперехваченный `RangeError` вместо структурированного `inputValidation: 'INVALID_DOMAIN'`). | Конфликтные пары `(n, topologyMode)`: `{ n: 2, topologyMode: 'mobius' }`, `{ n: 1, topologyMode: 'orientable-annulus' }`, `{ n: 3, topologyMode: 'orientable-annulus' }`. | `topologyMode.test.ts:113-116` тестирует прямой выброс `RangeError` из `createSurfaceTopologySpec` (сохраняется!); `n2.test.ts:99,103` тестирует только `validateInputs`; ни один тест не вызывал `buildCanonicalState` на конфликтной паре. | **Да** — математическая модель не меняется. В `S4.0-A` UI полностью изолирует ядро через `paramSanitizer` + `ErrorBoundary`; в ядре устраняется переносом `validateInputs` выше вызова `createSurfaceTopologySpec`. | **Рекомендуется** вынести в отдельный согласованный патч `Stage 3A.1` после `S4.0-B`; не блокирует `S4.0-A`. |
| **B3** | Отсутствие поля `topologyMode` в `buildConfigurationId` (`canonicalState.ts:66-79`). | **ДА — реальный дефект инъективности идентификатора** после расширения `MobiusParams` 10-м полем `topologyMode`. | Пары параметров с идентичными 9 числами и разным `topologyMode`, например `{ n: 2, topologyMode: undefined }` (`INVALID_DOMAIN`) vs `{ n: 2, topologyMode: 'orientable-annulus' }` (`OK`) дают одинаковый `configurationId` и `cacheKey`. | `GT-09` (`verification.ts:546-561`) и `topology.test.ts:88-107` проверяют относительную инъективность по 9 параметрам и не захардкодили строковый шаблон, но добавление `mode=` изменит `cacheKey` и `contentDigest` сохранённых паспортов! | **Да** — математическая модель не меняется. В `S4.0-A` полностью закрывается составным ключом UI `uiConfigKey = `${configurationId}|mode=${topologyMode ?? 'implicit'}`` без правки ядра. | **Требует отдельного согласования** (изменение `contentDigest` паспортов) в рамках `Stage 3A.1` после `S4.0-B`; не блокирует `S4.0-A`. |

Дополнительно в **`S4.0-A`** (в `src/App.tsx`, без правки ядра) решаются два UI-интеграционных вопроса:
- **Производительность (`src/App.tsx:212-213`):** синхронный вызов `runGoldenTests(params)` убирается из `useMemo` на изменение параметров и переводится в ленивый запуск (только при открытой вкладке Verification или экспорте Geometry Passport / Journal Entry).
- **Семантика `isExperimentalMode` (`canonicalState.ts:141`):** UI вводит производный `regimeTier` (`CANONICAL_MOBIUS` / `SUPPORTED_ANNULUS` / `EXPERIMENTAL` / `INVALID`), не меняя поле в ядре.

---

## 4. UX-модель переключения топологических режимов (`n=1` vs `n=2`)

### 4.1. Модель управления в `ParameterRail.tsx`

В верхней части панели параметров (до ползунков $R$, $W$ и селектора $n$) размещается явный **селектор топологического режима (`Topology Mode`)**:

| Режим в UI | Значение `params.topologyMode` | Допустимые значения `n` | Значение по умолчанию при переключении | Статус Evidence |
|---|---|---|---|---|
| **Möbius Surface** | `'mobius'` (или `undefined` для `n=1` совместимости с пресетами) | `1` (Canonical), `3` (Experimental), `5` (Experimental) | `n = 1` | `ANALYTICALLY_PROVEN` (`n=1`, `tw=0`, iso) / `EXPERIMENTAL` (`n=3,5`) |
| **Orientable Annulus** | `'orientable-annulus'` (обязательно явно!) | `2` (Supported) | `n = 2` | `ANALYTICALLY_PROVEN` (`n=2`, `tw=0`, iso, E-02B) / `EXPERIMENTAL` (иначе) |
| **Higher Even ($n = 4, 6, \dots$)** | — (отключено) | Заблокировано (`disabled`) | Неприменимо | `NOT_EVALUATED` — tooltip: *«Requires Stage 3B analytical research & core support»* |

### 4.2. Инварианты переходов состояния
- **Атомарность перехода:** выбор `Orientable Annulus` в одном вызове `dispatch` устанавливает `{ topologyMode: 'orientable-annulus', n: 2 }` и при необходимости корректирует `W` только если пользователь нажал на пресет (свободный `W` сохраняется, чтобы исследователь мог наблюдать, как одна и та же точка `(R, W)` меняет классификацию при смене `n=1 → n=2`!).
- **Обратный переход:** выбор `Möbius Surface` атомарно устанавливает `{ topologyMode: 'mobius', n: 1 }`.
- **Защита от неявного `n = 2`:** в селекторе `n` для режима `Möbius Surface` значение `2` отсутствует; при программной подаче `{ n: 2, topologyMode: undefined }` (например, через URL/импорт JSON) UI не «додумывает» `orientable-annulus`, а показывает явный статус `INVALID_INPUT` с кнопкой *«Explicitly enable Orientable Annulus (n=2)»* — в строгом соответствии с контрактом `validateInputs`.
- **Пресеты:** в `ParameterRail` добавляется секция **Annulus Presets (`n = 2`)** (на уровне UI-каталога пресетов, без мутации замороженных `MOBIUS_PRESETS` в `src/math/presets.ts`):
  1. `Annulus Valid` (`R=1.0, W=0.8, n=2, topologyMode='orientable-annulus'`, `VALID`, $W/R=0.8$);
  2. `Annulus Axis Touch` (`R=1.0, W=2.0, n=2, topologyMode='orientable-annulus'`, `AXIS_TOUCH`, $W/R=2.0$);
  3. `Annulus Self-Intersecting` (`R=1.0, W=2.6, n=2, topologyMode='orientable-annulus'`, `SELF_INTERSECTING`, $W/R=2.6$ — демонстрация отличия от `n=1`, где $W/R=2.6$ ещё является `AXIS_CROSSED_EMBEDDED`!).

---

## 5. Визуализация топологических свойств и перенос нормали/репера

### 5.1. Матрица визуального кодирования топологии

| Свойство | Источник истины | Визуализация для `mobius` (`n=1`) | Визуализация для `orientable-annulus` (`n=2`) |
|---|---|---|---|
| **Ориентируемость ($\omega$)** | `spec.orientable`, `topologySignature.omega` (`1` = неориентируемая, `0` = ориентируемая) | Переключатель `Front / Back Contrast` **заблокирован** (единая поверхность, `DoubleSide`), tooltip объясняет невозможность глобальной двухцветной ориентации (`spec.orientable = false`, $\omega = 1$). | Доступен режим `Front / Back Contrast`: рендеринг парой материалов (`THREE.FrontSide` + `THREE.BackSide` с контрастным тональным смещением/tint), подтверждающий глобальную двухсторонность (`spec.orientable = true`, $\omega = 0$). |
| **Компоненты края ($b$)** | `spec.boundaryComponents`, граничные рёбра из `DISCRETE_MESH` | `b = 1`: единая непрерывная замкнутая кривая одного цвета (например, `#38bdf8` cyan) в 3D и на обоих горизонтальных ребрах $v=\pm 1$ в 2D. | `b = 2`: два топологически несвязных контура двух контрастных цветов — `Boundary +1` (`#38bdf8` cyan) и `Boundary -1` (`#f97316` orange) — синхронно в 3D и 2D! |
| **Направление склейки шва** | `spec.vGlueJacobianSign`, `spec.mapV` | В 2D: встречные стрелки на $u=0$ (вверх) и $u=2\pi$ (вниз), подпись $(0,v)\sim(2\pi,-v)$, двойник в `mapV(v) = -v`. В 3D: парные направленные шевроны по обе стороны шва смотрят в **противоположные** стороны по $v$. | В 2D: сонаправленные стрелки на $u=0$ и $u=2\pi$ (обе вверх), подпись $(0,v)\sim(2\pi,+v)$, двойник в `mapV(v) = +v`. В 3D: парные шевроны вдоль шва смотрят в **одну** сторону по $v$. |
| **Комбинаторная vs Геометрическая природа** | `spec.combinatorialKind` + `spec.mode` + `stats.K_min, K_max` | Комбинаторно: `mobius`; геометрически: `Canonical Möbius Strip` ($K < 0$). | Комбинаторно: `cylinder` (периодическая склейка); геометрически: `Twisted Orientable Annulus` ($K < 0$ в отличие от плоского цилиндра с $K \equiv 0$). В UI эти два понятия разделены в разные поля. |

**Извлечение граничных петель без правки `visualGeometry.ts`:**  
Вспомогательный UI-адаптер `src/utils/boundaryOverlay.ts` (P0) получает `bundle.bus.getRepresentation('DISCRETE_MESH')` (или индексацию регулярной сетки `(nu, nv)` из `bundle.positions` / `bundle.paramCoords`), выделяет рёбра при $v = -1$ (`iv = 0`) и $v = +1$ (`iv = nv`), и при `spec.boundaryComponents === 1` объединяет их в один буфер с единым цветом, а при `spec.boundaryComponents === 2` возвращает два раздельных буфера (`boundaryPositive`, `boundaryNegative`). Это автоматически сохраняет синхронизацию с любой пространственной деформацией `spatialTestMode`!

### 5.2. Архитектура интерактивного выбора точки и анимации переноса нормали/репера (P1, только проектирование)

**Назначение:** наглядно продемонстрировать ключевое топологическое различие между `n=1` (вектор нормали $N$ переворачивается после обхода на $2\pi$ и восстанавливается лишь на $4\pi$) и `n=2` (нормаль $N$ восстанавливается уже после обхода на $2\pi$).

1. **Выбор начальной точки $(u_0, v_0)$:**
   - Пользователь кликает по поверхности в `View3D` (используя существующий raycasting по `faceUVs` / `faceCentersR3`) либо в `ParameterSpace2D`.
   - По умолчанию предлагается быстрый пресет $v_0 = 0$ (средняя линия — **точно соответствует** расчёту в `src/math/holonomy.ts`), а также произвольное $v_0 \in [-0.95, +0.95]$ (офф-центральная замкнутая траектория: для `mobius` при $v_0 \neq 0$ траектория замыкается за период $4\pi$, проходя через $(u_0, -v_0)$ на $2\pi$!).
2. **Построение траектории и непрерывный перенос репера:**
   - Задаётся параметр хода $\theta \in [0, L]$, где $L = 2\pi$ (один оборот) или $L = 4\pi$ (двойной оборот).
   - Для равномерной сетки $\theta_k = k \Delta\theta$ ($M = 256$ шагов на $2\pi$):
     - Координаты точки: $u_k = (u_0 + \theta_k) \bmod 2\pi$; при пересечении шва $u = 2\pi$ координата $v$ трансформируется через `spec.mapV(v)` (что автоматически даёт $v \to -v$ для `mobius` и $v \to +v$ для `orientable-annulus`).
     - Базисный репер $(T_k, B_k, N_k)$ в точке: касательный вектор вдоль кривой $T_k = \hat{\mathbf{r}}_\theta$, локальная нормаль $\tilde{N}_k = \widehat{\mathbf{r}_u \times \mathbf{r}_v}$.
     - **Непрерывная ориентация знака (Parallel / Continuous Normal Sign Propagation):** на шаге $k \ge 1$ выбирается $N_k = \mathrm{sign}(\langle \tilde{N}_k, N_{k-1} \rangle)\cdot \tilde{N}_k$ (строго идентично алгоритму `evaluateCurveHolonomy` в `src/math/holonomy.ts`, гарантируя непрерывность без искусственного скачка на шве), бинормаль $B_k = N_k \times T_k$.
3. **Визуальные элементы в `View3D` и `ParameterSpace2D`:**
   - В 3D: анимированная триада стрелок $(T, B, N)$ (или выделенная толстая стрелка нормали $N$ + «призрачная» копия начальной нормали $N(0)$ в точке старта для мгновенного сравнения угла $\angle(N(0), N(\theta))$), след траектории, HUD-индикатор: $\theta$, $\langle N(0), N(\theta) \rangle$, число пересечений шва, итоговый вердикт (`Reversed at 2π / Restored at 4π` vs `Restored at 2π`).
   - В 2D: движущаяся точка $(u(\theta), v(\theta))$ с визуальным «телепортом» через шов в `mapV(v)` и синхронным поворотом индикатора нормали.
4. **Ограничения и эпистемический статус:**
   - При $v_0 = 0$ и `spatialTestMode === 'canonical'` перенос согласован с `src/math/holonomy.ts` и имеет статус **`NUMERICALLY_VERIFIED`**.
   - При $v_0 \neq 0$ (вне центральной кривой) или при активной деформации сетки — статус **`HEURISTIC`** (с явным предупреждением при приближении к точкам вырождения якобиана $J < 10^{-3}$ или к осевому самопересечению при $W/R \ge 2$).
   - **Обязательное ограничение:** если на траектории возникает вырождение $J = \|\mathbf{r}_u \times \mathbf{r}_v\| < 10^{-5}$ (особая точка / пинч), перенос останавливается и помечается `SINGULAR_FRAME_UNDEFINED`, без произвольного «переворота» нормали.
5. **Проверяемость (Test Hooks):** чистая функция `computeTransportFrames(params, spec, startUV, turns, steps)` выносится в отдельный тестируемый модуль без зависимости от Three.js и проверяется unit-тестами (`n=1, v0=0`: dot at $2\pi \approx -1$, dot at $4\pi \approx +1$; `n=2, v0=0`: dot at $2\pi \approx +1$).

---

## 6. Разделение источников геометрических данных и дизайн тепловых карт

**Архитектурное правило Stage 4:** геометрическая кривизна ($K$, $H$), численная регулярность ($J$) и обнаружение самопересечений — это **четыре независимых вычислительных результата** с разными алгоритмами, моделями погрешностей и потолками доказательности. Запрещено объединять их в один общий слой данных или переносить статус доказанности одного источника на другой.

### 6.1. Паспорта четырёх независимых источников геометрических данных

#### 1) Gaussian Curvature ($K$)
- **Вычислительный источник:**
  - Аналитический канал (`ANALYTICAL`): `computeLocalMetrics` / `evaluateMobiusDerivatives` (`src/math/mobius.ts`) через точные 1-ю и 2-ю фундаментальные формы $K = \frac{eg - f^2}{EG - F^2}$.
  - Дискретный канал (`SPATIAL_R3`): `discrete_gaussian` из `VisualGeometryBundle` (`src/mmgv/visualGeometry.ts` / `src/math/crossVerification.ts`, угловой дефект по вершинам сетки `DISCRETE_MESH`).
- **Метод и шкала:** нуль-центрированная diverging-шкала (`RdBu_r`, белый якорь строго на $K = 0$); опциональный дифференциальный слой $|K_{\text{disc}} - K_{\text{analyt}}|$ (sequential).
- **Погрешность:** аналитическое вычисление — машинная точность IEEE-754 ($\sim 10^{-14}$ вне сингулярностей $J \to 0$); дискретная оценка — $O(h^2)$ по шагу сетки (контролируется `GT-13`, $L_2(K) \sim 10^{-4}$). При `spatialTestMode !== 'canonical'` аналитический $K$ **не отражает** деформированную геометрию — активен только дискретный канал!
- **Допустимый `EvidenceStatus`:** формула и центролиния $K(u,0)$ (`GT-06`) — `ANALYTICALLY_PROVEN`; численная оценка в вершинах и дискретный $K$ — потолок `NUMERICALLY_VERIFIED`.

#### 2) Mean Curvature ($H$ и $|H|$)
- **Вычислительный источник:**
  - Аналитический канал (`ANALYTICAL`): `computeLocalMetrics` (`src/math/mobius.ts`), $H = \frac{eG - 2fF + gE}{2(EG - F^2)}$, и производная величина $|H|$ в `heatmapEvaluator.ts`.
  - Дискретный канал (`SPATIAL_R3`): `discrete_mean` из `VisualGeometryBundle` (котангенсный оператор Лапласа-Бельтрами по `DISCRETE_MESH`).
- **Метод и шкала:** `Signed H` (diverging с белым якорем на `0`) **только с обязательным предупреждением о локальной карте при `spec.orientable === false` (`mobius`)**; `Magnitude |H|` (sequential `Viridis`/`Cividis`, ориентационно-инвариантный режим по умолчанию для `mobius`).
- **Погрешность:** аналитический — IEEE-754 ($\sim 10^{-14}$ при $J > 10^{-5}$); дискретный — $O(h^2)$ (`GT-13`). При `spec.orientable === false` знак $H$ меняет знак при переходе через шов $u = 2\pi$ и **не является** глобальным инвариантом поверхности!
- **Допустимый `EvidenceStatus`:** центролиния $H(u,0)$ на канонической `n=1` (`GT-06`) — `ANALYTICALLY_PROVEN`; поле $H$/$|H|$ в узлах сетки и дискретный $H$ — потолок `NUMERICALLY_VERIFIED` (для знакового $H$ на `mobius` — с обязательным caveat о локальной ориентации).

#### 3) Regularity / Local Jacobian ($J = \|\mathbf{r}_u \times \mathbf{r}_v\| = \sqrt{EG - F^2}$)
- **Вычислительный источник:** read-only UI-адаптер `src/utils/heatmapEvaluator.ts` поверх `computeLocalMetrics` (`src/math/mobius.ts`, метрика 1-й фундаментальной формы $J = \sqrt{EG - F^2}$); в Stage 3A отсутствует как отдельный `VisualColorMode` и добавляется на уровне Stage 4 (`S4.5`) без модификации `visualGeometry.ts`.
- **Метод и шкала:** sequential-шкала с жёсткой подсветкой околосингулярной зоны $J < \varepsilon_{\text{reg}}$ и отдельным сигнальным цветом `#ec4899` (magenta) для $J = 0$ / `NaN`.
- **Погрешность:** на сетке вычисляется поточечно в узлах $(u_i, v_j)$; узкая локальная сингулярность между узлами грубой сетки может быть сглажена, поэтому отображается `J_min` с указанием разрешения `(nu, nv)` и масштабно-инвариантного порога регулярности (`GT-02`).
- **Допустимый `EvidenceStatus`:** поточечная проверка в узлах — потолок `NUMERICALLY_VERIFIED`; утверждение о глобальной регулярности на всей области по дискретной выборке не повышается выше `NUMERICALLY_VERIFIED` (при `spatialTestMode !== 'canonical'` — `HEURISTIC` по площадям треугольников `area_ratio`).

#### 4) Self-Intersection Detection (Строгое разделение двух источников!)
Обнаружение самопересечений **никогда не смешивается** с кривизной или регулярностью и состоит из двух строго разграниченных подсистем:

| Подсистема самопересечений | Вычислительный источник | Метод | Погрешность и ограничения | Потолок `EvidenceStatus` |
|---|---|---|---|---|
| **4A. Аналитическая классификация режима и критические локусы** | `classifyGeometryState` (`src/math/mobius.ts`), аналитические уравнения оси $r(u,v) = 0$ (R2.1 / E-02B) | Замкнутые теоремы: для `n=1, tw=0` пороги `2R, 4R`; для `n=2` (при `mode='orientable-annulus'`) порог `2R` (включая E-02B осевые/горизонтальные свидетели для произвольных `tw` и $s_{x,y,z}>0$). | Не применяется к `n ≥ 3`, `n = 1` с `tw ≠ 0`, и не видит произвольных пространственных деформаций (`spatialTestMode !== 'canonical'`). Граничная асимметрия `[2-1e-6, 2)` в `mobius.ts:315` отражена в `S4.0-B` (`B1b`). | **`ANALYTICALLY_PROVEN`** (только в доказанном каноническом домене R2.1 / E-02B при `spatialTestMode === 'canonical'`); вне его — **`EXPERIMENTAL`** или **`NOT_EVALUATED`**. |
| **4B. Дискретный 3D-поиск пересечений сетки (BVH Overlay, `S4.5`)** | `src/workers/sweepWorker.ts` поверх `DISCRETE_MESH` (`bundle.positions` + индексы треугольников) | Пространственный BVH + тест пересечения пар топологически несмежных треугольников в Web Worker. | Зависит от разрешения сетки `(nu, nv)`, пропускает касания меньше шага сетки, подвержен ложным срабатываниям у вырожденных треугольников. **Никогда не переопределяет `classifyGeometryState`!** | Строго **`HEURISTIC`** (повышение до `NUMERICALLY_VERIFIED` / `ANALYTICALLY_PROVEN` запрещено до реализации сертифицированного `GRVL-CS-04`). |

### 6.2. Инвентаризация существующих 12 режимов MMGV и разделение CPU / GPU

Существующие 12 `VisualColorMode` в `src/mmgv/visualGeometry.ts` (`ANALYTICAL`: `gaussian`, `mean`, `u_param`, `v_param`; `MATERIAL`: `edge_strain`, `green_lagrange`, `area_ratio`, `shear_strain`; `SPATIAL_R3`: `discrete_gaussian`, `discrete_mean`, `normal_deviation`, `dihedral_angle`) сохраняются без изменений и дополняются в `S4.5` новыми read-only режимами (`mean_magnitude`, `jacobian_regularity`, `gaussian_discretization_error`) и раздельными оверлеями (критические локусы 4A и эвристический BVH-контур 4B).

- **CPU / Web Worker:** вычисляет физические скалярные массивы (`Float32Array`), квантили `[p02, p50, p98]`, `min/max`, флаг `NaN / Infinity` и `EvidenceStatus`.
- **GPU (Three.js):** выполняет отображение скаляра в цвет обновлением `BufferAttribute('color')` (`needsUpdate = true`) или 1D LUT-текстуры без пересоздания `BufferGeometry`.
- **Защита научной достоверности палитры:** запрет `jet`/`rainbow`; фиксированный белый центр `0.0` в `RdBu_r` для diverging; сигнальный `#ec4899` (magenta) для `NaN` / $J = 0$; автоматический баннер локального знака для `Signed H` на `mobius`.

---

## 7. Интерактивная карта пространства параметров (Parameter Space State Map)

### 7.1. Строгое разделение топологических фазовых диаграмм

Карта пространства параметров (основная плоскость $X = W/R \in [0.1, 5.0]$, $Y = R \in [0.5, 3.0]$ с возможностью переключения осей на $(W, R)$ или срез по `twistOffset` / `scaleX`) **категорически запрещает** смешивать диаграммы `n = 1` и `n = 2`:

#### Режим A: `topologyMode = 'mobius'`, `n = 1`, `twistOffset = 0`, изотропный масштаб (`ANALYTICALLY_PROVEN`, R2.1)
5 строго определённых состояний:
1. $0 < W/R < 2$: **`VALID`** (зелёный) — гладкое вложение без контакта с осью;
2. $W/R = 2$: **`AXIS_TOUCH`** (голубая граница, линия $W = 2R$) — касание оси симметрии $Z$;
3. $2 < W/R < 4$: **`AXIS_CROSSED_EMBEDDED`** (синий) — поверхность пересекает ось $Z$, оставаясь вложенной;
4. $W/R = 4$: **`SELF_CONTACT`** (оранжевая граница, линия $W = 4R$) — критическое самокасание;
5. $W/R > 4$: **`SELF_INTERSECTING`** (красный) — область самопересечений.

#### Режим B: `topologyMode = 'orientable-annulus'`, `n = 2` (`ANALYTICALLY_PROVEN`, E-02B)
3 строго определённых состояния (**линия $W/R = 4$ полностью отсутствует!**):
1. $0 < W/R < 2$: **`VALID`** (зелёный) — гладкое вложение аннулюса;
2. $W/R = 2$: **`AXIS_TOUCH`** (голубая граница, линия $W = 2R$) — критическое касание оси $Z$;
3. $W/R > 2$: **`SELF_INTERSECTING`** (красный) — немедленное осевое и горизонтальное самопересечение (звёздообразная структура E-02B); состояния `AXIS_CROSSED_EMBEDDED` и `SELF_CONTACT` в этом режиме топологически не существуют.
- *Примечание по `twistOffset ≠ 0` и положительным `(scaleX, scaleY, scaleZ)` для `n=2`:* порог классификации вложения $W/R = 2$ инвариантен относительно `twistOffset` и положительного диагонального масштабирования (подтверждено в `n2.test.ts:187, 231-323`), но при `twistOffset ≠ 0` или анизотропии карта явно отображает баннер `Phase-shifted / Anisotropic Slice` и маркирует дифференциально-геометрические подложки (если они отличаются от изотропного эталона) как `NUMERICALLY_VERIFIED` / `EXPERIMENTAL`, не перенося изотропные эталонные формулы кривизны автоматически.

#### Режим C: `n ∈ {3, 5}` или `n = 1` с `twistOffset ≠ 0` (`EXPERIMENTAL` / `NOT_EVALUATED`)
- Вся область карты покрывается диагональной полупрозрачной штриховкой с явным заголовком **`EXPERIMENTAL — Analytical Phase Boundaries Not Proven`**.
- Запрещено рисовать сплошные критические линии `2R` / `4R` как доказанные границы.
- При попытке выбрать `n = 4` карта показывает пустое состояние **`NOT_EVALUATED`** с пояснением статуса Stage 3B.

### 7.2. Интерактивные сценарии карты
1. **Сканирование сетки (Grid Scan):** в Web Worker выполняется прогон по сетке (например, $64 \times 32$ точек), вызывая read-only `classifyGeometryState` и опционально быстрые инварианты ($K_{\min}, K_{\max}$, площадь, минимальный якобиан $J_{\min}$ для подложки Heatmap в пространстве параметров).
2. **Инспекция точки (Hover / Click):** отображение координат $(R, W, W/R)$, состояния классификации, `EvidenceStatus` и ключевых метрик.
3. **Открытие в 3D:** кнопка *«Open in 3D Stand»* (или двойной клик) применяет выбранную точку к активной 3D-сцене с сохранением корректного `topologyMode`.
4. **Сравнение соседних точек:** выделение пары точек $P_1, P_2$ (например, по разные стороны границы $W/R = 2$ или при одинаковых $(R, W)$ для `n=1` vs `n=2`) с расчётом дельты $(\Delta\text{State}, \Delta\text{Area}, \Delta K_{\min}, \Delta J_{\min})$ и возможностью открыть пару в **Configuration Comparison Mode**.
5. **Сохранение результатов:** экспорт среза карты (JSON / PNG) или запись выбранной точки/скана в **Research Journal**.

---

## 8. Режим сравнения конфигураций (Configuration Comparison Mode: A vs B)

### 8.1. Сценарии использования
Базовый исследовательский сценарий — сопоставление **Конфигурации A (`n = 1`, `mobius`)** и **Конфигурации B (`n = 2`, `orientable-annulus`)** при одинаковых $(R, W)$ (например, $R = 1.0, W = 2.6$, где A является `AXIS_CROSSED_EMBEDDED`, а B — `SELF_INTERSECTING`), либо сравнение двух конфигураций одного топологического режима до/после изменения параметров.

### 8.2. Архитектура рендеринга и синхронизации
- **Один WebGL-контекст с `setScissor` / `setViewport` (рекомендуемо):** браузеры ограничивают число активных WebGL-контекстов (обычно 8–16, а пересоздание контекста дорого). Вместо монтирования двух независимых `THREE.WebGLRenderer` компонент `CompareView3D` использует **единый `WebGLRenderer`** и две независимые `THREE.Scene` (`sceneA`, `sceneB`) с разделением холста на левую и правую половины (или split-slider) через `renderer.setScissorTest(true)`.
- **Синхронизация камеры:** переключатель `Link Cameras` (включён по умолчанию) синхронизирует `camera.position`, `camera.quaternion` и `controls.target` между A и B с нулевым лагом; при выключении пользователь может вращать и масштабировать A и B независимо.
- **Независимое редактирование параметров:** компактная верхняя/боковая панель позволяет изменять `topologyMode`, `n`, `R`, `W`, `twistOffset` и режим Heatmap отдельно для A и B, а также имеет кнопку `Sync R, W (A → B)` для контролируемых сравнительных экспериментов.

### 8.3. Корректное сопоставление разнородных топологий
Таблица сравнения строго разделяет метрики на две секции, чтобы не создавать бессмысленных числовых разностей для несовместимых структур:

| Секция | Сравниваемые величины | Правило отображения разности $\Delta$ |
|---|---|---|
| **Топологические инварианты** | `topologyMode`, `n`, `b` (число краёв), `ω` (ориентируемость), склейка шва, `χ`, `β₁`, `holonomy det(H_2π)` | Сравниваются **категориально** (`MATCH` / `TOPOLOGICALLY DISTINCT`); вычитание (например, `b_B - b_A`) не трактуется как «ошибка» — при различии `topologyMode` выводится баннер *«Cross-Topology Comparison: topological invariants differ by design»*. |
| **Геометрические и классификационные метрики** | `classification`, $W/R$, `Area`, $K_{\min}, K_{\max}$, $\int K\,dA$, $\|H\|_{\max}$, `seamResidual`, `EvidenceStatus` | Отображаются значения A, значения B, абсолютная/относительная дельта ($\Delta$, `%`) и индивидуальный `EvidenceStatus` каждой стороны. |

---

## 9. Программная архитектура, управление состоянием и производительность

### 9.1. Модульная структура на существующем стеке

Все новые модули Stage 4 располагаются в существующем дереве `src/` без изменения стека (React 19, Vite 8, Three.js 0.187, Tailwind v4, TypeScript 7):

```
src/
├── math/                  # FROZEN Stage 3A Core (НЕ изменяется в Stage 4 P0/P1)
├── mmgv/                  # FROZEN Stage 3A MMGV (read-only потребление)
├── utils/
│   ├── topologyUiAdapter.ts     # [P0] Единый источник правды для UI поверх SurfaceTopologySpec
│   ├── evidenceAdapter.ts       # [P0] Маппинг EpistemicTag -> 5-уровневый EvidenceStatus + guards
│   ├── paramSanitizer.ts        # [P0] Атомарные переходы (mode, n) + санитизация localStorage
│   ├── boundaryOverlay.ts       # [P0] Извлечение 1 или 2 граничных петель из VisualGeometryBundle
│   ├── sliceSampler.ts          # [P0] Привязка 3D-кривой сечения к деформированной сетке
│   ├── frameTransport.ts        # [P1] Чистая математика замкнутого переноса нормали/репера
│   ├── heatmapEvaluator.ts      # [P1] Jacobian J, |H|, дельта дискретизации, LUT-квантили
│   └── journalStorage.ts        # [P2] Схема и экспорт Research Journal / Experiment
├── workers/
│   └── sweepWorker.ts           # [P1] Web Worker для Parameter Space Sweep и эвристического BVH
├── state/
│   └── standReducer.ts          # [P0/P1] Централизованный useReducer (active, compare, journal, UI)
└── components/
    ├── ErrorBoundary.tsx        # [P0] Защита от непредвиденных ошибок рендера/ядра
    ├── EvidenceBadge.tsx        # [P0] Единый компонент отображения EvidenceStatus + tooltip
    ├── ParameterSpace2D.tsx     # [P0] Топологически корректный 2D-вид (UI-P1)
    ├── AnalysisConsole.tsx      # [P0] Исправленные Seam, Holonomy, Reference Compare (UI-P2, UI-P3)
    ├── ParameterRail.tsx        # [P0] Режим topologyMode, динамические маркеры 2R/4R (UI-P4)
    ├── Navbar.tsx               # [P0] Разделение комбинаторной и геометрической топологии (UI-P5)
    ├── View3D.tsx               # [P0/P1] Front/Back, b=1/b=2, шевроны шва, sync slice (UI-P6, UI-P7)
    ├── ParameterSpaceStateMap.tsx # [P1] Интерактивная фазовая карта (R, W/R)
    ├── CompareView3D.tsx        # [P1] Dual-scene scissor-рендер A vs B
    └── ResearchJournalPanel.tsx # [P2] Панель экспериментов и журнала
```

### 9.2. Единый источник правды: интерфейс `TopologyUiViewModel`

Компоненты никогда не вызывают `createSurfaceTopologySpec` напрямую и не пишут `params.n % 2`. Вся производная топологическая и эпистемическая информация вычисляется **один раз** на изменение `params` функцией `buildTopologyUiViewModel(params, canonicalState)`:

```ts
export type EvidenceStatus =
  | 'ANALYTICALLY_PROVEN'
  | 'NUMERICALLY_VERIFIED'
  | 'HEURISTIC'
  | 'EXPERIMENTAL'
  | 'NOT_EVALUATED';

export type RegimeTier = 'CANONICAL_MOBIUS' | 'SUPPORTED_ANNULUS' | 'EXPERIMENTAL' | 'INVALID';

export interface WidthCriticalMarker {
  id: '2R' | '4R';
  ratio: number;
  widthValue: number;
  targetState: 'AXIS_TOUCH' | 'SELF_CONTACT';
  evidence: EvidenceStatus;
  labelKey: string;
}

export interface TopologyUiViewModel {
  spec: SurfaceTopologySpec | null;
  regimeTier: RegimeTier;
  uiConfigKey: string; // `${configurationId}|mode=${params.topologyMode ?? 'implicit'}`
  seamGluingFormula: '(0, v) ~ (2π, -v)' | '(0, v) ~ (2π, +v)' | 'N/A';
  combinatorialLabel: 'Antiperiodic Möbius Seam' | 'Periodic Cylinder Seam' | 'Invalid';
  geometricClassLabel: string; // e.g., 'Orientable Twisted Annulus (K < 0)'
  canDistinguishFrontBack: boolean; // строго === Boolean(spec?.orientable)
  boundaryLoopCount: 1 | 2 | 0;
  widthMarkers: WidthCriticalMarker[];
  classificationEvidence: EvidenceStatus;
  classificationCaveat: string | null; // предупреждение для n=2 + twistOffset/anisotropy!
  holonomyVerdict: {
    status: 'PASS_NON_ORIENTABLE_720' | 'PASS_ORIENTABLE_360' | 'OPEN_QUESTION' | 'NOT_EVALUATED';
    evidence: EvidenceStatus;
    expectedDet2Pi: 1 | -1 | null;
  };
}
```

### 9.3. Производительность, кэширование и большие сетки
1. **Разделение вычисления и рендеринга:**
   - Изменение `visualSettings` (палитра, прозрачность, включение рёбер/нормалей/границ) **не вызывает** пересчёт `buildCanonicalState(params)` — раздельные `useMemo` для математического состояния (`[params]`) и визуальной упаковки (`[params, visualSettings.spatialTestMode, visualSettings.colorMode]`).
   - Внутри Three.js обновление цветовой карты (`colorMode` или диапазон шкалы) обновляет существующий `Float32Array` атрибута `color` с `needsUpdate = true` без пересоздания `BufferGeometry` и без утечек видеопамяти (обязательный `geometry.dispose()` / `material.dispose()` при размонтировании и изменении `(nu, nv)`).
2. **Ленивый расчёт `runGoldenTests`:** исключается из критического пути слайдеров (`App.tsx:213`), запускается по требованию при открытии вкладки Verification или экспорте отчёта.
3. **LRU-кэш (до 32 конфигураций):** кэширует `MobiusCanonicalState` и скалярные поля по составному ключу `uiConfigKey` (учитывающему `topologyMode`!). Это делает мгновенным переключение между сохранёнными пресетами, точками Parameter Space и режимом A/B.
4. **Web Worker для тяжёлых операций (P1):**
   - `ParameterSpaceStateMap` сканирует сетки $64 \times 32$ / $128 \times 64$ в `src/workers/sweepWorker.ts` с поддержкой отмены (`AbortController` / `requestId`) и прогресс-бара, сохраняя 60 FPS в основном потоке.
   - При перетаскивании ползунков на плотных сетках (`nu * nv > 16000`) используется режим адаптивного предпросмотра (`previewResolution = min(nu, 96) × min(nv, 24)`) во время `pointerdown`, с автоматическим пересчётом полного разрешения при `pointerup` (debounce 120 мс).
5. **Экспорт:** детерминированный экспорт JSON (параметры + `topologyMode` + `canonicalState` + `EvidenceStatus` + `uiConfigKey`), CSV (профили сечений и сканы пространства параметров), PNG (снимок `View3D` / `CompareView3D` с встроенным штампом параметров) и Markdown (краткий исследовательский отчёт).

---

## 10. Граница применимости Stage 4 относительно `S4.0-B` и будущих этапов

| Класс задач | Решается поверх замороженного Stage 3A (`S4.0-A`, `S4.1`–`S4.9`) | Требует аудита `S4.0-B` / отдельного согласования ядра или мат. исследования |
|---|---|---|
| `S4.0-A` (UI Foundation) + исправление 7 UI-дефектов (`S4.1`–`S4.2`), автотесты (`S4.3`), Frame Transport (`S4.4`), раздельные Heatmaps (`S4.5`), State Map (`S4.6`), Compare A/B (`S4.7`), Journal & AI Guard (`S4.8`–`S4.9`) | **Да (100% без модификации `src/math/*`)** | Нет |
| Аудит и потенциальное исправление `B1b` (асимметрия `ratio < 2.0` в `mobius.ts:315`), `B2` (порядок `validateInputs` в `canonicalState.ts:142`), `B3` (`topologyMode` в `buildConfigurationId`) | В `S4.0-A` полностью изолировано защитным слоем UI (`paramSanitizer` + `ErrorBoundary` + `uiConfigKey`) | **`S4.0-B` (Core Integrity Audit)** $\to$ при одобрении отдельный патч **`Stage 3A.1`** |
| Сертифицированный детектор 3D-самопересечений (`GRVL-CS-04`) | В Stage 4 только как отдельный `HEURISTIC` BVH-оверлей | **Отдельная вычислительная задача ядра** |
| Включение `n = 4` и чётных $n \ge 4$, аналитические границы для `n = 3, 5` и `n = 1, twistOffset ≠ 0` | Заблокировано (`NOT_EVALUATED`) / помечено `EXPERIMENTAL` | **Stage 3B / отдельное математическое исследование** |
| Независимый внешний верификационный движок (`GRVL-PI-03`) | Не входит в Stage 4 | **Этап M2** |
