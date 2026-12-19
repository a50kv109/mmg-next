# E-02C: Руководство полного воспроизведения вычислений и тестов (`E02C_REPRODUCTION_GUIDE.md`)

**Расположение:** `docs/research/05_E02C_VERIFICATION/E02C_REPRODUCTION_GUIDE.md`  
**Назначение:** Позволить независимому исследователю воспроизвести с нуля все 4 численных контура проверки E-02B / `E02B-C11`, а также все программные и криптографические проверки Classic R2.1, Stage 3A и MMG Next.

---

## 1. Подтверждённая среда воспроизведения

| Инструмент | Проверенная версия | Назначение |
|---|---|---|
| Node.js | `v22.24.0` | Исполнение TypeScript-контуров 1–3, тестов Classic и MMG Next |
| `tsx` | `v4.23.16` (из `node_modules`) | Запуск TypeScript-скриптов без отдельного шага сборки |
| TypeScript | `5.8.2` | `tsc --noEmit` (Classic) и `tsc -b` / `tsconfig.typecheck.json` (MMG Next) |
| Vite | `v8.4.3` | Продакшн-сборка Classic (`npm run build`) |
| Python 3 | `3.11.2` (только stdlib: `decimal`, `json`, `pathlib`, `sys`) | Контур 4 — 75-значная независимая проверка без внешних пакетов |

---

## 2. Воспроизведение четырёх численных контуров (выполнять из корня репозитория)

> **Важно о происхождении скриптов:** оригинальные ad-hoc скрипты автора E-02B не сохранились в `MMG_E02B_RESULTS.zip` и в репозитории. Все 4 скрипта в `docs/research/05_E02C_VERIFICATION/scripts/` написаны **с нуля** в рамках E-02C, полностью автономны и детерминированы. Контуры 1–3 используют неизменённый код `src/math/mobius.ts` и `src/math/topology.ts`; Контур 4 написан на чистом Python 3 без какой-либо зависимости от TypeScript-репозитория.

### Контур 1 — Прямая подстановка аналитических свидетелей в `src/math/mobius.ts`
- **Скрипт:** [`scripts/contour1_analytical_witnesses.ts`](scripts/contour1_analytical_witnesses.ts)
- **Команда запуска:**
  ```bash
  npx tsx docs/research/05_E02C_VERIFICATION/scripts/contour1_analytical_witnesses.ts
  ```
- **Входные параметры:** $R = 2.0$, $n \in \{2, 4, 6, 8, 10\}$, $W/R \in \{2.0, 2.01, 2.5, 3.5, 4.0, 4.5, 6.0\}$, $\phi \in \{0, 0.13, 0.37\}$, масштабы `(1, 1, 1)` и `(1.7, 0.6, 2.3)`, сетки $z/z_{\max} \in \{-1, -0.5, 0, 0.5, 1\}$ и $\delta/(w-R) \in \{-1, -0.5, -10^{-4}, 10^{-4}, 0.5, 1\}$.
- **Сохранённый результат:** [`results/contour1_results.json`](results/contour1_results.json)
- **Ожидаемые контрольные значения и допуски:**
  - `b1PointCount = 5580`, `b1MaxPosErr <= 1e-13` (факт: `4.72e-15`);
  - `b1NormalPairCount = 2790`, `b1MaxNormalDotErr <= 1e-14` (факт: `4.44e-16`);
  - `b1AnisoNormalPairCount = 1395`, `b1AnisoMaxNormalErr <= 1e-14` (факт: `4.44e-16`);
  - `b3PairCount = 3240`, `b3MaxPosErr <= 1e-13` (факт: `3.00e-15`), `b3MaxZErr <= 1e-13` (факт: `2.33e-15`);
  - `b3IsoCount = 1620`, `b3IsoMaxSinErr <= 1e-14` (факт: `3.33e-16`), `b3IsoMaxDotErr <= 1e-14` (факт: `5.55e-16`);
  - `b3AnisoCount = 1620`, `b3AnisoMaxNormalErr <= 1e-14` (факт: `4.44e-16`);
  - `orthoCount = 168`, `orthoMaxDotErr <= 1e-14` (факт: `4.58e-16`);
  - `allPassed = true`.
- **Ограничение:** проверяет только достаточность аналитических формул на конечной решётке, но не доказывает отсутствие других ветвей.

### Контур 2 — Слепой 4D многостартовый LM-поиск контрпримеров
- **Скрипт:** [`scripts/contour2_blind_lm_search.ts`](scripts/contour2_blind_lm_search.ts)
- **Команда запуска:**
  ```bash
  npx tsx docs/research/05_E02C_VERIFICATION/scripts/contour2_blind_lm_search.ts
  ```
- **Входные параметры:** 11 конфигураций из `E02B_NUMERICAL_RESULTS.md` §2 × 600 стартов Холтона (базы `2, 3, 5, 7`) = **6 600 запусков**, выполняемых в двух режимах:
  1. высокая точность (`maxIter = 250`, `relTol = 1e-13`);
  2. прогон чувствительности (`maxIter = 60`, `relTol = 1e-10`).
- **Сохранённый результат:** [`results/contour2_results.json`](results/contour2_results.json)
- **Ожидаемые контрольные значения:**
  - при `250 it / 1e-13`: `totalStarts = 6600`, `totalConverged = 2798` (`2181` B1 + `617` B3), `0` коллизий при `W/R = 1.99`, `100%` теоретических лучей найдено при `W/R > 2`, **`totalAnom = 0`**, `globalMaxRes <= 2.29e-12`;
  - при `60 it / 1e-10`: `totalAnom = 618` (ранние остановки вдоль квадратичной/кубической долины касания `E02B-C11` на $r_{XY} \sim 10^{-5}..10^{-4}$, полностью коллапсирующие на ось $Z$ при ужесточении до `1e-13`).
- **Ограничение:** конечный стохастический/квазислучайный поиск не может служить доказательством глобальной полноты (полнота доказана аналитически в Теореме E02B-2).

### Контур 3 — Дискретная 3D-сетка (`buildQuotientMesh(..., 'cylinder')` + Мёллер–Трамбор)
- **Скрипт:** [`scripts/contour3_mesh_tri_intersections.ts`](scripts/contour3_mesh_tri_intersections.ts)
- **Команда запуска:**
  ```bash
  npx tsx docs/research/05_E02C_VERIFICATION/scripts/contour3_mesh_tri_intersections.ts
  ```
- **Входные параметры:** 13 обзорных конфигураций на сетке `96×16` + 3 прогона адаптивного сгущения (`60×12`, `120×24`, `240×32`) для `n = 4, W/R = 3.5, phi = 0.37, R = 2.0`.
- **Сохранённый результат:** [`results/contour3_results.json`](results/contour3_results.json)
- **Ожидаемые контрольные значения (`16/16` точных совпадений `triX`):**
  - обзорные (`96×16`): `0, 9, 0, 196, 176, 277, 0, 52, 0, 398, 728, 570, 876`;
  - сгущение (`60×12`, `120×24`, `240×32`): `392, 790, 1514`;
  - `all16ExactTriXMatch = true`;
  - подтверждённая слепая зона сетки при `W/R = 2.00, phi = 0.37`: `triX = 0` для `n = 2` и `n = 4`.
- **Ограничение:** равномерная триангуляция пропускает точечные граничные контакты при несогласованной фазе $\phi$ и вносит хордовую ошибку в классификацию `B1/B3/ANOM` у оси $Z$.

### Контур 4 — Автономная 75-значная проверка на `Python 3` (`decimal.Decimal`, `prec = 75`)
- **Скрипт:** [`scripts/contour4_high_precision_decimal.py`](scripts/contour4_high_precision_decimal.py)
- **Команда запуска:**
  ```bash
  python3 docs/research/05_E02C_VERIFICATION/scripts/contour4_high_precision_decimal.py
  ```
  *(В отличие от Контуров 1–3, Контур 4 полностью независим от репозитория и может быть запущен на любой машине с Python 3.8+ даже вне репозитория, из распакованного `MMG_E02B_E02C_RESEARCH_ARCHIVE.zip`.)*
- **Входные параметры:**
  - **Часть A (E-02B):** 7 предельных конфигураций (`n = 2..10`, включая $W/R = 2 + 10^{-8}$, $\delta/(w-R) = 10^{-7}$ и порог ортогональности $\delta_\perp = \frac{2}{\sqrt{3}}R$);
  - **Часть B (`E02B-C11`):** 7 точек при $X = 10^{-12}$, $R = 2.0$, $\phi = 0.37$, изотропия `(1, 1, 1)` и анизотропия `(1.7, 0.6, 2.3)` (как косая, так и **истинная ортогональная** проекция), $n \in \{2, 4, 6\}$, $z_0 \in \{+1.5, -1.5, +1.0, -1.0, 0\}$.
- **Сохранённый результат:** [`results/contour4_results.json`](results/contour4_results.json)
- **Ожидаемые контрольные значения:**
  - Часть A: `posDiff ~ 7.37e-74 .. 6.82e-73`, `sinAlphaErr ~ 4e-76 .. 1e-74`, в точке $\delta_\perp$: `sinAlpha = 1.0000e+0`, `absDot = 2.00e-75`;
  - Часть B (`E02B-C11`): `relErrIso = relErrAnisoOblique ∈ [9.38e-26, 3.75e-25]` (при $\zeta=0$ или $z_0=0$); `relErrAnisoOrthogonal ∈ [1.26e-25, 8.65e-25]` ($z_0 \neq 0, \zeta=0$), `5.00e-13` / `2.50e-13` ($z_0 = 0, \zeta = \pm 10^{-12}$), `orthTangentialRes ≤ 2.60e-85`.

> **Расширенное руководство и единый скрипт запуска (V2):** для пошаговой установки зависимостей с нуля, полных 13-пунктовых паспортов каждого контура, примечания по версии Python и запуска всех 6 скриптов одной командой (`bash docs/research/05_E02C_VERIFICATION/scripts/run_all_e02c_contours.sh`) см. [`E02C_REPRODUCTION_MANUAL.md`](E02C_REPRODUCTION_MANUAL.md).

---

## 3. Воспроизведение проверок целостности и тестов репозитория

### Classic R2.1 и Stage 3A (из корня репозитория)
```bash
npm run verify:baseline     # 28/28 @ 40499de4..., SHA-256 a9a454f5...087 (требует git-историю или .cache/classic-r2.1)
npm run verify:extended     # 27/27 рабочего дерева Stage 3A, SHA-256 39b670cb...a7d
npm run lint                # tsc --noEmit (0 ошибок)
npm test                    # 112/112 unit + 4/4 Stage C1.1
npm run test:grvl           # 14/14 GRVL
npm run test:e01            # 4/4 E-01
npm run test:golden         # 14/14 Golden Tests (GT-01..GT-14)
npm run build               # vite build
```

### MMG Next Tier 1 (изолированное рабочее пространство `mmg-next/`)
```bash
npm --prefix mmg-next run clean
npm --prefix mmg-next run build             # холодная сборка tsc -b
npm --prefix mmg-next run typecheck         # tsc -p tsconfig.typecheck.json --noEmit
npm --prefix mmg-next run check:boundaries  # 29 файлов, 87 импортов, 0 нарушений, 0 циклов
npm --prefix mmg-next test                  # 44/44 тестов
```

### Ограничения воспроизводимости вне полного репозитория
- При работе **только с отдельным архивом `MMG_E02B_E02C_RESEARCH_ARCHIVE.zip`** (без исходников `src/math/mobius.ts` и `src/math/topology.ts`):
  - **Контур 4 (`contour4_high_precision_decimal.py`)** воспроизводится **напрямую и полностью автономно** (`python3 ...`);
  - **Контуры 1–3** требуют исходников `src/math/mobius.ts`, `src/math/topology.ts`, `src/types.ts` и `tsx` из полного репозитория (их входные параметры и эталонные JSON-выходы полностью включены в `results/` архива);
  - `npm run verify:baseline` требует наличия git-коммита `40499de4934811c47b5932f0359c73accb1dc2ad` (локально в `.git` или в кэше `.cache/classic-r2.1`).
