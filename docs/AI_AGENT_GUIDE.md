# Руководство для ИИ-агентов (`docs/AI_AGENT_GUIDE.md`)

**Назначение документа:** позволить новому ИИ-агенту или внешнему исследователю начать корректную, воспроизводимую работу с репозиторием **Möbius Geometry Stand (MMG)** без знания предыдущей истории переписки.

- **Версия приложения (`package.json`):** `2.4.0-r2.1`
- **Текущий этап:** `Stage 3A — n=2 Computational Core` + `Documentation Update & Stand Capability Review`
- **Двойной контроль целостности:**
  - Исторический замороженный baseline `R2.1` (28 файлов в коммите `40499de4934811c47b5932f0359c73accb1dc2ad`, SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`): `npm run verify:baseline`
  - Расширенная архитектура `Stage 1–3A` (27 файлов в рабочем дереве, SHA-256 `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`): `npm run verify:extended`
- **Связанные спецификации для ИИ-агентов:** [`docs/architecture/AI_RESEARCH_INTERFACE.md`](architecture/AI_RESEARCH_INTERFACE.md), [`docs/research/knowledge-base/AI_RESEARCH_KNOWLEDGE_PROTOCOL.md`](research/knowledge-base/AI_RESEARCH_KNOWLEDGE_PROTOCOL.md), [`docs/PROJECT_STATUS.md`](PROJECT_STATUS.md).

---

## 1. Что представляет собой стенд

**Möbius Geometry Stand (MMG)** — интерактивная вычислительная и верификационная лаборатория для исследования дифференциальной геометрии, топологии фактор-поверхностей, численного интегрирования, дискретной геометрии, материальных деформаций и разрезания на примере обобщённой параметрической полосы (лента Мёбиуса при нечётных $n$, ориентируемый аннулюс при $n = 2$ в вычислительном ядре Stage 3A, контрольный цилиндр при $n = 0$).

Стенд спроектирован так, чтобы **все математические вычисления, тесты, валидация GRVL и эксперименты запускались в headless-режиме** (Node.js / `tsx`) без запуска браузера. При этом MMG **не является** универсальной CAS-системой или автоматическим доказателем теорем: все области применимости, допуски, ограничения, статус Stage 3B ($n=4$ — не реализован) / Stage 4 (UI для $n=2$ — не реализован) и `PENDING`-проверки фиксируются явно.

---

## 2. Как устроена лаборатория

В основе лежит принцип **`ONE GEOMETRY — ONE CANONICAL GEOMETRY STATE — MANY REPRESENTATIONS`** с явной топологической спецификацией `TopologySpec` (`src/math/topologyMode.ts`):

| Каталог | Назначение | Режим доступа для агента |
|---|---|---|
| `src/math/` (18 файлов) | `TopologySpec` (`topologyMode.ts`), каноническая модель R2.1 + `n=2` `orientable-annulus`, производные, кривизны, квадратуры GL/Simpson, фактор-топология, голономия $2\pi/4\pi$, дискретная геометрия, обратная проекция, `canonicalState`, 14 Golden Tests, 6 тестовых файлов (`topologyMode.test.ts`, `n2.test.ts`, др.) | **ЗАЩИЩЕНО МАНИФЕСТОМ** (`EXTENDED_ARCHITECTURE_MANIFEST.json`, без прямых правок без решения владельца) |
| `src/developable/` (8 файлов) | Развёртываемые полосы (пресеты D1–D6), интегратор репера, проверка развёртываемости | **ЗАМОРОЖЕНО** (`BASELINE_MANIFEST.json`, только чтение) |
| `src/cutting/` (5 файлов) | Topology-aware материальная идентичность (`MaterialAddress`), симплициальные карты, склейка шва, сценарии Stage C1.1 (`testC1.ts`) | **ЗАЩИЩЕНО МАНИФЕСТОМ** (`EXTENDED_ARCHITECTURE_MANIFEST.json`) |
| `src/grvl/` (10 файлов) | Слой валидации результатов **GRVL v0.1.1** (5 групп, 17 проверок), Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`), эксперимент E-01 (`experiments/`) | Активный исследовательский слой (`grvl.test.ts` защищён манифестом) |
| `src/mmgv/` (12 файлов) | Шина представлений `GeometryRepresentationBus`, разделение материальных и пространственных метрик, topology-aware аудит шва `MobiusSeam`, визуальный бандл | Слой связывания представлений (4 ключевых модуля защищены манифестом) |
| `src/components/` (9 файлов) | React + Three.js UI (`Navbar`, `ParameterRail`, `View3D`, `ParameterSpace2D`, `AnalysisConsole`, `ElementInspectorPanel`, `VerificationPanel`, модальные окна) | Интерфейсный слой (**Stage 4 не начат**: UI ещё не адаптирован под `n=2` и `topologyMode`) |
| `src/locales/` (7 файлов), `src/utils/` (4 файла) | Локализация `RU / EN / UK`, утилиты сравнения состояний, сечений и компоновки | Инфраструктура |
| `scripts/` (4 файла) | Headless CLI-раннеры: `runGoldenTests.ts`, `r2_1Baseline.ts`, `verifyBaselineManifest.ts`, `verifyExtendedArchitectureManifest.ts` | Воспроизводимая верификация и CI (3 скрипта защищены манифестом) |
| `docs/` | `PROJECT_STATUS.md`, `STAND_CAPABILITY_REVIEW.md`, `RESEARCH_CAPABILITIES_ROADMAP.md`, `architecture/`, `mathematics/`, `ui-design/`, `research/knowledge-base/`, `research/E02B_RESULTS/`, `research/EVEN_N_SUPPORT_IMPLEMENTATION/` | Документация и научная память |
| `prototypes/` | `PLANNED`-заглушки (`local-deformation`, `geometric-scanner`, `extended-analytical-tools`) | Не реализованы; не выдавать за существующий код |

---

## 3. Как начать работу (проверенные команды)

Репозиторий использует `bun.lock` (не создавайте конкурирующий `package-lock.json`). Все команды ниже сверены с `package.json` и работают в headless-окружении:

```bash
# 1. Установка зависимостей (воспроизводимо по bun.lock; локально также допустим npm install)
bun install --frozen-lockfile

# 2. Проверка SHA-256 всех 27 файлов расширенной архитектуры Stage 1–3A
npm run verify:extended

# 3. Проверка исторического замороженного ядра R2.1 (28 файлов в git-коммите 40499de4...; требует .git)
npm run verify:baseline

# 4. Проверка типов TypeScript (tsc --noEmit)
npm run lint

# 5. Полный набор headless unit-тестов (112 node:test в git-клоне; 111/112 без .git из-за GRVL-11) + 4 сценария Stage C1.1
npm run test

# 6. Целевая проверка Stage 1–3A (TopologySpec и n=2)
npx tsx --test src/math/topologyMode.test.ts src/math/n2.test.ts

# 7. Запуск 14 Golden Tests (GT-01..GT-14) в headless-режиме
npm run test:golden

# 8. Отдельный запуск тестов GRVL v0.1.1 (14 тестов)
npm run test:grvl

# 9. Отдельный запуск тестов и самого скрипта эксперимента E-01
npm run test:e01
npm run run:e01

# 10. Производственная сборка приложения (Vite)
npm run build

# 11. Запуск интерактивного стенда (порт 3000)
npm run dev
```

> **Примечание о среде без `.git`:** в контейнерных или архивных копиях без каталога `.git` команды `npm run verify:baseline` и тест `GRVL-11` не могут выполнить `git show 40499de4...`. В таких средах целостность рабочего дерева проверяется командой `npm run verify:extended` (`27/27 MATCH`), а `GRVL-11` следует явно помечать как ограничение среды, не модифицируя `scripts/` или `src/grvl/grvl.test.ts`.

---

## 4. Как исследовать геометрическую модель (карта модулей и точек входа)

Для headless-анализа подключайте существующие модули напрямую через `tsx` без дублирования формул:

| Задача исследования | Файл | Ключевые функции / контракты |
|---|---|---|
| Топологические режимы и спецификация склейки | `src/math/topologyMode.ts` | `TopologyMode`, `TopologySpec`, `resolveTopologySpec`, `DEFAULT_TOPOLOGY_MODE` |
| Каноническая параметризация и проверка домена | `src/math/mobius.ts` | `validateInputs`, `validateGridParams`, `evaluateMobiusPosition`, `classifyGeometryState` |
| Производные 1–2 порядка, формы I/II и кривизны ($K, H, \|H\|, k_1, k_2, J, \kappa$) | `src/math/mobius.ts` | `evaluateMobiusDerivatives`, `computeLocalMetrics` |
| Канонические и экспериментальные пресеты | `src/math/presets.ts` | `MOBIUS_PRESETS` (`MOBIUS_PRESETS[0].params` — канонический $R=2, W=1, n=1$; пресетов для $n=2$ пока нет до Stage 4) |
| Единое каноническое состояние и паспорт SHA-256 | `src/math/canonicalState.ts` | `buildCanonicalState`, `buildGeometryPassport` |
| Численное интегрирование (площадь и энергия изгиба) | `src/math/quadrature.ts` | `computeGaussLegendreArea`, `computeGaussLegendreBendingEnergy`, `computeSimpsonArea` |
| Топология фактор-сетки и голономия $2\pi / 4\pi$ | `src/math/topology.ts`, `src/math/holonomy.ts` | `buildQuotientMesh`, `inspectTopology`, `computeHolonomyAnalysis` |
| Дискретная геометрия и кросс-проверка | `src/math/discreteGeometry.ts`, `src/math/crossVerification.ts` | `computeDiscreteMeshGeometry`, `runCrossVerification` |
| Локальное обратное отображение $\mathbb{R}^3 \to (u, v)$ | `src/math/inverseMap.ts` | `solveLocalInverseMap`, `findPreimageSet`, `wrapMobiusDomain` |
| Слой валидации результатов GRVL и Provenance Auditor | `src/grvl/index.ts`, `src/grvl/provenanceValidator.ts` | `runGrvlValidationSuite`, `auditGrvlResults`, `mapIndependenceLevelToEpistemicTaxonomy` |
| База знаний и доказанные результаты E-02B | `docs/research/knowledge-base/`, `docs/research/E02B_RESULTS/` | `THEOREMS.md`, `KNOWLEDGE_REGISTRY.md`, `OPEN_QUESTIONS.md`, `E02B_FINAL_REPORT.md` |

### Терминологическая памятка для агента
- Параметр $n \in \mathbb{Z}_{\ge 1}$ — целое **число полуоборотов** ($\Delta\theta = n\pi$). В коде (`mobius.ts`) локальная переменная `k = n / 2` — вещественная **угловая частота закручивания** ($k_{\text{rate}}$).
- **`topologyMode = 'mobius'` (нечётные $n = 2m + 1$):** антипериодическая склейка $(0, v) \sim (2\pi, -v)$, неориентируемая **лента Мёбиуса** ($b=1, \omega=1, \chi=0$, $\det(H_{2\pi}) = -1$, восстановление на $4\pi$). Классификатор 5 состояний доказан **строго для $n=1, \text{twistOffset}=0$**.
- **`topologyMode = 'orientable-annulus'` (чётные $n = 2m$; в runtime Stage 3A открыто строго $n = 2$):** периодическая склейка $(0, v) \sim (2\pi, +v)$, **ориентируемая полоса с топологией аннулюса** ($S^1 \times [-1,1], b=2, \omega=0, \chi=0$, $\det(H_{2\pi}) = +1$). Геометрически это скрученная линейчатая поверхность с $K < 0$ (а **не** плоский цилиндр $K \equiv 0$). При $n=2$, изотропии и $\text{twistOffset}=0$: $W/R < 2 \to \text{VALID}$, $W/R = 2 \to \text{AXIS\_TOUCH}$, $W/R > 2 \to \text{SELF\_INTERSECTING}$. Режим $n = 4$ (Stage 3B) доказан теоретически в E-02B, но **не включён в код** (`INVALID_DOMAIN`).
- **`topologyMode = 'control-cylinder'` ($n = 0$):** плоский контрольный цилиндр ($K \equiv 0$, $b=2, \omega=0, \chi=0$), строго отделённый от `orientable-annulus`.

---

## 5. Как проводить новый эксперимент

### Рекомендуемый 11-шаговый протокол (по образцу E-01 и E-02B)
1. **Сформулировать исследовательский вопрос** — конкретное проверяемое утверждение или обнаруженное противоречие (перед началом проверить [`docs/research/knowledge-base/KNOWLEDGE_REGISTRY.md`](research/knowledge-base/KNOWLEDGE_REGISTRY.md) и `OPEN_QUESTIONS.md`).
2. **Разделить известные факты и гипотезы** — отделить аналитически доказанное от предположений.
3. **Указать область применимости** — точные ограничения на `topologyMode`, $R, W, n, \text{twistOffset}, s_x, s_y, s_z, N_u, N_v$.
4. **Определить входные параметры** — зафиксировать точные наборы параметров, включая контрольные и граничные случаи.
5. **Выбрать проверяемые инварианты** — математические тождества, безразмерные отношения, топологические или граничные условия.
6. **Установить метод вычисления** — описать используемые модули и честно указать общие зависимости (корень параметризации).
7. **Указать допуски** — задать индивидуальные численные допуски для каждой метрики и каждой пары оценщиков (не скрывать их в одном агрегате).
8. **Проверить происхождение результата** — прогнать метаданные через `auditGrvlResults()` и указать уровень независимости (`NONE_SELF_CONSISTENCY` / `PARTIAL_SHARED_ROOT` / `INDEPENDENT_EXTERNAL` / `PENDING`).
9. **Сохранить исходные данные и скрипт** — разместить воспроизводимый скрипт и тест в `src/grvl/experiments/` без модификации защищённых манифестом файлов.
10. **Записать результаты и ограничения** — оформить отчёт в `docs/research/`, отдельно выделив математическое доказательство, конечную численную проверку, regression-тест, отрицательные результаты и `PENDING`.
11. **Обновить реестр и базу знаний** — зарегистрировать запись в [`docs/research/EXPERIMENT_REGISTRY.md`](research/EXPERIMENT_REGISTRY.md) и, при подтверждении новых теорем/ограничений, в `docs/research/knowledge-base/` по правилам `AI_RESEARCH_KNOWLEDGE_PROTOCOL.md`.

### Шаблон нового эксперимента (`E-03+`)

```markdown
## E-03 — [Название эксперимента]

- **Research question:** Какой конкретный вопрос или противоречие проверяется?
- **Hypothesis:** Проверяемая гипотеза и критерий её опровержения.
- **Mathematical basis:** Точные формулы, теоремы или аналитические границы (отдельно от численных оценок).
- **Experimental configuration:** Полный снимок `MobiusParams` (включая `topologyMode`), сетки `(nu, nv)` и контрольных случаев.
- **Method:** Скрипт (`src/grvl/experiments/E03...ts`), вызываемые модули, сравнение оценщиков.
- **Expected result:** Аналитическое или структурное ожидание до запуска.
- **Actual result:** Фактические измеренные числа, статусы (`PASS` / `FAIL` / `PENDING`) и поведение ядра.
- **Residuals and tolerances:** Раздельные остатки и индивидуальные допуски для каждой метрики / пары оценщиков.
- **Provenance:** `sourceModules`, `referenceModules`, `sharedDependencies`, уровень независимости (`NONE_SELF_CONSISTENCY` / `PARTIAL_SHARED_ROOT` / `INDEPENDENT_EXTERNAL`).
- **Epistemic classification:** Разделение на `MATHEMATICALLY_PROVEN`, `NUMERICALLY_VERIFIED`, `ENGINEERING_REGRESSION`, `PENDING_VERIFICATION`.
- **Limitations:** Конечность выборки, неверифицированные режимы (например, самопересечения в R³ при анизотропии или n >= 3), структурный характер аудита.
- **Reproduction instructions:** Точные команды (`npx tsx ...`, `npm run ...`).
- **Conclusion:** Краткий вывод с разделением ошибок документации, интерпретации и реализации.
```

---

## 6. Обязательные эпистемические ограничения для ИИ-агентов

При работе с MMG агент **обязан** соблюдать следующие правила:

1. **Не выдавать численную проверку за аналитическое доказательство.** Конечный набор проверенных параметров подтверждает формулу лишь на этих точках и не заменяет доказательства для всех значений.
2. **Не выдавать самосогласованность за независимое подтверждение.** Проверка формулы на том же коде (`NONE_SELF_CONSISTENCY`) не является независимой верификацией и не может иметь статус `VERIFIED`.
3. **Не считать два метода независимыми только потому, что у них разные алгоритмы.** Квадратуры GL-32, 2D Simpson и дискретная сетка, вычисляемые от одной и той же параметризации, имеют общий координатный корень (`PARTIAL_SHARED_ROOT`), а не `INDEPENDENT_EXTERNAL`. Учитывайте также, что `STRUCTURAL_INDEPENDENCE_AUDIT` — это декларативный аудит метаданных, а не AST/call-graph-доказательство.
4. **Не переносить доказанные свойства одного режима на другой.** Пороги `mobius` ($W=2R, 4R$ при $n=1, \text{twistOffset}=0$) **не переносятся** на `orientable-annulus` ($n=2$ переходит в `SELF_INTERSECTING` сразу при $W > 2R$) и на нечётные $n \ge 3$ / $\text{twistOffset} \neq 0$ (`UNCLASSIFIED_EXPERIMENTAL`).
5. **Не путать доказанную теорию с реализованным кодом.** Теоремы E-02B для $n = 4$ (и произвольных чётных $n = 2m$) доказаны аналитически, но **Stage 3B (`n = 4`) не реализован в runtime**, а **Stage 4 (UI для `n = 2`) не начат**.
6. **Не считать визуальное совпадение доказательством геометрического равенства.** 3D-рендер и 2D-атлас служат для визуальной диагностики (причём текущий UI до Stage 4 может вводить в заблуждение на `n = 2` и $n \ge 3$); подтверждение требует числовых остатков, допусков и provenance.
7. **Не менять файлы, защищённые манифестами, без отдельного разрешения.** После любых изменений запускайте `npm run verify:extended` (27/27 MATCH) и в полном git-клоне `npm run verify:baseline` (28/28 MATCH).
8. **При обнаружении противоречия сначала локализовать его источник и сохранять отрицательные / `PENDING` результаты.** Отделяйте ошибку документации, интерпретации и реализации (как в E-01 и E-02B), никогда не заменяйте `PENDING` фиктивным `PASS` и не переписывайте задним числом исходные отчёты.
