# MMG Next — Численный фундамент и `Interval Arithmetic Contract` (`R1_NUMERICAL_FOUNDATION`)

**Статус документа:** R1.1 / R1.2 Numerical Foundation Specification — **Remediated v1.1** (закрыты `AUD-02`, `AUD-07`, `AUD-09`)  
**Назначение:** Строгая математическая спецификация интервальной арифметики в среде IEEE-754 `binary64` (JavaScript) с доказательством гарантии включения для каждой операции, однозначными таблицами деления и знаков, точным отображением в `ComputeResult`/`EvidenceRecord`, верифицированной 4-словной редукцией Коди–Уэйта для `sinCertified`/`cosCertified` (R1.2) и адаптивной 2D-квадратурой `GK7_15` (R1.2).

---

## 1. `Interval Arithmetic Contract` — строгий анализ в IEEE-754 / ECMAScript

### 1.1. Что гарантирует и чего НЕ гарантирует ECMAScript
- **ГАРАНТИРОВАНО стандартом (ECMAScript §6.1.6.1, §21.3.2.32):** операции `+`, `-`, `*`, `/` и `Math.sqrt` обязаны давать точно округлённый (**correctly rounded**, $\le \frac{1}{2}\operatorname{ulp}$) результат IEEE-754 `binary64` в режиме **Round-to-Nearest, Ties-to-Even (RN)** для всех нормальных, субнормальных ($\eta = 2^{-1074} = \texttt{Number.MIN\_VALUE}$), $\pm 0$, переполнений в $\pm\infty$ и `NaN`.
- **НЕ ГАРАНТИРОВАНО стандартом:** `Math.sin`, `Math.cos`, `Math.tan`, `Math.exp`, `Math.log`, `Math.atan2` являются *implementation-approximated* (нет стандартной границы ULP). Следовательно, **нативные `Math.*` трансцендентные функции категорически запрещены для статуса `CERTIFIED`**.

### 1.2. Строгие примитивы направленного округления (`nextDown` / `nextUp`) и Теорема 1

Определим точные битовые операции соседнего `binary64` через `ArrayBuffer(8)` + `Float64Array` + `BigUint64Array`:
- `nextUp(x)`: `NaN → NaN`, `+∞ → +∞`, `-∞ → -MAX_VALUE`, `±0 → +MIN_VALUE`, `-MIN_VALUE → +0`; для конечных $x > 0$ — битовое `+1n`; для $x < 0$ — битовое `-1n`.
- `nextDown(x) = -nextUp(-x)` (с нормализацией `-0 → +0`).

**Теорема 1 (Безусловное внешнее округление для точно округлённых операций IEEE-754):**  
Пусть $x \in \mathbb{R}$ — точное вещественное значение операции $\circ \in \{+, -, *, /, \sqrt{\cdot}\}$ на конечных `binary64`-операндах, а $y = \operatorname{RN}(x)$ — результат в JavaScript. Тогда:
1. При конечном $y$: $\operatorname{nextDown}(y) \le x \le \operatorname{nextUp}(y)$ безусловно для всех нормальных, субнормальных чисел и $y = \pm 0$ (включая постепенный underflow $|x| < 2^{-1075} \implies y=0 \implies x \in [-2^{-1074}, +2^{-1074}]$).
2. При переполнении $y = +\infty$: $\texttt{MAX\_VALUE} = \operatorname{nextDown}(+\infty) \le x \le +\infty$; при $y = -\infty$: $-\infty \le x \le -\texttt{MAX\_VALUE} = \operatorname{nextUp}(-\infty)$.
3. **Теорема 1a (Сохранение знака при положительном/отрицательном underflow — закрывает `AUD-02`):**  
   Если из знаков операндов математически известно, что точный результат удовлетворяет $x \ge 0$ (например, произведение или частное двух неотрицательных или двух неположительных чисел, либо `sqr`, либо `sqrt`), то нижняя граница **доказательно сужается** до:
   $$\underline{y} = \max\bigl(0,\; \operatorname{nextDown}(y)\bigr) \;\le\; x.$$
   Аналогично, если математически $x \le 0$, то верхняя граница доказательно сужается до $\overline{y} = \min(0, \operatorname{nextUp}(y)) \ge x$.  
   *Следствие:* при умножении $[10^{-200}, 10^{-200}] \cdot [10^{-200}, 10^{-200}]$ ($y = +0$) получаем $[0, +2^{-1074}]$ (а **не** $[-2^{-1074}, +2^{-1074}]$!), что сохраняет строгое включение и исключает ложный `PARTIAL_DOMAIN_CLIPPED` в последующем `sqrt`. $\blacksquare$

---

### 1.3. Типы интервалов, `Vec3IntervalResult` и связь с `ComputeResult` / `EvidenceRecord` (закрывает `AUD-02`)

```ts
export type IntervalCertification = 'CERTIFIED' | 'UNCERTIFIED_FALLBACK' | 'UNKNOWN';

export type IntervalStatus =
  | 'VALID'                     // непустой интервал (конечный или с валидной бесконечной границей при OVERFLOW_BOUND)
  | 'PARTIAL_DOMAIN'            // часть входного интервала вне области (напр. sqrt([-0.1, 2])) — включение неполно!
  | 'EMPTY'                     // область пуста (напр. sqrt([-2, -1]), деление на [0, 0])
  | 'INDETERMINATE';            // математическая неопределённость (0/0, 0*∞, ∞-∞, NaN на входе)

export type IntervalFlag =
  | 'EXACT'
  | 'OVERFLOW_BOUND'            // граница ушла в ±Infinity (включение сохраняется, но интервал некомпактен)
  | 'SUBNORMAL_UNDERFLOW'       // результат попал в зону субнормальных чисел или 0 при ненулевых операндах
  | 'ZERO_IN_DIVISOR'           // 0 ∈ [c, d] (граница или внутренность знаменателя)
  | 'PARTIAL_DOMAIN_CLIPPED'    // отсечена недопустимая часть домена
  | 'EMPTY_DOMAIN'              // пустая область
  | 'RANGE_REDUCTION_EXCEEDED'  // |x| > M_cert в sin/cos -> возвращено тривиальное [-1, 1]
  | 'INDETERMINATE_OPERATION';  // 0/0, 0*∞, ∞-∞, NaN

export interface Interval {
  readonly lo: number; // гарантировано lo <= hi (ни один не является NaN)
  readonly hi: number;
}

export interface IntervalResult {
  readonly status: IntervalStatus;
  readonly interval: Interval | null; // строго null при status === 'EMPTY' или 'INDETERMINATE'
  readonly certification: IntervalCertification;
  readonly flags: readonly IntervalFlag[];
}

export interface Vec3IntervalResult {
  readonly ok: boolean;               // true iff x,y,z все VALID
  readonly status: NumericalStatus;   // маппинг по таблице ниже
  readonly x: IntervalResult;
  readonly y: IntervalResult;
  readonly z: IntervalResult;
  readonly certification: IntervalCertification; // min(x.cert, y.cert, z.cert)
  readonly flags: readonly IntervalFlag[];       // объединённый дедуплицированный список
}
```

**Закон композиции `IntervalFlag` и статусов в цепочках операций (`mergeIntervalContext`):**
1. При подаче `IntervalResult` на вход бинарной операции `op(A, B)`:
   - `flags` объединяются (без дубликатов; флаг `'EXACT'` сохраняется, только если обе входные и сама операция точны);
   - `certification` берётся по минимуму: `'UNKNOWN' < 'UNCERTIFIED_FALLBACK' < 'CERTIFIED'`;
   - если хотя бы один вход имеет `status === 'INDETERMINATE'` $\implies$ немедленный возврат `{ status: 'INDETERMINATE', interval: null, certification: 'UNKNOWN', flags }`;
   - если хотя бы один вход имеет `status === 'EMPTY'` $\implies$ немедленный возврат `{ status: 'EMPTY', interval: null, certification: 'CERTIFIED', flags }` *(пустота образа доказана, если входы сертифицированы!)*;
   - если хотя бы один вход имеет `status === 'PARTIAL_DOMAIN'` $\implies$ результат вычисляется по обрезанному интервалу, но сохраняет `status: 'PARTIAL_DOMAIN'` и понижает `certification` до `'UNKNOWN'`.
2. **Точное отображение `IntervalResult / Vec3IntervalResult → ComputeResult<T>` и `EvidenceRecord`:**
   | `IntervalStatus` | `IntervalCertification` | `ComputeResult.status` | `EvidenceRecord.tier` |
   |---|---|---|---|
   | `VALID` (все границы конечны) | `CERTIFIED` | `'OK'` | `'CERTIFIED'` *(с `CertificationProof`)* |
   | `VALID` (есть `OVERFLOW_BOUND`, т.е. `±∞`) | `CERTIFIED` | `'DEGRADED_CONDITIONING'` | `'CERTIFIED'` *(с ограничением `NON_COMPACT_OVERFLOW_BOUND`)* |
   | `VALID` | `UNCERTIFIED_FALLBACK` | `'OK'` | `'HEURISTIC'` |
   | `VALID` | `UNKNOWN` | `'UNKNOWN'` | `'NOT_EVALUATED'` |
   | `PARTIAL_DOMAIN` | `UNKNOWN` | `'UNKNOWN'` | `'NOT_EVALUATED'` *(с `PARTIAL_DOMAIN_CLIPPED`)* |
   | `EMPTY` | `CERTIFIED` | `'OUT_OF_DOMAIN'` | `'CERTIFIED'` *(доказана пустота образа)* |
   | `INDETERMINATE` | `UNKNOWN` | `'UNKNOWN'` | `'NOT_EVALUATED'` |

---

### 1.4. Однозначные правила базовых операций `R1.1` (включая все 9 случаев деления!)

Обозначим: $\operatorname{down}(y) = \operatorname{nextDown}(y)$, $\operatorname{up}(y) = \operatorname{nextUp}(y)$; $\operatorname{down}_+(y) = \max(0, \operatorname{nextDown}(y))$ при известном $x \ge 0$; $\operatorname{up}_-(y) = \min(0, \operatorname{nextUp}(y))$ при известном $x \le 0$.

1. **Сложение** $[a, b] + [c, d]$:
   - Неопределённость $(-\infty) + (+\infty)$ или $(+\infty) + (-\infty)$ $\implies$ `INDETERMINATE` (`INDETERMINATE_OPERATION`, `UNKNOWN`).
   - Иначе: `lo = (a === -∞ || c === -∞) ? -∞ : down(a + c)`, `hi = (b === +∞ || d === +∞) ? +∞ : up(b + d)`.
   - При переполнении конечных входов в `±∞` добавляется флаг `OVERFLOW_BOUND` (заметим: `lo` при `a+c = +∞` равно `down(+∞) = MAX_VALUE`, а `hi = +∞`, что даёт строгое включение $[\texttt{MAX\_VALUE}, +\infty]$!).
2. **Вычитание** $[a, b] - [c, d]$: определяется как $[a, b] + [-d, -c]$ (при конечных точечных $a=b=c=d$ возвращается точный $[0, 0]$ с флагом `EXACT`).
3. **Умножение** $[a, b] \cdot [c, d]$:
   - Если один интервал содержит $0$ (либо вырожден в $[0,0]$), а другой неограничен ($\pm\infty$) $\implies$ **строго `INDETERMINATE`** (`INDETERMINATE_OPERATION`, `UNKNOWN`), так как предел вида $0 \cdot \infty$ не определён!
   - Для конечных (или однополярно бесконечных без нуля) интервалов используется классическая **9-случайная таблица знаков** (с сохранением знака по Теореме 1a!):
     - Например, при $a \ge 0, c \ge 0$: `lo = (a === 0 || c === 0) ? 0 : down_+(a * c)`, `hi = (b === 0 || d === 0) ? 0 : up(b * d)` (если `a>0, c>0` и `a*c === 0`, ставится `SUBNORMAL_UNDERFLOW`, а `lo = 0` сохраняет знак!).
     - При $a < 0 < b$ и $c < 0 < d$: `lo = min(down(a * d), down(b * c))`, `hi = max(up(a * c), up(b * d))`.
4. **Возведение в квадрат** $\operatorname{sqr}([a, b])$:
   - $a \ge 0$: `[a === 0 ? 0 : down_+(a * a), up(b * b)]`;
   - $b \le 0$: `[b === 0 ? 0 : down_+(b * b), up(a * a)]`;
   - $a < 0 < b$: `[0, up(max(a * a, b * b))]` (нижняя граница точный `0`).
5. **Квадратный корень** $\sqrt{[a, b]}$:
   - $b < 0$ $\implies$ `EMPTY` (`EMPTY_DOMAIN`, `CERTIFIED`);
   - $a < 0 \le b$ $\implies$ `PARTIAL_DOMAIN` (`PARTIAL_DOMAIN_CLIPPED`, `certification: 'UNKNOWN'`, `interval: [0, b === 0 ? 0 : up(Math.sqrt(b))]`);
   - $a \ge 0$ $\implies$ `VALID` (`CERTIFIED`, `interval: [a === 0 ? 0 : down_+(Math.sqrt(a)), b === 0 ? 0 : up(Math.sqrt(b))]`).

#### Однозначный алгоритм интервального деления $[a, b] / [c, d]$ (закрывает `AUD-02` п. 3–7)

> **ЗАПРЕТ:** Формула $[a, b] \cdot [1/d, 1/c]$ **запрещена**, так как промежуточное обращение $1/d$ переполняется или обнуляется на экстремальных масштабах (напр. $10^{-310}/10^{-310} = 1$). Используется **исключительно прямое деление концов** с применением Теоремы 1 и 1a!

**Семантика `0/0` (строго фиксируется):**  
В MMG Next принята **строгая семантика частичной функции** (в отличие от set-closure IEEE-1788 `trv`): если $0 \in [a, b]$ **и** $0 \in [c, d]$ (одновременный нуль числителя и знаменателя), операция возвращает `status: 'INDETERMINATE'`, `interval: null`, `certification: 'UNKNOWN'`, `flags: ['ZERO_IN_DIVISOR', 'INDETERMINATE_OPERATION']`. *(Обоснование: в геометрических вычислениях $0/0$ сигнализирует о возможной устранимой или истинной сингулярности, которую нельзя молча подменять `[-∞, +∞]` без анализа.)* Аналогично $\pm\infty / \pm\infty$ $\implies$ `INDETERMINATE`.

**Полная таблица всех 9 комбинаций знаков $[a, b]$ и $[c, d]$ (для непустых интервалов, исключая $\infty/\infty$):**

| # | Числитель $[a, b]$ | Знаменатель $[c, d]$ | `IntervalStatus` | Границы `[lo, hi]` | `certification` и флаги |
|---|---|---|---|---|---|
| **1** | $a \ge 0$ (неотриц.) | $c > 0$ (строго полож.) | `VALID` | `[a === 0 ? 0 : down_+(a / d), b === 0 ? 0 : up(b / c)]` | `CERTIFIED` (+ `OVERFLOW_BOUND` / `SUBNORMAL_UNDERFLOW` при необходимости) |
| **2** | $a < 0 < b$ (пересек. 0) | $c > 0$ | `VALID` | `[down(a / c), up(b / c)]` | `CERTIFIED` |
| **3** | $b \le 0$ (неполож.) | $c > 0$ | `VALID` | `[a === 0 ? 0 : down(a / c), b === 0 ? 0 : up_-(b / d)]` | `CERTIFIED` |
| **4** | $a \ge 0$ | $d < 0$ (строго отриц.) | `VALID` | `[b === 0 ? 0 : down(b / d), a === 0 ? 0 : up_-(a / c)]` | `CERTIFIED` |
| **5** | $a < 0 < b$ | $d < 0$ | `VALID` | `[down(b / d), up(a / d)]` | `CERTIFIED` |
| **6** | $b \le 0$ | $d < 0$ | `VALID` | `[b === 0 ? 0 : down_+(b / c), a === 0 ? 0 : up(a / d)]` | `CERTIFIED` |
| **7a** | Любой | $c = 0 \wedge d = 0$ (`[0, 0]`) | `EMPTY` *(если $0 \notin [a,b]$)* / `INDETERMINATE` *(если $0 \in [a,b]$)* | `null` | `EMPTY_DOMAIN` + `ZERO_IN_DIVISOR` (или `INDETERMINATE_OPERATION` при $0 \in [a,b]$) |
| **7b** | $a > 0$ (строго полож.) | $c = 0 < d$ (`[0, d]`) | `VALID` | `[down_+(a / d), +Infinity]` | `CERTIFIED`, `['ZERO_IN_DIVISOR', 'OVERFLOW_BOUND']` *(правый луч строго охватывает $\{x/y: y \in (0,d]\}$)* |
| **7c** | $b < 0$ (строго отриц.) | $c = 0 < d$ (`[0, d]`) | `VALID` | `[-Infinity, up_-(b / d)]` | `CERTIFIED`, `['ZERO_IN_DIVISOR', 'OVERFLOW_BOUND']` |
| **8a** | $a > 0$ | $c < 0 = d$ (`[c, 0]`) | `VALID` | `[-Infinity, up_-(a / c)]` | `CERTIFIED`, `['ZERO_IN_DIVISOR', 'OVERFLOW_BOUND']` |
| **8b** | $b < 0$ | $c < 0 = d$ (`[c, 0]`) | `VALID` | `[down_+(b / c), +Infinity]` | `CERTIFIED`, `['ZERO_IN_DIVISOR', 'OVERFLOW_BOUND']` |
| **8c** | $0 \in [a, b]$ ($a \le 0 \le b$) | $0 \in [c, d]$ (любой из `[0,d]`, `[c,0]`, $c<0<d$) | **`INDETERMINATE`** | `null` | **`UNKNOWN`**, `['ZERO_IN_DIVISOR', 'INDETERMINATE_OPERATION']` *(семантика $0/0$!)* |
| **9** | $a > 0$ или $b < 0$ ($0 \notin [a,b]$) | $c < 0 < d$ (строго пересекает 0) | `VALID` *(в R1.1: единый интервал)* | `[-Infinity, +Infinity]` *(в R4 дополняется `divSplit`: два луча $(-\infty, \dots] \cup [\dots, +\infty)$)* | `CERTIFIED` как включение, но с `['ZERO_IN_DIVISOR', 'OVERFLOW_BOUND']` *(вышестоящий решатель R4 либо расщепляет интервал, либо возвращает `UNKNOWN`)* |

*Проверка доказательства включения:* в строках 1–6 функция $(x, y) \mapsto x/y$ монотонна по обеим переменным на $[a,b]\times[c,d]$ ($0 \notin [c,d]$), экстремумы достигаются строго в указанных углах прямоугольника, а `down`/`up` (Теорема 1 + 1a) гарантируют строгое внешнее округление. В строках 7b, 7c, 8a, 8b, 9 бесконечные лучи строго содержат весь образ при $y \neq 0$. В строке 8c ($0/0$) операция честно переводится в `INDETERMINATE` (`UNKNOWN`). $\blacksquare$

---

## 2. Сертифицированная интервальная тригонометрия `R1.2` (`sinCertified` / `cosCertified`) — закрывает `AUD-07`

### 2.1. Почему 2-словная редукция недостаточна и доказательство 4-словной редукции Коди–Уэйта

Для редукции аргумента $x = k\cdot \frac{\pi}{2} + r$ ($k = \operatorname{round}(x / (\pi/2)) \in \mathbb{Z}$, $|r| \le \frac{\pi}{4}$) с 2-словным $\pi/2 = P_{\text{hi}} + P_{\text{lo}}$ умножение $k \cdot P_{\text{hi}}$ теряет точность в `binary64`, как только $P_{\text{hi}}$ имеет $> 53 - \lceil\log_2|k|\rceil$ значащих бит (уже при $|x| \sim 10^4$ ошибка превышает $10^{-12}$!).

**Условие точной сертификации редукции Коди–Уэйта в IEEE-754 `binary64`:**  
Разложим $\frac{\pi}{2} = 1.921\text{fb}54442\text{d}18469898\text{cc}51701\text{b}839\text{a}2\ldots_{16}$ на **4 точных слова `binary64`**, каждое из которых имеет **не более 25 значащих бит мантиссы** (вычислено и проверено побитово):
$$\begin{aligned}
P_1 &= \texttt{0x3ff921fb50000000} = 1.5707963109016418 \quad (\text{25 бит}), \\
P_2 &= \texttt{0x3e5110b440000000} = 1.5893252935939017\cdot 10^{-8} \quad (\le 24\text{ бита}), \\
P_3 &= \texttt{0x3ce08d3120000000} = 1.8375890629155006\cdot 10^{-15} \quad (\le 24\text{ бита}), \\
P_4 &= \texttt{0x3b6198a2e0000000} = 1.1644211738899070\cdot 10^{-22} \quad (\le 24\text{ бита}),
\end{aligned}$$
с точным остатком $\delta_\pi = \frac{\pi}{2} - (P_1 + P_2 + P_3 + P_4) \approx 8.478428\cdot 10^{-32} \in \bigl(0,\; 2^{-103}\bigr)$.

**Теорема 2 (Гарантия точности редукции для $|x| \le M_{\text{cert}} = 2^{20}$):**  
1. При $|x| \le 2^{20}$ выполнено $|k| = |\operatorname{round}(x/(\pi/2))| \le 667\,522 < 2^{20}$ (максимум 20 бит).
2. Так как $20 + 25 = 45 \le 53$, **все четыре произведения `k * P1`, `k * P2`, `k * P3`, `k * P4` вычисляются в IEEE-754 `binary64` АБСОЛЮТНО ТОЧНО (0 бит ошибки округления!)**.
3. Последовательное вычитание в сертифицированной базовой интервальной арифметике `R1.1`:
   $$[r] = \bigl(((( [x,x] - [k P_1, k P_1] ) - [k P_2, k P_2] ) - [k P_3, k P_3] ) - [k P_4, k P_4] \bigr) - [\Delta_{\text{rem}}],$$
   где $[\Delta_{\text{rem}}] = [0,\; \operatorname{up}(k \cdot 2^{-103})]$ при $k \ge 0$ (и $[\operatorname{down}(k \cdot 2^{-103}),\; 0]$ при $k < 0$), **строго включает** точное вещественное $r = x - k\frac{\pi}{2}$ по Теореме 1.
4. Максимальная ширина редуцированного интервала $[r]$ на всём диапазоне $|x| \le 2^{20}$ составляет $\le 10^{-14}$!
5. **Ограничение области применимости:** при $|x| > M_{\text{cert}} = 2^{20}$ (или нецелом/переполненном $k$) редукция **не выполняется** — алгоритм немедленно возвращает безопасное включение $[-1, +1]$ с флагом `RANGE_REDUCTION_EXCEEDED` и `certification: 'CERTIFIED'` (как тривиальная математическая оценка $|\sin x| \le 1$, которая при необходимости узких границ переводит вышестоящий решатель в `UNKNOWN`).

### 2.2. Полиномиальная оценка, остаток Лагранжа и монотонность по концам

Чтобы **полностью исключить dependency problem** при оценке интервала $[a, b]$:
1. Если $b - a \ge 2\pi$ (проверяется через нижнюю границу $2\pi_{\text{lo}} = 6.283185307179586$): немедленно возвращается $[-1, +1]$ (`CERTIFIED`).
2. Иначе редуцируются **точечные концы** $a$ и $b$ отдельно: $(k_a, [r_a])$ и $(k_b, [r_b])$.
3. На редуцированном точечном интервале $[r] \subseteq [-\frac{\pi}{4}-\varepsilon, +\frac{\pi}{4}+\varepsilon]$ (гарантировано $|r| \le 0.79$) вычисляются полиномы Тейлора в сертифицированной базовой арифметике R1.1 (схема Горнера по $r^2$):
   - $T_{\sin, 15}(r) = r\sum_{j=0}^{7} (-1)^j \frac{r^{2j}}{(2j+1)!}$ с **доказанным остатком Лагранжа**:
     $$|R_{\sin, 15}(r)| \le \frac{0.79^{17}}{17!} < 5.14 \cdot 10^{-17} < 2^{-54};$$
   - $T_{\cos, 16}(r) = \sum_{j=0}^{8} (-1)^j \frac{r^{2j}}{(2j)!}$ с **доказанным остатком Лагранжа**:
     $$|R_{\cos, 16}(r)| \le \frac{0.79^{18}}{18!} < 2.26 \cdot 10^{-18} < 2^{-58}.$$
   *(Все коэффициенты $1/(2j+1)!$ и $1/(2j)!$ представляются их сертифицированными 1-ULP интервалами `[c_lo, c_hi]`, вычисленными в `mpmath`!)*
4. **Монотонное восстановление оболочки на $[a, b]$:**
   - по квадрантам $k_a \bmod 4$ и $k_b \bmod 4$ получаются сертифицированные точечные значения $S(a) = [s_{a,\text{lo}}, s_{a,\text{hi}}]$ и $S(b) = [s_{b,\text{lo}}, s_{b,\text{hi}}]$;
   - итоговая нижняя граница $\min(s_{a,\text{lo}}, s_{b,\text{lo}})$ опускается до $-1$, если между $(k_a, r_a)$ и $(k_b, r_b)$ лежит точка минимума функции (проверяется через целочисленную разность $k_b - k_a$ и знаки границ $r_a, r_b$ с консервативным включением граничных случаев!); аналогично верхняя граница поднимается до $+1$ при наличии точки максимума;
   - итоговый интервал клиппируется по глобальной теореме $[-1, +1]$: `lo = max(-1, lo)`, `hi = min(1, hi)`.

*Результат:* 100% математически доказанное включение в чистом JavaScript без обращения к нативному `Math.sin`/`Math.cos`, с шириной $\le 10^{-13}$ для любых точечных аргументов $|x| \le 2^{20}$.

---

## 3. Спецификация адаптивной 2D-квадратуры `R1.2` (закрывает `AUD-09`)

1. **Два независимых канала интегрирования:**
   - основной: адаптивный тензорный **Гаусс–Кронрод `GK7_15`** ($G_7 \otimes G_7$ вложен в $K_{15} \otimes K_{15}$, 225 вычислений `f` на ячейку);
   - контрольные (для кросс-проверки V2): фиксированные **Гаусс–Лежандр (`GL-32 / 64`)** и **2D Симпсон**.
2. **Точная формула анизотропного выбора оси деления (0 лишних вычислений `f`!):**
   На ячейке $B = [u_0, u_1] \times [v_0, v_1]$, используя уже вычисленную матрицу $15\times 15$ значений $f(u_i, v_j)$, вычисляем четыре оценки:
   $$I_{K,K} = (K_{15} \otimes K_{15})(B), \quad I_{G,G} = (G_7 \otimes G_7)(B), \quad I_{G,K} = (G_7 \otimes K_{15})(B), \quad I_{K,G} = (K_{15} \otimes G_7)(B).$$
   Общая оценка ошибки ячейки: $E_B = \max\bigl(|I_{K,K} - I_{G,G}|,\; |I_{K,K} - I_{G,K}|,\; |I_{K,K} - I_{K,G}|\bigr)$.
   Направленные 1D-ошибки:
   $$E_u = |I_{K,K} - I_{G,K}|, \qquad E_v = |I_{K,K} - I_{K,G}|.$$
   Если $E_u \ge E_v$, ячейка делится пополам по оси $u$, иначе — по оси $v$.
3. **Валидация `Quadrature2DConfig`:**
   - `absTol >= 0`, `relTol >= 0`, `absTol + relTol > 0`, `relTol >= 1e-15` (иначе недостижимо в `binary64`), `maxEvals >= 225` (минимум 1 ячейка `GK7_15`), `maxDepth >= 1 && maxDepth <= 32`, конечный прямоугольник $u_1 > u_0, v_1 > v_0$. При нарушении $\implies$ немедленный `OUT_OF_DOMAIN` (`NOT_EVALUATED`).
4. **Статусы завершения и `EvidenceRecord`:**
   - сходимость $\sum E_B \le \max(\text{absTol}, \text{relTol}\cdot |\sum I_B|)$ $\implies$ `status: 'OK'`, `evidence.tier: 'VERIFIED_NUM'`, `errorBound: sum(E_B)`;
   - исчерпание `maxEvals` или `maxDepth` $\implies$ `status: 'BUDGET_EXHAUSTED'`, `evidence.tier: 'HEURISTIC'`;
   - любой `NaN`/`±Infinity` от подынтегральной функции $\implies$ `status: 'SINGULAR_OR_DEGENERATE'`, `evidence.tier: 'NOT_EVALUATED'`.
5. **Узлы и веса `GK7_15`:** хранятся в коде в виде 17-значных литералов (проверенных побитово против `mpmath` 60 знаков на CI).

### 3.1. Политика контроля численной обусловленности
Запрещены любые размерные абсолютные пороги (`1e-14`, `1e-24`, `1e-30`) в геометрических предикатах; применяются строго безразмерные $\sin\psi = J/\sqrt{EG}$, $\kappa(I) = \lambda_{\max}^2 / D$ и относительные допуски $\frac{\|a-b\|}{\max(\|a\|,\|b\|,\text{scale})}$.
