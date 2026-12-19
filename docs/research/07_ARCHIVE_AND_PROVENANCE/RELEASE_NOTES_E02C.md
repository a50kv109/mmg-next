# Release Notes — E-02B / E-02C Research Consolidation Release Candidate (`RELEASE_NOTES_E02C.md`)

**Расположение:** `docs/research/07_ARCHIVE_AND_PROVENANCE/RELEASE_NOTES_E02C.md`  
**Дата подготовки:** 2026-12-19  
**Статус релиза документации:** **`READY WITH LIMITATIONS`**  
**Статус независимой валидации E-02C:** **`VERIFIED WITH LIMITATIONS`**

---

## 1. Содержание обновления

Настоящее обновление консолидирует исследовательскую документацию циклов **E-02B** и **E-02C**, сохраняет полные воспроизводимые вычислительные скрипты и результаты четырёх независимых численных контуров, формализует реестр открытых вопросов и ограничений и подготавливает автономный исследовательский архив **`MMG_E02B_E02C_RESEARCH_ARCHIVE.zip`**.

**Неприкосновенность кода и эталонов:**
- Исходный код Classic R2.1 (`28/28` файлов @ `40499de4...`, SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`) **не изменялся**.
- Исходный код Stage 3A (`27/27` файлов, SHA-256 `39b670cb03f3c47cef19071db784c706b061d1a60639c696c669d8c65a2fea7d`), Golden Tests (`GT-01..GT-14`), GRVL, MMG Next Tier 1 и `.github/workflows/ci.yml` **не изменялись**.
- Существующие документы `knowledge-base/` (11 файлов), `E02B_PREPARATION/` (7 файлов) и 5 отчётов `E02B_RESULTS/` **не переписывались задним числом**.

---

## 2. Подтверждённые результаты E-02C

- **Программный и криптографический контур:**
  - `verify:baseline`: `28/28` PASS; `verify:extended`: `27/27` PASS;
  - Classic/Stage 3A: `112/112` unit + `4/4` C1.1, `14/14` GRVL, `4/4` E-01, `14/14` Golden, `tsc --noEmit` (`0` ошибок), `vite build` PASS;
  - MMG Next Tier 1: холодная сборка `tsc -b`, `typecheck` (`0` ошибок), `check:boundaries` (`29` файлов, `87` импортов, `0` нарушений, `0` циклов), `44/44` тестов PASS.
- **Математическая верификация:**
  - независимо передоказаны с нуля Леммы 1–2 и Теоремы E02B-1..E02B-4, фазовая диаграмма чётных $n = 2m$, граничный контакт $W/R = 2$ и опровержения `MMG-KB-007` (для $n \ge 4$) и `MMG-KB-011` (для чётных $n$);
  - **строго аналитически доказан и закрыт открытый вопрос `E02B-C11`** (Теорема E02C-1: одностороннее касание 2-го порядка при $z \neq 0$, переход сторон 3-го порядка в $(0, 0, 0)$, внешнее касание кромок при $W/R = 2$ и полная инвариантность при произвольной положительной анизотропии $(s_x, s_y, s_z) > 0$ и фазе $\phi \in \mathbb{R}$).
- **Численная воспроизводимость (все 6 скриптов + единый раннер `run_all_e02c_contours.sh` и 6 JSON-результатов сохранены в `05_E02C_VERIFICATION/`):**
  - Контур 1 (`src/math/mobius.ts`): `5 580` точек B1, `2 790` пар нормалей B1, `3 240` пар B3, `168` проверок $\delta_\perp$, `allPassed = true` (`3.33e-16 .. 4.72e-15`);
  - Контур 2 (6 600 запусков 4D LM на стартах Холтона + аудит 10 бюджетов и 4 схем демпфирования): `2 798` сходимостей (`2 181` B1 + `617` B3), `100%` лучей, `totalAnom = 0` при `250 it / 1e-13`; все `618` аномалий малого бюджета прослежены (`617 -> B1`, `0` остались аномальными);
  - Контур 3 (`buildQuotientMesh(..., 'cylinder')` + Мёллер–Трамбор + 6 разрешений `60×8 .. 480×64`): **`16/16` точных поцелочисленных совпадений `triX`**; все `10` хордовых аномалий на `240×32` исчезают на `480×64` (`ANOM = 0`); фазово-согласованный тест на $W/R=2, \phi=0.37$ восстанавливает `triX = 9` (`n=2`) и `52` (`n=4`);
  - Контур 4 (`Python 3.11.2 / decimal.Decimal, prec = 75`): 7 предельных случаев E-02B (`~1e-75..1e-73`) + 7 случаев `E02B-C11` с независимой 75-значной проверкой **истинной ортогональной** анизотропной проекции (`orthTangentialRes ≤ 2.60e-85`, совпадение формулы 4-го порядка O5 `5.00e-13` / `2.50e-13` до 3 зн. цифр).

---

## 3. Новые и обновлённые материалы консолидации V2

### Добавлены в V2 (`docs/research/05_E02C_VERIFICATION/`)
- `E02C_CONTOUR2_DISCREPANCY_RESOLUTION.md` + `scripts/contour2_sensitivity_audit.ts` + `results/contour2_sensitivity_audit.json`
- `E02C_CONTOUR3_LIMITATIONS_AND_CONVERGENCE.md` + `scripts/contour3_convergence_and_contact_audit.ts` + `results/contour3_convergence_audit.json`
- `E02C_C11_INDEPENDENT_PROOF_AUDIT.md` (независимый повторный вывод `E02B-C11` + теорема сокращения 3-го сдвига ортогональной анизотропной проекции)
- `E02C_COMPLETE_SELF_INTERSECTION_PROOF_AUDIT.md` (аудит полноты доказательства отсутствия внеосевых решений для всех чётных $n=2m$)
- `E02C_REPRODUCTION_MANUAL.md` + `scripts/run_all_e02c_contours.sh`
- `E02C_EVIDENCE_REGISTER.md` (`EV-01..EV-15`)
- `E02C_CONSOLIDATION_REPORT.md` (полная таблица согласованности «Отчёт vs JSON»)
- **`MMG_E02B_E02C_RESEARCH_ARCHIVE_V2.zip`** *(обновлённый автономный исследовательский архив в корне репозитория)*

### Синхронизированы в V2
- `scripts/contour4_high_precision_decimal.py` → `results/contour4_results.json` *(Часть A не изменена; в Части B добавлен 75-значный решатель истинной ортогональной анизотропной проекции)*
- `E02C_NUMERICAL_REPRODUCIBILITY.md`, `E02C_OPEN_QUESTIONS.md`, `E02C_REPRODUCTION_GUIDE.md`, `E02C_FINAL_REPORT.md`, `docs/research/README.md`, `07_ARCHIVE_AND_PROVENANCE/{KNOWN_LIMITATIONS.md, SOURCE_MANIFEST.md, SHA256SUMS.txt, DOCUMENTATION_VALIDATION_REPORT.md, RELEASE_NOTES_E02C.md}`

---

## 4. Известные ограничения и открытые вопросы (не скрыты)
- **Технические/инфраструктурные:** отсутствие `.git` в корне снимка AI Studio (`LIM-01`), отсутствие `verify:extended` в `.github/workflows/ci.yml` (`LIM-02`), 27 унаследованных `!` в `dual2.ts`/`intervalBasic.ts` (`LIM-03`), асимметрия граничного допуска `classifyGeometryState` Stage 3A при `n === 2` (`LIM-04`), 5 зафиксированных неточностей в историческом `E02C_SOURCE_INVENTORY.md` (`LIM-06`), несинхронизированные карточки `MMG-KB` (`LIM-07`), методологические границы Контуров 2–3 (`LIM-09`).
- **Архивные:** отсутствуют первичные отчёты `E02_INDEPENDENT_AGENT_REPORT.md`, `E02A_ANALYTICAL_AUDIT.md` и исходные ad-hoc скрипты E-02B (`LIM-05`).
- **Исследовательские:** открытыми остаются **`E02B-C10`** (нечётные $n \ge 5, W/R > 4$) и **`E02B-C12`** (развёртываемые и деформированные полосы), а также 4 пункта спецификации `v0.2.1` (`SPEC-V021-Q1..Q4`).

---

## 5. Рекомендуемое сообщение коммита для GitHub

```text
docs(research): finalize E-02C V2 consolidation, discrepancy resolution, and proof audits

- Synchronize E02C_NUMERICAL_REPRODUCIBILITY.md and E02C_OPEN_QUESTIONS.md 1:1 with permanent contour1..4_results.json
- Add deep audits: Contour 2 discrepancy & sensitivity (2831 vs 2798, 618 low-budget anomalies), Contour 3 convergence (60x8..480x64, 10->0 anomalies) & W/R=2 point-contact audit
- Add independent re-proof audit of E02B-C11 closing the oblique-vs-orthogonal anisotropic projection gap (with 75-digit orthogonal solver in contour4) and full off-axis non-existence proof audit
- Add standalone E02C_REPRODUCTION_MANUAL.md, verified scripts/run_all_e02c_contours.sh, E02C_EVIDENCE_REGISTER.md, E02C_CONSOLIDATION_REPORT.md, regenerated SHA256SUMS.txt, and MMG_E02B_E02C_RESEARCH_ARCHIVE_V2.zip
- Zero modifications to Classic R2.1 (28/28), Stage 3A (27/27), Golden Tests (14/14), MMG Next Tier 1 (44/44), or .github/workflows/ci.yml
```

*(Публикация и `git push` не выполнялись; перед коммитом в полноценном Git-клоне проверить `git status` и исключить попадание локального `.cache/`.)*
