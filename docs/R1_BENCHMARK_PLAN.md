# MMG Next — Методика и план воспроизводимых бенчмарков (`R1_BENCHMARK_PLAN`)

**Статус документа:** R1.2 Performance Measurement & Benchmarking Plan — **Remediated v1.1** (закрыто `AUD-12`)  
**Назначение:** Замена неподтверждённой гипотезы «< 5 мс» из R0 на строгую, воспроизводимую 6-осевую систему измерений производительности **универсального математического ядра `mmg-next`**. Целевые бюджеты для этапов R2–R5 устанавливаются **только после** получения реальных базовых замеров на подэтапе **R1.2**.

---

## 1. Принципы измерений производительности

1. **Никаких универсальных порогов без профилирования:** в `R1.2` измеряются фактические базовые линии на конкретном оборудовании без подгонки под заранее придуманное число.
2. **Строгая изоляция 6 осей:** чистый CPU, память/GC, накладные расходы воркеров, передача буферов, вычисление геометрии и WebGL-рендеринг измеряются раздельно.
3. **Универсальные первичные сценарии:** базовый набор бенчмарков оценивает **модельно-независимые математические нагрузки** (полиномы, трансцендентные функции, сфера, тор, гауссов пик); сценарии из `MMG Classic` (R2.1 / `NT-05`) выделены в отдельный необязательный регрессионный блок.
4. **Статистическая дисциплина:** прогрев JIT (`warmupIterations >= 10`), серия замеров (`measuredIterations >= 30`), отчёт `p50 / p95 / p99 / min / max / IQR`, защита от Dead-Code Elimination (`dceSinkChecksum`) и метаданные среды.
5. **Контрольный исторический ориентир (`MMG Classic`, Stage 3A, измерено в R0):** на сетке `120×20` синхронный тик занимает ~40.9 мс (`buildCanonicalState`) + ~85.3 мс (`runGoldenTests`) = ~126.2 мс на главном потоке.

---

## 2. Шесть изолированных осей бенчмаркинга

| Ось | Директория | Что измеряется | Первичные универсальные сценарии + регрессионный блок | Ключевые метрики | Этап |
|---|---|---|---|---|---|
| **1. CPU** | `benchmarks/cpu/` | Латентность и пропускная способность примитивов `@mmg-next/numerics` | *Первичные:* `Dual2` на полиноме/сфере/торе (100k точек) vs чистый `number`; `IntervalBasic` (`+,-,*,/,sqrt`, 1M ops); `IntervalTrig` (`sinCertified`/`cosCertified`, 100k ops); `GK7_15` vs `GL-64` vs `Simpson` (сфера, тор, гауссов пик).<br>*Регрессия Classic:* производные R2.1 и интеграл `NT-05`. | `ns/op`, `ops/sec`, `p50/p95/p99` (мс), коэффициент `Dual2 / raw`, `Interval / raw`, `evals` | **R1.2** |
| **2. Память и GC** | `benchmarks/memory/` | Давление на сборщик мусора при пакетных вычислениях (AoS объекты vs переиспользуемые SoA `Float64Array`) | 100 итераций сетки `120×20` и `240×48`; 100k циклов `Dual2` и `IntervalBasic` | `heapUsedDeltaKb`, `allocatedBytesPerEval`, паузы GC (`PerformanceObserver('gc')`), peak RSS | **R1.2** |
| **3. Web Workers** | `benchmarks/workers/` | Жизненный цикл воркера, очередь задач и отмена устаревших запросов (`epochId` / `AbortController`) | Cold-start; ping-pong round-trip; шквал 60 тиков/сек с отменой | `coldStartMs`, `roundTripP50/P95`, `cancellationLatencyMs`, доля отброшенных задач | **R1.2** (Node `worker_threads`) + **R5** (Browser) |
| **4. Передача данных** | `benchmarks/workers/transfer/` | `structuredClone` vs zero-copy `Transferable` `ArrayBuffer` | Буферы `10 KB`, `100 KB`, `500 KB`, `4 MB` | `transferMs` (`p50/p95`), `MB/s`, пик памяти | **R1.2** (Node) + **R5** (Browser) |
| **5. Вычисление геометрии** | `benchmarks/geometry/` | Генерация координат, нормалей, полей $K/|H|$, дискретных операторов и классификации отдельно от рендера | Сетки `40×10`, `120×20`, `240×48` на **сфере**, **торе**, **конусе**, **катеноиде** + регрессия R2.1 | Разбивка: `positionsMs`, `jet2FieldsMs`, `discreteOpsMs`, `quadratureMs`, `classificationMs` | **R2** + **R4** |
| **6. Рендеринг (WebGL)** | `benchmarks/render/` | Изолированная стоимость обновления GPU-буферов и кадра без математики | Пересоздание `BufferGeometry` vs `in-place` `needsUpdate`; 100 циклов (проверка утечек `renderer.info.memory`) | `bufferUploadMs`, `frameTimeP50/P95/P99`, `fps`, `geometriesDelta === 0` | **R5** (Browser) |

---

## 3. Протокол исполнения, graceful degradation `--expose-gc` и JSON-схема (закрывает `AUD-12`)

1. **Прогрев и детерминизм:** фиксированный PRNG `seed = 20261218`; минимум 10 warmup-итераций; `dceSinkChecksum` обязателен для каждого результата.
2. **Обработка флага Node `--expose-gc` (`AUD-12`):**
   - рекомендуемый запуск оси памяти: `node --expose-gc benchmarks/memory/run.mjs`;
   - если скрипт запущен **без** `--expose-gc` (`typeof globalThis.gc !== 'function'`), бенчмарк **не падает**, а выставляет в отчёте `gcControlAvailable: false`, пропускает принудительную очистку между прогонами, записывает предупреждение `GC_FORCED_FLUSH_UNAVAILABLE` и продолжает собирать `heapUsed` и `PerformanceObserver('gc')`.
3. **Схема отчёта (`BenchmarkReport.json`):**
```json
{
  "schemaVersion": "1.0.0",
  "suite": "r1.2-numerics-cpu-memory",
  "timestampUtc": "2026-12-18T14:00:00Z",
  "gitCommit": "<sha>",
  "environment": {
    "runtime": "node",
    "runtimeVersion": "v22.24.0",
    "os": "linux-x64",
    "cpuModel": "<cpu>",
    "cpuCores": 8,
    "memoryTotalGb": 16,
    "gcControlAvailable": true
  },
  "results": [
    {
      "axis": "CPU",
      "category": "UNIVERSAL_WORKLOAD",
      "benchmarkId": "dual2_torus_evaluate_100k",
      "sampleCount": 50,
      "warmupCount": 10,
      "units": "ms",
      "stats": { "p50": 0.0, "p95": 0.0, "p99": 0.0, "min": 0.0, "max": 0.0, "iqr": 0.0 },
      "auxiliary": {
        "opsPerSec": 0.0,
        "slowdownVsRawNumber": 0.0,
        "heapUsedDeltaKb": 0.0,
        "dceSinkChecksum": "0x0"
      }
    }
  ]
}
```
4. **Контроль регрессий:** относительное сравнение `p50_current / p50_baseline` на одном классе runner'а (`+15%` предупреждение, `+35%` блокирующая регрессия после повторного прогона).
