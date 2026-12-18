# MMG Next — Отчёт этапа R1.1-E (`Dual2` и read-only регрессионная фикстура R2.1)

**Статус этапа:** **PASS**  
**Дата:** 2026-12-18

## 1. Реализованные артефакты
- **`packages/numerics/src/primitives/dual2.ts`** (зависит только от `@mmg-next/contracts`, 0 импортов `@mmg-next/evidence`):
  - `finalizeDual2` (пост-проверка конечности всех 6 компонент, 0 скрытых `NaN`);
  - конструкторы `constDual2`, `varU`, `varV`;
  - арифметика `negDual2`, `addDual2`, `subDual2`, `mulDual2`, `sqrDual2`, прямое 6-формульное деление `divDual2` (`q, q_u, q_v, q_uu, q_uv, q_vv`);
  - правило Фаа ди Бруно 2-го порядка `composeUnary`;
  - элементарные функции `sinDual2`, `cosDual2`, `tanDual2`, `expDual2`, `logDual2`, `sqrtDual2`, `sinhDual2`, `coshDual2`, `tanhDual2`, `atanDual2`;
  - полная реализация `powConstDual2(f, p)` (вкл. $p=0, 1$, целые $p \ge 2$, отрицательные целые $p \le -1$, консервативный `SINGULAR_DERIVATIVE` в $t=0$ для нецелых $p > 0$);
  - масштабированный `hypotDual2` (защита от переполнения на `1e200`) и гладкий безразрывный `atan2Dual2` по всем квадрантам (вкл. отрицательную полуось $x < 0, y = 0$);
  - `dual2StatusToNumericalStatus`, `makeVec3Dual2Result`.
- **Read-only контрольная фикстура R2.1 (`AUD-10`):**
  - `fixtures/classic-regression/r21_derivatives_sample.json` — 60 детерминированных точек (`n = 1, 2, 3, 5`, ненулевой `twistOffset`, анизотропные масштабы), SHA-256: `97971adb0f3e566969ee8779abbcde6f08ff270d3cdf6105d428628fc13fff4c`;
  - `fixtures/classic-regression/manifest.json` — привязка к `mobius-geometry-stand`, коммиту `40499de4934811c47b5932f0359c73accb1dc2ad`, агрегатному SHA-256 манифеста Classic и `src/math/mobius.ts`.

## 2. Результаты верификации
- `tsc -b`: **PASS** (0 ошибок).
- `scripts/checkImportBoundaries.ts`: **PASS** (29 файлов, 87 импортов, 0 нарушений, 0 циклов).
- `dual2.test.ts` (в составе `npm run test:numerics`): **7/7 тестовых групп PASS** (итого **19/19** по всему `@mmg-next/numerics`):
  - 8 универсальных аналитических эталонов: полином 4-й степени, смешанная рационально-тригонометрическая функция $\frac{\sin(2u^2-v)}{\exp(uv)+\sqrt{2+v^2}}$ (+ независимая проверка 4-порядковыми центральными конечными разностями), **сфера**, **тор**, **конус**, **катеноид**, **гауссов пик**, композиция + гиперболические + `hypot(1e200)` + `atan2` во всех квадрантах;
  - полный набор особых точек, `powConst` и переполнения (`sqrt(1e-300) → OVERFLOW`), 0 скрытых `NaN`;
  - регрессия Classic R2.1 на 60 точках: SHA-256 совпал, отн. ошибка $\le 10^{-14}$ на всех 1080 скалярных компонентах (`60 × 6 × 3`);
  - мутационный тест подтверждает перехват искажения `2 a_u b_u` и `q_uv`.

## 3. Решение по переходу
Все критерии этапа `R1.1-E` выполнены. Переход к финальному интеграционному шлюзу **`R1.1-F` (Integration Gate)** разрешён.
