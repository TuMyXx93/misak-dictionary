# Documento Maestro de Arquitectura y Dominio — Diccionario Misak

**Proyecto**: `Wamtɵrmarɵpik — Diccionario Misak`  
**Última Actualización**: 2026-12-13  
**Versión Vigente**: `v0.8.0`

---

## 1. Propósito y Visión Institucional

El **Diccionario Misak** (`Wamtɵrmarɵpik`) es una plataforma digital bilingüe (**Namtrik – Castellano**) dedicada a preservar, estructurar y difundir el conocimiento lingüístico y territorial del pueblo Misak (Cabildo Indígena del Resguardo de Guambia, Cauca, Colombia).

A diferencia de un glosario alfabético convencional, el sistema organiza el léxico a partir de la **cosmovisión territorial y semántica Misak**, articulando:

- **Exploración pública inmersiva y offline-first (PWA)** adaptada a dispositivos móviles y condiciones de conectividad variable en el territorio.
- **Fidelidad ortográfica y fonética** para los grafemas propios del Namtrik (como `ɵ` `U+0275`), variantes léxicas, diálogos contextuales y pronunciaciones grabadas por hablantes nativos.
- **Gobierno editorial autónomo** con control de acceso basado en roles (RBAC), flujo de ratificación cultural y trazabilidad inmutable de cada cambio.

---

## 2. Arquitectura General del Sistema

El repositorio opera como un **monorepo `pnpm`** compuesto por dos aplicaciones desacopladas (`apps/web-client` y `apps/backend-service`), fuentes declarativas de datos (`data/`) y especificaciones ejecutables (`specs/`).

```mermaid
flowchart LR
  User["Comunidad / Equipo Editorial"] --> Web["apps/web-client (PWA React 19 + BFF Edge / Nginx)"]
  Web -->|"/api/* y /auth/* (Mismo Origen)"| API["apps/backend-service (Fastify 5 Clean Arch)"]
  API --> PG[("PostgreSQL 18 + pgvector")]
  API --> Media[("storage/media (Docker) · Cloudflare R2 (Cloud)")]
```

### Fronteras Arquitectónicas

1. **Separación estricta de responsabilidades**: `web-client` consume únicamente contratos HTTP JSON/binarios y nunca accede a PostgreSQL; `backend-service` expone lógica de dominio, seguridad y streaming sin acoplarse al renderizado UI.
2. **Clean Architecture en el servidor**: Las reglas de negocio residen en `src/domain/` y `src/application/`, independientes de Fastify (`src/presentation/`, `src/api/`) y de Prisma/almacenamiento (`src/infrastructure/`, `src/shared/`).
3. **Aislamiento de carga pública vs. administrativa y entrega Edge mismo origen (`ADR-0015`)**: Todo el código de `/admin/*` se compila en chunks independientes (`admin`, `admin-editorial`, `admin-home` y `admin-media-governance`) excluidos del precache del Service Worker público; la entrega de medios en el borde usa `functions/api/media/[uuid]/stream.ts` (`200`/`206` en mismo origen con validación anti-SSRF y caché Edge/Workbox filtrada).

---

## 3. Dominio Lingüístico y Modelo de Datos

### 3.1 Taxonomía Semántica Recursiva (`v1`)

Definida declarativamente en `data/taxonomy/v1/taxonomia.yaml` y `data/taxonomy/v1/home-slots.yaml` e importada de forma idempotente (`taxonomy:import`), consta de **76 nodos** organizados en tres niveles jerárquicos más **6 `HomeSlot`** de portada activos vinculados 1:1 a `C1..C6` (extensible a `N` campos futuros; los campos proyectados *Namui Nu Isuik* y *Srɵ Wammera* permanecen diferidos hasta contar con corpus lingüístico):

1. **Campos Semánticos (`CampoSemantico` — 6 raíces ratificadas)**:
   - `C1` — **Ya** (*La casa*)
   - `C2` — **Ya tul** (*La huerta*)
   - `C3` — **Tra tul** (*La huerta lejana*)
   - `C4` — **Kau ushamera** (*Los animales originarios*)
   - `C5` — **Tusrmera** (*Las plantas*, `143` términos directos sin subcampos)
   - `C6` — **Namui nu pirɵ** (*Nuestro territorio*, `9` subcampos `C6.S1..C6.S9`)
2. **Subcampos Semánticos (`SubcampoSemantico` — 27 nodos)**: Agrupaciones temáticas intermedias dentro de los campos aplicables.
3. **Microcampos (`Microcampo` — 43 nodos: 34 de primer nivel + 9 subniveles recursivos)**: Categorías específicas con soporte de recursividad (`padreId`, `profundidad`) para modelar sub-agrupaciones culturales sin límite artificial de niveles.

### 3.2 Modelo Léxico Canónico: `Sentido + Formas` (`ADR-0003`)

El corpus activo (`data/lexicon/v1/`: **1.671 sentidos léxicos** y **1.789 formas Namtrik**) se modela separando el significado semántico de sus realizaciones formales:

- **`SentidoLexico`**: Representa una acepción o concepto cultural único con glosa en castellano, categoría gramatical, nombre científico opcional (`nombreCientifico`), oraciones de ejemplo, par dialógico (`pregunta`/`respuesta`), estado editorial (`estado`: `"borrador"` | `"ratificado"`, `ratificadoPorId`, `ratificadoEn`) y soporte de papelera (`deletedAt`).
- **`FormaNamtrik`**: Modela las realizaciones formales y variantes ortográficas o dialectales asociadas a un sentido (`V. 1..3`), ordenadas explícitamente (`orden`, donde `orden = 1` representa el lema o forma principal) sin duplicar la definición semántica y reconciliadas *in-place* para preservar `medios_culturales.forma_id` (`ADR-0014`).
- **`SentidoUbicacion`**: Relación muchos-a-muchos polimórfica que vincula cada sentido a uno o varios nodos taxonómicos (campo, subcampo o microcampo).
- **`EquivalenciaBilingue` (`Spec 012`, migración `0014`)**: Matriz relacional determinista (`1.960` equivalencias indexadas en Neon · `2.055` en desarrollo local: `glosa_directa`, `sub_acepcion`, `nucleo_nominal`, `raiz_morfologica`) que conecta sub-acepciones y familias léxicas entre Namtrik y Castellano.
- **`AbreviaturaGramatical` (`Spec 012`, `Spec 019`, migraciones `0015` y `0019`)**: Catálogo dinámico gobernado de `46` abreviaturas lingüísticas oficiales (`data/lexicon/v1/abreviaturas.yaml`) con protección `HTTP 409 Conflict` ante eliminación de abreviaturas en uso.

> **Gestión de Esquema Heredado (`ADR-0007`, Estrategia Opción B)**: Las tablas iniciales `PalabraModelo1`, `PalabraModelo2`, `PalabraM1Microcampo`, `PalabraM2Microcampo` y `PasswordReset` permanecen declaradas sin filas activas en `prisma/schema.prisma` exclusivamente para garantizar la reproducibilidad lineal del historial de migraciones `0001`–`0019` hasta su retiro físico mediante migración dedicada.

### 3.3 Búsqueda Híbrida Multinivel Semaforizada con Ranking Cultural y Deep Linking (`Spec 009`, `Spec 012`, `Spec 016`, `ADR-0008`)

El endpoint `GET /api/dictionary/words/search` indexa desde `>= 1` carácter tanto los **nodos taxonómicos** (`Campo`, `Subcampo`, `Microcampo` y `Subnivel` recursivo, acotados a `page = 1`) como los **sentidos léxicos** (`FormaNamtrik`, `espanolGlosa`, `EquivalenciaBilingue`, `nombreCientifico`, contexto y explicación), emitiendo una clave compuesta determinista `resultKey` (`${tipoResultado}:${id}`) y combinando normalización fonética armónica (`public.immutable_normalize_namtrik_es`), similitud por trigramas (`pg_trgm`), FTS, puerto vectorial `ISemanticEmbeddingProvider` (`pgvector` HNSW bajo principios CARE) y **Reciprocal Rank Fusion (`RRF`, $k = 60$)**. Para preservar compatibilidad con formato inline editorial (`Spec 022`) con `0` migraciones SQL, `PalabraRepository.ts` y `ListSentidosAdminUseCase.ts` limpian `**` y `_` en `espanol_glosa` únicamente en comparaciones `=`, `LIKE` y regex POSIX `~` sin alterar `@@` ni `similarity(...)` (manteniendo intactos los índices GIN), mientras `buildSearchExcerpt` y `equivalenciasBilingues.ts` usan `stripInlineFormatting`. En el cliente, el buscador global `<dialog>` (`Ctrl+K` / `⌘K` / `/` y `DraggableSearchTrigger` con persistencia `FabAnchor`) opera optimizado para GPU (sin `backdrop-filter` apilados ni `animate-pulse`, pausando animaciones de fondo mientras está abierto), adaptado a móvil *landscape* (`safe-area-inset-*`, hints por `pointer: fine`, tarjetas verticales anti-aplastamiento y tap targets `>= 44px`/`48px`), presenta insignias semaforizadas por nivel jerárquico (`1..5`) y navega mediante anclajes deterministas (`#term-{id}` y `#subnivel-{slug}`) estabilizados sin CLS (`useDeepLinkAnchor`).

---

## 4. Sistema Multimedia Escalonado, WebP, Edge Streaming y Portada Visual (`ADR-0005`, `ADR-0010`, `ADR-0012`, `ADR-0015`, `ADR-0016`)

Los recursos audiovisuales (`MedioCultural`), sus variantes WebP (`MedioVariante`), las diapositivas administrables del Hero (`HeroSlide`, con unicidad activa por `medio_id` vía `uq_hero_slides_medio_active`) y las portadas/galerías taxonómicas (`TaxonomiaMedio`) operan bajo cinco garantías técnicas:

1. **Validación Binaria Estricta, Antimalware CI y Procesamiento `sharp` (`MagicByteValidator` + `ImageProcessingService`, `Spec 023`)**: Inspección temprana `detectDangerousSignature` (rechazo de `MZ`, `\x7fELF`, Mach-O, `PKZIP`, `#!`, `%PDF-`, BOM UTF-16 y marcado web) + cabecera MPEG **Layer III** de `4` bytes en servidor vía `@fastify/multipart` (`10 MiB` audio/imagen, `25 MiB` documento y hasta `100 MiB` configurable en video; `UploadMediaUseCase` falla cerrado `400` sin `'svg'` ni `'bin'` y sanea `originalFilename`), re-codificación `sharp` (auto-rotación `.rotate()`, stripping EXIF/GPS/IPTC y 4 perfiles WebP `thumb_320`, `card_640`, `medium_1024`, `hero_1600`), más escaneo antimalware asíncrono diario con ClamAV sobre `media/` de R2 en [`.github/workflows/scan-media-r2.yml`](../.github/workflows/scan-media-r2.yml) con cuarentena forense `quarantine/<TS>/`.
2. **Almacenamiento Agnóstico por Claves POSIX (`IStorageService`, `ADR-0013`)**: Escritura fuera del árbol web público en subdirectorios particionados por `UUIDv4` (`storage/media/` con `STORAGE_DRIVER=local` y fallback de solo lectura hacia `uploads/media` únicamente cuando usa `baseDir` por defecto) o en bucket privado de **Cloudflare R2** (`S3StorageAdapter` con `STORAGE_DRIVER=s3` y `S3_FORCE_PATH_STYLE=true` en entorno cloud, sirviendo `MEDIA_DELIVERY_MODE=redirect` mediante URLs prefirmadas `302`).
3. **Streaming HTTP RFC 9110 en Mismo Origen, Lista Blanca `10` MIMEs y Aislamiento de Borradores (`Spec 023`)**: `GET /api/media/:uuid/stream` sirve únicamente medios `ratificado` (`404` homogéneo ante borradores, consulta liviana `findByUuidForStream()` con `RatifiedMediaMetaCache` de `60 s`) con variantes `?v=`/`?h=`, `ETag`, `Last-Modified` y rangos `HTTP 206 Partial Content`; tanto la Pages Function `functions/api/media/[uuid]/stream.ts` (más `proxy.ts`) como `sendMediaStream.ts`/`mediaRoutes.ts`/`adminMediaRoutes.ts` garantizan `X-Content-Type-Options: nosniff`, lista blanca cerrada de `10` MIMEs (`415 INVALID_MEDIA_CONTENT_TYPE` fail-closed sin caché Edge ni redirects presignados, degradación segura con `CSP sandbox` y `Content-Disposition` saneado), validación anti-SSRF hacia R2 y caché Edge/Workbox acotada a imágenes `200` sin `no-store`. Las previsualizaciones administrativas usan exclusivamente `/api/admin/medios/:id/stream` (`Cache-Control: private, no-store`, cookie `HttpOnly` acotada).
4. **Curación Bidireccional Taxonomía ↔ Hero y Espiral Polar `C¹` (`ADR-0016`)**: Un mismo `MedioCultural` puede vincularse simultáneamente a nodos taxonómicos (`taxonomia_medios`) y al carrusel Hero (`hero_slides` sin duplicar binarios), ocultándose automáticamente si deja de estar `ratificado`; sobre el Hero, `SemanticFieldsLayer` y `misakSpiralLayout.ts` trazan la Espiral de Cosmovisión Misak mediante interpolación polar `C¹` monótona (`Ya → Ya tul → Tra tul → Kau ushamera → Tusrmera → Namui nu pirɵ`, `rx <= 1.55 · ry`) y `HeroSection` opera con 3 controles accesibles sin puntos paginadores.
5. **Experiencia Accesible y Top-Layer (`v0.7.1`)**: En el cliente, `AudioPlayerContext` garantiza reproducción *single-instance*, `CulturalMediaLightbox` renderiza mediante `<dialog>` nativo portaleado a `document.body` (*top-layer*, `showModal()`) escapando la contención `content-visibility: auto` de `TermList`, y Workbox almacena en caché local únicamente imágenes públicas `200` no privadas ni `no-store`.

---

## 5. Seguridad, Sesiones y Gobierno Editorial (`ADR-0004`, `ADR-0013`, `ADR-0015`)

### 5.1 Autenticación Híbrida Endurecida y Resiliencia de Sesión

- **Contraseñas**: Hashing primario con **Argon2id** (`@node-rs/argon2`, parámetros OWASP adaptados a memoria acotada); verificación heredada `bcryptjs` limitada a migración transparente en el login.
- **Ciclo de Sesión y Resiliencia**: `accessToken` JWT HS256 (`15m`) almacenado únicamente en memoria (`Zustand`) junto a un `refreshToken` opaco (`7d`) en cookie `HttpOnly` (`SameSite=Lax`, `Secure` en producción) con rotación atómica CAS en base de datos (`SessionRepository.rotateSession()` dentro de `$transaction`), `RefreshGraceStore` (`15 s`) con detección de reuso RFC 9700, micro-caché RBAC de `15 s` invalidada ante cambios de rol/estado/clave, y coordinación multi-pestaña en el cliente (`navigator.locks` + `BroadcastChannel`, refresh proactivo `12 min` y degradación no destructiva ante `502`/`503`/`504`).
- **Defensa Activa, Control de Acceso Público y Guardas OOXML (`v0.7.1`, `Spec 023`)**: Rate limiting estricto por `IP + identificador` en `/auth/login`, bloqueo automático de cuenta tras intentos fallidos (`lockedUntil`), guardia de borde `edgeProxyGuard` (`X-Misak-Edge-Secret` en tiempo constante + validación `X-Misak-Client-IP`), bandera `PUBLIC_ACCESS_ENABLED` gobernada por `publicAccessGuard` (`503 PUBLIC_ACCESS_RESTRICTED` al cerrar acceso público con vista previa editorial `X-Misak-Preview: 1` vía sesión autorizada), cambio obligatorio de clave temporal, cabeceras `Cache-Control: no-store` en `/auth/*`, `/api/admin/*` y `/api/public/status`, cotas anti-*ZIP bomb* y bloqueo de *path traversal* en `ooxmlWorkbookReader.ts` (`.xlsm`/`.xlsx`) y política consolidada de `7` capas activas en [`SECURITY.md`](../SECURITY.md).

### 5.2 Control de Acceso (RBAC) y Auditoría

El sistema implementa **6 roles institucionales** (`super_admin`, `admin`, `cultural_reviewer`, `content_admin`, `media_admin`, `analytics_viewer`) evaluados en cada endpoint protegido mediante `requirePermission()` y `requireSuperAdmin`. Toda mutación administrativa o editorial registra un evento inmutable en `AuditLog` con actor, IP, *user-agent*, estado previo (`oldData`) y estado nuevo (`newData`).

---

## 6. Sistema de Diseño e Identidad Visual Misak

### 6.1 Paleta Cromática Oficial

Basada en los cuatro colores sagrados de la bandera y el tejido tradicional Misak (`apps/web-client/src/index.css`):

- **Magenta Misak (`#e52d6d`)**: Acción primaria y énfasis cultural.
- **Azul Misak (`#0055aa`)**: Acción secundaria, anillos de enfoque y navegación.
- **Blanco Puro (`#ffffff`)**: Contraste tipográfico principal sobre fondos oscuros.
- **Negro Puro (`#000000`)**: Lienzo territorial base de la experiencia pública (con superficies `#141820` y `#07090d`).

En el panel administrativo (`.misak-admin-scope`), el sistema provee temas **Claro**, **Oscuro** y **Sistema** calibrados según **WCAG 2.2 AA** y el Escudo oficial del Resguardo de Guambia regenerado íntegramente (`escudo-misak.{png,webp}`, `favicon.ico`, `apple-touch-icon.png` e íconos PWA `maskable` con `18 %` de zona segura).

### 6.2 Tipografía `Andika` Autoalojada, Cursivas Culturales y Renderizado Científico (`ADR-0016`)

Sustituyendo la pila compuesta heredada de `ADR-0006` (`Spline Sans`), el cliente web autoaloja estrictamente los `8` archivos `.woff2` (`latin` y `latin-ext`, pesos `400` y `700` normal e itálica) de **`Andika`** (`@fontsource/andika`) para garantizar cobertura nativa offline de `ɵ` (`U+0275`) y `Ɵ` (`U+019F`) bajo CSP `font-src 'self'`, complementada por `Noto Sans` para prosa castellana y panel administrativo. Sobre vistas públicas y vistas previas editoriales (`Spec 022`), `<NamtrikInlineText language="namtrik" | "spanish" />` (`namtrikInlineTokenizer.ts`, `0` `dangerouslySetInnerHTML`) renderiza `**negrita**` (`font-bold` `700`), `_cursiva_` y `**_negrita+cursiva_**` (`0 B` adicionales en fuentes), distingue `<i lang="gum">` (grafemas `[ɵƟ]`, voces Namtrik puente `C1`–`C6` y marcado `_texto_` cultural) frente a `<i className="italic">` neutro, y provee `stripInlineFormatting` para texto plano en atributos accesibles; `<ScientificName />` envuelve `nombreCientifico` en `<i lang="la" className="italic">`; `AbbreviationBadge.tsx` presenta abreviaturas en cursiva real; `TermRow.tsx` mantiene la jerarquía `Namtrik / Castellano >= 1.25×` con glosa castellana `text-base sm:text-lg font-semibold` y divisor horizontal móvil; `/admin` integra una micro-barra editorial accesible sin dependencias en `CampoNamtrik` (`none | italic | full`); y el lector OOXML (`ooxmlWorkbookReader.ts` + `lexiconParser.ts`) preserva runs inline `<b/>`/`<i/>` desde `.xlsm` para campos futuros (`C7`+) sin contaminar `nombreCientifico` ni lemas.

---

## 7. Decisiones Arquitectónicas Registradas (`specs/adr/`)

| ADR | Título y Decisión Clave |
| --- | --- |
| [ADR-0001](../specs/adr/0001-adopt-spec-driven-development.md) | Adopción de Spec-Driven Development (EARS + Gherkin + trazabilidad por commits) |
| [ADR-0002](../specs/adr/0002-multi-agent-tooling-antigravity.md) | Arquitectura multi-agente unificada en `.opencode/` con sincronización automática hacia `.agents/` |
| [ADR-0003](../specs/adr/0003-sentido-formas-y-ubicacion-multinivel.md) | Modelo de dominio canónico `SentidoLexico` + `FormaNamtrik` y ubicación taxonómica multinivel |
| [ADR-0004](../specs/adr/0004-sesion-admin-y-gobierno-editorial.md) | Sesión administrativa híbrida (JWT en memoria + cookie `HttpOnly`) y flujo de gobierno editorial |
| [ADR-0005](../specs/adr/0005-medios-culturales-storage-y-streaming.md) | Almacenamiento local seguro de medios culturales, validación magic bytes y streaming HTTP 206 |
| [ADR-0006](../specs/adr/0006-tipografia-compuesta-armonizacion-grafema-namtrik.md) | *(Sustituido por ADR-0016)* Armonización tipográfica compuesta previa para `ɵ` (`U+0275`) |
| [ADR-0007](../specs/adr/0007-saneamiento-deuda-tecnica-y-documentacion-canonica.md) | Saneamiento integral de deuda técnica, Estrategia Opción B de esquema y alineación documental/Docker |
| [ADR-0008](../specs/adr/0008-matriz-equivalencias-y-busqueda-hibrida-pgvector-rrf.md) | Matriz relacional de equivalencias bilingües, búsqueda híbrida multinivel RRF (`pgvector`), deep linking anti-CLS y catálogo dinámico de abreviaturas |
| [ADR-0009](../specs/adr/0009-endurecimiento-rbac-y-maquina-estados-editorial.md) | Endurecimiento de RBAC, fuente única de rutas administrativas (`ADMIN_ROUTE_POLICIES`) y máquina de estados editorial con control optimista de versión |
| [ADR-0010](../specs/adr/0010-ecosistema-dam-streaming-rfc9110-y-aislamiento-cuotas.md) | Endurecimiento del ecosistema DAM (CAS, rollback de huérfanos, sanitización SVG), streaming HTTP RFC 9110, aislamiento de cuotas y accesibilidad WCAG 2.2 AA |
| [ADR-0011](../specs/adr/0011-scroll-documento-raiz-y-restauracion-determinista.md) | Scroll en documento raíz sin scroll-snap, shell público persistente, header GPU con píldora FLIP y restauración determinista (`<ScrollRestoration />`) |
| [ADR-0012](../specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md) | Pipeline de imágenes `sharp` WebP, almacenamiento agnóstico `IStorageService`, Hero multi-imagen administrable (`/admin/portada`) y portadas/galerías taxonómicas (`taxonomia_medios`) |
| [ADR-0013](../specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md) | Arquitectura cloud a \$0 USD (`Cloudflare Pages + Render Docker + Neon Free PG 18 + Cloudflare R2`), proxy Pages Functions, `edgeProxyGuard`, entrega `302` presignada y no-indexación reversible |
| [ADR-0014](../specs/adr/0014-ingesta-no-destructiva-codigos-estables-y-home-slots-dinamicos.md) | Extractor OOXML seguro (`.xlsm`), códigos estables con reconciliación *in-place* de `FormaNamtrik`, deduplicación atómica, `HomeSlot` dinámicos extensibles a `N` y guarda `NEON_DIRECT_DATABASE_URL` |
| [ADR-0015](../specs/adr/0015-resiliencia-sesiones-edge-stream-mismo-origen-cero-costo.md) | Resiliencia de sesiones (`/auth/refresh` CAS + `RefreshGraceStore`), streaming en mismo origen `200`/`206` anti-SSRF vía Pages Function, caché Workbox filtrada y suite E2E Playwright |
| [ADR-0016](../specs/adr/0016-tipografia-andika-y-espiral-cosmovision-misak.md) | Tipografía `Andika` autoalojada WOFF2-only, tokenizador `<NamtrikInlineText />`, `<ScientificName />` directo y Espiral de Cosmovisión Misak polar `C¹` |
