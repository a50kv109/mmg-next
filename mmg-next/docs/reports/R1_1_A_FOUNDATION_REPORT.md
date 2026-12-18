# MMG Next — Отчёт этапа R1.1-A (Project Foundation)

**Статус этапа:** **PASS**  
**Дата:** 2026-12-18  
**Окружение:** Node.js `v22.24.0`, npm `10.9.9`, TypeScript `5.8.2` (изолированно в `mmg-next/node_modules`)

## 1. Выполненные задачи
1. Создан самостоятельный workspace-проект `mmg-next/` с собственными `package.json`, `tsconfig.base.json`, `tsconfig.json` (project references) и `README.md`.
2. Настроены строгие флаги TypeScript: `strict: true`, `exactOptionalPropertyTypes: true` *(официальное имя опции TS, упомянутой в задании как `strictOptionalPropertyTypes`)*, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `noPropertyAccessFromIndexSignature: true`, `noFallthroughCasesInSwitch: true`, `verbatimModuleSyntax: true`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`.
3. Подготовлены три пакета с явными `exports`: `@mmg-next/contracts`, `@mmg-next/evidence`, `@mmg-next/numerics` (с раздельными subpath-экспортами `./primitives` и `./solvers`).
4. Реализован статический AST-проверщик границ импортов и ацикличности DAG `scripts/checkImportBoundaries.ts` на базе компилятора TypeScript + 6 негативных и позитивных тестов `scripts/checkImportBoundaries.test.ts`.

## 2. Результаты проверок
- `npm --prefix mmg-next run build` (`tsc -b`): **PASS** (0 ошибок).
- `npm --prefix mmg-next run check:boundaries`: **PASS** (6 файлов, 6 импортов, 0 нарушений, 0 циклов).
- `npm --prefix mmg-next run test:boundaries`: **PASS** (6/6 тестов, включая обнаружение запрещённых импортов `numerics/primitives -> @mmg-next/evidence`, `numerics/primitives -> ../solvers`, циклов `contracts <-> evidence`, `three`, выхода за пределы репозитория в `MMG Classic`).
- Изоляция `MMG Classic`: `npm run verify:extended` — **27/27 файлов совпали, 0 расхождений**.

## 3. Решение по переходу
Все критерии этапа `R1.1-A` выполнены. Переход к этапу **`R1.1-B` (`@mmg-next/contracts`)** разрешён.
