# MMG Next — Отчёт этапа R1.1-B (`@mmg-next/contracts`)

**Статус этапа:** **PASS**  
**Дата:** 2026-12-18

## 1. Реализованные модули
- `packages/contracts/src/version.ts` — `CONTRACT_VERSION = '1.0.0'`.
- `packages/contracts/src/mathPrimitives.ts` — `Vec3`, `UVPoint`, `SurfaceJet2`, побитовые `float64ToHex` (с нормализацией `-0 → +0`), `float64ToRawHex`, `hexToFloat64`.
- `packages/contracts/src/uncertainty.ts` — `NumericalStatus`, `DomainError`, `ComputeResult<T>`, тотальные вспомогательные фабрики.
- `packages/contracts/src/evidence.ts` — `EvidenceTier`, `EVIDENCE_TIER_RANK`, `IndependenceLevel`, `INDEPENDENCE_LEVEL_RANK`, `RegisteredTheoremId`, `CertificationProof`, `EvidenceRecord`, `EvidenceRejectionCode`, `PromotionResult` (`AUD-04`).
- `packages/contracts/src/interval.ts` — `IntervalCertification`, `IntervalStatus`, `IntervalFlag`, `Interval`, `IntervalResult`, `Vec3IntervalResult` (`AUD-02`).
- `packages/contracts/src/dual2Types.ts` — `Dual2Status`, `Dual2Flag`, `Dual2Values`, `Dual2`, `Vec3Dual2Result` (`AUD-01`).
- `packages/contracts/src/domain.ts` — `ParameterDomainSpec` (без `poleSides`, `AUD-05`), `validateParameterDomain`.
- `packages/contracts/src/topology.ts` — посторонняя `EdgeTopologyRule`, `QuotientTopologyData`, `QuotientTopologySpec`, `validateTopologySpec`, `createQuotientTopology` со всеми 4 переходами `mapAcrossSeam` (`AUD-05`).
- `packages/contracts/src/surfaceModel.ts` — runtime-брендированный глубоко замороженный `ValidatedParams<P>`, `createValidatedParams`, `verifyValidatedParamsForModel`, `SurfaceModel<P>` с `manifoldDimension: 2`, `ambientDimension: 3` (`AUD-05`, `AUD-06`).
- `packages/contracts/src/canonicalStateId.ts` — 6-шаговая каноническая сериализация и SHA-256 `mmg1:<hash>` (`AUD-03`).
- `packages/contracts/src/stubs.ts` — тонкие read-only интерфейсы будущих подсистем R2–R4 (`Geometry`, `Regularity`, `Intersection`, `Classification`, `DiscrepancyEntry`).

## 2. Результаты верификации
- `tsc -b`: **PASS** (0 ошибок при `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`).
- `scripts/checkImportBoundaries.ts`: **PASS** (18 файлов, 50 импортов, 0 нарушений, 0 циклов).
- `npm run test:contracts` (`node:test`): **13/13 PASS**, включая:
  - побитовое совпадение канонического JSON `TV-01` и всех 6 SHA-256 векторов **`TV-01`–`TV-06`** (`TV-02a === TV-02b`, `TV-03 !== TV-04`, `TV-05 !== TV-02`);
  - валидацию всех 7 топологий (вкл. однополюсный конус `vMin = POLE_COLLAPSE, vMax = FREE_BOUNDARY`), проверку инволютивности всех 4 переходов `mapAcrossSeam`;
  - негативные тесты невалидных доменов, асимметричных склеек, подмены `ValidatedParams` (в т.ч. через `as unknown as`) — **0 `throw`**.

## 3. Замечание, обнаруженное в ходе тестирования
При первой прогонке теста `TV-03` выявлено расхождение домена тестового ввода (`[-0.4, 0.4]` вместо нормализованного `[-1, 1]`, использованного при вычислении `TV-03`/`TV-04` в спецификации). Вход теста исправлен на `[-1, 1]`, после чего `TV-03` и `TV-04` совпали побитово с эталоном.

## 4. Решение по переходу
Все критерии этапа `R1.1-B` выполнены. Переход к этапу **`R1.1-C` (`@mmg-next/evidence`)** разрешён.
