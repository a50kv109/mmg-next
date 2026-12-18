# MMG Next — Отчёт этапа R1.1-F (Integration Gate)

**Статус этапа:** **PASS**  
**Дата:** 2026-12-18

## 1. Интеграционные проверки
1. **Чистая сборка (`npm --prefix mmg-next run clean && npm --prefix mmg-next run build`):** **PASS** (0 ошибок, все `.js`, `.d.ts`, `.map` сгенерированы для `@mmg-next/contracts`, `@mmg-next/evidence`, `@mmg-next/numerics`).
2. **Строгий TypeScript (`npm --prefix mmg-next run typecheck`):** **PASS** (0 ошибок по всему исходному коду, всем `*.test.ts` и `scripts/checkImportBoundaries.ts` при `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`).
   - *Выявлено и исправлено на этапе F:* команда `tsc -b --noEmit` несовместима с composite references (`TS6310`), заменена на `tsc -b && tsc -p tsconfig.typecheck.json --noEmit` для строгого typecheck исходников, тестов и скриптов.
3. **Полный прогон тестов (`npm --prefix mmg-next run test`):** **44/44 PASS** (`0 fail`, `0 skipped`, `0 cancelled`):
   - `@mmg-next/contracts`: 13/13 PASS (`TV-01..TV-06`, 7 топологий, `mapAcrossSeam`, `ValidatedParams`);
   - `@mmg-next/evidence`: 6/6 PASS (аксиомы решётки, запрещённые повышения, санитизация, `EvidenceInvariantError`);
   - `@mmg-next/numerics`: 19/19 PASS (`ieee754`, `intervalBasic` + `BigInt`-оракул + мутант, `intervalAdapter`, `dual2` + 8 универсальных моделей + 60-точечная регрессия R2.1 + мутант);
   - `scripts/checkImportBoundaries.test.ts`: 6/6 PASS.
4. **Проверка архитектурных границ (`npm --prefix mmg-next run check:boundaries`):** **PASS** (29 файлов, 87 импортов, 0 нарушений, 0 циклов).
5. **Воспроизводимость фикстуры:** `fixtures/classic-regression/r21_derivatives_sample.json` проверен по SHA-256 (`97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`) против `manifest.json`.
6. **Неприкосновенность `MMG Classic`:** `npm run verify:extended` — **27/27 файлов совпали, 0 расхождений** (`f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`).

## 2. Статус границы с `R1.2`
Граница соблюдена строго: модули `R1.2` (`sinCertified`/`cosCertified`, `GK7_15`, Python `SymPy`/`mpmath`, бенчмарки) и пакеты `R2–R6` **не создавались**.
