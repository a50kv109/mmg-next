# 04 — Результаты эксперимента E-02B (`04_E02B_RESULTS/README.md`)

**Каноническое расположение оригинальных документов в репозитории:** [`../E02B_RESULTS/`](../E02B_RESULTS/E02B_FINAL_REPORT.md)  
**Исходный архив-эталон:** `MMG_E02B_RESULTS.zip` (SHA-256 `57c8c9efe31acee3c730fbb0e4bc984891d25b6b0ed213420c622422302ff2ca`)  
**Политика сохранности:** Все 5 аналитических/численных документов E-02B сохранены **байт-в-байт без изменений**; дополнительно из `MMG_E02B_RESULTS.zip` извлечён шестой аутентичный файл архива `README.md` (SHA-256 `9a98f7ccccdf801c93cf58fa08b6e393ec9dd139fb60fd9d7a092d8525cfa92c`), чтобы `docs/research/E02B_RESULTS/` полностью (6/6) соответствовал эталонному ZIP.

---

## 1. Индекс полного комплекта документов E-02B (6/6 файлов)

| # | Документ | Содержание | SHA-256 (проверено) |
|---|---|---|---|
| 1 | [`README.md`](../E02B_RESULTS/README.md) | Оригинальный сопроводительный README архива `MMG_E02B_RESULTS.zip` | `9a98f7ccccdf801c93cf58fa08b6e393ec9dd139fb60fd9d7a092d8525cfa92c` |
| 2 | [`E02B_ANALYTICAL_DERIVATION.md`](../E02B_RESULTS/E02B_ANALYTICAL_DERIVATION.md) | Полный несокращённый аналитический вывод (Леммы 1–2, Теоремы E02B-1..E02B-4) | `b540f17898401528bbbec279e6ab3a15b917af3b1b22fe06ed0ce1a7ab75c23d` |
| 3 | [`E02B_SELF_INTERSECTION_CLASSIFICATION.md`](../E02B_RESULTS/E02B_SELF_INTERSECTION_CLASSIFICATION.md) | Фазовая диаграмма чётных $n = 2m$, таксономия точек $\Sigma$, сравнение с нечётными $n$ | `e1b00db34daa7a81720a435cc7b1a2ce2af0e1b62951bba20587e00656968b92` |
| 4 | [`E02B_NUMERICAL_RESULTS.md`](../E02B_RESULTS/E02B_NUMERICAL_RESULTS.md) | Таблицы результатов четырёх численных контуров E-02B | `a1fbd96d6723a50f6e30c1ccf08cc810bac15a89935e9ee32901f7b5bfa74953` |
| 5 | [`E02B_PROOF_AND_LIMITATIONS.md`](../E02B_RESULTS/E02B_PROOF_AND_LIMITATIONS.md) | Реестр утверждений `E02B-C1..C12`, ограничения и предложения по `MMG-KB-003/007/011` | `91a1844d3891f9242f7b5fc377766861540696d01dea7e8f52fb9b6eeb8634c7` |
| 6 | [`E02B_FINAL_REPORT.md`](../E02B_RESULTS/E02B_FINAL_REPORT.md) | Сводный итоговый отчёт эксперимента E-02B | `a932f2030bf20a47ff2959b616d6e36e579fdcfdf47a5a7e8687c8f05b982a04` |

---

## 2. Честная фиксация отсутствующих исходных скриптов E-02B

- **Отсутствующие артефакты:** исходные ad-hoc вычислительные скрипты и сырые JSON-дампы, использовавшиеся автором E-02B при генерации таблиц `E02B_NUMERICAL_RESULTS.md`, **не были включены в `MMG_E02B_RESULTS.zip` и отсутствуют в репозитории**. Фиктивные копии «оригинальных скриптов E-02B» не создавались.
- **Независимое воспроизведение (E-02C):** вместо имитации старых скриптов в ходе этапа E-02C все четыре численных контура были **написаны с нуля, сохранены и выполнены независимо**:
  - исполняемые скрипты: [`../05_E02C_VERIFICATION/scripts/contour1_analytical_witnesses.ts`](../05_E02C_VERIFICATION/scripts/contour1_analytical_witnesses.ts), [`contour2_blind_lm_search.ts`](../05_E02C_VERIFICATION/scripts/contour2_blind_lm_search.ts), [`contour3_mesh_tri_intersections.ts`](../05_E02C_VERIFICATION/scripts/contour3_mesh_tri_intersections.ts), [`contour4_high_precision_decimal.py`](../05_E02C_VERIFICATION/scripts/contour4_high_precision_decimal.py);
  - сохранённые результаты и входные параметры: [`../05_E02C_VERIFICATION/results/contour1_results.json`](../05_E02C_VERIFICATION/results/contour1_results.json) .. [`contour4_results.json`](../05_E02C_VERIFICATION/results/contour4_results.json);
  - пошаговое руководство запуска: [`../05_E02C_VERIFICATION/E02C_REPRODUCTION_GUIDE.md`](../05_E02C_VERIFICATION/E02C_REPRODUCTION_GUIDE.md).
