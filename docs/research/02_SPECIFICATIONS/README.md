# 02 — Математические, численные и методологические спецификации (`02_SPECIFICATIONS/README.md`)

Данный раздел консолидирует актуальные исследовательские спецификации **MMG Next (Tier 1)** и связанные методологические документы **SOL**, а также ссылки на архитектурные спецификации репозитория.

---

## 1. Спецификации MMG Next и SOL в данном каталоге (байт-в-байт из пакета № 5)

| Файл | Статус актуальности | Происхождение (исходный пакет) | SHA-256 |
|---|---|---|---|
| [`MMG_NEXT_NUMERICS_AND_VERIFICATION_SPEC_V0_2_1.md.pdf`](MMG_NEXT_NUMERICS_AND_VERIFICATION_SPEC_V0_2_1.md.pdf) | **`CURRENT`** (действующая редакция Tier 1 Numerics & Verification) | `public/assets/aistudio/MMG_NEXT_NUMERICS_AND_VERIFICATION_SPEC_V0_2_1.md_c96ff446.pdf` | `c96ff446ed8c4023ae07aad086dffa5cb60baf7c7edfc7d79926f2646c21fd62` |
| [`MMG_NEXT_NUMERICS_AND_VERIFICATION_SPEC_V0_2.md.pdf`](MMG_NEXT_NUMERICS_AND_VERIFICATION_SPEC_V0_2.md.pdf) | **`SUPERSEDED BY v0.2.1`** (сохранена для прослеживаемости исправлений `ERR-01..ERR-07`) | `public/assets/aistudio/MMG_NEXT_NUMERICS_AND_VERIFICATION_SPEC_V0_2.md_2a1d8666.pdf` | `2a1d866647d31aaf91876a38ae79a0e822d50dfa86addd0b2ea67c71445f7291` |
| [`SOL_OPTIONAL_REASONING_MODULE_SPEC_V0_1.md.pdf`](SOL_OPTIONAL_REASONING_MODULE_SPEC_V0_1.md.pdf) | **`RESEARCH SPEC (OPTIONAL)`** (необязательный внешний модуль самопроверки `SOL-ORM v0.1`) | `public/assets/aistudio/SOL_OPTIONAL_REASONING_MODULE_SPEC_V0_1.md_d2ea6314.pdf` | `d2ea63143fdd4bb6d9957c2f818e13d0b145d9f44bfe42de46608f314871e2aa` |
| [`SOL_ESSENCE_AND_EXPERIMENT_REPORT.md.pdf`](SOL_ESSENCE_AND_EXPERIMENT_REPORT.md.pdf) | **`RESEARCH REPORT`** (анализ сущности SOL и мысленная сравнительная симуляция на задаче катеноида) | `public/assets/aistudio/SOL_ESSENCE_AND_EXPERIMENT_REPORT.md_cb1e08fe.pdf` | `cb1e08fe34c04f3ead9bfff2071b23846c33619875278efe56006c1dd28961d8` |
| [`SPECIFICATION_VERSION_HISTORY.md`](SPECIFICATION_VERSION_HISTORY.md) | **`CURRENT`** (сводка изменений `v0.2 → v0.2.1`, открытые пункты спецификации и роль SOL) | Подготовлено при консолидации E-02C | см. [`../07_ARCHIVE_AND_PROVENANCE/SHA256SUMS.txt`](../07_ARCHIVE_AND_PROVENANCE/SHA256SUMS.txt) |

---

## 2. Связанные спецификации в дереве репозитория (вне `docs/research/`)

- **Математическая модель Classic / Stage 3A:** [`../../mathematics/MATHEMATICAL_MODEL.md`](../../mathematics/MATHEMATICAL_MODEL.md), [`../../mathematics/TOPOLOGY_MODES.md`](../../mathematics/TOPOLOGY_MODES.md)
- **Слой валидации GRVL:** [`../../architecture/GRVL_V0_1_SPEC.md`](../../architecture/GRVL_V0_1_SPEC.md)
- **Архитектура MMG Next и референсная модель Мёбиуса (Tier 2 — `PLANNED / SPECIFIED`):**
  - [`../../../mmg-next/docs/ARCHITECTURE_RELATIONSHIP.md`](../../../mmg-next/docs/ARCHITECTURE_RELATIONSHIP.md)
  - [`../../../mmg-next/docs/ARCHITECTURE_STATUS_MATRIX.md`](../../../mmg-next/docs/ARCHITECTURE_STATUS_MATRIX.md)
  - [`../../../mmg-next/docs/MOBIUS_REFERENCE_MODEL.md`](../../../mmg-next/docs/MOBIUS_REFERENCE_MODEL.md)
  - [`../../../mmg-next/docs/GEOMETRIC_MODEL_INTERFACE.md`](../../../mmg-next/docs/GEOMETRIC_MODEL_INTERFACE.md)

*(Примечание: документы `MMG_NEXT_MATHEMATICAL_CORE_SPEC_V0_1_1.md` и `MMG_NEXT_STRUCTURAL_MATH_SPEC_V0_2_1.md`, на которые ссылается спецификация v0.2.1, не входят в состав файлов данного рабочего пространства и отмечены как внешние предшествующие спецификации в [`../07_ARCHIVE_AND_PROVENANCE/SOURCE_MANIFEST.md`](../07_ARCHIVE_AND_PROVENANCE/SOURCE_MANIFEST.md).)*
