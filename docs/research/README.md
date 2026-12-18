# Research Artifacts, Baseline & Experiments (`docs/research/`)

Этот каталог содержит первичные исследовательские документы, замороженный манифест ядра R2.1, реестр и отчёты экспериментов, а также навигацию к планируемым направлениям.

---

## 1. Действующие исследовательские документы и подкаталоги (`IMPLEMENTED` / `VERIFIED`)

| Документ / каталог | Назначение | Статус |
|---|---|---|
| [`EXTENDED_ARCHITECTURE_MANIFEST.json`](EXTENDED_ARCHITECTURE_MANIFEST.json) | Манифест SHA-256 расширенной архитектуры **Stage 1–3A** (27 файлов в рабочем дереве, агрегированный SHA-256 `f8a4ca2b554f5df2d0471d32919e3ebcf20e42cfbe313986d94890b4e57790a7`) | `VERIFIED` (`npm run verify:extended`) |
| [`BASELINE_MANIFEST.json`](BASELINE_MANIFEST.json) | Исторический манифест SHA-256 строго для **28 файлов** замороженного ядра R2.1 в git-коммите `40499de4934811c47b5932f0359c73accb1dc2ad` (SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`) | `FROZEN` (`npm run verify:baseline`) |
| [`knowledge-base/README.md`](knowledge-base/README.md) | Структурированная научная память стенда: реестр теорем (`THEOREMS.md`), паттерны, численные результаты, ограничения методов, открытые вопросы и `AI_RESEARCH_KNOWLEDGE_PROTOCOL.md` | `ACTIVE` |
| [`E02B_RESULTS/E02B_FINAL_REPORT.md`](E02B_RESULTS/E02B_FINAL_REPORT.md) | Аналитическое исследование **E-02B**: опровержение внеосевых самопересечений и полная классификация осевых/горизонтальных ветвей для чётных $n = 2m$ (`E02B-T1..T5`) | `COMPLETED` |
| [`EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_REPORT.md`](EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_REPORT.md) | Инженерная реализация ветки Even-`n`: отчёты `STAGE_1_REPORT.md`, `STAGE_2_REPORT.md`, `STAGE_3A_REPORT.md`, `STAGE_3A_FINAL_RECONCILIATION_REPORT.md`, `GITHUB_SYNC_REPORT.md` | `COMPLETED` (Stage 1–3A) |
| [`MMG_RESEARCH_BASELINE.md`](MMG_RESEARCH_BASELINE.md) | Фиксация контрольной исследовательской точки **MMG 2.4.2**, разделение версий (`2.4.0-r2.1` / `R2.1` / `MMG 2.4.2`) | `FROZEN` (M0) |
| [`INDEPENDENT_AI_EXPERIMENT_GROK.md`](INDEPENDENT_AI_EXPERIMENT_GROK.md) | Два независимых headless-эксперимента внешнего ИИ Grok (включая обнаружение и самокоррекцию ошибок по знаку $K$ и нормировке $W$ против $W/2$) | `DOCUMENTED` (M0) |
| [`GRVL_VALIDATION_REPORT.md`](GRVL_VALIDATION_REPORT.md) | Фактический отчёт прогона `GRVL v0.1.1` (15 PASS / 0 FAIL / 2 PENDING, раздельные попарные остатки `GRVL-DIM-01` и `GRVL-SI-03`, `STRUCTURAL_INDEPENDENCE_AUDIT`) | `VERIFIED` (M1 / M1.0.1) |
| [`E01_PARITY_EXPERIMENT_REPORT.md`](E01_PARITY_EXPERIMENT_REPORT.md) | Полный отчёт эксперимента **E-01** (проверка чётности $n$ и формулировки «нечётное $n=2k$» для $n \in \{1..6, 1.5\}$) + датированное терминологическое дополнение M1.0.1 | `COMPLETED` (исходные результаты неизменны) |
| [`EXPERIMENT_REGISTRY.md`](EXPERIMENT_REGISTRY.md) | Центральный реестр исследовательских экспериментов MMG | `ACTIVE` |
| [`M1_0_1_REFINEMENT_REPORT.md`](M1_0_1_REFINEMENT_REPORT.md) | Итоговый отчёт уточнений M1.0.1 (полный Provenance Auditor, таксономия независимости, раздельные остатки, терминология аннулюса для чётных $n$) | `COMPLETED` (M1.0.1) |
| [`DOCUMENTATION_ONBOARDING_V1_REPORT.md`](DOCUMENTATION_ONBOARDING_V1_REPORT.md) | Отчёт этапа **Documentation & Research Onboarding v1.0** | `COMPLETED` |

---

## 2. Связанные канонические документы проекта

- [`docs/PROJECT_STATUS.md`](../PROJECT_STATUS.md) — актуальный статус проекта (`Stage 3A`).
- [`docs/STAND_CAPABILITY_REVIEW.md`](../STAND_CAPABILITY_REVIEW.md) — итоговый 10-раздельный обзор возможностей и развития стенда.
- [`docs/RESEARCH_CAPABILITIES_ROADMAP.md`](../RESEARCH_CAPABILITIES_ROADMAP.md) — дорожная карта исследовательских функций (треки A–D, P0/P1/P2).
- [`docs/AI_AGENT_GUIDE.md`](../AI_AGENT_GUIDE.md) и [`docs/architecture/AI_RESEARCH_INTERFACE.md`](../architecture/AI_RESEARCH_INTERFACE.md) — руководство и программный контракт для ИИ-агентов.
- [`docs/architecture/GRVL_V0_1_SPEC.md`](../architecture/GRVL_V0_1_SPEC.md) — полная спецификация слоя валидации `GRVL v0.1.1`.
- [`docs/ROADMAP_RESEARCH.md`](../ROADMAP_RESEARCH.md) — исследовательская дорожная карта M0–M5 + Stage 1–4.

---

## 3. Запланированные направления (`prototypes/` — `PLANNED`, НЕ реализованы)

- **Local Geometric Deformation** (`prototypes/local-deformation/` — `PLANNED`): визуально управляемая локальная модификация формы/ширины полосы с записью математических коэффициентов и проверкой непрерывности шва.
- **Geometric Scanner** (`prototypes/geometric-scanner/` — `PLANNED`): виртуальный инструмент пошагового обхода поверхности и накопления локальных геометрических измерений.
- **Extended Analytical Tools** (`prototypes/extended-analytical-tools/` — `PLANNED`): расширенное построение зависимостей, сравнение конфигураций и поиск экстремумов.

---

## 4. Исторические отчёты аудита (сохранены в корне репозитория)

Исходные отчёты ранних фаз R1 / R1.2 / R2.1 / UI не удалялись и сохранены в корне репозитория:
- `MOBIUS_IMPLEMENTATION_AUDIT_R1.md`, `MOBIUS_IMPLEMENTATION_STATUS_R1.md`, `MOBIUS_MATHEMATICAL_VERIFICATION_R1.md`, `MOBIUS_REMEDIATION_LOG_R1.md`
- `MOBIUS_R1_2_CONSISTENCY_PATCH.md`, `MOBIUS_R1_2_VERIFICATION_REPORT.md`, `MOBIUS_R1_2_REMAINING_QUESTIONS.md`
- `MOBIUS_R2_1_IMPLEMENTATION_REPORT.md`, `MOBIUS_R2_1_VERIFICATION_REPORT.md`, `MOBIUS_R2_1_B1_AREA_INVESTIGATION.md`, `MOBIUS_R2_1_REMAINING_QUESTIONS.md`
- `MOBIUS_UI_ATLAS_IMPLEMENTATION_REPORT.md`
