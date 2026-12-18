# MMG Next — Математические контракты и спецификация `Dual2` (`R1_MATHEMATICAL_CONTRACTS`)

**Статус документа:** R1.1 Mathematical Contracts Specification — **Remediated v1.1** (закрыты `AUD-01`, `AUD-03`, `AUD-04`, `AUD-05`, `AUD-06`)  
**Архитектурный постулат:** Одно универсальное математическое ядро (`mmg-next`) $\to$ множество подключаемых геометрических моделей $\to$ множество специализированных исследовательских стендов. Начальная область R1 — параметрические 2-поверхности в $\mathbb{R}^3$ (`manifoldDimension = 2`, `ambientDimension = 3`) с явным заделом под расширение на кривые и тела без переписывания численного и доказательного фундамента.

---

## 1. Единая модель ошибок, доменов и неопределённости

В **MMG Next** действует жёсткое правило тотальности: **ни одна публичная математическая функция не бросает неконтролируемые исключения на штатных или граничных математических входах** и никогда не маскирует математическую ошибку тихим `NaN`.

```ts
export const CONTRACT_VERSION = '1.0.0' as const;

export type NumericalStatus =
  | 'OK'                        // вычисление выполнено без деградации и особых точек
  | 'DEGRADED_CONDITIONING'     // результат корректен, но высокое kappa(I) / потеря значащих цифр
  | 'SINGULAR_OR_DEGENERATE'    // локальная потеря гладкости/ранга (1/0, sqrt'(0), J=0, overflow производных)
  | 'OUT_OF_DOMAIN'             // вход вне области определения (NaN, log(<=0), конфликт параметров)
  | 'BUDGET_EXHAUSTED'          // исчерпан лимит итераций / разбиений / времени
  | 'UNKNOWN';                  // алгоритм не смог доказать результат; запрещено подменять положительным вердиктом

export interface DomainError {
  readonly code:
    | 'NON_FINITE_INPUT'
    | 'PARAMETER_OUT_OF_RANGE'
    | 'TOPOLOGY_PARAM_CONFLICT'
    | 'INVALID_DOMAIN_BOUNDS'
    | 'INVALID_TOPOLOGY_SPEC'
    | 'DISCONTINUOUS_SEAM'
    | 'UNVALIDATED_PARAMS';
  readonly field?: string;
  readonly message: string;
}

export interface ComputeResult<T> {
  readonly ok: boolean;
  readonly status: NumericalStatus;
  readonly value: T | null;
  readonly errors: readonly DomainError[];
  readonly warnings: readonly string[];
  readonly evidence: EvidenceRecord;
}
```

**Правила разделения штатных отказов и программных инвариантов (закрывает `AUD-04`):**
1. **Штатные математические и доказательные отказы** (невалидные параметры, выход за домен, сингулярность, нехватка сертификата, попытка недопустимого повышения `EvidenceTier`) обрабатываются **исключительно через типизированный возврат** (`ComputeResult<T>`, `Dual2`, `Vec3Dual2Result`, `IntervalResult`, `Vec3IntervalResult`, `PromotionResult`) — **без `throw`**.
2. **Исключения (`throw`)** допускаются **только** для ошибок программирования (нарушение внутреннего контракта, например передача `null`/`undefined` в обход типов TypeScript или прямой вызов `assertValidEvidenceInvariant` в тестах). Математическая неопределённость никогда не выражается через `throw`.
3. **Распространение `UNKNOWN`:** если подсолвер вернул `BUDGET_EXHAUSTED`, `UNKNOWN` или `OUT_OF_DOMAIN`, любой вышестоящий универсальный квантор («всюду регулярно», «глобально вложено») обязан сохранить `UNKNOWN` и не имеет права выдать `EMBEDDED` / `REGULAR_IMMERSION`.

---

## 2. Базовые математические контракты R1.1

### 2.1. `ParameterDomainSpec` (параметрическая область $\Omega$)
```ts
export type BoundarySide = 'uMin' | 'uMax' | 'vMin' | 'vMax';

export interface ParameterDomainSpec {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly kind: 'rectangle';
  readonly uMin: number; // строго конечное, uMin < uMax
  readonly uMax: number;
  readonly vMin: number; // строго конечное, vMin < vMax
  readonly vMax: number;
}
```
*Изменение (`AUD-05`):* поле `poleSides` удалено из `ParameterDomainSpec` во избежание дублирования с топологией. Параметрическая область описывает **только геометрию прямоугольника** $\Omega = [u_{\min}, u_{\max}] \times [v_{\min}, v_{\max}] \subset \mathbb{R}^2$; все правила отождествления точек и схлопывания сторон принадлежат исключительно `QuotientTopologySpec`.

### 2.2. `QuotientTopologySpec` — универсальные посторонние правила идентификации (закрывает `AUD-05`)

Чтобы без конфликтов описывать как поверхности с 0, 1 или 2 полюсами (сфера, **однополюсный конус**), так и поверхности со склейкой противоположных сторон (цилиндр/аннулюс, лента Мёбиуса, тор, бутылка Клейна, проективная плоскость $\mathbb{R}P^2$, диск), правила задаются **отдельно для каждой из 4 сторон прямоугольника**:

```ts
export type EdgeTopologyRule =
  | { readonly kind: 'FREE_BOUNDARY' }
  | { readonly kind: 'POLE_COLLAPSE' } // вся сторона стягивается в одну точку фактор-пространства
  | {
      readonly kind: 'IDENTIFIED';
      readonly partner: BoundarySide;  // строго противоположная сторона (uMin<->uMax или vMin<->vMax)
      readonly orientationSign: 1 | -1; // +1: сохраняет направление поперечной координаты (periodic);
                                        // -1: обращает поперечную координату (antiperiodic)
    };

export interface QuotientTopologyData {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly id: string; // декларативный идентификатор, напр. 'cone-single-pole', 'torus-t2', 'sphere-s2', 'mobius-band'
  readonly sides: {
    readonly uMin: EdgeTopologyRule;
    readonly uMax: EdgeTopologyRule;
    readonly vMin: EdgeTopologyRule;
    readonly vMax: EdgeTopologyRule;
  };
  readonly intrinsicInvariants: {
    readonly components: number;
    readonly boundaryComponents: number; // 0 (тор/сфера/Клейн/RP2), 1 (диск/конус/Мёбиус), 2 (аннулюс)
    readonly orientable: boolean;
    readonly eulerCharacteristic: number;
    readonly betti1: number;
  };
}

export interface SeamTransition {
  readonly mappedU: number;
  readonly mappedV: number;
  readonly jacobianDetSign: 1 | -1;                      // det(D\tau)
  readonly transitionMatrix: readonly [number, number, number, number]; // [du'/du, du'/dv, dv'/du, dv'/dv]
  readonly collapsedToPole: boolean;
}

export interface QuotientTopologySpec extends QuotientTopologyData {
  mapAcrossSeam(
    u: number,
    v: number,
    crossedSide: BoundarySide,
    domain: ParameterDomainSpec
  ): ComputeResult<SeamTransition | null>;
}
```

**Математические условия допустимости `QuotientTopologyData` (проверяются функцией `validateTopologySpec`):**
1. **Симметрия парной идентификации:** если `sides[A] = { kind: 'IDENTIFIED', partner: B, orientationSign: s }`, то:
   - $A$ и $B$ обязаны быть противоположными сторонами одной оси (`{uMin, uMax}` или `{vMin, vMax}`);
   - `sides[B]` обязан иметь `{ kind: 'IDENTIFIED', partner: A, orientationSign: s }` с тем же знаком `s`.
2. **Независимость `POLE_COLLAPSE`:** любая одиночная сторона может иметь `POLE_COLLAPSE` независимо от противоположной!
   - *Пример 1 (Конус):* `uMin ↔ uMax` (`IDENTIFIED, +1`), `vMin = POLE_COLLAPSE` (вершина), `vMax = FREE_BOUNDARY` (основание) $\implies b=1, \omega=0, \chi=1, \beta_1=0$.
   - *Пример 2 (Сфера):* `uMin ↔ uMax` (`IDENTIFIED, +1`), `vMin = POLE_COLLAPSE`, `vMax = POLE_COLLAPSE` $\implies b=0, \omega=0, \chi=2, \beta_1=0$.
   - *Пример 3 (Тор):* `uMin ↔ uMax (+1)`, `vMin ↔ vMax (+1)` $\implies b=0, \omega=0, \chi=0, \beta_1=2$.
   - *Пример 4 (Бутылка Клейна):* `uMin ↔ uMax (-1)`, `vMin ↔ vMax (+1)` $\implies b=0, \omega=1, \chi=0, \beta_1=1$.
   - *Пример 5 (Проективная плоскость $\mathbb{R}P^2$):* `uMin ↔ uMax (-1)`, `vMin ↔ vMax (-1)` $\implies b=0, \omega=1, \chi=1, \beta_1=0$.
3. **Согласованность ориентируемости:** поверхность ориентируема (`orientable === true`) $\iff$ ни одна сторона не имеет `orientationSign === -1`.
4. **Точные формулы всех 4 переходов `mapAcrossSeam(u, v, crossedSide, domain)`:**
   - Если `sides[crossedSide].kind === 'FREE_BOUNDARY'`: возвращает `ok: true, value: null` (переход отсутствует — достигнут свободный край).
   - Если `sides[crossedSide].kind === 'POLE_COLLAPSE'`: возвращает `collapsedToPole: true`, `mappedU = u`, `mappedV = v`, `jacobianDetSign = 1`, `transitionMatrix = [1, 0, 0, 1]` (сигнализирует, что все точки на стороне эквивалентны одной полюсной точке).
   - Если `sides[crossedSide].kind === 'IDENTIFIED'` со знаком $s \in \{+1, -1\}$:
     - `crossedSide === 'uMax'` $\to$ `mappedU = domain.uMin`, `mappedV = s === 1 ? v : domain.vMin + domain.vMax - v`, `transitionMatrix = [1, 0, 0, s]`, `jacobianDetSign = s`.
     - `crossedSide === 'uMin'` $\to$ `mappedU = domain.uMax`, `mappedV = s === 1 ? v : domain.vMin + domain.vMax - v`, `transitionMatrix = [1, 0, 0, s]`, `jacobianDetSign = s`.
     - `crossedSide === 'vMax'` $\to$ `mappedV = domain.vMin`, `mappedU = s === 1 ? u : domain.uMin + domain.uMax - u`, `transitionMatrix = [s, 0, 0, 1]`, `jacobianDetSign = s`.
     - `crossedSide === 'vMin'` $\to$ `mappedV = domain.vMax`, `mappedU = s === 1 ? u : domain.uMin + domain.uMax - u`, `transitionMatrix = [s, 0, 0, 1]`, `jacobianDetSign = s`.
   - **Декларативная сериализация:** `QuotientTopologyData` содержит **только чистые данные без функций**, что прямо используется алгоритмом `CanonicalStateId` (§2.5).

### 2.3. `SurfaceModel<P>` и защита параметров (закрывает `AUD-05`, `AUD-06`)

Чтобы полностью исключить передачу невалидных параметров в геометрические методы (устранение класса багов `D-CODE-02`), вводится **брендированный неизменяемый токен `ValidatedParams<P>`**, который создаётся исключительно методом `validateParams`:

```ts
declare const VALIDATED_BRAND: unique symbol;

export interface ValidatedParams<P extends Record<string, unknown>> {
  readonly [VALIDATED_BRAND]: true;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly raw: Readonly<P>;
}

export interface ParameterDescriptor {
  readonly name: string;
  readonly kind: 'real' | 'integer' | 'enum';
  readonly min?: number;
  readonly max?: number;
  readonly allowedValues?: readonly (number | string)[];
  readonly defaultValue: number | string;
}

export interface SpatialTransformSpec {
  readonly kind: string; // e.g. 'rigid-motion', 'anisotropic-scale', 'custom-deformation'
  readonly preservesEmbedding: boolean;
  readonly params: Readonly<Record<string, number | string | boolean>>;
}

export interface SurfaceModel<P extends Record<string, unknown> = Record<string, unknown>> {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly manifoldDimension: 2; // архитектурная фиксация размерности для будущей совместимости с 1D/3D моделями
  readonly ambientDimension: 3;
  readonly id: string;
  readonly version: string;
  readonly parameterSchema: readonly ParameterDescriptor[];

  // Единственная точка входа для валидации параметров (проверяет типы, конечность, диапазоны и согласованность с топологией)
  validateParams(params: P): ComputeResult<ValidatedParams<P>>;

  // Все последующие методы принимают ТОЛЬКО ValidatedParams<P>!
  getDomain(params: ValidatedParams<P>): ParameterDomainSpec;
  getTopology(params: ValidatedParams<P>): QuotientTopologySpec;
  getCharacteristicScales(params: ValidatedParams<P>): { readonly Lu: number; readonly Lv: number; readonly Lglobal: number };

  // Тотальные оценщики (никогда не бросают исключений; возвращают ComputeResult / Vec3Dual2Result / Vec3IntervalResult)
  evaluatePosition(u: number, v: number, params: ValidatedParams<P>): ComputeResult<Vec3>;
  evaluateDual2?(u: Dual2, v: Dual2, params: ValidatedParams<P>): Vec3Dual2Result;
  evaluateJet2Analytical?(u: number, v: number, params: ValidatedParams<P>): ComputeResult<SurfaceJet2>;
  evaluateInterval?(u: Interval, v: Interval, params: ValidatedParams<P>): Vec3IntervalResult;
}
```

**Разделение проверок по этапам жизненного цикла (`AUD-06`):**
- *При создании/регистрации модели:* проверка корректности `parameterSchema` и наличия обязательных метаданных (`manifoldDimension === 2`, `ambientDimension === 3`, `contractVersion`).
- *При смене параметров (`validateParams`):* проверка конечности всех числовых полей, диапазонов, целочисленности, допустимых `enum`, а также **проверка валидности порождаемых `ParameterDomainSpec` и `QuotientTopologyData`** (внутри `validateParams`!) — только после этого выдаётся `ValidatedParams<P>` с `Object.freeze(raw)`.
- *При каждом точечном/интервальном вычислении (`evaluate*`):* проверка конечности `(u, v)` (или валидности интервала `[u], [v]`) и диагностика локальных сингулярностей (`SINGULAR_OR_DEGENERATE` / `OUT_OF_DOMAIN`) через возвращаемый статус. Дополнительно при проверке токена в runtime `modelId` и `modelVersion` токена сверяются с моделью (при подмене токена от другой модели возвращается `OUT_OF_DOMAIN` с `code: 'UNVALIDATED_PARAMS'`).

---

### 2.4. `EvidenceEngine` — полные контракты и правила Guard (закрывает `AUD-04`)

```ts
export type EvidenceTier =
  | 'NOT_EVALUATED'  // rank 0
  | 'EXPERIMENTAL'   // rank 1
  | 'HEURISTIC'      // rank 2
  | 'VERIFIED_NUM'   // rank 3
  | 'CERTIFIED'      // rank 4
  | 'PROVED';        // rank 5

export const EVIDENCE_TIER_RANK: Readonly<Record<EvidenceTier, number>> = {
  NOT_EVALUATED: 0,
  EXPERIMENTAL: 1,
  HEURISTIC: 2,
  VERIFIED_NUM: 3,
  CERTIFIED: 4,
  PROVED: 5,
};

export type IndependenceLevel =
  | 'INDEPENDENT_EXTERNAL'  // внешний рантайм/библиотека (SymPy/mpmath)
  | 'INDEPENDENT_INTERNAL'  // независимый алгоритм в другом модуле (напр. Dual2 vs аналитика, GK vs Simpson)
  | 'ANALYTICAL_ORACLE'     // зарегистрированная формальная теорема из белого списка
  | 'SELF_CONSISTENCY';     // внутренняя проверка (не достаточна для независимой верификации)

export type RegisteredTheoremId = string & { readonly __theoremBrand: unique symbol };

export interface CertificationProof {
  readonly proofKind: 'IEEE754_INTERVAL_THEOREM' | 'INTERVAL_BVH_EXCLUSION' | 'KRAWCZYK_EXISTENCE';
  readonly unresolvedCount: 0;            // строго 0! При > 0 сертификат невалиден
  readonly outwardRoundingVerified: true;   // строго true!
  readonly certificateDigest: string;       // SHA-256 параметров и границ доказательства
}

export interface EvidenceRecord {
  readonly contractVersion: typeof CONTRACT_VERSION;
  readonly tier: EvidenceTier;
  readonly methodId: string;
  readonly independenceLevel: IndependenceLevel;
  readonly theoremId?: RegisteredTheoremId;      // ОБЯЗАТЕЛЬНО при tier === 'PROVED'
  readonly certificationProof?: CertificationProof; // ОБЯЗАТЕЛЬНО при tier === 'CERTIFIED'
  readonly validityAssumptions: readonly string[];
  readonly errorBound?: number;                  // конечное >= 0 для VERIFIED_NUM / CERTIFIED
  readonly limitations: readonly string[];
}

export type EvidenceRejectionCode =
  | 'PROVED_REQUIRES_REGISTERED_THEOREM'
  | 'CERTIFIED_REQUIRES_VALID_PROOF'
  | 'UNRESOLVED_CERTIFICATION_REGIONS'
  | 'RUNTIME_ESCALATION_FORBIDDEN'
  | 'CORRUPTED_EVIDENCE_RECORD';

export interface PromotionResult {
  readonly allowed: boolean;
  readonly record: EvidenceRecord;               // при отказе — исходный или пониженный до NOT_EVALUATED record!
  readonly rejectionCode?: EvidenceRejectionCode;
  readonly reason?: string;
}
```

**Формальные операции `EvidenceEngine`:**
1. **`combineEvidence(records, methodId)`:**
   - При пустом списке или наличии повреждённой записи (например, `tier === 'PROVED'` без `theoremId` или `tier === 'CERTIFIED'` без `certificationProof`) возвращает `tier = 'NOT_EVALUATED'` с ограничением `CORRUPTED_EVIDENCE_RECORD`.
   - Иначе вычисляет $\text{tier} = \arg\min_{r} \texttt{EVIDENCE\_TIER\_RANK}[r.\text{tier}]$, объединяет `validityAssumptions` и `limitations` (дедуплицированно, в каноническом порядке), берёт `max(errorBound)` (если определены) и наименьший уровень независимости.
2. **`downgradeEvidence(record, targetTier, reason)`:**
   - Допустимо, только если `rank(targetTier) <= rank(record.tier)`; добавляет `reason` в `limitations`, очищает `theoremId` (если `targetTier !== 'PROVED'`) и `certificationProof` (если `targetTier !== 'CERTIFIED'`).
3. **`requestPromotion(record, targetTier, context)` (контролируемый отказ без `throw`!):**
   - **Повышение до `PROVED`:** разрешается **только** при одновременном выполнении: (а) `context.theoremRegistry.has(context.theoremId)` (белый список, замороженный на этапе сборки репозитория), (б) `context.predicateVerified === true` (строгий предикат применимости оракула выполнен). В противном случае возвращает `{ allowed: false, rejectionCode: 'PROVED_REQUIRES_REGISTERED_THEOREM' | 'RUNTIME_ESCALATION_FORBIDDEN', record }`.
   - **Повышение до `CERTIFIED`:** разрешается **только** при наличии `certificationProof` с `unresolvedCount === 0`, `outwardRoundingVerified === true` и непустого `certificateDigest`. При невыполнении — `{ allowed: false, rejectionCode: 'CERTIFIED_REQUIRES_VALID_PROOF' | 'UNRESOLVED_CERTIFICATION_REGIONS', record }`.
   - **Повреждённый / отсутствующий `EvidenceRecord`:** функция `sanitizeEvidence(record)` принудительно понижает запись до `NOT_EVALUATED` с пометкой `CORRUPTED_EVIDENCE_RECORD`.
   - *Программные ошибки:* отдельная утилита `assertValidEvidenceInvariant` (используется в тестах и debug-утверждениях) бросает `EvidenceInvariantError`, но **штатный вычислительный поток использует исключительно `requestPromotion` и `sanitizeEvidence` без `throw`**.

---

### 2.5. Полная спецификация `CanonicalStateId` (закрывает `AUD-03`)

**Назначение:** криптографически инъективный, платформонезависимый, воспроизводимый идентификатор математической конфигурации.

**Включаемые поля (`CanonicalStatePayload`):**
1. `contractVersion: string` (например, `'1.0.0'`);
2. `modelId: string`, `modelVersion: string`;
3. `domain: ParameterDomainSpec` (без поля `contractVersion`, т.к. оно уже на верхнем уровне, либо с полным набором `kind, uMin, uMax, vMin, vMax`);
4. `topology`: **только декларативная часть** `{ id, sides }` из `QuotientTopologyData` (метод `mapAcrossSeam` и любые замыкания **исключаются**!);
5. `params`: валидированный словарь параметров `P`;
6. `transforms: readonly SpatialTransformSpec[]` (пустой массив `[]`, если деформаций нет);
7. `solverConfig?`: включается только при хешировании запуска солвера (`CanonicalRunId`), но **не** входит в чистый идентификатор геометрического состояния (`CanonicalStateId`), чтобы одна и та же математическая поверхность имела один `CanonicalStateId` независимо от точности квадратуры!

**Поля, НЕ входящие в `CanonicalStateId`:** метки времени, пути файлов, UI-настройки (камера, цветовая карта, wireframe), ссылки на функции, поля со значением `undefined`.

**Детерминированный 6-шаговый алгоритм сериализации и хеширования:**
1. **Нормализация чисел (`float64ToHex`):**
   - `Number.isNaN(x)` $\to$ `"NaN"` *(примечание: для валидных состояний `NaN` отсекается `validateParams`, но правило определено для тотальности)*;
   - `x === +Infinity` $\to$ `"+Infinity"`; `x === -Infinity` $\to$ `"-Infinity"`;
   - **Нормализация нуля:** `Object.is(x, -0)` заменяется на `+0` (`0x0000000000000000`);
   - Любое конечное `number` преобразуется через `ArrayBuffer(8)` (`Float64Array` $\to$ `BigUint64Array`) в 16-символьную нижнерегистровую hex-строку с префиксом `0x` и оборачивается в однозначный объект-тег `{"$f64":"0x..."}` (гарантирует несовпадение числа `1` со строкой `"0x3ff0000000000000"`!).
2. **Обработка отсутствующих и необязательных полей:** ключи со значением `undefined` и функции (`typeof v === 'function'`) **полностью опускаются** при сериализации; `null` сохраняется как JSON `null`.
3. **Рекурсивная сортировка ключей:** для каждого объекта ключи сортируются строго в лексикографическом порядке UTF-16 code units (`Array.prototype.sort()`).
4. **Компактный JSON без пробелов:** `JSON.stringify(canonicalizedPayload)` в кодировке UTF-8.
5. **Хеширование:** `SHA-256` от UTF-8 байт канонической JSON-строки (64 hex-символа в нижнем регистре).
6. **Формат итогового ID:** префикс версии схемы `mmg1:` + 64 hex-символа SHA-256.

#### 6 проверенных тестовых векторов `CanonicalStateId` (вычислены и верифицированы через Node `crypto` SHA-256)

| # | Конфигурация | Проверяемое свойство | Канонический ID (`mmg1:<sha256>`) |
|---|---|---|---|
| **TV-01** | Сфера (`sphere`, `R=1`, `u∈[0,2π], v∈[0,π]`, `vMin/vMax = POLE_COLLAPSE`) | Базовая сериализация `POLE_COLLAPSE` и чисел `$f64` | `mmg1:5f766323c89c69275acd3ee4b44a34aca1e2a31f56d8b328fd3cb0b2ead3654c` |
| **TV-02** | Тор (`torus`, `R=2, r=0.5`, `uMin=-0` + перестановка ключей + `unusedOpt: undefined`) vs тот же Тор с `uMin=+0` и другим порядком ключей | Инвариантность к `-0/+0`, порядку ключей и `undefined` (`TV-02a === TV-02b`) | `mmg1:bf011506ed192f8ecfd11fdf54ad124d81dbccddb21f30fd19322a958e6a7f5c` |
| **TV-03** | Полоса (`parametric-strip`, `R=2, W=0.8, k=1`), топология `orientable-annulus` (`orientationSign: +1`) | Базовый ID для ориентируемой склейки | `mmg1:b9c53ae16dcdb332c326661d96fe967006bee6199a2f30c002cef2dc3c422fc5` |
| **TV-04** | Та же полоса (`R=2, W=0.8, k=1` — **идентичные числа!**), но топология `mobius-band` (`orientationSign: -1`) | **Отсутствие коллизии при разных топологиях** (`TV-03 !== TV-04`, закрывает `D-CODE-03`!) | `mmg1:55c5d8407e306e61d52cfffea93670978e118a625c2642ea6d8168caac1d353d` |
| **TV-05** | Тор из `TV-02`, но с `contractVersion: '2.0.0'` | Чувствительность к версии математического контракта (`TV-05 !== TV-02`) | `mmg1:d4b825041531e0f767092b737436452827b4a6908b6db07eb8ba264c05db9d6a` |
| **TV-06** | Однополюсный конус (`cone`, `H=2, R=1`, `vMin=POLE_COLLAPSE`, `vMax=FREE_BOUNDARY`) | Сериализация однополюсной топологии (`AUD-05`) | `mmg1:35cdea7d025f379ceeb4a48ca82b2d6e43d74cc20676552d2b6eeb49435420ca` |

*Эталонная каноническая JSON-строка для `TV-01`:*
`{"contractVersion":"1.0.0","domain":{"kind":"rectangle","uMax":{"$f64":"0x401921fb54442d18"},"uMin":{"$f64":"0x0000000000000000"},"vMax":{"$f64":"0x400921fb54442d18"},"vMin":{"$f64":"0x0000000000000000"}},"modelId":"sphere","modelVersion":"1.0.0","params":{"R":{"$f64":"0x3ff0000000000000"}},"topology":{"id":"sphere-s2","sides":{"uMax":{"kind":"IDENTIFIED","orientationSign":{"$f64":"0x3ff0000000000000"},"partner":"uMin"},"uMin":{"kind":"IDENTIFIED","orientationSign":{"$f64":"0x3ff0000000000000"},"partner":"uMax"},"vMax":{"kind":"POLE_COLLAPSE"},"vMin":{"kind":"POLE_COLLAPSE"}}},"transforms":[]}`

---

## 3. Полная математическая спецификация `Dual2` (закрывает `AUD-01`)

### 3.1. Двухуровневая структура: числовой 2-джет + явное состояние вычисления

Чтобы одновременно обеспечить: (1) отсутствие скрытых `NaN`, (2) композируемость длинных формул и (3) нулевые исключения, `Dual2` **разделяет 6 числовых значений производных и диагностическое состояние вычисления**:

```ts
export type Dual2Status =
  | 'OK'
  | 'SINGULAR_DERIVATIVE' // функция может быть определена (напр. sqrt(0)=0), но 1-я/2-я произв. не существует
  | 'OUT_OF_DOMAIN'       // функция не определена (log(<=0), sqrt(<0), 1/0, отрицательное основание дробной степени)
  | 'OVERFLOW';           // переполнение любой из 6 компонент в ±Infinity

export type Dual2Flag =
  | 'DIVISION_BY_ZERO'
  | 'SQRT_AT_ZERO_BOUNDARY'
  | 'SQRT_NEGATIVE_INPUT'
  | 'LOG_NON_POSITIVE_INPUT'
  | 'TAN_POLE'
  | 'POW_ZERO_SINGULAR_DERIVATIVE'
  | 'POW_NEGATIVE_NON_INTEGER'
  | 'COMPONENT_OVERFLOW'
  | 'NON_FINITE_INPUT';

export interface Dual2Values {
  readonly val: number; // f
  readonly du: number;  // ∂f/∂u
  readonly dv: number;  // ∂f/∂v
  readonly duu: number; // ∂²f/∂u²
  readonly duv: number; // ∂²f/∂u∂v (= ∂²f/∂v∂u для C²)
  readonly dvv: number; // ∂²f/∂v²
}

export interface Dual2 {
  readonly status: Dual2Status;
  readonly values: Dual2Values | null; // СТРОГО null при status !== 'OK' — никакой скрытый NaN невозможен!
  readonly flags: readonly Dual2Flag[];
}

export interface Vec3Dual2Result {
  readonly ok: boolean;
  readonly status: NumericalStatus; // маппинг из max-severity (x.status, y.status, z.status)
  readonly x: Dual2;
  readonly y: Dual2;
  readonly z: Dual2;
  readonly flags: readonly Dual2Flag[];
}
```

**Правила распространения статуса в арифметических и функциональных операциях `Dual2`:**
1. **Приоритет деградации (поглощение):** если любой входной `Dual2` имеет `status !== 'OK'`, операция **не выполняет вычислений**, а немедленно возвращает `{ status: worstStatus(inputs), values: null, flags: mergeFlags(inputs) }`, где приоритет: `OUT_OF_DOMAIN > SINGULAR_DERIVATIVE > OVERFLOW > OK`.
2. **Пост-проверка конечности:** после вычисления всех 6 компонент `(val, du, dv, duu, duv, dvv)` каждая компонента проверяется `Number.isFinite(...)`. Если любая компонента переполнилась в `±Infinity` или стала `NaN` $\implies$ возвращается `{ status: 'OVERFLOW', values: null, flags: [...flags, 'COMPONENT_OVERFLOW'] }`.
3. **Маппинг `Dual2Status → NumericalStatus` (для `Vec3Dual2Result` и `ComputeResult`):**
   - `'OK'` $\to$ `'OK'`;
   - `'SINGULAR_DERIVATIVE'` или `'OVERFLOW'` $\to$ `'SINGULAR_OR_DEGENERATE'`;
   - `'OUT_OF_DOMAIN'` $\to$ `'OUT_OF_DOMAIN'`.

### 3.2. Арифметические операции (полные формулы)

Для $\tilde{a}, \tilde{b}$ со статусом `'OK'`:
1. **Конструкторы:**
   - `constDual2(c)`: если `!Number.isFinite(c)` $\to$ `OUT_OF_DOMAIN` (`NON_FINITE_INPUT`), иначе `values = (c, 0, 0, 0, 0, 0)`.
   - `varU(u0)` $\to$ `(u0, 1, 0, 0, 0, 0)`; `varV(v0)` $\to$ `(v0, 0, 1, 0, 0, 0)`.
2. **Сложение / вычитание** ($\tilde{a} \pm \tilde{b}$): покомпонентно + пост-проверка конечности.
3. **Умножение** $\tilde{p} = \tilde{a} \cdot \tilde{b}$:
   $$p = ab, \quad p_u = a_u b + a b_u, \quad p_v = a_v b + a b_v,$$
   $$p_{uu} = a_{uu} b + 2 a_u b_u + a b_{uu}, \quad p_{uv} = a_{uv} b + a_u b_v + a_v b_u + a b_{uv}, \quad p_{vv} = a_{vv} b + 2 a_v b_v + a b_{vv}.$$
4. **Прямое деление** $\tilde{q} = \tilde{a} / \tilde{b}$ (полный набор 6 формул, включая `q_v` и `q_vv`, избегает промежуточного $1/b^3$):
   - При $b === 0$: немедленный возврат `{ status: 'OUT_OF_DOMAIN', values: null, flags: ['DIVISION_BY_ZERO'] }`.
   - При $b \neq 0$:
     $$\begin{aligned}
     q &= \frac{a}{b}, \\
     q_u &= \frac{a_u - q b_u}{b}, \qquad q_v = \frac{a_v - q b_v}{b}, \\
     q_{uu} &= \frac{a_{uu} - 2 q_u b_u - q b_{uu}}{b}, \\
     q_{uv} &= \frac{a_{uv} - q_u b_v - q_v b_u - q b_{uv}}{b}, \\
     q_{vv} &= \frac{a_{vv} - 2 q_v b_v - q b_{vv}}{b},
     \end{aligned}$$
     с обязательной пост-проверкой конечности всех 6 компонент!

### 3.3. Правило Фаа ди Бруно 2-го порядка и элементарные функции

**Теорема (2-й порядок Фаа ди Бруно для унарной композиции $y(u,v) = h(f(u,v))$):**  
Пусть $f \in C^2$ в $(u_0, v_0)$ и $h \in C^2$ в окрестности $t_0 = f(u_0, v_0)$. Обозначим $h_0 = h(t_0)$, $h_1 = h'(t_0)$, $h_2 = h''(t_0)$. Тогда:
$$\begin{aligned}
y &= h_0, \qquad y_u = h_1 f_u, \qquad y_v = h_1 f_v, \\
y_{uu} &= h_1 f_{uu} + h_2 f_u^2, \qquad y_{uv} = h_1 f_{uv} + h_2 f_u f_v, \qquad y_{vv} = h_1 f_{vv} + h_2 f_v^2.
\end{aligned}$$
*Доказательство:* прямое дифференцирование $y_u = h'(f)f_u$ по $u$ и $v$ по правилу произведения и цепному правилу даёт $(h'(f)f_u)_u = h''(f)f_u^2 + h'(f)f_{uu}$ и $(h'(f)f_u)_v = h''(f)f_v f_u + h'(f)f_{uv}$ (аналогично $y_{vv}$). $\blacksquare$

| Операция | Область $C^2$ (`OK`) | Граница / Особая точка | Реакция (`Dual2Status` + `Dual2Flag`) |
|---|---|---|---|
| `sin`, `cos`, `sinh`, `cosh`, `atan` | $t \in \mathbb{R}$ | Переполнение (`sinh`/`cosh`) | `OVERFLOW` (`COMPONENT_OVERFLOW`) |
| `exp` | $t \in \mathbb{R}$ | Переполнение $e^t = +\infty$ | `OVERFLOW` (`COMPONENT_OVERFLOW`) |
| `tan` | $\cos t \neq 0$ | $\cos t = 0$ или переполнение $\sec^2 t$ | `OUT_OF_DOMAIN` (`TAN_POLE`) / `OVERFLOW` |
| `log` | $t > 0$ | $t \le 0$ | `OUT_OF_DOMAIN` (`LOG_NON_POSITIVE_INPUT`) |
| `sqrt` | $t > 0$ | $t = 0$ (значение $0$, но $h'(0) = +\infty$!)<br>$t < 0$ | $t = 0 \to$ `SINGULAR_DERIVATIVE` (`SQRT_AT_ZERO_BOUNDARY`)<br>$t < 0 \to$ `OUT_OF_DOMAIN` (`SQRT_NEGATIVE_INPUT`) |
| `hypot(f, g)` | $f^2 + g^2 > 0$ | $f = 0 \wedge g = 0$ | Вычисляется как `sqrt(add(sqr(f), sqr(g)))` с масштабированием $M = \max(|f|, |g|)$ против переполнения; в $(0,0) \to$ `SINGULAR_DERIVATIVE` |
| `atan2(y, x)` | $x^2 + y^2 > 0$ | $x = 0 \wedge y = 0$ | В $(0,0) \to$ `OUT_OF_DOMAIN`; при $x^2+y^2 > 0$: гладкие $C^2$-формулы через $r^2 = x^2+y^2$ (с нормировкой на $M = \max(|x|,|y|)$): $\theta_u = (x y_u - y x_u)/r^2$, $\theta_{ab} = \frac{(x y_{ab} - y x_{ab}) - (x_a x_b + y_a y_b)\text{-члены}}{r^2}$ (точная формула через `Dual2` деление $\mathrm{atan}(y/x)$ в квадранте $|x|\ge|y|$ и $\frac{\pi}{2}\operatorname{sgn}(y) - \mathrm{atan}(x/y)$ при $|y|>|x|$ — **гладко и без скачка разреза**!) |

### 3.4. Полная спецификация `powConst(f, p)` (закрывает `AUD-01` п. 5–8)

Пусть $t = f.\text{val}$ — вещественное основание, $p \in \mathbb{R}$ — конечный показатель степени (`!Number.isFinite(p)` $\to$ `OUT_OF_DOMAIN` + `NON_FINITE_INPUT`).

| Показатель $p$ | Основание $t$ | Статус `Dual2` | Формула $(h_0, h_1, h_2)$ и обоснование |
|---|---|---|---|
| **$p === 0$** | Любое конечное $t \in \mathbb{R}$ (в т.ч. $t=0$ в соглашении $t^0 \equiv 1$ как константной функции) | `OK` | $(1, 0, 0)$ (тождественная константа $1$) |
| **$p === 1$** | Любое конечное $t \in \mathbb{R}$ | `OK` | Тождественно вернуть `f` |
| **Целое $p \ge 2$** | Любое конечное $t \in \mathbb{R}$ (в т.ч. $t \le 0$!) | `OK` *(или `OVERFLOW`)* | $h_0 = t^p$, $h_1 = p t^{p-1}$, $h_2 = p(p-1)t^{p-2}$ (полином $\in C^\infty(\mathbb{R})$!) |
| **Отрицательное целое $p \le -1$** | $t \neq 0$ (в т.ч. $t < 0$!) | `OK` *(или `OVERFLOW`)* | $h_0 = t^p$, $h_1 = p t^{p-1}$, $h_2 = p(p-1)t^{p-2}$ (рациональная функция $\in C^\infty(\mathbb{R}\setminus\{0\})$) |
| **Отрицательное целое $p \le -1$** | $t === 0$ | `OUT_OF_DOMAIN` (`DIVISION_BY_ZERO`) | Полюс функции в $0$ |
| **Нецелое $p \notin \mathbb{Z}$** | $t > 0$ | `OK` *(или `OVERFLOW`)* | $h_0 = t^p$, $h_1 = p t^{p-1}$, $h_2 = p(p-1)t^{p-2}$ (бесконечно дифференцируема на $(0,+\infty)$) |
| **Нецелое $p \notin \mathbb{Z}$** | $t < 0$ | `OUT_OF_DOMAIN` (`POW_NEGATIVE_NON_INTEGER`) | Вещественная степень не определена (или неоднозначна) на $\mathbb{R}$ |
| **Нецелое $p > 2$** | $t === 0$ | `OK` | **Важное уточнение:** $h(0)=0, h'(0)=0, h''(0)=0$ — **дважды непрерывно дифференцируема в $0$!** *(Правосторонняя граница домена $(0,+\infty)$: если $f$ принимает отрицательные значения в окрестности, модель сама контролирует домен $f\ge 0$; при $t=0$ сам $2$-джет существует, но с предупреждением при $f_u\neq 0 \vee f_v\neq 0$.)* Чтобы не выдавать ложную двустороннюю $C^2$-гладкость на границе $t=0$ при нецелом $p > 2$, принимается **консервативное правило:** при $t === 0$ и $p \notin \mathbb{Z}$ (любом!) возвращается `SINGULAR_DERIVATIVE` (`POW_ZERO_SINGULAR_DERIVATIVE`), т.к. $t = 0$ — граница вещественной области определения $(0,+\infty)$, где двусторонняя производная не определена! |
| **Нецелое $p \in (0, 2)$ или $p < 0$** | $t === 0$ | $p < 0 \to$ `OUT_OF_DOMAIN`<br>$0 < p < 2 \to$ `SINGULAR_DERIVATIVE` (`POW_ZERO_SINGULAR_DERIVATIVE`) | При $p<0$ функция уходит в $\infty$; при $p \in (0, 1)$ не существует $h'(0)$; при $p \in (1, 2)$ не существует $h''(0)$. |

*(Итог: консервативное правило для нецелого $p \notin \mathbb{Z}$ на $t=0$ исключает любые ложные двусторонние производные на границе вещественного домена $[0, +\infty)$.)*

### 3.5. Верификация `Dual2`
1. **Универсальные аналитические эталоны (первичные для R1.1):** полиномы степени 3–4, смешанная рационально-тригонометрическая функция $\frac{\sin(2u^2-v)}{\exp(uv)+\sqrt{2+v^2}}$, гладкие поверхности без привязки к Мёбиусу (сфера, тор, катеноид), проверка репараметризации и композиции $\Phi \circ \mathbf{r}$, а также полный набор граничных/сингулярных тестов (`div(1,0)`, `sqrt(0)`, `sqrt(-1)`, `log(0)`, `powConst(-2, 0.5)`, `powConst(0, 1.5)`, `powConst(-2, -3)`, `sqrt(1e-300)` overflow).
2. **Контрольная регрессия против R2.1 (`MMG Classic`):** перекрёстная сверка по неизменяемой фикстуре `fixtures/classic-regression/r21_derivatives_sample.json` (60 точек, отн. ошибка $\le 10^{-14}$).
