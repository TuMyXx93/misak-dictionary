---
spec: 021-tipografia-cursivas-hero-espiral-y-escudo
version: 0.1.0
status: done
created: 2026-12-06
updated: 2026-12-08
---

# Plan Técnico — 021 Tipografía Andika, Cursivas, Espiral Misak y Escudo

> [!NOTE]
> Este plan técnico acompaña a [`spec.md`](./spec.md) tras la ratificación del *cultural-gate* y su cierre verificado (`status: done`), complementado por [`ADR-0016`](../../adr/0016-tipografia-andika-y-espiral-cosmovision-misak.md).

---

## Diseño

### Frente 1 — Tipografía `Andika` autoalojada WOFF2-only y Jerarquía Móvil (`R-001`, `R-002`)

1. **Selección y empaquetado controlado (`@fontsource/andika@^5.3.1`):**
   - Instalar `@fontsource/andika` en `apps/web-client/package.json`.
   - **Prohibición de CSS por defecto de Fontsource:** Importar `@fontsource/andika/400.css` emitiría `20`–`40` archivos (incluidos `cyrillic`, `cyrillic-ext`, `vietnamese` y formatos heredados `.woff` de cada peso/estilo), elevando `dist/assets/` y el precache Workbox (`globPatterns` incluye `woff,woff2`) en más de `1.5 MB`.
   - **Solución limpia WOFF2-only (`ADR-0016`):** Declarar `8` reglas `@font-face` explícitas en `apps/web-client/src/index.css` importando únicamente:
     - `@fontsource/andika/files/andika-latin-{400,700}-{normal,italic}.woff2` (`unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+FEFF, U+FFFD`, suma **`78.63 KiB`**).
     - `@fontsource/andika/files/andika-latin-ext-{400,700}-{normal,italic}.woff2` (`unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D1, U+02D7, U+02DD-02FF, U+0304, U+0308, ...`, que cubre de forma nativa **`U+019F` `Ɵ` y `U+0275` `ɵ`**, suma **`329.45 KiB`**).
   - **Impacto en presupuesto:** `0 B` sobre `apps/web-client/dist/assets/index-*.js` (`node scripts/check-bundle-size.mjs`), y `+408.08 KiB` en precache total PWA (`1912 KiB → ~2320 KiB`), con cada archivo entre `19 KiB` y `86 KiB` (< límite Workbox 2 MiB), funcionando 100 % offline y bajo `font-src 'self'`.
   - **Tokens CSS y limpieza de `ADR-0006`:**
     - Retirar `Spline Sans` del `<link>` en `apps/web-client/index.html`, conservando `Noto Sans` con pesos `ital,wght@0,400;0,500;0,600;0,700;0,900;1,400;1,600;1,700` (para texto castellano y nombres científicos en redonda/cursiva real sin síntesis artificial).
     - Eliminar las reglas `@font-face` sintéticas de `MisakNamtrikHarmony` (`local('Noto Sans')` + `size-adjust: 96%`) en `src/index.css`.
     - Actualizar `--font-display: 'Andika', 'Noto Sans', sans-serif` y `--font-namtrik: 'Andika', 'Noto Sans', sans-serif`, exponiendo también la utilidad Tailwind/CSS `.font-namtrik` para aislar lemas Namtrik (`lang="gum"`).
2. **Jerarquía tipográfica Namtrik > Castellano (`R-002`):**
   - `TermRow.tsx`: promover lema Namtrik principal a `text-xl sm:text-2xl font-bold font-namtrik leading-snug` (`20px → 24px`, `lang="gum"`) y subordinar la glosa en castellano a `text-sm sm:text-base font-medium text-white/90` (`14px → 16px`), alcanzando ratio `1.43×` en móvil (`360px`–`430px`) en lugar de `1.125×`.
   - `SearchBox.tsx` (`SearchResultItem`): promover forma Namtrik a `text-base sm:text-lg font-bold font-namtrik` (`lang="gum"`) frente a glosa castellana `text-sm text-gray-300`.
   - Encabezados bilingües de `FieldHero.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx` y `MicrofieldSubnivel.tsx`: reforzar `lang="gum"` + `font-namtrik` cuando el título primario es en Namtrik (vía `isNamtrikTitle` o estructura bilingüe existente).

---

### Frente 2 — Tokenizador `<NamtrikInlineText />` (`R-003`)

1. **Módulo puro `apps/web-client/src/utils/namtrikInlineTokenizer.ts`:**
   - Entrada: `text: string`.
   - Salida: arreglo inmutable de segmentos `Array<{ text: string; kind: 'plain' | 'namtrik' | 'italic'; isNamtrik: boolean }>`, **sin jamás generar HTML crudo** ni invocar `dangerouslySetInnerHTML`.
   - **Compilación determinista de expresión regular en 1 pasada (O(n)):**
     - Límite izquierdo y derecho Unicode (`(?<![\p{L}\p{M}])` y `(?![\p{L}\p{M}])`), 100 % soportado por `BROWSER_BASELINE` (Safari 16.4+, Chrome 111+, Firefox 128+) y Node `24` LTS.
     - Alternación priorizada de fuentes verificadas:
       1. **Marcado editorial ligero `_término_`:** (`(?<![\p{L}\p{M}\p{N}_])_(\S(?:[^_\n]*?\S)?)_(?![\p{L}\p{M}\p{N}_])`) omitiendo los guiones bajos e ignorando `snake_case`. Clasifica en `'namtrik'` (`<i lang="gum" className="font-namtrik italic">`) cuando contiene `ɵ`/`Ɵ` o voz Namtrik ratificada del glosario, y `'italic'` (`<i className="italic">`) cuando es cursiva neutra en español/latín (p. ej. `_Verbena officinalis_`).
       2. **Locuciones curadas y regla estructural `[ɵƟ]`:** locuciones exactas (`Kiship pi kuk`, `tur pusrkuap`, `Tata urek`, `kash pura`, `pulɵ pura`, `michi ya`) y cualquier token con `ɵ`/`Ɵ` (`[\p{L}\p{M}-]*[ɵƟ][\p{L}\p{M}-]*`).
       3. **Lista blanca puente para `C1`–`C6`:** vocabulario Namtrik sin `ɵ` ya persistido en texto plano en Neon (`Misak`, `Namtrik`, `Pishau`, `nakchak`, `pillmap`, `máma`/`Máma`, `táta`/`Táta`, etc.). Ruta permanente para futuros campos `C7`+: preservar `<r><rPr><i/></rPr>` como `_texto_` desde `ooxmlWorkbookReader.ts` y autoría `_texto_` en `/admin`.
     - **Exclusiones explícitas:** `Guambía`, préstamos andinos (`jigra`, `chumbe`, `anaco`, `tulpa`) y tokens aislados ambiguos (`pi`, `pura`, `taita`).
2. **Componente `apps/web-client/src/components/ui/NamtrikInlineText.tsx`:**
   - Renderiza `<Fragment>` para `'plain'`, `<i lang="gum" className="font-namtrik italic">` para `'namtrik'` y `<i className="italic">` para `'italic'`.
   - Puntos de consumo público: `TermRow.tsx`, `SearchBox.tsx`, `FieldHero.tsx`, `MicrofieldSubnivel.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx`, `CamposIndex.tsx`, `InfoSection.tsx`, `SymbolFlipCard.tsx`, `CreditsSection.tsx`, `SemanticFieldModal.tsx` y `CulturalMediaLightbox.tsx`.

---

### Frente 3 — Renderizado Científico Directo (`<ScientificName />`) y Abreviaturas en Cursiva (`R-004`, `R-005`)

1. **Componente simple `<ScientificName />` (`apps/web-client/src/components/ui/ScientificName.tsx`):**
   - Sin parser heurístico ni listas cerradas de géneros: envuelve todo `value.trim()` dentro de `<i lang="la" className={cn('italic', className)}>`, garantizando cobertura homogénea para binomios, trinomios, rangos superiores y cualquier autoridad pasada o futura.
2. **Abreviaturas gramaticales (`AbbreviationBadge.tsx`):**
   - Retirar `font-mono` en `StaticAbbreviationPill` (línea 88) y `AbbreviationPill` (línea 350) en favor de `font-sans italic font-medium` (o `font-namtrik italic` dentro de `.misak-public-scope`, usando itálica real de `Noto Sans` / `Andika` compatible con `font-synthesis: none`), conservando los tokens de contraste WCAG 2.2 AA (`STATIC_BADGE_TONE_CLASSES` / `DARK_BADGE_TONE_CLASSES` / `LIGHT_BADGE_TONE_CLASSES`) y tamaño de interacción en tooltips.

---

### Frente 4 — Hero Identidad, Espiral Paramétrica de Cosmovisión Misak y Retiro de Paginadores (`R-006`, `R-007`, `R-008`)

1. **Identidad Hero, `<title>` dinámico y corrección SR (`R-006`):**
   - Actualizar `PublicLayout.tsx:127` y `FieldLayout.tsx:42` a `{pageTitle} — Wamtɵrmarɵpik – Diccionario` (eliminando `"Misak Dictionary"`).
   - Actualizar `useRouteFocus.ts` para sincronizar `document.title` (`Wamtɵrmarɵpik – Diccionario` en raíz; `${pageTitle} — Wamtɵrmarɵpik – Diccionario` en subrutas), y actualizar `<title>` de `index.html` y `manifest.name` en `vite.config.ts`.
   - Mantener rotación estilizada en `HeroSection.tsx` suprimiendo `"Misak"` junto a `"Diccionario"` (`['Bienvenidos a', MISAK_BRAND_NAME, 'Diccionario', 'Namtrik – Castellano']`) con `Andika`, actualizando `src/test/setup.ts` (`displayText: 'Diccionario'`).
2. **Geometría paramétrica de la Espiral (`apps/web-client/src/utils/misakSpiralLayout.ts`):**
   - **Coordenadas y sentido horario desde el centro (`modelo-hero.jpeg`):**
     - Centro en área segura del escenario `(cx, cy)` (con desplazamiento ligero hacia arriba-izquierda o centrado equilibrado para despejar el FAB flotante en la esquina inferior derecha).
     - Ecuación paramétrica horaria en coordenadas de pantalla SVG (`x = cx + rx(θ)·cos(θ)`, `y = cy + ry(θ)·sin(θ)`, donde `θ = 0°` apunta a la derecha / 3h, `90°` abajo / 6h, `180°` izquierda / 9h, `270°` arriba / 12h):
       - Nodo `0` (**`Ya`**): `r = 0` → centro `(cx, cy)`.
       - Nodo `1` (**`Ya tul`**): `θ₁ = 92°` (abajo, ~6 h).
       - Nodo `2` (**`Tra tul`**): `θ₂ = 180°` (izquierda, ~9 h).
       - Nodo `3` (**`Kau ushamera`**): `θ₃ = 236°` (arriba-izquierda, ~10:30 h).
       - Nodo `4` (**`Tusrmera`**): `θ₄ = 302°` (arriba-derecha, ~1 h).
       - Nodo `5` (**`Namui nu pirɵ`**): `θ₅ = 362°` (derecha, ~3 h).
       - Despeje radial interno entre `Ya` y `Ya tul` mediante `minClearanceNorm` (con excentricidad horizontal moderada `rx <= 1.55 · ry` cuando no compromete colisiones), generando `<path d="...">` por interpolación polar `C¹` monótona (Hermite / Fritsch-Carlson sobre `ρ(θ)` muestreada cada `~3.5°`) que atraviesa cada nodo `P₀..P_{N-1}` con **`0.0 px` de desvío** y sin *re-clamps* independientes en `SemanticFieldButton.tsx`.
   - **Curva SVG de costo mínimo GPU:**
     - `<svg viewBox="0 0 W H" preserveAspectRatio="none"` calibrado por `ResizeObserver` ligero dibujando un único `<path d="..." fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.35" vectorEffect="non-scaling-stroke" strokeLinecap="round" />`.
     - **Cero** `filter: blur/drop-shadow` sobre el SVG y **retiro** de `misak-field-node-drift` de los nodos del Hero.
   - **Perfiles responsivos:**
     - `standard` (`desktop` y `tablet`): etiquetas Namtrik (`full-label` o `compact-label`, `<span lang="gum" className="font-namtrik ...">{field.name}</span>`) visibles en `1280×720`, `1366×768`, `1440×900` y `1024×768`.
     - `portrait-compact` (`width < 640px`, `375×667`, `390×800`, `390×844`): etiquetas `compact-label` visibles sin colisiones.
     - `landscape-compact` (`height < 280px` / `max-height: 500px`, p. ej. `667×375`, `800×360`): degradación limpia a `icon-only` (`>= 48×48px`, `C3.2`, `C3.4`).
3. **Retiro de puntos paginadores del carrusel (`R-008`):**
   - Eliminar el bloque `{config.showIndicators && (...)}` de `HeroSection.tsx:447-472`, manteniendo únicamente los 3 botones (`Anterior`, `Pausa/Reanudar`, `Siguiente`) junto a un `<output aria-live="polite" className="sr-only">` que anuncie `Imagen X de Y` al navegar manualmente con `Anterior`/`Siguiente`.
   - Retirar el toggle `{ key: 'showIndicators', ... }` de `HeroConfigForm.tsx:244-246`.
   - Conservar `showIndicators: z.boolean().default(true)` en `apps/backend-service/src/shared/settings/SystemSettingsService.ts` y el tipo `HomeHeroConfig` (documentado como *legacy compatibility field* ignorado por el UI público) para evitar cualquier cambio SQL o escritura en Neon.

---

### Frente 5 — Regeneración del Escudo Misak sin Recorte (`R-009`)

1. **Script idempotente de regeneración (`scripts/regenerate-shield-assets.mjs`) usando `sharp` sobre `.tmp-assets/escudo-misak.png` (`942 × 933 px`, RGBA):**
   - Calcula un lienzo cuadrado centrado de `1024 × 1024 px` con margen limpio (~`5%` por lado en variantes `brand` y `any`, `10%` en `apple-touch-icon` sobre `#000000`, y **`18%` por lado en variantes `maskable` sobre `#000000`** para que la lanza superior y el borde inferior queden holgadamente dentro del `64%` central y superen la zona segura `80%` de Android W3C).
   - Genera:
     - `apps/web-client/public/brand/escudo-misak.png` (`1024×1024` RGBA optimizado)
     - `apps/web-client/public/brand/escudo-misak.webp` (`1024×1024` WebP alta calidad con canal alfa)
     - `apps/web-client/public/apple-touch-icon.png` (`180×180` PNG sobre `#000000`)
     - `apps/web-client/public/icon-192x192.png` e `icon-512x512.png` (`any`)
     - `apps/web-client/public/icon-maskable-192x192.png` e `icon-maskable-512x512.png` (`maskable`)
     - `apps/web-client/public/favicon.ico` (contenedor ICO multi-entrada con PNGs embebidos de `16×16`, `32×32` y `48×48`).
2. **Actualización de HTML y Manifiesto PWA:**
   - En `apps/web-client/index.html`, añadir `<link rel="icon" href="/favicon.ico" sizes="48x48" />`, `<link rel="icon" type="image/png" sizes="192x192" href="/icon-192x192.png" />` y `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />`.
   - En `apps/web-client/vite.config.ts`, cambiar `includeAssets` a `['favicon.ico', 'apple-touch-icon.png']` retirando `icon.svg` del manifiesto PWA (y eliminar o actualizar el archivo placeholder `apps/web-client/public/icon.svg` según decisión técnica final).

---

### Frente 6 — Matriz Playwright Multi-Viewport (`R-010`)

Nueva spec E2E `e2e/hero-spiral-typography.spec.ts` ejecutada contra servidor local (`0` conexión Neon) verificando en **`1440×900`**, **`1024×768`**, **`768×1024`**, **`390×844`**, **`375×667`** y **`667×375` (landscape)**:
- Intersección estricta de `boundingBox()` por pares entre todos los nodos de la espiral `= 0`.
- Contención dentro del viewport (`left >= 0`, `right <= vw`, `top >= 0`, `bottom <= vh`) y `0` solapamiento con el `<h1>` del Hero, controles de carrusel y `DraggableSearchTrigger`.
- Tap target `width >= 48 && height >= 48` en todo botón interactivo del Hero (`C3.2`).
- Presencia de `<i lang="gum">` y `<i lang="la">`, fuente computada `Andika` cargada para `ɵ`/`Ɵ`, ausencia de botones de puntos indicadores, visibilidad exclusiva de ícono+Namtrik (y solo-ícono en `667×375`) y carga íntegra de imágenes del Escudo (`naturalWidth > 0`).

---

## Cambios por archivo

| Archivo | Cambio | Requisito |
| ------- | ------ | --------- |
| `apps/web-client/package.json` | Añadir dependencia `@fontsource/andika` (`^5.3.1`) | R-001 |
| `apps/web-client/index.html` | Retirar `Spline Sans`, añadir `Noto Sans` italic `400/600/700`, declarar `<link rel="icon">` y `<link rel="apple-touch-icon">` | R-001, R-006, R-009 |
| `apps/web-client/src/index.css` | Añadir 8 `@font-face` WOFF2-only (`latin` + `latin-ext`), retirar `MisakNamtrikHarmony` `size-adjust`, definir `--font-namtrik` y `.font-namtrik` | R-001, R-002 |
| `apps/web-client/src/utils/namtrikInlineTokenizer.ts` | Tokenizador Unicode `[ɵƟ]` + lista puente `C1`–`C6` + `_texto_` semántico (`namtrik` vs `italic`) sin HTML crudo | R-003 |
| `apps/web-client/src/components/ui/NamtrikInlineText.tsx` | Renderizado `<i lang="gum">` (Namtrik) e `<i className="italic">` (`_texto_` neutro) | R-003 |
| `apps/web-client/src/components/ui/ScientificName.tsx` | Renderizado directo en `<i lang="la" className="italic">` sin parser heurístico | R-004 |
| `apps/backend-service/src/shared/storage/local-storage.service.ts` | Fallback de solo lectura hacia `uploads/media` para MP3 históricos tras `4ac46ff` + alineación Docker | Audio Fix |
| `apps/web-client/src/components/ui/AbbreviationBadge.tsx` | Cambiar `font-mono` a cursiva lexicográfica real manteniendo contraste AA | R-005 |
| `apps/web-client/src/components/features/semantic-fields/TermRow.tsx` | Jerarquía móvil/desktop `text-xl sm:text-2xl` Namtrik + `<NamtrikInlineText />` + `<ScientificName />` | R-002, R-003, R-004 |
| `apps/web-client/src/components/features/semantic-fields/SearchBox.tsx` | Jerarquía `SearchResultItem` Namtrik + `<NamtrikInlineText />` + `<ScientificName />` | R-002, R-003, R-004 |
| `apps/web-client/src/components/features/semantic-fields/FieldHero.tsx` | Aplicar `<NamtrikInlineText />` en descripción castellana y refuerzo `--font-namtrik` | R-002, R-003 |
| `apps/web-client/src/components/features/semantic-fields/MicrofieldSubnivel.tsx` | Aplicar `<NamtrikInlineText />` en descripción castellana | R-003 |
| `apps/web-client/src/components/features/semantic-fields/SubfieldCard.tsx` | Aplicar `<NamtrikInlineText />` en descripciones/subtítulos | R-003 |
| `apps/web-client/src/components/features/semantic-fields/MicrofieldCard.tsx` | Aplicar `<NamtrikInlineText />` en descripciones/subtítulos | R-003 |
| `apps/web-client/src/pages/CamposIndex.tsx` | Aplicar `<NamtrikInlineText />` y `Andika` en títulos/textos culturales | R-002, R-003 |
| `apps/web-client/src/components/sections/InfoSection.tsx` | Aplicar `<NamtrikInlineText />` en texto narrativo Misak | R-003 |
| `apps/web-client/src/components/sections/SymbolFlipCard.tsx` | Aplicar `<NamtrikInlineText />` en ficha cultural y reverso | R-003 |
| `apps/web-client/src/components/sections/CreditsSection.tsx` | Aplicar `<NamtrikInlineText />` en títulos/textos culturales | R-003 |
| `apps/web-client/src/components/layouts/PublicLayout.tsx` | Corregir anuncio `aria-live`: `"{pageTitle} — Wamtɵrmarɵpik – Diccionario"` | R-006 |
| `apps/web-client/src/components/layouts/FieldLayout.tsx` | Corregir anuncio `aria-live`: `"{pageTitle} — Wamtɵrmarɵpik – Diccionario"` | R-006 |
| `apps/web-client/src/hooks/useRouteFocus.ts` | Actualizar `document.title` a `Wamtɵrmarɵpik – Diccionario` | R-006 |
| `apps/web-client/src/utils/misakSpiralLayout.ts` | Modelo matemático horario centro→afuera, `path` SVG y cálculo `N` campos | R-007 |
| `apps/web-client/src/constants/semanticFields.ts` | Conectar orden/posiciones canónicas al modelo espiral y retirar drift perpetuo Hero | R-007 |
| `apps/web-client/src/components/features/semantic-fields/SemanticFieldsLayer.tsx` | SVG continuo `non-scaling-stroke`, detección de espacio y modo degradado solo-ícono | R-007 |
| `apps/web-client/src/components/features/semantic-fields/SemanticFieldButton.tsx` | Mostrar solo ícono + Namtrik visible (`lang="gum"`), `icon-only` compacto, `aria-label` bilingüe | R-007 |
| `apps/web-client/src/components/sections/HeroSection.tsx` | Estilizado/título ratificado en Hero y retiro del bloque paginador de puntos | R-006, R-008 |
| `apps/web-client/src/components/admin/portada/HeroConfigForm.tsx` | Retiro del checkbox `showIndicators` manteniendo payload retrocompatible | R-008 |
| `apps/web-client/vite.config.ts` | Ajustar `includeAssets` retirando `icon.svg` placeholder | R-009 |
| `scripts/regenerate-shield-assets.mjs` | Script puntual reproducible con `sharp` para regenerar PNG/WebP/ICO/PWA desde `.tmp-assets/` | R-009 |
| `apps/web-client/public/brand/escudo-misak.{png,webp}` | Escudo regenerado completo sin recortes (`1024×1024`) | R-009 |
| `apps/web-client/public/{favicon.ico,apple-touch-icon.png,icon*.png}` | Favicons e íconos PWA (`any` y `maskable` 18% zona segura) regenerados | R-009 |
| `apps/web-client/src/**/*.{test.ts,test.tsx}` + `src/test/setup.ts` | Suite TDD unitaria completa y actualización de `HeroSection.test.tsx`/`SemanticFieldsLayer.test.tsx` | R-001..R-010 |
| `e2e/hero-spiral-typography.spec.ts` | Suite E2E multi-viewport de colisiones `boundingBox()`, `Andika`, cursivas, carrusel y escudo | R-010 |

---

## Contratos de UI/API

- **Backend / API / Neon (`0` cambios):**
  - `GET /api/dictionary/home-hero` y `SystemSettingsService.HomeHeroConfigSchema` conservan `showIndicators?: boolean` por retrocompatibilidad de lectura del JSON en `system_settings`. Ninguna migración SQL ni cambio de contrato HTTP.
- **Nuevos contratos de componentes frontend:**
  ```ts
  export interface NamtrikInlineTextProps {
    text: string;
    highlightFixedNames?: boolean;
    className?: string;
  }

  export interface ScientificNameProps {
    value: string;
    className?: string;
  }

  export interface SpiralPoint {
    index: number;
    xPct: number;
    yPct: number;
    angleDeg: number;
    labelPlacement: 'bottom' | 'left' | 'top-left' | 'top-right' | 'right' | 'bottom-right';
  }
  ```

---

## Decisiones tomadas (y recomendación sobre `ADR-0016`)

- **Se recomienda firmemente redactar `specs/adr/0016-tipografia-andika-y-espiral-cosmovision-misak.md`** inmediatamente tras la aprobación del `cultural-gate`, por dos razones arquitectónicas duraderas:
  1. Reemplaza formalmente al `ADR-0006` (`tipografia-compuesta-armonizacion-grafema-namtrik.md`), documentando la migración de fuente compuesta (`Spline Sans` + `local('Noto Sans')` `size-adjust: 96%`) hacia `Andika` nativa con la restricción estricta **WOFF2-only (`latin` + `latin-ext`)** que evita un *bloat* superior a `1.5 MB` en Workbox.
  2. Registra el invariante geométrico de la **Espiral Paramétrica de Cosmovisión Misak** (recorrido horario `Ya → Ya tul → Tra tul → Kau ushamera → Tusrmera → Namui nu pirɵ`, trazo único SVG sin filtros GPU ni *loops* `misakNodeDrift`, degradación `icon-only` y validación `boundingBox()`) para que futuras incorporaciones de campos semánticos `N > 6` no rompan la composición ni el presupuesto de rendimiento.

---

## Riesgos y mitigación

| Riesgo identificado en auditoría | Severidad | Mitigación técnica planificada |
| -------------------------------- | --------- | ------------------------------- |
| **Bloat de Workbox / `dist/assets/`** si se importa `@fontsource/andika/400.css` (arrastra `.woff` + `cyrillic` + `vietnamese`) | Alta | Importación directa de únicamente 8 `.woff2` (`latin` + `latin-ext`) vía `@font-face` en `src/index.css`; verificación con `ls dist/assets/*.woff*` y `node scripts/check-bundle-size.mjs`. |
| **Colisión léxica o XSS** en reemplazo de cursivas sobre definiciones en castellano | Alta | Parser puro sin HTML crudo (`<i lang="gum">`), límites `(?<![\p{L}\p{M}])`, detección automática por `[ɵƟ]`, lista blanca acotada y exclusión explícita de `Guambía` y morfemas cortos. |
| **Inconsistencia visual en `nombreCientifico` al combinar autoridades o rangos taxonómicos** | Media | Renderizado directo y determinista en `<ScientificName />` envolviendo todo `value.trim()` dentro de `<i lang="la" className="italic">`, eliminando listas cerradas o heurísticas frágiles sobre los `402` registros actuales y registros futuros. |
| **Mock global de `useRotatingText` en `apps/web-client/src/test/setup.ts`** y tests acoplados a puntos/constelación (`HeroSection.test.tsx`, `SemanticFieldsLayer.test.tsx`, `HeroConfigForm.test.tsx`) | Media | Actualizar tests existentes para alinear aserciones de `showIndicators`, nodos Namtrik-only y titular del Hero manteniendo cobertura TDD `C2.3`. |
| **Ausencia de `<link rel="icon">` / placeholder geométrico `public/icon.svg`** | Media | Declarar enlaces explícitos en `index.html`, retirar `icon.svg` de `vite.config.ts` y regenerar todo el set desde `.tmp-assets/escudo-misak.png` con `18%` de zona segura `maskable`. |
| **Recortes o colisiones de etiquetas en móvil pequeño (`360px`) / landscape (`max-height: 500px`)** | Alta | Umbrales explícitos de degradación a `icon-only` (`>= 48×48px`) y matriz automatizada Playwright `boundingBox()` en 6 viewports. |
