# Хронология исследований MMG (`RESEARCH_TIMELINE.md`)

**Расположение:** `docs/research/00_PROJECT_OVERVIEW/RESEARCH_TIMELINE.md`  
**Правило датировки:** Указываются только даты, подтверждённые первичными документами или манифестами репозитория. Для этапов без зафиксированной календарной даты указан точный логический порядок без домысливания дат.

---

## Этап 1. Исходная модель и становление Classic R1 → R1.2 → R2.1
- **Период:** до заморозки M0 (точные календарные даты ранних фаз R1/R1.2 в архиве не фиксируются).
- **Содержание:** разработка линейчатой параметризации ленты Мёбиуса (`src/math/mobius.ts`), склейки шва `GlueMap`, развёртываемых полос (`src/developable/*`), модуля раскроя (`src/cutting/*`), верификации и Golden Tests (`GT-01..GT-14`).
- **Артефакты:** корневые исторические отчёты `MOBIUS_*_R1.md`, `MOBIUS_R1_2_*.md`, `MOBIUS_R2_1_*.md`, `MOBIUS_UI_ATLAS_IMPLEMENTATION_REPORT.md`.

## Этап 2. M0 — Заморозка исследовательского эталона R2.1 (`MMG 2.4.2`)
- **Дата по манифесту (`BASELINE_MANIFEST.json`):** `2026-12-17`.
- **Содержание:** криптографическая фиксация 28 файлов ядра R2.1 в [`../BASELINE_MANIFEST.json`](../BASELINE_MANIFEST.json) (коммит `40499de4934811c47b5932f0359c73accb1dc2ad`, SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`), фиксация двух независимых экспериментов Grok (`../INDEPENDENT_AI_EXPERIMENT_GROK.md`).
- **Артефакты:** [`../MMG_RESEARCH_BASELINE.md`](../MMG_RESEARCH_BASELINE.md), [`../BASELINE_MANIFEST.json`](../BASELINE_MANIFEST.json), [`../INDEPENDENT_AI_EXPERIMENT_GROK.md`](../INDEPENDENT_AI_EXPERIMENT_GROK.md).

## Этап 3. M1 / E-01 / M1.0.1 / Onboarding v1.0 — Валидационный слой GRVL и эксперимент чётности
- **Порядок:** непосредственно после M0.
- **Содержание:** создание изолированного слоя валидации `GRVL v0.1.1` (`src/grvl/*`, 14 тестов), эксперимент **E-01** (проверка чётности $n$ и разделение топологии аннулюса и линейчатой геометрии), уточнения M1.0.1 (Provenance Auditor, раздельные попарные остатки, реестр экспериментов), подготовка документации для ИИ-агентов.
- **Артефакты:** [`../GRVL_VALIDATION_REPORT.md`](../GRVL_VALIDATION_REPORT.md), [`../E01_PARITY_EXPERIMENT_REPORT.md`](../E01_PARITY_EXPERIMENT_REPORT.md), [`../M1_0_1_REFINEMENT_REPORT.md`](../M1_0_1_REFINEMENT_REPORT.md), [`../EXPERIMENT_REGISTRY.md`](../EXPERIMENT_REGISTRY.md), [`../DOCUMENTATION_ONBOARDING_V1_REPORT.md`](../DOCUMENTATION_ONBOARDING_V1_REPORT.md).

## Этап 4. Формирование базы знаний `MMG-KB` и ранние эксперименты E-02 / E-02A
- **Порядок:** после M1.0.1, до подготовки E-02B.
- **Содержание:** создание структурированной научной памяти `docs/research/knowledge-base/` (11 документов, 12 карточек `MMG-KB-001..012`, протокол `AI_RESEARCH_KNOWLEDGE_PROTOCOL.md`); первичное исследование самопересечений (E-02) и аналитический аудит гипотезы внеосевого семейства в $z = 0$ (E-02A).
- **Архивное ограничение:** первичные текстовые отчёты `E02_INDEPENDENT_AGENT_REPORT.md` и `E02A_ANALYTICAL_AUDIT.md` **отсутствуют** в текущем репозитории и архивах (зафиксировано в `E02B_PREPARATION`, `E02B_RESULTS` и `E02C_INTEGRITY_VERIFICATION.md`).
- **Артефакты:** [`../knowledge-base/README.md`](../knowledge-base/README.md) (индекс: [`../01_KNOWLEDGE_BASE/README.md`](../01_KNOWLEDGE_BASE/README.md)).

## Этап 5. Подготовка эксперимента E-02B (`E02B_PREPARATION`)
- **Порядок:** после E-02A, до аналитического вывода E-02B.
- **Содержание:** формальная постановка математической задачи для чётных $n = 2m$, аудит карточек базы знаний (выявление дефекта `THEOREMS.md:117` и сомнительности обобщения `MMG-KB-007`), план аналитического доказательства и план четырёхконтурной численной проверки.
- **Артефакты:** [`../E02B_PREPARATION/E02B_PREPARATION_REPORT.md`](../E02B_PREPARATION/E02B_PREPARATION_REPORT.md) и 6 сопутствующих документов (индекс: [`../03_E02B_PREPARATION/README.md`](../03_E02B_PREPARATION/README.md)).

## Этап 6. Эксперимент E-02B — Аналитическая классификация и 4 численных контура
- **Дата архивации (`MMG_E02B_RESULTS.zip`):** `2026-12-18`.
- **Содержание:** строгий вывод Лемм 1–2 и Теорем E02B-1..E02B-4, полная классификация самопересечений для всех чётных $n = 2m \ge 2$ (включая $\phi \in \mathbb{R}$ и положительную анизотропию), 4 независимых численных контура, опровержение прежних формулировок `MMG-KB-007` (для $n \ge 4$) и `MMG-KB-011` (для чётных $n$), постановка открытых вопросов `E02B-C10`, `E02B-C11`, `E02B-C12`.
- **Артефакты:** [`../E02B_RESULTS/E02B_FINAL_REPORT.md`](../E02B_RESULTS/E02B_FINAL_REPORT.md) и 5 сопутствующих документов (индекс: [`../04_E02B_RESULTS/README.md`](../04_E02B_RESULTS/README.md)).

## Этап 7. Инженерное расширение Classic Stage 1 → 2 → 3A (`EVEN_N_SUPPORT_IMPLEMENTATION`) и выделение MMG Next
- **Дата по манифесту (`EXTENDED_ARCHITECTURE_MANIFEST.json`) и логам CI:** `2026-12-18`.
- **Содержание:**
  - реализация вычислительной поддержки $n = 2$ (`orientable-annulus`) в рабочем дереве Classic с фиксацией 27 файлов в [`../EXTENDED_ARCHITECTURE_MANIFEST.json`](../EXTENDED_ARCHITECTURE_MANIFEST.json) (SHA-256 `39b670cb...a7d`);
  - спецификация и реализация изолированного Tier 1 ядра **MMG Next** (`mmg-next/`: `contracts`, `evidence`, `numerics`), спецификации `MMG_NEXT_NUMERICS_AND_VERIFICATION_SPEC_V0_2` → `V0_2_1` и методологические документы `SOL`;
  - устранение сбоев GitHub Actions CI (клон исторического эталона `mobius-geometry-stand`, разделение джобов Classic / MMG Next, исправление `tsconfig.typecheck.json` и исчерпывающие диспетчеры статусов в `dual2.ts` / `intervalBasic.ts`).

## Этап 8. Независимая валидация E-02C и консолидация исследовательского архива
- **Дата проведения:** `2026-12-19`.
- **Содержание:**
  - полная независимая проверка целостности, тестов Classic/Stage 3A/MMG Next, CI, всех 6 аналитических утверждений E-02B, классификации самопересечений, порога $W/R = 2$ и всех 4 численных контуров (скрипты восстановлены с нуля и сохранены в [`../05_E02C_VERIFICATION/scripts/`](../05_E02C_VERIFICATION/E02C_REPRODUCTION_GUIDE.md));
  - **аналитическое доказательство и закрытие `E02B-C11`** (2-й порядок при $z \neq 0$, 3-й порядок в $(0,0,0)$, инвариантность при произвольной анизотропии, подтверждено в 75-значном `Python/Decimal`);
  - присвоение честного вердикта **`VERIFIED WITH LIMITATIONS`** с явной фиксацией 6 ограничений;
  - консолидация исследовательской документации, валидация ссылок и контрольных сумм, формирование `MMG_E02B_E02C_RESEARCH_ARCHIVE.zip`.

## Этап 9. Открытые направления (следующие этапы, `OPEN`)
- Закрытие технических замечаний CI / Stage 3A / MMG Next (`verify:extended` в CI, 27 унаследованных `!`, граница `classifyGeometryState` при `n === 2`, исправление 5 неточностей в `E02C_SOURCE_INVENTORY.md`, согласованное обновление карточек KB).
- Исследование **`E02B-C10`** (нечётные $n \ge 5, W/R > 4$) и **`E02B-C12`** (развёртываемые и деформированные полосы).
- Проектирование и реализация Tier 2 MMG Next (первая референсная геометрическая модель Мёбиуса поверх подтверждённого Tier 1).
