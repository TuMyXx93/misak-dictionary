---
id: 022-formato-inline-negrilla-cursiva-y-editor-admin
title: >-
  Formato inline negrita/cursiva en Namtrik y Castellano, preservación OOXML (.xlsm)
  y micro-barra editorial accesible en /admin
version: 0.1.0
status: done
cultural-gate: false
created: 2026-12-13
updated: 2026-12-13
---

# 022 — Formato inline negrita/cursiva en Namtrik y Castellano, preservación OOXML (.xlsm) y micro-barra editorial accesible en /admin

> [!NOTE]
> `cultural-gate: false` porque esta especificación no modifica `data/`, nombres propios Misak ni `specs/steering/glossary.md`, y conserva intacta la lista puente `C1`–`C6`. La aprobación humana de `spec.md` ratifica además la matriz editorial `none | italic | full` que protege la jerarquía tipográfica `Namtrik 700 > Castellano 500` (`Spec 021` / `Constitución C1.3`).

## Contexto y Evidencia Empírica (Fase 0)

Tras la adopción de `Andika` autoalojada (`Spec 021` / `ADR-0016`), el diccionario requiere habilitar formato inline editorial (**negrita**, _cursiva_ y **_negrita+cursiva_**) de extremo a extremo —renderizado público seguro, autoría asistida en `/admin` (escritorio y móvil), resiliencia en búsqueda PostgreSQL 18 y preservación desde `.xlsm` para campos futuros (`C7`+)— bajo disciplina estrictamente minimalista (*lean*), sin librerías WYSIWYG externas, sin `dangerouslySetInnerHTML`, con **`0` migraciones SQL**, **`0` cambios en `data/`** y **`0` conexiones a Neon**:

1. **Fuentes ya cubiertas (`0 B` extra):** `apps/web-client/src/index.css` ya declara los `8` `@font-face` WOFF2-only de `Andika` (`latin` + `latin-ext` en pesos `400`, `400-italic`, `700`, `700-italic`, con `.font-namtrik { font-synthesis: none }`) y `apps/web-client/index.html` ya carga `Noto Sans` (`ital,wght@0,400;0,500;0,600;0,700;0,900;1,400;1,600;1,700`). Empleando exclusivamente `font-bold` (`700`, nunca `font-semibold` `600` dado que `Andika` solo dispone de `400` y `700`) e `italic`, se cubre negrita, cursiva y negrita+cursiva nativas en Namtrik y castellano con **`0 B` adicionales en fuentes y `0` dependencias nuevas**.
2. **Brecha en vistas públicas Namtrik y texto plano accesible:** De las `12` vistas públicas auditadas, `4` (`InfoSection`, `SymbolFlipCard`, `CreditsSection`, `SemanticFieldModal`) ya consumen `<NamtrikInlineText />` sobre prosa en castellano y heredarán `**`/`_`/`**_` automáticamente; las otras `8` (`TermRow`, `SearchBox`, `FieldHero`, `SubfieldCard`, `MicrofieldCard`, `MicrofieldSubnivel`, `CamposIndex`, `CulturalMediaLightbox`, más los adaptadores `CulturalResourceRegistry` y `mediaUrl`) renderizan las descripciones y contextos en Namtrik (`descriptionMisak`, `exampleMisak`, `respuestaNamtrikContexto`, `namtrikDescripcion`, `descripcionNamtrik`) como texto crudo sin formato, y pasan `descripcionEspanol`/`descriptionMisak`/`altText` a `aria-label`, `alt`, `title` y `AudioPlayButton.lema` sin retirar delimitadores editoriales.
3. **Panel `/admin` sin asistencia de formato:** `CampoNamtrik.tsx` ya provee `lang="gum"`, normalización Unicode NFC e inserción de `ɵ`/`Ɵ` con preservación de cursor, pero los formularios de sentidos (`SentidoEditorPage.tsx`), taxonomía (`TaxonomiaAdminPage.tsx`) y medios (`AdminMediaUploadModal.tsx`, `AdminMediaEditModal.tsx`) utilizan `<AdminInput>` y `<AdminTextarea>` sin micro-barra editorial ni vista previa, y los botones `[ɵ][Ɵ]` aún no bloquean la pérdida de foco mediante `preventDefault()` en `pointerdown`/`mousedown` en navegadores móviles Android/iOS.
4. **Veredicto empírico sobre PostgreSQL 18.7 (`pg_trgm` + `unaccent` + FTS):** Se ejecutó una batería empírica directa sobre PostgreSQL 18.7 con las funciones reales de las migraciones `0002`, `0012` y `0013` (`immutable_unaccent`, `immutable_normalize_namtrik_es`, `misak_glosa_cabeza`):
   - `ts_debug('spanish', ...)` y `ts_debug('simple', ...)` clasifican `**` y `_` como `blank` (*Space symbols*). Los `tsvector` y `@@ plainto_tsquery` en `espanol_explicacion`, `namtrik_contexto` y el índice GIN `idx_sentidos_fts_vector` resultaron **100 % inmunes** (`10/10` pruebas positivas, incluyendo `ñ`, tildes y guiones como `**_pɵ-shik_**`).
   - `pg_trgm` (`show_trgm` / `similarity`) ignora `*` y `_` por diseño (`show_trgm` y `similarity = 1.0000` idénticos al texto plano en `**palabra**`, `_palabra_`, `**_palabra_**`, `_ñimpe_`, `**árbol**`), manteniendo **100 % intactos** los índices GIN `idx_sentidos_glosa_trgm` y `idx_sentidos_glosa_cabeza_trgm`. **Se requieren `0` migraciones SQL.**
   - **Hallazgo real en comparaciones exactas/prefijo/POSIX sobre `espanol_glosa`:** Cuando `espanol_glosa` contiene `_cursiva_` (permitido por `formatting="italic"`), las comparaciones `=` (nivel 2), `LIKE ... || '%'` (nivel 4) y el regex POSIX `\m...\M` (nivel 5, donde `_` forma parte de los caracteres de palabra `[[:alnum:]_]`) en `PalabraRepository.ts` y `ListSentidosAdminUseCase.ts` fallan (`_Misak_` no iguala `misak`, `_Casa_ de piedra` no cumple `LIKE 'casa%'`, `Casa _Misak_` no cumple `~ '\mmisak\M'`). Adicionalmente, `buildSearchExcerpt` puede fallar en búsquedas multifrase atravesadas por `**`/`_` o cortar un delimitador a mitad, y `extractEquivalenciasFromSentido` (`equivalenciasBilingues.ts`) emitiría `_Misak_` literal en futuros `equivalencias:sync`. También se comprobó que el corpus vivo `C1`–`C6` (`data/lexicon/v1/lexico.yaml` y `data/taxonomy/v1/taxonomia.yaml`) contiene `0` ocurrencias de `*` o `_` en lemas, glosas o descripciones.
5. **Preservación `.xlsm` (`C7`+):** `ooxmlWorkbookReader.ts` concatena actualmente todos los `<t>` de `<si>` e `inlineStr` descartando `<r><rPr><b/>` y `<i/>`. El camino definitivo anticipado en `ADR-0016` requiere preservar `<i/>` → `_texto_`, `<b/>` → `**texto**` y `<b/><i/>` → `**_texto_**` en columnas descriptivas, fusionando runs adyacentes de igual estilo, respetando `val="0"`/`val="false"`, moviendo espacios y puntuación suelta en bordes fuera de los marcadores y evitando toda interferencia con la extracción limpia de `nombreCientifico` en `lexiconParser.ts`.

---

## Requisitos (EARS)

- **R-001 (Motor de formato inline seguro en dos modos y `stripInlineFormatting`)** —
  1. EL SISTEMA DEBERÁ evolucionar `namtrikInlineTokenizer.ts` y `<NamtrikInlineText />` **sin `dangerouslySetInnerHTML`**, sin HTML crudo y sin dependencias externas, soportando `**negrita**`, `_cursiva_` y `**_negrita+cursiva_**` (aceptando también la variante equivalente `_**...**_` y anidamiento `_..._` dentro de `**...**`), preservando identificadores `snake_case`, operadores aislados (`2 * 3`) y delimitadores sin cerrar como texto plano.
  2. EL TOKENIZADOR Y `<NamtrikInlineText />` DEBERÁN aceptar el parámetro `language?: 'spanish' | 'namtrik'` (por defecto `'spanish'`):
     - En modo `'namtrik'`, EL SISTEMA DEBERÁ interpretar **únicamente** marcado explícito (`<strong>` con `font-bold`, `<i>` con `italic`, y `<strong className="font-bold"><i className="italic">` para combinado) sin duplicar `lang="gum"` ni disparar reglas automáticas de detección.
     - En modo `'spanish'`, EL SISTEMA DEBERÁ combinar el marcado explícito con la detección automática `[ɵƟ]` y la lista puente `C1`–`C6`, manteniendo `Guambía`, préstamos andinos y partículas ambiguas excluidas en redonda (y permitiendo negrita y/o cursiva sin perder `lang="gum"` en voces Namtrik).
  3. EL SISTEMA DEBERÁ exportar `stripInlineFormatting(text: string): string` (derivada del mismo motor en modo `'namtrik'`), retirando únicamente delimitadores válidos de formato (`**`, `_`, `**_`, `_**`) para obtener texto plano fiel en `aria-label`, `alt`, `title` y metadatos.
  4. EL SISTEMA DEBERÁ garantizar **`0 B` adicionales en fuentes**, utilizando exclusivamente `font-bold` (`700`) e `italic` sobre los `8` archivos `.woff2` de `Andika` y `Noto Sans` ya servidos (`font-synthesis: none`).

- **R-002 (Cobertura de vistas públicas Namtrik/Castellano y limpieza accesible de metadatos)** —
  1. EL SISTEMA DEBERÁ aplicar `<NamtrikInlineText language="namtrik" />` en todos los campos descriptivos y contextuales en Namtrik de las vistas públicas (`TermRow` estándar y dialógico, `FieldHero`, `SubfieldCard`, `MicrofieldCard`, `MicrofieldSubnivel`, `CamposIndex` y `CulturalMediaLightbox`), manteniendo las vistas en castellano (`SearchBox`, `InfoSection`, `SymbolFlipCard`, `CreditsSection`, `SemanticFieldModal` y descripciones castellanas de las anteriores) en modo `'spanish'` por defecto.
  2. CUANDO se generen atributos no visuales (`aria-label`, `alt`, `title` y `AudioPlayButton.lema`) a partir de descripciones o contextos potencialmente formateados (`TermRow`, `FieldHero`, `CulturalMediaLightbox`, `CulturalResourceRegistry` y `mediaUrl`), EL SISTEMA DEBERÁ aplicar `stripInlineFormatting(...)` para evitar exponer `**` o `_` crudos a lectores de pantalla.
  3. EN `TermRow.tsx` (entradas estándar y dialógicas), LA GLOSA PRINCIPAL EN CASTELLANO DEBERÁ usar `text-base sm:text-lg font-semibold text-white leading-snug` (preservando el ratio `Namtrik / Castellano >= 1.25×`), subordinando contextos Namtrik (`text-white/85`) y explicaciones castellanas (`mt-1.5 text-sm text-white/75`), con divisor horizontal en móvil (`border-t border-white/10 pt-3 @[640px]:border-t-0 @[640px]:pt-0`) que espeja el separador vertical `@[640px]:border-l` de escritorio.

- **R-003 (Micro-barra editorial reutilizable en `/admin` sobre `CampoNamtrik.tsx`)** —
  1. EL SISTEMA DEBERÁ evolucionar `CampoNamtrik.tsx` manteniendo retrocompatibilidad total e incorporando las props opcionales `language?: 'namtrik' | 'spanish'` (por defecto `'namtrik'`) y `formatting?: 'none' | 'italic' | 'full'` (por defecto `'none'`), sin añadir dependencias WYSIWYG externas.
  2. EL COMPONENTE DEBERÁ implementar exactamente la siguiente matriz editorial:
     - `formatting="full"`: barra de herramientas (`role="toolbar"`) con `[B]`, `[I]` y conmutador `Vista previa` (que renderiza `<NamtrikInlineText text={value} language={language} />` en región `aria-live="polite"`), más `[ɵ]` y `[Ɵ]` únicamente cuando `language === 'namtrik'`.
     - `formatting="italic"`: únicamente botón `[I]` discreto (y atajo `Ctrl/Cmd+I`), **sin** botón `[B]`, **sin** atajo `Ctrl/Cmd+B` y **sin** panel de vista previa, preservando la jerarquía visual `Namtrik 700 > Castellano 500`.
     - `formatting="none"`: **sin** barra de formato ni atajos de formato (conservando `[ɵ][Ɵ]` únicamente si `language === 'namtrik'`).
  3. LA MICRO-BARRA DEBERÁ ofrecer operación táctil y de teclado sin dependencias externas:
     - *Toggle* inteligente sobre selección activa (recortando espacios periféricos producidos por doble toque móvil antes de envolver/desenvolver y normalizando combinaciones a la forma canónica `**_texto_**`).
     - Inserción con cursor centrado (`**|` / `_|`) cuando no existe selección, y *toggle-off* limpio si el cursor está dentro de un par vacío (`**|**`, `_|_`).
     - Atajos de teclado `Ctrl/Cmd+B` (solo en `'full'`) y `Ctrl/Cmd+I` (en `'full'` e `'italic'`), respetando guardas de composición IME.
     - Preservación de foco y selección en Android/iOS aplicando `preventDefault()` en `onPointerDown` y `onMouseDown` sobre todos los botones de acción (incluidos `[ɵ]` y `[Ɵ]`), junto a caché de rango para activación por teclado.
     - Tap targets `≥ 44×44 px` (objetivo móvil `44–48 px`) y contraste WCAG 2.2 AA (`≥ 4.5:1` texto, `≥ 3:1` bordes) en modo claro y oscuro de `/admin`.

- **R-004 (Cableado exhaustivo de la matriz editorial en `/admin`)** —
  1. EL SISTEMA DEBERÁ asignar `formatting="full"` a los `10` campos descriptivos y contextuales de `/admin`:
     - `SentidoEditorPage.tsx` (`4`): `espanolExplicacion` (`spanish`), `namtrikContexto` (`namtrik`), `respuestaEspanolExplicacion` (`spanish`), `respuestaNamtrikContexto` (`namtrik`).
     - `TaxonomiaAdminPage.tsx` (`2`): `namtrikDescripcion` (`namtrik`), `espanolDescripcion` (`spanish`).
     - `AdminMediaUploadModal.tsx` (`2`): `descripcionEspanol` (`spanish`), `descripcionNamtrik` (`namtrik`).
     - `AdminMediaEditModal.tsx` (`2`): `descripcionEspanol` (`spanish`), `descripcionNamtrik` (`namtrik`).
  2. EL SISTEMA DEBERÁ asignar `formatting="italic"` únicamente a los `2` campos de glosa corta en castellano en `SentidoEditorPage.tsx`: `espanolGlosa` (`spanish`) y `respuestaEspanolGlosa` (`spanish`).
  3. EL SISTEMA DEBERÁ mantener `formatting="none"` (o sin barra de formato) en todos los lemas Namtrik (`formas[idx].lema`), `respuestaNamtrik`, `nombreCientifico`, títulos taxonómicos (`namtrikTermino`, `espanolTermino`), `altText`, metadatos de portada/abreviaturas y notas internas (`observacionEditorial`).

- **R-005 (Resiliencia de búsqueda en PostgreSQL 18 con `0` migraciones SQL)** —
  1. EL SISTEMA **NO DEBERÁ** crear migraciones SQL ni alterar los índices GIN existentes (`idx_sentidos_fts_vector`, `idx_sentidos_glosa_trgm`, `idx_sentidos_glosa_cabeza_trgm`), respaldado por la verificación empírica de compatibilidad en PostgreSQL 18.7.
  2. EN `PalabraRepository.ts` (bloque `1. Formas y Glosa`) y `ListSentidosAdminUseCase.ts`, EL SISTEMA DEBERÁ limpiar `**` y `_` de `s.espanol_glosa` mediante `replace(replace(s.espanol_glosa::text, '**', ''), '_', '')` dentro de las comparaciones `=`, `LIKE` y regex POSIX `~ \m...\M` para garantizar coincidencias exactas (nivel 2), por prefijo (nivel 4) y de palabra completa (nivel 5) cuando la glosa contenga `_cursiva_`.
  3. EN `PalabraRepository.ts` (`buildSearchExcerpt`) y `equivalenciasBilingues.ts` (`extractGlosaCabeza` y `extractEquivalenciasFromSentido`), EL SISTEMA DEBERÁ aplicar la utilidad pura `stripInlineFormatting` de `apps/backend-service/src/shared/utils/namtrik.ts` para evitar falsos negativos en consultas multifrase, extractos truncados a mitad de un marcador y registros con guiones bajos literales en `equivalencias_bilingues`.

- **R-006 (Preservación OOXML de negrita/cursiva desde `.xlsm` para `C7`+ sin afectar `nombreCientifico`)** —
  1. EN `ooxmlWorkbookReader.ts`, EL SISTEMA DEBERÁ interpretar los runs enriquecidos `<r><rPr><b/>/<i/></rPr><t>` tanto en `xl/sharedStrings.xml` como en celdas `inlineStr`, ignorando propiedades desactivadas (`val="0"` / `val="false"`), fusionando runs consecutivos de igual estilo, omitiendo formato en runs sin caracteres alfanuméricos, moviendo espacios y puntuación suelta de bordes fuera de los marcadores y emitiendo `_texto_`, `**texto**` y `**_texto_**` en un mapa paralelo `columnasFormateadas` (conservando `columnas` en texto plano y propagando `columnasFormateadas` en `consolidarFusionesVerticales`).
  2. EN `lexiconParser.ts`, EL SISTEMA DEBERÁ leer `columnasFormateadas ?? columnas` exclusivamente para campos descriptivos (`namtrikDescripcion`, `espanolDescripcion`, `namtrikContexto`, `respuestaNamtrikContexto`, `colC` y `colF`), manteniendo texto plano en Columna A (`formas_namtrik`), `respuestaNamtrik` y encabezados estructurales.
  3. EN `parsearContenidoEspanol`, EL SISTEMA DEBERÁ evaluar `esTaxonBiologicoValido` y extraer `limpiarCandidatoCientifico` usando texto limpio (`stripInlineFormatting`) para que `nombreCientifico` jamás contenga `_` ni `**`, y retirar cualquier `**` de `espanolGlosa` (conservando `_cursiva_`) para respetar la jerarquía `Namtrik 700 > Castellano 500`.

- **R-007 (Micro-higiene *lean*, calidad y protección del corpus)** —
  1. EL SISTEMA DEBERÁ reutilizar `export function escapeRegExp` desde `namtrikInlineTokenizer.ts` en `TermRow.tsx` y `SearchBox.tsx` eliminando duplicación local sin crear archivos adicionales.
  2. EL SISTEMA DEBERÁ añadir `4`–`5` líneas de verificación *lean* en `.opencode/agents/reviewer.md` y sincronizar `.agents/agents/reviewer/agent.md` mediante `pnpm agents:sync`, manteniendo `pnpm agents:check` en verde.
  3. LA ENTREGA **NO DEBERÁ** modificar `data/`, crear migraciones SQL en `apps/backend-service/prisma/migrations/`, conectarse o escribir en Neon ni incrementar el peso de fuentes (`0 B` extra), y DEBERÁ superar `pnpm run ci`, `node scripts/check-bundle-size.mjs` y las suites TDD + WCAG 2.2 AA.

---

## Criterios de aceptación (Gherkin)

### AC-01 (`R-001`) — Tokenización inline segura en dos modos y `stripInlineFormatting`

```gherkin
Escenario: Renderizado seguro de **negrita**, _cursiva_ y **_negrita+cursiva_** según el modo de idioma
  Dado el texto Namtrik "Nɵ **pɵshik** _kausrɵ_ **_nakchak_** y _**ya**_"
  Cuando se renderiza con <NamtrikInlineText text={...} language="namtrik" />
  Entonces el DOM contiene <strong> para "pɵshik", <i> para "kausrɵ" y <strong><i> para "nakchak" y "ya"
  Y ninguno de esos nodos duplica lang="gum" ni aplica heurísticas de castellano
  Y al renderizar texto castellano "El _nakchak_ de **Guambía** y _Verbena officinalis_ con snake_case_id y 2 * 3" en modo "spanish"
  Entonces "nakchak" usa <i lang="gum" className="font-namtrik italic">, "Guambía" usa <strong className="font-bold">, "Verbena officinalis" usa <i className="italic">
  Y "snake_case_id", "2 * 3" y cualquier "<img onerror=alert(1)>" permanecen como texto plano escapado sin dangerouslySetInnerHTML
  Y stripInlineFormatting("**_nakchak_** de _Guambía_") devuelve exactamente "nakchak de Guambía"
```

### AC-02 (`R-001`) — Cero bytes adicionales en fuentes y pesos reales

```gherkin
Escenario: Cero descarga extra de fuentes y ausencia de síntesis artificial
  Dado el build compilado en apps/web-client/dist/assets/ tras implementar Spec 022
  Cuando se comparan los archivos .woff2 emitidos y las clases aplicadas por <NamtrikInlineText />
  Entonces existen exactamente los mismos 8 archivos andika-{latin,latin-ext}-{400,700}-{normal,italic}-*.woff2 (0 B extra)
  Y las negritas usan font-bold (peso 700, nunca font-semibold 600) sobre font-synthesis: none
```

### AC-03 (`R-002`) — Cobertura pública de contextos Namtrik y limpieza de atributos accesibles

```gherkin
Escenario: Vistas públicas renderizan formato en descripciones Namtrik y exponen texto plano en atributos ARIA
  Dado un sentido con namtrikContexto "**Wammera** _pɵshik_" y un medio con descripcionEspanol "Tejido **Misak** en _nakchak_"
  Cuando se renderizan TermRow, FieldHero, SubfieldCard, MicrofieldCard, MicrofieldSubnivel, CamposIndex y CulturalMediaLightbox
  Entonces los párrafos Namtrik muestran <strong> e <i> mediante <NamtrikInlineText language="namtrik" />
  Y todos los atributos aria-label, alt, title y AudioPlayButton.lema muestran texto limpio sin "**" ni "_"
```

### AC-04 (`R-003`) — Micro-barra editorial accesible en `CampoNamtrik` (Desktop + Móvil)

```gherkin
Escenario: Micro-barra de CampoNamtrik opera por modo, selección, sin selección, atajos y foco táctil
  Dado un <CampoNamtrik /> en modo formatting="full" y language="namtrik"
  Cuando el usuario selecciona "pɵshik " (con espacio final de doble toque móvil) y pulsa [B]
  Entonces el valor pasa a "**pɵshik** " sin envolver el espacio final y manteniendo el foco en el campo
  Cuando el cursor está sin selección en "hola " y pulsa [I] (o Ctrl/Cmd+I)
  Entonces inserta "__" con el cursor centrado en medio para escribir cursiva directamente en móvil
  Y en modo formatting="italic" con language="spanish" únicamente se renderiza el botón [I] (>= 44x44px), sin [B], sin [ɵ][Ɵ], sin vista previa y bloqueando Ctrl/Cmd+B
  Y todos los botones ejecutan preventDefault() en pointerdown/mousedown preservando foco y selección
```

### AC-05 (`R-004`) — Mapa exacto de modos en formularios de `/admin`

```gherkin
Escenario: Cada campo editable de /admin expone exactamente su modo de la matriz editorial
  Dado los formularios SentidoEditorPage, TaxonomiaAdminPage, AdminMediaUploadModal y AdminMediaEditModal
  Cuando se inspeccionan los controles renderizados en /admin
  Entonces exactamente los 10 campos descriptivos/contextuales usan formatting="full"
  Y exactamente espanolGlosa y respuestaEspanolGlosa usan formatting="italic" (solo [I])
  Y lemas Namtrik, respuestaNamtrik, nombreCientifico, títulos taxonómicos, altText y observacionEditorial mantienen formatting="none"
```

### AC-06 (`R-005`) — Búsqueda en PostgreSQL 18 con `0` migraciones SQL

```gherkin
Escenario: PostgreSQL 18 encuentra sentidos con marcado inline en glosa, explicación y contexto
  Dado un sentido con espanol_glosa="_Casa_ **Misak**", espanol_explicacion="Uso del **fogón** en _nakchak_" y namtrik_contexto="Nɵ **_pɵshik_**"
  Cuando se ejecuta PalabraRepository.searchModelo1 para "casa", "misak", "fogon", "nakchak" y "pɵshik"
  Entonces FTS (to_tsvector) y pg_trgm (similarity) devuelven coincidencia exacta sin errores ni pérdida de índice GIN
  Y las comparaciones =, LIKE y POSIX \m...\M sobre espanol_glosa encuentran "casa" (nivel 4) y "misak" (nivel 5) tras limpiar "**" y "_"
  Y buildSearchExcerpt y extractEquivalenciasFromSentido entregan texto limpio sin delimitadores crudos
```

### AC-07 (`R-006`) — Preservación OOXML desde `.xlsm` para `C7`+ sin contaminar `nombreCientifico`

```gherkin
Escenario: Lectura de .xlsm preserva cursiva y negrita limpiando bordes y protegiendo nombreCientifico
  Dado un libro .xlsm de prueba con sharedStrings que contiene runs <b/>, <i/>, <b/><i/>, <i val="0"/> y puntuación pegada al borde
  Cuando se ejecutan parsearHojasDesdeZip y extraerLexicoDeHojas sobre una celda C biológica "Hierba dulce (Verbena officinalis): planta del _nakchak_."
  Entonces columnasFormateadas emite "_Verbena officinalis_" y "_nakchak_" con puntuación/espacios de borde fuera de los marcadores e ignora val="0"
  Y nombreCientifico se extrae limpio como "Verbena officinalis" sin guiones bajos ni asteriscos
  Y formas[].lema y respuestaNamtrik permanecen en texto plano y espanolGlosa omite "**"
```

### AC-08 (`R-007`) — Micro-higiene *lean* y paridad de agentes

```gherkin
Escenario: Helper escapeRegExp compartido y checklist lean en @reviewer sincronizado
  Dado los cambios de micro-higiene en frontend y .opencode/agents/reviewer.md
  Cuando se valida con grep y node scripts/agents/sync-antigravity.mjs --check
  Entonces TermRow.tsx y SearchBox.tsx importan escapeRegExp desde namtrikInlineTokenizer.ts sin copias duplicadas
  Y pnpm agents:check reporta 100 % de paridad entre .opencode/ y .agents/
```

### AC-09 (`R-007`) — Restricciones absolutas de datos y entorno

```gherkin
Escenario: Integridad de corpus, cero migraciones SQL y cero conexión a Neon
  Dado el diff completo de la futura rama feat/022-formato-inline-negrilla-cursiva-y-editor-admin frente a origin/dev
  Cuando se auditan los archivos modificados y las verificaciones automáticas
  Entonces data/ y apps/backend-service/prisma/migrations/ presentan 0 archivos modificados o añadidos
  Y pnpm run ci, vitest, check-bundle-size.mjs y las pruebas de accesibilidad WCAG 2.2 AA pasan en verde
```

---

## Fuera de alcance

- Modificar, re-extraer o re-ingestar el corpus actual `C1`–`C6` en `data/` (`lexico.yaml`, `taxonomia.yaml`, `home-slots.yaml`, `abreviaturas.yaml`).
- Crear migraciones SQL, modificar `apps/backend-service/prisma/schema.prisma`, reindexar tablas o conectarse/escribir sobre Neon.
- Incorporar librerías WYSIWYG o parsers Markdown externos (`TipTap`, `Quill`, `Lexical`, `ProseMirror`, `Slate`, `marked`, `markdown-it`) o usar `dangerouslySetInnerHTML`.
- Añadir sintaxis distinta a `**negrita**`, `_cursiva_` y `**_negrita+cursiva_**` (encabezados, listas, enlaces, colores, subrayado o superíndices).
- Incorporar nuevos pesos o archivos de fuentes (el presupuesto adicional de fuentes debe permanecer en `0 B`).

---

## Trazabilidad

| Requisito | Archivos | Tests |
| --------- | -------- | ----- |
| R-001 | `apps/web-client/src/utils/namtrikInlineTokenizer.ts`, `apps/web-client/src/components/ui/NamtrikInlineText.tsx` | `apps/web-client/src/utils/namtrikInlineTokenizer.test.ts`, `apps/web-client/src/components/ui/NamtrikInlineText.test.tsx` |
| R-002 | `TermRow.tsx`, `SearchBox.tsx`, `FieldHero.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx`, `MicrofieldSubnivel.tsx`, `CamposIndex.tsx`, `CulturalMediaLightbox.tsx`, `CulturalResourceRegistry.tsx`, `TaxonomyCoverImage.tsx`, `mediaUrl.ts` | `TermRow.test.tsx`, `SearchBox.test.tsx`, `FieldHero.test.tsx`, `SubfieldCard.test.tsx`, `MicrofieldCard.test.tsx`, `CamposIndex.test.tsx`, `CulturalMediaLightbox.test.tsx` |
| R-003 | `apps/web-client/src/utils/inlineFormatEditor.ts`, `apps/web-client/src/components/admin/CampoNamtrik.tsx` | `apps/web-client/src/utils/inlineFormatEditor.test.ts`, `apps/web-client/src/components/admin/CampoNamtrik.test.tsx` |
| R-004 | `SentidoEditorPage.tsx`, `TaxonomiaAdminPage.tsx`, `AdminMediaUploadModal.tsx`, `AdminMediaEditModal.tsx` | `SentidoEditorPage.test.tsx`, `TaxonomiaAdminPage.test.tsx`, `AdminMediaUploadModal.test.tsx`, `AdminMediaEditModal.test.tsx` |
| R-005 | `apps/backend-service/src/shared/utils/namtrik.ts`, `PalabraRepository.ts`, `ListSentidosAdminUseCase.ts`, `equivalenciasBilingues.ts` | `namtrik.test.ts`, `PalabraRepository.test.ts`, `equivalenciasBilingues.test.ts`, `searchRankingMisak.integration.test.ts` |
| R-006 | `apps/backend-service/src/application/lexicon/ooxmlWorkbookReader.ts`, `apps/backend-service/src/application/lexicon/lexiconParser.ts` | `ooxmlWorkbookReader.test.ts`, `lexiconParser.test.ts` |
| R-007 | `namtrikInlineTokenizer.ts` (`escapeRegExp`), `.opencode/agents/reviewer.md`, `.agents/agents/reviewer/agent.md` | `pnpm agents:sync`, `pnpm agents:check`, `pnpm run ci`, `node scripts/check-bundle-size.mjs` |
