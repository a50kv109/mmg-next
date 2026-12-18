# MMG REMIX — Архитектура нового геометрического ядра (`REMIX_CORE_ARCHITECTURE`)

**Статус документа:** Core Architecture Specification (Этап R1 REMIX)  
**Целевой проект:** **MMG Next — Research Core** (независимое универсальное геометрическое исследовательское ядро; существующий `mobius-geometry-stand` Stage 1–3A остаётся эталонной контрольной реализацией **MMG Classic**)  
**Связанные документы:** [`REMIX_MATHEMATICAL_AUDIT.md`](./REMIX_MATHEMATICAL_AUDIT.md), [`REMIX_INTERSECTION_ENGINE.md`](./REMIX_INTERSECTION_ENGINE.md), [`REMIX_VERIFICATION_STRATEGY.md`](./REMIX_VERIFICATION_STRATEGY.md), [`REMIX_VISUALIZATION_ARCHITECTURE.md`](./REMIX_VISUALIZATION_ARCHITECTURE.md)

---

## 1. Архитектурные принципы MMG Next

1. **Универсальность без утяжеления:** ядро оперирует абстрактной гладкой параметрической поверхностью с фактор-топологией $\mathcal{S} = (\Omega, \sim_{\text{glue}}, \mathbf{r}(\cdot; \mathbf{p}))$. Конкретные семейства (лента Мёбиуса R2.1, ориентируемый аннулюс $n=2m$, тор, поверхности вращения, развёртываемые полосы, пользовательские формулы) подключаются как плагины `SurfaceModel` без единого `if (n === 1)` в ядре.
2. **Строгое разделение осей анализа:** Топология $\perp$ Дифференциальная геометрия $\perp$ Регулярность $\perp$ Самопересечения $\perp$ Доказательный статус (Evidence).
3. **Чистота вычислений (Headless-first):** всё математическое ядро (`packages/core` или `src/core-next`) не имеет зависимостей от React, DOM, Three.js или браузерных API; одинаково запускается в Node.js CLI, CI, Web Workers и AI-раннерах.
4. **Инъективная идентификация состояний:** каждое состояние однозначно определяется каноническим хешем от `(modelId, modelVersion, domainSpec, topologySpec, params, deformationSpec, solverConfig)`.
5. **Безопасная совместимость:** для регрессионного сравнения с **MMG Classic** предоставляется изолированный адаптер `LegacyCompatibilityAdapter`, который никогда не просачивается внутрь новых математических модулей.

---

## 2. Общая схема 10 независимых подсистем

```mermaid
graph TD
    SM[1. Surface Model] --> GE[4. Geometry Engine]
    PD[2. Parameter Domain] --> TE[3. Topology Engine]
    PD --> GE
    PD --> NE[8. Numerical Engine]
    TE --> IE[6. Intersection Engine]
    TE --> CE[7. Classification Engine]
    GE --> RE[5. Regularity Engine]
    GE --> IE
    GE --> NE
    RE --> CE
    IE --> CE
    NE --> GE
    NE --> IE
    CE --> EE[10. Evidence Engine]
    VE[9. Verification Engine] --> EE
    SM -.-> VE
    TE -.-> VE
    GE -.-> VE
    IE -.-> VE
```

---

## 3. Детальная спецификация 10 подсистем

### Подсистема 1. `Surface Model` (Модель поверхности)
- **Ответственность:** декларативное и исполняемое описание конкретного параметрического семейства $\mathbf{r}(u, v; \mathbf{p})$, его пространства параметров, допустимого домена, опциональных аналитических производных, интервального оценщика и композиционных деформаций $\Phi \circ \mathbf{r}$.
- **Входы:** вектор параметров $\mathbf{p}$, координаты $(u,v)$, опционально стек пространственных преобразований `SpatialTransform[]` (например, диагональное масштабирование `AnisotropicScale(sx, sy, sz)` или нелинейная деформация).
- **Выходы:** $\mathbf{r}(u,v)$, опционально аналитический `Jet2` ($\mathbf{r}, \mathbf{r}_u, \mathbf{r}_v, \mathbf{r}_{uu}, \mathbf{r}_{uv}, \mathbf{r}_{vv}$), опционально интервальная оценка $\mathbf{r}([u], [v])$, ссылка на домен и фактор-топологию.
- **Математические зависимости:** нет (корневая абстракция).
- **Интерфейс:**
```ts
export interface ParameterDescriptor {
  name: string;
  kind: 'real' | 'integer' | 'enum';
  min?: number;
  max?: number;
  defaultValue: number | string;
  units?: 'length' | 'angle' | 'dimensionless';
}

export interface SurfaceModel<P extends Record<string, unknown> = Record<string, unknown>> {
  readonly id: string;                 // e.g. 'canonical-ruled-strip', 'torus', 'developable-strip'
  readonly version: string;
  readonly parameterSchema: readonly ParameterDescriptor[];
  validateParams(params: P): DomainValidationReport;
  getDomain(params: P): ParameterDomainSpec;
  getTopology(params: P): QuotientTopologySpec;
  evaluatePosition(u: number, v: number, params: P): Vec3;
  evaluateJet2Analytical?(u: number, v: number, params: P): SurfaceJet2;
  evaluateDual2?(u: Dual2, v: Dual2, params: P): Vec3Dual2;       // для Forward-Mode AD
  evaluateInterval?(u: Interval, v: Interval, params: P): Vec3Interval; // для сертифицированных проверок
  getCharacteristicScales(params: P): { L_u: number; L_v: number; L_global: number };
  getRegisteredOracles?(): readonly AnalyticalOracle<P>[];
}
```
- **Алгоритмы:** прямые аналитические формулы, композиция с `AffineTransform` / `DeformationField`, компилятор безопасного AST для пользовательских формул (без `eval`/`Function` из недоверенного ввода — детерминированный интерпретатор выражений с поддержкой `number`, `Dual2` и `Interval`).
- **Тесты:** валидация границ параметров, сверка `evaluateJet2Analytical` vs `evaluateDual2` с допуском $<10^{-14}$, проверка включения $r(u,v) \in r([u],[v])$ для интервального оценщика.
- **Ограничения:** пользовательские формулы в AST-интерпретаторе медленнее нативного TS в 5–15×; для «чёрных ящиков» без `evaluateDual2`/`evaluateInterval` ядро автоматически понижает потолок доказательности.

---

### Подсистема 2. `Parameter Domain` (Параметрическая область)
- **Ответственность:** формальное описание области $\Omega \subset \mathbb{R}^2$, нормировка координат, граничные сегменты, сэмплирование и отображение в эталонный квадрат $[0,1]^2$.
- **Входы:** `ParameterDomainSpec`.
- **Выходы:** границы $[u_{\min}, u_{\max}] \times [v_{\min}, v_{\max}]$, классификация 4 сторон (`uMin`, `uMax`, `vMin`, `vMax`), адаптивные/регулярные сетки узлов, функции принадлежности и расстояния до края $\partial\Omega$.
- **Математические зависимости:** нет.
- **Интерфейс:**
```ts
export interface ParameterDomainSpec {
  readonly kind: 'rectangle'; // расширяемо до 'multi-chart-atlas'
  readonly uRange: readonly [number, number];
  readonly vRange: readonly [number, number];
  readonly coordinateSingularities?: readonly {
    side: 'uMin' | 'uMax' | 'vMin' | 'vMax';
    kind: 'pole_collapse';
  }[];
}
```
- **Алгоритмы:** аффинное отображение $\Omega \leftrightarrow [0,1]^2$, стратифицированная и чебышёвская/Гауссова генерация узлов, классификация точек (`INTERIOR`, `GLUED_SEAM`, `FREE_BOUNDARY`, `CORNER`, `POLE`).
- **Тесты:** инвариантность сэмплирования, точность обратного преобразования координат, граничные точки.
- **Ограничения:** на этапе R1–R2 поддерживается однокарточная прямоугольная область $\Omega$ (покрывает ленту Мёбиуса, аннулюс, тор, цилиндр, сферу с полюсами, бутылку Клейна, поверхности вращения); многокарточный атлас — перспективное расширение.

---

### Подсистема 3. `Topology Engine` (Топологический движок)
- **Ответственность:** независимое описание фактор-топологии $Q = \Omega/\sim$, вычисление фактор-метрики $d_Q$, проверка $C^0/C^1$-совместимости погружения на швах, построение и инспекция комбинаторного симплициального 2-комплекса (как с краем $b>0$, так и замкнутого $b=0$!), а также голономия с **явными переходами через склейки карт** (устранение `D-CODE-09` и `D-CODE-10`).
- **Входы:** `ParameterDomainSpec`, `QuotientTopologySpec`, `SurfaceModel` (для проверки совместимости шва и построения фактор-меша).
- **Выходы:** априорная `IntrinsicTopologySignature`, комбинаторная `MeshTopologyAudit` ($|V|, |E|, |F|, c, \chi, b, \omega, \beta_1$, линки вершин), `SeamCompatibilityReport` ($C^0$/$C^1$ невязки), `QuotientDistanceMetric`, `HolonomyReport`.
- **Математические зависимости:** `Parameter Domain`, опционально `Surface Model` / `Geometry Engine` (только для проверки совместимости вложения и голономии).
- **Интерфейс:**
```ts
export type SideGluingRule =
  | { kind: 'FREE_BOUNDARY' }
  | { kind: 'PERIODIC'; targetSide: 'uMin' | 'uMax' | 'vMin' | 'vMax'; flipCoordinate: false }
  | { kind: 'ANTIPERIODIC'; targetSide: 'uMin' | 'uMax' | 'vMin' | 'vMax'; flipCoordinate: true }
  | { kind: 'POLE_COLLAPSE' };

export interface QuotientTopologySpec {
  readonly id: string;
  readonly uGluing: SideGluingRule;
  readonly vGluing: SideGluingRule;
  readonly expectedInvariants: {
    components: number;
    boundaryComponents: number; // 0 для тора/сферы/Клейна, 1 для Мёбиуса, 2 для аннулюса
    orientable: boolean;
    eulerCharacteristic: number;
    betti1: number;
  };
  mapAcrossSeam(pt: UVPoint, crossedSide: 'uMin' | 'uMax' | 'vMin' | 'vMax'): {
    mapped: UVPoint;
    jacobianDetSign: 1 | -1;
    transitionMatrix: readonly [number, number, number, number]; // 2x2 D\tau
  } | null;
  quotientDistance(a: UVPoint, b: UVPoint, domain: ParameterDomainSpec): number;
}
```
- **Алгоритмы:**
  - склейка фактор-индексов вершин меша по `uGluing`/`vGluing` (с корректной защитой от вырожденных рёбер при малых $N_u, N_v$);
  - универсальный инспектор 2-многообразий (проверка линков: $S^1$ для внутренних вершин, дуга $I$ для граничных; допускает $b=0$ как `VALID_CLOSED_MANIFOLD` и $b>0$ как `VALID_BOUNDED_MANIFOLD`!);
  - проверка ориентируемости через двудольный BFS по смежным граням через внутренние рёбра;
  - вычисление голономии Леви–Чивиты и переноса нормали с **явным применением `transitionMatrix` при пересечении границы карты** (работает для любой поверхности без требования аналитического продолжения за $2\pi$).
- **Тесты:** полная таблица топологических эталонов: диск ($b=1,\omega=0,\chi=1$), аннулюс ($b=2,\omega=0,\chi=0$), лента Мёбиуса ($b=1,\omega=1,\chi=0$), тор ($b=0,\omega=0,\chi=0,\beta_1=2$), бутылка Клейна ($b=0,\omega=1,\chi=0$), сфера ($b=0,\omega=0,\chi=2,\beta_1=0$), искусственно испорченный не-многообразный комплекс (T-стык / pinch-point).
- **Ограничения:** для поверхностей с полюсами (`POLE_COLLAPSE`, например сфера) комбинаторная триангуляция требует веерных треугольников в полюсах без дублирования вершин; локальная нормаль в полюсе определяется предельным переходом.

---

### Подсистема 4. `Geometry Engine` (Движок дифференциальной и дискретной геометрии)
- **Ответственность:** локальная дифференциальная геометрия ($I, II$, $K, H, |H|, k_1, k_2$, главные направления, символы Кристоффеля $\Gamma^k_{ij}$), глобальные интегральные инварианты (площадь, энергия Уиллмора $\int H^2 dA$, полная энергия изгиба $\int(k_1^2+k_2^2)dA$, интеграл Гаусса $\int K dA$), а также независимый дискретный геометрический конвейер по симплициальному мешу.
- **Входы:** `SurfaceModel`, `params`, точки $(u,v)$ или меш из `Topology Engine`.
- **Выходы:** `LocalDifferentialGeometry` (с явной маркировкой `orientationDependence`), `GlobalDifferentialInvariants`, `DiscreteMeshGeometry`.
- **Математические зависимости:** `Surface Model`, `Parameter Domain`, `Numerical Engine`.
- **Интерфейс:**
```ts
export interface LocalDifferentialGeometry {
  readonly uv: UVPoint;
  readonly position: Vec3;
  readonly jet2: SurfaceJet2;
  readonly differentiationSource: 'ANALYTICAL' | 'FORWARD_AD' | 'CENTRAL_FD';
  readonly firstForm: { E: number; F: number; G: number; det: number; areaElementJ: number };
  readonly secondForm: { e: number; f: number; g: number; orientationDependence: 'SIGN_DEPENDENT_LOCAL' } | null;
  readonly normal: { value: Vec3; orientationDependence: 'SIGN_DEPENDENT_LOCAL' } | null;
  readonly curvatures: {
    K: number;                  // INVARIANT
    absH: number;               // INVARIANT
    signedH: number;            // SIGN_DEPENDENT_LOCAL
    k1: number;                 // SIGN_DEPENDENT_LOCAL
    k2: number;                 // SIGN_DEPENDENT_LOCAL
    bendingDensity: number;     // k1^2 + k2^2, INVARIANT
  } | null;
  readonly metricCondition: {
    sinAngle: number;           // J / sqrt(E*G), scale-invariant in [0, 1]
    kappaI: number;             // lambdaMax^2 / D, scale-invariant >= 1
  };
}
```
- **Алгоритмы:**
  - приоритет дифференцирования: `evaluateJet2Analytical` $\to$ `evaluateDual2` (Forward-Mode AD 2-го порядка) $\to$ адаптивный `Central FD` (с понижением доказательного статуса);
  - масштабно-инвариантное вычисление $\lambda_{\max}, \lambda_{\min} = D/\lambda_{\max}, \kappa(I) = \lambda_{\max}^2 / D$;
  - сохранение и очистка проверенного дискретного конвейера (`discreteGeometry.ts`: Meyer mixed Voronoi, угол-дефект $K_i$, котангенсный оператор $|H_i|$, дискретная Гаусс–Бонне) с заменой всех абсолютных порогов `1e-24` на масштабно-инвариантные $\varepsilon_{\text{rel}} \cdot L_{\text{char}}^2$.
- **Тесты:** точная масштабная инвариантность при $R \in [10^{-18}, 10^{+18}]$, репараметризационная инвариантность $K, |H|, \text{Area}, E_{\text{bend}}$, теорема Гаусса–Бонне, сходимость $O(h^2)$ дискретной геометрии к аналитической на торе, сфере, Мёбиусе и аннулюсе.
- **Ограничения:** на неориентируемых поверхностях глобально валидны только инвариантные величины ($K, |H|, H^2, k_1^2+k_2^2$); знаковые $H, k_1, k_2, \mathbf{n}$ имеют смысл только локально внутри одной карты.

---

### Подсистема 5. `Regularity Engine` (Движок регулярности и обусловленности)
- **Ответственность:** строгое отделение **математической регулярности погружения** ($\operatorname{rank} D\mathbf{r} = 2$) от **координатных особенностей карты** (полюса сферы) и от **численной плохой обусловленности** (тонкая лента $W/R \ll 1$, сильная анизотропия) — полное устранение дефекта `D-CODE-05`.
- **Входы:** `SurfaceModel`, `ParameterDomainSpec`, `GeometryEngine`, `NumericalEngine`.
- **Выходы:** `RegularityReport` (`REGULAR_IMMERSION`, `COORDINATE_SINGULARITY`, `DEGENERATE_SINGULARITY`, `ILL_CONDITIONED_METRIC`), минимумы $\sin\psi$ и $J/(L_u L_v)$, максимум $\kappa(I)$, локализованные кандидаты вырождения.
- **Математические зависимости:** `Surface Model`, `Parameter Domain`, `Geometry Engine`, `Numerical Engine`.
- **Интерфейс:**
```ts
export interface RegularityReport {
  readonly status: 'REGULAR_IMMERSION' | 'COORDINATE_SINGULARITY' | 'DEGENERATE_SINGULARITY' | 'UNDETERMINED';
  readonly conditioningStatus: 'WELL_CONDITIONED' | 'ILL_CONDITIONED' | 'SEVERE_LOSS_OF_PRECISION';
  readonly minSinTangentAngle: number;      // масштабно-инвариантный критерий вырождения касательной плоскости
  readonly maxMetricConditionNumber: number; // kappa(I)
  readonly minRelativeJacobian: number;     // J / (L_u * L_v)
  readonly singularityWitnesses: readonly UVPoint[];
  readonly evidence: EvidenceRecord;
}
```
- **Алгоритмы:**
  1. Проверка зарегистрированного аналитического оракула регулярности (например, для R2.1 — Теорема 4: $\det(r_{uv}, r_u, r_v) = -w^2 k R s_x s_y s_z < 0 \implies$ `REGULAR_IMMERSION` со статусом `PROVED`);
  2. Интервальная сертификация $\inf_{[u]\times[v]} J > 0$ на разбиении области $\Omega$ (даёт `CERTIFIED`);
  3. Численный поиск минимума $\sin\psi(u,v)$ и $J(u,v)/(L_u L_v)$ с исключением известных полюсов карты (`VERIFIED_NUM` / `HEURISTIC`).
- **Тесты:** тонкая полоса R2.1 при $W/R = 10^{-15}$ $\to$ `REGULAR_IMMERSION` + `ILL_CONDITIONED` (НЕ `DEGENERATE`!); конус / ребро возврата развёртываемой полосы $\to$ `DEGENERATE_SINGULARITY` с точным свидетелем; сфера $\to$ `COORDINATE_SINGULARITY` на полюсах, `REGULAR_IMMERSION` на внутренности.
- **Ограничения:** при отсутствии оракула и интервального оценщика численный поиск не гарантирует отсутствие изолированной точечной сингулярности (потолок статуса — `HEURISTIC`).

---

### Подсистема 6. `Intersection Engine` (Движок самопересечений)
- **Ответственность:** формулировка и решение задачи $\mathbf{r}(x_1) = \mathbf{r}(x_2)$ на фактор-области $Q = \Omega/\sim$ с различением трансверсальных пересечений, касательных самоконтактов, граничных контактов и тривиальных совпадений на шве.
- **Подробная архитектура, алгоритмы 4 уровней (Tier 0–3), интервальная сертификация и контракты** вынесены в отдельный документ [`REMIX_INTERSECTION_ENGINE.md`](./REMIX_INTERSECTION_ENGINE.md).

---

### Подсистема 7. `Classification Engine` (Движок классификации состояний)
- **Ответственность:** композиция независимых вердиктов (`domainValidity`, `regularity`, `topology`, `embedding`, `modelSpecificEvents`) в структурированный `SurfaceClassification`, строго запрещая экстраполяцию порогов одной модели на другую.
- **Входы:** отчёты от `Surface Model`, `Topology Engine`, `Regularity Engine`, `Intersection Engine`.
- **Выходы:** `SurfaceClassification` + опциональная проекция `LegacyGeometryState` (только для моделей, имеющих зарегистрированный проектор).
- **Математические зависимости:** подсистемы 1, 3, 5, 6, 10.
- **Интерфейс:**
```ts
export interface SurfaceClassification {
  readonly domainValidity: 'VALID_DOMAIN' | 'INVALID_DOMAIN';
  readonly topologyClass: {
    orientable: boolean;
    boundaryComponents: number;
    eulerCharacteristic: number;
    combinatorialKind: string;
  } | null;
  readonly regularity: RegularityReport['status'];
  readonly conditioning: RegularityReport['conditioningStatus'];
  readonly embedding:
    | 'EMBEDDED'
    | 'BOUNDARY_SELF_CONTACT'
    | 'TANGENTIAL_SELF_CONTACT'
    | 'TRANSVERSAL_SELF_INTERSECTING'
    | 'MIXED_SELF_INTERSECTING'
    | 'UNKNOWN';
  readonly modelSpecificEvents: readonly {
    id: string;        // e.g. 'AXIS_TOUCH', 'AXIS_CROSSED_EMBEDDED', 'E02B_ORTHOGONAL_90DEG'
    evidence: EvidenceRecord;
    details: string;
  }[];
  readonly overallEvidence: EvidenceRecord;
}
```
- **Алгоритмы:** детерминированная таблица правил композиции с симметричными численными допусками (устранение `D-CODE-01`); запрет возврата `EMBEDDED` без `PROVED` или `CERTIFIED` от `Intersection Engine` (если есть только `HEURISTIC` с 0 найденных пересечений, статус строго `UNKNOWN` с примечанием `NO_INTERSECTIONS_FOUND_HEURISTIC`!).
- **Тесты:** симметричность допусков на $W/R = 2 \pm 5\cdot 10^{-7}$ и $4 \pm 5\cdot 10^{-7}$, отсутствие `AXIS_CROSSED_EMBEDDED` для всех $n\ge 2$, отсутствие бифуркации при $W/R=4$ для чётных $n$, корректная маркировка `UNKNOWN` при отсутствии доказательства вложения.
- **Ограничения:** не может порождать более высокий эпистемический уровень, чем минимальный уровень входящих посылок.

---

### Подсистема 8. `Numerical Engine` (Численный движок)
- **Ответственность:** единая библиотека надёжных, масштабно-инвариантных численных примитивов: Forward-Mode AD 2-го порядка (`Dual2`), строгая интервальная арифметика (`Interval` с направленным расширением / outward rounding guard), адаптивные квадратуры Гаусса–Кронрода (`GK-15/31` + 2D тензорная адаптация), 2D Симпсон, решатели нелинейных систем (Levenberg–Marquardt, Newton–Gauss с проекцией на $\Omega$ и обёртыванием через `QuotientTopologySpec`, Krawczyk/Interval Newton).
- **Входы:** функции, интервалы, критерии останова (относительная и абсолютная точности, лимит вычислений `maxEvals`).
- **Выходы:** значения + явные оценки погрешности (`estimatedError`, `converged`, `evalCount`, `terminationReason`).
- **Математические зависимости:** нет (базовый вычислительный слой).
- **Интерфейс:**
```ts
export interface QuadratureResult {
  readonly value: number;
  readonly errorEstimate: number;
  readonly converged: boolean;
  readonly evaluations: number;
  readonly method: 'ADAPTIVE_GAUSS_KRONROD_2D' | 'GAUSS_LEGENDRE_2D' | 'SIMPSON_2D';
}

export interface Interval {
  readonly lo: number;
  readonly hi: number;
}
```
- **Алгоритмы:**
  - `Dual2`: числа вида $(v, d_u, d_v, d_{uu}, d_{uv}, d_{vv})$ с точными правилами для $+, -, \times, /, \sin, \cos, \exp, \ln, \sqrt{\cdot}$;
  - `Interval`: IEEE-754 арифметика с обязательным расширением границ на $\pm 1\text{–}2\text{ ULP}$ (`nextAfter`/`prevBefore` в `float64`) для гарантии математического включения без зависимости от аппаратных флагов округления `FE_UPWARD/FE_DOWNWARD` (недоступных в JS);
  - `adaptiveGaussKronrod2D`: рекурсивное разбиение прямоугольников с приоритизацией по максимальной оценке ошибки (куча / priority queue) и контролем бюджета `maxEvals`.
- **Тесты:** unit-тесты правил `Dual2` на сложных композициях, теорема включения для всех интервальных операций на 10 000 случайных интервалов, интегралы с известным аналитическим значением и с пограничными пиками (тонкая лента, крутые складки).
- **Ограничения:** интервальная арифметика страдает от *dependency problem* (переоценка ширины интервалов), что компенсируется субделением (BVH/quadtree) и центрированной формой (mean-value form с интервальными производными).

---

### Подсистема 9. `Verification Engine` (Движок независимой верификации)
- **Ответственность:** запуск многоуровневых независимых проверок (аналитических, альтернативных численных, инвариантных, property-based, регрессионных против эталонов MMG Classic и внешних оракулов), аудит разделения источников истины (замена декларативного GRVL Provenance на статически проверяемые границы независимости).
- **Подробная стратегия и набор тестов** вынесены в отдельный документ [`REMIX_VERIFICATION_STRATEGY.md`](./REMIX_VERIFICATION_STRATEGY.md).

---

### Подсистема 10. `Evidence Engine` (Движок доказательной строгости)
- **Ответственность:** единая сквозная система эпистемической маркировки, прослеживаемости (`provenance`), области применимости (`validityDomain`) и жёсткого запрета автоматического повышения статуса (Monotonic Safety Rule).
- **Входы:** сырые результаты любой подсистемы, ссылки на теоремы/сертификаты/численные допуски.
- **Выходы:** `EvidenceRecord`, прикрепляемый к каждому результату, графику, отчёту и ответу AI-интерфейса.
- **Математические зависимости:** нет (сквозной контракт).
- **Интерфейс:**
```ts
export type EvidenceTier =
  | 'PROVED'         // формальная аналитическая теорема в проверенной области применимости
  | 'CERTIFIED'      // компьютерно-доказательная интервальная сертификация с outward rounding
  | 'VERIFIED_NUM'   // детерминированный численный расчёт с контролем сходимости/невязки
  | 'HEURISTIC'      // приближённый/сеточный/мультистартовый результат без гарантии полноты
  | 'EXPERIMENTAL'   // вычислимый режим вне доказанной области
  | 'NOT_EVALUATED'; // не вычислялось / заблокировано / INVALID_DOMAIN

export interface EvidenceRecord {
  readonly tier: EvidenceTier;
  readonly methodId: string;
  readonly independenceLevel: 'INDEPENDENT_EXTERNAL' | 'INDEPENDENT_INTERNAL' | 'SELF_CONSISTENCY' | 'ANALYTICAL_ORACLE';
  readonly theoremRef?: string;       // e.g. 'E02B-C1..C6', 'MMG-KB-004'
  readonly validityAssumptions: readonly string[];
  readonly errorBound?: number;
  readonly limitations: readonly string[];
}
```
- **Алгоритмы:** монотонный комбинатор `combineEvidence(records)` (берёт минимум по решётке строгости и объединяет ограничения); валидатор переходов (запрещает `HEURISTIC/VERIFIED_NUM/EXPERIMENTAL → PROVED` в runtime).
- **Тесты:** попытки нелегального повышения статуса (должны отклоняться), распространение понижения при выходе за область теоремы или включении деформации `Phi != I`.
- **Ограничения:** статус `PROVED` по-прежнему зависит от корректности математического доказательства человеком и корректности предикатов `validityDomain` в зарегистрированном оракуле (проверяется двойной рецензией и тестами).

---

## 4. Универсальность ядра: что общее, а что модельно-специфическое

### 4.1. Матрица поддержки 6 классов поверхностей без переписывания ядра

| Семейство поверхности | Область $\Omega$ | Склейка $\sim_{\text{glue}}$ | $(b, \omega, \chi)$ | Специфические свойства / оракулы |
|---|---|---|---|---|
| **1. Лента Мёбиуса R2.1** ($n=2p+1$) | $[0,2\pi]\times[-1,1]$ | $u$: `ANTIPERIODIC`, $v$: `FREE` | $(1, 1, 0)$ | Оракул регулярности (Теор. 4), оракул $n=1$ ($W/R\in\{2,4\}$) и пороги $n\ge 3$ |
| **2. Ориентируемый аннулюс R2.1** ($n=2m$) | $[0,2\pi]\times[-1,1]$ | $u$: `PERIODIC`, $v$: `FREE` | $(2, 0, 0)$ | Оракул регулярности (Теор. 4), полный оракул самопересечений E-02B ($W/R=2$, лучи $z=0$, угол $\alpha(\delta)$) |
| **3. Тор** ($R, r$) | $[0,2\pi]\times[0,2\pi]$ | $u$: `PERIODIC`, $v$: `PERIODIC` | $(0, 0, 0)$ | Оракул вложения ($r<R$), регулярности ($r<R$ vs horn/spindle torus $r\ge R$), $\int K dA = 0$ (Гаусс–Бонне!) |
| **4. Поверхности вращения** ($\rho(v), z(v)$) | $[0,2\pi]\times[v_0,v_1]$ | $u$: `PERIODIC`, $v$: `FREE` или `POLE_COLLAPSE` | $(2,0,0)$ или $(0,0,2)$ | Сфера ($K\equiv 1/R^2$, $\int K dA = 4\pi$), катеноид ($H\equiv 0$), псевдосфера ($K\equiv -1$) — идеальные эталоны! |
| **5. Деформируемые / развёртываемые полосы** (`D1–D6`, MMGV) | $[0,2\pi]\times[-1,1]$ | `ANTIPERIODIC` / `PERIODIC` | $(1,1,0)$ / $(2,0,0)$ | Обёртка `DeformedSurfaceModel(base, Phi)` с AD через `Dual2`; отсутствие оракула $\implies$ автоматический переход на интервальный/гибридный `Intersection Engine` |
| **6. Пользовательская поверхность** $\mathbf{r}(u,v;\mathbf{p})$ | Задаётся пользователем | Выбирается из 4 правил склейки | Вычисляется по $\mathcal{G}$ | Безопасный AST-интерпретатор с `Dual2` + `Interval`; проверка $C^0/C^1$-совместимости шва при старте |

### 4.2. Строгая граница между универсальным и модельно-специфическим

- **Универсальные инварианты ядра (работают одинаково для всех моделей):**
  - фактор-топология $(c, \chi, b, \omega, \beta_1)$, линки вершин, $C^0/C^1$-совместимость швов;
  - локальная метрика ($E, F, G, D, J, \sin\psi, \kappa(I)$), кривизны ($K, |H|, H^2, k_1^2+k_2^2$), символы Кристоффеля, голономия вдоль кривых с переходами карт;
  - глобальные интегралы ($\text{Area}$, $\int K dA$, $\int H^2 dA$, $\int (k_1^2+k_2^2)dA$), теорема Гаусса–Бонне;
  - независимая дискретная геометрия меша и $O(h^2)$-сходимость;
  - общая задача самопересечений $\mathbf{r}(x_1)=\mathbf{r}(x_2)$ на $Q$ (BVH + интервальная сертификация + классификация контактов).
- **Модельно-специфические свойства (живут строго внутри плагинов `SurfaceModel` и `AnalyticalOracle`):**
  - конкретные безразмерные пороги ($W/R=2, 4$ для R2.1; $r/R=1$ для тора);
  - внешние события относительно выделенной оси (`AXIS_TOUCH`, `AXIS_CROSSED_EMBEDDED`);
  - линейчатость ($r_{vv}\equiv 0 \implies g\equiv 0, K\le 0$) и формула $\det(r_{uv},r_u,r_v) = -w^2 k R s_x s_y s_z$;
  - развёртываемость ($K\equiv 0$) и ребро возврата;
  - проекция в устаревший `LegacyGeometryState`.

---

## 5. Производительность и вычислительная архитектура

### 5.1. Диагностика текущих узких мест (измерено на Stage 3A)
Прямой бенчмарк текущего дерева Stage 3A (сетка `120×20`, `Node v22 / V8`) выявил критическую деградацию интерактивности:
1. **Синхронный каскад в `src/App.tsx:212-213`:** на каждый тик ползунка синхронно выполняются `buildCanonicalState(params)` (**~40.9 мс**) и `runGoldenTests(params)` (**~85.3 мс**, где `crossVerifyDiscreteVsAnalytical` запускается 4 раза подряд, плюс `GL 16/32/64` и `Simpson`). Итого **~126.2 мс** на главном потоке UI — без учёта `buildVisualGeometryBundle` (`App.tsx:221`), перестроения меша и рендера React (**< 8 FPS** против бюджета 16.6 мс).
2. **Полное пересоздание WebGL-ресурсов в `src/components/View3D.tsx:417-626`:** смена цветовой карты (`visualColors`), прозрачности или оверлеев уничтожает и заново создаёт все `THREE.BufferGeometry` и `THREE.Material` вместо обновления атрибута `geometry.attributes.color.needsUpdate = true`.
3. **Отсутствие фоновых потоков:** все тяжёлые задачи (параметрические свипы 1D/2D, интервальный поиск самопересечений, адаптивные квадратуры высокой точности, `GT-01..GT-14`) заблокированы главным потоком.

### 5.2. Сравнение двух архитектурных вариантов вычислительного стека

| Критерий | Вариант A: Эволюционный TS + Web Workers + GPU-оптимизация (Vite / React / Three.js) | Вариант B: Радикальный Rust/WASM Core + WebGPU Compute |
|---|---|---|
| **Архитектура** | Чистое TypeScript-ядро `packages/core` (SoA `Float64Array`), вынесение тяжёлых задач (свипы, верификация, интервальный детектор) в пул **Web Workers** с отменой устаревших задач (`AbortController` / epoch ID), инкрементальное обновление буферов Three.js (`Float32Array` in-place). | Переписывание всего ядра на Rust + компиляция в WebAssembly (SIMD) + рендеринг/вычисления на WebGPU. |
| **Производительность (интерактив)** | Слайдер: **< 4 мс** на главном потоке (только позиция меша + in-place буфер), аналитика/интегралы асинхронно за **15–35 мс** в Worker; 2D-свип $50\times 50$: **0.5–2 с** в пуле из 4 воркеров. | Слайдер: **< 2 мс**; 2D-свип и глубокий интервальный поиск: **3–10× быстрее** на CPU-интенсивных циклах. |
| **Сложность и стоимость разработки** | **Низкая–средняя.** Единый язык (TypeScript), единая отладка, мгновенная интеграция с `node:test`, Vite и существующими тестами Stage 3A. | **Очень высокая.** Двуязычный стек (Rust + TS), FFI-маршалинг структур, сложная сборка и дебаг, нестабильная поддержка WebGPU в iframe/headless-браузерах. |
| **Риски** | Интервальный поиск высокой глубины (тысячи патчей) на JS может требовать лимитирования бюджета (`maxNodes`) или отложенного расчёта. | Высокий риск застрять на инфраструктуре (WASM toolchain, WebGPU fallback, сериализация) вместо математического ядра; поломка совместимости в preview-средах. |
| **Рекомендация** | **РЕКОМЕНДУЕТСЯ как основная архитектура (Вариант A+):** чистый TS/SoA + Web Workers + чёткая граница интерфейса `ComputeBackend`, позволяющая в будущем (R5+) подключить опциональный WASM-ускоритель **только** для горячего цикла интервального детектора, не меняя ни одного контракта ядра. | Отклонить для этапов R1–R4; рассматривать лишь как точечный WASM-плагин на позднем этапе при подтверждённом профилированием узком месте. |

### 5.3. Обязательные инженерные правила производительности (Вариант A+)
1. **Трёхуровневый конвейер вычислений (3-Tier Compute Pipeline):**
   - *Tier Fast (< 5 мс, main thread / immediate worker):* валидация, оракул классификации, генерация `Float32Array` вершин/нормалей для 3D-превью;
   - *Tier Analytical (15–50 мс, Web Worker, debounced/cancellable):* адаптивные квадратуры, голономия, дискретная геометрия, поля кривизны для тепловых карт;
   - *Tier Heavy (по запросу или в фоне, Worker Pool):* интервальный сертификатор самопересечений, `Verification Engine` (`GT/GRVL`), 1D/2D параметрические свипы.
2. **In-place мутация буферов Three.js:** раздельные `useEffect` для топологии сетки `(nu, nv)` (пересоздание буферов только при смене разрешения), геометрии вершин (`position.needsUpdate = true`), и цветовой карты (`color.needsUpdate = true`).
3. **Кэширование с инъективным ключом:** LRU-кэш результатов по полному хешу `(modelId, domainSpec, topologySpec, params, deformationSpec, solverPrecision)` — устраняет `D-CODE-03` и повторный расчёт эталонов в A/B-сравнении.
