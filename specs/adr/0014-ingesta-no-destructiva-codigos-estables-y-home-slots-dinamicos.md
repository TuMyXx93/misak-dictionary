# ADR-0014: Ingesta Léxica No Destructiva, Identidad Estable de Códigos, Reconciliación In-Place de Formas y `HomeSlot`s Dinámicos (`Spec 019`)

- **Fecha**: 2026-12-04
- **Estado**: Aceptado (junto con `Spec 019`)
- **Relacionado con**: `specs/features/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots/spec.md`, `specs/features/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots/plan.md`, `specs/adr/0003-sentido-formas-y-ubicacion-multinivel.md`, `specs/adr/0006-tipografia-compuesta-armonizacion-grafema-namtrik.md`, `specs/adr/0008-matriz-equivalencias-y-busqueda-hibrida-pgvector-rrf.md`, `specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md`, `specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md`

---

## Contexto

Cuando se diseñó la carga inicial del corpus en `Spec 004` y `Spec 005` (`ADR-0003`), la base de datos partía vacía y el libro Excel del equipo lingüístico se ingería de forma posicional (`E001`, `E002`, ...) con exactamente `7` botones fijos en `home_slots` (4 campos con corpus + 3 espacios reservados). Con la evolución del proyecto hacia producción/staging sobre **Neon PostgreSQL 18 + Cloudflare R2** (`ADR-0012`, `ADR-0013`) y la llegada de la segunda entrega lingüística (`Diccionario-25_11_2026.xlsm`, 7 hojas, incorporación de `C5` *Tusrmera* y `C6` *Namui nu pirɵ*), la auditoría de 3 vías (`Nuevo .xlsm` vs. `YAML canónicos` vs. `BD Dev`) demostró que la arquitectura de ingesta inicial resulta insegura para actualizaciones incrementales:

1. **Acoplamiento de `SentidoLexico.codigo` a la fila de Excel**: Reordenamientos alfabéticos en `C4` y altas/bajas en `C1..C3` desplazaron **314 códigos posicionales** en 13 nodos —incluyendo **26 de los 48 sentidos** que ya poseen `MedioCultural` activo en R2 o `estado = 'ratificado'`. Re-importar por posición provocaría desasociación cruzada de audios/imágenes entre términos distintos.
2. **Recreación destructiva de `FormaNamtrik` (`deleteMany`)**: `LexiconRepository.aplicarEnTransaccion()` borraba todas las `formas_namtrik` de un sentido antes de volver a crearlas. Debido a `medios_culturales.forma_id ON DELETE SET NULL`, cualquier actualización de un sentido desvinculaba los audios asociados a formas específicas (`V. 1` / `V. 2`).
3. **Sobrescritura silenciosa de curaciones humanas y descripciones**: El análisis forense de `audit_log` del `2026-12-03` (`id = 1166..1169`) confirmó que re-ejecutar `lexicon:import` sobrescribió 88 de 97 sentidos curados por editores entre el `2026-11-05` y el `2026-11-29`, e introdujo falsos positivos en `nombre_cientifico` (`'Limpiar los mocos'` en `C1.S1.M19.1.E025`). Paralelamente, `taxonomyPlan.ts`/`TaxonomyRepository.ts` blanqueaban `espanolDescripcion` cuando `taxonomia.yaml` omitía `glosa`.
4. **Deduplicaciones con FKs vivas**: Retirar duplicados legítimos (`C3.E009 → C3.E005` y `C4.S6.E005 → C4.S6.E012`) manualmente o por borrado simple arriesga dejar `MedioCultural`, `EquivalenciaBilingue` (con restricción única `uq_equivalencias_sentido_termino_tipo`) o metadatos de ratificación huérfanos en Dev o Neon.
5. **Rigidez y colisión `UNIQUE` en `home_slots`**: El contrato `.length(7)` de `taxonomySchema.ts` impedía retirar el 7.º slot sobrante (`sro-wammera`) o crecer dinámicamente a `N` campos futuros. Además, la tabla `home_slots` tenía `clave = 'tusrmera'` asignada históricamente a `C4` (*Kau ushamera*), colisionando directamente con el slug canónico `tusrmera` del nuevo `C5`, y cualquier reordenamiento previo desde `/admin/portada` podía provocar colisiones en `UNIQUE(posicion)`.
6. **Lectura OOXML incompleta y vulnerabilidad ante poolers**: `lexicon-extract.ts` asumía `sheet${idx+1}.xml`, ignoraba `xl/_rels/workbook.xml.rels` y `<mergeCells>` verticales, leía solo comentarios de la hoja 1, y no bloqueaba URLs `-pooler.` de Neon en scripts CLI con transacciones interactivas.

---

## Decisión

### 1. Identidad Estable de `SentidoLexico.codigo` Desacoplada de la Posición de Fila

- `SentidoLexico.codigo` pasa a considerarse un **identificador de negocio inmutable** una vez publicado en `data/lexicon/v1/lexico.yaml` y en PostgreSQL. El orden de presentación dentro de cada nodo se controla exclusivamente mediante `SentidoLexico.posicion`.
- Se incorpora `lexiconCodePreserver.ts` (`--preserve-codes-from` y `--preserve-missing` en `lexicon:extract`):
  - Empareja sentidos del nuevo `.xlsm` contra el `lexico.yaml` anterior dentro del mismo `(nodoCodigo, tipo)` en pasadas deterministas: (1) firma exacta de lemas ordenados con homónimo, (2) conjunto/solapamiento de lemas, (2.5) firma compacta sin espacios (resolviendo compuestos separados como `Pɵshikkɵtsɵ` ↔ `Pɵshik kɵtsɵ` y homónimos `Israp1` ↔ `Israp 1`), y (3) coincidencia única por glosa base, distancia de edición `≤ 1` o prefijo con palabra clave compartida.
  - Asigna `max(secuencia_previa) + 1` únicamente a las altas verdaderamente nuevas, sin reutilizar nunca códigos retirados ni omitidos.
  - Con `--preserve-missing`, conserva íntegros los sentidos y descripciones de nodos ausentes por truncamiento de la hoja fuente (52 truncados + 4 omisiones puntuales en `Spec 019`), excluyendo únicamente los códigos retirados explícitamente por deduplicación (`--exclude-codes`).

### 2. Reconciliación In-Place de `FormaNamtrik` y Guarda de `medios_culturales.forma_id`

- Se prohíbe `tx.formaNamtrik.deleteMany()` al actualizar un `SentidoLexico` existente en `LexiconRepository.aplicarEnTransaccion()`.
- Las formas se reconcilian **in-place por `orden`**: las filas existentes se actualizan preservando su `id` (`BigInt`), las formas adicionales se crean y solo las formas excedentes (`orden > nuevo.formas.length`) se eliminan.
- **Protección contra reducción de formas**: antes de eliminar cualquier forma excedente, `lexiconPlan.ts` reporta en `--dry-run` las formas con `medios_culturales.forma_id` vinculados y `LexiconRepository.ts` reasigna atómicamente esos `medios_culturales.forma_id` a la forma principal (`orden = 1`) dentro de la misma transacción antes del `delete`, eliminando la posibilidad de desvincular audios por `ON DELETE SET NULL`.
- Adicionalmente, `lexiconPlan.ts` y `LexiconRepository.ts` protegen sentidos en `estado = 'ratificado'` (requiriendo `--force-ratified` explícito), nunca sobrescriben un `nombreCientifico` no nulo con `null`, y reportan sentidos con `ultimoEditorId !== null` en `--dry-run`. En paralelo, `taxonomyPlan.ts` y `TaxonomyRepository.ts` nunca sobrescriben `espanolDescripcion`/`namtrikDescripcion` con `null` cuando `glosa` está ausente.

### 3. Consolidación Idempotente de Duplicados (`LexiconConsolidationUseCase` / `lexicon:consolidate`)

- Las deduplicaciones léxicas (`C3.E009 → C3.E005` y `C4.S6.E005 → C4.S6.E012`) se modelan como una operación declarativa e idempotente (`--dry-run` por defecto, `--apply --approved-by`) ejecutable con el mismo comportamiento en Dev y en Neon.
- Dentro de una sola transacción:
  1. Si el sentido origen ya no existe o tiene `deleted_at IS NOT NULL`, concluye como `no-op` idempotente.
  2. Transfiere todo `MedioCultural` (reasignando `sentido_id` y `forma_id` a la forma equivalente del sobreviviente).
  3. Transfiere `EquivalenciaBilingue`, eliminando primero duplicados exactos que violarían `uq_equivalencias_sentido_termino_tipo`.
  4. Promueve `estado = 'ratificado'`, `ratificado_por_id` y `ratificado_at` al sobreviviente si el origen estaba ratificado y el sobreviviente en `borrador`.
  5. Aplica soft-delete (`deleted_at = now()`) al origen y registra `LEXICON_DEDUPLICATE` en `audit_log`.

### 4. Desacople entre Migración SQL `0019` y `HomeSlot`s Dinámicos Extensibles a `N` Campos

- **Desacople estricto**: `prisma migrate deploy` corre sobre bases de datos vacías en `test:integration` (PG 18 Testcontainers) y antes de `taxonomy:import` en Dev y Neon, por lo que `0019_home_slots_canonicos_y_abreviaturas` **no** crea ni asume la existencia de `C5` ni `C6`.
- Dentro de una sola transacción, `0019`:
  1. Retira definitivamente los slots sin corpus (`sro-wammera`, `namui-nu-isuik`).
  2. Desplaza temporalmente todas las posiciones (`posicion = posicion + 100`) y renombra las claves legadas vía claves temporales (`__tmp_slot_c3__`, `__tmp_slot_c4__`) antes de fijar las claves y posiciones finales (`ya` → 1, `ya-tul` → 2, `tra-tul` → 3, `kau-ushamera` → 4, `namui-nu-piro` → 6), resistiendo tanto la colisión `UNIQUE(clave)` de `tusrmera` como cualquier reordenamiento previo hecho desde `/admin/portada`.
  3. Retira el constraint redundante `campos_estado_check` (`DROP CONSTRAINT IF EXISTS`).
  4. Inserta las 5 abreviaturas verificadas (`loc. adv.`, `entom.`, `polit.`, `gén.`, `s.c.`) con `ON CONFLICT ("codigo") DO NOTHING`, sincronizadas con `data/lexicon/v1/abreviaturas.yaml` y `prisma/seed.ts`.
- La creación de `C5`/`C6` y el alta/vinculación de sus `home_slots` (`tusrmera` pos 5 y `namui-nu-piro` pos 6) queda exclusivamente en `taxonomy:import --apply`, con `botonesHomeSchema` relajado de `.length(7)` a `.min(1)` (unicidad en `clave` y `campo`) y retiro automático con auditoría de slots ausentes en `home-slots.yaml`.
- La API pública (`CampoSemanticoRepository.findHomeSlots()`) filtra siempre `campo !== null` y `findSummary()` expone `_count.sentidosUbicacion` para habilitar campos planos sin subcampos como `C5` (*Tusrmera*, 143 términos).

### 5. Lector OOXML Seguro, Defensa Unicode UTS #39 y Guarda Directa Neon

- El lector OOXML (`ooxmlWorkbookReader.ts`) lee exclusivamente `.xml` y `.rels` vía `node:zlib` (ignorando siempre `xl/vbaProject.bin`), resuelve hojas y comentarios por relaciones OOXML (`workbook.xml.rels` y `worksheets/_rels/*.rels`), prioriza `threadedComments` sobre espejos legados desfasados (`A174` vs `A165`) y consolida rangos `<mergeCells>` verticales sobre la Columna A.
- `namtrik.ts` y `slug.ts` aplican normalización `NFC` y mapeo de confusables UTS #39 (`ө`/`Ө` cirílicas, `ø`/`Ø` latinas → `ɵ`/`Ɵ`) exclusivamente sobre textos Namtrik.
- `lexiconParser.ts` gobierna la extracción de `nombreCientifico` en tres modos explícitos (`biologico`, `contextual` no destructivo sobre nodos allowlisted de `C6`/`C1.S3.M5`/`C1.S5`, y `ninguno` en subcampos no biológicos) y preserva los préstamos diferenciados (`plac.`, `plaq.`, `plaqui.`, `plan.`) sin reintroducir `mamíf.` ni `carácter`.
- Todos los CLIs de escritura sobre PostgreSQL (`taxonomy-import`, `lexicon-import`, `lexicon-consolidate`, `equivalencias-sync`) incorporan una guarda fail-closed (`assertDirectDatabaseUrl`) que rechaza hostnames `-pooler.` de Neon, complementada con `NEON_DIRECT_DATABASE_URL ?? env('DATABASE_URL')` en `prisma.config.ts`, inspección read-only previa a la regeneración del YAML canónico (`T-013`) y pausa humana obligatoria tras `--dry-run` antes de cualquier `--apply` sobre Neon (`T-018`).

---

## Consecuencias

### Positivas
- **Integridad garantizada de medios R2 y gobierno editorial**: `49` `MedioCultural` activos, `2` `TaxonomiaMedio`, `2` `HeroSlide` y sentidos `ratificado` sobreviven intactos a reordenamientos y actualizaciones periódicas del `.xlsm`.
- **Escalabilidad sin fricción a `N` campos**: incorporar futuros campos semánticos (`C7`, `C8`, ...) requerirá únicamente actualizar YAML + SVG y ejecutar `taxonomy:import` / `lexicon:import`, sin modificar contratos Zod, migraciones ni layouts rígidos de 7 slots.
- **Paridad determinista entre Dev, Testcontainers PG 18 y Neon**: la migración `0019` y los CLIs idempotentes producen resultados reproducibles y auditables en todos los entornos.
- **Calidad lingüística verificable**: cero confusables Unicode, cero colisiones de abreviaturas y trazabilidad completa de anomalías para el equipo lingüístico (`reporte-anomalias-equipo-linguistico.md`).

### Compromisos y Costos Asumidos
- **Dependencia del `lexico.yaml` anterior en extracciones sucesivas**: toda regeneración desde un nuevo `.xlsm` debe ejecutarse con `--preserve-codes-from data/lexicon/v1/lexico.yaml` para mantener la estabilidad histórica de códigos.
- **Mantenimiento de la lista contextual de extracción botánica**: si futuras entregas añaden menciones botánicas en prosa dentro de nuevos subcampos culturales no biológicos, deberán habilitarse de forma explícita en `resolverModoCientificoPorNodo()` o curarse desde el panel editorial.
- **Secuencia operativa de dos pasos para deduplicaciones**: las consolidaciones de duplicados requieren ejecutar `lexicon:consolidate` antes de `lexicon:import` (siempre precedidos de `--dry-run` y respaldo `pg_dump -Fc` en entornos remotos).
