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
- **Численная воспроизводимость (все 4 скрипта и JSON-результаты сохранены в `05_E02C_VERIFICATION/`):**
  - Контур 1 (`src/math/mobius.ts`): `5 580` точек B1, `2 790` пар нормалей B1, `3 240` пар B3, `168` проверок $\delta_\perp$, `allPassed = true` (`~1e-16..1e-15`);
  - Контур 2 (6 600 запусков 4D LM на стартах Холтона): `2 798` сходимостей, `100%` лучей, `totalAnom = 0` при `250 it / 1e-13`;
  - Контур 3 (`buildQuotientMesh(..., 'cylinder')` + Мёллер–Трамбор): **`16/16` точных поцелочисленных совпадений `triX`**;
  - Контур 4 (`Python 3.11 / decimal.Decimal, prec = 75`): 7 предельных случаев E-02B (`~1e-75..1e-73`) + 6 случаев `E02B-C11` (изотропия и анизотропия, `relErr ~ 1e-25` при $X = 10^{-12}$).

---

## 3. Новые, перемещённые и обновлённые файлы

### Перемещены (без изменения выводов)
- `docs/research/E02C_SOURCE_INVENTORY.md` → `docs/research/05_E02C_VERIFICATION/E02C_SOURCE_INVENTORY.md`
- `docs/research/E02C_INTEGRITY_VERIFICATION.md` → `docs/research/05_E02C_VERIFICATION/E02C_INTEGRITY_VERIFICATION.md`
- `docs/research/E02C_TEST_VALIDATION.md` → `docs/research/05_E02C_VERIFICATION/E02C_TEST_VALIDATION.md`
- `docs/research/E02C_ANALYTICAL_VERIFICATION.md` → `docs/research/05_E02C_VERIFICATION/E02C_ANALYTICAL_VERIFICATION.md`
- `docs/research/E02C_SELF_INTERSECTION_AUDIT.md` → `docs/research/05_E02C_VERIFICATION/E02C_SELF_INTERSECTION_AUDIT.md`
- `docs/research/E02C_NUMERICAL_REPRODUCIBILITY.md` → `docs/research/05_E02C_VERIFICATION/E02C_NUMERICAL_REPRODUCIBILITY.md`
- `docs/research/E02C_OPEN_QUESTIONS.md` → `docs/research/05_E02C_VERIFICATION/E02C_OPEN_QUESTIONS.md`
- `docs/research/E02C_FINAL_REPORT.md` → `docs/research/05_E02C_VERIFICATION/E02C_FINAL_REPORT.md` *(обновлена секция ссылок §5)*

### Обновлены
- `docs/research/README.md` — переведён в единый навигационный документ консолидированного архива.

### Добавлены
- `docs/research/E02B_RESULTS/README.md` *(извлечён байт-в-байт из `MMG_E02B_RESULTS.zip`, SHA-256 `9a98f7cc...`)*
- `docs/research/00_PROJECT_OVERVIEW/`: `MMG_PROJECT_OVERVIEW.md`, `RESEARCH_TIMELINE.md`, `VERSION_HISTORY.md`
- `docs/research/01_KNOWLEDGE_BASE/README.md`
- `docs/research/02_SPECIFICATIONS/`: `README.md`, `SPECIFICATION_VERSION_HISTORY.md` + 4 спецификации PDF (байт-в-байт из `public/assets/aistudio/`)
- `docs/research/03_E02B_PREPARATION/README.md`
- `docs/research/04_E02B_RESULTS/README.md`
- `docs/research/05_E02C_VERIFICATION/`: `E02C_REPRODUCTION_GUIDE.md`, `scripts/contour1..4`, `results/contour1..4_results.json`
- `docs/research/06_OPEN_RESEARCH/`: `E02B_C10_ODD_N.md`, `E02B_C12.md`, `OPEN_RESEARCH_QUESTIONS.md`, `FUTURE_RESEARCH_PLAN.md`
- `docs/research/07_ARCHIVE_AND_PROVENANCE/`: `KNOWN_LIMITATIONS.md`, `DOCUMENT_PROVENANCE.md`, `SOURCE_MANIFEST.md`, `SHA256SUMS.txt`, `DOCUMENTATION_VALIDATION_REPORT.md`, `RELEASE_NOTES_E02C.md`
- `MMG_E02B_E02C_RESEARCH_ARCHIVE.zip` *(в корне репозитория — автономный архив исследовательской документации и скриптов)*

---

## 4. Известные ограничения и открытые вопросы (не скрыты)
- **Технические/инфраструктурные:** отсутствие `.git` в корне снимка AI Studio (`LIM-01`), отсутствие `verify:extended` в `.github/workflows/ci.yml` (`LIM-02`), 27 унаследованных `!` в `dual2.ts`/`intervalBasic.ts` (`LIM-03`), асимметрия граничного допуска `classifyGeometryState` Stage 3A при `n === 2` (`LIM-04`), 5 зафиксированных неточностей в историческом `E02C_SOURCE_INVENTORY.md` (`LIM-06`), несинхронизированные карточки `MMG-KB` (`LIM-07`).
- **Архивные:** отсутствуют первичные отчёты `E02_INDEPENDENT_AGENT_REPORT.md`, `E02A_ANALYTICAL_AUDIT.md` и исходные ad-hoc скрипты E-02B (`LIM-05`).
- **Исследовательские:** открытыми остаются **`E02B-C10`** (нечётные $n \ge 5, W/R > 4$) и **`E02B-C12`** (развёртываемые и деформированные полосы), а также 4 пункта спецификации `v0.2.1` (`SPEC-V021-Q1..Q4`).

---

## 5. Рекомендуемое сообщение коммита для GitHub

```text
docs(research): consolidate E-02B/E-02C verification archive, reproduction scripts, and provenance

- Add full E-02C independent verification suite (7 audit reports + reproduction guide) in docs/research/05_E02C_VERIFICATION/
- Preserve executable deterministic scripts and JSON outputs for all 4 numerical contours (including 16/16 triX match and 75-digit Python/Decimal verification of E-02B and E02B-C11)
- Close E02B-C11 analytically (Theorem E02C-1: 2nd-order one-sided contact for z != 0, 3rd-order cross at origin, anisotropic invariance)
- Organize research index (00_..07_) while preserving immutable Classic R2.1 (28/28) and Stage 3A (27/27) manifest paths and existing repo links
- Extract authentic E02B_RESULTS/README.md from MMG_E02B_RESULTS.zip and add consolidated specifications, open research cards (E02B-C10, E02B-C12), known limitations, SHA256SUMS.txt, SOURCE_MANIFEST.md, and MMG_E02B_E02C_RESEARCH_ARCHIVE.zip
- Zero modifications to Classic R2.1, Stage 3A, Golden Tests, MMG Next source code, or CI workflow
```

*(Публикация и `git push` не выполнялись; перед коммитом в полноценном Git-клоне проверить `git status` и исключить попадание локального `.cache/`.)*
