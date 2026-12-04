---
id: 019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots
version: 0.1.0
status: approved
cultural-gate: true
cultural-gate-approved: true
cultural-gate-approved-at: 2026-12-04
cultural-gate-evidence: "Aprobación humana explícita + /gate-cultural sobre simbología SVG de C5 (Tusrmera) y C6 (Namui nu pirɵ), nombres canónicos vigentes (Ya tul, Tra tul, Namui nu pirɵ) y 5 etiquetas verificadas del catálogo de abreviaturas."
supersedes:
  - specs/archive/004-taxonomia-gobernada (contrato fijo de 7 HomeSlots en taxonomySchema.ts y home-slots.yaml)
  - specs/steering/glossary.md (sección de los 7 campos semánticos → 6 campos activos con contenido real, extensible a N)
---

# 019 — Actualización Lingüística (.xlsm), Integración de Campos C5–C6, Íconos SVG Culturales y Constelación Dinámica de 6 Slots

## Contexto

La auditoría quirúrgica del libro `Diccionario-25_11_2026.xlsm` (7 hojas, macros `vbaProject.bin` ignoradas, 1 comentario encadenado en `A174` / espejo legado `A165`) frente a los YAML canónicos (`data/`) y la base de datos de desarrollo local evidenció la incorporación de **2 campos semánticos nuevos** (`C5` *Tusrmera* — 143 términos directos; `C6` *Namui nu pirɵ* — 175 términos entre raíz y 9 subcampos `C6.S1..C6.S9`) junto con actualizaciones morfosintácticas y de glosa sobre `C1..C4`, pero también halló brechas críticas que impedirían una ingesta segura con las herramientas actuales:

1. **Desplazamiento posicional masivo e inseguridad de códigos**: El `.xlsm` reordena alfabéticamente entradas en `C4` y añade/retira filas en `C1..C3`, desplazando **314 códigos posicionales** en 13 nodos —incluyendo **26 de los 48 sentidos** que hoy poseen `MedioCultural` activo o `estado = 'ratificado'`. Además, `LexiconRepository` ejecuta `formaNamtrik.deleteMany()` en cada actualización, rompiendo `medios_culturales.forma_id` (`ON DELETE SET NULL`).
2. **Truncamientos, anomalías OOXML y sobrescrituras históricas**: Faltan **52 sentidos** vigentes en YAML/BD (`C1.S5`: 31; `C1.S6`: 8; `SALUDOS`: 13) y 4 puntuales (`C2.S3.E014`, `C2.S4.E017`, `C3.S1.E009`, `C4.S5.E038`); existen fusiones verticales ignoradas por el extractor (`5 TUSRMERA!R140:R141` `Takal` y `2 YATUL !R32:R35` `Cosechar 1..4`), 1 homóglifo cirílico `ө` (`U+04E9`) en `4 KAU USHAMERA!A56`, 61 `U+00A0` (NBSP), 4 paréntesis desbalanceados, 181 nombres científicos no capturados por la regex actual y variantes de abreviaturas fuera del catálogo de 41 (`0015`). Asimismo, el `audit_log` del `2026-12-03` (`id = 1166..1169`) evidenció que re-ejecutar `lexicon:import` sobrescribió 88 de 97 sentidos curados manualmente entre el `2026-11-05` y el `2026-11-29` (e introdujo el falso positivo `'Limpiar los mocos'` en `C1.S1.M19.1.E025`).
3. **Colisión en `home_slots`, retiro del 7.º slot y bloqueo en `/campos`**: La tabla `home_slots` conserva 7 filas con claves heredadas (`tusrmera` asignada hoy a `C4` *Kau ushamera*, `kaumpu-ushamera` asignada a `C3` *Tra tul*, y 3 slots sin campo, incluido el 7.º slot sobrante `sro-wammera`). Al integrar `C5` (`tusrmera`) y `C6` (`namui-nu-piro`), es obligatorio retirar el 7.º slot, alinear las 6 claves canónicas 1:1 con sus slugs sin provocar colisiones `UNIQUE`, rediseñar los 2 nuevos íconos SVG (`flora` y `territory`) desde los datos reales del corpus, recalibrar la constelación responsive para 6 nodos (extensible a `N`) y corregir `CampoSemanticoRepository.findSummary()` + `CamposIndex.tsx` para habilitar campos sin subcampos como `C5`.

Esta especificación incorpora las **6 decisiones ratificadas (D1–D6)** y **2 salvaguardas obligatorias** (transacción libre de colisiones `UNIQUE` en migración `0019` y verificación/reasignación previa de FKs en las 2 deduplicaciones `C3.E005`/`E009` y `C4.S6.E005`/`E012`) antes de ejecutar cambios sobre código o bases de datos (Dev y Neon).

---

## Decisiones ratificadas (D1–D6)

| Decisión | Resumen ratificado | Requisitos trazados |
| :--- | :--- | :--- |
| **D1 — Truncamientos, omisiones y reporte lingüístico** | Preservar intactos en YAML y BD los 52 sentidos truncados (`C1.S5`: 31, `C1.S6`: 8, `SALUDOS`: 13) y las 4 omisiones puntuales (`C2.S3.E014`, `C2.S4.E017`, `C3.S1.E009`, `C4.S5.E038`). Entregar `reporte-anomalias-equipo-linguistico.md` con todas las bajas, typos botánicos, `Sauko`, `ns.`, paréntesis desbalanceados y comentario `A174`. | `R-004`, `R-005` |
| **D2 — Aprobación cultural de los 2 nuevos SVG** | `C5` `Tusrmera` (`flora`): Frailejón de páramo (`Muin tusr` / `Espeletia`) con inflorescencia apical + fronda de helecho arbóreo (`Pinpur`), sin surcos agrícolas. `C6` `Namui nu pirɵ` (`territory`): Cordillera (`Tun`) coronando las dos lagunas gemelas sagradas (`Pientamu` masculina y `Ñimpisu` femenina) con cauce fluvial (`Pikap`/`Pimay`) sobre estratos del suelo (`Pirɵ`). | `R-012` |
| **D3 — Abreviaturas y nombres canónicos** | Mantener nombres canónicos vigentes (`Ya tul`, `Tra tul`, `Namui nu pirɵ` alineado en `glossary.md`). Corregir en `lexiconParser.ts` el colapso `plaq./plaqui./plan. → plac.` y el recorte `[,s]+$`; normalizar typos/variantes; no reintroducir `mamíf.`; incorporar al catálogo solo `loc. adv.`, `entom.`, `polit.`, `gén.`, `s.c.` tras verificarlas; documentar `carácter` en `1 YA!A575`. | `R-003`, `R-011` |
| **D4 — Preservación de curaciones `audit_log` y auditoría previa de Neon** | Reconciliar/recuperar las separaciones curadas de `nombre_cientifico` y glosas sobrescritas el `2026-12-03` en Dev (eliminando `'Limpiar los mocos'` en `Sɵlɵnnɵp`), e incluir respaldo + inspección solo-lectura de Neon (`NEON_DIRECT_DATABASE_URL`) obligatorios antes de cualquier `--apply`. | `R-007`, `R-014` |
| **D5 — Retiro definitivo del 7.º slot y claves `home_slots`** | Eliminar el 7.º slot sobrante, migrar a 6 claves canónicas 1:1 con slugs (`ya`, `ya-tul`, `tra-tul`, `kau-ushamera`, `tusrmera`, `namui-nu-piro`) mediante migración `0019` sin colisiones `UNIQUE`, dejar `home_slots` extensible a `N` campos futuros y filtrar `findHomeSlots()` a slots con campo activo vinculado. | `R-010`, `R-011`, `R-013` |
| **D6 — `Cosechar 1..4` y entradas pendientes de `C5`** | Mantener `Cosechar 1..4` como 1 sentido multi-forma (`C2.S1.E027`) e ingerir `Tsutsik tsik`, `Mitsɵ`, `Parkuarɵ` y `Takal` (fusionando `R140:R141`) en estado `borrador` con `observacionEditorial`. | `R-001`, `R-004` |

---

## Requisitos (EARS)

### Frente 1 — Extractor OOXML, Normalización Lingüística y Reporte de Anomalías (D1, D3, D6)

- **R-001 (Lectura OOXML segura, relaciones de hojas y fusiones verticales)** — CUANDO `lexicon-extract.ts` procese el libro `.xlsm`, EL SISTEMA DEBERÁ leerlo estrictamente como paquete ZIP/XML de solo lectura sin ejecutar `vbaProject.bin`, resolver cada hoja mediante `xl/_rels/workbook.xml.rels` (sin asumir `sheet${idx+1}.xml`), extraer comentarios encadenados (`threadedComments`) y legados (`comments`) de todas las hojas, y procesar `<mergeCells>` verticales de modo que:
  1. En `5 TUSRMERA` (`R140:R141`), `Takal (s.)` unifique su columna `B` de `R140` con su explicación en castellano de `R141` en una única entrada léxica sin crear fila huérfana;
  2. En `2 YATUL ` (`R32:R35`, `A32:A35`), `Lallip 1. (v.) Lutrɵp 2. (v.) Uchip 3. (v.) Parɵp 4. (v.)` se conserve como un único sentido multi-forma compatible con `C2.S1.E027`; y
  3. En `SALUDOS`, las filas de continuación fusionadas (`13:14`, `19:20`, `21:22`, `24:25`) se integren al sentido padre correspondiente sin descartar notas ni duplicar entradas.
- **R-002 (Normalización Namtrik UTF-8, confusables Unicode y saneamiento sintáctico)** — `normalizarNamtrik()` (`namtrik.ts`), `toSlug()` (`slug.ts`) y el extractor léxico DEBERÁN aplicar normalización Unicode `NFC`, mapear homóglifos de barred-O (`\u04e9` cirílico en `4 KAU USHAMERA!A56`, `\u04e8`, `\u00f8`, `\u00d8`, además de `o`/`O`/`ə`/`Ə`/`ɔ`/`Ɔ`) hacia `ɵ`/`Ɵ` en textos Namtrik, reemplazar `U+00A0` (NBSP) por espacio estándar, colapsar espacios dobles/extremos y sanear las anomalías de puntuación identificadas en Columna `A` (`1 YA!A536` `Pachaɵrɵp (v., V.2`, `1 YA!A666` `Pishimpachik (s., V.1 Kɵtrakshinap (s., V.2)`, `SALUDOS!A31`, `4 KAU USHAMERA!A50` y `6 NAMUI NUPIRƟ!A50` `Lektɵpantrik s.`). EL SISTEMA NO DEBERÁ aplicar `normalizarNamtrik()` sobre glosas ni explicaciones en español.
- **R-003 (Corrección del parser de abreviaturas y actualización gobernada del catálogo `0015`)** — EN `lexiconParser.ts`:
  1. EL SISTEMA DEBERÁ eliminar el colapso erróneo de `plaq.`, `plaqui.` y `plan.` hacia `plac.` y suprimir el recorte destructivo `[,s]+$` que amputaba letras `s` de códigos sin punto;
  2. EL SISTEMA DEBERÁ normalizar únicamente variantes tipográficas hacia códigos canónicos (`ns. → sn.`, `simb. → símb.`, `V1/V2/Var.1 → V. 1/V. 2`, `loc.interj./loc.Interj. → loc. interj.`, `loc.nom. → loc. nom.`, `v.pos./v.posic. → v. pos.`, `adj.cal. → cal.`, `Adj. → adj.`, `edu. → educ.`, y puntos finales faltantes en `s`, `v`, `m`, `gast`, `ren`, `neol`, `plac`, `plaq`), preservando intacta `etiquetaOriginal`;
  3. EL SISTEMA NO DEBERÁ reintroducir `mamíf.` en `abreviaturas_gramaticales` (respetando la migración `0015`, manteniendo `2 YATUL !A167` `Waara` mapeada al criterio vigente de `0015`);
  4. EL SISTEMA DEBERÁ incorporar al catálogo oficial (`data/lexicon/v1/abreviaturas.yaml` y migración `0019` en `abreviaturas_gramaticales`) únicamente las 5 etiquetas verificadas del `.xlsm`: `loc. adv.` (*Locución adverbial*), `entom.` (*Entomología*), `polit.` (*Política*), `gén.` (*Género*) y `s.c.` (*Sustantivo compuesto* — verificada contra `Sruk kalus` en `4 KAU USHAMERA!A66`); y
  5. Para `1 YA!A575` (`Kɵntsɵ (s., carácter)`), EL SISTEMA DEBERÁ extraer `categoriaGramatical = 's.'`, preservar `etiquetaOriginal = 's., carácter'` y NO registrar `carácter` como código en `abreviaturas_gramaticales`.
- **R-004 (Extracción ampliada de `nombreCientifico`, cobertura controlada en `C6`/`C1.S5`, preservación de sentidos ausentes e ingesta en borrador)** — CUANDO `parsearContenidoEspanol()` procese entradas de dominios biológicos primarios (`C2.S3`, `C2.S4`, `C2.S5`, `C4`, `C5`), EL SISTEMA DEBERÁ extraer y separar nombres científicos con autoridades botánicas/zoológicas, paréntesis anidados, taxones de rango único y menciones previas a texto explicativo. ADEMÁS, EL SISTEMA DEBERÁ permitir la extracción controlada (en modo no destructivo sobre la prosa de `espanolExplicacion`, uniendo múltiples taxones con `"; "`) de los nombres científicos reales presentes en nodos culturales específicos de `6 NAMUI NUPIRƟ` (`R61` `Piiksruk`, `R165` `Pishimpala`, `R168` `Pullantarɵ`, `R169` `Tuktarɵ`), `C1.S3.M5` (`R854` `Kuari ishik piship`) y `C1.S5` (`R885` `Impak`), manteniendo deshabilitada la heurística en el resto de subcampos no biológicos (evitando falsos positivos como `'Limpiar los mocos'` en `C1.S1.M19.1.E025` `Sɵlɵnnɵp`). Las 4 entradas de `5 TUSRMERA` sin clasificación taxonómica definitiva (`Mitsɵ` `R3`, `Parkuarɵ` `R86`, `Tsutsik tsik` `R94` y `Takal` `R140:R141`) DEBERÁN ingerirse en `estado = 'borrador'` con `observacionEditorial` explícita. ADEMÁS, los **52 sentidos truncados** del `.xlsm` (`C1.S5`: 31; `C1.S6` completo: 8; `SALUDOS`: 13) y las **4 omisiones puntuales** (`C2.S3.E014` `kamɵ`, `C2.S4.E017` `Kitsɵpura`, `C3.S1.E009` `Pɵlɵm kep`, `C4.S5.E038` `Kɵshɵmpɵtɵ kal pusrɵp`) DEBERÁN preservarse intactos en `lexico.yaml`, `taxonomia.yaml` y BD.
- **R-005 (Entregable de reporte de anomalías para el equipo lingüístico)** — COMO parte de la implementación de `Spec 019`, EL SISTEMA DEBERÁ generar el artefacto `specs/features/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots/reporte-anomalias-equipo-linguistico.md` en Markdown limpio, listando por hoja, fila y código/término: los 3 bloques truncados (52 sentidos), las 4 omisiones puntuales, el comentario `A174` (`Ɵl-lanɵp`: *"Explicar el uso del guion"*) y su desfase heredado en `A165`, los 4 paréntesis desbalanceados, los typos botánicos (`Vaccinuim corymbosum`, `Smallanthus pyramidali`, `Poa Annua`, `Prunus laurocerasus l.`, `Bocona frutescens`, `Isɵram` vs `Euphorbia peplus`), `Sauko` (`2 YATUL !A162`), `ns.` (`5 TUSRMERA!A76`), `Lektɵpantrik s.`, los 4 taxones pendientes y la nota editorial sobre `carácter` en `1 YA!A575`.

### Frente 2 — Importadores No Destructivos, Códigos Estables y Deduplicaciones Seguras (D4 + Salvaguarda 2)

- **R-006 (Preservación determinista de `codigo` estable y reconciliación in-place de `FormaNamtrik`)** — CUANDO `lexicon-extract.ts` regenere `data/lexicon/v1/lexico.yaml` con `--preserve-codes-from`, EL SISTEMA DEBERÁ emparejar cada entrada de `C1..C4` con su sentido previo por `(nodoCodigo, lemas normalizados / firma semántica)` conservando el `codigo` estable original (actualizando únicamente `posicion` para el nuevo ordenamiento) y asignar correlativos `max + 1` únicamente a las altas nuevas, de modo que ningún sentido existente con `MedioCultural` o ratificación desplace su código. EN `LexiconRepository.aplicarEnTransaccion()`, EL SISTEMA NO DEBERÁ ejecutar `tx.formaNamtrik.deleteMany()` al actualizar sentidos existentes; DEBERÁ reconciliar `FormaNamtrik` in-place por `orden` preservando `formas_namtrik.id` y todos los vínculos `medios_culturales.forma_id`. CUANDO un sentido reduzca su número de formas respecto a la BD, EL SISTEMA DEBERÁ detectar en `--dry-run` cualquier forma excedente con `medios_culturales.forma_id` vinculado y, en `--apply`, reasignar esos medios a la forma principal (`orden = 1`) dentro de la misma transacción antes de eliminar la forma excedente, impidiendo que `ON DELETE SET NULL` deje audios desvinculados.
- **R-007 (Protección no destructiva de descripciones, `nombreCientifico` y curaciones `audit_log`)** —
  1. `taxonomyPlan.ts` y `TaxonomyRepository.ts` NO DEBERÁN sobrescribir `espanolDescripcion` ni `namtrikDescripcion` con `null` cuando `taxonomia.yaml` no defina `glosa`, y se corregirá el valor YAML de `C1.S1.M8` en `taxonomia.yaml` (`"Preparaciones, acciones y estado de los alimentos"` entrecomillado conforme a YAML 1.2.2);
  2. `lexiconPlan.ts` y `LexiconRepository.ts` NO DEBERÁN sobrescribir `nombreCientifico` no nulo con `null`, DEBERÁN proteger sentidos en `estado = 'ratificado'` impidiendo mutaciones silenciosas (reportándolos en `--dry-run` y requiriendo bandera explícita tras gate cultural) y reportar en `--dry-run` los sentidos con `ultimoEditorId !== null`; y
  3. El corpus reconciliado en Dev DEBERÁ recuperar las separaciones curadas de `nombre_cientifico` y limpieza de glosas realizadas por editores entre el `2026-11-05` y el `2026-11-29` (registradas en `audit_log`, sobrescritas el `2026-12-03`), eliminando el falso positivo `'Limpiar los mocos'` en `C1.S1.M19.1.E025` (`Sɵlɵnnɵp`).
- **R-008 (Salvaguarda obligatoria de consolidación idempotente en deduplicaciones `C3` y `C4.S6`)** — EL SISTEMA DEBERÁ proveer un paso idempotente con soporte `--dry-run` y `--apply` (ejecutable de forma idéntica en Dev y en Neon) para consolidar los 2 pares duplicados (`C3.E009` *Trapatrɵp* → sobreviviente `C3.E005` *Tra patrɵp*, y `C4.S6.E005` → sobreviviente `C4.S6.E012` *Tɵnkɵrɵ / Patrɵp kushi*). En `--dry-run` reportará el estado de ambos pares y cualquier `MedioCultural`, `EquivalenciaBilingue` o `estado = 'ratificado'`/`ratificadoPorId`/`ratificadoAt` vinculado al registro a retirar; en `--apply` transferirá atómicamente todas las FKs (evitando colisiones `uq_equivalencias_sentido_termino_tipo`) y metadatos de ratificación al sobreviviente dentro de una transacción, marcará `deleted_at = now()` en el retirado y registrará `LEXICON_DEDUPLICATE` en `audit_log`. Si el registro a retirar ya está ausente o con `deleted_at IS NOT NULL`, el paso completará como `no-op` sin error.
- **R-009 (Saneamiento de `equivalencias-bilingues.yaml` y sincronización en lote)** — EN `data/lexicon/v1/equivalencias-bilingues.yaml`, EL SISTEMA DEBERÁ corregir o retirar las entradas desalineadas `C1.S3.E013` y `C6.S5.E028` (impidiendo que `"Ú"` / `"flor"` quede vinculado erróneamente a `C6.S5.E028` `Piurmera` *Cascadas, chorreras.* al ingerir `C6`). EN `equivalenciasBilingues.ts`, EL SISTEMA DEBERÁ validar `sentidoLema` contra los lemas reales del sentido destino antes de aplicar entradas curadas y ejecutar los upserts por lotes en transacción.

### Frente 3 — Migración `0019`, Retiro del 7.º Slot y Extensibilidad a `N` Campos (D3, D5 + Salvaguarda 1)

- **R-010 (Migración `0019` desacoplada e idempotente sin colisión `UNIQUE` y retiro automático de slots obsoletos)** — LA migración SQL idempotente `0019` DEBERÁ ejecutarse en una sola transacción sin depender de que `C5` ni `C6` existan todavía (garantizando compatibilidad con Dev, Neon y BD vacías de `test:integration`) y sin producir errores de unicidad en `clave` ni colisiones en `posicion`:
  1. Retirar definitivamente los slots pendientes sobrantes (`sro-wammera` y `namui-nu-isuik`), preservando intactas las filas históricas de `audit_log`;
  2. Renombrar los `home_slots` legados mediante claves temporales seguras dentro de la transacción (`kaumpu-ushamera` de `C3` → `tra-tul` en `posicion = 3`, `tusrmera` de `C4` → `kau-ushamera` en `posicion = 4`, y ajustar `namui-nu-piro` si existe sin campo a `posicion = 6`) dejando libre la clave `tusrmera` y `posicion = 5` para `C5`;
  3. Retirar el constraint legado redundante `campos_estado_check` (`DROP CONSTRAINT IF EXISTS`) manteniendo intacto `campos_semanticos_estado_check`; e
  4. Insertar las 5 abreviaturas verificadas (`R-003`) con `ON CONFLICT ("codigo") DO NOTHING` sincronizadas con `data/lexicon/v1/abreviaturas.yaml` y `prisma/seed.ts`.
  La creación de `C5`, `C6` y el alta/vinculación de sus 2 `home_slots` (`tusrmera` en `posicion = 5` y `namui-nu-piro` en `posicion = 6`) corresponderán exclusivamente a `taxonomy:import --apply`. ADEMÁS, `taxonomySchema.ts` DEBERÁ sustituir `.length(7)` por `.min(1)` con validación de unicidad de `clave` y `campo`, y `TaxonomyRepository.aplicar()` DEBERÁ eliminar los `home_slots` cuya `clave` ya no exista en `home-slots.yaml`, registrándolo en `AuditLog`.
- **R-011 (Integración taxonómica `C5`–`C6`, contratos canónicos y API pública)** —
  1. `data/taxonomy/v1/taxonomia.yaml`, `data/taxonomy/v1/home-slots.yaml` y `specs/steering/glossary.md` DEBERÁN incorporar `C5` (`Tusrmera` — *Las plantas*, 0 subcampos) y `C6` (`Namui nu pirɵ` — *Nuestro territorio*, 9 subcampos `C6.S1..C6.S9`), manteniendo los nombres canónicos vigentes (`Ya`, `Ya tul`, `Tra tul`, `Kau ushamera`, `Tusrmera`, `Namui nu pirɵ`) y dejando `home-slots.yaml` con exactamente 6 botones vinculados 1:1 a `C1..C6`.
  2. `CampoSemanticoRepository.findHomeSlots()` DEBERÁ filtrar y retornar únicamente los `HomeSlot` cuyo `campo` esté activo (`deletedAt: null`), vinculado (`campo !== null`) y respete `PUBLIC_ONLY_RATIFIED`, garantizando que el público nunca vea slots vacíos aunque un admin desvincule alguno.
  3. `CampoSemanticoRepository.findSummary()` DEBERÁ exponer `_count.sentidosUbicacion` (filtrado por `sentido: { deletedAt: null }` y `estado: 'ratificado'` si `PUBLIC_ONLY_RATIFIED = true`) junto a `_count.subcampos`.

### Frente 4 — Íconos SVG Culturales, Constelación de 6 Nodos y UI Dinámica (D2, D5)

- **R-012 (Rediseño cultural SVG de `flora` `C5` y `territory` `C6`, alineado a W3C SVG-AAM 1.0)** — EN `SemanticFieldIcon.tsx`, `SemanticFieldIcon.test.tsx` e `index.css`, EL SISTEMA DEBERÁ reemplazar los placeholders `flora` y `territory` por SVG fundamentados en el corpus real y coherentes con `house`, `garden`, `mountain-farm` y `wildlife` (`viewBox="0 0 24 24"`, `preserveAspectRatio="xMidYMid meet"`, `currentColor`, trazos `strokeWidth="1.75"` / secundarios `1.45–1.55`, capas duotono `fill="currentColor"` con `fillOpacity="0.22–0.38"`), y alinear todos los `<svg>` decorativos de `SemanticFieldIcon` y sus pruebas en `SemanticFieldIcon.test.tsx` al estándar **W3C SVG-AAM 1.0** (`aria-hidden="true"` + `focusable="false"`, retirando el atributo redundante `role="img"`):
  1. **`flora` (`C5` *Tusrmera*)**: Roseta de Frailejón de páramo (`Muin tusr` / `Espeletia`) con inflorescencia apical + fronda de helecho arbóreo (`Pinpur`), sin surcos agrícolas;
  2. **`territory` (`C6` *Namui nu pirɵ*)**: Cordillera (`Tun`) coronando las dos lagunas gemelas sagradas (`Pientamu` masculina y `Ñimpisu` femenina) con cauce fluvial (`Pikap`/`Pimay`) sobre estratos del suelo (`Pirɵ`);
  3. Sus micro-animaciones CSS (`.misak-svg-rosette`, `.misak-svg-bloom`, `.misak-svg-frond`, `.misak-svg-lagoon-m`, `.misak-svg-lagoon-f`, `.misak-svg-stream`) usarán `transform-box: fill-box` y solo se activarán bajo `@media (prefers-reduced-motion: no-preference)` (Constitución `C3.1`), pausándose con `animated={false}` y `[data-hero-paused='true']`.
- **R-013 (Constelación de 6 nodos extensible a `N`, habilitación de `C5` en `/campos` y Admin dinámico)** —
  1. `semanticFields.ts` DEBERÁ eliminar `SLUG_TO_CONFIG_ID` (resolviendo colisión de `tusrmera`), retirar de `SEMANTIC_FIELDS` las entradas sin contenido real (`namui-nu-isuik`, `sro-wammera`) y alinear los 6 campos activos (`ya`, `ya-tul`, `tra-tul`, `kau-ushamera`, `tusrmera`, `namui-nu-piro`);
  2. `SemanticFieldsLayer.tsx` DEBERÁ eliminar el fallback estático de 7 nodos y recalibrar sus 3 perfiles (`standard`, `portrait-compact`, `landscape-compact`) para **6 nodos** visualmente balanceados con separación suficiente para tap targets `≥ 48×48px` (Constitución `C3.2`, WCAG 2.2 SC 2.5.8/2.5.5) y un resolvedor geométrico paramétrico de respaldo si el backend entrega `N > 6` campos en el futuro;
  3. `CamposIndex.tsx` DEBERÁ considerar disponible un campo cuando `_count.subcampos > 0 || (_count.sentidosUbicacion ?? 0) > 0` (habilitando `C5` *Tusrmera* con sus 143 términos directos) y mostrar el conteo de términos cuando `subcampos === 0`; y
  4. `HomeSlotsManager.tsx` y `AdminPortadaPage.tsx` DEBERÁN sustituir textos fijos `"Los 7 campos destacados..."` por textos dinámicos basados en el conteo real de slots configurados.

### Frente 5 — Reconciliación Segura Dev → Neon (+ Cloudflare R2) y Verificación (D4)

- **R-014 (Guarda directa Neon, protocolo pre-ingesta en staging/producción y regresión cero)** —
  1. `prisma.config.ts` DEBERÁ resolver `process.env.NEON_DIRECT_DATABASE_URL ?? process.env.DATABASE_URL` y los CLIs de importación (`taxonomy-import.ts`, `lexicon-import.ts`, `equivalencias-sync.ts`) DEBERÁN rechazar fail-closed URLs con `-pooler.` de Neon para proteger transacciones interactivas y advisory locks;
  2. Antes de cualquier `--apply` en Neon, el flujo operativo DEBERÁ exigir respaldo previo (`pg_dump -Fc` o workflow `backup-db.yml`) + inspección read-only de ediciones humanas, ratificaciones y medios R2 existentes en Neon;
  3. Tras aplicar `migrate deploy` + `--dry-run` + `--apply` en Dev y en Neon, el sistema DEBERÁ verificar integridad referencial de todos los `MedioCultural`, `TaxonomiaMedio`, `HeroSlide`, respuestas `302` hacia Cloudflare R2 y mantener en verde `pnpm run ci`, `pnpm build:backend`, `pnpm build:web` y todas las suites (`≥ 620` tests backend, `≥ 734` tests web y `5` suites de integración PG).

---

## Criterios de aceptación (Gherkin)

### R-001 (Lectura OOXML y fusiones verticales)

```gherkin
Escenario: Resolución de fusiones verticales en 5 TUSRMERA y 2 YATUL sin pérdida ni filas huérfanas
  Dado el libro Diccionario-25_11_2026.xlsm leído en modo solo-lectura sin ejecutar macros VBA
  Cuando lexicon-extract procesa la fila fusionada A140:A141 de "5 TUSRMERA" (Takal) y A32:A35 de "2 YATUL " (Cosechar 1..4)
  Entonces Takal se extrae como un único sentido con su contexto Namtrik de R140 y su texto castellano de R141
  Y Cosechar 1..4 se consolida como un único sentido multi-forma compatible con C2.S1.E027
```

### R-002 (Normalización Namtrik UTF-8 / confusables Unicode)

```gherkin
Escenario: Normalización de confusable cirílico U+04E9, NBSP y paréntesis desbalanceados
  Dado el texto "Anak map tsөnai (s.)" con ө cirílico (U+04E9) en "4 KAU USHAMERA!A56" y celdas con U+00A0
  Cuando el normalizador y lexiconParser procesan la entrada
  Entonces el lema resultante contiene únicamente ɵ latino (U+0275): "Anak map tsɵnai"
  Y las glosas en español mantienen su ortografía original sin sustituir "o" por "ɵ"
```

### R-003 (Parser de abreviaturas y catálogo 0015 + 5 verificadas)

```gherkin
Escenario: Preservación de préstamos quechuas/nahuatl, exclusión de mamíf. y tratamiento de carácter
  Dado el lema "Atuall (s., plaq.)" y la entrada "Kɵntsɵ (s., carácter)" en 1 YA!A575
  Cuando lexiconParser analiza ambas formas
  Entonces "plaq." permanece en rasgosGramaticales sin colapsarse a "plac."
  Y "Kɵntsɵ" recibe categoriaGramatical "s." con etiquetaOriginal "s., carácter" sin crear "carácter" en abreviaturas_gramaticales
  Y "abreviaturas_gramaticales" incorpora "loc. adv.", "entom.", "polit.", "gén." y "s.c." sin reintroducir "mamíf."
```

### R-004, R-005 (Extracción botánica, preservación de truncados y reporte lingüístico)

```gherkin
Escenario: Preservación de los 52 sentidos truncados y 4 omisiones, extracción controlada en C6/C1.S5 y reporte de anomalías
  Dado que "1 YA" omite 31 sentidos de C1.S5 y 8 de C1.S6, "SALUDOS" omite 13 diálogos de C1.S1.M21, y existen menciones botánicas en 6 NAMUI (R61, R165, R168, R169), C1.S3.M5 (R854) y C1.S5 (R885)
  Cuando se regenera lexico.yaml con preservación y se genera reporte-anomalias-equipo-linguistico.md
  Entonces los 52 sentidos truncados y los 4 sentidos omitidos puntualmente permanecen íntegros en YAML y BD
  Y los taxones reales de 6 NAMUI (R61, R165, R168, R169), C1.S3.M5 (R854) y C1.S5 (R885) se indexan en nombreCientifico sin alterar su prosa explicativa
  Y C1.S1.M19.1.E025 (Sɵlɵnnɵp) no recibe "Limpiar los mocos" en nombreCientifico
  Y los 4 taxones pendientes de 5 TUSRMERA quedan en estado "borrador" con observacionEditorial
  Y el reporte Markdown lista todas las anomalías con hoja, fila y término
```

### R-006 (Códigos estables y reconciliación in-place de FormaNamtrik)

```gherkin
Escenario: Reordenamiento en C4 y C2.S3 preserva códigos y protección de forma_id al reducir formas
  Dado un sentido en BD con codigo "C2.S3.E015" (Kiel) y una imagen vinculada, más un sentido que reduce sus formas de 2 a 1 teniendo un audio en la forma excedente
  Cuando se extrae el nuevo .xlsm con --preserve-codes-from y se ejecuta lexicon:import --dry-run y --apply
  Entonces "Kiel" conserva su codigo "C2.S3.E015" aunque su posicion cambie en C2.S3
  Y las formas existentes conservan su id sin ejecutar deleteMany destructivo
  Y --dry-run alerta la forma excedente con medios vinculados y --apply reasigna ese MedioCultural.forma_id a la forma principal (orden = 1) antes de eliminar la forma excedente
  Y los 49 medios_culturales activos conservan sus vínculos exactos a sentido_id y forma_id
```

### R-007 (Protección no destructiva y recuperación de curaciones audit_log)

```gherkin
Escenario: Importación no sobrescribe descripciones, nombreCientifico ni sentidos ratificados
  Dado un sentido ratificado en BD (C4.S6.E001) y un nodo con espanolDescripcion poblada
  Cuando se ejecuta taxonomy:import sin glosa o lexicon:import con cambios no ratificados
  Entonces taxonomy:import no blanquea espanolDescripcion con null
  Y lexicon:import protege los sentidos en estado "ratificado" y conserva curaciones válidas de nombre_cientifico
```

### R-008 (Salvaguarda obligatoria en deduplicaciones C3 y C4.S6)

```gherkin
Escenario: Reasignación atómica de FKs y ratificaciones antes de retirar duplicados en C3 y C4.S6
  Dado que C3.E009 o C4.S6.E005 pudieran tener MedioCultural, EquivalenciaBilingue o estado ratificado en Dev o Neon
  Cuando se ejecuta la consolidación hacia C3.E005 (Tra patrɵp) y C4.S6.E012 (Tɵnkɵrɵ / Patrɵp kushi)
  Entonces todas las FKs y metadatos de ratificación del registro retirado se transfieren al sobreviviente en la misma transacción
  Y el registro retirado recibe deleted_at sin dejar medios ni equivalencias huérfanas, registrando evidencia en audit_log
```

### R-009 (Saneamiento de equivalencias bilingües)

```gherkin
Escenario: Validación de sentidoLema impide colisión semántica en C6.S5.E028
  Dado el manifiesto equivalencias-bilingues.yaml actualizado y la inserción de C6.S5.E028 (Piurmera, "Cascadas, chorreras.")
  Cuando se ejecuta equivalencias:sync
  Entonces "flor" no se vincula con C6.S5.E028 (Piurmera) y C1.S3.E013 queda saneado
  Y el proceso ejecuta upserts por lotes en transacción sin errores
```

### R-010, R-011 (Migración 0019 sin colisión UNIQUE, 6 slots y C5/C6 en API)

```gherkin
Escenario: Migración 0019 desacoplada renombra claves legadas y retira el 7.º slot sin colisión UNIQUE ni fallos en BD vacía
  Dado una BD con home_slots legados (Dev, Neon o BD vacía de test:integration sin C5 ni C6)
  Cuando prisma migrate deploy ejecuta la migración 0019
  Entonces retira "sro-wammera" y "namui-nu-isuik", renombra sin colisión de clave ni posicion "kaumpu-ushamera" a "tra-tul" y "tusrmera" a "kau-ushamera", inserta las 5 abreviaturas con ON CONFLICT DO NOTHING y no requiere que existan C5 ni C6
  Y cuando posteriormente taxonomy:import --apply crea C5 y C6 y sincroniza home-slots.yaml
  Entonces home_slots queda con exactamente 6 filas activas vinculadas 1:1 a C1..C6 (ya, ya-tul, tra-tul, kau-ushamera, tusrmera, namui-nu-piro)
  Y GET /api/dictionary/home-slots devuelve solo slots con campo activo vinculado
  Y GET /api/dictionary/semantic-fields?view=summary incluye _count.sentidosUbicacion para C5 (143)
```

### R-012 (Íconos SVG culturales de C5 y C6)

```gherkin
Escenario: Renderizado accesible (SVG-AAM 1.0) y temático de los nuevos íconos SVG flora y territory
  Dado el componente SemanticFieldIcon con iconKey "flora" o "territory"
  Cuando se renderiza en la UI pública o en SemanticFieldIcon.test.tsx
  Entonces el SVG usa viewBox="0 0 24 24", stroke="currentColor", capas duotono fill="currentColor", aria-hidden="true" y focusable="false" sin atributo redundante role="img"
  Y sus clases .misak-svg-* respetan prefers-reduced-motion y el atributo animated={false}
```

### R-013 (Constelación de 6 nodos, /campos habilitado para C5 y Admin dinámico)

```gherkin
Escenario: Navegación pública y panel admin adaptados a 6 campos reales extensibles a N
  Dado un usuario visitante en el Hero público y en /campos, y un administrador en /admin/portada
  Cuando cargan los 6 campos reales (incluyendo C5 Tusrmera con 0 subcampos y 143 términos)
  Entonces SemanticFieldsLayer renderiza 6 botones con área táctil >= 48x48px sin superposiciones en desktop y móvil
  Y CamposIndex muestra Tusrmera como disponible y navegable hacia /campos/tusrmera con conteo de términos
  Y HomeSlotsManager muestra el conteo dinámico de slots sin textos fijos de "7 campos"
```

### R-014 (Guarda Neon directa, flujo Dev → Neon y cero regresiones)

```gherkin
Escenario: Bloqueo fail-closed contra URL pooler y verificación de medios R2 en Neon
  Dado un intento de ejecutar taxonomy:import o lexicon:import usando una URL de Neon con "-pooler."
  Cuando inicia el CLI de importación
  Entonces el proceso aborta fail-closed antes de abrir transacción solicitando NEON_DIRECT_DATABASE_URL
  Y tras completar la secuencia respaldo + dry-run + apply en Dev y Neon las suites de backend, web e integración PG pasan al 100 %
```

---

## Fuera de alcance

- Incorporación de los campos futuros `Namui Nu Isuik` (*Cosmovisión*) y `Srɵ Wammera` (*Neologismos*), que permanecen sin corpus lingüístico aprobado.
- Ejecución, extracción o migración de macros VBA (`vbaProject.bin`) contenidas en el `.xlsm`.
- Carga o producción de nuevos audios o imágenes culturales hacia Cloudflare R2 (solo se preservan y verifican los ya existentes).
- Escrituras directas en la base de datos Neon de producción/staging sin respaldo previo `pg_dump` ni aprobación explícita de esta especificación y su `plan.md`.

---

## Trazabilidad

| Requisito | Archivos | Tests |
| --------- | -------- | ----- |
| R-001     | `apps/backend-service/src/application/lexicon/ooxmlWorkbookReader.ts`, `apps/backend-service/scripts/lexicon-extract.ts`, `apps/backend-service/src/application/lexicon/lexiconParser.ts` | `apps/backend-service/src/application/lexicon/ooxmlWorkbookReader.test.ts`, `apps/backend-service/src/application/lexicon/lexiconParser.test.ts` |
| R-002     | `apps/backend-service/src/shared/utils/namtrik.ts`, `apps/backend-service/src/shared/utils/slug.ts`, `apps/backend-service/src/application/lexicon/ooxmlWorkbookReader.ts`, `apps/backend-service/src/application/lexicon/lexiconParser.ts` | `apps/backend-service/src/shared/utils/namtrik.test.ts`, `apps/backend-service/src/shared/utils/slug.test.ts`, `apps/backend-service/src/application/lexicon/lexiconParser.test.ts`, `apps/backend-service/src/application/lexicon/ooxmlWorkbookReader.test.ts` |
| R-003     | `apps/backend-service/src/application/lexicon/lexiconParser.ts`, `apps/backend-service/prisma/migrations/0019_home_slots_canonicos_y_abreviaturas/migration.sql`, `data/lexicon/v1/abreviaturas.yaml`, `apps/backend-service/prisma/seed.ts` | `apps/backend-service/src/application/lexicon/lexiconParser.test.ts`, `apps/backend-service/src/infrastructure/repositories/TaxonomyRepository.integration.test.ts` |
| R-004     | `apps/backend-service/src/application/lexicon/lexiconParser.ts`, `apps/backend-service/src/application/lexicon/lexiconCodePreserver.ts`, `data/lexicon/v1/lexico.yaml` | `apps/backend-service/src/application/lexicon/lexiconParser.test.ts`, `apps/backend-service/src/application/lexicon/lexiconCodePreserver.test.ts`, validación cruzada Zod de los 5 YAML canónicos |
| R-005     | `specs/features/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots/reporte-anomalias-equipo-linguistico.md` | Verificado determinísticamente contra `Diccionario-25_11_2026.xlsm` y `data/lexicon/v1/lexico.yaml` |
| R-006     | `apps/backend-service/src/application/lexicon/lexiconCodePreserver.ts`, `apps/backend-service/scripts/lexicon-extract.ts`, `apps/backend-service/src/application/lexicon/lexiconPlan.ts`, `apps/backend-service/src/application/lexicon/lexiconImport.ts`, `apps/backend-service/src/infrastructure/repositories/LexiconRepository.ts`, `apps/backend-service/scripts/lexicon-import.ts`, `specs/adr/0014-ingesta-no-destructiva-codigos-estables-y-home-slots-dinamicos.md` | `apps/backend-service/src/application/lexicon/lexiconCodePreserver.test.ts`, `apps/backend-service/src/application/lexicon/lexiconPlan.test.ts`, `apps/backend-service/src/infrastructure/repositories/LexiconRepository.test.ts`, `apps/backend-service/src/infrastructure/repositories/TaxonomyRepository.integration.test.ts` |
| R-007     | `apps/backend-service/src/application/taxonomy/taxonomyPlan.ts`, `apps/backend-service/src/infrastructure/repositories/TaxonomyRepository.ts`, `apps/backend-service/src/application/lexicon/lexiconPlan.ts`, `apps/backend-service/src/infrastructure/repositories/LexiconRepository.ts`, `data/taxonomy/v1/taxonomia.yaml`, `data/lexicon/v1/lexico.yaml`, `specs/adr/0014-ingesta-no-destructiva-codigos-estables-y-home-slots-dinamicos.md` | `apps/backend-service/src/application/taxonomy/taxonomyPlan.test.ts`, `apps/backend-service/src/application/lexicon/lexiconPlan.test.ts`, `apps/backend-service/src/infrastructure/repositories/LexiconRepository.test.ts`, `apps/backend-service/src/infrastructure/repositories/TaxonomyRepository.integration.test.ts` |
| R-008     | `apps/backend-service/src/application/lexicon/lexiconConsolidation.ts`, `apps/backend-service/scripts/lexicon-consolidate.ts`, `apps/backend-service/package.json`, `specs/adr/0014-ingesta-no-destructiva-codigos-estables-y-home-slots-dinamicos.md` | `apps/backend-service/src/application/lexicon/lexiconConsolidation.test.ts`, `apps/backend-service/src/infrastructure/repositories/TaxonomyRepository.integration.test.ts` |
| R-009     | `data/lexicon/v1/equivalencias-bilingues.yaml`, `apps/backend-service/src/application/lexicon/equivalenciasBilingues.ts`, `apps/backend-service/scripts/equivalencias-sync.ts` | `apps/backend-service/src/application/lexicon/equivalenciasBilingues.test.ts` |
| R-010     | `apps/backend-service/prisma/migrations/0019_home_slots_canonicos_y_abreviaturas/migration.sql`, `apps/backend-service/prisma/seed.ts`, `apps/backend-service/src/application/taxonomy/taxonomySchema.ts`, `apps/backend-service/src/application/taxonomy/taxonomyPlan.ts`, `apps/backend-service/src/application/taxonomy/taxonomyImport.ts`, `apps/backend-service/src/infrastructure/repositories/TaxonomyRepository.ts`, `apps/backend-service/scripts/taxonomy-import.ts`, `specs/adr/0014-ingesta-no-destructiva-codigos-estables-y-home-slots-dinamicos.md` | `apps/backend-service/src/application/taxonomy/taxonomyPlan.test.ts`, `apps/backend-service/src/infrastructure/repositories/TaxonomyRepository.integration.test.ts` |
| R-011     | `data/taxonomy/v1/taxonomia.yaml`, `data/taxonomy/v1/home-slots.yaml`, `specs/steering/glossary.md`, `apps/backend-service/src/infrastructure/repositories/CampoSemanticoRepository.ts`, `apps/backend-service/src/api/dictionary/controllers/DictionaryController.ts` | `apps/backend-service/src/infrastructure/repositories/CampoSemanticoRepository.test.ts`, validación Zod `taxonomiaSchema` + `botonesHomeSchema` + `construirPlan` |
| R-012     | `apps/web-client/src/components/features/semantic-fields/SemanticFieldIcon.tsx`, `apps/web-client/src/index.css` | `apps/web-client/src/components/features/semantic-fields/SemanticFieldIcon.test.tsx` |
| R-013     | `apps/web-client/src/constants/semanticFields.ts`, `apps/web-client/src/components/features/semantic-fields/SemanticFieldsLayer.tsx`, `apps/web-client/src/components/features/semantic-fields/SemanticFieldButton.tsx`, `apps/web-client/src/services/dictionaryApi.ts`, `apps/web-client/src/pages/CamposIndex.tsx`, `apps/web-client/src/components/admin/portada/HomeSlotsManager.tsx`, `apps/web-client/src/pages/admin/AdminPortadaPage.tsx`, `apps/web-client/src/hooks/useDictionary.ts`, `apps/web-client/src/test/apiFixtures.ts` | `apps/web-client/src/components/features/semantic-fields/SemanticFieldsLayer.test.tsx`, `apps/web-client/src/pages/CamposIndex.test.tsx`, `apps/web-client/src/pages/CampoPage.test.tsx`, `apps/web-client/src/pages/admin/AdminPortadaPage.test.tsx` |
| R-014     | `apps/backend-service/prisma.config.ts`, `apps/backend-service/src/shared/config/directDatabaseGuard.ts`, `apps/backend-service/src/infrastructure/repositories/LexiconRepository.ts` (precarga bulk y `LEXICON_IMPORT_TX_TIMEOUT_MS`), `apps/backend-service/src/application/lexicon/equivalenciasBilingues.ts`, `apps/backend-service/scripts/{taxonomy-import,lexicon-import,lexicon-consolidate,equivalencias-sync}.ts` *(ejecución controlada Dev `T-017` y Neon `T-018` Pasos 1–5a)* | `apps/backend-service/src/shared/config/directDatabaseGuard.test.ts`, `apps/backend-service/src/infrastructure/repositories/LexiconRepository.test.ts`, `86/86` suites backend (`650` tests), `104/104` suites web (`737` tests), `5/5` suites integración PG 18 (`32` tests) |
