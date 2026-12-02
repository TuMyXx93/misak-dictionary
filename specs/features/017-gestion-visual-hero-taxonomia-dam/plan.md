# Plan Técnico: 017 — Gestión Visual Administrable: Hero Multi-Imagen, Taxonomía y Evolución del DAM

- **Feature**: `017-gestion-visual-hero-taxonomia-dam`
- **Estado**: Planificado (listo para `/sdd-tasks`)
- **Fecha**: 2026-12-01
- **Spec**: [`specs/features/017-gestion-visual-hero-taxonomia-dam/spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/017-gestion-visual-hero-taxonomia-dam/spec.md)
- **ADR**: [`specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md)

---

## Diseño

```mermaid
flowchart TD
    subgraph AdminUI["Panel Administrativo (/admin)"]
        PortadaPage["AdminPortadaPage ('/admin/portada': Hero Slides, Transiciones, HomeSlots)"]
        TaxAdmin["TaxonomiaAdminPage (Portada y Galería integrada)"]
        MediaAdmin["AdminMediaPage + Modales DAM (Upload / Edit / LinkExisting)"]
        RevPap["RevisionPage + PapeleraPage ('media_admin' acotado)"]
    end

    subgraph Backend["Fastify 5 + Clean Architecture"]
        AdminRoutes["Rutas Admin (adminHomeRoutes, adminTaxonomyRoutes, adminMediaRoutes, adminSettingsRoutes, adminPapeleraRoutes)"]
        PubRoutes["Rutas Públicas (dictionaryRoutes, mediaRoutes)"]
        Sharp["ImageProcessingService ('sharp solo WebP + strip EXIF/GPS')"]
        Storage["StorageFactory -> IStorageService ('objectKey POSIX') -> LocalStorageAdapter (listo para S3/R2 futuro)"]
    end

    subgraph DB["PostgreSQL 18 + Prisma 7 (Migración 0016)"]
        Medios["medios_culturales (+ version, ultimo_editor_id, alt_text, consentimiento)"]
        Variantes["medios_variantes ('thumb_320, card_640, medium_1024, hero_1600 WebP')"]
        HeroSlides["hero_slides ('ON DELETE RESTRICT')"]
        TaxMedios["taxonomia_medios ('CHECK num_nonnulls=1' + 3 índices únicos parciales portada)"]
        HomeCfg["home_slots + system_settings ('+ version, HOME_HERO_CONFIG')"]
    end

    subgraph PublicUI["Portal Público (web-client + Nginx + PWA)"]
        Hero["HeroSection ('LCP slide 0, precarga n+1, controles solo >1 slide, sin 8.º botón, lienzo inicial limpio')"]
        TaxUI["CamposIndex / FieldHero / SubfieldCard / MicrofieldCard / MicrofieldSubnivel ('protagonismo fotográfico sin SVG cuando hay portada')"]
        MediaUI["LazyImage ('onLoad/onError') + CulturalMediaLightbox ('multi-ítem')"]
        Edge["nginx.conf ('CSP restrictiva + Cache-Control') + Workbox ('cacheWillUpdate no-store guard')"]
    end

    PortadaPage --> AdminRoutes
    TaxAdmin --> AdminRoutes
    MediaAdmin --> AdminRoutes
    RevPap --> AdminRoutes
    AdminRoutes --> Sharp
    Sharp --> Storage
    AdminRoutes --> DB
    PubRoutes --> DB
    PubRoutes --> Storage
    Hero --> PubRoutes
    TaxUI --> PubRoutes
    MediaUI --> PubRoutes
    Edge --> Hero
    Edge --> TaxUI
```

### Arquitectura por Fases

1. **Fase 0 — Saneamiento Crítico P0 (`R-001`–`R-005`)**:
   - **Integridad de medios y filtros públicos (`R-001`)**: reconciliar `FormaNamtrik` en `UpdateSentidoUseCase` preservando `id` sin `deleteMany` destructivo; cambiar `medios_culturales.forma_id` a `ON DELETE SET NULL`; proteger `PapeleraUseCase.purgar()` bloqueando (`409`) o recolectando medios y variantes antes del borrado padre para eliminar binarios con logging estructurado y `AuditLog` transaccional; filtrar `deletedAt: null` en `CampoSemanticoRepository.findByIdWithHierarchy()` y aplicar `PUBLIC_ONLY_RATIFIED` en nodos taxonómicos y `findHomeSlots()`.
   - **Aislamiento de borradores y caché (`R-002`)**: redirigir todas las previsualizaciones administrativas hacia `/api/admin/medios/:id/stream` (`Cache-Control: private, no-store`, fuera de Workbox), responder `404` homogéneo en `/api/media/:uuid/stream` ante borradores o inexistentes, e incorporar `webp` en `workbox.globPatterns` junto a un plugin `cacheWillUpdate` que rechace `no-store`/`private`.
   - **Seguridad de ingesta (`R-003`)**: retirar `image/svg+xml` de `MIMETYPES_IMAGEN_PERMITIDOS`, añadir rama `else` de rechazo explícito en `validateMediaFile()` para tipos sin allowlist verificada (`documento`, `modelo_3d`) y bloquear esquemas inseguros o nuevas URLs externas en `AdminTaxonomiaDto.imagen`.
   - **Refactor de `LazyImage` (`R-004`)**: transición `'loading' | 'loaded' | 'error'` ligada exclusivamente a `img.onLoad`/`img.onError`, `loading="lazy"` + `decoding="async"`, `<source>` diferido en `<picture>`, retiro de `min-w-[140px] min-h-[140px]`, fallback determinista y migración de etiquetas `<img>` administrativas a `LazyImage` (Constitución C3.3).
   - **Papelera acotada y separación de funciones (`R-005`)**: habilitar `/api/admin/papelera` y `/admin/papelera` con `requireAnyPermission(['dictionary:delete', 'media:delete'])` acotando a `media_admin` solo al nivel `'medio'`; registrar `ultimoEditorId` en `MedioCultural`, impedir auto-ratificación del último editor y activar reversión R-010 solo ante cambios reales.

2. **Fase 1 — Fundaciones BD, `sharp` WebP y `IStorageService` (`R-006`–`R-009`)**:
   - Migración SQL `0016` con `medios_variantes`, `hero_slides`, `taxonomia_medios` (`CHECK num_nonnulls=1` e índices únicos parciales de portada), columnas de gobernanza/accesibilidad en `medios_culturales` y `version` en `system_settings` + seed `HOME_HERO_CONFIG`.
   - Servicio `ImageProcessingService` con `sharp` (`ADR-0012`): `limitInputPixels: 40_000_000`, `.rotate()`, strip EXIF/GPS/IPTC por defecto, extracción de dimensiones reales en servidor y generación de 4 perfiles WebP (`thumb_320`, `card_640`, `medium_1024`, `hero_1600`, `quality: 82`, `withoutEnlargement: true`), más script CLI idempotente de backfill.
   - Refactor de `IStorageService` (`putObject`, `getObjectStream`, `deleteObjects`, `headObject` sobre `objectKey` POSIX), `LocalStorageAdapter` y `StorageFactory` (`STORAGE_DRIVER=local`), dejando el puerto desacoplado para conectar un adaptador S3/Cloudflare R2 en despliegues futuros.
   - Streaming `?v=<perfil>` con `ETag` fuerte, `Last-Modified`, `Vary: Accept`, `Accept-Ranges: bytes`, `304` y `Cache-Control: immutable` cuando incluya `?h=<hash8>`.
   - Concurrencia optimista (`version` + `409 VERSION_CONFLICT` enriquecido con `serverVersion` y `serverData`) y `AuditService.recordInTx` completo en medios, Hero, taxonomía, sentidos y settings.

3. **Fase 2 — Hero Multi-Imagen, Transiciones y `HomeSlot`s (`R-010`–`R-013`, `R-016`)**:
   - Endpoints públicos (`GET /api/dictionary/home-hero` con `ETag`) y administrativos (`/api/admin/home/hero-slides`, `/api/admin/home/slots`, `/api/admin/settings/home-hero`); retiro de `IMAGES.HERO` (`lh3.googleusercontent.com`), su `<link rel="preconnect">` en `index.html` y `api.iconify.design` en `GallerySection`.
   - `HeroSection` multi-imagen: slide 0 con `LazyImage priority`, precarga diferida exclusiva de `n+1`, estado inicial limpio/atmosférico sin póster fotográfico embebido, scrim adaptable (`suave`/`medio`/`alto`), controles minimalistas (**Anterior**, **Pausar/Reanudar** exclusivo de imágenes, indicadores) **visibles únicamente cuando `slides.length > 1`**, retiro seguro del 8.º botón «Campos semánticos» (manteniendo `/campos` en `PublicHeader`), `HeroRotatingHeading` fijo en `"Wamtɵrmarɵpik"` bajo `prefers-reduced-motion`, y hook `useHeroRuntimeState` para pausa GPU/timers fuera de viewport (`IntersectionObserver`) o pestaña oculta (`visibilityState`).
   - Nuevo módulo `/admin/portada` con 3 pestañas (`Imágenes del Hero`, `Transiciones y comportamiento`, `Slots del Home`) reutilizando el catálogo RBAC existente (`media:write`, `settings:manage`, `taxonomy:ratify`), reordenamiento dual accesible (drag & drop + botones `↑`/`↓` ≥ `48px`) y vista previa en vivo Desktop 16:9 / Móvil vertical / Móvil horizontal.

4. **Fase 3 — Imágenes de Referencia en Taxonomía y Evolución DAM (`R-014`, `R-015`, `R-017`, `R-018`)**:
   - Endpoints `GET /api/dictionary/semantic-fields?view=summary` (catálogo ligero sin sentidos), limpieza de `conArbol()` (retiro de `sentidosUbicacion` duplicado y campos internos), y `/api/admin/dictionary/taxonomia/:nivel/:id/medios` para gestionar portada única y galería ordenable sin duplicación en ancestros.
   - Integración fotográfica protagonista y responsiva en `CamposIndex`, `FieldHero`, `SubfieldCard`, `MicrofieldCard`, `MicrofieldSubnivel` y `SectionMediaShowcase`, aplicando **exclusión estricta de emblemas SVG (`SemanticFieldIcon`) cuando exista portada ratificada**, más `CulturalMediaLightbox` multi-ítem con navegación Anterior/Siguiente y retorno exacto de foco.
   - Integración visual directa en `TaxonomiaAdminPage` (retiro del input URL `imagen`, ratificación de nodos y `ConflictoVersionDialog`), y modernización de `AdminMedia*Modal` (`Drag & Drop`, progreso, `altText` obligatorio, `consentimientoComunitario`, `CampoNamtrik`, miniaturas WebP en `LinkExisting`, cola de revisión Hero/nodos, `posterUrl` unificado).

5. **Fase 4 — Cierre de Seguridad HTTP, Accesibilidad y Regresión (`R-019`, `R-020`)**:
   - Cabeceras de seguridad (`Content-Security-Policy` sin terceros retirados, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) y `Cache-Control` para `/brand/*` en `nginx.conf`; corrección de botones anidados en `SymbolFlipCard`; y cobertura integral unitaria, de integración PG/Fastify y de componentes RTL sobre `R-001`–`R-019`.

---

## Cambios por archivo

### Backend (`apps/backend-service`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/backend-service/package.json` | Añadir dependencia de runtime `sharp` (`ADR-0012`) y script `media:backfill-variants` | R-006 |
| `apps/backend-service/Dockerfile` | Verificar compatibilidad de binarios nativos de `sharp` sobre `node:24.15.0-slim` | R-006 |
| `apps/backend-service/prisma/schema.prisma` | Añadir modelos `MedioVariante`, `HeroSlide`, `TaxonomiaMedio`; agregar `altText`, `consentimientoComunitario`, `consentimientoVerificado`, `version`, `ultimoEditorId`, `ultimoEditorAt` a `MedioCultural`; cambiar `MedioCultural.forma` a `onDelete: SetNull`; añadir `version` a `SystemSetting` y documentar índices parciales de `taxonomia_medios` | R-001, R-005, R-006, R-008, R-009 |
| `apps/backend-service/prisma/migrations/0016_gestion_visual_hero_taxonomia_dam/migration.sql` | Crear tablas `medios_variantes`, `hero_slides`, `taxonomia_medios` (`CHECK num_nonnulls=1` + 3 índices únicos parciales de portada + unicidad `(medio_id, nodo_id)`), migrar vínculos taxonómicos existentes por nivel más específico, alterar `medios_culturales` (`forma_id ON DELETE SET NULL`, columnas nuevas) y `system_settings.version` + seed `HOME_HERO_CONFIG` | R-001, R-005, R-006, R-008, R-009 |
| `apps/backend-service/src/shared/config/env.ts` | Añadir variables `STORAGE_DRIVER` (`'local'`), `MEDIA_STORAGE_DIR`, `MEDIA_PUBLIC_BASE_URL` opcional | R-007 |
| `apps/backend-service/src/shared/errors/AppError.ts` | Soportar propiedad estructurada `details` (`serverVersion`, `serverData`) para conflictos `409 VERSION_CONFLICT` | R-009 |
| `apps/backend-service/src/app.ts` | Exponer `serverVersion` y `serverData` en el error handler global ante `AppError` `409`; registrar `adminHomeRoutes` en `/api/admin/home`; ajustar directivas `helmet` `imgSrc` | R-009, R-016 |
| `apps/backend-service/src/shared/storage/storage.service.ts` | Refactorizar `IStorageService`: retirar `absolutePath` y `getAbsolutePath()`; definir `putObject`, `getObjectStream`, `deleteObjects` y `headObject` sobre `objectKey` POSIX | R-007 |
| `apps/backend-service/src/shared/storage/local-storage.service.ts` | Adaptar implementación local como `LocalStorageAdapter` bajo el contrato `IStorageService` desacoplado con borrado batch y guarda anti-traversal | R-007 |
| `apps/backend-service/src/shared/storage/storage.factory.ts` *(nuevo)* | Centralizar instanciación de `IStorageService` según `STORAGE_DRIVER` preparado para conectar S3/R2 en despliegues futuros | R-007 |
| `apps/backend-service/src/shared/media/ImageProcessingService.ts` *(nuevo)* | Procesar imágenes con `sharp` (`limitInputPixels: 40_000_000`, `.rotate()`, strip EXIF/GPS/IPTC, dimensiones reales, 4 perfiles WebP `quality: 82`, `withoutEnlargement: true`) | R-006 |
| `apps/backend-service/scripts/media-backfill-variants.ts` *(nuevo)* | Script CLI idempotente para sanear EXIF y generar variantes WebP de imágenes ya existentes | R-006 |
| `apps/backend-service/src/domain/entities/MedioCultural.ts` | Retirar `image/svg+xml` de `MIMETYPES_IMAGEN_PERMITIDOS`; añadir campos `altText`, `consentimiento*`, `version`, `ultimoEditorId`, `variantes` | R-003, R-005, R-006, R-008 |
| `apps/backend-service/src/shared/validation/magic-byte-validator.ts` | Retirar soporte `image/svg+xml` y añadir rama `else` de rechazo explícito en `validateMediaFile()` para tipos sin allowlist verificada | R-003 |
| `apps/backend-service/src/domain/interfaces/IMedioCulturalRepository.ts` | Extender puerto con `variantes`, `version`, `ultimoEditorId` y consultas de usos | R-005, R-006, R-008, R-009 |
| `apps/backend-service/src/infrastructure/repositories/MedioCulturalRepository.ts` | Persistir `variantes`, validar `version` con `updateMany` atómico (`deletedAt: null`), exponer conteos de uso en `HeroSlide` y `TaxonomiaMedio` | R-005, R-006, R-008, R-009 |
| `apps/backend-service/src/application/use-cases/media/UploadMediaUseCase.ts` | Integrar `ImageProcessingService`, guardar original saneado + variantes vía `putObject` con rollback `deleteObjects`, persistir dimensiones reales, `altText`, `consentimiento*` y auditoría transaccional | R-003, R-006, R-007, R-009 |
| `apps/backend-service/src/application/use-cases/media/UpdateMediaMetadataUseCase.ts` | Validar `version` (`409` enriquecido), actualizar `ultimoEditorId`/`ultimoEditorAt`, activar R-010 solo ante cambio real respecto a BD, validar `altText` y auditoría `recordInTx` | R-005, R-009, R-018 |
| `apps/backend-service/src/application/use-cases/media/RatifyMediaUseCase.ts` | Verificar `(ultimoEditorId ?? subidoPorId) !== actorUserId` (salvo `super_admin`), exigir `altText` no vacío en imágenes y `posterUuid` ratificado en videos, `recordInTx` | R-005, R-009, R-018 |
| `apps/backend-service/src/application/use-cases/media/GetMediaStreamUseCase.ts` | Resolver variante `?v=<perfil>` sobre `IStorageService`, calcular `ETag` y `Last-Modified`, separar stream público (`solo ratificado`, `404` homogéneo) y stream admin | R-002, R-007 |
| `apps/backend-service/src/presentation/helpers/sendMediaStream.ts` | Emitir `Last-Modified`, `Vary: Accept` y `Cache-Control: immutable` cuando exista `?h=<hash8>` | R-007 |
| `apps/backend-service/src/presentation/routes/mediaRoutes.ts` | Usar `StorageFactory`, restringir `/api/media/:uuid/stream` a `ratificado` (`404` homogéneo) y pasar `v`/`h` | R-002, R-007 |
| `apps/backend-service/src/api/admin/routes/adminMediaRoutes.ts` | Usar `StorageFactory`, servir `GET /api/admin/medios/:id/stream` con soporte `?v=` y `private, no-store`, aceptar `version`/`altText`/`consentimiento*` y auditoría `recordInTx` con IP/UA | R-002, R-006, R-007, R-009, R-018 |
| `apps/backend-service/src/application/use-cases/admin/UpdateSentidoUseCase.ts` | Reconciliar `FormaNamtrik` preservando `id` sin `deleteMany` destructivo y emitir `409 VERSION_CONFLICT` con `serverVersion` y `serverData` | R-001, R-009 |
| `apps/backend-service/src/application/use-cases/admin/PapeleraUseCase.ts` | Permitir filtro/restauración acotada para `media_admin`; en `purgar()`, verificar/recolectar medios y variantes de padres purgados para ejecutar `deleteObjects` con log estructurado y `recordInTx` | R-001, R-005, R-009 |
| `apps/backend-service/src/api/admin/routes/adminPapeleraRoutes.ts` | Autorizar con `requireAnyPermission(['dictionary:delete', 'media:delete'])` acotando acceso de `media_admin` a `nivel === 'medio'` | R-005 |
| `apps/backend-service/src/shared/settings/SystemSettingsService.ts` | Soportar `HOME_HERO_CONFIG` validado con Zod, validación atómica de `version` (`409`), caché TTL e invalidación + `recordInTx` | R-008, R-009, R-016 |
| `apps/backend-service/src/api/admin/routes/adminSettingsRoutes.ts` | Exponer `GET/PATCH /api/admin/settings/home-hero` (`settings:manage`) propagando `ipAddress`/`userAgent` a `SystemSettingsService` | R-008, R-009, R-016 |
| `apps/backend-service/src/infrastructure/repositories/HeroSlideRepository.ts` *(nuevo)* | Persistencia Prisma de `hero_slides` (incluyendo filtro público de vigencia, ratificación y ordenamiento `orden ASC, id ASC`) | R-008, R-009, R-010, R-016 |
| `apps/backend-service/src/application/use-cases/home/ManageHeroSlidesUseCase.ts` *(nuevo)* | CRUD, reordenamiento transaccional, ratificación (con separación de funciones) y eliminación lógica de slides con `version` (`409`) y `recordInTx` | R-008, R-009, R-016 |
| `apps/backend-service/src/application/use-cases/home/ManageHomeSlotsUseCase.ts` *(nuevo)* | Consulta y actualización administrativa de `HomeSlot` (`etiqueta`, `posicion`, `campoSemanticoId`) con `version` (`409`) y `recordInTx` | R-009, R-016 |
| `apps/backend-service/src/application/use-cases/home/GetHomeHeroUseCase.ts` *(nuevo)* | Ensamblar payload público cacheable `{ config, slides }` con variantes WebP y créditos culturales | R-010 |
| `apps/backend-service/src/api/admin/routes/adminHomeRoutes.ts` *(nuevo)* | Registrar endpoints `/api/admin/home/hero-slides*` (`media:write`, `taxonomy:ratify`) y `/api/admin/home/slots*` (`settings:manage`) | R-009, R-016 |
| `apps/backend-service/src/application/dtos/AdminTaxonomiaDto.ts` | Rechazar esquemas inseguros y nuevas URLs externas en `imagen` legacy; añadir `version` y esquemas Zod de `TaxonomiaMedio` | R-003, R-009, R-017 |
| `apps/backend-service/src/application/use-cases/admin/ManageTaxonomiaUseCase.ts` | Añadir control de `version` (`409` enriquecido), reversión R-010 en edición de nodos ratificados, `recordInTx` completo y proyección de portada en `obtenerArbol()` | R-009, R-017 |
| `apps/backend-service/src/application/use-cases/admin/ManageTaxonomiaMediosUseCase.ts` *(nuevo)* | Asignar/reemplazar portada única, agregar/reordenar galería y desvincular medios en `Campo`/`Subcampo`/`Microcampo` con `version` y `recordInTx` | R-008, R-009, R-017 |
| `apps/backend-service/src/api/admin/routes/adminTaxonomyRoutes.ts` | Exponer `/api/admin/dictionary/taxonomia/:nivel/:id/medios*` y pasar `version`, IP y UA | R-009, R-017 |
| `apps/backend-service/src/infrastructure/repositories/CampoSemanticoRepository.ts` | Filtrar `deletedAt: null` en `findByIdWithHierarchy()`; aplicar `PUBLIC_ONLY_RATIFIED` en nodos y `findHomeSlots()`; implementar `findSummary()` (`?view=summary`); eliminar `sentidosUbicacion` duplicado en `conArbol()` y proyectar `portada`/`galeria` desde `taxonomia_medios` | R-001, R-014 |
| `apps/backend-service/src/application/use-cases/dictionary/GetSemanticFieldsUseCase.ts`, `DictionaryController.ts`, `dictionaryRoutes.ts` | Añadir `GET /api/dictionary/home-hero` (con `ETag` y `Cache-Control`) y soporte `?view=summary` + `enrichWithSlugs` en `getSemanticFieldById` | R-001, R-010, R-014 |

### Frontend (`apps/web-client`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/web-client/vite.config.ts` | Añadir `webp` a `workbox.globPatterns`, añadir `cacheWillUpdate` anti-`no-store`/`private` en `/api/media/.../stream` y añadir grupo `admin-home` en `codeSplitting` | R-002 |
| `apps/web-client/nginx.conf` | Emitir `Content-Security-Policy` restrictiva, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy` y `Cache-Control` para `/brand/*` | R-019 |
| `apps/web-client/index.html` | Eliminar `<link rel="preconnect" href="https://lh3.googleusercontent.com" crossorigin />` | R-010 |
| `apps/web-client/src/constants/assets.ts` y `apps/web-client/public/brand/equipo-linguistico-misak.svg` *(nuevo)* | Retirar `IMAGES.HERO` (`lh3.googleusercontent.com`) y alojar localmente el ícono de `GallerySection` (retirando `api.iconify.design`) | R-010 |
| `apps/web-client/src/utils/mediaUrl.ts` *(nuevo)* | Construir URLs públicas (`/api/media/:uuid/stream?v=...&h=...`), URLs admin (`/api/admin/medios/:id/stream?v=...`) con `VITE_API_URL` y cadenas `srcSet` WebP | R-002, R-004, R-007 |
| `apps/web-client/src/hooks/useLazyImage.ts` y `apps/web-client/src/components/ui/LazyImage.tsx` | Estado real `'loading' \| 'loaded' \| 'error'` ligado a `onLoad`/`onError`, `loading="lazy"` + `decoding="async"`, `<source>` diferido, retiro de `min-w-[140px]`, fallback determinista, `objectPosition` y `srcSet`/`sizes` | R-004 |
| `apps/web-client/src/hooks/useHeroRuntimeState.ts` *(nuevo)* y `apps/web-client/src/hooks/useRotatingText.ts` | Hook unificado (`IntersectionObserver`, `visibilitychange`, `prefers-reduced-motion`, pausa manual exclusiva de imágenes); fijar `HeroRotatingHeading` en `"Wamtɵrmarɵpik"` bajo `prefers-reduced-motion` y pausarlo fuera de viewport/pestaña oculta | R-012, R-013 |
| `apps/web-client/src/components/sections/HeroSection.tsx` y `apps/web-client/src/index.css` | Consumir `useHomeHero()`, slide 0 LCP, precarga diferida `n+1`, lienzo inicial limpio sin póster embebido, scrim parametrizable, controles minimalistas visibles **solo si `slides.length > 1`** (Pausar exclusivo de imágenes), retiro del 8.º botón «Campos semánticos», y pausa CSS de `.misak-field-icon *` y `.misak-scroll-cue` en `[data-hero-paused='true']` / `[data-drift-paused='true']` | R-010, R-011, R-012, R-013 |
| `apps/web-client/src/constants/semanticFields.ts` | Retirar `GLOBAL_CATALOG_BUTTON_CONFIG` si queda sin consumidores | R-012 |
| `apps/web-client/src/components/sections/SymbolFlipCard.tsx` | Eliminar anidamiento de `<button>` dentro de `<article role="button">` | R-019 |
| `apps/web-client/src/services/dictionaryApi.ts`, `apps/web-client/src/types/semanticField.ts`, `apps/web-client/src/hooks/useDictionary.ts` | Tipar `ApiHomeHero`, `PublicVisualMedia`, `portada`/`galeria`; añadir `fetchHomeHero()`, `fetchSemanticFieldsSummary()`, `useHomeHero()` y `useSemanticFieldsSummary()` | R-010, R-014 |
| `apps/web-client/src/pages/CamposIndex.tsx` | Consumir `useSemanticFieldsSummary()`; renderizar tarjeta minimalista con fotografía protagonista responsiva (**sin `SemanticFieldIcon` cuando exista portada**, manteniendo emblema SVG como fallback sin imagen) | R-014, R-015 |
| `apps/web-client/src/components/features/semantic-fields/FieldHero.tsx` | Renderizar fotografía de portada protagonista responsiva (`priority={true}`) **ocultando `SemanticFieldIcon` cuando exista portada** y abriendo `CulturalMediaLightbox` multi-ítem | R-015 |
| `apps/web-client/src/components/features/semantic-fields/{SubfieldCard,MicrofieldCard,MicrofieldSubnivel,TermRow}.tsx` | Integrar portadas y galerías responsivas (desktop, móvil vertical y horizontal) sin emblemas SVG junto a imágenes, usar `thumb_320` en `TermRow` y habilitar lightbox multi-ítem | R-004, R-015 |
| `apps/web-client/src/components/media/CulturalResourceRegistry.tsx` y `apps/web-client/src/components/ui/CulturalMediaLightbox.tsx` | Reemplazar chips textuales por tira minimalista de miniaturas con retorno de foco exacto por disparador; agregar navegación Anterior/Siguiente, contador `1 / N` y créditos en `CulturalMediaLightbox` | R-015 |
| `apps/web-client/src/shared/adminRoutes.ts`, `apps/web-client/src/router/index.tsx`, `apps/web-client/src/components/admin/AdminLayout.tsx` | Registrar `/admin/portada` (`media:write \| settings:manage \| taxonomy:ratify`) en rutas y sidebar; actualizar `/admin/papelera` con `anyOfPermissions: [dictionary:delete, media:delete]` | R-005, R-016 |
| `apps/web-client/src/hooks/useAdmin.ts` | Añadir hooks de `hero-slides`, `home-hero` settings, `home-slots`, `taxonomia/:nivel/:id/medios` y extracción de `serverVersion`/`serverData` en errores `409` | R-009, R-016, R-017 |
| `apps/web-client/src/pages/admin/AdminPortadaPage.tsx` *(nuevo)* y `apps/web-client/src/components/admin/portada/{HeroSlidesManager,HeroSlideEditorDialog,HeroConfigForm,HeroLivePreview,HomeSlotsManager}.tsx` *(nuevos)* | Módulo `/admin/portada` con 3 pestañas accesibles, carga/vinculación DAM, reordenamiento drag & drop + botones `↑`/`↓` (≥ `48px`), selector de punto focal, scrim, vigencia y simulador responsivo | R-016 |
| `apps/web-client/src/pages/admin/TaxonomiaAdminPage.tsx` y `apps/web-client/src/components/admin/TaxonomyMediaSection.tsx` *(nuevo)* | Retirar input URL `imagen`, integrar gestión de portada/galería desde DAM, miniatura de portada en árbol, botón de ratificación de nodo y `ConflictoVersionDialog` | R-003, R-009, R-017 |
| `apps/web-client/src/components/admin/{AdminMediaUploadModal,AdminMediaEditModal,AdminMediaLinkExistingModal,MediaTaxonomyAndSentidoFields,mediaCatalogHelpers}.tsx` | Zona Drag & Drop + progreso, `altText` obligatorio, `consentimientoComunitario`, `CampoNamtrik` en `descripcionNamtrik`, envío único de nodo destino sin multi-FK, miniaturas WebP en `LinkExisting` + usos + confirmación de reasignación, y migración a `LazyImage` + `posterUrl` unificado | R-002, R-004, R-018 |
| `apps/web-client/src/pages/admin/{AdminMediaPage,SentidoEditorPage,RevisionPage,PapeleraPage}.tsx` | Previews vía `/api/admin/medios/:id/stream` + `LazyImage`, copy corregido de borrado a Papelera, cola de revisión para slides Hero y nodos taxonómicos, y vista Papelera acotada para `media_admin` | R-002, R-004, R-005, R-018 |
| `apps/backend-service/src/**/*.test.ts`, `apps/backend-service/integration/**/*.test.ts`, `apps/web-client/src/**/*.test.tsx` | Suites unitarias, integración PostgreSQL/Fastify y componentes RTL cubriendo `R-001`..`R-019` | R-020 |

---

## Contratos de UI/API

### 1. Esquemas Zod y Contratos HTTP Backend

#### Configuración Global del Hero (`HOME_HERO_CONFIG`)
- **`HomeHeroConfigSchema`**:
  - `autoRotateEnabled`: `z.boolean()`
  - `intervalSeconds`: `z.number().int().min(5).max(30)`
  - `transitionDurationMs`: `z.number().int().min(250).max(1200)`
  - `transitionStyle`: `z.enum(['crossfade', 'subtle-zoom', 'none'])`
  - `pauseOnHoverOrFocus`: `z.boolean()`
  - `showIndicators`: `z.boolean()`
  - `showCreditsChip`: `z.boolean()`
- **`UpdateHomeHeroConfigSchema`** (body `PATCH /api/admin/settings/home-hero`): campos de `HomeHeroConfigSchema.partial()` + `version: z.number().int().min(1)`.

#### Slides del Hero (`hero_slides`)
- **`CreateHeroSlideSchema`**:
  - `medioId`: `z.string().regex(/^\d+$/)`
  - `orden`: `z.number().int().min(0).optional()`
  - `activo`: `z.boolean().default(true)`
  - `altTextOverride`: `z.string().trim().max(300).nullable().optional()`
  - `tituloCortoNamtrik`: `z.string().trim().max(120).nullable().optional()`
  - `tituloCortoEspanol`: `z.string().trim().max(120).nullable().optional()`
  - `focalX` / `focalY` / `mobileFocalX` / `mobileFocalY`: `z.number().int().min(0).max(100).default(50)`
  - `scrimIntensity`: `z.enum(['suave', 'medio', 'alto']).default('medio')`
  - `vigenteDesde` / `vigenteHasta`: `z.string().datetime().nullable().optional()` con refinamiento `vigenteHasta > vigenteDesde`
- **`UpdateHeroSlideSchema`**: campos editables de `CreateHeroSlideSchema.omit({ medioId: true }).partial()` + `version: z.number().int().min(1)`.
- **`ReorderHeroSlidesSchema`**: `{ items: z.array(z.object({ id: z.string().regex(/^\d+$/), orden: z.number().int().min(0), version: z.number().int().min(1) })).min(1) }`.

#### Medios en Taxonomía (`taxonomia_medios`) y `HomeSlot`
- **`AssignTaxonomyMediaSchema`**: `{ medioId: z.string().regex(/^\d+$/), rol: z.enum(['portada', 'galeria']), focalX: z.number().int().min(0).max(100).default(50), focalY: z.number().int().min(0).max(100).default(50), orden: z.number().int().min(0).optional(), nodeVersion: z.number().int().min(1).optional() }`.
- **`ReorderTaxonomyMediaSchema`**: `{ items: z.array(z.object({ id: z.string().regex(/^\d+$/), orden: z.number().int().min(0), version: z.number().int().min(1) })).min(1) }`.
- **`UpdateHomeSlotSchema`**: `{ etiqueta: z.string().trim().min(1).max(80).optional(), posicion: z.number().int().min(0).optional(), campoSemanticoId: z.string().regex(/^\d+$/).nullable().optional(), version: z.number().int().min(1) }`.

#### Catálogo de Endpoints

| Método y Ruta | Autorización | Payload / Query | Respuesta clave |
| --- | --- | --- | --- |
| `GET /api/dictionary/home-hero` | Pública (`ETag` + `max-age=60, stale-while-revalidate=300`) | — | `{ config: HomeHeroConfig, slides: PublicHeroSlide[] }` |
| `GET /api/dictionary/semantic-fields?view=summary` | Pública | `view?: 'summary' \| 'full'` | `SemanticFieldSummaryApi[]` (`portada`, `_count`, sin léxico) |
| `GET /api/media/:uuid/stream` | Pública (`solo ratificado`; `404` homogéneo si borrador) | `?v=thumb_320\|card_640\|medium_1024\|hero_1600`, `?h=<hash8>`, `?download=1` | Stream binario `image/webp` o original, `ETag`, `Last-Modified`, `Vary: Accept` |
| `GET /api/admin/medios/:id/stream` | `media:read` (`no-store`) | `?v=<perfil>` | Stream binario autenticado para borradores/ratificados |
| `GET / POST /api/admin/home/hero-slides` | `media:read` / `media:write` | `CreateHeroSlideSchema` | Lista ordenada / slide creado (`201`) |
| `PATCH / DELETE /api/admin/home/hero-slides/:id` | `media:write` | `UpdateHeroSlideSchema` / `version` | Slide actualizado / `204` |
| `POST /api/admin/home/hero-slides/:id/ratificar` | `taxonomy:ratify` | `{ version }` | Slide `ratificado` (o `409 SELF_RATIFICATION_FORBIDDEN` / `VERSION_CONFLICT`) |
| `PUT /api/admin/home/hero-slides/reordenar` | `media:write` | `ReorderHeroSlidesSchema` | Lista reordenada |
| `GET / PATCH /api/admin/settings/home-hero` | `settings:manage` | `UpdateHomeHeroConfigSchema` | `{ config, version, updatedAt }` |
| `GET /api/admin/home/slots` · `PATCH /api/admin/home/slots/:id` | `settings:manage` | `UpdateHomeSlotSchema` | Slots con campo asociado y `version` |
| `GET / POST /api/admin/dictionary/taxonomia/:nivel/:id/medios` | `dictionary:read \| media:read` / `media:write \| dictionary:write` | `AssignTaxonomyMediaSchema` | `{ portada, galeria }` |
| `PATCH / DELETE /api/admin/dictionary/taxonomia/:nivel/:id/medios/:vinculoId` | `media:write \| dictionary:write` | `{ rol?, focalX?, focalY?, version }` | Vínculo actualizado / desvinculado |
| `PUT /api/admin/dictionary/taxonomia/:nivel/:id/medios/reordenar` | `media:write \| dictionary:write` | `ReorderTaxonomyMediaSchema` | Galería reordenada |

- **Shape estándar `409 VERSION_CONFLICT`**: `{ statusCode: 409, error: 'Conflict', code: 'VERSION_CONFLICT', message: string, serverVersion: number, serverData: Record<string, unknown> }`.

### 2. Contratos de Dominio, Almacenamiento y DTO Público de Imagen

- **`IStorageService`** (`putObject`, `getObjectStream`, `deleteObjects`, `headObject`):
  - Opera únicamente sobre claves POSIX (`objectKey`), p. ej. `media/imagenes/2026/12/<uuid>/original.webp` y `media/imagenes/2026/12/<uuid>/card_640.webp`.
- **`PublicVisualMedia`**:
  - `{ id: string; uuid: string; altText: string; anchoPx: number | null; altoPx: number | null; focalX: number; focalY: number; fallbackUrl: string; variants: Array<{ perfil: 'thumb_320' | 'card_640' | 'medium_1024' | 'hero_1600'; width: number; url: string; mimetype: 'image/webp' }>; creditos: { autor: string | null; variante: string | null; licencia: string; descripcionNamtrik: string | null; descripcionEspanol: string | null } }`.
- **`PublicHeroSlide`**:
  - `PublicVisualMedia` + `{ slideId: string; orden: number; mobileFocalX: number; mobileFocalY: number; scrimIntensity: 'suave' | 'medio' | 'alto'; tituloCortoNamtrik: string | null; tituloCortoEspanol: string | null }`.

### 3. Contratos de Componentes UI (`apps/web-client`)

- **`LazyImageProps`**: conserva props actuales y añade `objectPosition?: string`, `fallback?: ReactNode`, `onLoadComplete?: () => void`, `onErrorFallback?: () => void`.
- **`HeroSection`**: consume `useHomeHero()` y `useHeroRuntimeState(sectionRef)`; estado `slides.length === 0` renderiza únicamente lienzo atmosférico limpio (sin póster); `slides.length === 1` renderiza slide 0 sin controles; `slides.length > 1` habilita controles minimalistas (Anterior, Pausar/Reanudar exclusivo de imágenes, Siguiente, indicadores opcionales); nunca renderiza el 8.º botón «Campos semánticos».
- **`FieldHeroProps` / `SubfieldCardProps` / `MicrofieldCardProps`**: reciben `portada?: PublicVisualMedia | null` y `galeria?: PublicVisualMedia[]`; invariante visual `const showSvgEmblem = !portada && Boolean(iconKey)`.
- **`CulturalMediaLightboxProps`**: añade `items?: CulturalLightboxItem[]` y `initialIndex?: number` para navegación Anterior/Siguiente manteniendo compatibilidad con `media?: CulturalLightboxItem | null`.

---

## Decisiones tomadas

- [`specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md) — **Aceptado**: incorporación de `sharp` (solo `WebP`, strip EXIF/GPS), bloqueo de `image/svg+xml`, entidades `HeroSlide`/`TaxonomiaMedio`/`MedioVariante`, refactor cloud-ready de `IStorageService` (difiriendo adaptador S3/R2), Hero minimalista sin póster ni 8.º botón, protagonismo fotográfico taxonómico excluyendo SVG cuando hay portada, y reutilización RBAC (`media:write`, `settings:manage`, `taxonomy:ratify`).
- [`specs/adr/0005-medios-culturales-storage-y-streaming.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0005-medios-culturales-storage-y-streaming.md) — Evolucionado por `ADR-0012` respecto a almacenamiento desacoplado de rutas de sistema de archivos.
- [`specs/adr/0009-endurecimiento-rbac-y-maquina-estados-editorial.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0009-endurecimiento-rbac-y-maquina-estados-editorial.md) — Extendido en `ADMIN_ROUTE_POLICIES`, validación estricta de `version` y `409 VERSION_CONFLICT` enriquecido.
- [`specs/adr/0010-ecosistema-dam-streaming-rfc9110-y-aislamiento-cuotas.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0010-ecosistema-dam-streaming-rfc9110-y-aislamiento-cuotas.md) — Base de streaming RFC 9110, `<dialog>` nativo (`AdminDialog`) y aislamiento de cuotas.
- [`specs/adr/0011-scroll-documento-raiz-y-restauracion-determinista.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0011-scroll-documento-raiz-y-restauracion-determinista.md) — Base de `HeroSection min-h-svh`, `PublicHeader` persistente con acceso constante a `/campos` y presupuesto GPU.

---

## Riesgos y mitigación

1. **Binarios nativos `sharp`/`libvips` en WSL, Docker (`node:24.15.0-slim`) y CI**
   - *Mitigación*: fijar una versión de `sharp` con prebuilds oficiales `linux-x64`/`linux-arm64`, validar el build de `apps/backend-service/Dockerfile` en Fase 1 y ejecutar tests reales de ingesta con imagen con EXIF/GPS en Vitest sin mockear el stripping.
2. **Migración `0016` sobre `medios_culturales` existentes con múltiples FKs taxonómicas**
   - *Mitigación*: incluir en `0016/migration.sql` una sentencia idempotente `INSERT INTO taxonomia_medios ... ON CONFLICT DO NOTHING` que seleccione el nodo más específico (`microcampo_id`, luego `subcampo_semantico_id`, luego `campo_semantico_id`) para no perder ningún vínculo previo ni duplicarlo en ancestros.
3. **Índices únicos parciales de PostgreSQL frente a `prisma migrate dev`**
   - *Mitigación*: tal como advierte `schema.prisma`, Prisma 7 no representa índices parciales `WHERE deleted_at IS NULL` en el esquema declarativo; documentar explícitamente los índices parciales de `taxonomia_medios` en `schema.prisma` y mantener la migración `0016` escrita y revisada manualmente.
4. **Caché obsoleta del Service Worker en clientes PWA ya instalados**
   - *Mitigación*: rotar el nombre de caché de medios en `vite.config.ts` o aplicar `cacheWillUpdate` anti-`no-store`/`private` junto con el cambio de todas las previews admin a `/api/admin/medios/:id/stream`, invalidando borradores previamente cacheados.
5. **Autenticación de etiquetas `<LazyImage>`/`<img>` apuntando a `/api/admin/medios/:id/stream`**
   - *Mitigación*: los elementos `<img>` no envían la cabecera `Authorization: Bearer`; ampliar el `path` de la cookie `HttpOnly` `misak_at` (o emitir cookie acotada a `/api/admin/medios` renovada en cada `/auth/refresh`) y manejar reintento transparente ante `401/403` para que las vistas previas administrativas no caduquen silenciosamente a los 15 minutos.
6. **Actualización ordenada de suites de pruebas existentes al retirar el 8.º botón y ocultar emblemas SVG**
   - *Mitigación*: los cambios en `HeroSection`, `CamposIndex`, `FieldHero` y `useLazyImage` alteran aserciones actuales sobre el 8.º botón «Campos semánticos», la visibilidad simultánea de `SemanticFieldIcon` y la transición síncrona de `isLoaded`; actualizar las suites afectadas en su misma fase y validar el suite completo con `pnpm test` y `pnpm run ci`.
