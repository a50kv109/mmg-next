# Дорожная карта исследований MMG (`ROADMAP_RESEARCH`)

**Дата актуализации:** 18 декабря 2026  
**Назначение:** Последовательность этапов развития Möbius Geometry Stand от эталонной лаборатории одной модели к расширяемой исследовательской среде для человека и ИИ. Подробная матрица приоритетов P0/P1/P2 приведена в [`RESEARCH_CAPABILITIES_ROADMAP.md`](RESEARCH_CAPABILITIES_ROADMAP.md).

---

## План этапов (M0 — M5 и ветка Even-`n` / Stage 1–4)

- **M0 — Research Baseline Freeze** (`COMPLETED`, заморожен в git-коммите `40499de4...`)  
  Закрепление MMG 2.4.2, манифест `BASELINE_MANIFEST.json` (28 файлов, `a9a454f5...`), фиксация результатов независимого исследования Grok и создание исследовательской хартии.
- **M1 — Geometry Result Validation Layer (GRVL)** (`COMPLETED`: `GRVL v0.1.1`)  
  Реализован изолированный слой валидации `src/grvl/` (5 групп проверок, 17 проверок, раздельные попарные остатки, Provenance Auditor в режиме `STRUCTURAL_INDEPENDENCE_AUDIT`, 14 unit-тестов GRVL + 4 теста E-01), зарегистрирован эксперимент E-01 (`EXPERIMENT_REGISTRY.md`), подготовлены `docs/AI_AGENT_GUIDE.md`, `CONTRIBUTING.md`, воспроизводимые команды `package.json` и CI `.github/workflows/ci.yml`.
- **Scientific Memory & E-02B Analytical Execution** (`COMPLETED`)  
  Сформирована структурированная база знаний (`docs/research/knowledge-base/`), проведено аналитическое и численное исследование продолжения параметризации на чётные $n = 2m$ (`docs/research/E02B_RESULTS/`), доказаны теоремы `E02B-T1..T5` и точная классификация самопересечений.
- **Stage 1 — TopologySpec Foundation** (`COMPLETED`)  
  Введена явная модель топологических режимов (`src/math/topologyMode.ts`: `mobius`, `orientable-annulus`, `control-cylinder`) и модульные тесты `topologyMode.test.ts` (7 тестов после Stage 2).
- **Stage 2 — TopologySpec Production Integration** (`COMPLETED`)  
  Распространена `TopologySpec` на вычислительное ядро, `src/cutting/`, `src/mmgv/seamAudit.ts`, `visualGeometry.ts`, внедрён двойной контроль целостности (`verify:baseline` + `verify:extended`).
- **Stage 3A — `n = 2` Computational Core** (`COMPLETED`)  
  Открыт вычислительный контур `orientable-annulus` для $n = 2$ (периодическая склейка, $b=2, \omega=0, \det(H_{2\pi}) = +1$, классификация при $W/R = 2$ в изотропном случае, 7 тестов в `src/math/n2.test.ts`, 27-файловый `EXTENDED_ARCHITECTURE_MANIFEST.json`).
- **Stage 3B — `n = 4` Computational Core** (`PLANNED`, **НЕ НАЧАТ**)  
  Подключение вычислительного контура $n = 4$ на базе доказанных ветвей пересечений E-02B.
- **Stage 4 — Topology-Aware UI & Research Visualization** (`PLANNED`, **НЕ НАЧАТ**)  
  Адаптация 3D/2D интерфейса (`ParameterRail`, `View3D`, `ParameterSpace2D`, `AnalysisConsole`, `Navbar`) для безопасной работы с `topologyMode`, $n = 2$, визуализацией ориентируемости, критических точек и ветвей пересечений (см. [`ui-design/VISUALIZATION_CAPABILITIES.md`](ui-design/VISUALIZATION_CAPABILITIES.md)).
- **M2 — Multi-Method Geometry Engine** (`PLANNED`, **НЕ НАЧАТ** — ожидает отдельного решения)  
  Подключение альтернативных независимых вычислительных методов и сопоставление их результатов (`INDEPENDENT_EXTERNAL` для закрытия `GRVL-PI-03`).
- **M3 — Agent Research Interface** (`PLANNED`, **НЕ НАЧАТ**)  
  Создание стабильного headless API и JSON-протокола для внешних ИИ-агентов (спецификация: [`architecture/AI_RESEARCH_INTERFACE.md`](architecture/AI_RESEARCH_INTERFACE.md)).
- **M4 — Reproducible Geometry Experiments** (`PLANNED`, **НЕ НАЧАТ**)  
  Стандартизированные паспорта экспериментов, архивы воспроизводимости и история исследований.
- **M5 — New Geometry Objects** (`PLANNED`, **НЕ НАЧАТ**)  
  Подключение новых геометрических объектов (сфера, тор, цилиндр и др.) через общие архитектурные интерфейсы.
