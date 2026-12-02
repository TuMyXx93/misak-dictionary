---
id: 017-gestion-visual-hero-taxonomia-dam
version: 0.1.0
status: done
---

# Tareas: 017 — Gestión Visual Administrable: Hero Multi-Imagen, Taxonomía y Evolución del DAM

- **Spec**: [`spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/017-gestion-visual-hero-taxonomia-dam/spec.md)
- **Plan**: [`plan.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/017-gestion-visual-hero-taxonomia-dam/plan.md)
- **ADR**: [`0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md)

> [!NOTE]
> Ejecutar `/version-gate` antes de modificar código (Constitución C2.4). Cada tarea atómica (`T-001`–`T-035`) se delega al agente especialista indicado (`@backend`, `@frontend`, `@tester`, `@devops`, `@reviewer`) con el contexto mínimo de la tarea y su requisito asociado.

## Fase 0 — Saneamiento Crítico P0 (`R-001`–`R-005`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-001 | **[@backend]** Reconciliar `FormaNamtrik` por `id`/orden en `UpdateSentidoUseCase` (sin `deleteMany` global) y propagar `details` (`serverVersion`, `serverData`) en `AppError` y el error handler `409 VERSION_CONFLICT` de `app.ts` | R-001, R-009 | done |
| T-002 | **[@backend]** Filtrar `deletedAt: null` en `CampoSemanticoRepository.findByIdWithHierarchy()`, aplicar `PUBLIC_ONLY_RATIFIED` en nodos taxonómicos y `findHomeSlots()`, y añadir `enrichWithSlugs` en `DictionaryController.getSemanticFieldById` | R-001 | done |
| T-003 | **[@backend]** Retirar `image/svg+xml` de `MIMETYPES_IMAGEN_PERMITIDOS` (`MedioCultural.ts`), añadir rama `else` de rechazo explícito en `validateMediaFile()` (`magic-byte-validator.ts`) y rechazar esquemas inseguros/nuevas URLs externas en `AdminTaxonomiaDto.imagen` | R-003 | done |
| T-004 | **[@backend]** Autorizar `/api/admin/papelera` (`adminPapeleraRoutes.ts`) con `requireAnyPermission(['dictionary:delete', 'media:delete'])` acotando a `media_admin` exclusivamente a `nivel === 'medio'`, y endurecer `PapeleraUseCase.purgar()` para bloquear o recolectar medios/variantes asociados al purgar padres con `recordInTx` y log estructurado | R-001, R-005 | done |
| T-005 | **[@backend]** Restringir `/api/media/:uuid/stream` (`mediaRoutes.ts`, `GetMediaStreamUseCase.ts`) exclusivamente a medios `ratificado` devolviendo `404` homogéneo ante borradores, y habilitar autenticación/cookie para previews admin en `/api/admin/medios/:id/stream` con `Cache-Control: private, no-store` | R-002 | done |
| T-006 | **[@frontend]** Crear `src/utils/mediaUrl.ts` (resolución `VITE_API_URL`, URLs públicas/admin y `srcSet` WebP) y refactorizar `useLazyImage.ts` + `LazyImage.tsx` (estado `'loading' \| 'loaded' \| 'error'` ligado a `onLoad`/`onError`, `loading="lazy"`, `decoding="async"`, `<source>` diferido, retiro de `min-w-[140px]`, `objectPosition` y fallback determinista) | R-004 | done |
| T-007 | **[@frontend]** Migrar previews multimedia administrativas (`AdminMediaPage`, `SentidoEditorPage`, `AdminMediaEditModal`, `RevisionPage`) a `/api/admin/medios/:id/stream` + `LazyImage` (C3.3), habilitar `/admin/papelera` (`adminRoutes.ts`, `router/index.tsx`, `AdminLayout.tsx`, `PapeleraPage.tsx`) para `media_admin`, y añadir `webp` + plugin `cacheWillUpdate` anti-`no-store`/`private` en `vite.config.ts` | R-002, R-004, R-005 | done |
| T-008 | **[@tester]** Añadir y actualizar pruebas unitarias e integración de Fase 0 (preservación de medios al editar formas, purga sin huérfanos, acceso acotado `media_admin`, bloqueo SVG/allowlists, `404` homogéneo en borradores, guard Workbox y `LazyImage` `onLoad`/`onError`) | R-001..R-005, R-020 | done |

## Fase 1 — Fundaciones BD, `sharp` WebP y `IStorageService` Cloud-Ready (`R-006`–`R-009`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-009 | **[@backend]** Actualizar `prisma/schema.prisma` (`MedioVariante`, `HeroSlide`, `TaxonomiaMedio`, `MedioCultural.forma` `onDelete: SetNull`, `altText`/`consentimiento*`/`version`/`ultimoEditorId` en `MedioCultural`, `version` en `SystemSetting`) y crear la migración SQL idempotente `0016_gestion_visual_hero_taxonomia_dam/migration.sql` (`CHECK num_nonnulls=1`, 3 índices únicos parciales de portada, migración idempotente de FKs taxonómicas previas y seed `HOME_HERO_CONFIG`) | R-001, R-005, R-006, R-008, R-009 | done |
| T-010 | **[@backend]** Refactorizar `IStorageService` (`storage.service.ts`, sin `absolutePath`/`getAbsolutePath()`, claves `objectKey` POSIX con `putObject`/`getObjectStream`/`deleteObjects`/`headObject`), adaptar `LocalStorageAdapter` (`local-storage.service.ts`), crear `storage.factory.ts` (`STORAGE_DRIVER=local`) y añadir variables de storage en `env.ts` | R-007 | done |
| T-011 | **[@backend]** Incorporar `sharp` en `apps/backend-service/package.json` (`ADR-0012`), crear `ImageProcessingService.ts` (`limitInputPixels: 40_000_000`, `.rotate()`, strip EXIF/GPS/IPTC, dimensiones reales, 4 perfiles WebP `thumb_320`/`card_640`/`medium_1024`/`hero_1600` calidad `82`), validar compatibilidad en `apps/backend-service/Dockerfile` y crear script CLI `scripts/media-backfill-variants.ts` | R-006 | done |
| T-012 | **[@backend]** Integrar `ImageProcessingService` y `StorageFactory` en `UploadMediaUseCase`, `MedioCulturalRepository` e `IMedioCulturalRepository` (persistencia de variantes WebP, rollback `deleteObjects`, conteo de usos, OCC `version`, `ultimoEditorId` y auditoría `recordInTx`) | R-005, R-006, R-007, R-008, R-009 | done |
| T-013 | **[@backend]** Actualizar `UpdateMediaMetadataUseCase` y `RatifyMediaUseCase` (OCC `version` + `409` enriquecido, `ultimoEditorId`, R-010 solo ante diff real, `altText` obligatorio en imágenes, `posterUuid` ratificado en videos, bloqueo auto-ratificación del último editor y `recordInTx` con IP/UA) | R-005, R-009, R-018 | done |
| T-014 | **[@backend]** Ampliar `GetMediaStreamUseCase`, `sendMediaStream.ts`, `mediaRoutes.ts` y `adminMediaRoutes.ts` para servir `?v=<perfil>` con `ETag` fuerte, `Last-Modified`, `Vary: Accept`, `304`, `Range`/`If-Range` y `Cache-Control: immutable` cuando incluya `?h=<hash8>` | R-007 | done |
| T-015 | **[@tester]** Añadir pruebas unitarias e integración PostgreSQL de Fase 1 (stripping EXIF/GPS real con `sharp`, generación de 4 perfiles WebP, `LocalStorageAdapter` + `StorageFactory`, streaming `?v=`/`?h=`/`Last-Modified`, índices únicos parciales de portada y `409 VERSION_CONFLICT` en `MedioCultural`) | R-006..R-009, R-020 | done |

## Fase 2 — Hero Multi-Imagen, Transiciones, `HomeSlot`s y `/admin/portada` (`R-010`–`R-013`, `R-016`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-016 | **[@backend]** Extender `SystemSettingsService` y `adminSettingsRoutes.ts` con lectura/escritura tipada por Zod de `HOME_HERO_CONFIG` (intervalo `5..30s`, duración `250..1200ms`, estilo `crossfade\|subtle-zoom\|none`), OCC `version` y `recordInTx` con IP/UA | R-008, R-009, R-016 | done |
| T-017 | **[@backend]** Crear `HeroSlideRepository`, `ManageHeroSlidesUseCase`, `ManageHomeSlotsUseCase`, `GetHomeHeroUseCase` y registrar `adminHomeRoutes.ts` (`/api/admin/home/hero-slides*`, `/api/admin/home/slots*` reutilizando `media:write`, `settings:manage` y `taxonomy:ratify`) + endpoint público `GET /api/dictionary/home-hero` (`dictionaryRoutes.ts`, `DictionaryController.ts`) con `ETag` y `Cache-Control` | R-008, R-009, R-010, R-016 | done |
| T-018 | **[@frontend]** Retirar `IMAGES.HERO` (`lh3.googleusercontent.com`) en `assets.ts`, eliminar `<link rel="preconnect" href="https://lh3.googleusercontent.com">` en `index.html`, alojar localmente `public/brand/equipo-linguistico-misak.svg` (retirando `api.iconify.design`), y añadir tipos/hooks `ApiHomeHero`, `PublicHeroSlide`, `fetchHomeHero()` y `useHomeHero()` en `dictionaryApi.ts`, `semanticField.ts` y `useDictionary.ts` | R-010 | done |
| T-019 | **[@frontend]** Crear `useHeroRuntimeState.ts` (`IntersectionObserver`, `visibilitychange`, `prefers-reduced-motion`, pausa manual exclusiva de imágenes), corregir `useRotatingText.ts` (fijo en `"Wamtɵrmarɵpik"` bajo `prefers-reduced-motion` y pausable por visibilidad), y extender `[data-hero-paused='true']` / `[data-drift-paused='true']` en `index.css` para pausar `.misak-field-icon *` y `.misak-scroll-cue` | R-012, R-013 | done |
| T-020 | **[@frontend]** Evolucionar `HeroSection.tsx` (y limpiar `GLOBAL_CATALOG_BUTTON_CONFIG` en `semanticFields.ts`): slide 0 LCP `priority` WebP `srcSet`, precarga diferida `n+1`, lienzo atmosférico limpio sin póster embebido cuando haya 0 slides o `onError`, scrim parametrizable, controles minimalistas (`Anterior`, `Pausar/Reanudar` solo imágenes, `Siguiente` ≥ `48px`) visibles solo si `slides.length > 1`, y retiro seguro del 8.º botón «Campos semánticos» | R-010, R-011, R-012, R-013 | done |
| T-021 | **[@frontend]** Registrar ruta `/admin/portada` en `adminRoutes.ts`, `router/index.tsx`, `AdminLayout.tsx` y `vite.config.ts` (`codeSplitting: admin-home`), y añadir hooks administrativos de Hero Slides, `HOME_HERO_CONFIG` y `HomeSlot`s en `useAdmin.ts` | R-009, R-016 | done |
| T-022 | **[@frontend]** Crear `AdminPortadaPage.tsx` y subcomponentes (`HeroSlidesManager`, `HeroSlideEditorDialog`, `HeroConfigForm`, `HeroLivePreview`, `HomeSlotsManager`) con 3 pestañas accesibles, carga/vinculación DAM sin duplicación, reordenamiento drag & drop + botones `↑`/`↓` (≥ `48px`), selector visual de punto focal/scrim, vigencia, vista previa Desktop/Móvil vertical/Móvil horizontal y `ConflictoVersionDialog` | R-009, R-016 | done |
| T-023 | **[@tester]** Añadir y actualizar pruebas unitarias/integración/RTL de Fase 2 (`GET /api/dictionary/home-hero`, `ManageHeroSlidesUseCase`, `ManageHomeSlotsUseCase`, `HeroSection` con 0/1/N slides, controles solo `>1` imagen, Pausar exclusivo de imágenes, sin 8.º botón, `prefers-reduced-motion` → `"Wamtɵrmarɵpik"`, pausa GPU y `AdminPortadaPage`) | R-010..R-013, R-016, R-020 | done |

## Fase 3 — Imágenes de Referencia en Taxonomía y Evolución DAM (`R-014`, `R-015`, `R-017`, `R-018`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-024 | **[@backend]** Implementar `CampoSemanticoRepository.findSummary()` (`GET /api/dictionary/semantic-fields?view=summary`), eliminar `sentidosUbicacion` duplicado y campos internos en `conArbol()`, y proyectar `portada` y `galeria` ordenadas desde `taxonomia_medios` en todos los niveles sin contaminación en ancestros | R-014 | done |
| T-025 | **[@backend]** Actualizar `ManageTaxonomiaUseCase` (OCC `version` + `409` enriquecido, reversión R-010 al editar nodos ratificados, `recordInTx` completo y portada en `obtenerArbol()`), crear `ManageTaxonomiaMediosUseCase` y registrar `/api/admin/dictionary/taxonomia/:nivel/:id/medios*` en `adminTaxonomyRoutes.ts` | R-008, R-009, R-017 | done |
| T-026 | **[@frontend]** Extender `dictionaryApi.ts`, `semanticField.ts` y `useDictionary.ts` con `PublicVisualMedia`, `portada`/`galeria`, `fetchSemanticFieldsSummary()` y `useSemanticFieldsSummary()` | R-014 | done |
| T-027 | **[@frontend]** Integrar portadas protagonistas responsivas en `CamposIndex.tsx`, `FieldHero.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx` y `MicrofieldSubnivel.tsx` (`aspect-ratio` sin CLS, WebP `srcSet`, adaptación desktop/móvil vertical/horizontal, y exclusión estricta de `SemanticFieldIcon` cuando exista portada, manteniendo emblema SVG solo como fallback sin imagen) + `thumb_320` en `TermRow.tsx` | R-014, R-015 | done |
| T-028 | **[@frontend]** Evolucionar `SectionMediaShowcase` (`CulturalResourceRegistry.tsx`) a tira minimalista de miniaturas responsivas con retorno exacto de foco por disparador y ampliar `CulturalMediaLightbox.tsx` con navegación multi-ítem Anterior/Siguiente, contador `1 / N`, créditos culturales y licencia comunitaria Misak | R-015 | done |
| T-029 | **[@frontend]** Añadir hooks de medios taxonómicos en `useAdmin.ts`, crear `TaxonomyMediaSection.tsx` y actualizar `TaxonomiaAdminPage.tsx` retirando el input texto `imagen`, integrando gestión de portada/galería desde DAM, miniatura en árbol, botón de ratificación de nodo y `ConflictoVersionDialog` | R-003, R-009, R-017 | done |
| T-030 | **[@frontend]** Modernizar modales DAM y revisión (`AdminMediaUploadModal`, `AdminMediaEditModal`, `AdminMediaLinkExistingModal`, `MediaTaxonomyAndSentidoFields`, `mediaCatalogHelpers`, `AdminMediaPage`, `RevisionPage`): Drag & Drop + barra de progreso, `altText` obligatorio, `consentimientoComunitario`, `CampoNamtrik` en `descripcionNamtrik`, nodo destino único sin multi-FK, miniaturas WebP `thumb_320` + usos + aviso al reasignar `sentidoId`, cola de revisión Hero/nodos, `posterUrl` unificado y copy corregido de Papelera | R-018 | done |
| T-031 | **[@tester]** Añadir y actualizar pruebas unitarias/integración/RTL de Fase 3 (`?view=summary`, no duplicación en `conArbol()` ni ancestros, `ManageTaxonomiaMediosUseCase`, exclusión estricta SVG-imagen en `CamposIndex`/`FieldHero`/`SubfieldCard`/`MicrofieldCard`, `CulturalMediaLightbox` multi-ítem, `TaxonomiaAdminPage` y modales DAM) | R-014, R-015, R-017, R-018, R-020 | done |

## Fase 4 — Cierre de Seguridad HTTP/CSP, Accesibilidad y Validación Final (`R-019`, `R-020`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-032 | **[@devops]** Endurecer `apps/web-client/nginx.conf` añadiendo `Content-Security-Policy` restrictiva (sin `lh3.googleusercontent.com` ni `api.iconify.design`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` y `Cache-Control` para `/brand/*` | R-019 | done |
| T-033 | **[@frontend]** Corregir anidamiento interactivo de `<button>` dentro de `<article role="button">` en `SymbolFlipCard.tsx` y validar accesibilidad de teclado/foco en `SymbolFlipCard.test.tsx` | R-019 | done |
| T-034 | **[@tester]** Ejecutar validación integral (`CI=true pnpm run ci`, Vitest backend + integración PG, Vitest frontend + cobertura, `pnpm build:backend` y `pnpm build:web` verificando chunks aislados `admin*.js`) | R-020 | done |
| T-035 | **[@reviewer]** Ejecutar auditoría `/review` y `/check-arch` sobre los cambios de Spec `017`, completar la tabla `## Trazabilidad` de `spec.md`, actualizar `docs/CURRENT-STATE.md` y registrar cierre en Engram | R-020 | done |

## Fase 5 — Refinamiento Autoplay Hero, Controles Minimalistas y Curación Taxonómica (`R-021`–`R-023`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-036 | **[@frontend]** Corregir máquina de estados en `useHeroRuntimeState.ts` y listeners en `HeroSection.tsx`: eliminar trampa `focusin`/`mouseenter` en `<section>`, acotar pausa a `controlsRef` (solo `pointerType === 'mouse'` con `pointer: fine` e interacción real de controles), umbral `0.05` en `IntersectionObserver`, y sincronizar estado visual de pausa/reproducción con `prefers-reduced-motion` y `saveData` | R-021 | done |
| T-037 | **[@frontend]** Rediseñar controles del Hero sin cápsula ni `backdrop-blur`, siempre visibles (`≥ 2` slides), iconos delgados `opacity-75`→`100%` con `drop-shadow` estático, targets `≥ 44×44 px`, indicadores visibles en móvil y escritorio, contraste superior de título en móvil, chip sin blur y `priority` LCP solo en slide 0 | R-022 | done |
| T-038 | **[@backend]** Crear migración `0017_hero_slide_unique_medio` (`uq_hero_slides_medio_active`), validar unicidad `409 HERO_SLIDE_ALREADY_EXISTS` en `ManageHeroSlidesUseCase`, proyectar `origenTaxonomia` en `HeroSlideRepository`/serializer, `heroSlide` en `TaxonomiaMedioRepository` y filtro `origen=taxonomia` + resumen en `GET /api/admin/medios` | R-023 | done |
| T-039 | **[@frontend]** Integrar curación bidireccional Hero ↔ Taxonomía en `TaxonomyMediaSection.tsx` (*"Mostrar en Hero"* / *"Quitar del Hero"* + badge de estado) y en `HeroSlidesManager.tsx` (badges de origen taxonómico, filtro *"Desde Taxonomía"* y prevención visual de duplicados) | R-023 | done |
| T-040 | **[@tester]** Actualizar/añadir tests Vitest/RTL/backend para autoplay determinista (`h1.focus()`, táctil, mouse, viewport, visibilidad, `reduced-motion`), controles minimalistas `≥ 44px`, unicidad `409`, proyecciones `origenTaxonomia`/`heroSlide`, filtro `origen=taxonomia` y validar `ci`, `tsc`, tests y builds | R-020..R-023 | done |
