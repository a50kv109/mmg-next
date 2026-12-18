# Спецификация интерфейса для ИИ-исследователя (`AI_RESEARCH_INTERFACE`)

**Дата спецификации:** 18 декабря 2026  
**Статус:** `ARCHITECTURAL SPECIFICATION (PLANNED — M3 / P0.3)` — описывает целевой программный контракт поверх существующего headless-ядра **Stage 3A**.  
**Связанные документы:** [`docs/AI_AGENT_GUIDE.md`](../AI_AGENT_GUIDE.md), [`docs/architecture/GEOMETRY_RESEARCH_ENVIRONMENT_FOR_AI.md`](GEOMETRY_RESEARCH_ENVIRONMENT_FOR_AI.md), [`docs/architecture/GRVL_V0_1_SPEC.md`](GRVL_V0_1_SPEC.md), [`docs/research/knowledge-base/AI_RESEARCH_KNOWLEDGE_PROTOCOL.md`](../research/knowledge-base/AI_RESEARCH_KNOWLEDGE_PROTOCOL.md).

---

## 1. Ключевой принцип: структурированные данные вместо анализа картинок

Для корректного геометрического исследования ИИ-агент **не должен** опираться исключительно на просмотр скриншотов 3D-сцены:

- 3D-рендер подвержен перспективным искажениям, перекрытию листов, ограничениям разрешения и не способен отличить касание $W/R = 2.000000$ от малого зазора $W/R = 1.999$ или микроскопического самопересечения $W/R = 2.001$;
- визуальная картинка не содержит метаданных о допусках, невязках, числе обусловленности метрики $\kappa(I)$, уровне независимости проверок и границах применимости теорем.

Поэтому **первичным интерфейсом** для ИИ-агента является **детерминированный headless JSON/CLI-контракт**, возвращающий в каждом ответе пять обязательных блоков:
1. **`parameters`** — точный канонический снимок входных параметров (включая `topologyMode`, $R, W, n, \text{twistOffset}, s_x, s_y, s_z, N_u, N_v$ и инъективный `configurationId`).
2. **`results`** — точные численные, дифференциально-геометрические, топологические, голономные и дискретные характеристики (плюс явные массивы свидетелей контактов/пересечений).
3. **`residualsAndTolerances`** — раздельные попарные невязки оценщиков и индивидуальные допуски (никакого скрытия провала за одним усреднённым числом).
4. **`provenance`** — список вызванных модулей (`sourceModules`, `referenceModules`), общие зависимости (`sharedDependencies`), хеши манифестов (`extendedManifestSha256`, `baselineCommit`) и уровень независимости (`NONE_SELF_CONSISTENCY` | `PARTIAL_SHARED_ROOT` | `INDEPENDENT_EXTERNAL` | `NOT_APPLICABLE_PENDING`).
5. **`epistemicStatus`** — явная эпистемическая классификация каждого утверждения (`PROVED` | `VERIFIED-NUM` | `HEURISTIC` | `PENDING`) и границы области применимости.

> Визуальные артефакты (скриншоты 3D/2D, SVG-срезы) допускаются только как **вспомогательный диагностический слой** для взаимодействия с человеком-исследователем, но никогда — как самостоятельное доказательство геометрического факта.

---

## 2. Восьмишаговый цикл работы ИИ-исследователя (Stage III-D)

Интерфейс проектируется так, чтобы ИИ-агент мог воспроизводимо и аудируемо проходить полный 8-шаговый исследовательский цикл:

| Шаг | Действие ИИ-агента | Целевая команда / API | Обязательный выходной артефакт |
|---|---|---|---|
| **1. Сформулировать гипотезу** | Сверяется с `knowledge-base/KNOWLEDGE_REGISTRY.md` и `OPEN_QUESTIONS.md`, задаёт проверяемое утверждение, область применимости и критерий опровержения. | `kb.query` (чтение реестра) + JSON-декларация `HypothesisSpec` | `hypothesisId`, формальная формулировка, ожидаемый исход, критерий фальсификации |
| **2. Задать геометрическую конфигурацию** | Формирует одну или несколько валидируемых конфигураций `MobiusParams` (с явным `topologyMode`). | `validate` / встроенная валидация в `inspect` и `sweep` | `InputValidationStatus`, `MeshValidationStatus`, `TopologySpec`, `configurationId` |
| **3. Запустить вычисление** | Выполняет детерминированный расчёт канонического состояния и/или параметрического свипа в headless-режиме. | `mmg inspect` / `mmg sweep` | Полный `CanonicalStateDigest` + `contentDigest` (SHA-256) |
| **4. Получить численные характеристики** | Извлекает формы I/II, $K, H, |H|, k_1, k_2, J, \kappa(I)$, площади (GL/Simpson/Discrete), $E_{\text{bend}}$, топологию ($c, \chi, \beta_1, b, \omega$), голономию ($\det H_{2\pi}, \det H_{4\pi}, \Delta\theta_{\text{LC}}$), невязку шва. | `mmg inspect --fields=...` | Структурированный JSON без потерь точности (IEEE-754 + явная кодировка `NaN`/`null`) |
| **5. Проверить наличие пересечений** | Запускает аналитическую классификацию (R2.1 / E-02B), локальный мульти-прообраз `findPreimageSet` и (после P2.1) общий 3D-детектор самопересечений. | `mmg intersections` | `geometryState`, классификация ветвей (осевая / горизонтальная / внеосевая), список свидетелей $(u_1, v_1) \leftrightarrow (u_2, v_2)$, статус полноты (`ANALYTICAL_COMPLETE` vs `LOCAL_SAMPLE_ONLY` vs `PENDING`) |
| **6. Сравнить несколько режимов** | Сопоставляет конфигурации (например, `mobius n=1` vs `orientable-annulus n=2`, или два значения $W/R$, или `canonical` vs `spatialTestMode`). | `mmg compare` | Дифференциальная таблица $\Delta$ по инвариантам, топологии, голономии и критическим режимам |
| **7. Проверить гипотезу** | Прогоняет результаты через GRVL + Provenance Auditor (`auditGrvlResults`), сверяет раздельные остатки с допусками и фиксирует вердикт (`CONFIRMED_NUMERICAL` / `REFUTED` / `INCONCLUSIVE` / `PENDING`). | `mmg validate-grvl` / `mmg run-experiment` | Отчёт GRVL (PASS/FAIL/PENDING), 0 нарушений Provenance Auditor, эпистемический вердикт |
| **8. Подготовить исследовательский отчёт** | Формирует структурированный пакет воспроизводимости (JSON-паспорт + Markdown-черновик для `EXPERIMENT_REGISTRY.md` и `docs/research/`). | `mmg export-passport` | Воспроизводимый отчёт с точными командами, хешами манифестов, отрицательными результатами и `PENDING` |

---

## 3. Предлагаемый Headless CLI / JSON API-контракт (`mmg-cli`)

Все команды работают без браузера (`npx tsx scripts/researchCli.ts <command> --json`), принимают JSON через `--input` / `stdin` и возвращают детерминированный JSON в `stdout`.

### 3.1. Общая обёртка ответа (`ResearchApiResponse<T>`)

```json
{
  "schemaVersion": "1.0.0",
  "command": "inspect",
  "timestamp": "2026-12-18T12:00:00.000Z",
  "standVersion": "2.4.0-r2.1+stage3a",
  "manifests": {
    "extendedArchitectureSha256": "f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7",
    "historicalR21BaselineCommit": "40499de4934811c47b5932f0359c73accb1dc2ad"
  },
  "parameters": {
    "topologyMode": "orientable-annulus",
    "radius": 2.0,
    "width": 1.0,
    "twists": 2,
    "twistOffset": 0.0,
    "scaleX": 1.0,
    "scaleY": 1.0,
    "scaleZ": 1.0,
    "uSegments": 96,
    "vSegments": 16,
    "configurationId": "..."
  },
  "results": { "...": "command-specific structured payload" },
  "residualsAndTolerances": [
    {
      "pairId": "GL_VS_SIMPSON",
      "metric": "surfaceArea",
      "residual": 1.2e-11,
      "tolerance": 1e-6,
      "passed": true
    }
  ],
  "provenance": {
    "sourceModules": ["src/math/topologyMode.ts", "src/math/mobius.ts", "src/math/canonicalState.ts"],
    "referenceModules": ["src/math/quadrature.ts", "src/math/discreteGeometry.ts"],
    "sharedDependencies": ["src/math/mobius.ts:evaluateMobiusPosition"],
    "independenceLevel": "PARTIAL_SHARED_ROOT",
    "auditCapability": "STRUCTURAL_INDEPENDENCE_AUDIT",
    "provenanceViolations": 0
  },
  "epistemicStatus": {
    "classification": "VERIFIED-NUM",
    "domainValidity": "IN_PROVED_ISOTROPIC_DOMAIN",
    "provedClaims": ["E02B-T1", "E02B-T2", "E02B-T4"],
    "pendingClaims": ["GRVL-PI-03", "GRVL-CS-04 (general 3D detector for anisotropic/arbitrary n)"],
    "warnings": []
  }
}
```

### 3.2. Каталог команд контракта

| Команда | Входные данные | Выходные данные (`results`) | Маппинг на существующие модули Stage 3A |
|---|---|---|---|
| **`inspect`** | `MobiusParams` + опционально `samplePoints: Array<{u,v}>` | `inputValidation`, `meshValidation`, `geometryState`, `numericalCondition`, `topologySpec`, `topology` ($c, \chi, \beta_1, b, \omega$), `holonomy` ($\det H_{2\pi}, \det H_{4\pi}, \Delta\theta_{\text{LC}}$), `globalMetrics` (GL/Simpson/Discrete area, $E_{\text{bend}}$, $K_{\min/\max}$, $|H|_{\max}$), `seamAudit`, `localSamples[]` | `buildCanonicalState`, `computeLocalMetrics`, `auditMobiusSeam` |
| **`sweep`** | Базовые `MobiusParams` + `axes: Array<{param, values \| min/max/step}>` + `metrics[]` | Таблица точек `rows[]`, обнаруженные переходы `stateTransitions[]`, статистика времени/ошибок, опционально CSV-дамп | Пакетный вызов `buildCanonicalState` *(новый оркестратор `parameterSweep.ts`)* |
| **`intersections`** | `MobiusParams` + `mode: 'analytical' \| 'local-preimage' \| 'general-3d'` + опционально `probePoints3D[]` | `geometryState`, `analyticalBranches` (для `mobius n=1` и изотропного `orientable-annulus n=2`; `PENDING` вне доказанной зоны), `preimageSets[]` (`findPreimageSet`), `completenessGuarantee` | `classifyGeometryState`, `findPreimageSet` + будущий `intersectionLoci.ts` (P1.1) / `selfIntersectionDetector.ts` (P2.1) |
| **`compare`** | `baseline: MobiusParams`, `candidate: MobiusParams` | `metricDeltas`, `topologyDiff` (например, $b: 1 \to 2$, $\omega: 1 \to 0$, $\det H_{2\pi}: -1 \to +1$), `stateChange`, `sharedInvariants` | `buildCanonicalState` + `src/utils/geometryCompare.ts` |
| **`validate-grvl`** | `MobiusParams` (или массив конфигураций) | Полный `GrvlValidationReport` (17+ проверок, раздельные попарные остатки, результат `auditGrvlResults()`) | `src/grvl/index.ts`, `src/grvl/provenanceValidator.ts` |
| **`run-experiment`** | Путь к JSON-спецификации `ExperimentManifest` (гипотеза, сетка конфигураций, инварианты, допуски) | Сводка по всем конфигурациям, таблица остатков, аудит provenance, вердикт по гипотезе (`CONFIRMED_NUMERICAL` / `REFUTED` / `PENDING`) | Новый раннер M4 поверх `inspect` / `sweep` / `validate-grvl` |
| **`export-passport`** | `MobiusParams` или `experimentRunId` | Канонический паспорт (`buildGeometryPassport` с реальным SHA-256) + Markdown-сниппет, готовый к вставке в `docs/research/EXPERIMENT_REGISTRY.md` | `src/math/canonicalState.ts:buildGeometryPassport` |

---

## 4. Защитные эпистемические правила API (Guardrails)

Чтобы ИИ-агент не мог случайно сгенерировать математически некорректный вывод, API должен на уровне контракта обеспечивать следующие инварианты:

1. **Запрет молчаливого округления и подмены домена:**
   - При недопустимом домене (например, `n = 4` до Stage 3B или `n = 2` в режиме `topologyMode = 'mobius'`) API обязан вернуть `inputValidation = 'INVALID_DOMAIN'` и `geometryState = 'NOT_EVALUATED'`, никогда не подменяя `topologyMode` или `n` автоматически.
2. **Явная маркировка не-доказанных режимов:**
   - Для нечётных $n \ge 3$, $\text{twistOffset} \neq 0$ и анизотропного $n = 2$ поле `epistemicStatus.domainValidity` обязано иметь значение `'EXPERIMENTAL_UNCLASSIFIED'`, а `geometryState = 'UNCLASSIFIED_EXPERIMENTAL'`.
3. **Запрет завышения уровня независимости:**
   - API автоматически пропускает все проверки через `auditGrvlResults()`; если `provenanceViolations > 0`, ответ помечается как `AUDIT_FAILED` и не допускается к формированию положительного вердикта.
   - Пока M2 не реализован, `independenceLevel` для кросс-проверок квадратур/сетки строго равен `'PARTIAL_SHARED_ROOT'`, никогда `'INDEPENDENT_EXTERNAL'`.
4. **Строгое разделение `PROVED` и `VERIFIED-NUM`:**
   - Никакой прогон `sweep` или `intersections` по конечному числу точек не имеет права выставлять `epistemicStatus.classification = 'PROVED'`. Статус `PROVED` возвращается только при ссылке на зарегистрированную аналитическую теорему из `docs/research/knowledge-base/THEOREMS.md` (например, `E02B-T1..T5`) строго внутри её доказанных условий применимости.
5. **Детерминизм и воспроизводимость:**
   - Каждый ответ содержит точную команду CLI для повторного воспроизведения (`reproductionCommand`) и хеш манифеста (`extendedArchitectureSha256`), что позволяет человеку или другому ИИ-агенту (например, при независимом аудите) повторить расчёт побитно.

---

## 5. Что доступно уже сегодня (Stage 3A) vs что требует реализации

| Элемент | Статус на этапе Stage 3A | Как использовать сейчас |
|---|---|---|
| Прямой headless-импорт модулей `src/math/`, `src/grvl/`, `src/mmgv/` через `npx tsx` | **ДОСТУПНО СЕЙЧАС** | См. [`docs/AI_AGENT_GUIDE.md`](../AI_AGENT_GUIDE.md) (раздел 4) |
| Скрипты верификации (`verify:extended`, `verify:baseline`, `test:golden`, `test:grvl`, `test:e01`, `run:e01`) | **ДОСТУПНО СЕЙЧАС** | Команды в `package.json` |
| Единая CLI-обёртка `mmg inspect / compare / validate-grvl --json` | **PLANNED (P0.3 / M3)** | Запланировано первым этапом после документирования |
| Автоматический `mmg sweep` и `mmg intersections` (аналитический + BVH) | **PLANNED (P1.3 / P2.1)** | Зависит от `parameterSweep.ts` и детектора самопересечений |
| Внешний независимый движок (`INDEPENDENT_EXTERNAL`) | **PLANNED (P2.2 / M2)** | Отложено до этапа M2 |
| Автоматизированный `mmg run-experiment` + интеграция с `knowledge-base/` | **PLANNED (P2.3 / M4)** | Опирается на P0.3 и P1.3 |
