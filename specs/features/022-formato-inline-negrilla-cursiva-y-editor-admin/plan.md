---
spec: 022-formato-inline-negrilla-cursiva-y-editor-admin
version: 0.1.0
status: done
created: 2026-12-13
updated: 2026-12-13
---

# Plan Técnico — 022 Formato Inline Negrilla/Cursiva, `.xlsm` y Editor `/admin`

> [!NOTE]
> Este plan técnico acompaña a [`spec.md`](./spec.md) (`status: done`), complementando [`ADR-0016`](../../adr/0016-tipografia-andika-y-espiral-cosmovision-misak.md) y [`ADR-0008`](../../adr/0008-matriz-equivalencias-y-busqueda-hibrida-pgvector-rrf.md) sin introducir nuevas dependencias ni migraciones SQL.

---

## Diseño

### Frente 1 — Motor de formato inline (`namtrikInlineTokenizer.ts` + `NamtrikInlineText.tsx`) y cobertura de las `12` vistas públicas (`R-001`, `R-002`)

1. **Tokenizador dual seguro (`apps/web-client/src/utils/namtrikInlineTokenizer.ts`):**
   - Evolucionar `NamtrikInlineSegment` añadiendo los atributos booleanos `bold: boolean` e `italic: boolean` junto a `kind: 'plain' | 'namtrik' | 'italic'` y `isNamtrik: boolean`.
   - Incorporar el parámetro `language: 'spanish' | 'namtrik' = 'spanish'` en `tokenizeNamtrikInline(text, language)`:
     - **Precedencia de marcado explícito (ambos modos):** `**_texto_**` o `_**texto**_` → `{ bold: true, italic: true }`; `**texto**` → `{ bold: true, italic: false }`; `_texto_` → `{ bold: false, italic: true }`, admitiendo anidamiento `_..._` dentro de `**...**` sin generar HTML ni invocar `dangerouslySetInnerHTML`.
     - **Protección léxica:** conservar intactos `snake_case`, operadores aislados (`2 * 3`), guiones bajos vacíos (`__`) y delimitadores sin cierre.
     - **Diferenciación por idioma:** en `'namtrik'` evalúa **exclusivamente** marcado explícito (`isNamtrik: false`, evitando etiquetas `<i lang="gum">` redundantes dentro de contenedores que ya declaran `lang="gum"`); en `'spanish'` aplica sobre los segmentos de texto o internos de `**...**` / `_..._` la detección automática `[ɵƟ]` y la lista puente `C1`–`C6` (`Guambía` y préstamos andinos excluidos).
   - Exportar `stripInlineFormatting(text: string): string` reutilizando el mismo tokenizador en modo `'namtrik'` para concatenar `segment.text` y retirar exclusivamente delimitadores válidos (`**`, `_`, `**_`, `_**`).
   - Exportar `escapeRegExp(value: string): string` para su reutilización directa sin archivo auxiliar adicional.

2. **Componente `<NamtrikInlineText />` (`apps/web-client/src/components/ui/NamtrikInlineText.tsx`):**
   - Aceptar `language?: 'spanish' | 'namtrik'` (por defecto `'spanish'`).
   - Mapear cada segmento a JSX declarativo:
     - `isNamtrik && bold`: `<strong className="font-bold"><i lang="gum" className="font-namtrik italic">{segment.text}</i></strong>`
     - `isNamtrik`: `<i lang="gum" className="font-namtrik italic">{segment.text}</i>`
     - `bold && italic`: `<strong className="font-bold"><i className="italic">{segment.text}</i></strong>`
     - `bold`: `<strong className="font-bold">{segment.text}</strong>`
     - `italic`: `<i className="italic">{segment.text}</i>`
     - plano: `<Fragment>{segment.text}</Fragment>`
   - **Presupuesto tipográfico (`0 B` extra):** se usa estrictamente `font-bold` (`700`) e `italic` porque `Andika` (`latin` + `latin-ext`) está autoalojada exactamente en `400`, `400-italic`, `700` y `700-italic` (`font-synthesis: none`), y `Noto Sans` cubre `400/700` normal e itálica.

3. **Auditoría completa de las `12` vistas públicas y auxiliares (`R-002`):**

| Vista / Módulo | Campos castellano (`language="spanish"`) | Campos Namtrik (`language="namtrik"`) | Limpieza `stripInlineFormatting` | Estado |
| -------------- | ---------------------------------------- | -------------------------------------- | -------------------------------- | ------ |
| `TermRow.tsx` | `spanishText`, `descriptionSpanish`, `respuestaEspanolGlosa`, `respuestaEspanolExplicacion` (ya activo) | `descriptionMisak`, `exampleMisak`, `respuestaNamtrikContexto` | `aria-label` y `alt` de medios; `AudioPlayButton.lema` | Ajustar |
| `SearchBox.tsx` | `cleanGlosa`, `extractoCoincidencia` (ya activo) | No aplica (`namtrikTermino` es lema sin formato) | No requiere (usa `namtrikTermino` / `breadcrumb`) | Sin cambio de render (`escapeRegExp`) |
| `FieldHero.tsx` | `description` (ya activo) | `descriptionMisak` | `portada.altText` en `aria-label` | Ajustar |
| `SubfieldCard.tsx` | `subfield.description` (ya activo) | `subfield.descriptionMisak` | No requiere | Ajustar |
| `MicrofieldCard.tsx` | `microfield.description` (ya activo) | `microfield.descriptionMisak` | No requiere | Ajustar |
| `MicrofieldSubnivel.tsx` | `microfield.description` (ya activo) | `microfield.descriptionMisak` | No requiere | Ajustar |
| `CamposIndex.tsx` | `descriptionText` cuando `espanolDescripcion` (ya activo) | `descriptionText` cuando `namtrikDescripcion` | No requiere | Ajustar |
| `CulturalMediaLightbox.tsx` | `activeMedia.descripcionEspanol` (ya activo) | `activeMedia.descripcionNamtrik` | `aria-label` del diálogo (`activeMedia.alt`) y `AudioPlayButton.lema` | Ajustar |
| `CulturalResourceRegistry.tsx` | `item.descripcionEspanol` en visor genérico | No aplica | `toLightboxMediaItem` (`alt` / `fallbackTitle`) | Ajustar |
| `mediaUrl.ts` | No aplica | No aplica | `publicVisualMediaToLightboxItem` (`alt`) | Ajustar |
| `InfoSection.tsx` | `TEXTS.INFO.CONTENT` (ya activo) | No aplica | No aplica | Hereda automático |
| `SymbolFlipCard.tsx` | `item.details.{intro,items,outro}` (ya activo) | No aplica | No aplica | Hereda automático |
| `CreditsSection.tsx` | `ORGANIZATION`, `AUTHORITIES.*` (ya activo) | No aplica | No aplica | Hereda automático |
| `SemanticFieldModal.tsx` | `field.shortDescription` (ya activo) | No aplica | No aplica | Hereda automático |

---

### Frente 2 — Micro-barra editorial reutilizable en `/admin` (`CampoNamtrik.tsx` + `inlineFormatEditor.ts`, `R-003`, `R-004`)

1. **Motor puro de edición `apps/web-client/src/utils/inlineFormatEditor.ts`:**
   - Función pura `applyInlineFormat(value, selectionStart, selectionEnd, action)` que retorna `{ nextValue, nextSelectionStart, nextSelectionEnd }` (normalizado a NFC en `CampoNamtrik`).
   - **Con selección (`start < end`):** recorta espacios periféricos (típicos de selección por doble toque en teclado táctil Android/iOS), detecta si la selección ya está envuelta (por dentro o por fuera) en `**`, `_` o `**_`, y alterna (*toggle* on/off) manteniendo la forma canónica `**_texto_**` al combinar negrita + cursiva.
   - **Sin selección (`start === end`):** si el cursor está exactamente en el centro de un par vacío (`**|*`, `_|_`, `**_|_**`), retira ese par; en caso contrario, inserta `****`, `__` o `**__**` dejando el cursor centrado en el interior para escritura inmediata en móvil.

2. **Evolución de `apps/web-client/src/components/admin/CampoNamtrik.tsx`:**
   - Añadir props opcionales `language?: 'namtrik' | 'spanish'` (default `'namtrik'`) y `formatting?: 'none' | 'italic' | 'full'` (default `'none'`).
   - Adaptar cabecera e input:
     - `lang={language === 'namtrik' ? 'gum' : 'es'}` y etiqueta de metadato acorde (`lang="gum" (NFC)` vs `lang="es" (NFC)`).
     - Conservar `spellCheck={false}`, `autoCapitalize="none"`, `autoCorrect="off"` solo cuando `language === 'namtrik'`; en `'spanish'` respetar comportamiento estándar del navegador en castellano.
   - **Micro-barra `role="toolbar"` accesible (Desktop + Móvil):**
     - Preservar foco y selección táctil mediante `onPointerDown={(e) => e.preventDefault()}` y `onMouseDown={(e) => e.preventDefault()}` en **todos** los botones (`[B]`, `[I]`, `[ɵ]`, `[Ɵ]`), además de cachear `{ start, end }` en `onSelect`/`onKeyUp`/`onMouseUp`/`onTouchEnd` para activación por teclado (`Tab` + `Enter`/`Space`).
     - Tap targets `min-w-[44px] min-h-[44px]` (`sm:min-h-[44px]`, altura cómoda `44–48 px`) y contraste WCAG 2.2 AA en `--admin-surface` / `--admin-primary-soft` / `--admin-accent-soft`.
     - **Modo `'full'`:** botones `[B]` (`Ctrl/Cmd+B`), `[I]` (`Ctrl/Cmd+I`), botón toggle `Vista previa` (`aria-pressed`) con región `<output aria-live="polite">` que renderiza `<NamtrikInlineText text={value} language={language} />`, y `[ɵ][Ɵ]` solo si `language === 'namtrik'`.
     - **Modo `'italic'`:** únicamente botón `[I]` discreto y atajo `Ctrl/Cmd+I` (sin `[B]`, sin `Ctrl/Cmd+B`, sin vista previa, sin `[ɵ][Ɵ]` en castellano).
     - **Modo `'none'`:** sin barra ni atajos de formato (conserva `[ɵ][Ɵ]` solo si `language === 'namtrik'`).
   - Atajos de teclado en `onKeyDown` bloqueados durante composición IME (`isComposing || keyCode === 229`).

3. **Mapa exacto de campos del panel `/admin` por modo (`R-004`):**

| Formulario / Vista `/admin` | Campo | `language` | `formatting` | Controles visibles |
| --------------------------- | ----- | ---------- | ------------ | ------------------ |
| `SentidoEditorPage.tsx` | `explicacion` (`espanolExplicacion`) | `spanish` | `full` | `[B]`, `[I]`, `Vista previa` |
| `SentidoEditorPage.tsx` | `namtrikContexto` | `namtrik` | `full` | `[B]`, `[I]`, `Vista previa`, `[ɵ]`, `[Ɵ]` |
| `SentidoEditorPage.tsx` | `respuestaEspanolExplicacion` | `spanish` | `full` | `[B]`, `[I]`, `Vista previa` |
| `SentidoEditorPage.tsx` | `respuestaNamtrikContexto` | `namtrik` | `full` | `[B]`, `[I]`, `Vista previa`, `[ɵ]`, `[Ɵ]` |
| `TaxonomiaAdminPage.tsx` | `formNamtrikDescripcion` | `namtrik` | `full` | `[B]`, `[I]`, `Vista previa`, `[ɵ]`, `[Ɵ]` |
| `TaxonomiaAdminPage.tsx` | `formEspanolDescripcion` | `spanish` | `full` | `[B]`, `[I]`, `Vista previa` |
| `AdminMediaUploadModal.tsx` | `descripcionEspanol` | `spanish` | `full` | `[B]`, `[I]`, `Vista previa` |
| `AdminMediaUploadModal.tsx` | `descripcionNamtrik` | `namtrik` | `full` | `[B]`, `[I]`, `Vista previa`, `[ɵ]`, `[Ɵ]` |
| `AdminMediaEditModal.tsx` | `descripcionEspanol` | `spanish` | `full` | `[B]`, `[I]`, `Vista previa` |
| `AdminMediaEditModal.tsx` | `descripcionNamtrik` | `namtrik` | `full` | `[B]`, `[I]`, `Vista previa`, `[ɵ]`, `[Ɵ]` |
| `SentidoEditorPage.tsx` | `glosa` (`espanolGlosa`) | `spanish` | `italic` | `[I]` |
| `SentidoEditorPage.tsx` | `respuestaEspanolGlosa` | `spanish` | `italic` | `[I]` |
| `SentidoEditorPage.tsx` | `formas[idx].lema` | `namtrik` | `none` | `[ɵ]`, `[Ɵ]` |
| `SentidoEditorPage.tsx` | `respuestaNamtrik` | `namtrik` | `none` | `[ɵ]`, `[Ɵ]` |
| `SentidoEditorPage.tsx` | `nombreCientifico`, `codigo`, `nodoCodigo`, `variante`, `observacionEditorial` | — | `none` | Input/Textarea plano |
| `TaxonomiaAdminPage.tsx` | `formNamtrikTermino` | `namtrik` | `none` | `[ɵ]`, `[Ɵ]` |
| `TaxonomiaAdminPage.tsx` | `formEspanolTermino`, `formCodigo`, `formSlug`, `formNamtrikAudio` | — | `none` | Input plano |
| `AdminMedia{Upload,Edit}Modal.tsx` | `altText`, `hablanteAutor`, `varianteDialectal`, `licenciaComunitaria` | — | `none` | Input plano |
| `HeroSlideEditorDialog.tsx` / `HomeSlotsManager.tsx` / `AdminAbreviaturasModal.tsx` | Títulos Hero, `altTextOverride`, `etiqueta` de slot, abreviaturas | — | `none` | Input/Textarea plano |

---

### Frente 3 — Verificación empírica en PostgreSQL 18.7 y ajuste mínimo de búsqueda (`R-005`)

1. **Resultados empíricos medidos en PostgreSQL 18.7 (`pg_trgm` + `unaccent` + `immutable_normalize_namtrik_es` + `misak_glosa_cabeza`):**

| Mecanismo PostgreSQL 18 | Prueba ejecutada | Resultado observado | ¿Requiere migración SQL? |
| ----------------------- | ---------------- | ------------------- | ------------------------ |
| `to_tsvector('spanish', ...)` + `plainto_tsquery` (`idx_sentidos_fts_vector`) | `**palabra**`, `_cursiva_`, `**_mixta_**`, `_Verbena officinalis_`, `**árbol**`, `_ñimpe_` | `ts_debug` tokeniza `**` y `_` como `blank`; `matches_raw = true` (`100 %` idéntico al plano) | **No (`0`)** |
| `to_tsvector('simple', ...)` (`namtrik_contexto`) | `**pɵshik**`, `_pɵshik_`, `**_nakchak_**`, `**_pɵ-shik_**` | `ts_debug` tokeniza `**` y `_` como `blank`; `matches_raw = true` (`100 %` idéntico al plano) | **No (`0`)** |
| `pg_trgm` `show_trgm` & `similarity` (`idx_sentidos_glosa_trgm`, `idx_sentidos_glosa_cabeza_trgm`) | `**palabra**`, `_palabra_`, `**_palabra_**`, `_ñimpe_`, `**árbol**`, `_Flor_`, `Casa _Misak_` | `show_trgm` y `similarity = 1.0000` **idénticos bit a bit** al texto sin marcadores | **No (`0`)** |
| Comparación exacta `=` y prefijo `LIKE` sobre `misak_glosa_cabeza(espanol_glosa)` | Glosa `_Misak_` / `_Casa_ de piedra` consultada por `misak` / `casa` | **Falla en crudo** (`_misak_ != misak`; `_casa_...` no empieza por `casa`) | **No** (ajuste en SQL de consulta) |
| Regex POSIX `~ '\m...\M'` sobre `espanol_glosa` | Glosa `Casa _Misak_` consultada por `misak` | **Falla en crudo** porque `_` es carácter de palabra POSIX `[[:alnum:]_]` (`_misak_` no tiene borde `\m`/`\M` interno) | **No** (ajuste en SQL de consulta) |

2. **Ajuste mínimo exacto (sin migraciones SQL ni reindexación):**
   - Añadir `stripInlineFormatting(text: string): string` en `apps/backend-service/src/shared/utils/namtrik.ts` (despojando `**` y `_` de spans válidos, preservando `snake_case` y `*` matemáticos).
   - En `PalabraRepository.ts` (bloque `1. Formas y Glosa`, niveles 2, 4 y 5 sobre `s.espanol_glosa`) y en `ListSentidosAdminUseCase.ts` (filtros `=` / `LIKE` sobre `s.espanol_glosa`), envolver la columna en `replace(replace(s.espanol_glosa::text, '**', ''), '_', '')` al comparar con `=`, `LIKE` y `~ \m...\M` (conservando el uso de los índices GIN `pg_trgm` y `tsvector` sin cambios).
   - En `PalabraRepository.ts` (`buildSearchExcerpt`), normalizar/recortar sobre `stripInlineFormatting(text)` para evitar que `**`/`_` rompan coincidencias de frases o queden cortados a mitad de un extracto.
   - En `equivalenciasBilingues.ts` (`extractGlosaCabeza` y `extractEquivalenciasFromSentido`), aplicar `stripInlineFormatting` antes de segmentar para que futuros `equivalencias:sync` no almacenen `_` ni `**` literales en `equivalencias_bilingues`.

---

### Frente 4 — Preservación OOXML desde `.xlsm` para `C7`+ (`ooxmlWorkbookReader.ts` + `lexiconParser.ts`, `R-006`)

1. **`apps/backend-service/src/application/lexicon/ooxmlWorkbookReader.ts`:**
   - Crear un parser interno de contenido `<si>` / `<is>` / `inlineStr` con doble salida: texto plano (`textoPlano`) y texto con formato inline (`textoFormateado`).
   - Cuando un `<si>` o `inlineStr` contiene runs `<r>`, leer `<rPr>` para detectar `<b.../>` y `<i.../>` activos (descartando explícitamente `val="0"` y `val="false"`).
   - **Normalización de runs antes de emitir marcadores:**
     - Fusionar runs consecutivos con igual estado `{ bold, italic }` para evitar fragmentación (`**a****b**`).
     - No envolver runs compuestos únicamente por espacios o signos de puntuación sin letras ni dígitos (`[\p{L}\p{N}]`).
     - Mover espacios iniciales/finales y puntuación suelta de borde (`.,;:!?`) fuera de `**...**`, `_..._` o `**_..._**`, asegurando compatibilidad directa con la división por `:` y paréntesis en `lexiconParser.ts`.
   - Almacenar el resultado enriquecido en `FilaHojaCruda.columnasFormateadas` (manteniendo `columnas` 100 % plano e intacto) y propagar ambos mapas en `consolidarFusionesVerticales`.

2. **`apps/backend-service/src/application/lexicon/lexiconParser.ts`:**
   - Leer `columnasFormateadas` (con fallback a `columnas`) únicamente en columnas descriptivas: descripciones de nodos (`registrarDescripcion`), `namtrikContexto` (`colB`), `respuestaNamtrikContexto` (`colE` en `SALUDOS`), `colC` y `colF`.
   - Mantener lectura de `columnas` plano en Columna A (`formas_namtrik`), `respuestaNamtrik` (`colD`/`colE`) y detección de encabezados (`Campo`/`Subcampo`/`Microcampo`).
   - En `parsearContenidoEspanol`:
     - Evaluar `esTaxonBiologicoValido(stripInlineFormatting(bloque.inner), ...)` y construir `nombreCientifico` con `limpiarCandidatoCientifico(stripInlineFormatting(bloque.inner))` para que `nombreCientifico` sea siempre texto plano puro.
     - En `espanolGlosa` resultante (y glosas de `SALUDOS`), retirar cualquier marcador de negrita `**...**` preservando `_..._` para respetar `formatting="italic"`.

---

### Frente 5 — Micro-higiene *lean* (`R-007`)

1. **Helper compartido `escapeRegExp`:** exportar `escapeRegExp` desde `apps/web-client/src/utils/namtrikInlineTokenizer.ts` y consumirlo en `TermRow.tsx` (línea 180) y `SearchBox.tsx` (línea 77), evitando duplicación y sin crear archivos nuevos.
2. **Checklist *lean* en `@reviewer`:** añadir `4`–`5` líneas en `.opencode/agents/reviewer.md` verificando ausencia de dependencias WYSIWYG/`dangerouslySetInnerHTML`, respeto a la matriz `none | italic | full`, `font-bold` (`700`) sin `600` en `Andika`, y limpieza `stripInlineFormatting` en atributos `aria-*`/`alt`; ejecutar `pnpm agents:sync` y `pnpm agents:check`.

---

## Cambios por archivo

| Archivo | Cambio | Requisito | Estimación LOC netas |
| ------- | ------ | --------- | -------------------- |
| `apps/web-client/src/utils/namtrikInlineTokenizer.ts` | Modos `'spanish' \| 'namtrik'`, `**`/`_`/`**_`, `stripInlineFormatting`, `export escapeRegExp` | R-001, R-007 | ~+95 |
| `apps/web-client/src/components/ui/NamtrikInlineText.tsx` | Prop `language`, renderizado `<strong>`/`<i>` sin HTML crudo ni `font-semibold` | R-001 | ~+28 |
| `apps/web-client/src/utils/inlineFormatEditor.ts` *(nuevo)* | Helper puro `applyInlineFormat` (toggle, recorte espacio doble toque, cursor centrado) | R-003 | ~+115 |
| `apps/web-client/src/components/admin/CampoNamtrik.tsx` | Props `language` + `formatting`, toolbar accesible, `preventDefault`, atajos, vista previa | R-003 | ~+135 |
| `apps/web-client/src/components/features/semantic-fields/TermRow.tsx` | `<NamtrikInlineText language="namtrik" />` en contextos Namtrik + `stripInlineFormatting` ARIA/audio + `escapeRegExp` | R-002, R-007 | ~+16 |
| `apps/web-client/src/components/features/semantic-fields/SearchBox.tsx` | Importar `escapeRegExp` compartido | R-007 | ~+1 |
| `apps/web-client/src/components/features/semantic-fields/FieldHero.tsx` | `<NamtrikInlineText language="namtrik" />` en `descriptionMisak` + `stripInlineFormatting` en `aria-label` | R-002 | ~+5 |
| `apps/web-client/src/components/features/semantic-fields/SubfieldCard.tsx` | `<NamtrikInlineText language="namtrik" />` en `descriptionMisak` | R-002 | ~+3 |
| `apps/web-client/src/components/features/semantic-fields/MicrofieldCard.tsx` | `<NamtrikInlineText language="namtrik" />` en `descriptionMisak` | R-002 | ~+3 |
| `apps/web-client/src/components/features/semantic-fields/MicrofieldSubnivel.tsx` | `<NamtrikInlineText language="namtrik" />` en `descriptionMisak` | R-002 | ~+3 |
| `apps/web-client/src/pages/CamposIndex.tsx` | `<NamtrikInlineText language="namtrik" />` en `namtrikDescripcion` | R-002 | ~+3 |
| `apps/web-client/src/components/ui/CulturalMediaLightbox.tsx` | `<NamtrikInlineText language="namtrik" />` en `descripcionNamtrik` + `stripInlineFormatting` en ARIA/audio | R-002 | ~+6 |
| `apps/web-client/src/components/media/CulturalResourceRegistry.tsx` | `stripInlineFormatting` en `toLightboxMediaItem` (`alt`) | R-002 | ~+3 |
| `apps/web-client/src/utils/mediaUrl.ts` | `stripInlineFormatting` en `publicVisualMediaToLightboxItem` (`alt`) | R-002 | ~+3 |
| `apps/web-client/src/pages/admin/SentidoEditorPage.tsx` | Conectar `CampoNamtrik` en 4 `full` + 2 `italic` (`espanolGlosa`, `respuestaEspanolGlosa`) | R-004 | ~+25 |
| `apps/web-client/src/pages/admin/TaxonomiaAdminPage.tsx` | Conectar `CampoNamtrik` en 2 `full` (`namtrikDescripcion`, `espanolDescripcion`) | R-004 | ~+12 |
| `apps/web-client/src/components/admin/AdminMediaUploadModal.tsx` | Conectar `CampoNamtrik` en 2 `full` (`descripcionEspanol`, `descripcionNamtrik`) | R-004 | ~+12 |
| `apps/web-client/src/components/admin/AdminMediaEditModal.tsx` | Conectar `CampoNamtrik` en 2 `full` (`descripcionEspanol`, `descripcionNamtrik`) | R-004 | ~+12 |
| `apps/backend-service/src/shared/utils/namtrik.ts` | Añadir helper puro `stripInlineFormatting` | R-005, R-006 | ~+18 |
| `apps/backend-service/src/infrastructure/repositories/PalabraRepository.ts` | Limpiar `**`/`_` en comparaciones `espanol_glosa` y `buildSearchExcerpt` | R-005 | ~+14 |
| `apps/backend-service/src/application/use-cases/admin/ListSentidosAdminUseCase.ts` | Limpiar `**`/`_` en filtros `espanol_glosa` | R-005 | ~+6 |
| `apps/backend-service/src/application/lexicon/equivalenciasBilingues.ts` | Limpiar formato inline en `extractGlosaCabeza` y `extractEquivalenciasFromSentido` | R-005 | ~+4 |
| `apps/backend-service/src/application/lexicon/ooxmlWorkbookReader.ts` | `columnasFormateadas` para `<b/>`/`<i/>`/`<b/><i/>`, `val="0"`/`false`, fusión y bordes | R-006 | ~+75 |
| `apps/backend-service/src/application/lexicon/lexiconParser.ts` | Leer `columnasFormateadas` en descripciones, `nombreCientifico` limpio y glosa sin `**` | R-006 | ~+25 |
| `.opencode/agents/reviewer.md` + `.agents/agents/reviewer/agent.md` | 5 líneas de verificación *lean* de formato inline + `pnpm agents:sync` | R-007 | ~+12 |
| Tests colocados (`~11–12` archivos `.test.ts/.test.tsx`) | Suites TDD unitarias + integración PG 18 para R-001..R-007 | R-001..R-007 | ~+430 |

**Totales estimados:** `24` archivos productivos (`1` nuevo + `23` modificados, ~`+620` LOC netas incluyendo imports), `2` archivos de agente (~`+12` LOC) y `~11–12` archivos de test (~`+430` LOC) → **`~37–38` archivos** y **`~+1.060` líneas netas**.

---

## Contratos de UI/API

- **Backend / HTTP / Prisma / SQL (`0` cambios):** ningún endpoint Fastify, esquema Zod (`AdminSentidoDto.ts`, `AdminTaxonomiaDto.ts`), tabla Prisma ni índice GIN cambia. El marcado `**` / `_` / `**_` se almacena como UTF-8 plano en las columnas existentes.
- **Contratos TypeScript Frontend y OOXML:**

```ts
// apps/web-client/src/utils/namtrikInlineTokenizer.ts
export type InlineTextLanguage = 'spanish' | 'namtrik';
export type InlineTextSegmentKind = 'plain' | 'namtrik' | 'italic';

export interface NamtrikInlineSegment {
  readonly text: string;
  readonly kind: InlineTextSegmentKind;
  readonly isNamtrik: boolean;
  readonly bold: boolean;
  readonly italic: boolean;
}

export function tokenizeNamtrikInline(
  text: string,
  language?: InlineTextLanguage,
): ReadonlyArray<NamtrikInlineSegment>;

export function stripInlineFormatting(text: string): string;
export function escapeRegExp(value: string): string;
```

```ts
// apps/web-client/src/components/ui/NamtrikInlineText.tsx
export interface NamtrikInlineTextProps {
  text: string;
  language?: InlineTextLanguage;
}
```

```ts
// apps/web-client/src/utils/inlineFormatEditor.ts
export type InlineFormatAction = 'bold' | 'italic';

export interface InlineFormatActionResult {
  readonly nextValue: string;
  readonly nextSelectionStart: number;
  readonly nextSelectionEnd: number;
}

export function applyInlineFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  action: InlineFormatAction,
): InlineFormatActionResult;
```

```ts
// apps/web-client/src/components/admin/CampoNamtrik.tsx
export type EditorialFormattingMode = 'none' | 'italic' | 'full';
export type EditorialFieldLanguage = 'namtrik' | 'spanish';

export interface CampoNamtrikProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label?: string;
  error?: string;
  helperText?: string;
  multiline?: boolean;
  rows?: number;
  value?: string;
  onChange?: (value: string) => void;
  language?: EditorialFieldLanguage;
  formatting?: EditorialFormattingMode;
}
```

```ts
// apps/backend-service/src/application/lexicon/lexiconParser.ts
export interface FilaHojaCruda {
  numeroFila: number;
  columnas: Record<string, string>;
  columnasFormateadas?: Record<string, string> | undefined;
  resaltadoAmarillo?: boolean | undefined;
  comentarioExcel?: string | undefined;
}
```

---

## Decisiones tomadas

- **Extensión natural de [`ADR-0016`](../../adr/0016-tipografia-andika-y-espiral-cosmovision-misak.md) y [`ADR-0008`](../../adr/0008-matriz-equivalencias-y-busqueda-hibrida-pgvector-rrf.md) sin crear `ADR-0017`:** `ADR-0016` §Decisión 3 ya dejó definida la ruta `_texto_` + preservación OOXML para `C7`+. Esta feature completa la convención con `**negrita**` y `**_negrita+cursiva_**` usando únicamente pesos tipográficos ya autoalojados (`0 B` extra), sin nuevas librerías, sin nuevos tokens de diseño y con `0` migraciones SQL, por lo que no amerita una ADR separada.
- **Reutilización única de `CampoNamtrik.tsx` y `namtrikInlineTokenizer.ts`:** se descarta crear un editor paralelo o un segundo parser para mantener una sola fuente de verdad entre vista previa `/admin` y renderizado público.

---

## Riesgos y mitigación

| Riesgo identificado en auditoría | Severidad | Mitigación técnica planificada |
| -------------------------------- | --------- | ------------------------------- |
| **Espacio final en selección táctil** (Android/iOS al hacer doble toque sobre palabra) genera `**palabra **` inválido | Alta | `applyInlineFormat` recorta espacios periféricos de `[start, end]` antes de envolver/desenvolver, dejando los espacios fuera de los marcadores. |
| **Pérdida de foco o selección al pulsar `[B]`/`[I]`/`[ɵ]`/`[Ɵ]` en móvil** | Alta | `onPointerDown` y `onMouseDown` ejecutan `preventDefault()`, además de cachear el último rango válido para restaurar cursor tras la actualización controlada en React. |
| **Fallo de coincidencia exacta/prefijo/POSIX `\m...\M`** cuando `espanol_glosa` usa `_cursiva_` en PG 18 | Alta | `replace(replace(s.espanol_glosa::text, '**', ''), '_', '')` en `PalabraRepository.ts` y `ListSentidosAdminUseCase.ts`, más `stripInlineFormatting` en `buildSearchExcerpt` y `equivalenciasBilingues.ts`. |
| **Runs OOXML fragmentados o puntuación en borde** rompiendo `:` o paréntesis de `nombreCientifico` en `.xlsm` | Media | Fusión de runs contiguos de igual estilo, exclusión de runs sin alfanuméricos, desplazamiento de espacios/puntuación de borde fuera de `**`/`_` y evaluación de taxones sobre `stripInlineFormatting`. |
| **Uso accidental de `font-semibold` (`600`)** sobre `Andika` bajo `font-synthesis: none` | Media | Usar exclusivamente `font-bold` (`700`) en `NamtrikInlineText.tsx` y validarlo en tests unitarios y regla `@reviewer`. |
| **Desincronización `.opencode/` ↔ `.agents/`** tras actualizar `reviewer.md` | Baja | Ejecutar `pnpm agents:sync` y validar `pnpm agents:check` (`node scripts/agents/sync-antigravity.mjs --check`) en la tarea de cierre. |
