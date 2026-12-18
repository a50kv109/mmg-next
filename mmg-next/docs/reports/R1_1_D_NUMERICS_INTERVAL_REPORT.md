# MMG Next — Отчёт этапа R1.1-D (`@mmg-next/numerics`: IEEE-754 + Базовая интервальная арифметика + `intervalAdapter`)

**Статус этапа:** **PASS**  
**Дата:** 2026-12-18

## 1. Реализованные модули
- **`packages/numerics/src/primitives/ieee754.ts`** (зависит только от `@mmg-next/contracts`): `nextUp`, `nextDown`, `downNonNegative`, `upNonPositive` (Теорема 1a), `isSubnormal`, `MIN_NORMAL_FLOAT64`, реэкспорт `float64ToHex` / `float64ToRawHex` / `hexToFloat64`.
- **`packages/numerics/src/primitives/intervalBasic.ts`** (зависит только от `@mmg-next/contracts` и `./ieee754.js`, 0 импортов `@mmg-next/evidence`): `pointInterval`, `makeInterval`, `mergeIntervalContext`, `negInterval`, `absInterval`, `addInterval`, `subInterval`, `mulInterval` (9 знаковых случаев + сохранение знака при underflow + `0 * ∞ → INDETERMINATE`), `sqrInterval`, `sqrtInterval` (`EMPTY` / `PARTIAL_DOMAIN` / `VALID`), `divInterval` (канонический прямой 9-случайный алгоритм без `1/d` + строгий `0/0 → INDETERMINATE`), `mapIntervalToNumericalStatus`, `makeVec3IntervalResult`.
- **`packages/numerics/src/solvers/intervalAdapter.ts`** (`@mmg-next/numerics/solvers`, зависит от `@mmg-next/contracts`, `../primitives` и `@mmg-next/evidence`): `intervalResultToComputeResult` и `vec3IntervalToComputeResult`, проводящие сертификацию строго через `requestPromotion` (0 обходов Guard).

## 2. Обнаруженный и устранённый дефект на этапе тестирования
При первом запуске `intervalBasic.test.ts` тест сложения `[1, +Infinity] + [-Infinity, -1]` выявил пробел: проверка только `Number.isNaN(al + bl) || Number.isNaN(ah + bh)` пропускала случай, когда `+Infinity` находится в `hi` первого интервала, а `-Infinity` — в `lo` второго (что математически содержит неопределённость $(+\infty) + (-\infty)$). Добавлена явная проверка перекрёстных бесконечностей `(ah === +Infinity && bl === -Infinity) || (al === -Infinity && bh === +Infinity) → INDETERMINATE`.

## 3. Результаты верификации
- `tsc -b`: **PASS** (0 ошибок).
- `scripts/checkImportBoundaries.ts`: **PASS** (27 файлов, 77 импортов, 0 нарушений, 0 циклов; подтверждена чистота `numerics/primitives` от `@mmg-next/evidence`).
- `npm run test:numerics` (`node:test`): **12/12 PASS**, включая:
  - **> 1800 независимых проверок точным `BigInt` рациональным оракулом** (`+`, `-`, `*`, `/`, `sqr`, `sqrt` на нормальных, субнормальных и экстремальных масштабах, 0 нарушений включения);
  - сохранение `lo === 0` при `1e-200 * 1e-200` и успешный последующий `sqrt` (`VALID + CERTIFIED`);
  - прямое деление `1e-310 / 1e-310` без переполнения `1/d`;
  - все 9 случаев деления (`1..6`, `7a/7b/7c`, `8a/8b/8c`, `9`) и строгую семантику `0/0 → INDETERMINATE`;
  - мутационный тест (подтверждающий, что наивное округление без `nextDown`/`nextUp` немедленно ловится `BigInt`-оракулом на `1/10`);
  - все 7 строк таблицы отображения `intervalAdapter` с прохождением `assertValidEvidenceInvariant`.

## 4. Решение по переходу
Все критерии этапа `R1.1-D` выполнены. Переход к этапу **`R1.1-E` (`Dual2` + read-only регрессионная фикстура R2.1)** разрешён.
