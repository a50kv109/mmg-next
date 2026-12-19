# Исследовательский архив MMG / Möbius Geometry Stand / MMG Next (`docs/research/`)

**Статус консолидации:** Release Candidate (`E-02B / E-02C Research Archive`)  
**Итоговый вердикт независимой проверки E-02C:** **`VERIFIED WITH LIMITATIONS`**  
**Контрольный SHA-256 Classic R2.1 (`28/28` файлов @ `40499de4...`):** `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`  
**Контрольный SHA-256 Stage 3A (`27/27` файлов, `EXTENDED_ARCHITECTURE_MANIFEST.json`):** `39b670cb03f3c47cef19071db784c706b061d1a60639c696c669d8c65a2fea7d`

---

## 1. Назначение проекта и связь контуров

- **MMG (Möbius Geometry Stand)** — исследовательская геометрическая платформа для аналитического и численного изучения линейчатых, развёртываемых и деформируемых поверхностей с жёстким разделением математического доказательства, численного эксперимента и программного теста.
- **Classic R2.1 (исторический неизменяемый эталон)** — замороженное вычислительное ядро версии `2.4.0-r2.1` (`28` файлов в `src/math/*`, `src/developable/*`, `src/cutting/*`), зафиксированное на коммите `40499de4934811c47b5932f0359c73accb1dc2ad` в [`BASELINE_MANIFEST.json`](BASELINE_MANIFEST.json) (`npm run verify:baseline`). Сохраняется без изменений как историческая точка отсчёта.
- **Stage 3A и GRVL (`mobius-geometry-stand` рабочее дерево)** — расширение Classic с поддержкой изолированного валидационного слоя `GRVL v0.1.1` (`src/grvl/*`), эксперимента E-01 и вычислительной поддержки ориентируемого аннулюса $n = 2$ (`stage-3a-n2-computational-core`), зафиксированное в [`EXTENDED_ARCHITECTURE_MANIFEST.json`](EXTENDED_ARCHITECTURE_MANIFEST.json) (`27` файлов, `npm run verify:extended`).
- **MMG Next (`mmg-next/`)** — независимое новое поколение универсального математического ядра (Tier 1: `@mmg-next/contracts`, `@mmg-next/evidence`, `@mmg-next/numerics`) со строгой интервальной арифметикой, `Dual2`, многомерным паспортом доказательности `EvidenceBundle` и нулевыми runtime-зависимостями от Classic. Референсная геометрическая модель Мёбиуса в Tier 2 и будущий стенд Tier 3 имеют статус **`PLANNED / SPECIFIED`**.

---

## 2. Что исследовалось в E-02B и что проверялось в E-02C

### Эксперимент E-02B (Аналитическая классификация чётных $n = 2m$)
Исследовалось математическое продолжение линейчатой параметризации R2.1 на фактор-пространстве аннулюса $Q_{\text{even}} = ([0, 2\pi]\times[-1,1]) / \{(2\pi, v) \sim (0, v)\}$ для всех чётных $n = 2m \ge 2$, всех $R > 0, W > 0$, всех $\phi \in \mathbb{R}$ и произвольной положительной анизотропии $(s_x, s_y, s_z) > 0$:
- выведены **Леммы 1–2** и **Теоремы E02B-1..E02B-4**;
- доказана полная фазовая диаграмма: отсутствие самопересечений при $W/R < 2$, точечный контакт в $(0,0,0)$ при $W/R = 2$, единая $(m+1)$-лучевая 3D-звезда (ось $Z$ кратности $2m$ + $m$ строго трансверсальных отрезков в $z = 0$ кратности $2$) при $W/R > 2$, пустота внеосевых решений при $z \neq 0$ и отсутствие вторичной бифуркации при $W/R = 4$;
- опровергнуты прежние формулировки `MMG-KB-007` (для $n \ge 4$) и `MMG-KB-011` (для чётных $n$).

### Независимая валидация E-02C
Проведена полная независимая проверка без модификации исходного кода:
- **Технический и тестовый аудит:** подтверждены `verify:baseline` (`28/28`), `verify:extended` (`27/27`), `112/112` unit + `4/4` C1.1 + `14/14` GRVL + `4/4` E-01 + `14/14` Golden (`GT-01..GT-14`), `tsc --noEmit`, `vite build`, холодная сборка MMG Next `tsc -b`, `typecheck`, `check:boundaries` (`0` нарушений / `0` циклов), `44/44` тестов MMG Next.
- **Математический аудит:** все 6 аналитических утверждений E-02B независимо передоказаны с нуля; проверен граничный переход $W/R = 2 \to 2^+$; **строго аналитически доказан и закрыт открытый вопрос `E02B-C11`** (локальный контакт 2-го порядка при $z \neq 0$ без перехода сторон и 3-го порядка в $(0,0,0)$ с переходом сторон, включая произвольное анизотропное масштабирование и фазовый сдвиг).
- **Численная воспроизводимость:** с нуля написаны, сохранены и выполнены скрипты всех 4 численных контуров (`contour1..contour4`), включая поцелочисленное совпадение `16/16` значений `triX` и 75-значную проверку `Python/Decimal` (как для E-02B, так и для `E02B-C11`).
- **Зафиксированные ограничения (не скрыты и не исправлялись молча):** см. [`07_ARCHIVE_AND_PROVENANCE/KNOWN_LIMITATIONS.md`](07_ARCHIVE_AND_PROVENANCE/KNOWN_LIMITATIONS.md).

---

## 3. Навигация по консолидированной структуре `docs/research/`

| Раздел | Каталог | Содержание |
|---|---|---|
| **00** | [`00_PROJECT_OVERVIEW/`](00_PROJECT_OVERVIEW/MMG_PROJECT_OVERVIEW.md) | Обзор проекта ([`MMG_PROJECT_OVERVIEW.md`](00_PROJECT_OVERVIEW/MMG_PROJECT_OVERVIEW.md)), хронология ([`RESEARCH_TIMELINE.md`](00_PROJECT_OVERVIEW/RESEARCH_TIMELINE.md)), история версий ([`VERSION_HISTORY.md`](00_PROJECT_OVERVIEW/VERSION_HISTORY.md)) |
| **01** | [`01_KNOWLEDGE_BASE/`](01_KNOWLEDGE_BASE/README.md) | Индекс 11 неизменённых документов базы знаний `MMG-KB` (физический путь [`knowledge-base/`](knowledge-base/README.md) сохранён без перемещения ради обратной совместимости 27 ссылок репозитория) |
| **02** | [`02_SPECIFICATIONS/`](02_SPECIFICATIONS/README.md) | Актуальные спецификации `MMG Next Numerics & Verification v0.2 / v0.2.1`, документы `SOL`, [`SPECIFICATION_VERSION_HISTORY.md`](02_SPECIFICATIONS/SPECIFICATION_VERSION_HISTORY.md) |
| **03** | [`03_E02B_PREPARATION/`](03_E02B_PREPARATION/README.md) | Индекс 7 неизменённых подготовительных документов E-02B (физический путь [`E02B_PREPARATION/`](E02B_PREPARATION/E02B_PREPARATION_REPORT.md) сохранён) |
| **04** | [`04_E02B_RESULTS/`](04_E02B_RESULTS/README.md) | Индекс полного комплекта E-02B (6 файлов, включая `README.md` из `MMG_E02B_RESULTS.zip`, физический путь [`E02B_RESULTS/`](E02B_RESULTS/E02B_FINAL_REPORT.md) сохранён) |
| **05** | [`05_E02C_VERIFICATION/`](05_E02C_VERIFICATION/E02C_CONSOLIDATION_REPORT.md) | Все 15 документов E-02C (`E02C_SOURCE_INVENTORY.md` + 7 базовых отчётов + 7 глубоких аудитов V2, [`E02C_REPRODUCTION_MANUAL.md`](05_E02C_VERIFICATION/E02C_REPRODUCTION_MANUAL.md), [`E02C_EVIDENCE_REGISTER.md`](05_E02C_VERIFICATION/E02C_EVIDENCE_REGISTER.md), [`E02C_CONSOLIDATION_REPORT.md`](05_E02C_VERIFICATION/E02C_CONSOLIDATION_REPORT.md)), 6 исполняемых скриптов + единый `scripts/run_all_e02c_contours.sh` и 6 JSON-результатов (`results/`) |
| **06** | [`06_OPEN_RESEARCH/`](06_OPEN_RESEARCH/OPEN_RESEARCH_QUESTIONS.md) | [`OPEN_RESEARCH_QUESTIONS.md`](06_OPEN_RESEARCH/OPEN_RESEARCH_QUESTIONS.md), [`E02B_C10_ODD_N.md`](06_OPEN_RESEARCH/E02B_C10_ODD_N.md), [`E02B_C12.md`](06_OPEN_RESEARCH/E02B_C12.md), [`FUTURE_RESEARCH_PLAN.md`](06_OPEN_RESEARCH/FUTURE_RESEARCH_PLAN.md) |
| **07** | [`07_ARCHIVE_AND_PROVENANCE/`](07_ARCHIVE_AND_PROVENANCE/SOURCE_MANIFEST.md) | [`SOURCE_MANIFEST.md`](07_ARCHIVE_AND_PROVENANCE/SOURCE_MANIFEST.md), [`SHA256SUMS.txt`](07_ARCHIVE_AND_PROVENANCE/SHA256SUMS.txt), [`DOCUMENT_PROVENANCE.md`](07_ARCHIVE_AND_PROVENANCE/DOCUMENT_PROVENANCE.md), [`KNOWN_LIMITATIONS.md`](07_ARCHIVE_AND_PROVENANCE/KNOWN_LIMITATIONS.md), [`DOCUMENTATION_VALIDATION_REPORT.md`](07_ARCHIVE_AND_PROVENANCE/DOCUMENTATION_VALIDATION_REPORT.md), [`RELEASE_NOTES_E02C.md`](07_ARCHIVE_AND_PROVENANCE/RELEASE_NOTES_E02C.md) |

---

## 4. Сохранённые исторические и замороженные артефакты корня `docs/research/`

Следующие пути **намеренно сохранены на исходных местах** без перемещения и без дублирования, поскольку они либо криптографически зафиксированы в `EXTENDED_ARCHITECTURE_MANIFEST.json`, либо прямо считываются скриптами верификации, тестами GRVL и документами `ROADMAP.md` / `CHANGELOG.md` / `docs/PROJECT_STATUS.md` (подробное обоснование — в [`07_ARCHIVE_AND_PROVENANCE/DOCUMENT_PROVENANCE.md`](07_ARCHIVE_AND_PROVENANCE/DOCUMENT_PROVENANCE.md)):

- [`BASELINE_MANIFEST.json`](BASELINE_MANIFEST.json) — замороженный манифест R2.1 (`28/28`, SHA-256 `a9a454f5...087`, проверяется `scripts/verifyBaselineManifest.ts` и `src/grvl/grvl.test.ts`).
- [`EXTENDED_ARCHITECTURE_MANIFEST.json`](EXTENDED_ARCHITECTURE_MANIFEST.json) — манифест Stage 3A (`27/27`, SHA-256 `39b670cb...a7d`, проверяется `scripts/verifyExtendedArchitectureManifest.ts`).
- [`EVEN_N_SUPPORT_IMPLEMENTATION/`](EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_REPORT.md) — 7 отчётов этапов Stage 1–3A (4 из них криптографически захешированы в `EXTENDED_ARCHITECTURE_MANIFEST.json`).
- [`knowledge-base/`](knowledge-base/README.md) — 11 неизменённых документов базы знаний MMG-KB (индексированы из [`01_KNOWLEDGE_BASE/README.md`](01_KNOWLEDGE_BASE/README.md)).
- [`E02B_PREPARATION/`](E02B_PREPARATION/E02B_PREPARATION_REPORT.md) — 7 неизменённых документов подготовки E-02B (индексированы из [`03_E02B_PREPARATION/README.md`](03_E02B_PREPARATION/README.md)).
- [`E02B_RESULTS/`](E02B_RESULTS/E02B_FINAL_REPORT.md) — 6 неизменённых документов E-02B (индексированы из [`04_E02B_RESULTS/README.md`](04_E02B_RESULTS/README.md)).
- Исторические отчёты M0–M1.0.1: [`MMG_RESEARCH_BASELINE.md`](MMG_RESEARCH_BASELINE.md), [`INDEPENDENT_AI_EXPERIMENT_GROK.md`](INDEPENDENT_AI_EXPERIMENT_GROK.md), [`GRVL_VALIDATION_REPORT.md`](GRVL_VALIDATION_REPORT.md), [`E01_PARITY_EXPERIMENT_REPORT.md`](E01_PARITY_EXPERIMENT_REPORT.md), [`EXPERIMENT_REGISTRY.md`](EXPERIMENT_REGISTRY.md), [`M1_0_1_REFINEMENT_REPORT.md`](M1_0_1_REFINEMENT_REPORT.md), [`DOCUMENTATION_ONBOARDING_V1_REPORT.md`](DOCUMENTATION_ONBOARDING_V1_REPORT.md).

---

## 5. Быстрый переход к ключевым доказательствам, аудитам V2 и воспроизведению

- **Итоговый отчёт финальной консолидации V2 (`READY WITH LIMITATIONS`):** [`05_E02C_VERIFICATION/E02C_CONSOLIDATION_REPORT.md`](05_E02C_VERIFICATION/E02C_CONSOLIDATION_REPORT.md)
- **Единый реестр доказательств (`EV-01..EV-15`):** [`05_E02C_VERIFICATION/E02C_EVIDENCE_REGISTER.md`](05_E02C_VERIFICATION/E02C_EVIDENCE_REGISTER.md)
- **Полное руководство воспроизведения + единый раннер:** [`05_E02C_VERIFICATION/E02C_REPRODUCTION_MANUAL.md`](05_E02C_VERIFICATION/E02C_REPRODUCTION_MANUAL.md)
- **Аудит полного доказательства самопересечений (все чётные $n=2m$):** [`05_E02C_VERIFICATION/E02C_COMPLETE_SELF_INTERSECTION_PROOF_AUDIT.md`](05_E02C_VERIFICATION/E02C_COMPLETE_SELF_INTERSECTION_PROOF_AUDIT.md)
- **Независимый аудит `E02B-C11` (ортогональная анизотропия + 75 знаков):** [`05_E02C_VERIFICATION/E02C_C11_INDEPENDENT_PROOF_AUDIT.md`](05_E02C_VERIFICATION/E02C_C11_INDEPENDENT_PROOF_AUDIT.md)
- **Разбор Контура 2 (`2 831` vs `2 798` и 618 аномалий):** [`05_E02C_VERIFICATION/E02C_CONTOUR2_DISCREPANCY_RESOLUTION.md`](05_E02C_VERIFICATION/E02C_CONTOUR2_DISCREPANCY_RESOLUTION.md)
- **Сходимость Контура 3 (`60×8..480×64`) и точечный контакт $W/R=2$:** [`05_E02C_VERIFICATION/E02C_CONTOUR3_LIMITATIONS_AND_CONVERGENCE.md`](05_E02C_VERIFICATION/E02C_CONTOUR3_LIMITATIONS_AND_CONVERGENCE.md)
- **Сводный отчёт валидации E-02C:** [`05_E02C_VERIFICATION/E02C_FINAL_REPORT.md`](05_E02C_VERIFICATION/E02C_FINAL_REPORT.md)
- **Ограничения и открытые технические вопросы:** [`07_ARCHIVE_AND_PROVENANCE/KNOWN_LIMITATIONS.md`](07_ARCHIVE_AND_PROVENANCE/KNOWN_LIMITATIONS.md)
