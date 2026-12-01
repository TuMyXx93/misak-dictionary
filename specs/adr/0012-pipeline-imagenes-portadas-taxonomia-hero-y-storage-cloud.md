# ADR-0012: Pipeline de Imágenes (`sharp` WebP), Entidades de Colocación (`HeroSlide` / `TaxonomiaMedio`) y `IStorageService` Cloud-Ready (`Spec 017`)

- **Fecha**: 2026-12-01
- **Estado**: Aceptado (junto con `Spec 017`)
- **Relacionado con**: `specs/features/017-gestion-visual-hero-taxonomia-dam/spec.md`, `specs/adr/0005-medios-culturales-storage-y-streaming.md`, `specs/adr/0009-endurecimiento-rbac-y-maquina-estados-editorial.md`, `specs/adr/0010-ecosistema-dam-streaming-rfc9110-y-aislamiento-cuotas.md`, `specs/adr/0011-scroll-documento-raiz-y-restauracion-determinista.md`, `specs/steering/tech-stack.md`

---

## Contexto

La auditoría integral del ciclo de vida de imágenes en `apps/backend-service` y `apps/web-client` identificó cinco limitaciones estructurales que impiden escalar el ecosistema DAM actual (diseñado para términos léxicos en Specs 007 y 014) hacia un Hero multi-imagen administrable y fotografías de referencia en toda la jerarquía taxonómica (`Campos` → `Subcampos` → `Microcampos` y subniveles):

1. **Ausencia de procesamiento y saneamiento binario en servidor**: las imágenes subidas se persisten en crudo sin eliminar metadatos EXIF/GPS (riesgo directo de privacidad sobre ubicaciones territoriales y comuneros del Pueblo Misak), sin validar dimensiones intrínsecas en servidor y sin generar derivados responsivos (una miniatura de 56 px descarga el binario original de hasta 10 MB). Además, `image/svg+xml` se permitía únicamente detrás de una expresión regular denylist (insuficiente frente a ataques XSS/XXE/entidades XML según OWASP).
2. **Acoplamiento del activo multimedia con sus ubicaciones 1:N**: `medios_culturales` almacena 5 claves foráneas opcionales (`sentido_id`, `forma_id`, `campo_semantico_id`, `subcampo_semantico_id`, `microcampo_id`) todas con `ON DELETE CASCADE` y sin `CHECK` de exclusión mutua desde la migración `0011`. Esto produce tres fallos: (a) imposibilidad de reutilizar una misma fotografía en el Hero y en un Campo Semántico sin duplicar binarios; (b) contaminación multi-FK cuando el selector en cascada guarda los 3 IDs taxonómicos a la vez, triplicando medios en ancestros; y (c) pérdida silenciosa de medios + archivos huérfanos cuando `UpdateSentidoUseCase` ejecuta `formaNamtrik.deleteMany` o cuando `PapeleraUseCase` purga nodos padre.
3. **Almacenamiento acoplado a disco local y fuga en caché PWA**: `IStorageService` expone `absolutePath` y `getAbsolutePath()`, `LocalStorageService` se instancia directamente en múltiples módulos sin fábrica de configuración, y las vistas admin cargan borradores desde `/api/media/:uuid/stream` donde Workbox (`CacheFirst`, 30 días) ignora `Cache-Control: private, no-store`.
4. **Activos externos en el Home y falta de gobierno en `HomeSlot` / `Hero`**: `HeroSection` depende de un hotlink de Google (`lh3.googleusercontent.com`) y `GallerySection` de `api.iconify.design`; `HeroSection` carece de soporte multi-imagen, controles condicionales WCAG 2.2.2, pausa GPU por visibilidad/viewport y estado inicial limpio; y las vistas taxonómicas públicas no integran portadas fotográficas ni resuelven la exclusión visual respecto a los emblemas SVG Misak.
5. **Restricción del Steering (`specs/steering/tech-stack.md`)**: introducir cualquier nueva dependencia de runtime en `apps/backend-service` (en este caso `sharp`) exige un ADR explícito antes de modificar `package.json`.

---

## Decisión

### 1. Incorporación de `sharp` (solo `WebP`) y Bloqueo Estricto de SVG en Cargas de Usuarios
- Se autoriza incorporar **`sharp`** como dependencia de runtime en `apps/backend-service` (única nueva dependencia de runtime introducida por `Spec 017`).
- Toda imagen raster admitida (`image/jpeg`, `image/png`, `image/webp`, tras verificación previa de *magic bytes*) pasa por un pipeline de ingesta en `sharp` que:
  1. Aplica `limitInputPixels: 40_000_000` (protección anti-*decompression bomb*),
  2. Ejecuta `.rotate()` (normalización de orientación EXIF) y **elimina todo metadato EXIF/GPS/IPTC por defecto**,
  3. Extrae `anchoPx` y `altoPx` reales en servidor,
  4. Genera variantes responsivas exclusivamente en formato **`WebP`** (`quality: 82`, `withoutEnlargement: true`) para los perfiles `thumb_320`, `card_640`, `medium_1024` y `hero_1600`, persistidas en `medios_variantes` (con esquema extensible a `avif` en el futuro sin migraciones destructivas).
- Se deshabilita **`image/svg+xml`** en las cargas del DAM (`MIMETYPES_IMAGEN_PERMITIDOS`) y se cierra el *bypass* de `documento`/`modelo_3d` en `validateMediaFile` mediante rechazo explícito por defecto. Los emblemas vectoriales institucionales permanecen versionados en código (`public/brand/` y `SemanticFieldIcon.tsx`).

### 2. Desacoplamiento del Modelo de Datos: `MedioCultural` (DAM) ↔ `HeroSlide` / `TaxonomiaMedio`
- El activo binario y sus metadatos culturales/derechos (`alt_text`, `consentimiento_comunitario`, `licencia_comunitaria`, `version`, `ultimo_editor_id`) permanecen centralizados en `medios_culturales` y sus derivados en `medios_variantes`.
- Las ubicaciones de portada y presentación se modelan en dos tablas dedicadas (migración `0016`):
  - **`hero_slides`**: referencia `medio_id` (`ON DELETE RESTRICT`), `orden`, `activo`, `estado` (`borrador`/`ratificado`), punto focal separado desktop/móvil (`focal_x/y`, `mobile_focal_x/y` en `0..100`), `scrim_intensity` (`suave|medio|alto`), ventana de vigencia (`vigente_desde`, `vigente_hasta`) y `version`. La configuración global de transiciones (`autoRotateEnabled`, `intervalSeconds` `5..30`, `transitionDurationMs` `250..1200`, `transitionStyle`, `pauseOnHoverOrFocus`, `showIndicators`, `showCreditsChip`) vive en `system_settings` bajo la clave validada por Zod `HOME_HERO_CONFIG` con control de versión optimista (`version`).
  - **`taxonomia_medios`**: referencia `medio_id` (`ON DELETE RESTRICT`) y exactamente un nodo taxonómico garantizado por `CHECK (num_nonnulls(campo_semantico_id, subcampo_semantico_id, microcampo_id) = 1)`, con `rol IN ('portada', 'galeria')`, `orden`, `focal_x/y`, `version`, y 3 índices únicos parciales `WHERE rol = 'portada' AND deleted_at IS NULL` que garantizan a lo sumo una portada activa por `Campo`, `Subcampo` o `Microcampo`.
- Para erradicar la destrucción silenciosa de medios de formas y archivos huérfanos:
  - `medios_culturales.forma_id` pasa a `ON DELETE SET NULL` y `UpdateSentidoUseCase` reconcilia `FormaNamtrik` mediante *upsert* preservando IDs.
  - `PapeleraUseCase.purgar()` recolecta o bloquea medios asociados antes de purgar nodos padre, garantizando limpieza de binarios y variantes en almacenamiento y registro en `AuditLog` transaccional (`recordInTx`).
- Se estandariza concurrencia optimista (`version` + HTTP `409 VERSION_CONFLICT` enriquecido con `serverVersion` y `serverData`) en `MedioCultural`, `HeroSlide`, `TaxonomiaMedio`, `HomeSlot`, `SystemSetting`, `ManageTaxonomiaUseCase` y `UpdateSentidoUseCase`.

### 3. Refactor Cloud-Ready de `IStorageService` y Aislamiento de Caché Público vs. Privado
- Se refactoriza `IStorageService` eliminando `absolutePath` y `getAbsolutePath()`, adoptando claves lógicas POSIX (`objectKey`) con operaciones `putObject`, `getObjectStream`, `deleteObjects` y `headObject`, inyectadas vía `StorageFactory` (`STORAGE_DRIVER=local`).
- La implementación concreta de un adaptador Object Storage S3/Cloudflare R2 (`S3StorageAdapter`) se **difiere intencionalmente** hasta que exista entorno cloud aprovisionado; gracias a `objectKey` POSIX y `StorageFactory`, esa integración futura no requerirá cambios en dominio, casos de uso, esquema Prisma ni frontend.
- Separación estricta de canales HTTP y PWA:
  - Las previsualizaciones administrativas usan exclusivamente `/api/admin/medios/:id/stream` (`Cache-Control: private, no-store`, fuera del alcance de Workbox).
  - `/api/media/:uuid/stream` sirve únicamente recursos `ratificado` (respondiendo `404` homogéneo ante borradores o inexistentes) con soporte `?v=<perfil>`, `ETag`, `Last-Modified`, `Vary: Accept` y caché agresiva/inmutable (`?h=<hash8>`).
  - Workbox incorpora `webp` en `globPatterns` y un plugin `cacheWillUpdate` que descarta cualquier respuesta `no-store`/`private`.

### 4. Decisiones de UX Pública y Gobierno RBAC Reutilizado
- **Hero minimalista y estado inicial limpio**:
  - Los controles de carrusel (**Anterior**, **Pausar/Reanudar**, **Siguiente** e indicadores, todos ≥ `48×48px`) se muestran **únicamente cuando `slides.length > 1`**. El control **Pausar/Reanudar** actúa exclusivamente sobre las imágenes del Hero y no sobre `HeroRotatingHeading`.
  - Se retira de forma segura el 8.º botón/SVG «Campos semánticos» de `HeroSection` (el acceso a `/campos` permanece siempre disponible en `PublicHeader` desktop, botón móvil y cajón móvil) para evitar saturación visual con los controles del carrusel.
  - No se embebe ningún póster fotográfico estático de fallback: cuando haya 0 slides ratificados o ante error/carga, se renderiza un lienzo atmosférico limpio (negro + gradientes Misak) listo para recibir la fotografía territorial real desde `/admin/portada`.
- **Protagonismo fotográfico en taxonomía**: en `/campos` y en todos los niveles derivados (`FieldHero`, `SubfieldCard`, `MicrofieldCard`, `MicrofieldSubnivel`), la fotografía de referencia es el foco visual principal y **excluye por completo los emblemas SVG Misak (`SemanticFieldIcon`)**; los emblemas SVG solo aparecen como fallback cuando un nodo no tenga imagen disponible.
- **RBAC sin explosión de permisos**: `/admin/portada` reutiliza el catálogo canónico existente (`media:write` para slides, `settings:manage` para `HOME_HERO_CONFIG` y `HomeSlot`s, `taxonomy:ratify` para ratificación). Se amplía el acceso a Papelera con `requireAnyPermission(['dictionary:delete', 'media:delete'])` acotando `media_admin` exclusivamente a `nivel === 'medio'`.

---

## Consecuencias

### Positivas
- **Privacidad territorial y rendimiento móvil**: el stripping automático de EXIF/GPS protege comunidades y sitios sagrados, mientras las variantes WebP responsivas (`320w`–`1600w`) reducen drásticamente el peso de miniaturas y portadas en conexiones rurales.
- **Cero duplicación de archivos y cero contaminación taxonómica**: un activo del DAM puede reutilizarse en Hero, Campos y Términos con integridad garantizada por `CHECK` e índices únicos parciales de PostgreSQL.
- **Evolución cloud sin retrabajo**: desacoplar `IStorageService` y las claves `objectKey` hoy evita migraciones costosas cuando el proyecto migre de almacenamiento local a Cloudflare R2 / S3.
- **Estética pública limpia y accesible**: Hero despejado sin hotlinks externos, controles estrictamente condicionales (`> 1` imagen), pausa GPU/batería completa y protagonismo fotográfico limpio en toda la taxonomía.

### Negativas / Mitigaciones
- **Dependencia nativa (`sharp` / `libvips`) en builds y Docker**: `sharp` requiere binarios precompilados compatibles con Linux (`node:24.15.0-slim`) y WSL/CI.
  - *Mitigación*: fijar versión compatible de `sharp` con prebuilds oficiales para `linux-x64` / `linux-arm64`, verificar `apps/backend-service/Dockerfile` en Fase 1 y ejecutar pruebas de ingesta reales en Vitest sin mocks del strip EXIF.
- **Sobrecarga de almacenamiento por 4 variantes WebP por imagen**: cada imagen genera hasta 4 archivos derivados ligeros además del original saneado.
  - *Mitigación*: aplicar `withoutEnlargement: true` (no crear variantes mayores al original), calidad WebP `82` y limpieza en lote `deleteObjects()` al purgar medios en Papelera.
- **Retiro de soporte SVG en cargas DAM**: impide subir vectores directamente desde el panel admin.
  - *Mitigación*: la identidad vectorial institucional sigue versionada en `public/brand/` y `SemanticFieldIcon.tsx`; si en el futuro surge una necesidad real de vectores administrables, requerirá ADR dedicado con sanitización DOM/XML y aislamiento de origen.
