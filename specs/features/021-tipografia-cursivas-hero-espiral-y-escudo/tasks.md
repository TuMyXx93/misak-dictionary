---
id: 021-tipografia-cursivas-hero-espiral-y-escudo
spec: ./spec.md
plan: ./plan.md
version: 0.1.0
status: done
created: 2026-12-06
updated: 2026-12-08
---

# Tareas Atómicas — 021 Tipografía Andika, Cursivas, Espiral Misak y Escudo

> [!NOTE]
> Específicas y ratificadas en *cultural-gate* (`2026-12-06`). Ejecución TDD secuencial desde `T-001` hasta `T-017`.

| ID | Tarea | Requisito | Agente | Estado |
| --- | --- | --- | --- | --- |
| T-001 | Ratificar los 4 puntos del `cultural-gate` con corrección `R-006`, actualizar `spec.md`/`plan.md`/`tasks.md` a `approved` y redactar `specs/adr/0016-tipografia-andika-y-espiral-cosmovision-misak.md` (supersede `ADR-0006`) | R-001..R-010 | `architect` | done |
| T-002 | Instalar `@fontsource/andika@^5.3.1` en `apps/web-client`, configurar los `8` `@font-face` WOFF2-only (`latin` + `latin-ext`) en `src/index.css`, retirar `Spline Sans` + regla compuesta `MisakNamtrikHarmony`, añadir `Noto Sans` italic y definir `--font-namtrik`/`.font-namtrik` | R-001 | `frontend` | done |
| T-003 | Ajustar jerarquía tipográfica Namtrik > Castellano (`font-namtrik`, `lang="gum"`, escalado móvil) en `TermRow.tsx`, `SearchBox.tsx`, `FieldHero.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx` y `CamposIndex.tsx` | R-002 | `frontend` | done |
| T-004 | Implementar `namtrikInlineTokenizer.ts` y `<NamtrikInlineText />` sin `dangerouslySetInnerHTML`, con límites Unicode, detección por `[ɵƟ]`, allowlist curada y exclusión de `Guambía`/falsos positivos; cubrir con suite unitaria TDD (`namtrikInlineTokenizer.test.ts`) | R-003 | `frontend` / `tester` | done |
| T-005 | Integrar `<NamtrikInlineText />` en las vistas públicas (`TermRow`, `SearchBox`, `FieldHero`, `MicrofieldSubnivel`, `SubfieldCard`, `MicrofieldCard`, `CamposIndex`, `InfoSection`, `SymbolFlipCard`, `CreditsSection`) según decisión ratificada | R-003 | `frontend` | done |
| T-006 | Implementar `scientificNameParser.ts` y `<ScientificName />` conforme a ICN/ICZN para binomios, trinomios, rangos (`var.`, `f.`, `subsp.`), autoridades (`L.`, `Kunth`, etc.), taxones superiores (`-aceae`, `-idae`, `Lepidoptera`) y listas `;`; añadir tests TDD contra muestras reales de los `402` registros del corpus | R-004 | `frontend` / `tester` | done |
| T-007 | Integrar `<ScientificName />` en `TermRow.tsx` y `SearchBox.tsx` y actualizar tests colocados (`TermRow.test.tsx`, `SearchBox.test.tsx`) | R-004 | `frontend` / `tester` | done |
| T-008 | Actualizar `AbbreviationBadge.tsx` (`StaticAbbreviationPill` y `AbbreviationPill`) para cursiva lexicográfica real en el portal público (retirando `font-mono` y conservando WCAG 2.2 AA) + actualizar `AbbreviationBadge.test.tsx` | R-005 | `frontend` / `tester` | done |
| T-009 | Corregir `"{pageTitle} — Wamtɵrmarɵpik – Diccionario"` en `PublicLayout.tsx`/`FieldLayout.tsx`, actualizar `document.title` en `useRouteFocus.ts`/`index.html` y actualizar `HeroSection.tsx` (rotación sin `"Misak"` junto a `"Diccionario"`, `Andika`, retiro del bloque paginador de puntos manteniendo anuncio `aria-live` en navegación manual) + `HeroConfigForm.tsx` | R-006, R-008 | `frontend` | done |
| T-010 | Actualizar `PublicLayout.test.tsx`, `HeroSection.test.tsx`, `HeroConfigForm.test.tsx` y `src/test/setup.ts` para reflejar los 3 controles únicos del Hero, titular y anunciador en español | R-006, R-008 | `tester` | done |
| T-011 | Implementar `misakSpiralLayout.ts` con geometría horaria centro→afuera (`Ya → Ya tul → Tra tul → Kau ushamera → Tusrmera → Namui nu pirɵ`), cola abierta y extensión paramétrica a `N` campos + tests matemáticos unitarios de cero colisiones | R-007 | `frontend` / `tester` | done |
| T-012 | Actualizar `SemanticFieldsLayer.tsx`, `SemanticFieldButton.tsx` y `semanticFields.ts` para trazar la espiral SVG continua (`vector-effect="non-scaling-stroke"`, sin filtros GPU ni `misakNodeDrift`), renderizar solo ícono + Namtrik visible (`lang="gum"`, `aria-label` bilingüe) y degradar a `icon-only` en móvil estrecho / `landscape-compact` | R-007 | `frontend` | done |
| T-013 | Actualizar `SemanticFieldsLayer.test.tsx` y `SemanticFieldButton.test.tsx` verificando orden horario, ausencia de castellano visible, preservación de `aria-label`, modo `icon-only` y extensibilidad a `N > 6` campos | R-007 | `tester` | done |
| T-014 | Crear/ejecutar `scripts/regenerate-shield-assets.mjs` desde `.tmp-assets/escudo-misak.png` para regenerar `public/brand/escudo-misak.{png,webp}`, `favicon.ico`, `apple-touch-icon.png`, `icon-{192,512}x{192,512}.png` e `icon-maskable-{192,512}x{192,512}.png` (margen 18 %); declarar enlaces en `index.html` y limpiar `icon.svg` de `vite.config.ts` | R-009 | `frontend` | done |
| T-015 | Añadir verificación automatizada en `serviceWorkerConfig.test.ts` / test de build comprobando ausencia de `.woff` legados de `Andika` y presencia de los nuevos íconos del escudo en el manifiesto PWA | R-001, R-009 | `tester` | done |
| T-016 | Crear suite Playwright `e2e/hero-spiral-typography.spec.ts` cubriendo los `6` viewports (`1440×900`, `1024×768`, `768×1024`, `390×844`, `375×667`, `667×375`) con `boundingBox()` anti-solapamiento/anti-recorte, tap targets `>= 48px`, fuentes `Andika`, `<i lang="gum">`/`<i lang="la">`, 3 botones en Hero y `axe-core` WCAG 2.2 AA | R-010 | `tester` | done |
| T-017 | Ejecutar validación integral en entorno local (`pnpm run ci`, `pnpm agents:check`, `pnpm test:coverage --run`, `pnpm test:backend:coverage`, `pnpm build:backend`, `pnpm build:web`, `node scripts/check-bundle-size.mjs`, `pnpm test:e2e`), rellenar tabla `Trazabilidad` de `spec.md` y pasar revisión read-only `@reviewer` antes de commit | R-010 | `reviewer` / `tester` | done |
| T-018 | Corregir causa raíz de audio `404` tras `4ac46ff` copiando los 20 MP3 locales a `storage/media/audios/`, añadiendo fallback de solo lectura hacia `uploads/media` en `LocalStorageAdapter` + prueba unitaria, alineando `docker/compose*.yml` hacia `storage/media`, limpiando parches especulativos de `AudioPlayerContext.tsx` y revirtiendo `audio/mp4`+`aac` y `misak_editorial_session_hint` | Audio Fix | `backend` / `frontend` | done |
| T-019 | Eliminar `scientificNameParser.ts` y `scientificNameParser.test.ts`; simplificar `<ScientificName />` a renderizado directo en `<i lang="la" className="italic">` para todo `nombreCientifico` actual y futuro | R-004 | `frontend` / `tester` | done |
| T-020 | Promover descripciones Namtrik (`text-[15px] sm:text-base font-namtrik font-normal`, sin `font-size-adjust` ni `font-medium` en `Andika`) y refinar `_texto_` en `namtrikInlineTokenizer.ts`/`NamtrikInlineText.tsx` distinguiendo `namtrik` (`<i lang="gum">`) vs `italic` neutro (`<i className="italic">`) con nota de evolución en `ooxmlWorkbookReader.ts` para `C7`+ | R-002, R-003 | `frontend` / `tester` | done |
| T-021 | Simplificar `misakSpiralLayout.ts` a spline Catmull-Rom centrípeta → Bézier cúbica que interpola exactamente `P₀..P_{N-1}` (`0.0 px` de desvío), retirar re-clamp `[6, 94]` en `SemanticFieldButton.tsx`, preservar etiquetas Namtrik en escritorio/móvil vertical y corregir `Home.tsx` (`setPageTitle('Wamtɵrmarɵpik')`) | R-006, R-007 | `frontend` / `tester` | done |
| T-022 | Verificar HTTP `200`/`206` real en los `20/20` audios locales (`Atuall - Gallina` y catálogo completo), validar `docker compose config`, ampliar Playwright E2E (`1280×720`, `800×360`, labels visibles y desvío SVG) y ejecutar batería completa + `@reviewer` antes de commit | R-010, Audio Fix | `tester` / `reviewer` | done |
| T-023 | Refinar `misakSpiralLayout.ts` a interpolación polar `C¹` monótona (Hermite / Fritsch-Carlson sobre `ρ(θ)`, muestreo `~3.5°`, `rx <= 1.55 · ry` sin quiebre en `Ya tul`), actualizar pruebas unitarias/E2E (`10/10`) y alinear documentación pública Zero-Leak | R-007, R-010 | `frontend` / `devops` | done |
