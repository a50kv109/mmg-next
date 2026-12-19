# E-02C: Независимая аналитическая верификация E-02B (`E02C_ANALYTICAL_VERIFICATION.md`)

**Дата проверки:** 2026-12-19  
**Категория проверки:** Математическое доказательство (независимый вывод с нуля по исходным формулам `src/math/mobius.ts`)  
**Итоговый статус раздела:** **`VERIFIED`** *(все аналитические утверждения Лемм 1–2 и Теорем E02B-1..E02B-4 независимо передоказаны с нуля без единой логической дыры или ошибки перехода)*.

---

## 1. Сверка номенклатуры утверждений и параметризации

### 1.1. Замечание по нумерации теорем
В задании E-02C упоминается «теоремы `E02B-T1`–`E02B-T5`» (из ошибочной сводки в `E02C_SOURCE_INVENTORY.md:91`). Фактически в `docs/research/E02B_RESULTS/E02B_ANALYTICAL_DERIVATION.md` содержатся **6 основных аналитических утверждений**:
- **Лемма 1** (анизотропная редукция и разбиение на Ветви I, II, III);
- **Лемма 2** (тривиальность Ветви II на $Q_{\text{even}}$);
- **Теорема E02B-1** (полная классификация осевой Ветви I);
- **Теорема E02B-2** (пустота внеосевых решений вне $z = 0$);
- **Теорема E02B-3** (полная классификация внеосевой Ветви III в $z = 0$);
- **Теорема E02B-4** (строгая трансверсальность Ветви III, закон $\sin\alpha(\delta)$ и порог $\alpha = 90^\circ$).

Ниже каждое из этих шести утверждений проверено **независимо от текста E-02B**, напрямую от исходного кода `src/math/mobius.ts`.

### 1.2. Сверка параметризации с исходным кодом `src/math/mobius.ts`
Прямое сопоставление `evaluateMobiusPosition` (`src/math/mobius.ts:86-105`, совпадает по формулам с историческим `40499de4:src/math/mobius.ts:74-93`) и `evaluateMobiusDerivatives` (`src/math/mobius.ts:111-162`):
$$w = \frac{W}{2} > 0, \qquad q = wv \in [-w, w], \qquad k = \frac{n}{2}, \qquad \theta(u) = k(u + \phi), \qquad A(u, q) = R + q\cos\theta(u),$$
$$r(u, v) = \bigl(s_x A(u, q)\cos u,\; s_y A(u, q)\sin u,\; s_z q\sin\theta(u)\bigr), \qquad (u, v) \in [0, 2\pi] \times [-1, 1],$$
где $R > 0$, $W > 0$, $\phi = \text{twistOffset} \in \mathbb{R}$, $s_x, s_y, s_z > 0$.

Проверены все частные производные в `evaluateMobiusDerivatives`:
- $A_u = -qk\sin\theta$, $A_v = w\cos\theta$, $A_{uu} = -qk^2\cos\theta$, $A_{uv} = -wk\sin\theta$, $A_{vv} = 0$;
- $r_u = \bigl(s_x(A_u\cos u - A\sin u),\; s_y(A_u\sin u + A\cos u),\; s_z qk\cos\theta\bigr)$;
- $r_v = \bigl(s_x A_v\cos u,\; s_y A_v\sin u,\; s_z w\sin\theta\bigr)$;
- $r_{vv} \equiv (0, 0, 0)$.

**Вердикт по параметризации:** формулы E-02B **точно совпадают** с исходным кодом (`VERIFIED`).

### 1.3. Проверка фактор-области и граничной склейки для чётных $n = 2m$ ($m \in \mathbb{Z}_{\ge 1}$)
При $n = 2m$, $k = m \in \mathbb{Z}_{\ge 1}$:
$$\theta(u + 2\pi) = m(u + 2\pi + \phi) = \theta(u) + 2m\pi \implies \cos\theta(u + 2\pi) = \cos\theta(u),\quad \sin\theta(u + 2\pi) = \sin\theta(u).$$
Так как $\cos(u + 2\pi) = \cos u$ и $\sin(u + 2\pi) = \sin u$:
$$r(2\pi, v) = r(0, v), \quad r_u(2\pi, v) = r_u(0, v), \quad r_v(2\pi, v) = r_v(0, v), \quad \mathbf{n}(2\pi, v) = \mathbf{n}(0, v).$$
Фактор-пространство $Q_{\text{even}} = ([0, 2\pi] \times [-1, 1]) / \{(2\pi, v) \sim (0, v)\}$ гомеоморфно компактному ориентируемому аннулюсу $S^1 \times [-1, 1]$ ($b = 2, \omega = 0, \chi = 0$). Полуоткрытый прямоугольник $\Omega_0 = [0, 2\pi) \times [-1, 1]$ находится в строгой биекции с $Q_{\text{even}}$. **Статус: `VERIFIED`.**

---

## 2. Независимая проверка Лемм 1–2 и Теорем E02B-1..E02B-4

### 2.1. Лемма 1 (Анизотропная редукция и разбиение на Ветви I, II, III) — **`VERIFIED`**
- **Утверждение:** при $s_x, s_y, s_z > 0$ уравнение $r(u_1, v_1) = r(u_2, v_2)$ эквивалентно системе $(S)$: $A_1\cos u_1 = A_2\cos u_2$, $A_1\sin u_1 = A_2\sin u_2$, $q_1\sin\theta_1 = q_2\sin\theta_2$, полностью независимой от $(s_x, s_y, s_z)$, и разбивается на три попарно непересекающихся случая: (I) $A_1 = A_2 = 0$; (II) $A_1 = A_2 \neq 0, u_2 \equiv u_1 \pmod{2\pi}$; (III) $A_1 = -A_2 \neq 0, u_2 \equiv u_1 + \pi \pmod{2\pi}$.
- **Проверка переходов:**
  1. Покомпонентное деление на $s_x, s_y, s_z > 0$ — равносильный переход (т. к. все масштабы строго положительны).
  2. Сумма квадратов первых двух уравнений даёт $A_1^2 = A_2^2 \iff (A_1 - A_2)(A_1 + A_2) = 0$.
  3. Три дизъюнктных исхода: $A_1 = A_2 = 0$; $A_1 = A_2 \neq 0$ (деление на $A_1$ даёт единичные векторы $(\cos u_1, \sin u_1) = (\cos u_2, \sin u_2) \iff u_2 - u_1 \in 2\pi\mathbb{Z}$); $A_1 = -A_2 \neq 0$ (деление на $A_1$ даёт $(\cos u_1, \sin u_1) = -(\cos u_2, \sin u_2) \iff u_2 - u_1 \in \pi + 2\pi\mathbb{Z}$).
- **Полнота:** дизъюнкция логически исчерпывающая, пропущенных веток нет. **Статус: `VERIFIED`.**

### 2.2. Лемма 2 (Тривиальность Ветви II) — **`VERIFIED`**
- **Проверка:** на $\Omega_0 = [0, 2\pi) \times [-1, 1]$ условие $u_2 \equiv u_1 \pmod{2\pi}$ равносильно $u_2 = u_1$ (а на замкнутом $[0, 2\pi]$ добавляет лишь отождествлённый шов $\{0, 2\pi\}$ с $\theta_2 - \theta_1 = \pm 2m\pi$). В обоих случаях $\cos\theta_1 = \cos\theta_2$ и $\sin\theta_1 = \sin\theta_2$. Тогда $A_1 = A_2$ и $q_1\sin\theta_1 = q_2\sin\theta_2$ дают систему $(q_1 - q_2)\cos\theta_1 = 0$, $(q_1 - q_2)\sin\theta_1 = 0$. Поскольку $\cos^2\theta_1 + \sin^2\theta_1 = 1$, единственное решение $q_1 = q_2 \implies v_1 = v_2$ (так как $w = W/2 > 0$). **Статус: `VERIFIED`.**

### 2.3. Теорема E02B-1 (Классификация осевой Ветви I) — **`VERIFIED`**
Проверены все 5 пунктов Теоремы E02B-1 независимо:
1. **Необходимость и достаточность $W/R \ge 2$:** $A = 0 \iff q\cos\theta = -R$. Так как $R > 0$, $\cos\theta \neq 0$ и $q = -R/\cos\theta$. Ограничение $|q| \le w = W/2$ равносильно $|\cos\theta| \ge R/w = 2R/W$. Поскольку $|\cos\theta| \le 1$, решения существуют $\iff 2R/W \le 1 \iff W/R \ge 2$.
2. **Образ $\Sigma_{\mathrm{I}}$:** $z = s_z q\sin\theta = -s_z R\tan\theta$. При $|\cos\theta| \in [2R/W, 1]$ имеем $|\tan\theta| = \sqrt{\cos^{-2}\theta - 1} \in \bigl[0, \sqrt{(W/(2R))^2 - 1}\bigr]$. Поскольку $\tan$ непрерывна и биективна на $(-\pi/2, \pi/2)$, образ равен точно замкнутому отрезку $|z| \le z_{\max} = s_z R\sqrt{(W/(2R))^2 - 1}$.
3. **Число прообразов и кратность $2m$:** уравнение $\tan(m(u + \phi)) = -z/(s_z R)$ при фиксированном $z \in [-z_{\max}, z_{\max}]$ имеет единственное $\theta_0 \in (-\pi/2, \pi/2)$, а все решения для $\theta$ суть $\theta_0 + j\pi$ ($j \in \mathbb{Z}$). Когда $u$ пробегает полуинтервал $[0, 2\pi)$, $\theta = m(u + \phi)$ линейно пробегает полуинтервал длины $2m\pi$, содержащий ровно $2m$ точек вида $\theta_0 + j\pi$ ($j = 0, \dots, 2m-1$), что даёт $2m$ попарно различных $u_j \in [0, 2\pi)$ с шагом $\pi/m$. Для каждого $j$ имеем $|\cos\theta(u_j)| = |\cos\theta_0| \ge 2R/W$, откуда $v_j = -R/(w\cos\theta(u_j)) \in [-1, 1]$ определено однозначно. Точка $(0, 0, z)$ не может иметь прообразов вне $A = 0$, поэтому точная кратность в $Q_{\text{even}}$ равна ровно $2m$.
4. **Граничный статус:** $|v_j| = 1 \iff |\cos\theta_0| = 2R/W \iff |z| = z_{\max}$; при $|z| < z_{\max}$ строго $|v_j| < 1$ для всех $2m$ листов.
5. **Нормали вдоль оси $Z$:** перепроверим знаки векторного произведения $r_u \times r_v$ с нуля в правом ортонормированном базисе $(\hat{e}_{r,j}, \hat{e}_{\varphi,j}, \hat{e}_z)$, где $\hat{e}_r \times \hat{e}_\varphi = \hat{e}_z$, $\hat{e}_\varphi \times \hat{e}_z = \hat{e}_r$, $\hat{e}_z \times \hat{e}_r = \hat{e}_\varphi$:
   - при $A = 0$, $q_j = -R/\cos\theta_j$, $k = m$:
     $A_u = -q_j m\sin\theta_j = mR\tan\theta_j = mR\tan\theta_0$, $(r_u)_z = q_j m\cos\theta_j = -mR$, $A_v = w\cos\theta_j$, $(r_v)_z = w\sin\theta_j = w\cos\theta_j\tan\theta_0$;
   - $r_{u,j} = (mR\tan\theta_0)\hat{e}_r - (mR)\hat{e}_z$;
   - $r_{v,j} = (w\cos\theta_j)\hat{e}_r + (w\cos\theta_j\tan\theta_0)\hat{e}_z$;
   - $r_{u,j} \times r_{v,j} = \bigl[(mR\tan\theta_0)(w\cos\theta_j\tan\theta_0) - (-mR)(w\cos\theta_j)\bigr](\hat{e}_r \times \hat{e}_z) = mwR\cos\theta_j(\tan^2\theta_0 + 1)(-\hat{e}_\varphi) = -\frac{mwR}{\cos\theta_j}\hat{e}_{\varphi,j}$.
   - Поскольку $\hat{e}_{\varphi,j} = (-\sin u_j, \cos u_j, 0)$, получаем $r_{u,j} \times r_{v,j} = \frac{mwR}{\cos\theta_j}(\sin u_j, -\cos u_j, 0)$, откуда единичная нормаль:
     $$\mathbf{n}_j(z) = \operatorname{sgn}(\cos\theta(u_j))(\sin u_j, -\cos u_j, 0).$$
   - При $j \mapsto j + m$: $u_{j+m} \equiv u_j + \pi \pmod{2\pi}$ меняет знак $(\sin u_j, -\cos u_j, 0)$ на $-1$, а $\theta_{j+m} = \theta_j + m\pi$ умножает $\operatorname{sgn}(\cos\theta_j)$ на $(-1)^m$. Итоговый знак: $(-1) \cdot (-1)^m = (-1)^{m+1}$.
   - При $\Lambda = \operatorname{diag}(s_x, s_y, s_z)$ с $s_x, s_y, s_z > 0$: $( \Lambda r_u ) \times ( \Lambda r_v ) = (\det\Lambda)\Lambda^{-T}(r_u \times r_v) = (s_x s_y s_z)\Lambda^{-1}(r_u \times r_v)$, что сохраняет коллинеарность пар $(j, j+m)$ и неколлинеарность остальных пар.

**Статус Теоремы E02B-1: `VERIFIED`.**

### 2.4. Теорема E02B-2 (Пустота внеосевых решений вне плоскости $z = 0$) — **`VERIFIED`**
- **Проверка:** в Ветви III имеем $A_1 = -A_2 \neq 0$ и $u_2 \equiv u_1 + \pi \pmod{2\pi}$. Так как $m \in \mathbb{Z}_{\ge 1}$, сдвиг на $\pm\pi$ даёт $\theta_2 = \theta_1 \pm m\pi$, откуда $\cos\theta_2 = (-1)^m\cos\theta_1$ и $\sin\theta_2 = (-1)^m\sin\theta_1$ (инвариантно к знаку $\pm$).
- Система $(S)$ принимает точный вид:
  $$(q_1 + (-1)^m q_2)\cos\theta_1 = -2R, \qquad (q_1 - (-1)^m q_2)\sin\theta_1 = 0.$$
- **Доказательство от противного:** если $\sin\theta_1 \neq 0$, из второго уравнения следует $(-1)^m q_2 = q_1$. Подстановка в первое уравнение даёт $2q_1\cos\theta_1 = -2R \iff q_1\cos\theta_1 = -R \implies A_1 = R + q_1\cos\theta_1 = 0$, что прямо противоречит условию Ветви III ($A_1 \neq 0$).
- Следовательно, $\sin\theta_1 = 0$, откуда $\sin\theta_2 = (-1)^m\sin\theta_1 = 0$ и $z_1 = z_2 = 0$. Доказательство безупречно и не зависит от $W/R$, $\phi$ и $(s_x, s_y, s_z) > 0$. **Статус: `VERIFIED`.**

### 2.5. Теорема E02B-3 (Классификация внеосевой Ветви III в $z = 0$) — **`VERIFIED`**
Проверены все 7 утверждений:
1. Из $\sin\theta_1 = 0$ следует $m(u_1 + \phi) \in \pi\mathbb{Z}$. По симметрии неупорядоченной пары $\{(u_1, v_1), (u_2, v_2)\}$ с $u_2 \equiv u_1 + \pi \pmod{2\pi}$ фиксируем $u_1 \in [0, \pi)$ и $u_2 = u_1 + \pi \in [\pi, 2\pi)$. На $[0, \pi)$ функция $m(u_1 + \phi)$ пробегает полуинтервал длины $m\pi$, содержащий ровно $m$ целых кратных $\pi$: $u_{1, l} = (\frac{l\pi}{m} - \phi)\bmod\pi$, $l = 0, \dots, m-1$.
2. Обозначив $s_l = \cos\theta(u_{1, l}) \in \{+1, -1\}$, $\tilde{q}_1 = s_l q_1$, $\tilde{q}_2 = (-1)^m s_l q_2$, получаем $A_1 = R + \tilde{q}_1$, $A_2 = R + \tilde{q}_2$, условие $A_1 + A_2 = 0 \iff \tilde{q}_1 + \tilde{q}_2 = -2R$. Вводя $\delta := -A_1 = A_2 \neq 0$, имеем эквивалентно $\tilde{q}_1 = -R - \delta$, $\tilde{q}_2 = -R + \delta$, то есть $v_1(\delta) = s_l(-R-\delta)/w$, $v_2(\delta) = (-1)^m s_l(-R+\delta)/w$.
3. Допустимость $|v_1| \le 1, |v_2| \le 1 \iff \max(|R+\delta|, |R-\delta|) \le w$. Поскольку $R > 0$, $\max(|R+\delta|, |R-\delta|) = R + |\delta|$. Отсюда $|\delta| \le w - R$. Непустота с $\delta \neq 0 \iff w - R > 0 \iff W/R > 2$ (строго).
4. Прямая подстановка в `evaluateMobiusPosition`: $x_1 = s_x(-\delta)\cos u_{1, l}$, $x_2 = s_x(+\delta)(-\cos u_{1, l}) = x_1$; $y_1 = s_y(-\delta)\sin u_{1, l} = y_2$; $z_1 = z_2 = 0$. Длина отрезка при $\delta \in [-(w-R), +(w-R)]$: $2(w-R)\sqrt{s_x^2\cos^2 u_{1,l} + s_y^2\sin^2 u_{1,l}} = (W - 2R)\sqrt{s_x^2\cos^2 u_{1,l} + s_y^2\sin^2 u_{1,l}}$.
5. Граничный статус: $\min(|v_1|, |v_2|) = |R - |\delta||/w$. При $0 < |\delta| < w - R$ оба строго $< 1$; при $|\delta| = w - R$ больший равен $1$, меньший равен $|2R - w|/w = |1 - 4R/W| < 1$ (т. к. $w > R > 0 \implies -1 < 1 - 4R/W < 1$). Равенство $|v_1| = |v_2| = 1$ требует $R + |\delta| = |R - |\delta|| \implies \delta = 0$, что исключено.
6. Кратность: для $P_l(\delta) \neq (0,0,0)$ две различные прямые $l_1 \neq l_2$ не пересекаются вне $(0,0,0)$; по Леммам 1–2 любой прообраз имеет угол из $\{u_{1,l}, u_{2,l}\}$ и однозначное $v$. Кратность строго $2$.
7. $W/R = 4$ ($w = 2R$): единственное изменение — обращение в нуль внутреннего прообраза $|1 - 4R/W| = 0$ на концах $|\delta| = R$; никаких новых ветвей нет.

**Статус Теоремы E02B-3: `VERIFIED`.**

### 2.6. Теорема E02B-4 (Строгая трансверсальность Ветви III и закон $\sin\alpha(\delta)$) — **`VERIFIED`**
Независимый пересчёт нормалей в правом базисе $(\hat{e}_{r,1}, \hat{e}_{\varphi,1}, \hat{e}_z)$ при $s_x = s_y = s_z = 1$, $\sin\theta_1 = \sin\theta_2 = 0$:
- В точке 1: $A_1 = -\delta$, $A_{u,1} = 0$, $A_{v,1} = ws_l$, $q_1 m\cos\theta_1 = m\tilde{q}_1 = -m(R+\delta)$:
  $$r_{u,1} = -\delta\hat{e}_{\varphi,1} - m(R+\delta)\hat{e}_z, \qquad r_{v,1} = ws_l\hat{e}_{r,1}.$$
  $$\mathbf{N}_1 = r_{u,1} \times r_{v,1} = -\delta ws_l(\hat{e}_{\varphi,1}\times\hat{e}_{r,1}) - m(R+\delta)ws_l(\hat{e}_z\times\hat{e}_{r,1}) = ws_l\bigl(-m(R+\delta)\hat{e}_{\varphi,1} + \delta\hat{e}_z\bigr).$$
- В точке 2: $\hat{e}_{r,2} = -\hat{e}_{r,1}$, $\hat{e}_{\varphi,2} = -\hat{e}_{\varphi,1}$, $A_2 = +\delta$, $A_{u,2} = 0$, $A_{v,2} = w(-1)^m s_l$, $q_2 m\cos\theta_2 = m\tilde{q}_2 = -m(R-\delta)$:
  $$r_{u,2} = +\delta\hat{e}_{\varphi,2} - m(R-\delta)\hat{e}_z = -\delta\hat{e}_{\varphi,1} - m(R-\delta)\hat{e}_z, \qquad r_{v,2} = w(-1)^m s_l\hat{e}_{r,2} = -w(-1)^m s_l\hat{e}_{r,1}.$$
  $$\mathbf{N}_2 = r_{u,2} \times r_{v,2} = w(-1)^m s_l\bigl(+m(R-\delta)\hat{e}_{\varphi,1} - \delta\hat{e}_z\bigr).$$
- Вычисляем векторное и скалярное произведения:
  $$\mathbf{N}_1 \times \mathbf{N}_2 = w^2(-1)^m\bigl[(-m(R+\delta))(-\delta) - \delta(m(R-\delta))\bigr]\hat{e}_{r,1} = w^2(-1)^m (2m\delta^2)\hat{e}_{r,1};$$
  $$\mathbf{N}_1 \cdot \mathbf{N}_2 = w^2(-1)^m\bigl[-m^2(R^2-\delta^2) - \delta^2\bigr] = w^2(-1)^{m+1}\bigl(m^2 R^2 + (1 - m^2)\delta^2\bigr).$$
- Нормы: $\|\mathbf{N}_1\| = w\sqrt{m^2(R+\delta)^2 + \delta^2}$, $\|\mathbf{N}_2\| = w\sqrt{m^2(R-\delta)^2 + \delta^2}$.
- Отсюда формулы (10), (11), строгая трансверсальность $\sin\alpha(\delta) > 0$ при всех $\delta \neq 0$, асимптотика $\sin\alpha(\delta) = \frac{2\delta^2}{m R^2} + O(\delta^4)$, отсутствие $\alpha = 90^\circ$ при $m = 1$ (числитель $+R^2 > 0$) и точный порог ортогональности $|\delta_\perp| = \frac{m}{\sqrt{m^2-1}}R \iff W/R \ge 2\bigl(1 + \frac{m}{\sqrt{m^2-1}}\bigr)$ при $m \ge 2$ **подтверждены с абсолютной алгебраической точностью**.
- Инвариантность строгой трансверсальности при $(s_x, s_y, s_z) > 0$ следует из обратимости линейного оператора $\Lambda^{-1}$: $\Lambda^{-1}\mathbf{N}_1 \times \Lambda^{-1}\mathbf{N}_2 = (\det\Lambda^{-1})\Lambda(\mathbf{N}_1 \times \mathbf{N}_2) \neq 0$.

**Статус Теоремы E02B-4: `VERIFIED`.**

---

## 3. Проверка сопутствующих замечаний E-02B к базе знаний (`THEOREMS.md`, `KNOWLEDGE_REGISTRY.md`)

1. **Арифметическая ошибка в `docs/research/knowledge-base/THEOREMS.md:117` (отмечена в `E02B_PROOF_AND_LIMITATIONS.md:56`):**
   - Проверено вручную: при $n = 1$ ($k = 1/2$), $W/R = 4$ ($w = 2R$), $\phi = 0$ в точке $(0, -1)$ имеем $q = -2R$, откуда $(r_u)_z = qk\cos 0 = (-2R)(1/2) = -R$ (а не $-R/2$, как ошибочно записано в `THEOREMS.md:117`), и $r_u \times r_v = (0, -2R^2, 2R^2)$ (а не $(0, -R^2, 2R^2)$). Итоговый угол $90^\circ$ сохраняется. Замечание E-02B **подтверждено (`VERIFIED`)**.
2. **Опровержение обобщения `MMG-KB-007` (`KNOWLEDGE_REGISTRY.md:163, 165`):**
   - Прежняя карточка утверждала, что параллельные касательные плоскости при $W/R = 2$ возникают только при $n = 2$, а при $n \ge 3$ плоскости непараллельны.
   - По Теореме E02B-1 для всех чётных $n = 2m \ge 2$ имеется ровно $m$ пар параллельных плоскостей ($0^\circ$). Прежняя формулировка для чётных $n \ge 4$ **обоснованно опровергнута (`VERIFIED` опровержение E-02B)**.
3. **Уточнение `MMG-KB-011` (`KNOWLEDGE_REGISTRY.md:247-248`):**
   - По Теоремам E02B-2 и E02B-3 для всех чётных $n = 2m \ge 2$ при $W/R > 4$ неклассифицированного наложения ветвей не существует. Сужение `MMG-KB-011` на нечётные $n \ge 5$ **подтверждено (`VERIFIED`)**.
