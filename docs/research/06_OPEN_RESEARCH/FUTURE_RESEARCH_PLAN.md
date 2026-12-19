# План дальнейших исследований и инженерной доводки (`FUTURE_RESEARCH_PLAN.md`)

**Расположение:** `docs/research/06_OPEN_RESEARCH/FUTURE_RESEARCH_PLAN.md`  
**Основание:** Итоги независимой проверки E-02C (`VERIFIED WITH LIMITATIONS`) и открытые вопросы [`OPEN_RESEARCH_QUESTIONS.md`](OPEN_RESEARCH_QUESTIONS.md).

---

## Трек 1 — Устранение технических ограничений (отдельным согласованным патчем, после ревью архива E-02C)
1. **CI/CD (`.github/workflows/ci.yml`):** добавить `npm run verify:extended` в `verify-classic`, привести название шага `typecheck & boundary check` в соответствие с исполняемыми командами и устранить троекратный дублирующий вызов `tsc -b`.
2. **Аудит 27 унаследованных `!` в MMG Next:** поштучно проверить все 19 мест `return err!;` в `dual2.ts` и 8 мест `return ctx.shortCircuit!;` в `intervalBasic.ts` и заменить их на явное сужение типа `if (... !== null) return ...;` без изменения математических контрактов.
3. **Stage 3B (`classifyGeometryState` при `n === 2`):** устранить асимметрию граничного допуска вокруг $W/R = 2$ в `src/math/mobius.ts:313-318`, согласовать терминологию `AXIS_TOUCH` / `AXIAL_SELF_CONTACT`, добавить граничные тесты в `n2.test.ts` и пересчитать `EXTENDED_ARCHITECTURE_MANIFEST.json`.
4. **Обновление базы знаний `MMG-KB`:** согласованно применить предложения `E02B_PROOF_AND_LIMITATIONS.md` §3 (`MMG-KB-003` → `PROVED`, исправление `THEOREMS.md:117`, уточнение `MMG-KB-007` и сужение `MMG-KB-011`) плюс внести Теорему E02C-1 (`E02B-C11`) с сохранением полной истории опровержений в `RESEARCH_HISTORY.md`.

## Трек 2 — Математические исследования (не смешивать с исправлением текущей реализации)
1. **Эксперимент E-03 (`E02B-C10` / `MMG-KB-011`):** аналитическая и многоконтурная численная классификация самопересечений для нечётных $n = 2p + 1 \ge 5$ при $W/R > 4$ (см. [`E02B_C10_ODD_N.md`](E02B_C10_ODD_N.md)).
2. **Эксперимент E-04 (`E02B-C12` / `MMG-KB-012`):** анализ порогов самопересечения развёртываемых (`src/developable/*`, $K \equiv 0$) и деформированных (`src/mmgv/*`) полос (см. [`E02B_C12.md`](E02B_C12.md)).

## Трек 3 — Переход MMG Next к Tier 2 (Геометрические модели)
1. Закрыть 4 открытых вопроса спецификации `v0.2.1` (`witnessRefs` для `ANALYTICAL_PROOF`, `nextAfter` в JS/Web, adaptive subdivision для `Dual2(Interval)`, критерий компактного усечения).
2. Реализовать первую референсную геометрическую модель Tier 2 (лента Мёбиуса поверх `@mmg-next/contracts`, `@mmg-next/evidence`, `@mmg-next/numerics`) и прогнать 5 эталонных тестов спецификации v0.2.1 (сфера $S^2$, тор $T^2$, лента Мёбиуса, катеноид, параболоид).
