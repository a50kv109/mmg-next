# Топологические режимы поверхности (`TOPOLOGY_MODES.md`)

**Дата актуализации:** 18 декабря 2026  
**Реализовано в этапах:** `Stage 1 (TopologySpec Foundation)`, `Stage 2 (TopologySpec Production Integration)`, `Stage 3A (n=2 Computational Core)`  
**Ключевые модули:** `src/math/topologyMode.ts`, `src/math/mobius.ts`, `src/math/topology.ts`, `src/math/holonomy.ts`, `src/math/inverseMap.ts`, `src/math/canonicalState.ts`, `src/mmgv/seamAudit.ts`, `src/cutting/materialIdentity.ts`, `src/cutting/chartAdapter.ts`

---

## 1. Зачем введено явное разделение топологических режимов

Параметризация R2.1
$$r(u, v) = \bigl(s_x(R + q\cos\theta)\cos u,\; s_y(R + q\cos\theta)\sin u,\; s_z q\sin\theta\bigr), \quad \theta = \tfrac{n}{2}(u + \phi)$$
при нечётном и чётном числе полуоборотов $n$ задаёт **топологически разные поверхности**:

- при **нечётном $n$** склейка краёв $u=0$ и $u=2\pi$ антипериодическая ($(2\pi, v) \sim (0, -v)$) — получается **неориентируемая лента Мёбиуса**;
- при **чётном $n$** склейка периодическая ($(2\pi, v) \sim (0, +v)$) — получается **ориентируемая полоса с топологией аннулюса** ($S^1 \times [-1, 1]$).

Смешивать эти два класса под одним типом или молча переключать их без явного контракта нельзя: у них различаются число компонент края ($b=1$ против $b=2$), ориентируемость ($\omega=1$ против $\omega=0$), правило свёртки координат через шов, голономия репера, пороги самопересечения и материальная адресация на шве.

Поэтому на этапах **Stage 1–3A** введён единый контракт `SurfaceTopologySpec` (`src/math/topologyMode.ts`).

---

## 2. Контракт `SurfaceTopologySpec` (`src/math/topologyMode.ts`)

```ts
export type SurfaceTopologyMode = 'mobius' | 'orientable-annulus';
export type SeamCombinatorialKind = 'mobius' | 'cylinder';

export interface SurfaceTopologySpec {
  n: number;
  mode: SurfaceTopologyMode;
  mapV: (v: number) => number;
  vGlueJacobianSign: 1 | -1;
  boundaryComponents: 1 | 2;
  orientable: boolean;
  semanticId: string;
  combinatorialKind: SeamCombinatorialKind;
}
```

### Сводная таблица режимов

| Свойство | `'mobius'` (нечётные $n = 2p+1$) | `'orientable-annulus'` (чётные $n = 2m$) | `'control-cylinder'` (только эталонный контроль в `topology.ts` / `holonomy.ts`) |
|---|---|---|---|
| **Правило склейки `mapV(v)`** | $v \mapsto -v$ (антипериодическая) | $v \mapsto +v$ (периодическая) | $v \mapsto +v$ (периодическая) |
| **Знак якобиана `vGlueJacobianSign`** | `-1` | `+1` | `+1` |
| **Компоненты края $b$** | `1` | `2` | `2` |
| **Ориентируемость (`orientable` / $\omega$)** | `false` ($\omega = 1$) | `true` ($\omega = 0$) | `true` ($\omega = 0$) |
| **Эйлерова характеристика $\chi$ / $\beta_1$** | $\chi = 0$, $\beta_1 = 1$ | $\chi = 0$, $\beta_1 = 1$ | $\chi = 0$, $\beta_1 = 1$ |
| **Гауссова кривизна $K$** | $K < 0$ (скрученная линейчатая) | $K < 0$ (скрученная линейчатая, **НЕ** плоский цилиндр!) | $K \equiv 0$ (плоский цилиндр) |
| **`combinatorialKind`** | `'mobius'` | `'cylinder'` | `'cylinder'` |
| **`TopologyConformanceStatus` (`topology.ts`)** | `'CONFORMS_MOBIUS'` | `'CYLINDER_TOPOLOGY'` *(комбинаторный токен аннулюса)* | `'CYLINDER_TOPOLOGY'` |
| **`semanticId`** | `mobius-stand::surface::classical-mobius-n1` (или `experimental-mobius-n{n}`) | `mobius-stand::surface::orientable-annulus` | `mobius-stand::surface::control-cylinder` |
| **Голономия $2\pi$ (`det(H_2pi)`)** | `-1` (`seamNormalDot = -1`) | `+1` (`seamNormalDot = +1`) | `+1` (`seamNormalDot = +1`) |

> **Важное терминологическое разграничение:** `orientable-annulus` и `control-cylinder` имеют одинаковый **комбинаторный** тип склейки (`combinatorialKind = 'cylinder'`, $c=1, \chi=0, \beta_1=1, b=2, \omega=0$), поэтому `inspectMeshTopology` возвращает для обоих статус `CYLINDER_TOPOLOGY`. Однако в `GlueMap` (`src/math/topology.ts:24`) поле `surfaceTopologyMode` строго различает `'orientable-annulus'` и `'control-cylinder'`, а геометрически аннулюс при $n=2$ имеет строго отрицательную гауссову кривизну $K < 0$ в отличие от плоского цилиндра ($K \equiv 0$).

---

## 3. Контракт валидации `validateInputs` (Stage 3A)

В `src/math/mobius.ts:25-72` поле `MobiusParams.topologyMode?: SurfaceTopologyMode` контролирует допуск в production runtime:

| Вход (`n`, `topologyMode`) | Результат `validateInputs` | `classifyGeometryState` | Пояснение |
|---|---|---|---|
| `n = 1`, `topologyMode: undefined` | **`OK`** | 5-режимная классификация (`VALID`..`SELF_INTERSECTING` при $\phi=0$) | Полная обратная совместимость с R2.1 |
| `n = 1`, `topologyMode: 'mobius'` | **`OK`** | То же | Явный режим согласован с нечётностью |
| `n = 1`, `topologyMode: 'orientable-annulus'` | **`INVALID_DOMAIN`** | `NOT_EVALUATED` | Противоречие чётности и режима |
| `n = 3, 5, ...` (нечётные), `undefined` или `'mobius'` | **`OK`** | `UNCLASSIFIED_EXPERIMENTAL` | Экспериментальная лента Мёбиуса |
| `n = 2`, `topologyMode: 'orientable-annulus'` | **`OK`** | `VALID` ($W/R<2$), `AXIS_TOUCH` ($W/R=2$), `SELF_INTERSECTING` ($W/R>2$) | **Единственный чётный режим, включённый в Stage 3A** |
| `n = 2`, `topologyMode: undefined` | **`INVALID_DOMAIN`** | `NOT_EVALUATED` | Защита от случайного неявного переключения в аннулюс |
| `n = 2`, `topologyMode: 'mobius'` | **`INVALID_DOMAIN`** | `NOT_EVALUATED` | Противоречие чётности и режима |
| `n = 4, 6, ...` (чётные $\ge 4$), любой `topologyMode` | **`INVALID_DOMAIN`** | `NOT_EVALUATED` | **Намеренно заблокировано до Stage 3B** |
| Нецелое или $n < 1$ | **`INVALID_DOMAIN`** | `NOT_EVALUATED` | Незамкнутая/некорректная поверхность |

Дополнительно `resolveTopologyMode(n, requestedMode)` (`src/math/topologyMode.ts:24-38`) выбрасывает `RangeError`, если переданный `requestedMode` противоречит чётности `n`.

---

## 4. Сквозная интеграция `SurfaceTopologySpec` по модулям (Stage 2–3A)

| Модуль | Как используется `SurfaceTopologySpec` |
|---|---|
| `src/math/topology.ts` | `buildGlueMapForTopology` и `buildQuotientMeshForTopology` строят склейку `(nu, j) ~ (0, nv - j)` для `'mobius'` и `(nu, j) ~ (0, j)` для `'orientable-annulus'`, кодируя `mode` в `meshVertexIds` и `surfaceSemanticId`. |
| `src/math/inverseMap.ts` | `wrapSurfaceDomain(u, v, n)` применяет `topology.mapV(v)` при пересечении шва $u \in [0, 2\pi)$; `findPreimageSet` использует `topology.mapV` при дедупликации кандидатов через шов. |
| `src/math/holonomy.ts` | `createMobiusSurfaceEvaluator` передаёт `topology.mapV` и `topology.vGlueJacobianSign` в `seamGluing`, обеспечивая `seamNormalDot = -1` для нечётных $n$ и `+1` для $n=2$. |
| `src/math/mobius.ts` | `computeGlobalStats` проверяет невязку шва `seamMaxResidual` по паре `r(0, v)` и `r(2π, topology.mapV(v))`. |
| `src/math/mesh.ts` и `crossVerification.ts` | Строят фактор-сетку через `buildGlueMapForTopology` / `buildQuotientMeshForTopology`. |
| `src/math/canonicalState.ts` | `buildSemanticId` требует явный `topologyMode='orientable-annulus'` для `n=2`; `buildCanonicalState` передаёт `topology` в инспекцию сетки. *(Замечание: `buildConfigurationId` по-прежнему кодирует 9 числовых полей `R, W, n, sx, sy, sz, tw, nu, nv` без отдельного токена `mode`, поскольку в допустимом домене чётность $n$ однозначно определяет режим.)* |
| `src/cutting/materialIdentity.ts` и `chartAdapter.ts` | Канонизация точек `canonicalizePoint(u, v, n)` и адресация материала используют `topology.mapV(v)`. |
| `src/mmgv/representationBus.ts`, `seamAudit.ts`, `visualGeometry.ts`, `materialSpatialMetrics.ts` | Шина представлений, 5-групповой аудит шва `auditMobiusSeam`, материальная ссылка `modelId` и подсветка рёбер шва `isSeamMaterialNodeId` параметризованы через `topology.mode` и `topology.vGlueJacobianSign`. |

---

## 5. Границы Stage 3A и условия перехода к Stage 3B (`n=4`) и Stage 4 (UI)

1. **Stage 3B (`n=4`) не начат.** Для его включения потребуются:
   - отдельное разрешение владельца проекта;
   - расширение `validateInputs` и `classifyGeometryState` с учётом специфики $n=4$ ($m=2$: $2$ горизонтальных перпендикулярных луча, 4-кратная осевая ветвь, порог прямого пересечения $\alpha = 90^\circ$ при $W/R = 2(1 + 2/\sqrt{3}) \approx 4.3094$);
   - целевой тестовый пакет `n4.test.ts` со свидетелями E-02B и новый расширенный манифест.
2. **Stage 4 (UI) не начат.** Перед включением `n=2` в пользовательский интерфейс обязательно устранить жёсткие допущения `mobius` в UI:
   - в `ParameterSpace2D.tsx` заменить жёсткие антипериодические стрелки и двойника `mapV(-v)` на чтение `createSurfaceTopologySpec(params.n, params.topologyMode)`;
   - в `ParameterRail.tsx` ввести явный переключатель `topologyMode`, адаптивные маркеры `W/R` (без `4R Self-Contact` для `n=2`) и управление `twistOffset`;
   - в `AnalysisConsole.tsx` убрать захардкоженную подпись `(0, v) ~ (2π, -v)` и адаптировать вкладку `Holonomy` для ориентируемых поверхностей;
   - в `Navbar.tsx` и `View3D.tsx` визуально различать `mobius` и `orientable-annulus` (см. [`../ui-design/VISUALIZATION_CAPABILITIES.md`](../ui-design/VISUALIZATION_CAPABILITIES.md)).
