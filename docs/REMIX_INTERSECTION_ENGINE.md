# MMG REMIX — Архитектура движка самопересечений (`REMIX_INTERSECTION_ENGINE`)

**Статус документа:** Intersection Engine Specification (Этап R1/R4 REMIX)  
**Назначение:** Формальная математическая постановка задачи самопересечений на фактор-поверхностях, строгая таксономия событий, 4-уровневая гибридная архитектура (аналитические оракулы + BVH + интервальная сертификация + верификация свидетелей) и защита от ложных доказательств.  
**Опирается на:** [`REMIX_MATHEMATICAL_AUDIT.md`](./REMIX_MATHEMATICAL_AUDIT.md), `docs/research/E02B_RESULTS/E02B_FINAL_REPORT.md`, `docs/research/knowledge-base/METHOD_LIMITATIONS.md` (`MMG-KB-008`, `MMG-KB-009`).

---

## 1. Математическая постановка задачи на фактор-области

Пусть поверхность задана отображением $\mathbf{r}: \Omega \to \mathbb{R}^3$ с фактор-отождествлением границ $\sim_{\text{glue}}$, порождающим фактор-пространство $Q = \Omega / \sim_{\text{glue}}$ и естественную проекцию $\pi: \Omega \to Q$. Предполагается, что отображение $\mathbf{r}$ совместимо со склейкой ($\mathbf{r}(x) = \mathbf{r}(x')$ при $x \sim_{\text{glue}} x'$), поэтому определено непрерывное отображение $\bar{\mathbf{r}}: Q \to \mathbb{R}^3$.

**Определение (Локус самопересечений):**
$$\Sigma(\bar{\mathbf{r}}) = \Bigl\{ \{q_1, q_2\} \subset Q \;\Big|\; q_1 \neq q_2 \;\text{ и }\; \bar{\mathbf{r}}(q_1) = \bar{\mathbf{r}}(q_2) \Bigr\}, \qquad \mathcal{I}(\bar{\mathbf{r}}) = \bigl\{ p \in \mathbb{R}^3 \;\big|\; |\bar{\mathbf{r}}^{-1}(p)| \ge 2 \bigr\}.$$

### 1.1. Фактор-метрика $d_Q$ (устранение ложных срабатываний на шве)
Наивное условие $\|x_1 - x_2\|_{\mathbb{R}^2} > \delta$ в параметрическом прямоугольнике $\Omega$ **ошибочно**, поскольку:
1. точки $(0, v)$ и $(2\pi, -v)$ на ленте Мёбиуса имеют $\|x_1 - x_2\| \ge 2\pi$, но представляют **одну и ту же точку** в $Q$ ($d_Q = 0$);
2. две близкие точки $(0+\varepsilon, v)$ и $(2\pi-\varepsilon, -v)$ по разные стороны шва образуют локальную окрестность одной точки в $Q$ ($d_Q = 2\varepsilon \to 0$) и на регулярном погружении не могут пересекаться, но их наивная сетка воспринимает как «далёкие»!

**Определение $d_Q$:** для прямоугольной области $\Omega$ с правилами склейки $\mathcal{G}$ (подгруппа сдвигов/отражений на накрывающем пространстве $\tilde{\Omega}$):
$$d_Q\bigl([x_1], [x_2]\bigr) = \min_{g \in \mathcal{G}_{\text{adj}}} \bigl\|\tilde{x}_1 - g(\tilde{x}_2)\bigr\|_{\text{norm}},$$
где $\mathcal{G}_{\text{adj}}$ — конечный набор из не более чем 9 смежных копий фундаментальной области (сам прямоугольник + переходы через `uGluing`, `vGluing` и углы), а $\|\cdot\|_{\text{norm}}$ — безразмерная норма на $[0,1]^2$. Для полюсов (`POLE_COLLAPSE`) точки на стянутом крае отождествляются в одну точку $d_Q = 0$.

---

## 2. Строгая таксономия событий (6 непересекающихся классов)

Движок обязан строго различать следующие феномены и **никогда** не смешивать их:

| # | Класс события | Математический критерий | Является ли самопересечением? | Пример в MMG |
|---|---|---|---|---|
| **1** | `QUOTIENT_SEAM_IDENTITY` | $d_Q([x_1], [x_2]) = 0$, $\mathbf{r}(x_1) = \mathbf{r}(x_2)$ | **Нет** (одна точка многообразия) | $(0, v) \sim (2\pi, (-1)^n v)$ |
| **2** | `TRANSVERSAL_SELF_INTERSECTION` | $d_Q > 0$, $\mathbf{r}(x_1)=\mathbf{r}(x_2)$, обе точки регулярны, $x_1, x_2 \in \operatorname{int}(Q)$, $\mathbf{n}_1 \times \mathbf{n}_2 \neq 0$ (угол $\alpha > 0$) | **Да** (устойчивое пересечение, локально 1D кривая) | Ветвь III при $W/R>4$ ($n=1$); лучи $z=0$ при $W/R>2$ (чётные $n=2m$, E-02B) |
| **3** | `TANGENTIAL_SELF_CONTACT` | $d_Q > 0$, $\mathbf{r}(x_1)=\mathbf{r}(x_2)$, обе точки регулярны, $\mathbf{n}_1 \times \mathbf{n}_2 = 0$ ($\mathbf{n}_1 = \pm \mathbf{n}_2$, угол $\alpha = 0^\circ$) | **Да** (вырожденный/пороговый контакт; порядок касания определяется разностью форм $II_1 - II_2$) | Осевой отрезок чётных $n=2m$ ($m$ пар параллельных плоскостей $\mathbf{n}_{j+m}=(-1)^{m+1}\mathbf{n}_j$) |
| **4** | `BOUNDARY_SELF_CONTACT` | $d_Q > 0$, $\mathbf{r}(x_1)=\mathbf{r}(x_2)$, хотя бы одна точка лежит на свободном крае $\partial Q$; может быть под **ненулевым углом** ($\alpha > 0$) | **Да** (односторонний граничный контакт — порог потери вложения!) | $n=1, W/R=4$ ($\alpha=90^\circ$ в изотропии); $n=3, W/R=2$ ($\alpha=60^\circ$); $n=2, W/R=2$ ($\alpha=0^\circ$) |
| **5** | `EXTRINSIC_AXIS_EVENT` | $|\bar{\mathbf{r}}^{-1}(p)| = 1$ (инъективность сохранена!), но $p$ пересекает внешнюю геометрическую ось модели | **Нет** (поверхность остаётся вложенной!) | $n=1, W/R=2$ (`AXIS_TOUCH`) и $2 < W/R < 4$ (`AXIS_CROSSED_EMBEDDED`) |
| **6** | `LOCAL_DEGENERACY` | $J(x) = \|\mathbf{r}_u \times \mathbf{r}_v\| = 0$ (потеря ранга $D\mathbf{r}$) | **Отдельное явление** (потеря погружения; в окрестности сингулярности локальная инъективность может рушиться) | Ребро возврата развёртываемой полосы, pinch-point зонтика Уитни |

---

## 3. Четырёхуровневая гибридная архитектура (Tier 0 – Tier 3)

Главный урок экспериментов E-02, E-02A и E-02B (`MMG-KB-008`, `MMG-KB-009`):
- **Сетка треугольников (Мёллер–Трамбор)** быстра, но **пропускает** граничные и точечные контакты (ложноотрицательна на $W/R=2$ и $W/R=4$ при несогласованном $N_u$ или $\phi\neq 0$).
- **Мультистарт LM / Ньютона–Гаусса** точен локально, но **неполноценен** (пропускает прообразы, как подтверждено на $n=1, \phi=0.37, W/R=4$).
- **Только аналитические теоремы и интервальная арифметика** способны **доказать отсутствие** самопересечений (`EMBEDDED`).

Поэтому `Intersection Engine` строится как **4-уровневый конвейер с явным потолком эпистемической строгости на каждом уровне**:

```
┌────────────────────────────────────────────────────────────────────────────┐
│ TIER 0: ANALYTICAL ORACLE REGISTRY  (Потолок: PROVED)                      │
│ • Проверяет строгие предикаты применимости (модель, параметры, Phi === I). │
│ • Если сработал оракул — возвращает точный статус, свидетели и локус       │
│   со ссылкой theoremRef (например, R2.1 n=1, E-02B для всех чётных n=2m).  │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ Нет оракула (или запрошена независимая
                                    │ перепроверка оракула Verification Engine)
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ TIER 1: CERTIFIED BROAD-PHASE (Interval Patch BVH)  (Потолок: CERTIFIED)   │
│ • Рекурсивное разбиение Ω на патчи B_i = [u_a, u_b] × [v_a, v_b].          │
│ • Для каждого патча: интервальный AABB r(B_i) + интервальный конус         │
│   нормалей/якобиана J(B_i) (критерий Гауссовой карты / инъективности!).    │
│ • Исключение:                                                              │
│   (a) Отсечение пар (B_i, B_j) с пустым пересечением AABB r(B_i)∩r(B_j)=∅; │
│   (b) Самоисключение соседних/одинаковых патчей: если на B_i∪B_j существует│
│       направление w ∈ R^3 с inf(w · (r_u × r_v)) > 0 (или условие Липшица  │
│       + положительный градиент вдоль проекции), патч гарантированно        │
│       инъективен внутри себя (Volino–Thalmann / нормальный конус < π/2)!   │
│ • Если очередь пар опустела → CERTIFIED EMBEDDED!                          │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ Остались неисключённые пары (B_i, B_j)
                                    │ (или модель без evaluateInterval ->
                                    │ fallback на дискретный BVH + HEURISTIC)
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ TIER 2: NARROW-PHASE SOLVER (Refinement & Exclusion)                       │
│ • Ветка 2A (Certified, если доступен evaluateInterval):                    │
│   Интервальный оператор Кравчика (Krawczyk) / Interval Newton на системе   │
│   F(u1,v1,u2,v2) = r(u1,v1) - r(u2,v2) = 0 (в 3D системе: фиксация одного  │
│   параметра для трассировки 1D-кривой или граничная система 3×3 при v=±1!).│
│ • Ветка 2B (Heuristic Candidate Finder — всегда доступен):                 │
│   1) Мёллер–Трамбор по треугольникам несмежных патчей (внутренние кривые); │
│   2) Отдельный граничный поиск (Boundary-Interior & Boundary-Boundary):    │
│      минимизация ||r(u1, ±1) - r(u2, v2)||^2 с мультистартом LM!           │
│      (Закрывает провал MMG-KB-008 и MMG-KB-009 на граничных контактах!)    │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ Сырые пары-кандидаты (x1, x2)
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ TIER 3: WITNESS CERTIFICATION & CLASSIFICATION                             │
│ • Дедупликация по фактор-метрике d_Q (исключение шва и дублей).            │
│ • Локальная полировка LM / Gauss-Newton с проекцией на Ω (до 1e-14).       │
│ • Расчёт:                                                                  │
│   - относительная невязка ||r(x1) - r(x2)|| / L_char;                      │
│   - кратность узла (кластеризация прообразов одного p ∈ R^3);              │
│   - угол между касательными плоскостями α = arccos(|n1 · n2|);             │
│   - тип контакта (TRANSVERSAL / TANGENTIAL / BOUNDARY_CONTACT);            │
│   - локальный статус регулярности в обеих точках (J1, J2).                 │
│ • Присвоение EvidenceRecord строго по фактическому пути доказательства!    │
└────────────────────────────────────────────────────────────────────────────┘
```

### 3.1. Критическая деталь Tier 1: как исключать соседние патчи без «слепой зоны»?
В наивных алгоритмах смежные патчи $B_i, B_j$ просто пропускаются (`skip adjacent`), что создаёт слепую зону (если поверхность «схлопывается» сама в себя около складки, её не заметят).
В MMG Next используется **строгий геометрический критерий локальной инъективности (Normal Cone / Monotonic Projection Test)**:
- Объединение $U = B_i \cup B_j$ (или одиночный патч $B_i$) локально инъективно, если существует ортонормированный базис $(\mathbf{e}_1, \mathbf{e}_2)$ такой, что интервальный якобиан проекции $(u,v) \mapsto (\mathbf{e}_1 \cdot \mathbf{r}(u,v),\; \mathbf{e}_2 \cdot \mathbf{r}(u,v))$ строго невырожден всюду на $U$:
  $$0 \notin \det \begin{pmatrix} \mathbf{e}_1 \cdot \mathbf{r}_u(U) & \mathbf{e}_1 \cdot \mathbf{r}_v(U) \\ \mathbf{e}_2 \cdot \mathbf{r}_u(U) & \mathbf{e}_2 \cdot \mathbf{r}_v(U) \end{pmatrix}$$
  и граница $\partial U$ отображается в простую кривую в плоскости $(\mathbf{e}_1, \mathbf{e}_2)$ (для достаточно мелких выпуклых прямоугольников на гладкой регулярной поверхности $U$ достаточно строгого знака интервального определителя + монотонности границ, т.е. диффеоморфизма на выпуклый образ!).
- Для регулярного погружения при уменьшении диаметра патчей это условие **гарантированно выполняется за конечное число делений**! Если оно не выполняется при достижении лимита глубины — пара помечается как `UNRESOLVED_PATCH_PAIR` (возможное вырождение или касание), и движок **не имеет права** заявлять `CERTIFIED EMBEDDED`.

### 3.2. Отдельный граничный решатель (закрытие `MMG-KB-008` и `MMG-KB-009`)
Поскольку первый самоконтакт на поверхностях с краем ($b \ge 1$) почти всегда возникает на границе $\partial Q$ (как $W/R=4$ для $n=1$ и $W/R=2$ для всех $n\ge 2$), в Tier 2B встроен выделенный подсолвер **Boundary-Surface Contact Search**:
1. **Boundary–Boundary ($1D \times 1D \to \mathbb{R}^3$):** минимизация $f(s_1, s_2) = \|\mathbf{r}(\gamma_1(s_1)) - \mathbf{r}(\gamma_2(s_2))\|^2$ по свободным краям $\partial Q$ при $d_Q > \delta$.
2. **Boundary–Interior ($1D \times 2D \to \mathbb{R}^3$):** система из 3 уравнений с 3 неизвестными $\mathbf{r}(\gamma(s)) - \mathbf{r}(u, v) = \mathbf{0}$ (точно квадратная система $3 \times 3$! Решается методом Ньютона с точным $3\times 3$ якобианом из `Dual2` и проверяется оператором Кравчика!).
   - *Математическое замечание:* именно квадратность системы $3\times 3$ для Boundary–Interior делает контакт $n=1, W/R=4$ ($(0,-1)$ и $(\pi,0)$) изолированной точкой, идеально улавливаемой 3D-оператором Кравчика даже при произвольном $\phi$ и анизотропии!

---

## 4. Контракты TypeScript для `Intersection Engine`

```ts
export type IntersectionKind =
  | 'TRANSVERSAL_SELF_INTERSECTION'
  | 'TANGENTIAL_SELF_CONTACT'
  | 'BOUNDARY_SELF_CONTACT';

export interface IntersectionWitness {
  readonly id: string;
  readonly kind: IntersectionKind;
  readonly pointR3: Vec3;
  readonly preimages: readonly UVPoint[];    // >= 2 фактор-различных точек
  readonly multiplicity: number;             // preimages.length
  readonly minQuotientDistance: number;      // min d_Q между прообразами
  readonly relativePositionResidual: number; // max ||r(x_i) - p|| / L_char
  readonly tangentPlaneAnglesDeg: readonly number[]; // углы между нормалями пар листов
  readonly onBoundaryMask: readonly boolean[];
  readonly certification: 'ANALYTICAL_WITNESS' | 'INTERVAL_CERTIFIED' | 'NUMERICAL_REFINED';
}

export interface IntersectionLocusComponent {
  readonly dimension: 0 | 1 | 2;             // 0 = изолированный контакт, 1 = кривая пересечения, 2 = совпадение кусков
  readonly kind: IntersectionKind;
  readonly multiplicity: number;
  readonly samplePolylineR3?: readonly Vec3[];
  readonly preimageBranchesUV?: readonly (readonly UVPoint[])[];
  readonly description: string;
}

export interface IntersectionReport {
  readonly status:
    | 'EMBEDDED'
    | 'BOUNDARY_SELF_CONTACT'
    | 'TANGENTIAL_SELF_CONTACT'
    | 'TRANSVERSAL_SELF_INTERSECTING'
    | 'MIXED_SELF_INTERSECTING'
    | 'UNKNOWN';
  readonly witnesses: readonly IntersectionWitness[];
  readonly locusComponents: readonly IntersectionLocusComponent[];
  readonly unresolvedPatchCount: number;     // > 0 запрещает статус CERTIFIED EMBEDDED!
  readonly budgetExhausted: boolean;
  readonly evidence: EvidenceRecord;
}
```

---

## 5. Жёсткая матрица эпистемических ограничений (Anti-False-Proof Rules)

| Фактический путь расчёта | Найдены валидные свидетели? | `unresolvedPatchCount` | Разрешённый `status` | Максимальный `EvidenceTier` |
|---|---|---|---|---|
| **Tier 0 (Аналитический оракул)** в своей области применимости | Нет | `0` | `EMBEDDED` | `PROVED` |
| **Tier 0 (Аналитический оракул)** в своей области применимости | Да | `0` | `*_SELF_CONTACT` / `*_SELF_INTERSECTING` | `PROVED` |
| **Tier 1 + 2A (Интервальный BVH)** завершён в рамках бюджета | Нет | `0` | `EMBEDDED` | `CERTIFIED` |
| **Tier 1 + 2A (Интервальный BVH)** исчерпал бюджет или имеет неисключённые пары | Нет | `> 0` | **`UNKNOWN`** *(запрещено писать `EMBEDDED`!)* | `HEURISTIC` |
| **Tier 2B (Сетка + мультистарт LM)** без интервального исключения | Нет | `N/A` | **`UNKNOWN`** *(с пометкой `noCandidatesFound`)* | `HEURISTIC` |
| **Любой уровень** нашёл подтверждённый свидетель ($d_Q > \delta$, $\text{res} < 10^{-12}$, регулярные точки) | Да | Любой | `*_SELF_CONTACT` / `*_SELF_INTERSECTING` *(с оговоркой «список компонент может быть неполным» при `unresolved > 0`)* | `VERIFIED_NUM` (или `CERTIFIED` при Кравчике) |

> **Правило асимметрии доказательства:** один численно проверенный свидетель с невязкой $10^{-14}$ и $d_Q > 0$ **строго опровергает** глобальную инъективность (с точностью до строгого сертификата существования), тогда как отсутствие найденных кандидатов на сетке **никогда** не доказывает инъективность!

---

## 6. Реестр аналитических оракулов (Tier 0) на старте MMG Next

1. **`oracle-r21-n1-invariance`** (`MMG-KB-001, 002, 004, 007`):
   - *Условие применимости:* `modelId === 'canonical-ruled-strip'`, `n === 1`, `transforms` содержат только `AnisotropicScale` ($s_x,s_y,s_z>0$) и жёсткие движения, **произвольный $\phi \in \mathbb{R}$** (устранение искусственного ограничения `D-CODE-04`!).
   - *Выход:* `EMBEDDED` ($W/R<4$, с событиями `AXIS_TOUCH` при $W/R=2$ и `AXIS_CROSSED_EMBEDDED` при $2<W/R<4$), `BOUNDARY_SELF_CONTACT` ($W/R=4$, точные 2 свидетеля), `TRANSVERSAL_SELF_INTERSECTING` ($W/R>4$, точные свидетели Ветви III).
2. **`oracle-r21-even-e02b`** (`E02B-C1..C6`):
   - *Условие применимости:* `modelId === 'canonical-ruled-strip'`, **любое чётное $n = 2m \ge 2$**, $\phi \in \mathbb{R}$, $s_x,s_y,s_z>0$.
   - *Выход:* `EMBEDDED` ($W/R<2$), `BOUNDARY_SELF_CONTACT` ($W/R=2$, $2m$ точных граничных свидетелей в $(0,0,0)$), `MIXED_SELF_INTERSECTING` ($W/R>2$: осевой отрезок кратности $2m$ с параллельными парами + $m$ трансверсальных лучей в $z=0$ с замкнутой формулой угла $\sin\alpha(\delta)$ и событием $90^\circ$ при $m\ge 2, W/R = 2(1+m/\sqrt{m^2-1})$).
3. **`oracle-r21-odd-ge3-partial`** (`MMG-KB-001, 002, 004`):
   - *Условие применимости:* `modelId === 'canonical-ruled-strip'`, нечётные $n \ge 3$, $\phi \in \mathbb{R}$, $s_x,s_y,s_z>0$.
   - *Выход:* `EMBEDDED` (`PROVED` при $W/R<2$); `BOUNDARY_SELF_CONTACT` (`PROVED` при $W/R=2$, $n$ свидетелей); `TRANSVERSAL_SELF_INTERSECTING` (`PROVED` факт самопересечения при $W/R>2$ по осевым свидетелям, с явным ограничением `locusCompleteness: 'PARTIAL'` при $W/R>4, n\ge 5$ согласно `MMG-KB-011`!).
4. **`oracle-standard-torus`**:
   - *Условие применимости:* `modelId === 'torus'`, $R > 0, r > 0$.
   - *Выход:* `EMBEDDED` при $r < R$; `LOCAL_DEGENERACY` (horn torus) при $r = R$; `TRANSVERSAL_SELF_INTERSECTING` (spindle torus) при $r > R$.

**Важное требование верификации:** в режиме аудита `Verification Engine` принудительно отключает Tier 0 и запускает Tier 1–3 на конфигурациях с известными оракулами (`n=1, 2, 3, 4`, тор), требуя полного совпадения вердиктов и свидетелей!
