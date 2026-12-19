# 01 — База знаний MMG-KB (`01_KNOWLEDGE_BASE/README.md`)

**Каноническое расположение файлов в репозитории:** [`../knowledge-base/`](../knowledge-base/README.md)  
**Политика сохранности:** Все 11 исходных документов базы знаний **не редактировались и не перемещались**, чтобы не сломать 27 существующих ссылок из `ROADMAP.md`, `CHANGELOG.md`, `docs/PROJECT_STATUS.md`, `docs/AI_AGENT_GUIDE.md`, `E02B_PREPARATION` и `E02B_RESULTS` и избежать дублирования файлов с риском рассинхронизации.

---

## Индекс 11 документов базы знаний MMG-KB

| # | Документ | Назначение | Актуальность после E-02C |
|---|---|---|---|
| 1 | [`README.md`](../knowledge-base/README.md) | Вводная навигация по базе знаний | Актуально (требует планового дополнения ссылкой на E-02B/E-02C) |
| 2 | [`AI_RESEARCH_KNOWLEDGE_PROTOCOL.md`](../knowledge-base/AI_RESEARCH_KNOWLEDGE_PROTOCOL.md) | Протокол ведения научной памяти и эпистемических статусов | Актуально |
| 3 | [`KNOWLEDGE_REGISTRY.md`](../knowledge-base/KNOWLEDGE_REGISTRY.md) | Центральный реестр карточек `MMG-KB-001..012` | **Требует планового обновления** по итогам E-02B/E-02C (`MMG-KB-003` → `PROVED`; `MMG-KB-007` — опровержение для $n \ge 4$; `MMG-KB-011` — сужение до нечётных $n \ge 5$; закрытие `E02B-C11`) |
| 4 | [`THEOREMS.md`](../knowledge-base/THEOREMS.md) | Реестр аналитических теорем | **Содержит подтверждённую опечатку в строке 117** (см. [`E02C_ANALYTICAL_VERIFICATION.md`](../05_E02C_VERIFICATION/E02C_ANALYTICAL_VERIFICATION.md) §7); требует планового дополнения Теоремами E02B-1..E02B-4 и E02C-1 |
| 5 | [`GEOMETRIC_PATTERNS.md`](../knowledge-base/GEOMETRIC_PATTERNS.md) | Каталог геометрических паттернов | Актуально (дополняется $(m+1)$-лучевой звездой чётных $n$) |
| 6 | [`NUMERICAL_RESULTS.md`](../knowledge-base/NUMERICAL_RESULTS.md) | Эталонные численные результаты | Актуально (дополняется результатами 4 контуров E-02B/E-02C) |
| 7 | [`METHOD_LIMITATIONS.md`](../knowledge-base/METHOD_LIMITATIONS.md) | Ограничения численных и сеточных методов (`MMG-KB-008`, `009`) | Актуально (подтверждено слепой зоной сетки при $W/R=2, \phi=0.37$ и долиной 3-го порядка LM) |
| 8 | [`OPEN_QUESTIONS.md`](../knowledge-base/OPEN_QUESTIONS.md) | Исторический реестр открытых вопросов KB | **Устарело частично** (чётные $n$ и `E02B-C11` закрыты); актуальный реестр см. в [`../06_OPEN_RESEARCH/OPEN_RESEARCH_QUESTIONS.md`](../06_OPEN_RESEARCH/OPEN_RESEARCH_QUESTIONS.md) |
| 9 | [`RESEARCH_HISTORY.md`](../knowledge-base/RESEARCH_HISTORY.md) | Хронология ранних циклов KB | Сохраняется как историческая запись; полная хронология — в [`../00_PROJECT_OVERVIEW/RESEARCH_TIMELINE.md`](../00_PROJECT_OVERVIEW/RESEARCH_TIMELINE.md) |
| 10 | [`MMG_ARCHITECTURAL_IMPLICATIONS.md`](../knowledge-base/MMG_ARCHITECTURAL_IMPLICATIONS.md) | Архитектурные выводы для развития стенда | Актуально в контексте перехода к MMG Next |
| 11 | [`KNOWLEDGE_BASE_INTEGRATION_REPORT.md`](../knowledge-base/KNOWLEDGE_BASE_INTEGRATION_REPORT.md) | Отчёт первичной интеграции базы знаний | Исторический отчёт |
