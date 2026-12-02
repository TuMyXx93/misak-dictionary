---
id: 017-gestion-visual-hero-taxonomia-dam
version: 0.1.0
status: implemented
cultural-gate: true
supersedes:
  - specs/archive/007-medios-escalonados (R-005 política SVG, R-012 CacheFirst sobre borradores)
  - specs/archive/009-rediseno-ux-home-navegacion-busqueda (8.º botón «Campos semánticos» en Hero)
  - specs/archive/012-matriz-equivalencias-busqueda-hibrida (R-016 input URL libre de imagen en taxonomía admin)
---

# 017 — Gestión Visual Administrable: Hero Multi-Imagen, Taxonomía y Evolución del DAM

## Contexto

La auditoría integral del ciclo de vida de imágenes en `apps/backend-service` y `apps/web-client` evidenció que, aunque los términos léxicos cuentan con un pipeline multimedia operativo (Specs 007 y 014), los activos visuales estratégicos del diccionario aún carecen de gestión administrativa unificada, optimización responsiva y salvaguardas críticas de integridad:

1. **Hero y activos del Home acoplados a externos**: `HeroSection` depende de un hotlink efímero de Google (`lh3.googleusercontent.com` en `assets.ts`) sin fallback `onError`, sin múltiples imágenes ni transiciones configurables, y `GallerySection` depende de un SVG externo (`api.iconify.design`); además `HomeSlot` carece de endpoints y UI administrativa.
2. **Taxonomía desconectada del DAM y sin portadas públicas**: `TaxonomiaAdminPage` solo edita una URL textual libre sin ratificación (`imagen`), mientras el selector en cascada de `/admin/medios` rellena las 3 FKs taxonómicas juntas triplicando medios en ancestros, `/api/dictionary/semantic-fields` descarga todo el léxico duplicado (`sentidosUbicacion` + `sentidos`) y las vistas públicas (`/campos`, `FieldHero`, `SubfieldCard`, `MicrofieldCard`, `MicrofieldSubnivel`) no muestran imágenes de referencia inline.
3. **Brechas críticas de integridad, privacidad y caché**: `UpdateSentidoUseCase` destruye medios de formas al hacer `formaNamtrik.deleteMany`, `PapeleraUseCase` deja archivos huérfanos al purgar padres por `ON DELETE CASCADE`, Workbox cachea borradores privados 30 días desde `/api/media/:uuid/stream`, no existe stripping de EXIF/GPS ni generación de variantes WebP, `image/svg+xml` se valida solo por regex denylist, y `IStorageService` sigue acoplado a rutas absolutas locales.

Esta especificación, respaldada por **`ADR-0012`**, sanea dichas brechas críticas (Fase 0), moderniza el pipeline de imágenes (`sharp` WebP) y el almacenamiento cloud-ready (Fase 1), y hace 100 % administrables tanto el Hero multi-imagen (Fase 2) como las imágenes de referencia en toda la jerarquía taxonómica (Fase 3) con endurecimiento de seguridad, PWA y CSP (Fase 4).

---

## Requisitos (EARS)

### Frente 0 — Saneamiento Crítico de Integridad, Seguridad y Caché

- **R-001 (Integridad de medios en formas, purga sin huérfanos y filtros públicos)** — CUANDO `UpdateSentidoUseCase` actualice un sentido con `formas`, EL SISTEMA DEBERÁ reconciliar las filas existentes de `FormaNamtrik` preservando sus `id` sin ejecutar `deleteMany` destructivo y cambiar `medios_culturales.forma_id` a `ON DELETE SET NULL`. CUANDO `PapeleraUseCase.purgar()` elimine un `campo`, `subcampo`, `microcampo` o `sentido`, EL SISTEMA DEBERÁ bloquear con `409` si existen medios activos no enviados a papelera o recolectar todos los `MedioCultural` y variantes asociadas para eliminar sus objetos en almacenamiento tras la transacción con logging estructurado y registro en `AuditLog`. ADEMÁS, `CampoSemanticoRepository.findByIdWithHierarchy()` DEBERÁ filtrar `deletedAt: null` y tanto la jerarquía taxonómica como `findHomeSlots()` DEBERÁN aplicar `estado: 'ratificado'` cuando `PUBLIC_ONLY_RATIFIED` sea `true`.
- **R-002 (Aislamiento de borradores en preview admin y caché Workbox PWA)** — TODAS las previsualizaciones multimedia del panel administrativo (`AdminMediaPage`, `SentidoEditorPage`, `AdminMediaEditModal`, `RevisionPage` y `/admin/portada`) DEBERÁN cargar binarios a través de `/api/admin/medios/:id/stream` (excluido de Workbox y con `Cache-Control: private, no-store`). En `/api/media/:uuid/stream`, EL SISTEMA DEBERÁ servir únicamente medios en estado `ratificado` y responder `404` homogéneo ante recursos inexistentes o en `borrador`. EN `apps/web-client/vite.config.ts`, Workbox DEBERÁ incluir `webp` en `globPatterns` y añadir un plugin `cacheWillUpdate` que rechace cualquier respuesta con `Cache-Control` conteniendo `no-store` o `private`.
- **R-003 (Bloqueo de subidas SVG, cierre de allowlists y saneamiento de `imagen` legacy)** — EL SISTEMA NO DEBERÁ aceptar archivos `image/svg+xml` en cargas de usuarios del DAM (`MIMETYPES_IMAGEN_PERMITIDOS` quedará restringido a `image/webp`, `image/jpeg` e `image/png`). `validateMediaFile()` DEBERÁ incluir una rama de rechazo explícito por defecto para `documento`, `modelo_3d` o cualquier tipo sin allowlist verificada. `AdminTaxonomiaDto` DEBERÁ rechazar esquemas inseguros (`javascript:`, `data:`) y nuevas URLs externas en el campo legacy `imagen`.
- **R-004 (Refactor resiliente de `LazyImage` y cumplimiento C3.3)** — `LazyImage` y `useLazyImage` DEBERÁN transicionar el estado de carga a `'loaded'` únicamente al ejecutarse `img.onLoad` (nunca en la intersección del viewport), aplicar `loading="lazy"` y `decoding="async"` en modo no prioritario, diferir correctamente los `<source>` dentro de `<picture>` para no cargar imágenes antes de entrar en viewport, eliminar `min-w-[140px] min-h-[140px]` que desborda miniaturas pequeñas, exponer manejo determinista de `onError` con fallback limpio, y soportar `srcSet`/`sizes` sobre URLs resueltas con `VITE_API_URL`. TODAS las etiquetas `<img>` directas en modales y tablas administrativas DEBERÁN migrarse a `LazyImage` (Constitución C3.3).
- **R-005 (Acceso acotado de `media_admin` a Papelera y separación de funciones en ratificación)** — EL SISTEMA DEBERÁ autorizar `/api/admin/papelera` y `/admin/papelera` mediante `requireAnyPermission(['dictionary:delete', 'media:delete'])`, restringiendo el listado y la restauración de usuarios con solo `media:delete` exclusivamente a `nivel === 'medio'`. `MedioCultural` DEBERÁ registrar `ultimoEditorId` y `ultimoEditorAt`; `RatifyMediaUseCase` DEBERÁ impedir con `409 SELF_RATIFICATION_FORBIDDEN` que el último editor (o quien subió el archivo si no hubo edición posterior) ratifique el medio (salvo `super_admin`), y `UpdateMediaMetadataUseCase` DEBERÁ revertir `ratificado → borrador` (regla R-010) solo cuando exista una modificación real respecto al valor persistido.

### Frente 1 — Modelo de Datos, Pipeline `sharp` (WebP) y `IStorageService` Cloud-Ready

- **R-006 (Pipeline de ingesta `sharp` en WebP, stripping EXIF/GPS y dimensiones reales)** — CUANDO se cargue una imagen válida en `UploadMediaUseCase`, EL SISTEMA DEBERÁ procesarla con `sharp` (`ADR-0012`) aplicando `limitInputPixels: 40_000_000`, auto-rotación `.rotate()`, eliminación completa de metadatos EXIF/GPS/IPTC por defecto, extracción de `anchoPx` y `altoPx` reales en servidor, y generación de variantes responsivas en formato `WebP` (`thumb_320`, `card_640`, `medium_1024`, `hero_1600`, con `withoutEnlargement: true` y calidad `82`) registradas en `medios_variantes`. EL SISTEMA DEBERÁ proveer un script CLI idempotente de backfill para generar variantes WebP de las imágenes ya existentes.
- **R-007 (Abstracción `IStorageService` desacoplada y streaming RFC 9110 de variantes)** — `IStorageService` DEBERÁ eliminar `absolutePath` y `getAbsolutePath()`, operar exclusivamente con claves lógicas POSIX (`objectKey`) mediante `putObject`, `getObjectStream`, `deleteObjects` y `headObject`, e inyectarse a través de `StorageFactory` (`STORAGE_DRIVER=local`, preparado para conectar un adaptador S3/Cloudflare R2 en despliegues futuros sin cambios en dominio ni frontend). `GET /api/media/:uuid/stream` DEBERÁ soportar el parámetro opcional `?v=<perfil>` (`thumb_320|card_640|medium_1024|hero_1600`) emitiendo `ETag` fuerte, `Last-Modified`, `Accept-Ranges: bytes`, `304 Not Modified`, `Vary: Accept` y `Cache-Control: public, max-age=31536000, immutable` cuando incluya `?h=<hash8>` (o `public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400` sin hash).
- **R-008 (Entidades desacopladas `HeroSlide`, `TaxonomiaMedio` y `HOME_HERO_CONFIG`)** — La migración `0016` DEBERÁ crear:
  1. `medios_variantes` (`UNIQUE(medio_id, perfil, formato)`),
  2. `hero_slides` (`medio_id REFERENCES medios_culturales(id) ON DELETE RESTRICT`, `orden`, `activo`, `estado`, `alt_text_override`, `titulo_corto_namtrik`, `titulo_corto_espanol`, `focal_x/y`, `mobile_focal_x/y` en rango `0..100`, `scrim_intensity IN ('suave','medio','alto')`, `vigente_desde`, `vigente_hasta`, `version`, `ultimo_editor_id`, `ratificado_por_id`, `ratificado_at`, `deleted_at`),
  3. `taxonomia_medios` (`medio_id REFERENCES medios_culturales(id) ON DELETE RESTRICT`, `campo_semantico_id`, `subcampo_semantico_id`, `microcampo_id`, `CHECK (num_nonnulls(campo_semantico_id, subcampo_semantico_id, microcampo_id) = 1)`, `rol IN ('portada','galeria')`, `orden`, `focal_x/y`, `version`, `deleted_at`, y 3 índices únicos parciales que garanticen a lo sumo una portada activa `WHERE rol = 'portada' AND deleted_at IS NULL` por nodo, más unicidad por `(medio_id, nodo_id) WHERE deleted_at IS NULL`),
  4. Columnas en `medios_culturales` (`alt_text`, `consentimiento_comunitario`, `consentimiento_verificado`, `version`, `ultimo_editor_id`, `ultimo_editor_at`), y
  5. Columna `version` en `system_settings` junto con la clave tipada por Zod `HOME_HERO_CONFIG` (`autoRotateEnabled: boolean`, `intervalSeconds: 5..30`, `transitionDurationMs: 250..1200`, `transitionStyle: 'crossfade' | 'subtle-zoom' | 'none'`, `pauseOnHoverOrFocus: boolean`, `showIndicators: boolean`, `showCreditsChip: boolean`).
- **R-009 (Concurrencia optimista `409` enriquecida y `AuditLog` transaccional)** — TODA mutación de actualización sobre `MedioCultural`, `HeroSlide`, `TaxonomiaMedio`, `HomeSlot`, `SystemSetting` y nodos en `ManageTaxonomiaUseCase` (aplicando reversión R-010 a `borrador` cuando se edite un nodo taxonómico ratificado) DEBERÁ validar `version` atómicamente (`updateMany` con incremento de versión) y responder `409 VERSION_CONFLICT` incluyendo `{ serverVersion, serverData }` consumible por `ConflictoVersionDialog` (extendiendo también `UpdateSentidoUseCase`). TODA escritura administrativa de medios, Hero, taxonomía y ajustes DEBERÁ registrarse en `AuditLog` vía `recordInTx` con `oldData`/`newData` completos, `ipAddress` y `userAgent`.

### Frente 2 — Hero Multi-Imagen, Transiciones y Home Público

- **R-010 (API pública del Hero y eliminación de activos externos)** — EL SISTEMA DEBERÁ exponer `GET /api/dictionary/home-hero` (con `ETag` y `Cache-Control: public, max-age=60, stale-while-revalidate=300`) devolviendo `config` (`HOME_HERO_CONFIG`) y únicamente los slides donde `slide.activo = true`, `slide.estado = 'ratificado'`, `slide.deletedAt IS NULL`, `medio.estado = 'ratificado'`, `medio.deletedAt IS NULL`, `medio.tipo = 'imagen'` y la fecha actual esté dentro de `[vigenteDesde, vigenteHasta]`, ordenados por `orden ASC, id ASC` con sus variantes WebP y créditos culturales. EL SISTEMA DEBERÁ eliminar `IMAGES.HERO` (`lh3.googleusercontent.com`) de `assets.ts`, retirar `<link rel="preconnect" href="https://lh3.googleusercontent.com" />` de `index.html` y alojar localmente el ícono de `GallerySection` (`LINGUISTIC_TEAM_TEMP`, retirando `api.iconify.design`).
- **R-011 (LCP, precarga diferida y estado inicial limpio del Hero sin póster embebido)** — EN `HeroSection`, el primer slide activo (`orden = 0`) DEBERÁ renderizarse mediante `<LazyImage priority>` (`fetchPriority="high"`, sin `loading="lazy"`, `decoding="async"`, `srcSet` WebP `640w/1024w/1600w`, `sizes="100vw"` y `object-position` según `focalDesktop`/`focalMobile`). Los slides `1..N-1` NO DEBERÁN descargarse al inicio: solo si `slides.length > 1`, rotación activa, `!prefersReducedMotion` y `!(navigator.connection?.saveData)`, se precargará únicamente el siguiente slide (`(index + 1) % N`) antes de la transición manteniendo montado solo el par `(saliente, entrante)`. MIENTRAS no existan slides ratificados (estado inicial limpio al desplegar), durante la carga o ante fallo `onError`, `HeroSection` DEBERÁ mostrar un lienzo atmosférico limpio en negro y gradientes Misak **sin ningún póster ni fotografía estática embebida**, manteniendo CLS = `0` (`min-h-svh`).
- **R-012 (Controles minimalistas condicionales del Hero, retiro del 8.º botón y WCAG 2.2)** —
  1. Los controles minimalistas del carrusel (**Anterior**, **Pausar/Reanudar** e indicadores discretos, con área táctil ≥ `48×48px` C3.2 y operables por teclado C3.4) DEBERÁN renderizarse **exclusivamente cuando `slides.length > 1`**. Con `0` o `1` imagen no deberá montarse ningún botón de carrusel.
  2. El botón **Pausar/Reanudar** (`aria-pressed`, `aria-label` descriptivo) DEBERÁ controlar **únicamente la rotación de imágenes del Hero y NO el titular rotativo** (`HeroRotatingHeading`).
  3. EL SISTEMA DEBERÁ retirar de forma segura el 8.º botón/SVG «Campos semánticos» (`GLOBAL_CATALOG_BUTTON_CONFIG`) de `HeroSection`, manteniendo el acceso permanente a `/campos` en `PublicHeader` (navegación desktop, botón móvil `"Campos"` y cajón móvil) para preservar una composición limpia y despejada.
  4. MIENTRAS `prefers-reduced-motion: reduce` esté activo, EL SISTEMA DEBERÁ desactivar la auto-rotación de imágenes (fijo en slide 0, con cambio manual sin animación si `slides.length > 1`) y fijar `HeroRotatingHeading` en **`"Wamtɵrmarɵpik"`** (nunca en `"Bienvenidos a"`).
  5. El overlay scrim parametrizable (`suave`/`medio`/`alto`) DEBERÁ garantizar contraste legible (WCAG 1.4.3 ≥ `4.5:1` texto normal / `3:1` texto grande) sobre cualquier fotografía.
- **R-013 (Eficiencia GPU y pausa global por viewport y visibilidad de pestaña)** — TODAS las transiciones del Hero DEBERÁN operar exclusivamente sobre propiedades de compositor (`opacity` y `transform`). Un hook unificado DEBERÁ pausar temporizadores (carrusel de imágenes y titular) y añadir `data-hero-paused="true"` (pausando `.misak-field-node-drift`, todas las animaciones SVG `.misak-field-icon *` y `.misak-scroll-cue` en `index.css`) cuando `#inicio` salga del viewport (`IntersectionObserver`) o cuando `document.visibilityState !== 'visible'`.

### Frente 3 — Imágenes de Referencia en Taxonomía Pública y Catálogo Optimizado

- **R-014 (Endpoints taxonómicos ligeros sin duplicación ni contaminación multinivel)** — EL SISTEMA DEBERÁ soportar `GET /api/dictionary/semantic-fields?view=summary` devolviendo únicamente los campos semánticos con su `portada` ratificada (variantes WebP) y conteos agregados (`_count`) sin cargar el léxico completo. En `GET /api/dictionary/semantic-fields/slug/:slug` y `:id`, `conArbol()` DEBERÁ omitir `sentidosUbicacion` duplicado y campos internos, y proyectar `portada` y `galeria` ordenadas desde `taxonomia_medios` para `Campo`, `Subcampo`, `Microcampo` y subniveles sin duplicar medios en ancestros.
- **R-015 (Protagonismo fotográfico y exclusión estricta de emblemas SVG en taxonomía pública)** — EN `/campos` (`CamposIndex`), `FieldHero` (`CampoPage`, `SubfieldPage`, `MicrofieldPage`), `SubfieldCard`, `MicrofieldCard`, `MicrofieldSubnivel` y `SectionMediaShowcase`:
  1. Cuando un nodo posea una imagen de referencia ratificada (`portada`), la fotografía DEBERÁ renderizarse como el foco visual principal con diseño moderno, minimalista, `aspect-ratio` explícito (CLS = `0`), variantes WebP (`srcSet`/`sizes`), `object-position` configurado y adaptación responsiva para desktop, móvil vertical y móvil horizontal (`max-height: 500px`).
  2. **MIENTRAS exista una imagen de referencia ratificada para un nodo, EL SISTEMA NO DEBERÁ renderizar el emblema SVG Misak (`SemanticFieldIcon`) junto ni superpuesto a la imagen.** El emblema SVG DEBERÁ renderizarse exclusivamente como fallback limpio cuando el nodo no tenga imagen disponible.
  3. Al pulsar sobre la portada o sobre cualquier miniatura de la galería, `CulturalMediaLightbox` DEBERÁ abrir el visor con navegación **Anterior/Siguiente** multi-ítem, contador (`1 / N`), créditos culturales (descripción bilingüe, autor, variante dialectal, licencia comunitaria Misak) y retorno exacto de foco al botón disparador.

### Frente 4 — Evolución del Panel Administrativo y Cierre Transversal

- **R-016 (Módulo `/admin/portada` — Hero Slides, Transiciones y `HomeSlot`s)** — EL SISTEMA DEBERÁ añadir la vista `/admin/portada` en `AdminLayout` (accesible si la persona usuaria posee `media:write`, `settings:manage` o `taxonomy:ratify`) organizada en 3 pestañas accesibles (`Imágenes del Hero`, `Transiciones y comportamiento` y `Slots del Home`), reutilizando el catálogo RBAC existente (`media:write` en CRUD/reorden de slides, `settings:manage` en `HOME_HERO_CONFIG` y `HomeSlot`s, `taxonomy:ratify` en ratificación de slides). La pestaña de slides DEBERÁ permitir subir o vincular desde el DAM sin duplicar binarios, reordenar mediante drag & drop y botones accesibles `Subir (↑)` / `Bajar (↓)` (≥ `48×48px`, WCAG 2.5.7), definir punto focal desktop/móvil, intensidad de scrim, `altText`, vigencia opcional y previsualizar el resultado en vivo en modos Desktop 16:9, Móvil vertical y Móvil horizontal (mostrando controles de carrusel solo cuando haya `> 1` imagen).
- **R-017 (Gestión visual integrada en `/admin/taxonomia`)** — EL SISTEMA DEBERÁ exponer endpoints `/api/admin/taxonomia/:nivel/:id/medios` (`media:write` / `dictionary:write`) para asignar portada, agregar/reordenar galería y desvincular medios sin borrar archivos del DAM. En `TaxonomiaAdminPage`, EL SISTEMA DEBERÁ retirar el `<input type="text">` libre de `imagen`, incorporar la sección «Imagen de referencia y galería» dentro del modal de edición de cada `Campo`, `Subcampo`, `Microcampo` y subnivel (con subida directa, selección desde DAM, encuadre focal y desvinculación segura), mostrar miniatura de portada en el árbol, habilitar botón de ratificación de nodo (`taxonomy:ratify`) y conectar `ConflictoVersionDialog`.
- **R-018 (Modernización de modales DAM, metadatos culturales y revisión)** — `AdminMediaUploadModal` y `AdminMediaEditModal` DEBERÁN incorporar zona Drag & Drop accesible con progreso de subida, campo `altText` obligatorio para ratificar imágenes (WCAG 1.1.1), registro de `consentimientoComunitario`, componente `CampoNamtrik` (`ɵ`/`Ɵ`, `lang="gum"`) en `descripcionNamtrik`, y selector de nodo destino único (sin rellenar FKs ancestros en BD). `AdminMediaLinkExistingModal` DEBERÁ mostrar miniaturas WebP reales (`thumb_320`), badge de usos actuales y confirmación explícita si reasigna un `sentidoId`. `RevisionPage` DEBERÁ incluir cola de ratificación para slides del Hero y nodos taxonómicos; se corregirá el bug `posterSrc`/`posterUrl`, la validación de `posterUuid` ratificado y el copy del diálogo de envío a Papelera en `AdminMediaPage`.
- **R-019 (Seguridad HTTP/CSP en Nginx y accesibilidad de `SymbolFlipCard`)** — `apps/web-client/nginx.conf` DEBERÁ emitir `Content-Security-Policy` restrictiva sin orígenes de terceros retirados (`lh3.googleusercontent.com`, `api.iconify.design`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` y `Cache-Control` para `/brand/*`. `SymbolFlipCard` DEBERÁ eliminar el anidamiento de `<button>` dentro de `<article role="button">`.
- **R-020 (Suite automatizada de verificación y trazabilidad)** — EL SISTEMA DEBERÁ incorporar pruebas unitarias, de integración (PostgreSQL/Fastify) y de componentes (Vitest + RTL) que cubran cada criterio Gherkin de `R-001`..`R-019`, manteniendo `pnpm run ci`, `pnpm build:backend`, `pnpm build:web` y cobertura en verde.

---

## Criterios de aceptación (Gherkin)

### R-001, R-005 (Integridad de medios, purga sin huérfanos y Papelera `media_admin`)

```gherkin
Escenario: Editar formas de un sentido preserva los medios vinculados y sus archivos
  Dado un sentido léxico con una forma Namtrik que posee un audio y una imagen vinculados
  Cuando un editor actualiza el lema o agrega una segunda forma mediante UpdateSentidoUseCase
  Entonces la forma original conserva su identificador o sus medios no se eliminan en cascada
  Y los archivos binarios permanecen intactos en almacenamiento
```

```gherkin
Escenario: Purgar un nodo padre elimina sus archivos asociados y media_admin accede solo a medios en Papelera
  Dado un medio cultural enviado a papelera por un usuario con rol media_admin
  Cuando ese usuario consulta /api/admin/papelera
  Entonces recibe únicamente elementos con nivel igual a "medio" y puede restaurarlos
  Y cuando un super_admin purga un sentido o nodo tras 30 días
  Entonces se eliminan sus registros y todos los objetos binarios y variantes WebP asociados sin dejar huérfanos en almacenamiento
```

### R-002, R-003 (Aislamiento Workbox, bloqueo SVG y seguridad de ingesta)

```gherkin
Escenario: Un borrador previsualizado en admin nunca queda en caché de Workbox
  Dado un usuario autenticado que previsualiza una imagen en estado "borrador" desde AdminMediaPage
  Cuando el navegador solicita la imagen
  Entonces la petición apunta a /api/admin/medios/:id/stream con cabecera "Cache-Control: private, no-store"
  Y el Service Worker no almacena la respuesta en caché
  Y un visitante anónimo que consulta /api/media/:uuid/stream de ese borrador recibe HTTP 404
```

```gherkin
Escenario: Bloqueo de carga SVG y rechazo de tipos sin allowlist
  Dado un usuario con permiso media:write
  Cuando intenta subir un archivo con firma image/svg+xml o un archivo bajo tipo "documento" sin allowlist
  Entonces UploadMediaUseCase rechaza la carga con HTTP 400 antes de escribir en almacenamiento
```

### R-004 (Refactor resiliente de `LazyImage`)

```gherkin
Escenario: Skeleton real ligado a onLoad y degradación limpia ante error
  Dado un componente LazyImage con priority=false y fallback definido
  Cuando entra en el viewport pero la descarga de red aún está en curso
  Entonces el skeleton permanece visible hasta que se dispara el evento img.onLoad
  Y si la imagen responde con error de red (onError), renderiza el fallback determinista sin icono roto
```

### R-006, R-007 (Pipeline `sharp` WebP, stripping EXIF/GPS y `IStorageService`)

```gherkin
Escenario: Ingesta con sharp elimina EXIF/GPS y genera variantes WebP servibles con RFC 9110
  Dado una fotografía JPEG de 4000x3000px con metadatos EXIF y coordenadas GPS embebidas
  Cuando se carga mediante POST /api/admin/medios/upload
  Entonces el servidor calcula anchoPx=4000 y altoPx=3000 desde el binario real
  Y persiste el archivo saneado sin metadatos EXIF ni GPS junto con las variantes WebP thumb_320, card_640, medium_1024 y hero_1600 usando objectKey POSIX
  Y GET /api/media/:uuid/stream?v=card_640 responde HTTP 200 con Content-Type image/webp, ETag fuerte y Last-Modified
```

### R-008, R-009 (Modelo relacional, unicidad de portada y concurrencia `409`)

```gherkin
Escenario: Unicidad de portada por nodo taxonómico y conflicto optimista enriquecido
  Dado un Campo Semántico C1 que ya tiene una portada activa en taxonomia_medios
  Cuando se intenta insertar una segunda portada activa simultánea para C1 sin reemplazar la anterior
  Entonces PostgreSQL garantiza la unicidad parcial de una sola portada activa por nodo
  Y cuando dos editores modifican el mismo HeroSlide o MedioCultural con la misma versión inicial
  Entonces el segundo guardado responde HTTP 409 con code "VERSION_CONFLICT", serverVersion y serverData reales para ConflictoVersionDialog
```

### R-010, R-011, R-012, R-013 (Hero multi-imagen, controles condicionales, limpieza y GPU)

```gherkin
Escenario: Hero en estado inicial limpio (0 imágenes) o con 1 imagen no muestra controles de carrusel ni botón Campos semánticos
  Dado que GET /api/dictionary/home-hero devuelve 0 slides ratificados
  Cuando un visitante abre "/"
  Entonces HeroSection muestra un lienzo atmosférico limpio sin ningún póster embebido y CLS igual a 0
  Y no renderiza el 8.º botón/SVG "Campos semánticos" (manteniendo /campos en PublicHeader)
  Y no renderiza botones Anterior, Siguiente ni Pausar/Reanudar
  Cuando existe exactamente 1 slide ratificado
  Entonces HeroSection carga esa imagen con fetchPriority="high" sin loading="lazy" y sin controles de carrusel
```

```gherkin
Escenario: Hero con múltiples imágenes activa controles minimalistas, Pausar exclusivo de imágenes y pausa GPU
  Dado que existen 3 slides activos y ratificados con autoRotateEnabled=true e intervalSeconds=8
  Cuando un visitante abre "/" sin preferencia de movimiento reducido
  Entonces solo el slide 0 se descarga inicialmente con fetchPriority="high"
  Y se muestran los controles minimalistas Anterior, Siguiente y Pausar/Reanudar (>= 48x48px)
  Cuando el visitante pulsa Pausar/Reanudar
  Entonces la rotación automática de imágenes del Hero se detiene (aria-pressed="true")
  Pero HeroRotatingHeading continúa operando de forma independiente
  Cuando el visitante desplaza la página fuera del Hero o cambia de pestaña (visibilityState="hidden")
  Entonces los temporizadores y todas las animaciones SVG/scroll-cue quedan pausados
```

```gherkin
Escenario: Preferencia de movimiento reducido fija el titular en Wamtɵrmarɵpik y detiene rotación de imágenes
  Dado un navegador con prefers-reduced-motion: reduce
  Cuando el visitante abre "/" con 3 slides ratificados
  Entonces HeroSection permanece fijo en el slide 0 sin rotación automática
  Y HeroRotatingHeading muestra permanentemente "Wamtɵrmarɵpik" en lugar de "Bienvenidos a"
```

### R-014, R-015 (Taxonomía optimizada, protagonismo fotográfico y exclusión de emblemas SVG)

```gherkin
Escenario: Navegación taxonómica con portada fotográfica oculta emblema SVG y evita duplicación entre niveles
  Dado que el Campo C1 y el Microcampo C1.S1.M1 poseen cada uno su propia portada ratificada en taxonomia_medios
  Cuando un visitante abre "/campos"
  Entonces la petición GET /api/dictionary/semantic-fields?view=summary no incluye el arreglo completo de sentidos
  Y la tarjeta de C1 muestra su fotografía de portada como foco principal SIN superponer ni mostrar el emblema SVG Misak
  Cuando navega a "/campos/ya" (FieldHero)
  Entonces se muestra únicamente la portada de C1 (nunca la de M1) sin el emblema SVG junto a la imagen
  Y en un Campo sin portada ratificada, se muestra el emblema SVG Misak como fallback limpio
  Y al pulsar sobre la portada o galería, CulturalMediaLightbox permite navegar Anterior/Siguiente mostrando créditos culturales y licencia Misak
```

### R-016, R-017, R-018, R-019, R-020 (Panel Admin, RBAC existente, CSP y pruebas)

```gherkin
Escenario: Gestión completa de portada y taxonomía desde el panel administrativo con RBAC existente
  Dado un usuario con rol content_admin (media:write, dictionary:write) y un revisor cultural (taxonomy:ratify)
  Cuando content_admin abre "/admin/portada" y vincula 2 imágenes existentes del DAM al Hero reordenándolas con botones Subir/Bajar
  Entonces no se duplican archivos binarios, los slides nacen en estado "borrador" y content_admin no puede editar HOME_HERO_CONFIG ni HomeSlots (requieren settings:manage)
  Cuando content_admin edita un Subcampo en "/admin/taxonomia" y asigna una portada desde el DAM
  Entonces no existe input de URL libre para imagen y la portada queda asociada vía taxonomia_medios con registro en AuditLog
  Cuando el revisor cultural ratifica los slides desde "/admin/revision" (siendo distinto al último editor)
  Entonces pasan a estado "ratificado" y quedan visibles en GET /api/dictionary/home-hero
```

### Refinamiento Post-Implementación — Autoplay Hero, Controles Minimalistas y Curación desde Taxonomía (T-036..T-040)

- **R-021 (Autoplay determinista móvil y escritorio en `HeroSection`)** — EL SISTEMA DEBERÁ garantizar que la rotación automática del carrusel Hero comience de forma determinista desde la carga inicial tanto en escritorio como en móvil (vertical y horizontal) cuando existan `≥ 2` diapositivas activas y ratificadas y `autoRotateEnabled = true`, evitando pausar por el foco programático inicial en `<h1>` (`useRouteFocus`) o por listeners `mouseenter`/`focusin` sobre toda la sección `100svh` (causa de *sticky hover/focus* táctil). La pausa por puntero deberá aplicarse exclusivamente sobre el grupo de controles con puntero fino (`hover: hover` + `pointer: fine`, `pointerType === 'mouse'`), la pausa por foco solo sobre controles interactivos del carrusel, `IntersectionObserver` deberá usar umbral resiliente (`0.05`) para alturas `svh` reducidas y el botón de control deberá reflejar con exactitud cuándo la rotación está pausada (incluyendo `prefers-reduced-motion` y `saveData`).
- **R-022 (Controles minimalistas sin cápsula/blur, indicadores consistentes y contraste móvil)** — CUANDO existan `≥ 2` diapositivas activas en `HeroSection`, EL SISTEMA DEBERÁ renderizar controles iconográficos minimalistas (`16–18 px`, `opacity-75` en reposo con `drop-shadow` estático para WCAG AA `≥ 3:1`, `opacity-100` en `:hover` de puntero fino / `:focus-visible`, y acento claro al pausar) **sin contenedor tipo cápsula, sin borde y sin `backdrop-filter: blur`**, manteniendo áreas táctiles transparentes `≥ 44 × 44 px` (WCAG 2.2 SC 2.5.8), indicadores visibles tanto en móvil como en escritorio, contraste superior reforzado para el `<h1>` en móvil, chip de créditos sin `blur` y carga `priority` LCP acotada exclusivamente a la primera diapositiva (`safeIndex === 0`).
- **R-023 (Unicidad en `hero_slides` y curación desde Taxonomía hacia el Hero)** — LA BASE DE DATOS (`0017_hero_slide_unique_medio`) y `ManageHeroSlidesUseCase` DEBERÁN garantizar a lo sumo un `HeroSlide` activo (`WHERE deleted_at IS NULL`) por `medio_id` (respondiendo `409 HERO_SLIDE_ALREADY_EXISTS` ante duplicados). Los endpoints administrativos (`/api/admin/home/hero-slides`, `/api/admin/dictionary/taxonomia/:nivel/:id/medios` y `/api/admin/medios`) DEBERÁN proyectar de forma aditiva `origenTaxonomia`, `heroSlide` y soporte de filtro `origen=taxonomia`, permitiendo tanto desde `/admin/taxonomia` (`TaxonomyMediaSection`, acciones *"Mostrar en Hero"* / *"Quitar del Hero"*) como desde `/admin/portada` (`HeroSlidesManager`, filtro *"Desde Taxonomía"* y badges de origen) curar imágenes taxonómicas en el Hero sin duplicar archivos binarios y respetando RBAC sin claves técnicas en UI.

---

## Fuera de alcance

- Implementación del adaptador concreto de Object Storage cloud (`S3StorageAdapter` para Cloudflare R2 / AWS S3): esta spec refactoriza `IStorageService` y `StorageFactory` dejándolos 100 % listos y desacoplados, difiriendo la conexión S3/R2 a cuando se aprovisione la infraestructura cloud.
- Generación de variantes `AVIF` en `sharp`: esta spec genera variantes exclusivamente en `WebP` (el esquema `medios_variantes` queda preparado para sumar `avif` en el futuro sin migración destructiva).
- Creación de permisos RBAC nuevos (`home:manage`): se reutilizan los permisos canónicos existentes (`media:write`, `settings:manage`, `taxonomy:ratify`).
- Reemplazo del video embebido de YouTube (`VideoSection`) por video autoalojado o edición/recorte destructivo de imágenes en el navegador.
- Archivo formal de las specs `013`–`016` en `specs/archive/` (se ejecutará en su propio mantenimiento documental).

---

## Trazabilidad

| Requisito | Archivos | Tests |
| --------- | -------- | ----- |
| R-001 | `UpdateSentidoUseCase.ts`, `CampoSemanticoRepository.ts`, `DictionaryController.ts`, `PapeleraUseCase.ts`, `adminPapeleraRoutes.ts`, `AppError.ts`, `app.ts` | `UpdateSentidoUseCase.test.ts`, `CampoSemanticoRepository.test.ts`, `DictionaryController.test.ts`, `PapeleraUseCase.test.ts`, `adminPapeleraRoutes.test.ts` |
| R-002 | `GetMediaStreamUseCase.ts`, `mediaRoutes.ts`, `adminMediaRoutes.ts`, `authMiddleware.ts`, `AuthController.ts`, `AdminMediaPage.tsx`, `SentidoEditorPage.tsx`, `RevisionPage.tsx` | `GetMediaStreamUseCase.test.ts`, `mediaRoutes.test.ts`, `adminMediaRoutes.test.ts`, `authMiddleware.test.ts`, `AuthController.test.ts` |
| R-003 | `MedioCultural.ts`, `magic-byte-validator.ts`, `AdminTaxonomiaDto.ts`, `TaxonomiaAdminPage.tsx`, `mediaCatalogHelpers.ts` | `magic-byte-validator.test.ts`, `AdminTaxonomiaDto.test.ts`, `TaxonomiaAdminPage.test.tsx` |
| R-004 | `apps/web-client/src/utils/mediaUrl.ts`, `useLazyImage.ts`, `LazyImage.tsx`, `apps/web-client/vite.config.ts` | `mediaUrl.test.ts`, `LazyImage.test.tsx`, `LazyImageLifecycle.test.tsx`, `serviceWorkerConfig.test.ts` |
| R-005 | `adminPapeleraRoutes.ts`, `PapeleraUseCase.ts`, `adminRoutes.ts`, `router/index.tsx`, `AdminLayout.tsx`, `PapeleraPage.tsx` | `adminPapeleraRoutes.test.ts`, `PapeleraUseCase.test.ts`, `adminRoutes.test.tsx`, `serviceWorkerConfig.test.ts` |
| R-006 | `apps/backend-service/package.json`, `ImageProcessingService.ts`, `UploadMediaUseCase.ts`, `apps/backend-service/scripts/media-backfill-variants.ts`, `Dockerfile` | `ImageProcessingService.test.ts`, `UploadMediaUseCase.test.ts`, `mediaPipelineAndSchema.integration.test.ts` |
| R-007 | `storage.service.ts`, `local-storage.service.ts`, `storage.factory.ts`, `GetMediaStreamUseCase.ts`, `sendMediaStream.ts`, `env.ts` | `local-storage.service.test.ts`, `storage.factory.test.ts`, `GetMediaStreamUseCase.test.ts`, `mediaRoutes.test.ts` |
| R-008 | `prisma/schema.prisma`, `0016_gestion_visual_hero_taxonomia_dam/migration.sql`, `HeroSlideRepository.ts`, `ManageTaxonomiaMediosUseCase.ts`, `MedioCulturalRepository.ts` | `MedioCulturalRepository.test.ts`, `ManageTaxonomiaMediosUseCase.test.ts`, `mediaPipelineAndSchema.integration.test.ts` |
| R-009 | `AppError.ts`, `UpdateMediaMetadataUseCase.ts`, `RatifyMediaUseCase.ts`, `ManageHeroSlidesUseCase.ts`, `ManageHomeSlotsUseCase.ts`, `ManageTaxonomiaUseCase.ts`, `SystemSettingsService.ts`, `ConflictoVersionDialog.tsx` | `UpdateMediaMetadataUseCase.test.ts`, `RatifyMediaUseCase.test.ts`, `ManageHeroSlidesUseCase.test.ts`, `ManageTaxonomiaUseCase.test.ts`, `SystemSettingsService.test.ts` |
| R-010 | `HeroSection.tsx`, `assets.ts`, `index.html`, `public/brand/equipo-linguistico-misak.svg`, `GetHomeHeroUseCase.ts`, `DictionaryController.ts` | `HeroSection.test.tsx`, `GetHomeHeroUseCase.test.ts`, `DictionaryController.test.ts` |
| R-011 | `HeroSection.tsx`, `HeroSlideRepository.ts`, `publicVisualMedia.ts` | `HeroSection.test.tsx`, `CulturalMediaLightbox.test.tsx` |
| R-012 | `useHeroRuntimeState.ts`, `useRotatingText.ts`, `HeroSection.tsx`, `index.css` | `HeroSection.test.tsx` |
| R-013 | `useRotatingText.ts`, `HeroSection.tsx`, `useHeroRuntimeState.ts` | `HeroSection.test.tsx` |
| R-014 | `CampoSemanticoRepository.ts`, `GetSemanticFieldsUseCase.ts`, `dictionaryApi.ts`, `semanticField.ts`, `useDictionary.ts`, `TaxonomyCoverImage.tsx`, `CamposIndex.tsx`, `FieldHero.tsx` | `CampoSemanticoRepository.test.ts`, `GetSemanticFieldsUseCase.test.ts`, `CamposIndex.test.tsx`, `FieldHero.test.tsx`, `PublicRouterScroll.test.tsx` |
| R-015 | `SubfieldCard.tsx`, `MicrofieldCard.tsx`, `MicrofieldSubnivel.tsx`, `TermRow.tsx`, `CulturalResourceRegistry.tsx`, `CulturalMediaLightbox.tsx` | `SubfieldCard.test.tsx`, `MicrofieldCard.test.tsx`, `CulturalMediaLightbox.test.tsx`, `CulturalResourceRegistry.test.tsx` |
| R-016 | `adminHomeRoutes.ts`, `adminSettingsRoutes.ts`, `AdminPortadaPage.tsx`, `HeroSlidesManager.tsx`, `HeroSlideEditorDialog.tsx`, `HeroConfigForm.tsx`, `HeroLivePreview.tsx`, `HomeSlotsManager.tsx` | `adminHomeRoutes.test.ts`, `adminSettingsRoutes.test.ts`, `ManageHomeSlotsUseCase.test.ts`, `AdminPortadaPage.test.tsx` |
| R-017 | `adminTaxonomyRoutes.ts`, `ManageTaxonomiaMediosUseCase.ts`, `TaxonomiaAdminPage.tsx`, `TaxonomyMediaSection.tsx`, `useAdmin.ts` | `adminTaxonomyRoutes.test.ts`, `ManageTaxonomiaMediosUseCase.test.ts`, `TaxonomyMediaSection.test.tsx`, `TaxonomiaAdminPage.test.tsx` |
| R-018 | `AdminMediaUploadModal.tsx`, `AdminMediaEditModal.tsx`, `AdminMediaLinkExistingModal.tsx`, `MediaTaxonomyAndSentidoFields.tsx`, `AdminMediaPage.tsx`, `RevisionPage.tsx` | `AdminMediaUploadModal.test.tsx`, `AdminMediaEditModal.test.tsx`, `AdminMediaLinkExistingModal.test.tsx`, `AdminMediaPage.test.tsx`, `RevisionPage.test.tsx` |
| R-019 | `apps/web-client/nginx.conf`, `SymbolFlipCard.tsx`, `vite.config.ts` | `SymbolFlipCard.test.tsx`, `GallerySection.test.tsx`, `serviceWorkerConfig.test.ts` |
| R-020 | Monorepo completo (`biome ci .`, `tsc`, `vitest`, `vite build`, auditoría `/check-arch` + `/review`, `docs/CURRENT-STATE.md`, `tasks.md`) | `75` backend unit/API + `97` frontend suites (`100% PASS`), build chunks `admin*.js` aislados sin URLs externas |
| R-021 | `useHeroRuntimeState.ts`, `HeroSection.tsx` | `HeroSection.test.tsx`, `useHeroRuntimeState.test.ts` |
| R-022 | `HeroSection.tsx`, `HeroLivePreview.tsx` | `HeroSection.test.tsx` |
| R-023 | `0017_hero_slide_unique_medio/migration.sql`, `schema.prisma`, `taxonomyOrigin.ts`, `HeroSlideRepository.ts`, `ManageHeroSlidesUseCase.ts`, `ManageTaxonomiaMediosUseCase.ts`, `MedioCultural.ts`, `IMedioCulturalRepository.ts`, `MedioCulturalRepository.ts`, `adminMediaRoutes.ts`, `useAdmin.ts`, `taxonomyOriginLabel.ts`, `TaxonomyMediaSection.tsx`, `TaxonomiaAdminPage.tsx`, `HeroSlidesManager.tsx` | `ManageHeroSlidesUseCase.test.ts`, `ManageTaxonomiaMediosUseCase.test.ts`, `adminMediaRoutes.test.ts`, `TaxonomyMediaSection.test.tsx`, `TaxonomiaAdminPage.test.tsx`, `AdminPortadaPage.test.tsx` |
