# Статус верификации и проверок (`VERIFICATION_STATUS`)

**Дата актуализации:** 18 декабря 2026 (`Stage 3A — n=2 Computational Core` + `Documentation Update & Stand Capability Review`)  
**Двойной контроль целостности:**
- **Исторический замороженный baseline `R2.1`** (28 файлов в git-коммите `40499de4934811c47b5932f0359c73accb1dc2ad`): `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` (`npm run verify:baseline`)
- **Расширенная архитектура `Stage 1–3A`** (27 файлов в рабочем дереве): `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7` (`npm run verify:extended`)

---

## 1. Сводка автоматических тестовых наборов

| Набор проверок | Команда запуска | Кол-во | Результат | Что покрывает |
|---|---|---:|---|---|
| **Расширенная архитектура Stage 1–3A (SHA-256)** | `npm run verify:extended` | **27 файлов** | **27/27 MATCH** | Рабочее дерево Stage 1–3A (`EXTENDED_ARCHITECTURE_MANIFEST.json`) |
| **Исторический baseline R2.1 (SHA-256)** | `npm run verify:baseline` | **28 файлов** | **28/28 MATCH** *(в git-клоне)* | Коммит `40499de4...` (`BASELINE_MANIFEST.json`, `scripts/r2_1Baseline.ts`) |
| **TypeScript Check** | `npm run lint` (`tsc --noEmit`) | — | **PASS (0 ошибок)** | Строгая типизация, брендированные ID, `TopologyMode` |
| **Production Build** | `npm run build` (`vite build`) | — | **PASS** | Бандл React + Three.js + Tailwind v4 |
| **Юнит-тесты ядра R2.1 (`src/math`)** | `npx tsx --test src/math/{mobius,mutation,r2_1,topology}.test.ts` | **19** | **19/19 PASS** | R2.1 параметризация, пороги `2R`/`4R`, мутации, топология склейки |
| **Тесты Stage 1–2 (`topologyMode.test.ts`)** | `npx tsx --test src/math/topologyMode.test.ts` | **7** | **7/7 PASS** | `TopologySpec`, режимы `mobius`, `orientable-annulus`, `control-cylinder` |
| **Тесты Stage 3A (`n2.test.ts`)** | `npx tsx --test src/math/n2.test.ts` | **7** | **7/7 PASS** | `n = 2` аннулюс: склейка, $b=2, \omega=0$, голономия $\det=+1$, порог $W/R=2$, изоляция $n=4$ |
| **Развёртываемые полосы (`src/developable`)** | `npx tsx --test src/developable/*.test.ts` | **10** | **10/10 PASS** | Пресеты D1–D6, интегратор репера, проверка развёртываемости |
| **Stage C1.1 (`src/cutting`)** | `npx tsx src/cutting/testC1.ts` | **4 сценария** | **4/4 PASS** | `MaterialAddress`, квантизация, симплициальные карты, оракул `inverseMap` |
| **MMGV (`src/mmgv`)** | `npx tsx --test src/mmgv/*.test.ts` | **38** | **38/38 PASS** | Provenance, Material/Spatial каналы, Bus, topology-aware SeamAudit, VisualBundle |
| **UI-утилиты (`src/utils`)** | `npx tsx --test src/utils/*.test.ts` | **9** | **9/9 PASS** | Профили сечений, сравнение состояний, `workspaceLayout` |
| **Локализация (`src/locales`)** | `npx tsx --test src/locales/*.test.ts` | **4** | **4/4 PASS** | Полнота и паритет словарей `RU / EN / UK` |
| **GRVL v0.1.1 (`src/grvl`)** | `npm run test:grvl` | **14** | **14/14 PASS** *(13/14 без `.git`)* | 5 групп GRVL, раздельные попарные остатки, 10 негативных кейсов Provenance Auditor, `GRVL-11` git-baseline |
| **Эксперимент E-01 (`src/grvl/experiments`)** | `npm run test:e01` | **4** | **4/4 PASS** | Арифметика $2k$ vs $2k+1$, замыкание $n \in \{1..6, 1.5\}$ |
| **Итого headless `npm run test`** | `npm run test` | **112 `node:test` + 4 C1.1** | **116/116 PASS** *(в git-клоне)* | Полный прогон всех unit-тестов и Stage C1.1 (`115/116` без `.git` из-за `GRVL-11`) |
| **Golden Tests (`GT-01..GT-14`)** | `npm run test:golden` | **14** | **14/14 PASSED** | Канонические инварианты, квадратуры, голономия, дискр. сходимость |
| **Сводный прогон GRVL Suite** | `runGrvlValidationSuite(DEFAULT_PARAMS)` | **17 проверок** | **15 PASS / 0 FAIL / 2 PENDING** | 0 нарушений `STRUCTURAL_INDEPENDENCE_AUDIT` (`GRVL-CS-04`, `GRVL-PI-03` = `PENDING`) |

---

## 2. Статус верификации и границы семантики экспериментов

1. **Эксперимент «Изгиб по нормали» (`normal_bend`):**  
   Засчитан как приближенное нормальное смещение (`APPROXIMATE_NORMAL_BEND`), демонстрирующее изменение нормалей и двугранных углов при измерении реальной материальной деформации. Точный шарнирный изометрический изгиб задокументирован как специализированный тестовый сценарий `createIsometricHingeFoldStrip`.
2. **Раскрытие шва (`intentional_cut`):**  
   Засчитан с явной диагностикой остаточной деформации переходной зоны (48 граничных треугольников столбца $i = \nu - 1$ с нормой тензора деформаций до 8.23 при $W=1.0$), что предотвращает ложное утверждение об абсолютно нулевой материальной деформации при кинематическом разнесении шва.
3. **Разделение состояний (`CANONICAL_REFERENCE` vs `ACTIVE_SPATIAL_STATE`):**  
   Интегрировано в интерфейс аналитической консоли.
4. **Stage 3A (`orientable-annulus`, `n = 2`) vs Stage 4 (UI):**  
   Математическая, топологическая и материальная логика для $n = 2$ верифицирована в headless-режиме (`n2.test.ts`, `7/7 PASS`), однако **пользовательский интерфейс (`src/components/`) не прошёл адаптацию Stage 4** и намеренно не открывает выбор `n = 2` (см. [`docs/ui-design/VISUALIZATION_CAPABILITIES.md`](../ui-design/VISUALIZATION_CAPABILITIES.md)).
5. **Ограничение среды без `.git`:**  
   В копиях репозитория без каталога `.git` (архивы ZIP, изолированные песочницы) `scripts/r2_1Baseline.ts` не может прочитать коммит `40499de4...`, что ожидаемо вызывает сбой только в `npm run verify:baseline` и тесте `GRVL-11`; при этом `npm run verify:extended` (`27/27 MATCH`) и остальные `111/112` unit-тестов + `14/14` Golden Tests подтверждают целостность рабочего дерева.
