# История версий компонентов и спецификаций MMG (`VERSION_HISTORY.md`)

**Расположение:** `docs/research/00_PROJECT_OVERVIEW/VERSION_HISTORY.md`

| Линия / Компонент | Версия / Идентификатор | Зафиксированный статус | Контрольный ориентир |
|---|---|---|---|
| **Classic Math Core** | `R2.1` (`2.4.0-r2.1`, Research Baseline `MMG 2.4.2`) | `FROZEN` (28 файлов @ `40499de4...`) | Aggregate SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` |
| **GRVL Validation Layer** | `GRVL v0.1.1` (M1 / M1.0.1) | `IMPLEMENTED / VERIFIED` | 14/14 тестов (`npm run test:grvl`) |
| **Classic Extended Core** | `stage-3a-n2-computational-core` (Stage 1–3A) | `IMPLEMENTED / VERIFIED WITH LIMITATIONS` (27 файлов) | Aggregate SHA-256 `39b670cb03f3c47cef19071db784c706b061d1a60639c696c669d8c65a2fea7d` |
| **MMG Next Numerics & Verification Spec** | `v0.2` → **`v0.2.1`** | `SPECIFIED` (корректирующая редакция v0.2.1 закрыла 7 дефектов `ERR-01..ERR-07`) | [`../02_SPECIFICATIONS/SPECIFICATION_VERSION_HISTORY.md`](../02_SPECIFICATIONS/SPECIFICATION_VERSION_HISTORY.md) |
| **SOL Optional Reasoning Module Spec** | `v0.1` (`SOL-ORM`) + `SOL Essence Report` | `RESEARCH CONCEPT` (необязательный внешний модуль самопроверки) | [`../02_SPECIFICATIONS/README.md`](../02_SPECIFICATIONS/README.md) |
| **MMG Next Tier 1 Packages** | `@mmg-next/contracts`, `@mmg-next/evidence`, `@mmg-next/numerics` (`0.1.0`) | `IMPLEMENTED / VERIFIED WITH LIMITATIONS` | 44/44 тестов, `tsc -b` + `typecheck` + `check:boundaries` (`0` нарушений) |
| **MMG Next Tier 2 (Möbius Reference Model)** | `PLANNED / SPECIFIED` | Не реализовано в runtime | `mmg-next/docs/MOBIUS_REFERENCE_MODEL.md` |
| **Research Cycle E-02B** | `MMG_E02B_RESULTS` (`2026-12-18`) | `COMPLETED` (оригинальные 6 файлов не изменяются) | ZIP SHA-256 `57c8c9efe31acee3c730fbb0e4bc984891d25b6b0ed213420c622422302ff2ca` |
| **Research Audit E-02C** | `E-02C Release Candidate` (`2026-12-19`) | **`VERIFIED WITH LIMITATIONS`** (`E02B-C11` аналитически закрыт) | [`../05_E02C_VERIFICATION/E02C_FINAL_REPORT.md`](../05_E02C_VERIFICATION/E02C_FINAL_REPORT.md) |
