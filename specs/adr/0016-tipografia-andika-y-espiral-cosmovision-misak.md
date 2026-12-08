# ADR-0016: Tipografía `Andika` Autoalojada WOFF2-Only y Geometría Paramétrica de la Espiral Cosmovisión Misak

- **Estado:** Aceptada (actualizada `2026-12-07` post-auditoría diagnóstica)
- **Fecha:** 2026-12-06
- **Autores:** sesión arquitectónica (ratificación `cultural-gate` de `Spec 021`)
- **Sustituye a:** [`ADR-0006`](0006-tipografia-compuesta-armonizacion-grafema-namtrik.md) (pila compuesta `Spline Sans` + `local('Noto Sans')` `size-adjust: 96%`)

## Contexto

1. El [`ADR-0006`](0006-tipografia-compuesta-armonizacion-grafema-namtrik.md) resolvía la ausencia de `ɵ` (`U+0275`) y `Ɵ` (`U+019F`) en `Spline Sans` mediante una regla `@font-face` compuesta con `local('Noto Sans')` y `size-adjust: 96%`. Dicho mecanismo dependía de heurísticas de emparejamiento métrico entre dos familias distintas y seguía descargando `Spline Sans` externamente.
2. `@fontsource/andika@^5.3.1` (SIL International, licencia `OFL-1.1`) provee cobertura nativa de alta legibilidad para alfabetización y lenguas minoritarias, incluyendo nativamente `ɵ` (`U+0275`), `Ɵ` (`U+019F`), vocales acentuadas y `ñ`/`Ñ` en las cuatro variantes necesarias (`400`, `400-italic`, `700`, `700-italic`), compatible 100 % offline con PWA y CSP `font-src 'self'`.
3. Sin embargo, importar los CSS por defecto de Fontsource (`@fontsource/andika/400.css`) arrastraría todos los subconjuntos (`cyrillic`, `cyrillic-ext`, `vietnamese`) y formatos `.woff` heredados (> `1.5 MB` en precache de Workbox).
4. En el Hero de portada (`/`), la disposición en constelación flotante (`Spec 019`) ejecutaba animaciones perpetuas CSS (`misakNodeDrift`) sobre nodos con doble lectura visible (`Namtrik + Castellano`), alejándose de la geometría horaria de crecimiento de la cosmovisión Misak (`Ya → Ya tul → Tra tul → Kau ushamera → Tusrmera → Namui nu pirɵ`).

## Decisión

1. **Autoalojamiento estricto WOFF2-Only de `Andika` (`latin` + `latin-ext`):**
   - Declarar `8` reglas `@font-face` explícitas en `apps/web-client/src/index.css` importando únicamente `@fontsource/andika/files/andika-{latin,latin-ext}-{400,700}-{normal,italic}.woff2` con `unicode-range` acotado (`78.63 KiB` + `329.45 KiB` = `408.08 KiB` en precache PWA y `0 B` sobre `index-*.js`), prohibiendo la importación de hojas CSS genéricas de Fontsource que emitan `.woff` o subconjuntos ajenos.
   - Retirar `Spline Sans` de `index.html` y eliminar la regla sintética `MisakNamtrikHarmony` en `src/index.css`; conservar `Noto Sans` (pesos `400..900` e `italic` `400/600/700`) para prosa en castellano, abreviaturas y epítetos científicos (`<i lang="la">`), y definir `--font-namtrik` + `.font-namtrik` con `font-synthesis: none` (sin `font-size-adjust: from-font` ni peso `500` para no encoger ópticamente `Andika` ni sintetizar trazos).
2. **Geometría Paramétrica de la Espiral Cosmovisión Misak (Polar Hermite `C¹` exacta, anti-GPU y extensible a `N` campos):**
   - Reemplazar las coordenadas flotantes y animaciones continuas `misakNodeDrift` por `misakSpiralLayout.ts`, que posiciona los campos en sentido horario desde el centro hacia afuera (`Ya` → `Ya tul` → `Tra tul` → `Kau ushamera` → `Tusrmera` → `Namui nu pirɵ` y extensión automática para `N > 6`) calculando primero los centros `P₀..P_{N-1}` con despeje radial interno y moderación de excentricidad horizontal (`rx <= 1.55 · ry` cuando no genera colisiones), y trazando una curva polar `C¹` monótona (Hermite / Fritsch-Carlson sobre `ρ(θ)` muestreada cada `~3.5°`) sobre un único `<svg aria-hidden="true">` (`fill="none"`, `vector-effect="non-scaling-stroke"`, cero filtros CSS), pasando por el centro exacto de cada ícono activo con **`0.0 px` de desvío**.
   - Mostrar en los nodos espaciales únicamente ícono + etiqueta Namtrik (`lang="gum"`) tanto en escritorio (`1280×720`, `1366×768`, `1440×900`) como en móvil vertical (`375×667`, `390×800`, `390×844`), degradando a modo `icon-only` (`>= 48×48px`) únicamente en *landscape* bajo (`height < 280 px` / `max-height: 500px`) o anchos extremos donde las etiquetas colisionarían realmente.
3. **Renderizado científico directo (`<ScientificName />`) y marcado semántico `_texto_` (`<NamtrikInlineText />`):**
   - `<ScientificName />` envuelve directamente todo `value.trim()` en `<i lang="la" className="italic">`, eliminando heurísticas frágiles o listas cerradas de taxones.
   - `namtrikInlineTokenizer.ts` distingue `_texto_` en `kind: 'namtrik'` (`<i lang="gum" className="font-namtrik italic">`) cuando incluye `ɵ`/`Ɵ` o voz Namtrik del glosario, y `kind: 'italic'` (`<i className="italic">`) para cursivas neutras en prosa (p. ej. `_Verbena officinalis_`). La lista curada de voces sin `ɵ` actúa exclusivamente como puente temporal para el corpus `C1`–`C6` ya almacenado en texto plano en Neon; para campos futuros (`C7`+), el camino definitivo consiste en preservar las cursivas `<r><rPr><i/></rPr>` del `.xlsm` como `_texto_` desde `ooxmlWorkbookReader.ts` y habilitar el mismo marcado editorial en `/admin`.

## Consecuencias

**Positivas:**
- Eliminación total del efecto *per-character fallback* en `ɵ`/`Ɵ`, sin peticiones externas para Namtrik (PWA 100 % offline, CSP `'self'`).
- Ahorro aproximado del `~73 %` en peso tipográfico respecto al CSS completo de Fontsource (`408.08 KiB` frente a `> 1.5 MB`).
- Reducción de carga GPU en el Hero al eliminar `6` bucles infinitos `misakNodeDrift` y filtros sobre trazos vectoriales.
- Garantía matemática y E2E anti-colisión en `6` viewports y escalabilidad inmediata a futuros campos semánticos `N > 6`.

**Negativas / Mitigaciones:**
- Cada incremento futuro de peso tipográfico en `Andika` requiere añadir explícitamente las reglas `@font-face` WOFF2-only correspondientes (validado por test automatizado en `serviceWorkerConfig.test.ts`).
- La visibilidad reducida a solo Namtrik en los nodos del Hero constituye una excepción ratificada al principio `C1.3`, mitigada manteniendo `aria-label` bilingüe completo en cada nodo y la doble lectura visible en `/campos`, modales y tarjetas lexicográficas.
