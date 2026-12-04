# Plan Técnico: 019 — Actualización Lingüística (.xlsm), Integración de Campos C5–C6, Íconos SVG Culturales y Constelación Dinámica de 6 Slots

- **Feature**: `019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots`
- **Estado**: Planificado (listo para revisión antes de iniciar implementación)
- **Fecha**: 2026-12-04
- **Rama**: `feat/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots`
- **Spec**: [`specs/features/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots/spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots/spec.md) (`status: approved`, `cultural-gate: true` aprobado)
- **ADRs referenciados**: `ADR-0003`, `ADR-0006`, `ADR-0008`, `ADR-0012`, `ADR-0013` y nuevo **`ADR-0014`** (a crear en `T-005`).

---

## Diseño

```mermaid
flowchart TD
    XLSM["Diccionario-25_11_2026.xlsm (7 hojas, ZIP/XML solo lectura, VBA ignorado)"] -->|"lexicon:extract --preserve-codes-from + UTS #39 + <mergeCells>"| YAML["Artefactos canónicos data/ (taxonomia.yaml, home-slots.yaml, abreviaturas.yaml, lexico.yaml, equivalencias-bilingues.yaml)"]
    XLSM -->|"Auditoría determinista"| Reporte["reporte-anomalias-equipo-linguistico.md"]
    Mig["Migración 0019 (idempotente, desacoplada de C5/C6, BD vacía + Dev + Neon)"] -->|"Renombra claves temporales sin colisión UNIQUE + 5 abreviaturas ON CONFLICT DO NOTHING"| DB["PostgreSQL 18 (Dev local / Neon Direct sin -pooler)"]
    YAML -->|"1. taxonomy:import (--dry-run → --apply)"| DB
    YAML -->|"2. lexicon:consolidate (--dry-run → --apply: FKs C3/C4.S6)"| DB
    YAML -->|"3. lexicon:import (--dry-run → --apply: in-place FormaNamtrik + guarda forma_id)"| DB
    YAML -->|"4. equivalencias:sync (validación sentidoLema + batching TX)"| DB
    DB -->|"GET /api/dictionary/home-slots (solo campo != null) + ?view=summary (+_count.sentidosUbicacion)"| Web["Web Client React 19 (6 nodos SVG culturales flora/territory + /campos C5 habilitado + /admin/portada dinámico)"]
```

### Arquitectura por Fases

1. **Fase 0 — Endurecimiento del Extractor OOXML, Normalización Lingüística y Reporte al Equipo (`R-001`–`R-005`)**:
   - **Normalización Unicode y slugs (`R-002`)**: ampliar `namtrik.ts` y `slug.ts` para aplicar normalización `NFC`, mapear confusables UTS #39 de barred-O (`\u04e9` cirílico en `4 KAU USHAMERA!A56`, `\u04e8`, `\u00f8`, `\u00d8`) hacia `ɵ`/`Ɵ`, y limpiar `U+00A0` (NBSP) y espacios redundantes sin afectar nunca textos en castellano.
   - **Lectura OOXML robusta y fusiones verticales (`R-001`)**: refactorizar `lexicon-extract.ts` para resolver hojas vía `xl/_rels/workbook.xml.rels`, leer comentarios encadenados y legados de las 7 hojas (resolviendo el desfase `A174`/`A165` priorizando `threadedComments`), e interpretar `<mergeCells>` verticales de forma que `5 TUSRMERA!R140:R141` (`Takal`) consolide Col `B` + Col `C`, `2 YATUL !R32:R35` (`Cosechar 1..4`) permanezca como un único sentido multi-forma `C2.S1.E027`, y las 4 continuaciones de `SALUDOS` (`13:14`, `19:20`, `21:22`, `24:25`) se adjunten al sentido padre.
   - **Parser morfosintáctico y nombres científicos (`R-003`, `R-004`)**:
     - En `lexiconParser.ts`: eliminar el colapso `plaq./plaqui./plan. → plac.` y el recorte erróneo `[,s]+$`; normalizar únicamente variantes tipográficas (`ns. → sn.`, `simb. → símb.`, `V.1/V.2/V.3`, `loc.interj. → loc. interj.`, `v.pos. → v. pos.`, `adj.cal. → cal.`, puntos faltantes); no reintroducir `mamíf.`; tratar `1 YA!A575` (`Kɵntsɵ (s., carácter)`) preservando `categoriaGramatical = 's.'` y `etiquetaOriginal = 's., carácter'` sin crear código `carácter`; y sanear los 4 paréntesis desbalanceados (`1 YA!A536`, `A666`, `SALUDOS!A31`, `4 KAU!A50`) y `6 NAMUI!A50` (`Lektɵpantrik s.`).
     - Separación botánica/zoológica en dos modos: (a) **extracción primaria con limpieza de glosa** en dominios biológicos (`C2.S3`, `C2.S4`, `C2.S5`, `C4`, `C5`) soportando autoridades botánicas (`Aubl.`, `Kunth`, `Humb. & Bonpl. ex Schult.`), paréntesis anidados (`(Persicaria punctata (Elliott) Small)`), taxones de rango único (`Filicopsida`, `Espeletia`, `Cyatheales`) y menciones previas a explicación; (b) **extracción contextual no destructiva sobre la prosa** (copia de binomiales validados unidos por `"; "` hacia `nombreCientifico` sin recortar `espanolExplicacion`) habilitada exclusivamente para los nodos/entradas culturales verificados de `6 NAMUI` (`R61` `Piiksruk`, `R165` `Pishimpala`, `R168` `Pullantarɵ`, `R169` `Tuktarɵ`), `C1.S3.M5` (`R854` `Kuari ishik piship`) y `C1.S5` (`R885` `Impak`); y (c) **deshabilitada** en el resto de subcampos no biológicos (evitando `'Limpiar los mocos'` en `C1.S1.M19.1.E025`).
   - **Entregables documentales (`R-005`)**: redactar `reporte-anomalias-equipo-linguistico.md` y `ADR-0014`.

2. **Fase 1 — Migración `0019` Desacoplada, Importadores No Destructivos, Consolidación Idempotente y API Pública (`R-006`–`R-011`, `R-014`)**:
   - **Migración `0019_home_slots_canonicos_y_abreviaturas` (`R-010`)**: diseñada para ser 100 % idempotente y totalmente desacoplada de la existencia de `C5`/`C6` (funciona en BD vacías de `test:integration`, en Dev y en Neon):
     1. `DELETE FROM "home_slots" WHERE "clave" IN ('sro-wammera', 'namui-nu-isuik');`
     2. Desplazamiento temporal de `posicion` (`UPDATE "home_slots" SET "posicion" = "posicion" + 100`) y renombre seguro mediante claves temporales en la misma transacción: `kaumpu-ushamera → __tmp_slot_c3__`, `tusrmera → __tmp_slot_c4__`; luego asignación de claves y posiciones finales sin colisión (`ya → pos 1`, `ya-tul → pos 2`, `__tmp_slot_c3__ → tra-tul` con `etiqueta = 'Tra tul'` y `posicion = 3`, `__tmp_slot_c4__ → kau-ushamera` con `etiqueta = 'Kau ushamera'` y `posicion = 4`, y `namui-nu-piro` existente a `posicion = 6`), limpieza de temporales sobrantes si ya existía destino y liberación de `clave = 'tusrmera'` y `posicion = 5` para `C5` cuando corra `taxonomy:import` (resistiendo cualquier reordenamiento previo desde `/admin/portada`).
     3. `ALTER TABLE "campos_semanticos" DROP CONSTRAINT IF EXISTS "campos_estado_check";`
     4. Alta idempotente de las 5 abreviaturas verificadas (`loc. adv.`, `entom.`, `polit.`, `gén.`, `s.c.`, `orden` 42..46) con `ON CONFLICT ("codigo") DO NOTHING`, reflejadas en `data/lexicon/v1/abreviaturas.yaml` y en un bloque `seedAbreviaturas()` idempotente en `prisma/seed.ts`.
   - **Taxonomía y `HomeSlot` dinámicos (`R-007`, `R-010`)**: relajar `botonesHomeSchema` en `taxonomySchema.ts` de `.length(7)` a `.min(1)` con validación de unicidad en `clave` y en `campo` no nulo; en `taxonomyPlan.ts` y `TaxonomyRepository.ts`, ignorar `descripcion === null` para no blanquear `espanolDescripcion` y calcular/ejecutar el retiro (`deleteMany`) de los `home_slots` ausentes en `home-slots.yaml` registrando `botonesRetirados` en `audit_log`.
   - **Códigos estables, reconciliación in-place y guarda de `forma_id` (`R-006`, `R-007`)**:
     - En `lexicon-extract.ts`: soporte `--preserve-codes-from <ruta>` y `--preserve-missing` para mantener los códigos de `C1..C4` (actualizando solo `posicion`), conservar los 52 truncados + 4 omisiones puntuales (D1) y asignar `max + 1` solo a altas nuevas.
     - En `lexiconPlan.ts` y `LexiconRepository.ts`: eliminar `tx.formaNamtrik.deleteMany()`; reconciliar `FormaNamtrik` in-place por `orden` (`update` existentes, `create` nuevas, `delete` solo excedentes). Si un sentido reduce el número de formas (`actual.formas.length > nuevo.formas.length`), `lexiconPlan.ts` consulta/detecta formas excedentes con `medios_culturales.forma_id` vinculado y emite alerta en `--dry-run`, mientras `LexiconRepository.ts` reasigna atómicamente esos `medios_culturales.forma_id` a la forma principal (`orden = 1`) dentro de la transacción antes de eliminar la forma excedente. Además: nunca pisar `nombreCientifico` poblado con `null`, proteger sentidos con `estado = 'ratificado'` salvo `--force-ratified`, y reportar sentidos con `ultimoEditorId !== null` en `--dry-run`.
   - **Consolidación idempotente de deduplicaciones (`R-008`)**: crear `LexiconConsolidationUseCase` + CLI `scripts/lexicon-consolidate.ts` (script npm `lexicon:consolidate`) con `--dry-run` (por defecto) y `--apply --approved-by "..."` para los 2 pares declarativos (`C3.E009 → C3.E005` y `C4.S6.E005 → C4.S6.E012`). En una transacción: verifica existencia activa de origen y destino (si origen ya tiene `deletedAt` o no existe → `no-op` idempotente); reporta y transfiere `MedioCultural` (reasignando `sentidoId` y `formaId` a la forma equivalente del sobreviviente), transfiere `EquivalenciaBilingue` resolviendo colisiones `uq_equivalencias_sentido_termino_tipo` (eliminando duplicados exactos en origen antes de reasignar el resto), promueve ratificación al sobreviviente si el origen estuviera `ratificado` y el sobreviviente en `borrador`, aplica `deletedAt = now()` al retirado y registra `LEXICON_DEDUPLICATE` en `audit_log`.
   - **Equivalencias y guarda directa Neon (`R-009`, `R-014`)**: sanear `equivalencias-bilingues.yaml` (`C1.S3.E013` → código real de `Kɵnchapik` en `C1.S3.M2` si aplica o retirar; retirar/corregir `C6.S5.E028`), validar `sentidoLema` contra los lemas reales del sentido destino en `equivalenciasBilingues.ts`, ejecutar upserts por lotes en transacción, actualizar `prisma.config.ts` (`NEON_DIRECT_DATABASE_URL ?? DATABASE_URL`) y añadir helper compartido `assertDirectDatabaseUrl()` fail-closed contra `-pooler.` en los 4 CLIs (`taxonomy-import`, `lexicon-import`, `lexicon-consolidate`, `equivalencias-sync`).
   - **API Pública (`R-011`)**: en `CampoSemanticoRepository.findHomeSlots()`, retornar únicamente slots cuyo campo activo exista y cumpla `PUBLIC_ONLY_RATIFIED` (`campo !== null`); en `findSummary()`, incluir `_count.sentidosUbicacion` filtrado por `sentido: { deletedAt: null, ...(onlyRatified ? { estado: 'ratificado' } : {}) }`.

3. **Fase 2 — Inspección Read-Only de Neon, Artefactos Canónicos `data/` y Glosario (`R-004`, `R-006`, `R-007`, `R-011`, `R-014`)**:
   - Actualizar `data/taxonomy/v1/taxonomia.yaml` (corregir coma sin comillas de `C1.S1.M8`, añadir `C5` y `C6` + `C6.S1..C6.S9`, preservar `C1.S6` y nombres canónicos `Ya tul`/`Tra tul`/`Namui nu pirɵ`), `data/taxonomy/v1/home-slots.yaml` (6 slots canónicos 1:1 `C1..C6`) y `specs/steering/glossary.md`.
   - Ejecutar la **inspección read-only obligatoria de Neon** (`NEON_DIRECT_DATABASE_URL`, verificando ediciones humanas, ratificaciones y medios R2) **justo antes** de regenerar `data/lexicon/v1/lexico.yaml` (`T-013`), de modo que cualquier curación exclusiva de Neon quede reconciliada desde la primera generación sin rehacer `lexico.yaml` en Fase 4.
   - Regenerar `data/lexicon/v1/lexico.yaml` desde `Diccionario-25_11_2026.xlsm` usando el extractor endurecido (`--preserve-codes-from` + preservación de los 52 truncados y 4 omisiones + reconciliación de curaciones `audit_log` de Dev del `2026-11-05..29` y hallazgos de Neon sin `'Limpiar los mocos'` + `observacionEditorial` en los 4 taxones pendientes de `C5`), verificando determinismo y validación Zod completa.

4. **Fase 3 — Íconos SVG Culturales (`C5`–`C6`), Constelación de 6 Nodos y UI Dinámica (`R-012`–`R-013`)**:
   - **SVG culturales (`R-012`)**: implementar los nuevos vectores `flora` (`Muin tusr` / Frailejón + fronda `Pinpur`) y `territory` (`Tun` + lagunas `Pientamu` y `Ñimpisu` + cauce `Pikap`/`Pimay` + estratos `Pirɵ`) en `SemanticFieldIcon.tsx` y sus keyframes/reglas CSS en `index.css` (`transform-box: fill-box`, `@media (prefers-reduced-motion: no-preference)`, pausa con `animated={false}` y `[data-hero-paused='true']`). Alinear todos los `<svg>` decorativos de `SemanticFieldIcon.tsx` y sus aserciones en `SemanticFieldIcon.test.tsx` a **W3C SVG-AAM 1.0** (`aria-hidden="true"` + `focusable="false"`, sin `role="img"` redundante).
   - **Constelación, `/campos` y `/admin/portada` (`R-013`)**: limpiar `semanticFields.ts` (eliminar `SLUG_TO_CONFIG_ID` y los 2 slots sin datos), recalibrar las 3 matrices responsive de `SemanticFieldsLayer.tsx` para 6 nodos + resolvedor paramétrico extensible a `N > 6` preservando tap targets `≥ 48×48px`, habilitar `C5` en `CamposIndex.tsx` usando `_count.sentidosUbicacion` con etiqueta adaptativa `"143 términos"` cuando `subcampos === 0`, y reemplazar textos fijos `"Los 7..."` en `HomeSlotsManager.tsx` y `AdminPortadaPage.tsx`.

5. **Fase 4 — Reconciliación Controlada Dev → Neon (+ R2) y Cierre SDD (`R-008`, `R-014`)**:
   - Ejecución en **Desarrollo local** con respaldo previo `pg_dump -Fc`, `--dry-run` → `--apply` y verificación SQL de los `49` medios activos, `2` `taxonomia_medios`, `2` `hero_slides`, `2` ratificados y `6` `home_slots`.
   - Ejecución en **Neon** (`NEON_DIRECT_DATABASE_URL`): respaldo previo `pg_dump -Fc` / `backup-db.yml`, revalidación de delta frente a la inspección read-only de Fase 2, ejecución de todos los `--dry-run` (`migrate status`, `taxonomy:import`, `lexicon:consolidate`, `lexicon:import`, `equivalencias:sync`), **pausa obligatoria para confirmación humana explícita antes de cualquier `--apply`** (coordinada con la ventana de despliegue de `main`), aplicación transaccional y verificación de respuestas `302` hacia Cloudflare R2.
   - Validación integral (`ci`, pruebas backend/web/integración PG, builds, `/check-arch`, `/review`, `/docs-gate`) y cierre de trazabilidad.

---

## Cambios por archivo

### Backend (`apps/backend-service`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/backend-service/prisma/migrations/0019_home_slots_canonicos_y_abreviaturas/migration.sql` | Migración SQL idempotente desacoplada de `C5`/`C6`: retira `sro-wammera`/`namui-nu-isuik`, aplica desplazamiento temporal de `posicion` (`+ 100`) y renombra claves legadas vía `__tmp_slot_*` sin colisión `UNIQUE` ni de `posicion`, elimina `campos_estado_check`, inserta 5 abreviaturas `ON CONFLICT DO NOTHING` | R-003, R-010 |
| `apps/backend-service/prisma/seed.ts` | Añadir `seedAbreviaturas()` idempotente leyendo `data/lexicon/v1/abreviaturas.yaml` para paridad en BD limpias | R-003, R-010 |
| `apps/backend-service/prisma.config.ts` | Resolver `process.env.NEON_DIRECT_DATABASE_URL ?? env('DATABASE_URL')` | R-014 |
| `apps/backend-service/package.json` | Registrar script `lexicon:consolidate` (`tsx scripts/lexicon-consolidate.ts`) | R-008 |
| `apps/backend-service/src/shared/utils/namtrik.ts` | Normalización Unicode `NFC` + confusables `\u04e9`/`\u04e8`/`\u00f8`/`\u00d8` → `ɵ`/`Ɵ` | R-002 |
| `apps/backend-service/src/shared/utils/slug.ts` | Alinear transliteración con confusables cirílicos/escandinavos | R-002 |
| `apps/backend-service/src/shared/config/directDatabaseGuard.ts` | Nuevo helper `assertDirectDatabaseUrl()` fail-closed contra hostnames `-pooler.` de Neon para scripts CLI | R-014 |
| `apps/backend-service/scripts/lexicon-extract.ts` | Resolución OOXML por `workbook.xml.rels`, comentarios en todas las hojas, `<mergeCells>` verticales, limpieza NBSP/espacios y flags `--preserve-codes-from` / `--preserve-missing` | R-001, R-002, R-004, R-006 |
| `apps/backend-service/src/application/lexicon/lexiconParser.ts` | Corregir `plaq./plaqui./plan.` y `[,s]+$`; normalización tipográfica sin `mamíf.`; tratamiento `carácter`; saneamiento de paréntesis y `Lektɵpantrik s.`; extracción botánica ampliada en dominios biológicos + modo contextual no destructivo en `C6`/`C1.S3.M5`/`C1.S5`; deshabilitado en no biológicos | R-001, R-002, R-003, R-004 |
| `apps/backend-service/src/application/lexicon/lexiconPlan.ts` | Detectar formas excedentes con `medios_culturales.forma_id`, proteger `nombreCientifico` y `estado = 'ratificado'`, reportar `ultimoEditorId !== null` y emitir avisos estructurados en `--dry-run` | R-006, R-007 |
| `apps/backend-service/src/application/lexicon/lexiconImport.ts` | Exponer opción `forzarRatificados` (default `false`), advertencias de `forma_id` y ediciones humanas en `InformeImportacionLexico` | R-006, R-007 |
| `apps/backend-service/src/infrastructure/repositories/LexiconRepository.ts` | Cargar conteo de `medios` por `formaId`, `estado` y `ultimoEditorId`; sustituir `formaNamtrik.deleteMany()` por reconciliación in-place por `orden` con reasignación atómica de `medios_culturales.forma_id` a `orden = 1` antes de borrar excedentes | R-006, R-007 |
| `apps/backend-service/src/application/lexicon/lexiconConsolidation.ts` | Nuevo caso de uso idempotente `LexiconConsolidationUseCase` (`--dry-run`/`--apply`) para `C3.E009→C3.E005` y `C4.S6.E005→C4.S6.E012` con transferencia atómica de `MedioCultural`, `EquivalenciaBilingue` y ratificación + `AuditLog` | R-008 |
| `apps/backend-service/scripts/lexicon-consolidate.ts` | Nuevo CLI con `--dry-run`, `--apply --approved-by` y guarda `assertDirectDatabaseUrl()` | R-008, R-014 |
| `apps/backend-service/scripts/lexicon-import.ts` | Añadir guarda `assertDirectDatabaseUrl()`, impresión de advertencias `forma_id`/ratificados/ediciones humanas y bandera opcional `--force-ratified` | R-006, R-007, R-014 |
| `apps/backend-service/src/application/taxonomy/taxonomySchema.ts` | Sustituir `.length(7)` por `.min(1)` y validar unicidad de `clave` y `campo` no nulo en `botonesHomeSchema` | R-010 |
| `apps/backend-service/src/application/taxonomy/taxonomyPlan.ts` | No marcar cambio ni pisar `espanolDescripcion` cuando `nodo.descripcion === null`; añadir acción `'retirar'` en `compararBotones()` para slots ausentes | R-007, R-010 |
| `apps/backend-service/src/application/taxonomy/taxonomyImport.ts` | Pasar `botonesARetirar` al repositorio y reportarlos en `InformeImportacion` | R-010 |
| `apps/backend-service/src/infrastructure/repositories/TaxonomyRepository.ts` | Preservar `espanolDescripcion` cuando `nodo.descripcion === null`; eliminar `home_slots` retirados con registro `botonesRetirados` en `AuditLog` | R-007, R-010 |
| `apps/backend-service/scripts/taxonomy-import.ts` | Añadir guarda `assertDirectDatabaseUrl()` y reportar botones a retirar en el informe CLI | R-010, R-014 |
| `apps/backend-service/src/application/lexicon/equivalenciasBilingues.ts` | Validar `sentidoLema` contra lemas del sentido destino y ejecutar upserts por lotes en transacción | R-009 |
| `apps/backend-service/scripts/equivalencias-sync.ts` | Añadir guarda `assertDirectDatabaseUrl()` | R-014 |
| `apps/backend-service/src/infrastructure/repositories/CampoSemanticoRepository.ts` | Filtrar `findHomeSlots()` a slots con campo activo vinculado (`campo !== null`); añadir `_count.sentidosUbicacion` filtrado en `findSummary()` | R-011 |
| `apps/backend-service/src/api/dictionary/controllers/DictionaryController.ts` | Actualizar comentarios de `/home-slots` (dinámico, sin hardcoded 7) | R-011 |
| `apps/backend-service/src/**/*.test.ts` | Actualizar y ampliar tests unitarios + `TaxonomyRepository.integration.test.ts` cubriendo `R-001`..`R-011`, `R-014` | R-001..R-011, R-014 |

### Frontend (`apps/web-client`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/web-client/src/components/features/semantic-fields/SemanticFieldIcon.tsx` | Rediseñar `flora` (`C5` Frailejón + `Pinpur`) y `territory` (`C6` Cordillera + `Pientamu`/`Ñimpisu` + cauce + estratos); alinear `<svg>` a W3C SVG-AAM 1.0 (`aria-hidden="true"`, `focusable="false"`, sin `role="img"`); actualizar JSDoc de `cosmos-grid` | R-012 |
| `apps/web-client/src/index.css` | Añadir `@keyframes` y reglas `.misak-svg-rosette`, `.misak-svg-bloom`, `.misak-svg-frond`, `.misak-svg-lagoon-m`, `.misak-svg-lagoon-f`, `.misak-svg-stream` bajo `@media (prefers-reduced-motion: no-preference)` con `transform-box: fill-box` | R-012 |
| `apps/web-client/src/constants/semanticFields.ts` | Eliminar `SLUG_TO_CONFIG_ID` y entradas vacías (`namui-nu-isuik`, `sro-wammera`); alinear las 6 entradas canónicas 1:1 con slugs (`ya`, `ya-tul`, `tra-tul`, `kau-ushamera`, `tusrmera`, `namui-nu-piro`) | R-013 |
| `apps/web-client/src/components/features/semantic-fields/SemanticFieldsLayer.tsx` | Recalibrar los 3 perfiles (`standard`, `portrait-compact`, `landscape-compact`) a 6 nodos equilibrados + función paramétrica de respaldo para `N > 6` campos; limpiar fallback a los 6 campos reales | R-013 |
| `apps/web-client/src/components/features/semantic-fields/SemanticFieldButton.tsx` | Actualizar comentarios de variantes (`1..N` campos) preservando `min-h-[48px] min-w-[48px]` | R-013 |
| `apps/web-client/src/services/dictionaryApi.ts` | Añadir `sentidosUbicacion?: number` en `_count` de `ApiSemanticFieldSummary` | R-011, R-013 |
| `apps/web-client/src/pages/CamposIndex.tsx` | Habilitar navegación si `subcampos > 0 \|\| (sentidosUbicacion ?? 0) > 0` y mostrar `"<N> término(s)"` cuando `subcampos === 0` | R-013 |
| `apps/web-client/src/components/admin/portada/HomeSlotsManager.tsx` | Sustituir encabezado fijo `"Los 7 campos destacados de la portada"` por título dinámico con `{slots.length}` | R-013 |
| `apps/web-client/src/pages/admin/AdminPortadaPage.tsx` | Sustituir menciones fijas `"los 7 campos destacados"` por redacción agnóstica al número de slots | R-013 |
| `apps/web-client/src/test/apiFixtures.ts` | Alinear `API_HOME_SLOTS` y fixtures de campos resumen a los 6 campos reales (`C1..C6`, con `tusrmera` `subcampos: 0, sentidosUbicacion: 143`) | R-013 |
| `apps/web-client/src/**/*.test.{ts,tsx}` | Alinear `SemanticFieldIcon.test.tsx` a SVG-AAM 1.0 + pruebas `flora`/`territory`; actualizar `SemanticFieldsLayer.test.tsx`, `CamposIndex.test.tsx`, `AdminPortadaPage.test.tsx` | R-012, R-013 |

### Datos Canónicos, Specs y Documentación

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `data/lexicon/v1/abreviaturas.yaml` | Añadir las 5 abreviaturas verificadas (`loc. adv.`, `entom.`, `polit.`, `gén.`, `s.c.`, `orden` 42..46) | R-003 |
| `data/taxonomy/v1/taxonomia.yaml` | Entrecomillar `C1.S1.M8`, añadir `C5` (`Tusrmera`) y `C6` (`Namui nu pirɵ` + `C6.S1..C6.S9`), preservar `C1.S6` y nombres canónicos | R-004, R-007, R-011 |
| `data/taxonomy/v1/home-slots.yaml` | Definir exactamente 6 botones canónicos vinculados 1:1 a `C1..C6` | R-010, R-011 |
| `data/lexicon/v1/lexico.yaml` | Regenerar con códigos estables, `C5`–`C6` (+318), +4 altas `C1..C4`, 52 truncados + 4 omisiones preservados, curaciones `audit_log` reconciliadas y 4 pendientes en borrador | R-001..R-007 |
| `data/lexicon/v1/equivalencias-bilingues.yaml` | Corregir `C1.S3.E013` y retirar/corregir `C6.S5.E028` evitando colisión con `Piurmera` | R-009 |
| `specs/steering/glossary.md` | Actualizar sección de campos semánticos de 7 a los 6 campos activos con contenido real (extensible a `N`) | R-011 |
| `specs/features/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots/reporte-anomalias-equipo-linguistico.md` | Nuevo entregable Markdown priorizado para validación del equipo lingüístico | R-005 |
| `specs/adr/0014-ingesta-no-destructiva-codigos-estables-y-home-slots-dinamicos.md` | Nuevo ADR documentando estabilidad de códigos, reconciliación in-place de `FormaNamtrik`, consolidación idempotente y `home_slots` dinámicos | R-006..R-010 |
| `docs/CURRENT-STATE.md`, `apps/backend-service/README.md`, `apps/web-client/README.md` | Sincronizar métricas de corpus (6 campos, 76 nodos, 6 slots) y comandos (`lexicon:consolidate`) en `/docs-gate` | R-014 |

---

## Contratos de UI/API

### 1. Contratos HTTP Públicos

- **`GET /api/dictionary/home-slots`**:
  - Filtra en servidor exclusivamente filas donde `campo !== null && campo.deletedAt === null && (!onlyRatified || campo.estado === 'ratificado')`.
  - Respuesta esperada tras `Spec 019`: arreglo ordenado de `6` objetos (`ya`, `ya-tul`, `tra-tul`, `kau-ushamera`, `tusrmera`, `namui-nu-piro`), todos con `campo` poblado.
- **`GET /api/dictionary/semantic-fields?view=summary`**:
  - Cada elemento amplía `_count` de `{ subcampos: number }` a `{ subcampos: number; sentidosUbicacion: number }`.
  - Para `C5` (`tusrmera`): `{ subcampos: 0, sentidosUbicacion: 143 }`, habilitando la tarjeta en `CamposIndex.tsx`.

### 2. Contratos de Migración `0019` y Zod (`taxonomySchema.ts`)

- **Secuencia SQL transaccional de `0019_home_slots_canonicos_y_abreviaturas/migration.sql`** (sin depender de `C5`/`C6`):
  1. `DELETE FROM "home_slots" WHERE "clave" IN ('sro-wammera', 'namui-nu-isuik');`
  2. Desplazamiento temporal `UPDATE "home_slots" SET "posicion" = "posicion" + 100;` (resistiendo reordenamientos previos desde `/admin/portada`) y renombres con claves temporales: `kaumpu-ushamera → __tmp_slot_c3__`, `tusrmera → __tmp_slot_c4__`; luego asignación de claves y posiciones finales sin colisión (`ya → pos 1`, `ya-tul → pos 2`, `tra-tul` con `posicion = 3` y `etiqueta = 'Tra tul'`, `kau-ushamera` con `posicion = 4` y `etiqueta = 'Kau ushamera'`, `namui-nu-piro` existente con `posicion = 6`), con guardia `AND NOT EXISTS` + limpieza de temporales residuales.
  3. `ALTER TABLE "campos_semanticos" DROP CONSTRAINT IF EXISTS "campos_estado_check";`
  4. `INSERT INTO "abreviaturas_gramaticales" ... ON CONFLICT ("codigo") DO NOTHING;` para las 5 nuevas abreviaturas (`orden` 42..46).
- **`botonesHomeSchema` (`taxonomySchema.ts`)**:
  - `botones`: `z.array(...).min(1)` + `.superRefine(...)` verificando `clave` única y `campo` no nulo único (permite `6` hoy y crecer a `7..N` sin cambios de esquema).

### 3. Contratos CLI e Ingesta No Destructiva

- **`lexicon:extract -- --input <ruta.xlsm> --preserve-codes-from data/lexicon/v1/lexico.yaml --preserve-missing`**:
  - Empareja sentidos de `C1..C4` por `(nodoCodigo, lemas normalizados)` preservando `codigo` histórico; conserva los 52 truncados + 4 omisiones; no altera prosa en `C6`/`C1.S3.M5`/`C1.S5` al copiar taxones a `nombreCientifico`.
- **`lexicon:consolidate [--apply --approved-by "<Nombre>"]`**:
  - `--dry-run` (default): reporta por cada par (`C3.E009 → C3.E005`, `C4.S6.E005 → C4.S6.E012`) estado (`pendiente | ya_consolidado`), `mediosATransferir`, `equivalenciasATransferir`, `equivalenciasDuplicadasAEliminar` y `ratificacionATransferir`.
  - `--apply`: ejecuta atómicamente las transferencias + `deletedAt = now()` + entrada `LEXICON_DEDUPLICATE` en `audit_log`.
- **`lexicon:import [--apply --approved-by "<Nombre>"] [--force-ratified]`**:
  - `--dry-run`: informa además `sentidosRatificadosProtegidos`, `sentidosEditadosPorUsuario` y `formasExcedentesConMedios` (`codigo`, `formaId`, `orden`, `mediosCount`).
  - `--apply`: reconcilia `FormaNamtrik` in-place por `orden`; si existen `formasExcedentesConMedios`, reasigna `medios_culturales.forma_id` a la forma `orden = 1` antes de eliminar la forma excedente.
- **Guarda anti-pooler (`assertDirectDatabaseUrl`)**:
  - Falla con código de salida `2` si `DATABASE_URL` contiene `-pooler.` en host Neon (exigiendo `NEON_DIRECT_DATABASE_URL`).

### 4. Contratos de Componentes UI (`SemanticFieldIcon`, `SemanticFieldsLayer`, `CamposIndex`)

- **`SemanticFieldIcon`**: mantiene firma `SemanticFieldIconProps` (`iconKey`, `className?`, `animated?`). Todos los `<svg>` emiten `aria-hidden="true"` y `focusable="false"` (sin `role="img"`). `flora` y `territory` exponen capas duotono `path[fill="currentColor"]` y hooks `.misak-svg-*`.
- **`SemanticFieldsLayer`**: perfiles responsive recalibrados para 6 nodos (`standard`, `portrait-compact`, `landscape-compact`) + cálculo paramétrico en arco/grilla para índices `>= 6` cuando se incorporen campos futuros.

---

## Decisiones tomadas

1. **Reutilización de ADRs vigentes**:
   - `ADR-0003`: mantiene el modelo `Sentido + Formas` y ubicación multinivel (`num_nonnulls = 1`), que soporta de forma nativa los 143 términos directos en raíz de `C5` y los 27 en raíz de `C6`.
   - `ADR-0006`: sostiene la armonización tipográfica de `ɵ` (`U+0275`) / `Ɵ` (`U+019F`), extendida ahora con defensa contra homóglifos UTS #39 (`U+04E9`).
   - `ADR-0008`: matriz de equivalencias bilingües endurecida con validación `sentidoLema` y batching transaccional.
   - `ADR-0012` y `ADR-0013`: preservación intacta de `MedioCultural`, `MedioVariante`, `HeroSlide`, `TaxonomiaMedio` y URLs prefirmadas `302` en Cloudflare R2 sobre Neon PG 18.
2. **Nuevo ADR a crear (`ADR-0014`)**: `specs/adr/0014-ingesta-no-destructiva-codigos-estables-y-home-slots-dinamicos.md` (formato Nygard) formalizando: (a) identidad estable de `SentidoLexico.codigo` desacoplada de la posición de fila en `.xlsm`, (b) reconciliación in-place de `FormaNamtrik` con preservación de `forma_id`, (c) consolidación idempotente de duplicados con transferencia de FKs, y (d) desacoplamiento entre migración SQL `0019` y carga declarativa dinámica de `N` `HomeSlot`s.

---

## Riesgos y mitigación

| Riesgo | Probabilidad / Impacto | Mitigación técnica concreta |
| :--- | :--- | :--- |
| Colisión `UNIQUE` sobre `home_slots.clave` o `posicion` durante `0019` en Dev, Neon o BD vacía de `test:integration` | Alta / Bloqueante | Desplazamiento temporal de `posicion` (`+ 100`) y renombres por claves temporales `__tmp_slot_*` dentro de una sola transacción en `0019` (resistente a reordenamientos previos desde `/admin/portada`), desacoplando `0019` de la existencia de `C5`/`C6` y validando la migración completa `0001..0019` en Testcontainers PG 18 (`TaxonomyRepository.integration.test.ts`). |
| Desvinculación de `medios_culturales.forma_id` (`ON DELETE SET NULL`) al actualizar o reducir formas | Alta / Crítico | Reconciliación in-place por `orden` en `LexiconRepository.ts` + detección en `--dry-run` y reasignación atómica a `orden = 1` antes de eliminar formas excedentes (`R-006`). |
| Pérdida de ediciones humanas o medios R2 exclusivos de Neon que no estén en Dev | Media / Crítico | Inspección read-only obligatoria de Neon (`NEON_DIRECT_DATABASE_URL`) antes de `T-013` para reconciliar desde el primer `lexico.yaml`, más respaldo `pg_dump -Fc` y pausa humana obligatoria tras `--dry-run` antes de cualquier `--apply` en `T-018` (`R-007`, `R-014`). |
| Pérdida de FKs o error `uq_equivalencias_sentido_termino_tipo` al consolidar `C3.E009` o `C4.S6.E005` | Media / Alto | Paso idempotente `lexicon:consolidate` (`--dry-run` → `--apply`) que deduplica equivalencias en conflicto, reasigna `MedioCultural` y ratificación antes de `deletedAt`, probado con tests dedicados (`R-008`). |
| Corrupción de búsqueda por `C6.S5.E028` (`flor` → `Piurmera`) o falsos positivos en `nombreCientifico` | Alta / Medio | Limpieza de `equivalencias-bilingues.yaml` + validación estricta de `sentidoLema` (`R-009`); extracción controlada de `nombreCientifico` solo en dominios biológicos y nodos culturales allowlisted (`R-004`). |
| Bloqueo de `C5` (*Tusrmera*, 0 subcampos) como *"Próximamente"* en `/campos` | Alta / Alto | Exponer `_count.sentidosUbicacion` en `findSummary()` y habilitar tarjeta en `CamposIndex.tsx` con `subcampos > 0 \|\| sentidosUbicacion > 0` (`R-011`, `R-013`). |
| Regresiones en las suites existentes (`620` backend / `734` web / `5` PG integración) | Media / Alto | TDD por criterio Gherkin, actualización sincronizada de `SemanticFieldIcon.test.tsx` (SVG-AAM 1.0) y fixtures de 6 slots, verificación completa `ci` + tests + builds + `/check-arch` + `/review` (`R-014`). |
