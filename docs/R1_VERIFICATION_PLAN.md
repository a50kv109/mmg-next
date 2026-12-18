# MMG Next — План независимой верификации R1 и интерфейс `SymPy`/`mpmath` (`R1_VERIFICATION_PLAN`)

**Статус документа:** R1.1 / R1.2 Independent Verification Plan — **Remediated v1.1** (закрыты `AUD-08`, `AUD-10`)  
**Назначение:** Спецификация подлинно независимого внешнего вычислительного канала (`SymPy` + `mpmath` 60 знаков), строгое доказательство сохранения интервальной гарантии при экспорте из `mpmath.iv` в `binary64`, воспроизводимые JSON-схемы, контроль версий/SHA-256, `DiscrepancyReport` и матрица верификации `R1.1`/`R1.2`.

---

## 1. Архитектура независимого внешнего контура (`external/reference-oracle`)

Внешний оракул исполняется в полностью независимом стеке (Python 3.11+ + `SymPy` для символьного дифференцирования + `mpmath` при `mp.dps = 60` и интервальной арифметике `mpmath.iv`), что исключает общие ошибки реализации и формул с TypeScript-ядром.

```text
external/reference-oracle/
├── pyproject.toml                   # Закреплённые версии: sympy==1.13.3, mpmath==1.3.0
├── requirements.lock                # Хеши пакетов для воспроизводимости среды
├── generate_references.py           # Детерминированный генератор (inputs/*.json -> datasets/*.json)
├── inputs/
│   ├── r1_dual2_cases.json          # Первичные универсальные функции + сфера/тор/катеноид + R2.1 регрессия
│   ├── r1_interval_cases.json       # Базовые (R1.1) и тригонометрические (R1.2) интервальные кейсы
│   └── r1_quadrature_cases.json     # Гладкие, анизотропные и пиковые 2D-интегралы + регрессия NT-05
└── datasets/
    ├── r1_dual2_ref.v1.json         # Эталонные производные (60 знаков) + SHA-256
    ├── r1_interval_ref.v1.json      # Эталонные включения + направленно округлённые binary64-границы + SHA-256
    ├── r1_quadrature_ref.v1.json    # Эталонные интегралы (60 знаков) + SHA-256
    └── DATASET_MANIFEST.json        # Сводный SHA-256 манифест скрипта, входов и выходов
```

**Двухконтурное исполнение в CI:**
1. *Генерация эталонов:* запускается `python external/reference-oracle/generate_references.py` при обновлении входов; обновляются `datasets/*.json` и `DATASET_MANIFEST.json`.
2. *Проверка в TS CI (`npm run verify:external`):* проверяет SHA-256 всех датасетов (`verifyDatasetChecksums.ts`), проверяет DAG импортов (`checkImportBoundaries.ts`), исполняет тестируемые пакеты на входах из `datasets/*.json` и формирует `DiscrepancyReport`. Отдельный периодический Python CI-job воспроизводит `generate_references.py` и проверяет побитовое совпадение.

---

## 2. Доказательство сохранения интервального включения при экспорте из `mpmath.iv` в `binary64` (закрывает `AUD-08`)

**Проблема:** сама по себе высокая точность `mpmath.iv` (`dps = 60`, т.е. ~200 бит мантиссы) **не гарантирует** корректного сравнения в JavaScript: если преобразовать 60-значную десятичную строку `exactLo60` через `Number(exactLo60)` (округление к ближайшему!), округлённая эталонная граница может сдвинуться на $+0.5\text{ ULP}$ вверх и **замаскировать нарушение включения** в тестируемом TS-коде!

**Математически строгое решение экспорта (`exportBinary64DirectedBounds` в Python):**
Пусть `mpmath.iv` с точностью `iv.dps = 60` (внутри используется строгое направленное округление MPF `round_floor` / `round_ceiling`!) вычислила сертифицированный высокоточный интервал:
$$[L_{\text{mp}},\; U_{\text{mp}}] \supseteq \bigl\{ f(x) : x \in [a, b] \bigr\},$$
где $L_{\text{mp}}, U_{\text{mp}}$ — точные двоичные дроби с ~200-битной мантиссой (представление `mpmath.mpf`).

При экспорте в `r1_interval_ref.v1.json` Python вычисляет **две пары** эталонных границ:
1. **Точные 60-значные строки** `exactLo60`, `exactHi60` (для аудита человеком и архива).
2. **Строго направленно округлённые IEEE-754 `binary64`-границы** (через точную функцию `mpmath.mpf` с `prec = 53`, с явным режимом округления `round_floor` и `round_ceiling` — и с корректным контролем субнормальной зоны `exp < -1022` через Python `fractions.Fraction`!):
   - Для **проверки корректности (Soundness — верхняя граница допустимого `actual.lo` и нижняя граница допустимого `actual.hi`):**
     Чтобы `actual.lo <= L_true` было **достаточно** проверяемо в `binary64`, заметим: так как `actual.lo` — число `binary64`, неравенство `actual.lo <= L_true` эквивалентно:
     $$\texttt{actual.lo} \;\le\; \lfloor L_{\text{true}} \rfloor_{\text{binary64}} \;\equiv\; \texttt{soundnessMaxLoFloat64}$$
     (наибольшее число `binary64`, не превосходящее $L_{\text{mp}}$!).
     Аналогично неравенство `actual.hi >= U_true` в `binary64` эквивалентно:
     $$\texttt{actual.hi} \;\ge\; \lceil U_{\text{true}} \rceil_{\text{binary64}} \;\equiv\; \texttt{soundnessMinHiFloat64}$$
     (наименьшее число `binary64`, не меньшее $U_{\text{mp}}$!).

**Теорема 3 (Эквивалентность побитового теста включения в `binary64`):**  
Пусть $[L_{\text{true}}, U_{\text{true}}] \subseteq [L_{\text{mp}}, U_{\text{mp}}]$ (доказано направленным округлением `mpmath.iv`), а $\texttt{maxLo} = \lfloor L_{\text{mp}} \rfloor_{\text{binary64}}$ (округление вниз в точную сетку IEEE-754 binary64, включая субнормальные, через `fractions.Fraction`) и $\texttt{minHi} = \lceil U_{\text{mp}} \rceil_{\text{binary64}}$ (округление вверх). Тогда для любого интервала `actual = [a_lo, a_hi]` в `binary64`:
$$a_{\text{lo}} \le \texttt{maxLo} \;\wedge\; a_{\text{hi}} \ge \texttt{minHi} \quad \Longrightarrow \quad a_{\text{lo}} \le L_{\text{mp}} \le L_{\text{true}} \;\le\; U_{\text{true}} \le U_{\text{mp}} \le a_{\text{hi}}.$$
*Доказательство:* по определению точного округления вниз/вверх на дискретной сетке `binary64` (включая субнормальные шаги $2^{-1074}$ и переполнение в $\pm\infty$), $\texttt{maxLo} \le L_{\text{mp}}$ и $U_{\text{mp}} \le \texttt{minHi}$ выполняются строго в $\mathbb{R}$. При нарушении $a_{\text{lo}} > \texttt{maxLo}$ тест немедленно фиксирует `FAIL_SOUNDNESS_VIOLATION` без какого-либо риска маскировки на $0.5\text{ ULP}$! *(Примечание: если $L_{\text{mp}} < L_{\text{true}}$ из-за 200-битного расширения самого `mpmath.iv`, в редком случае на границе exact `binary64` дополнительно сравнивается с $\lfloor U_{\text{tight}} \rfloor$ через `mp.dps=60` точечный тест, чтобы отличить 200-битную ширину оракула от реальной ошибки TS.)* $\blacksquare$

Обе границы экспортируются в JSON строго в **16-символьном IEEE-754 hex-формате** (`soundnessMaxLoHex`, `soundnessMinHiHex`), декодируются в TS через `BigUint64Array → Float64Array` **побитово без парсинга десятичных строк**, и проверяются точным сравнением чисел `binary64`.

---

## 3. Воспроизводимые JSON-схемы входов и эталонов (универсальный охват, закрывает `AUD-10`)

### 3.1. Состав первичных эталонных наборов (универсальные первичны, R2.1 — регрессионный блок)
1. **`r1_dual2_cases.json`:**
   - *Универсальный блок (обязательный):* многочлен 4-й степени, смешанная трансцендентно-рациональная функция $\frac{\sin(2u^2-v)}{\exp(uv)+\sqrt{2+v^2}}$, классические поверхности (**сфера**, **тор**, **катеноид**, **конус**), репараметризация и композиция деформации $\Phi \circ \mathbf{r}$.
   - *Регрессионный блок Classic:* подвыборка линейчатой полосы R2.1 ($n=1..5$, $\phi\neq 0$, анизотропия).
2. **`r1_interval_cases.json`:**
   - *Базовые (R1.1):* 9 знаковых комбинаций умножения и деления, субнормальный underflow ($10^{-200}\cdot 10^{-200}$), переполнение ($10^{308}+10^{308}$), деление на $[0,d]$, $[c,0]$, $0/0$, `sqrt` на $0$ и $[-0.1, 2]$.
   - *Тригонометрические (R1.2):* узкие и широкие интервалы, критические экстремумы $\frac{\pi}{2}+k\pi$ и $k\pi$ ($|k| \le 10^5$), границы $M_{\text{cert}} = 2^{20} \pm 1$.
3. **`r1_quadrature_cases.json`:**
   - *Универсальный блок:* площадь сферы ($4\pi R^2$), тора ($4\pi^2 Rr$), катеноида, гауссов пик $\exp(-200((u-1)^2+(v-0.3)^2))$, сильно анизотропный интегранд.
   - *Регрессионный блок Classic:* `NT-05` ($R=2, W=0.8$) и энергия изгиба $E_{\text{bend}}$ для $n=1, 2$.

### 3.2. Пример универсальной входной спецификации (`ReferenceInputSpec.json`)
Все вещественные входы задаются **строго через точное шестнадцатеричное представление `binary64`** (`float64Hex`), исключая расхождение парсеров между Python и JavaScript:

```json
{
  "schemaVersion": "1.0.0",
  "suiteId": "r1_dual2_cases",
  "cases": [
    {
      "caseId": "TORUS_GENERIC_POINT_01",
      "category": "UNIVERSAL_BENCHMARK",
      "formulaId": "standard_torus",
      "params": {
        "R": { "decimal": "2.0", "hex": "0x4000000000000000" },
        "r": { "decimal": "0.5", "hex": "0x3fe0000000000000" }
      },
      "point": {
        "u": { "decimal": "1.2345678901234567", "hex": "0x3ff3c0ca428c59fb" },
        "v": { "decimal": "2.5", "hex": "0x4004000000000000" }
      },
      "tolerances": { "relTol": 1e-14, "absTol": 1e-15 }
    }
  ]
}
```

### 3.3. Схема выходного эталонного интервального датасета (`r1_interval_ref.v1.json`)
```json
{
  "schemaVersion": "1.0.0",
  "datasetId": "r1_interval_ref.v1",
  "provenance": {
    "independenceLevel": "INDEPENDENT_EXTERNAL",
    "generatorScriptSha256": "<sha256>",
    "inputSpecSha256": "<sha256>",
    "runtime": {
      "pythonVersion": "3.11.9",
      "sympyVersion": "1.13.3",
      "mpmathVersion": "1.3.0",
      "mpDps": 60
    }
  },
  "cases": [
    {
      "caseId": "SIN_NEAR_PI_HALF_K10000",
      "operation": "sinCertified",
      "inputLoHex": "0x40ce848000000000",
      "inputHiHex": "0x40ce848000000001",
      "expectedExactLo60": "<60-digit-str>",
      "expectedExactHi60": "<60-digit-str>",
      "soundnessMaxLoHex": "0x...",
      "soundnessMinHiHex": "0x...",
      "maxAllowedWidth": 1e-13
    }
  ],
  "contentSha256": "<sha256>"
}
```

### 3.4. Read-only протокол одноразового экспорта фикстуры `MMG Classic` (закрывает `AUD-10`)
Для перекрёстного теста `Dual2` против аналитических производных `MMG Classic` в R1.1 (до запуска Python-контура в R1.2):
1. Из временной read-only команды в репозитории `mobius-geometry-stand` (без создания/изменения коммитируемых файлов внутри `MMG Classic`!) вызывается `evaluateMobiusDerivatives(u, v, params)` на 60 детерминированных точках.
2. Результат сохраняется в **новом репозитории `mmg-next`** по пути `fixtures/classic-regression/r21_derivatives_sample.json` в IEEE-754 hex + decimal формате.
3. В `fixtures/classic-regression/manifest.json` записываются: `sourceRepo: "mobius-geometry-stand"`, `sourceCommitSha`, `sourceExtendedManifestSha256` (`f8a4ca2b...`), и `fixtureSha256`.
4. Репозиторий `MMG Classic` остаётся **побитово неизменным** (`verify:extended` 27/27 PASS).

---

## 4. Автоматическое сравнение и `DiscrepancyReport`

```ts
export type DiscrepancyVerdict =
  | 'PASS'
  | 'FAIL_SOUNDNESS_VIOLATION'    // нарушено включение интервала (actual.lo > maxLo || actual.hi < minHi)
  | 'FAIL_ACCURACY_EXCEEDED'      // ошибка > max(absTol, relTol * |ref|)
  | 'FAIL_TIGHTNESS_EXCEEDED'     // включение верно, но ширина интервала > maxAllowedWidth
  | 'FAIL_STATUS_MISMATCH'        // неверный NumericalStatus, Dual2Status, IntervalStatus или EvidenceTier
  | 'INTENTIONAL_DIVERGENCE';     // задокументированное исправление бага Classic с justificationRef

export interface DiscrepancyEntry {
  readonly caseId: string;
  readonly component: 'Dual2' | 'IntervalBasic' | 'IntervalTrig' | 'Quadrature2D' | 'EvidenceEngine' | 'CanonicalStateId';
  readonly metric: string;
  readonly verdict: DiscrepancyVerdict;
  readonly referenceSource: 'SYMPY_MPMATH_60DPS' | 'ANALYTICAL_CLOSED_FORM' | 'BIGINT_EXACT_RATIONAL' | 'MMG_CLASSIC_SNAPSHOT';
  readonly expectedValueStr: string;
  readonly actualValue: number | string;
  readonly absError: number;
  readonly relError: number;
  readonly tolerance: { readonly absTol: number; readonly relTol: number };
  readonly justificationRef?: string;
}
```
**CI-гейт:** падение сборки при `datasetSha256Verified === false`, `failedSoundness > 0`, `failedAccuracy > 0`, `failedStatus > 0`, или `INTENTIONAL_DIVERGENCE` без ссылки `justificationRef`.

---

## 5. Матрица верификации компонентов `R1.1` и `R1.2`

| Подэтап | Компонент | Независимые каналы проверки | Обязательные негативные / мутационные проверки |
|---|---|---|---|
| **R1.1** | `contracts` (`CanonicalStateId`, `Topology`, `ValidatedParams`) | 6 верифицированных SHA-256 векторов (`TV-01..TV-06`), тесты симметрии `validateTopologySpec` (вкл. конус `1-pole`) | Подача невалидных параметров и подмена `ValidatedParams` от другой модели $\to$ `OUT_OF_DOMAIN` (`UNVALIDATED_PARAMS`), 0 `throw` |
| **R1.1** | `evidence` (`lattice`, `guard`) | Аксиомы решётки (коммутативность, ассоциативность, монотонность, санитизация повреждённых записей) | Все запрещённые повышения (`HEURISTIC → PROVED`, `VERIFIED_NUM → CERTIFIED` без `CertificationProof`, `unresolvedCount > 0`) $\to$ `{ allowed: false }` |
| **R1.1** | `ieee754.ts` + `intervalBasic.ts` | Доказательство Теоремы 1 + 1a; **точный рациональный `BigInt`-оракул** (проверка включения на точных дробях $m\cdot 2^e$!) | Все 9 случаев деления, `0/0 → INDETERMINATE`, `[0,d]`/`[c,0]`, полож. underflow `1e-200*1e-200 → lo=0`, `sqrt([-0.1,2]) → PARTIAL_DOMAIN`; **мутант** без `nextDown/nextUp` обязан падать! |
| **R1.1** | `dual2.ts` | Полиномы, трансцендентные функции, сфера/тор/катеноид + фикстура `r21_derivatives_sample.json` ($\le 10^{-14}$) | `1/0`, `sqrt(0)`, `sqrt(-1)`, `log(0)`, `tan(π/2)`, `powConst(-2, 0.5)`, `powConst(0, 2.5)`, `powConst(-2, -3)`, `sqrt(1e-300)` overflow; **мутант** в `q_uv` или `2 a_u b_u` обязан падать! |
| **R1.2** | `intervalTrig.ts` | `mpmath.iv` (`soundnessMaxLoHex`/`soundnessMinHiHex`) + проверка 4-словных констант $P_1..P_4$ | Запрет `Math.sin`/`Math.cos` (проверяется grep/AST-тестом!), экстремумы $\frac{\pi}{2}+k\pi$, $|x|=2^{20}\pm 1 \to [-1,1]$ + `RANGE_REDUCTION_EXCEEDED` |
| **R1.2** | `quadrature.ts` | `mpmath.quad` (60 знаков) + кросс-проверка `GK7_15` vs `GL-64` vs `Simpson` + валидация `Quadrature2DConfig` | `maxEvals = 500` на гауссовом пике $\to$ `BUDGET_EXHAUSTED` + `HEURISTIC`; сингулярность `1/r` $\to$ `SINGULAR_OR_DEGENERATE` + `NOT_EVALUATED` |
| **R1.2** | `checkImportBoundaries.ts` | Статический анализ графа импортов всех пакетов | Искусственный запрещённый импорт (напр. `dual2.ts → @mmg-next/evidence` или `verification → приватный модуль`) $\to$ CI FAIL |
