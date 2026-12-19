# E-02C: Технический аудит MMG Next, CI/CD и полная валидация тестового контура (`E02C_TEST_VALIDATION.md`)

**Дата проверки:** 2026-12-19  
**Среда исполнения:** `Node v22.24.0`, `tsx v4.23.16`, `Vite v8.4.3`, `TypeScript 5.8.2`  
**Итоговый статус раздела:** **`VERIFIED WITH LIMITATIONS`** *(все 100% программных тестов, сборок и проверок границ обоих контуров пройдены с 0 ошибок; зафиксированы конкретные технические замечания по унаследованным `!`-утверждениям, структуре `ci.yml` и отсутствию `.git` в корне)*.

---

## 1. Аудит TypeScript и строгой типизации MMG Next (раздел 2.1)

### 1.1. Конфигурация компилятора (`mmg-next/tsconfig.base.json`)
Проверена фактическая конфигурация базового `tsconfig.base.json`:
- `"strict": true` — **включён**;
- `"noUncheckedIndexedAccess": true` — **включён**;
- `"exactOptionalPropertyTypes": true` — **включён**;
- `"noImplicitOverride": true`, `"noPropertyAccessFromIndexSignature": true`, `"noFallthroughCasesInSwitch": true`, `"verbatimModuleSyntax": true`, `"isolatedModules": true` — **включены**;
- Ослабления флагов в дочерних `packages/*/tsconfig.json` и `tsconfig.typecheck.json` **отсутствуют**.

### 1.2. Аудит новых функций-диспетчеров статусов
Проведены инспекция исходного кода и сопоставление с контрактами `@mmg-next/contracts`:

| Функция | Файл и строки | Входной union-тип (`@mmg-next/contracts`) | Покрытие `switch` | `as` / `!` | Поведение при расширении типа | Статус |
|---|---|---|---|---|---|---|
| `getDual2StatusPriority` | `packages/numerics/src/primitives/dual2.ts:10-21` | `Dual2Status = 'OK' \| 'SINGULAR_DERIVATIVE' \| 'OUT_OF_DOMAIN' \| 'OVERFLOW'` (`dual2Types.ts:3-7`) | Все 4 варианта (`0, 1, 2, 3`) | Нет | При добавлении 5-го члена в `Dual2Status` компиляция **упадёт с ошибкой TS2366** (`Function lacks ending return statement and return type does not include 'undefined'`), возврат `undefined` исключён статически | **`VERIFIED`** |
| `getCertRank` | `packages/numerics/src/primitives/intervalBasic.ts:18-27` | `IntervalCertification = 'CERTIFIED' \| 'UNCERTIFIED_FALLBACK' \| 'UNKNOWN'` (`interval.ts:3`) | Все 3 варианта (`0, 1, 2`) | Нет | При расширении `IntervalCertification` — гарантированная compile-time ошибка **TS2366** | **`VERIFIED`** |
| `getNumericalSeverity` | `packages/numerics/src/primitives/intervalBasic.ts:667-682` | `NumericalStatus = 'OK' \| 'DEGRADED_CONDITIONING' \| 'SINGULAR_OR_DEGENERATE' \| 'OUT_OF_DOMAIN' \| 'BUDGET_EXHAUSTED' \| 'UNKNOWN'` (`uncertainty.ts:4-10`) | Все 6 вариантов (`0..5`) | Нет | При расширении `NumericalStatus` — гарантированная compile-time ошибка **TS2366** | **`VERIFIED`** |

*Примечание по качеству кода:* все три диспетчера исчерпывающе покрывают допустимые значения и статически защищены от `undefined`. Для ещё более явной самодокументируемой исчерпываемости в будущем цикле можно добавить `default: { const _never: never = status; return _never; }`, однако и текущая реализация с явным возвращаемым типом `: number` при `strict: true` гарантирует compile-time ошибку при расширении union-типа.

### 1.3. Обнаруженные унаследованные non-null assertions (`!`) в `dual2.ts` и `intervalBasic.ts`
Прямой grep-аудит обоих файлов на предмет небезопасных приведений (`as`) и non-null assertions (`!`) выявил:
- Небезопасных приведений типов (`as any`, `as unknown as ...`): **0** (единственное `as const` в `intervalBasic.ts:689` — безопасное сужение кортежа).
- **Унаследованные non-null assertions (`!`):**
  - `dual2.ts`: **19 вхождений** вида `if (err || !a.values) return err!;` (строки `129, 136, 152, 168, 191, 216, 234, 242, 250, 268, 275, 288, 304, 312, 320, 328, 350, 407, 433`).
  - `intervalBasic.ts`: **8 вхождений** вида `if (ctx.shortCircuit || !a.interval) return ctx.shortCircuit!;` (строки `220, 229, 245, 296, 339, 421, 456, 532`).
- **Анализ корректности и риска:** в рантайме эти `!` защищены инвариантами `propagateUnaryError`/`propagateBinaryError` и `mergeIntervalContext` (при `values === null` или `interval === null` всегда возвращается ненулевой `err`/`shortCircuit`), поэтому в текущем коде `undefined` не возвращается. Однако с точки зрения строгой статической верификации это **недоказанная для компилятора корреляция**; рекомендуется в отдельной задаче заменить конструкцию `if (err || !a.values) return err!;` на явный двухшаговый guard (`if (err) return err; if (!a.values) return makeErrorDual2(...);`) без оператора `!`. В соответствии с §7 код не модифицировался.

---

## 2. Аудит архитектуры пакетов, импортов и `tsconfig.typecheck.json` (раздел 2.2)

### 2.1. Граф пакетов и проектные ссылки (`tsconfig.json` / `package.json`)
- **Корневой `mmg-next/tsconfig.json`:** references → `packages/contracts`, `packages/evidence`, `packages/numerics`.
- **`@mmg-next/contracts`:** 0 внутренних зависимостей; `exports["."]` → `./dist/index.d.ts` / `./dist/index.js`.
- **`@mmg-next/evidence`:** зависит только от `@mmg-next/contracts` (reference `../contracts`); `exports["."]` → `./dist/index.d.ts` / `./dist/index.js`.
- **`@mmg-next/numerics`:** зависит от `@mmg-next/contracts` и `@mmg-next/evidence` (references `../contracts`, `../evidence`); 3 точки входа в `exports`: `"."`, `"./primitives"`, `"./solvers"`.
- **Workspace symlinks (`mmg-next/node_modules/@mmg-next/`):** проверено наличие симлинков `contracts -> ../../packages/contracts`, `evidence -> ../../packages/evidence`, `numerics -> ../../packages/numerics`.

### 2.2. Проверка того, что `paths` в `tsconfig.typecheck.json` не маскирует ошибки сборки
- В `mmg-next/tsconfig.typecheck.json` определены `paths`, напрямую указывающие на `./packages/*/src/...`.
- **Потенциальный риск:** сам по себе `tsc -p tsconfig.typecheck.json --noEmit` проверяет исходники (включая `*.test.ts` и `scripts/*.ts`) в обход `package.json#exports` и скомпилированных `.d.ts` в `dist/`. Если бы запускался **только** он, сломанный `exports` или отсутствующий `composite` build мог бы быть замаскирован.
- **Фактическая проверка:** выполнен полный «холодный» цикл с предварительным удалением всех `dist/` и `*.tsbuildinfo`:
  `npm --prefix mmg-next run clean && npm --prefix mmg-next run build` (`tsc -b`).
  Поскольку `tsc -b` опирается исключительно на `packages/*/tsconfig.json` (где `paths` **отсутствуют**), проектные ссылки `references` и `package.json#exports` через `node_modules/@mmg-next/*`, его успешное завершение с кодом `0` доказывает, что **сборка пакетов корректна сама по себе и `paths` в `tsconfig.typecheck.json` не маскирует ошибок экспорта или порядка сборки**.

### 2.3. Проверка публичных интерфейсов и границ импортов
- Все 5 индексных файлов (`contracts/src/index.ts`, `evidence/src/index.ts`, `numerics/src/index.ts`, `numerics/src/primitives/index.ts`, `numerics/src/solvers/index.ts`) согласованы с полем `exports` в соответствующих `package.json`.
- AST-проверка (`scripts/checkImportBoundaries.ts`) подтвердила строго ациклический DAG:
  - `evidence -> contracts`
  - `numerics/primitives -> contracts` *(запрет импорта `@mmg-next/evidence` и `solvers` соблюдён — AUD-11)*
  - `numerics/solvers -> contracts, evidence, numerics/primitives`
  - `numerics/root -> numerics/primitives, numerics/solvers`
  - **29 файлов, 87 импортов, 0 нарушений, 0 циклов.**

---

## 3. Аудит CI/CD (`.github/workflows/ci.yml`, раздел 2.3)

Проанализирован актуальный файл `.github/workflows/ci.yml` (81 строка, два независимых job: `verify-classic` и `verify-mmg-next`):

### 3.1. Что подтверждено (`VERIFIED`)
- Оба job используют `actions/checkout@v4` с `fetch-depth: 0` и `actions/setup-node@v4` (`node-version: 22`).
- В `verify-mmg-next` для всех 4 шагов (`npm install`, `npm run build`, `npm run typecheck`, `npm run test`) корректно задано `working-directory: mmg-next`, что исключает конфликт hoisting с корневым `package.json`.
- Последовательность `npm run build` (`tsc -b`) → `npm run typecheck` (`tsc -b && tsc -p tsconfig.typecheck.json --noEmit`) → `npm run test` (`npm run build && npm run check:boundaries && tsx --test ...`) воспроизведена локально с нуля после `npm run clean` и завершилась с кодом `0`.

### 3.2. Выявленные дефекты / недочёты в `.github/workflows/ci.yml` (зафиксированы без правки)
1. **Отсутствие `npm run verify:extended` в job `verify-classic`:** CI запускает `npm run verify:baseline` (проверяет исторический коммит `40499de4...` в `.cache/classic-r2.1`), но **не запускает** `npm run verify:extended` (27 файлов Stage 3A в рабочем дереве). Таким образом, модификация 9 расширенных файлов `src/math/*` и `src/cutting/*` в рабочем дереве не будет поймана шагом `verify:baseline` в CI!
2. **Неточное название шага в `verify-mmg-next` (строки 74–76):** шаг называется `"Run MMG Next typecheck & boundary check"`, но вызывает `npm run typecheck`, который **не запускает** `check:boundaries` (`check:boundaries` фактически вызывается на следующем шаге внутри `npm run test`).
3. **Трёхкратный запуск `tsc -b` в `verify-mmg-next`:** `tsc -b` запускается в `npm run build`, повторно внутри `npm run typecheck` и в третий раз внутри `npm run test` (избыточно, но безопасно за счёт инкрементальности `.tsbuildinfo`).
4. **Примечание по `verify-classic`:** в `ci.yml:28` используется `bun install --frozen-lockfile`, а локальная среда уже имела установленный `node_modules` с `bun.lock`.

---

## 4. Полное выполнение тестового контура (раздел 3)

Все команды ниже **фактически выполнены** в среде `/app/applet` 2026-12-19. Ни один результат не переносился из прошлых отчётов без реального запуска.

### 4.1. Контур Classic R2.1 + Stage 3A

| # | Проверка | Точная команда | Exit Code | Фактический результат (пройдено / всего) | Ошибки и предупреждения | Воспроизводимость | Статус |
|---|---|---|---|---|---|---|---|
| 1 | Baseline Manifest (R2.1) | `npm run verify:baseline` | `0` | **28/28 matched, 0 mismatches**; SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` | Ошибок нет *(требует кэш `.cache/classic-r2.1` или доступ к GitHub для клонирования)* | Воспроизводимо | **`VERIFIED`** |
| 2 | Extended Architecture Manifest (Stage 3A) | `npm run verify:extended` | `0` | **27/27 matched, 0 mismatches**; SHA-256 `39b670cb03f3c47cef19071db784c706b061d1a60639c696c669d8c65a2fea7d` | Ошибок нет *(не включён в `ci.yml`)* | Воспроизводимо локально | **`VERIFIED`** |
| 3 | TypeScript Typecheck (Classic) | `npm run lint` (`tsc --noEmit`) | `0` | **0 ошибок** | Ошибок и предупреждений нет | Полностью воспроизводимо | **`VERIFIED`** |
| 4 | Headless Unit Suite + Stage C1.1 | `npm test` | `0` | **112/112 unit tests PASS** (`0 fail`, `0 skipped`, `6806 ms`) + **Stage C1.1: 4/4 PASS** (`C1.1-01..C1.1-04`) | Ошибок нет | Полностью воспроизводимо | **`VERIFIED`** |
| 5 | GRVL Validation Suite | `npm run test:grvl` | `0` | **14/14 PASS** (`GRVL-01..GRVL-14`, `0 fail`, `1119 ms`) | Ошибок нет | Полностью воспроизводимо | **`VERIFIED`** |
| 6 | Experiment E-01 Parity Suite | `npm run test:e01` | `0` | **4/4 PASS** (`E01-01..E01-04`, `0 fail`, `675 ms`) | Ошибок нет | Полностью воспроизводимо | **`VERIFIED`** |
| 7 | Golden Tests (`GT-01..GT-14`) | `npm run test:golden` | `0` | **14/14 PASS** (`total=14, passed=14, failed=0, pending=0`) | Ошибок нет | Полностью воспроизводимо | **`VERIFIED`** |
| 8 | Production Build (Vite) | `npm run build` (`vite build`) | `0` | **Успешно** (`1700 modules transformed`, `795 ms`, `dist/assets/index-CcuWeuKB.js 1,424.16 kB`) | 2 предупреждения Vite 8: использование `__dirname` в `vite.config.ts:22:40` и размер чанка `> 500 kB` | Полностью воспроизводимо | **`VERIFIED`** |

### 4.2. Контур MMG Next Core (`mmg-next/`)

| # | Проверка | Точная команда | Exit Code | Фактический результат (пройдено / всего) | Ошибки и предупреждения | Воспроизводимость | Статус |
|---|---|---|---|---|---|---|---|
| 1 | Clean + Package Build (`tsc -b`) | `npm --prefix mmg-next run clean && npm --prefix mmg-next run build` | `0` | **Успешно** (все 3 пакета `contracts`, `evidence`, `numerics` собраны с чистого состояния) | Ошибок и предупреждений нет | Полностью воспроизводимо | **`VERIFIED`** |
| 2 | Strict Typecheck | `npm --prefix mmg-next run typecheck` | `0` | **0 ошибок** (`tsc -b && tsc -p tsconfig.typecheck.json --noEmit`) | Ошибок и предупреждений нет | Полностью воспроизводимо | **`VERIFIED`** |
| 3 | Import Boundaries (AST) | `npm --prefix mmg-next run check:boundaries` | `0` | **29 files scanned, 87 imports checked, 0 violations, 0 cycles** | Ошибок нет | Полностью воспроизводимо | **`VERIFIED`** |
| 4 | Unit Test Suite | `npm --prefix mmg-next test` | `0` | **44/44 PASS** (`0 fail`, `0 skipped`, `2697 ms`) | Ошибок нет | Полностью воспроизводимо | **`VERIFIED`** |

### 4.3. Сводка соответствия контрольным показателям
Все заявленные контрольные показатели (Classic: `28/28`, `27/27`, `112/112`, `4/4`, `14/14`, `4/4`, `14/14`, build; MMG Next: `tsc -b`, strict typecheck, `29/87/0/0`, `44/44`) **подтверждены на 100% реальными запусками без единого расхождения**.
