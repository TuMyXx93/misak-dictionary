---
id: 021-tipografia-cursivas-hero-espiral-y-escudo
title: >-
  Tipografía Andika para Namtrik, cursivas lexicográficas/científicas,
  Espiral Cosmovisión Misak en Hero y Escudo sin recorte
version: 0.1.0
status: done
cultural-gate: true
created: 2026-12-06
updated: 2026-12-08
supersedes:
  - >-
    specs/archive/010-tipografia-identidad-grafema-namtrik/spec.md
    (parcial: fuente compuesta Spline Sans + local('Noto Sans') con
    size-adjust: 96% sustituida por Andika autoalojada WOFF2)
  - >-
    specs/adr/0006-tipografia-compuesta-armonizacion-grafema-namtrik.md
    (sustituido por ADR-0016 propuesto)
  - >-
    specs/features/017-gestion-visual-hero-taxonomia-dam/spec.md
    (parcial: R-012 puntos paginadores del Hero y R-016 checkbox
    showIndicators en HeroConfigForm)
  - >-
    specs/features/019-actualizacion-corpus-campos-5-6-y-constelacion-6-slots/spec.md
    (parcial: R-013 layout flotante de constelación de 6 slots sustituido por
    Espiral Cosmovisión Misak)
---

# 021 — Tipografía Andika para Namtrik, cursivas lexicográficas/científicas, Espiral Cosmovisión Misak en Hero y Escudo sin recorte

## Contexto y Evidencia Empírica (Fase 0)

El diccionario bilingüe del pueblo Misak (*Wamtɵrmarɵpik*) requiere siete mejoras visuales, lingüísticas y de identidad cultural priorizadas tras el cierre de `v0.7.1`, manteniendo **cero cambios en `data/`**, **cero migraciones SQL** y **cero conexiones o escrituras sobre Neon**:

1. **Tipografía `Andika` autoalojada (`U+0275` / `U+019F`) y jerarquía móvil:** En la versión actual, el portal descarga `Spline Sans` + `Noto Sans` desde Google Fonts y aplica una regla `@font-face` compuesta con `local('Noto Sans')` y `size-adjust: 96%` sobre los grafemas `ɵ` (`U+0275`) y `Ɵ` (`U+019F`) (`ADR-0006`). Adicionalmente, en tarjetas de resultados móviles (`360px`–`430px`), la diferencia entre el lema Namtrik (`text-lg`, `18px`) y la glosa en castellano (`text-base`, `16px`) es de apenas `2px`. La fuente `@fontsource/andika@5.3.1` (SIL International, licencia `OFL-1.1`, versión Google Fonts v27) incluye cobertura nativa de `U+019F` (`Ɵ`) y `U+0275` (`ɵ`) dentro del bloque `latin-ext` en sus 4 variantes (`400`, `400-italic`, `700`, `700-italic`) con un peso total medido de **`417,876 B` (`408.08 KiB`)** en 8 archivos `.woff2` (`latin`: `78.63 KiB`; `latin-ext`: `329.45 KiB`), `0 B` sobre `index-*.js` y `+408.08 KiB` en precache PWA si se importan exclusivamente `.woff2` con `@font-face` y `unicode-range` (evitando el *bloat* `> 1.5 MB` de los CSS por defecto de Fontsource que arrastran `.woff` heredado, `cyrillic` y `vietnamese`).
2. **Cursivas lexicográficas en prosa en castellano:** La auditoría de solo lectura sobre el libro fuente `.tmp-assets/Diccionario-25_11_2026.xlsm` (`xl/sharedStrings.xml` y las 7 hojas en columnas en castellano `C`, `SALUDOS!F` y `SALUDOS!D2`) identificó **`706` bloques en cursiva** (`472` cadenas únicas): **`414`–`420` nombres taxonómicos** (entre paréntesis y notas) y **`286`–`292` bloques culturales/lingüísticos**, liderados por **`Misak`** (`180` en cursiva de `220` totales + `1/1` `misak`), **`namtrik`** (`20` en cursiva de `28` totales + `2` parciales `'amtrik'` en `6 NAMUI NUPIRƟ!C26`) y **`Namtrik`** (`2/2`), junto a términos culturales recurrentes (`Pishau` `2`, `nakchak` `2`, `Yatul` `2`, `Kallim` `2`, `yastau` `2`) y hapax culturales en Namtrik (`wampia`, `pɵshik`, `ɵl-leik pɵshik`, `pɵrtsi`, `wamkaik`, `kapkaik`, `kalukaik`, `trikkilus`, `untakmisak`, `wasrpiu`, `kuari`, `wallikatɵ`, `michiya`, `tsatsɵ`, `kansrɵ`, `piktur`, `naksruk`, `Pientamu`, `pumpuin`, etc.). En contraste, **`Guambía` apareció `3` veces en el `.xlsm` y `0` veces en cursiva** (`0/3`), y se detectaron falsos positivos/errores tipográficos del Excel (`:`, `.`, `pi`, `wam`, `tsik`, glosas entrecomilladas en castellano). En el corpus YAML (`data/lexicon/v1/lexico.yaml` + `data/taxonomy/v1/taxonomia.yaml`), estas voces aparecen principalmente como `Misak`, `namtrik`/`Namtrik` y vocablos portadores del grafema `ɵ`/`Ɵ`.
3. **Nombres científicos ICN/ICZN y abreviaturas gramaticales:** El corpus vivo `data/lexicon/v1/lexico.yaml` contiene **`402` entradas `nombreCientifico` no nulas** (`383` únicas): `296` binomios simples (`Genus species`), `32` monotérmino (`25` taxones superiores/familias/órdenes como `Lepidoptera`, `Bromeliaceae`, `Formicidae`, `Poáceas`, `Coleópteros`, que permanecen en redonda según ICN/ICZN; `6` géneros solos como `Aloe`, `Fragaria`, `Espeletia`, que van en cursiva; `1` forma con guion `ensifera-ensifera`) y `74` compuestos complejos que combinan siglas de rango (`var.`, `f.`), autoridades botánicas/zoológicas (`L.`, `Kunth`, `(Elliott) Small`, `Humb. & Bonpl. ex Schult.`, `Vahl`, `Pers.`, `(Mutis ex L.f.) Druce`), prefijos de familia (`Asteraceae Matricaria chamomilla`) y listas separadas por `;`. Actualmente `TermRow.tsx` y `SearchBox.tsx` los muestran sin `<i>` ni `lang="la"`. Asimismo, `AbbreviationBadge.tsx` (`AbbreviationPill` y `StaticAbbreviationPill`) renderiza las abreviaturas gramaticales en `font-mono` en lugar de cursiva lexicográfica.
4. **Identidad de Hero, Espiral de Cosmovisión Misak y retiro de puntos paginadores:** Tomando como referencia gráfica el dibujo comunitario `.tmp-assets/modelo-hero.jpeg`, los 6 campos semánticos siguen la espiral horaria de crecimiento desde el centro hacia afuera: **`Ya`** (centro) → **`Ya tul`** (abajo) → **`Tra tul`** (izquierda) → **`Kau ushamera`** (arriba-izquierda) → **`Tusrmera`** (arriba-derecha) → **`Namui nu pirɵ`** (derecha), continuando la línea abierta hacia la parte inferior derecha y extensible paramétricamente a `N` campos (`Spec 019`). Los nodos del Hero deben mostrar únicamente ícono + texto en Namtrik (conservando el par bilingüe en `aria-label`), sobre una línea SVG continua y liviana en GPU, retirando los puntos paginadores del carrusel de `HeroSection.tsx` (dejando solo `Anterior`, `Pausa/Reanudar` y `Siguiente`) y corrigiendo además la cadena heredada en inglés `"{pageTitle} — Misak Dictionary"` detectada en `PublicLayout.tsx:127` y `FieldLayout.tsx:42`.
5. **Escudo Misak original sin recorte:** El archivo fuente `.tmp-assets/escudo-misak.png` mide **`942 × 933 px`** (RGBA 8-bit, relación `1.0096`), con `23.3%` de píxeles transparentes y caja opaca visible `x=[4..941]`, `y=[2..915]`: la punta del machete queda a `2px` del borde superior y la bandera toca el borde derecho (`0px`), lo que provoca recortes severos si se empaqueta directamente como ícono `maskable` en Android o en contenedores estrechos. Además, `apps/web-client/public/favicon.ico` (`270 B`), `apple-touch-icon.png` (`925 B`), `icon-{192,512}.png`, `icon-maskable-{192,512}.png` e `icon.svg` (`930 B`, trazado geométrico provisional) no corresponden al escudo oficial, y `apps/web-client/index.html` carece de etiquetas explícitas `<link rel="icon">` y `<link rel="apple-touch-icon">`.

---

## Requisitos (EARS)

- **R-001 (Fuente `Andika` autoalojada WOFF2-only para Namtrik y retirada de `Spline Sans`)** —
  1. EL SISTEMA DEBERÁ servir la familia tipográfica **`Andika`** (SIL OFL-1.1) desde `@fontsource/andika` mediante reglas `@font-face` explícitas en `apps/web-client/src/index.css` que referencien **únicamente los `8` archivos `.woff2`** de los subconjuntos `latin` y `latin-ext` en pesos `400` y `700` (estilos `normal` e `italic`), con `unicode-range` explícito y `font-display: swap`.
  2. EL SISTEMA **NO DEBERÁ** importar hojas CSS genéricas de `@fontsource/andika` (como `400.css` o `latin-400.css`) que emitan archivos `.woff` legados o subconjuntos no usados (`cyrillic`, `cyrillic-ext`, `vietnamese`) hacia `dist/assets/` y el precache de Workbox.
  3. EL SISTEMA DEBERÁ definir `--font-namtrik` con `'Andika'` como fuente primaria y actualizar `--font-display` a `'Andika', 'Noto Sans', sans-serif`, eliminando de `index.html` la carga de `Spline Sans` y eliminando de `src/index.css` la regla `@font-face` compuesta con `local('Noto Sans')` y `size-adjust: 96%` (`ADR-0006`).
  4. EL SISTEMA DEBERÁ garantizar cobertura nativa de `ɵ` (`U+0275`), `Ɵ` (`U+019F`), vocales acentuadas y `ñ`/`Ñ` en modo offline PWA y bajo CSP `font-src 'self'`, manteniendo en `index.html` únicamente `Noto Sans` (incluyendo pesos `italic` `400`, `600`, `700`) para prosa en castellano, nombres científicos y panel administrativo.

- **R-002 (Jerarquía tipográfica Namtrik > Castellano en móvil y escritorio)** —
  1. EN `TermRow.tsx` (entradas estándar y dialógicas), el lema Namtrik principal DEBERÁ renderizarse con `font-namtrik`, atributo `lang="gum"`, peso negrita (`font-bold`) y escala destacada (`text-xl sm:text-2xl leading-snug`), y las descripciones o oraciones de contexto en Namtrik (`descriptionMisak`, `respuestaNamtrikContexto`) DEBERÁN usar `text-[15px] sm:text-base font-namtrik font-normal` (`lang="gum"`, sin `font-medium` ni `font-size-adjust: from-font` que encoja `Andika`), manteniendo subordinada la glosa y explicación en castellano (`text-sm`).
  2. EN `SearchBox.tsx` (`SearchResultItem`), cada resultado DEBERÁ mostrar la forma Namtrik con `font-namtrik`, `lang="gum"` y mayor jerarquía (`text-base sm:text-lg font-bold`) sobre la glosa en castellano (`text-sm text-gray-300`).
  3. EN `CampoPage.tsx`, `FieldHero.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx`, `MicrofieldSubnivel.tsx`, `MisakWordmark.tsx`, `CulturalMediaLightbox.tsx` y `CamposIndex.tsx`, los lemas y descripciones en Namtrik DEBERÁN preservar `--font-namtrik` (`Andika` pesos `400`/`700`, `lang="gum"`) con precedencia legible sobre el castellano (Constitución C1.3).

- **R-003 (Cursivas lexicográficas automáticas y seguras para términos Namtrik y cursivas neutras en prosa)** —
  1. EL SISTEMA DEBERÁ proveer una utilidad pura de tokenización (`namtrikInlineTokenizer.ts`) y un componente React seguro (`<NamtrikInlineText />`) **sin `dangerouslySetInnerHTML`** que distinga entre `kind: 'namtrik'` (`<i lang="gum" className="font-namtrik italic">`) y `kind: 'italic'` (`<i className="italic">`) y `kind: 'plain'`.
  2. EL TOKENIZADOR DEBERÁ usar límites de palabra compatibles con Unicode (`(?<![\p{L}\p{M}])` y `(?![\p{L}\p{M}])`) y resaltar automáticamente:
     - **(a)** Marcado editorial ligero **`_término_`** (delimitado por guiones bajos en fronteras no alfanuméricas, omitiendo los guiones bajos y excluyendo identificadores `snake_case`): si el contenido interno contiene `ɵ`/`Ɵ` o alguna voz Namtrik ratificada del glosario se renderiza como `<i lang="gum" className="font-namtrik italic">`; en caso contrario (p. ej. especies secundarias en prosa como `_Verbena officinalis_`), se renderiza como cursiva neutra `<i className="italic">`.
     - **(b)** Cualquier token léxico que contenga el grafema exclusivo Namtrik `ɵ` (`U+0275`) o `Ɵ` (`U+019F`) (`[\p{L}\p{M}-]*[ɵƟ][\p{L}\p{M}-]*`), logrando cero falsos positivos en castellano.
     - **(c)** Las voces y locuciones exactas de la lista blanca puente para el corpus `C1`–`C6` almacenado en texto plano en Neon (`Misak`, `misak`, `Namtrik`, `namtrik`, `Pishau`, `nakchak`, `pillmap`, `máma`/`Máma`, `táta`/`Táta`, `kinap`, `unkua`, `Ñimpe`, etc.), excluyendo explícitamente `Guambía`, préstamos andinos y morfemas aislados ambiguos. Para futuros campos (`C7`+) la ruta definitiva preserva `<r><rPr><i/></rPr>` como `_texto_` desde `ooxmlWorkbookReader.ts` y autoría `_texto_` en `/admin`.
  3. EL SISTEMA DEBERÁ aplicar `<NamtrikInlineText />` sobre los textos descriptivos, créditos y glosas en castellano de `TermRow.tsx` (estándar y dialógico), `SearchBox.tsx`, `FieldHero.tsx`, `MicrofieldSubnivel.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx`, `CamposIndex.tsx`, `InfoSection.tsx`, `SymbolFlipCard.tsx`, `CreditsSection.tsx`, `SemanticFieldModal.tsx` y `CulturalMediaLightbox.tsx`.

- **R-004 (Renderizado científico directo en `<i lang="la">` sin heurísticas cerradas)** —
  1. EL SISTEMA DEBERÁ proveer el componente `<ScientificName />` (~14 líneas) aplicado en todos los renderizados públicos de `nombreCientifico` (`TermRow.tsx` y `SearchBox.tsx`).
  2. SIN listas cerradas de géneros ni parsers complejos, `<ScientificName />` DEBERÁ renderizar directamente todo `value.trim()` dentro de `<i lang="la" className={cn('italic', className)}>`, cubriendo de manera uniforme binomios, trinomios, autoridades (`(Mutis ex L.f.) Druce`, `Lam`, `Willd.`, `Rupr. ex Galeotti`, `Bent`), rangos superiores (`Filicopsida`, `Lepidoptera`) y cualquier registro futuro.

- **R-005 (Abreviaturas gramaticales públicas en cursiva lexicográfica)** —
  1. EN el alcance público (`TermRow.tsx`, `SearchBox.tsx` vía `AbbreviationBadge.tsx`, tanto en `AbbreviationPill` como en `StaticAbbreviationPill`), las abreviaturas gramaticales (`s.`, `v.`, `adj.`, `sn.`, etc.) DEBERÁN renderizarse en cursiva tipográfica real (`italic`, retirando `font-mono` y respetando `font-synthesis: none` mediante `Andika`/`Noto Sans` con itálica nativa).
  2. MIENTRAS permanezcan en cursiva, los badges de abreviatura DEBERÁN conservar relación de contraste WCAG 2.2 AA (`≥ 4.5:1`), área legible y operabilidad por teclado/tooltip accesible en escritorio y táctil.

- **R-006 (Identidad, títulos del Hero, título del navegador y coherencia idiomática SR)** —
  1. EN `HeroSection.tsx`, el titular principal DEBERÁ conservar la rotación de bienvenida en `Andika` suprimiendo la palabra "Misak" junto a "Diccionario" (**Opción A corregida**): `['Bienvenidos a', 'Wamtɵrmarɵpik', 'Diccionario', 'Namtrik – Castellano']` (y lector de pantalla `<span className="sr-only">Wamtɵrmarɵpik — Diccionario Namtrik – Castellano</span>`).
  2. EN `apps/web-client/index.html` y en la actualización dinámica de `document.title` (`useRouteFocus.ts`), el título del navegador DEBERÁ ser **`Wamtɵrmarɵpik – Diccionario`** en la raíz (y `{pageTitle} — Wamtɵrmarɵpik – Diccionario` en subrutas).
  3. EN `PublicLayout.tsx` y `FieldLayout.tsx`, la región viva (`<output aria-live="polite">`) DEBERÁ anunciar `{pageTitle} — Wamtɵrmarɵpik – Diccionario` en reemplazo del texto heredado en inglés `"{pageTitle} — Misak Dictionary"`.

- **R-007 (Espiral de Cosmovisión Misak en el Hero — dinámica a `N` campos, sin solapamiento y liviana en GPU)** —
  1. EN `SemanticFieldsLayer.tsx` y `SemanticFieldButton.tsx`, los nodos de campos semánticos DEBERÁN disponerse geométricamente sobre una **espiral paramétrica en sentido horario desde el centro hacia afuera**, siguiendo exactamente el orden normativo de cosmovisión (según `modelo-hero.jpeg`):
     - Índice `0`: **`Ya`** (centro de la espiral)
     - Índice `1`: **`Ya tul`** (abajo, ~6 h)
     - Índice `2`: **`Tra tul`** (izquierda, ~9 h)
     - Índice `3`: **`Kau ushamera`** (arriba-izquierda, ~10:30 h)
     - Índice `4`: **`Tusrmera`** (arriba-derecha, ~1 h)
     - Índice `5`: **`Namui nu pirɵ`** (derecha, ~3 h)
     - Terminación exacta de la línea SVG en el centro del último ícono activo (`N - 1`) trazada mediante interpolación polar `C¹` monótona (Hermite / Fritsch-Carlson sobre `ρ(θ)`) muestreada cada `~3.5°` atravesando exactamente los centros finales `P₀..P_{N-1}` (`0.0 px` de desvío en todo viewport, sin re-clamps independientes en `SemanticFieldButton.tsx` y moderando la excentricidad horizontal `rx <= 1.55 · ry` cuando no compromete colisiones), extensible dinámicamente a `N` campos futuros (`Spec 019`).
  2. EL TRAZO DE LA ESPIRAL DEBERÁ renderizarse mediante un único `<svg aria-hidden="true">` con `<path fill="none">` continuo y fino (`vector-effect="non-scaling-stroke"`), **sin** filtros CSS (`blur`, `drop-shadow` sobre el `<path>`) y **retirando** la animación perpetua de deriva `misakNodeDrift` en los nodos del Hero para evitar recálculos continuos de composición GPU.
  3. EN estado normal de la espiral, cada nodo DEBERÁ mostrar **únicamente su ícono SVG y su etiqueta en Namtrik** (`field.name`, `lang="gum"`), **sin texto en castellano visible** en la píldora, manteniendo obligatoriamente el atributo `aria-label="Explorar campo ${field.name}: ${field.nameSpanish}"` para lectores de pantalla y acceso equitativo.
  4. EL LAYOUT DE LA ESPIRAL DEBERÁ preservar visibles las etiquetas Namtrik en escritorio (`1280×720`, `1366×768`, `1440×900`) y móvil vertical (`375×667`, `390×800`, `390×844`) mediante despeje radial interno entre `Ya` y `Ya tul`, degradando a **solo ícono** (`≥ 48×48px`, `C3.2`, `C3.4`) únicamente en *landscape* bajo (`height < 280 px` / `max-height: 500px`, p. ej. `667×375`, `800×360`) o anchos extremos donde las etiquetas colisionarían realmente, garantizando `0` superposiciones entre pares de nodos y `0` recortes fuera del viewport.

- **R-008 (Retiro de puntos paginadores del carrusel en Hero con anuncio SR accesible)** —
  1. EN `HeroSection.tsx`, EL SISTEMA **NO DEBERÁ** renderizar los botones de puntos paginadores (`Mostrar imagen X de Y`). Cuando `validSlides.length > 1`, el bloque de controles mostrará **únicamente** los botones `Imagen anterior del hero`, `Pausar/Reanudar presentación de imágenes del hero` y `Siguiente imagen del hero` (todos `≥ 48×48px`), manteniendo un anuncio accesible `sr-only` con `aria-live="polite"` que comunique la posición activa (`Imagen X de Y`) exclusivamente al pulsar `Anterior` o `Siguiente`.
  2. EN `HeroConfigForm.tsx`, EL SISTEMA DEBERÁ retirar el interruptor visual de `showIndicators` del formulario administrativo, mientras `SystemSettingsService.ts` en backend mantiene la propiedad opcional `showIndicators` en el esquema Zod para garantizar compatibilidad 100 % con los registros `HOME_HERO_CONFIG` ya persistidos en Neon sin tocar SQL ni Neon.

- **R-009 (Regeneración integral del Escudo Misak sin recorte y metadatos de ícono)** —
  1. A partir de `.tmp-assets/escudo-misak.png` (`942 × 933 px` RGBA), EL SISTEMA DEBERÁ regenerar sin recortes de punta ni bordes laterales:
     - `apps/web-client/public/brand/escudo-misak.png` (`1024 × 1024 px` RGBA con lienzo cuadrado centrado y margen limpio) y `escudo-misak.webp` (alfa preservado).
     - `apps/web-client/public/favicon.ico` (multi-resolución `16×16`, `32×32`, `48×48`).
     - `apps/web-client/public/apple-touch-icon.png` (`180 × 180 px` sobre `#000000` con margen ~10 %).
     - `apps/web-client/public/icon-192x192.png` e `icon-512x512.png` (`purpose: 'any'`, fondo transparente con margen ~6 %).
     - `apps/web-client/public/icon-maskable-192x192.png` e `icon-maskable-512x512.png` (`purpose: 'maskable'` sobre fondo `#000000` con **`18 %` de zona segura por lado**, garantizando que la lanza/machete y los bordes del escudo queden dentro del círculo central seguro `64 %` en Android).
  2. EN `apps/web-client/index.html`, EL SISTEMA DEBERÁ declarar explícitamente `<link rel="icon" href="/favicon.ico" sizes="48x48">` y `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`.
  3. EN `apps/web-client/vite.config.ts`, EL SISTEMA DEBERÁ retirar `public/icon.svg` (reemplazo geométrico temporal) de `includeAssets` o sustituirlo de forma que ningún navegador ni manifiesto PWA muestre los círculos geométricos provisionales en lugar del Escudo oficial del Resguardo de Guambia.

- **R-010 (Calidad, verificación multi-viewport E2E, presupuesto PWA y protección de datos)** —
  1. TODOS los cambios DEBERÁN mantener `0` errores Biome (`pnpm run ci`), `pnpm agents:check` en verde, crecimiento del chunk `index-*.js ≤ +5 %` (`node scripts/check-bundle-size.mjs`) y una nueva suite Playwright verificando `boundingBox()` sin colisiones ni recortes, carga de fuente `Andika`, presencia de `<i lang="gum">`/`<i lang="la">`, ausencia de puntos paginadores, tap targets `≥ 48×48px` y WCAG 2.2 AA (`axe-core`) en `1440×900`, `1024×768`, `768×1024`, `390×844`, `375×667` y `667×375`.
  2. LA ENTREGA **NO DEBERÁ** modificar `data/`, crear migraciones SQL en `apps/backend-service/prisma/migrations/` ni conectarse o escribir en Neon, ni versionar jamás `.tmp-assets/`.

---

## Criterios de aceptación (Gherkin)

### AC-01 (`R-001`) — `Andika` autoalojada WOFF2-only sin `Spline Sans` ni descarga de `.woff`

```gherkin
Escenario: Fuente Andika WOFF2-only cubre U+0275 y U+019F offline sin peticiones externas ni bloat de Fontsource
  Dado que la aplicación web está compilada con Vite en apps/web-client/dist
  Cuando se inspeccionan apps/web-client/index.html y dist/assets/
  Entonces index.html no contiene referencias a Spline Sans y declara Noto Sans para español/admin
  Y dist/assets/ contiene exactamente los 8 archivos andika-{latin,latin-ext}-{400,700}-{normal,italic}-*.woff2
  Y no existen archivos andika-*.woff ni subconjuntos cyrillic o vietnamese en dist/assets/
  Y el chunk principal index-*.js cumple node scripts/check-bundle-size.mjs (<= +5 %)
  Y document.fonts confirma carga efectiva de "Andika" para caracteres ɵ (U+0275) y Ɵ (U+019F) bajo CSP font-src 'self'
```

### AC-02 (`R-002`) — Jerarquía tipográfica Namtrik sobre castellano en móvil

```gherkin
Escenario: El lema Namtrik domina visualmente a la glosa castellana en viewport móvil 360px
  Dado un usuario visualizando TermRow y SearchResultItem en un viewport de 360x740
  Cuando compara el estilo computado del lema Namtrik ([lang="gum"]) frente a la glosa en castellano
  Entonces el tamaño de fuente computado del lema Namtrik es mayor que el de la glosa en castellano (>= 1.25x en TermRow)
  Y la fuente computada del lema Namtrik inicia por "Andika" con fontWeight >= 700
```

### AC-03 (`R-003`) — Tokenización segura de cursivas culturales en castellano

```gherkin
Escenario: Palabras Misak, namtrik y voces con ɵ/Ɵ se renderizan en <i lang="gum"> sin falsos positivos
  Dado un texto castellano "El pueblo Misak habla namtrik en Guambía sobre el nakchak y pɵshik; el espíritu es pishau."
  Cuando se renderiza con <NamtrikInlineText />
  Entonces el DOM contiene elementos <i lang="gum"> únicamente para "Misak", "namtrik", "nakchak" y "pɵshik" (y términos ratificados del allowlist)
  Y la palabra "Guambía" permanece en redonda sin etiqueta <i>
  Y términos de prueba con colisión léxica castellana como "pico", "piso" o "misa" no son fragmentados ni envueltos en <i>
  Y una cadena maliciosa "<img onerror=alert(1)>" se escapa como texto plano sin dangerouslySetInnerHTML
```

### AC-04 (`R-004`) — Nombres científicos renderizados en `<i lang="la">`

```gherkin
Escenario: Renderizado científico directo de nombreCientifico en <i lang="la">
  Dado los valores reales de nombreCientifico del corpus:
    | entrada                                    |
    | Allium sativum L.                          |
    | Zea mays var. everta                       |
    | Nertera granadensis (Mutis ex L.f.) Druce  |
    | Asteraceae Matricaria chamomilla           |
    | Lepidoptera                                |
    | Filicopsida                                |
  Cuando se renderizan mediante <ScientificName /> en TermRow y SearchBox
  Entonces el valor completo normalizado (value.trim()) se envuelve en <i lang="la" className="italic">
```

### AC-05 (`R-005`) — Abreviaturas gramaticales públicas en cursiva

```gherkin
Escenario: Badges de categoría gramatical en el portal público en cursiva accesible sin font-mono
  Dado un término con forma gramatical "s." renderizado dentro de TermRow o SearchBox
  Cuando se inspecciona el badge de abreviatura en el DOM público
  Entonces presenta estilo computado font-style: italic sin clase font-mono
  Y mantiene contraste WCAG 2.2 AA (>= 4.5:1) y aria-label o descripción completa "s.: Sustantivo"
```

### AC-06 (`R-006`) — Coherencia idiomática, título `Wamtɵrmarɵpik – Diccionario` y rotación Hero sin "Misak"

```gherkin
Escenario: Región viva, document.title y titular del Hero alineados a "Wamtɵrmarɵpik – Diccionario"
  Dado un visitante navegando entre "/" y "/campos/ya"
  Cuando PublicLayout, FieldLayout o useRouteFocus actualiza el título de la página
  Entonces index.html y document.title en "/" tienen el valor exacto "Wamtɵrmarɵpik – Diccionario"
  Y la región aria-live anuncia "<título> — Wamtɵrmarɵpik – Diccionario" y nunca "Misak Dictionary"
  Y la secuencia rotativa de HeroSection es ["Bienvenidos a", "Wamtɵrmarɵpik", "Diccionario", "Namtrik – Castellano"] con tipografía Andika sin "Diccionario Misak"
```

### AC-07 (`R-007`) — Recorrido horario, trazo SVG continuo y contenido Namtrik de la Espiral

```gherkin
Escenario: Los 6 campos semánticos siguen el recorrido horario desde el centro Ya mostrando solo ícono y Namtrik
  Dado un viewport de escritorio (1440x900) con los 6 campos del corpus ordenados [Ya, Ya tul, Tra tul, Kau ushamera, Tusrmera, Namui nu pirɵ]
  Cuando se renderiza SemanticFieldsLayer dentro de HeroSection
  Entonces existe un SVG de fondo con <path fill="none"> continuo y vector-effect="non-scaling-stroke" sin filter CSS
  Y "Ya" ocupa la posición central seguida en sentido horario por "Ya tul" (inferior), "Tra tul" (izquierda), "Kau ushamera" (superior-izquierda), "Tusrmera" (superior-derecha) y "Namui nu pirɵ" (derecha)
  Y ningún nodo del Hero muestra el texto castellano visible ("La casa", "La huerta", etc.)
  Y cada botón de nodo conserva aria-label "Explorar campo <Namtrik>: <Español>" y tamaño >= 48x48px
  Y ninguno de los nodos mantiene aplicada la animación infinita misak-field-node-drift
```

### AC-08 (`R-007`) — Escalabilidad a `N` campos y degradación responsiva sin solapamientos

```gherkin
Escenario: Espiral paramétrica sin superposiciones ni recortes en múltiples viewports y con > 6 campos
  Dado el portal público cargado en Playwright en los viewports [1440x900, 1024x768, 768x1024, 390x844, 375x667, 667x375]
  Cuando se miden los boundingBox() de todos los nodos interactivos del Hero y sus elementos adyacentes (título, controles, botón de búsqueda)
  Entonces la intersección geométrica entre cualquier par de nodos es 0
  Y todos los nodos quedan completamente contenidos dentro del viewport (left >= 0, right <= width, top >= 0, bottom <= height)
  Y en orientación landscape compacta (667x375, max-height: 500px) los nodos degradan limpiamente a modo solo-ícono con tap target >= 48x48px
  Y si homeSlots devuelve 8 campos, los 8 nodos quedan posicionados a lo largo de la espiral extendida sin solaparse
```

### AC-09 (`R-008`) — Retiro de puntos paginadores del carrusel en Hero

```gherkin
Escenario: Carrusel del Hero con múltiples diapositivas muestra solo 3 botones sin puntos indicadores
  Dado que /api/dictionary/home-hero devuelve 3 diapositivas válidas
  Cuando se renderiza HeroSection
  Entonces fieldset[aria-label="Controles de imágenes del Hero"] contiene exactamente 3 botones: "Imagen anterior del hero", "Pausar/Reanudar..." y "Siguiente imagen del hero"
  Y no existe ningún botón con aria-label coincidente con "Mostrar imagen"
  Y el formulario administrativo HeroConfigForm ya no renderiza el checkbox de showIndicators mientras Neon/backend continúa aceptando JSON histórico sin error
```

### AC-10 (`R-009`) — Escudo oficial sin recorte e íconos PWA maskable seguros

```gherkin
Escenario: Escudo oficial regenerado integro en web y manifiesto PWA con zona segura maskable
  Dado el recurso fuente .tmp-assets/escudo-misak.png (942x933 RGBA)
  Cuando se inspeccionan los assets generados en apps/web-client/public/
  Entonces escudo-misak.png, escudo-misak.webp, favicon.ico, apple-touch-icon.png e icon-{192,512}x{192,512}.png reproducen el escudo completo con punta de machete y banda sin recorte
  Y icon-maskable-192x192.png e icon-maskable-512x512.png colocan el escudo centrado dentro del 64 % central sobre fondo #000000 (18 % de margen por lado)
  Y index.html declara explícitamente el enlace a favicon.ico y apple-touch-icon.png sin referenciar el icono geométrico temporal
  Y en Playwright todas las instancias visibles del escudo tienen complete === true y naturalWidth > 0
```

### AC-11 (`R-010`) — Accesibilidad WCAG 2.2 AA y reducción de movimiento

```gherkin
Escenario: Cero violaciones WCAG 2.2 AA y respeto estricto a prefers-reduced-motion
  Dado un navegador ejecutando axe-core sobre "/" y "/campos/ya" con prefers-reduced-motion: reduce y no-preference
  Cuando finaliza la auditoría automatizada
  Entonces axe-core reporta 0 violaciones críticas o serias de WCAG 2.2 AA
  Y los iconos y transiciones respetan prefers-reduced-motion (C3.1) y navegación completa por teclado (C3.4)
```

### AC-12 (`R-010`) — Integridad de corpus y cero impacto en base de datos

```gherkin
Escenario: Restricciones absolutas de datos y entorno cumplidas
  Dado el diff completo de la rama feat/021-tipografia-cursivas-hero-espiral-y-escudo frente a origin/dev
  Cuando se auditan los archivos modificados
  Entonces data/, apps/backend-service/prisma/migrations/ y .tmp-assets/ no presentan archivos modificados ni agregados en Git
  Y pnpm run ci, pnpm agents:check, vitest y playwright pasan en verde
```

---

## Decisiones Ratificadas del Cultural Gate (`2026-12-06` — Aprobado)

1. **Cursivas culturales (`R-003`):** Ratificada la regla híbrida (`[ɵƟ]` automático + lista blanca curada del `.xlsm` encabezada por `Misak`, `misak`, `Namtrik`, `namtrik` y voces culturales verificadas, con **`Guambía` siempre en redonda** y excluyendo partículas ambiguas). Aplicar `<NamtrikInlineText />` únicamente en **prosa descriptiva, glosas, definiciones, subtítulos y notas culturales** (sin forzar cursiva en títulos fijos de marca o navegación).
2. **Corrección obligatoria en Hero y `<title>` (`R-006`):** **Opción A corregida** — mantener rotación en `HeroSection.tsx` suprimiendo `"Misak"` junto a `"Diccionario"` (`['Bienvenidos a', 'Wamtɵrmarɵpik', 'Diccionario', 'Namtrik – Castellano']`) con `Andika`; `<title>` y `document.title` dinámicos a `Wamtɵrmarɵpik – Diccionario`; región `aria-live` a `"{pageTitle} — Wamtɵrmarɵpik – Diccionario"`.
3. **Excepción visual en nodos de la espiral (`R-007` vs C1.3):** Ratificado que los nodos del Hero muestren visible **únicamente ícono + nombre en Namtrik** (`lang="gum"`), preservando el par bilingüe completo en `aria-label` y en `/campos` / modales.
4. **Espiral horaria, paginadores y Escudo (`R-007`, `R-008`, `R-009`):** Ratificado el recorrido horario `Ya → Ya tul → Tra tul → Kau ushamera → Tusrmera → Namui nu pirɵ`, trazo único SVG sin filtros GPU ni `misakNodeDrift`, degradación a `icon-only` en viewports compactos/landscape, anuncio `aria-live` al navegar manualmente `Anterior`/`Siguiente` sin puntos paginadores, y regeneración completa del Escudo desde `.tmp-assets/escudo-misak.png` sin dependencia en build/CI de `.tmp-assets/`.

---

## Fuera de alcance

- Cualquier modificación de archivos fuente o corpus en `data/` (`lexico.yaml`, `taxonomia.yaml`, `home-slots.yaml`, `abreviaturas.yaml`).
- Creación de migraciones SQL o alteración del esquema Prisma.
- Conexiones, lecturas de modificación o escrituras contra Neon o almacenamiento remoto R2.
- Edición de los nombres científicos o definiciones en base de datos; el formateo ICN/ICZN y las cursivas Namtrik se resuelven determinísticamente en la capa de presentación web.
- Creación de nuevos *slots* o campos semánticos en el corpus más allá de mantener el motor paramétrico preparado para `N` campos.

---

## Trazabilidad

| Requisito | Archivos | Tests |
| --------- | -------- | ----- |
| R-001     | `apps/web-client/package.json`, `apps/web-client/src/index.css`, `apps/web-client/index.html`, `specs/adr/0016-tipografia-andika-y-espiral-cosmovision-misak.md` | `apps/web-client/src/utils/namtrikText.test.ts`, `apps/web-client/src/test/serviceWorkerConfig.test.ts`, `e2e/hero-spiral-typography.spec.ts` |
| R-002     | `apps/web-client/src/index.css`, `apps/web-client/src/components/features/semantic-fields/{TermRow,SearchBox,FieldHero,SubfieldCard,MicrofieldCard,MicrofieldSubnivel}.tsx`, `apps/web-client/src/pages/CamposIndex.tsx`, `apps/web-client/src/components/ui/CulturalMediaLightbox.tsx` | `TermRow.test.tsx`, `SearchBox.test.tsx`, `e2e/hero-spiral-typography.spec.ts` |
| R-003     | `apps/web-client/src/utils/namtrikInlineTokenizer.ts`, `apps/web-client/src/components/ui/NamtrikInlineText.tsx`, `TermRow.tsx`, `SearchBox.tsx`, `FieldHero.tsx`, `MicrofieldSubnivel.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx`, `CamposIndex.tsx`, `InfoSection.tsx`, `SymbolFlipCard.tsx`, `CreditsSection.tsx`, `SemanticFieldModal.tsx`, `CulturalMediaLightbox.tsx` | `namtrikInlineTokenizer.test.ts`, `NamtrikInlineText.test.tsx`, `TermRow.test.tsx`, `SearchBox.test.tsx`, `InfoSection.test.tsx`, `SymbolFlipCard.test.tsx`, `CamposIndex.test.tsx`, `e2e/hero-spiral-typography.spec.ts` |
| R-004     | `apps/web-client/src/components/ui/ScientificName.tsx`, `TermRow.tsx`, `SearchBox.tsx` | `ScientificName.test.tsx`, `TermRow.test.tsx`, `SearchBox.test.tsx`, `e2e/hero-spiral-typography.spec.ts` |
| R-005     | `apps/web-client/src/components/ui/AbbreviationBadge.tsx` | `AbbreviationBadge.test.tsx`, `e2e/hero-spiral-typography.spec.ts` |
| R-006     | `apps/web-client/index.html`, `apps/web-client/vite.config.ts`, `apps/web-client/src/constants/assets.ts`, `apps/web-client/src/pages/Home.tsx`, `apps/web-client/src/hooks/useRouteFocus.ts`, `apps/web-client/src/components/layouts/{PublicLayout,FieldLayout}.tsx`, `apps/web-client/src/components/sections/HeroSection.tsx`, `apps/web-client/src/test/setup.ts` | `HeroSection.test.tsx`, `Home.test.tsx`, `PublicLayout.test.tsx`, `serviceWorkerConfig.test.ts`, `e2e/hero-spiral-typography.spec.ts` |
| R-007     | `apps/web-client/src/utils/misakSpiralLayout.ts`, `apps/web-client/src/constants/semanticFields.ts`, `apps/web-client/src/components/features/semantic-fields/{SemanticFieldsLayer,SemanticFieldButton}.tsx` | `misakSpiralLayout.test.ts`, `SemanticFieldsLayer.test.tsx`, `SemanticFieldButton.test.tsx`, `e2e/hero-spiral-typography.spec.ts` |
| R-008     | `apps/web-client/src/components/sections/HeroSection.tsx`, `apps/web-client/src/components/admin/portada/HeroConfigForm.tsx` | `HeroSection.test.tsx`, `AdminPortadaPage.test.tsx`, `e2e/hero-spiral-typography.spec.ts` |
| R-009     | `scripts/regenerate-shield-assets.mjs`, `apps/web-client/public/{brand/escudo-misak.{png,webp},favicon.ico,apple-touch-icon.png,icon-{192,512}x{192,512}.png,icon-maskable-{192,512}x{192,512}.png}`, `apps/web-client/index.html`, `apps/web-client/vite.config.ts`, `SymbolFlipCard.tsx` | `serviceWorkerConfig.test.ts`, `SymbolFlipCard.test.tsx`, `e2e/hero-spiral-typography.spec.ts` |
| Audio Fix | `apps/backend-service/src/shared/storage/local-storage.service.ts`, `docker/{compose.yml,compose.prod.yml}`, `apps/web-client/src/contexts/AudioPlayerContext.tsx`, `apps/web-client/src/components/ui/AudioPlayButton.tsx`, `apps/web-client/src/components/media/{CulturalVideoPlayer,CulturalResourceRegistry}.tsx`, `apps/web-client/src/components/features/semantic-fields/TermRow.tsx` | `local-storage.service.test.ts`, `AudioPlayerContext.resilience.test.tsx`, `AudioPlayerContext.test.tsx`, `AudioPlayButton.test.tsx`, `e2e/media-performance.spec.ts` |
| R-010     | `e2e/hero-spiral-typography.spec.ts`, `e2e/media-performance.spec.ts`, `.gitignore` | `pnpm run ci` (`515` archivos, `0` errores), `pnpm agents:check` (`24` archivos), `1.491` unitarios (`701` backend en `93` suites + `790` web en `110` suites), `5/5` integración PG 18 (`32` tests), `18/18` Playwright E2E, `8/8` `.woff2` `Andika` (`0` `.woff`), `index-*.js` `81.30 kB` (`-65.65 %` vía `node scripts/check-bundle-size.mjs`) |
