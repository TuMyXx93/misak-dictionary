# ADR-0013: Adaptador Cloudflare R2 (S3), Entrega Presigned `302`, Proxy Edge en Cloudflare Pages y Despliegue Staging a 0 USD (`Spec 018`)

- **Fecha**: 2026-12-02
- **Estado**: Aceptado (junto con `Spec 018`)
- **Relacionado con**: `specs/features/018-despliegue-staging-cloudflare-r2/spec.md`, `specs/adr/0004-sesion-admin-y-gobierno-editorial.md`, `specs/adr/0005-medios-culturales-storage-y-streaming.md`, `specs/adr/0010-ecosistema-dam-streaming-rfc9110-y-aislamiento-cuotas.md`, `specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md`, `specs/steering/tech-stack.md`

---

## Contexto

Para publicar un entorno de evaluación y pruebas con dominio HTTPS limpio sin incurrir en costos mensuales (**presupuesto estricto: 0 USD/mes**, **sin exigir tarjetas de crédito adicionales**), la auditoría integral del repositorio y de las cuotas cloud vigentes identificó seis restricciones técnicas que deben resolverse arquitectónicamente antes de desplegar:

1. **Recurso de almacenamiento ya disponible (Cloudflare R2)**: Se dispone de una cuenta de Cloudflare operativa con ~100 % de los 10 GB Standard gratuitos de Cloudflare R2 (`1 M` ops Clase A, `10 M` ops Clase B, **0 egress**, `DELETE` gratuitos). `ADR-0012` dejó preparado `IStorageService` (`objectKey` POSIX) y `StorageFactory` (`STORAGE_DRIVER=local|s3`), difiriendo la implementación del adaptador S3/R2 hasta contar con infraestructura cloud. Introducir `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner` en `apps/backend-service` exige una ADR explícita según `specs/steering/tech-stack.md`.
2. **Riesgo de OOM en contenedores gratuitos de 512 MB de RAM**: En `ImageProcessingService.ts`, `sharp` procesa los 4 derivados WebP en paralelo (`Promise.all`) sin desactivar caché interna (`sharp.cache(false)`) ni limitar concurrencia (`sharp.concurrency(1)`), y `adminMediaRoutes.ts` carga subidas completas en memoria (`data.toBuffer()` hasta 100 MB), mientras `@node-rs/argon2` usa 64 MiB por hash y glibc retiene arenas de memoria en `node:24.15.0-slim`.
3. **Límite de ancho de banda saliente del backend gratuito (5 GB/mes en Render Free)**: Si Fastify hace proxy de todo el streaming multimedia (imágenes, audio y video con `Range 206`), el backend gratuito agotaría la cuota mensual de salida y saturaría CPU/RAM. Al mismo tiempo, un bucket público directo rompería la gobernanza editorial (exposición de borradores o elementos en papelera).
4. **Cookies `HttpOnly` cross-site y límite de payload en proxies gratuitos**: `AuthController` emite `misak_rt` (`Path=/auth`) y `misak_at` (`Path=/api/admin/medios`). Sin dominio propio compartido (`eTLD+1`), conectar `*.pages.dev` contra `*.onrender.com` dispara bloqueo de cookies de terceros en Safari/iOS ITP y Brave. Por otro lado, los rewrites externos de Vercel Hobby cortan cuerpos de subida en `4.5 MB` (rompiendo fotos de 5–10 MB, audios y videos).
5. **Anti-spoofing de IP detrás de doble proxy y despertar en frío de PostgreSQL**: `app.ts` define `trustProxy: true` sin validar saltos ni origen del borde, lo que permitiría falsificar `X-Forwarded-For` accediendo directamente a Render y evadir `rateLimitPolicy.ts` o `authRateLimitKey`. Además, Neon Free entra en *scale-to-zero* tras 5 min y puede requerir varios segundos al despertar frente al `connectionTimeoutMillis: 5_000` actual.
6. **Paridad con `nginx.conf` y no-indexación reversible**: El entorno de pruebas requiere replicar CSP, seguridad y cachés PWA de `apps/web-client/nginx.conf`, más `X-Robots-Tag: noindex, nofollow, noarchive` y `robots.txt` restrictivo, parametrizados para no arrastrarlos por error al futuro paso a producción.

---

## Decisión

### 1. Arquitectura A a 0 USD/mes (Sin Tarjetas Adicionales)

Se adopta la **Arquitectura A** desacoplada sobre servicios gratuitos sin tarjeta adicional (aprovechando la cuenta Cloudflare ya operativa):

- **Frontend + Edge Proxy**: **Cloudflare Pages** (`*.pages.dev`, ancho de banda estático ilimitado, CI/CD con `main`/`dev`) + **Cloudflare Pages Functions** (`100.000` req/día, `10 ms` CPU por invocación sin contar espera I/O, payload hasta `100 MB`).
- **Backend API**: **Render Free** con el `Dockerfile` oficial (`node:24.15.0-slim`, `512 MB RAM`, `750 h/mes`, `5 GB/mes` outbound, sin tarjeta).
- **Base de Datos**: **Neon Free** con **PostgreSQL 18** (`1 GB`, `100 CU-h/mes`, sin tarjeta), que soporta nativamente en el esquema `public` las **9 extensiones** usadas en `0001`–`0017` (`btree_gin`, `btree_gist`, `citext`, `pg_trgm`, `unaccent`, `uuid-ossp`, `vector`, `pg_stat_statements`, `pgcrypto`) y despierta automáticamente en `< 1 s`.
- **Almacenamiento Multimedia**: **Cloudflare R2** (`10 GB` Standard, **0 egress**).

Toda la arquitectura preserva portabilidad directa mediante Docker, `pg_dump` estándar y la interfaz `IStorageService` para migrar en el futuro a un servidor dedicado o VPS con `docker/compose.prod.yml` sin reescribir lógica de dominio ni frontend.

### 2. Incorporación de AWS SDK v3 Modular y `S3StorageAdapter`

- Se autoriza incorporar **`@aws-sdk/client-s3`** y **`@aws-sdk/s3-request-presigner`** en `apps/backend-service` (únicas dependencias de runtime añadidas por `Spec 018`).
- Se implementa `S3StorageAdapter` en `apps/backend-service/src/shared/storage/s3-storage.service.ts` sobre `IStorageService` y se habilita `STORAGE_DRIVER=s3` en `storage.factory.ts`:
  - Cliente S3 configurado con `region: S3_REGION` (`auto` para R2), `endpoint: S3_ENDPOINT` (`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`) y **`S3_FORCE_PATH_STYLE=true` obligatorio para R2** (evita fallos TLS sobre subdominios *virtual-hosted* cuando el bucket usa endpoint S3 de Cloudflare R2).
  - `putObject`: `PutObjectCommand` con `ContentType`, `Metadata: { sha256 }` y `CacheControl` opcional.
  - `headObject`: `HeadObjectCommand` mapeando `NotFound`/`404` a `null`.
  - `getObjectStream`: `GetObjectCommand` traduciendo `StreamFileOptions` (`start`, `end`, `suffixLength`) a cabecera S3 `Range` y soportando `headOnly` sin descargar cuerpo (compatible con `media-backfill-variants.ts` y modo `proxy`).
  - `deleteObjects`: `DeleteObjectsCommand` particionado en lotes de hasta `1.000` claves por llamada (en R2 `DELETE` es gratuito y no consume operaciones Clase A/B), tratando claves ausentes como éxito idempotente y retornando `failed[]` a `PapeleraUseCase`.
  - Método opcional en `IStorageService`: `getPresignedReadUrl?(objectKey, options)` usando `getSignedUrl` con firma SigV4 local (sin llamada de red a R2).

### 3. Bucket R2 100 % Privado y Entrega `MEDIA_DELIVERY_MODE=redirect|proxy`

- **Bucket estrictamente privado**: Public Access deshabilitado (sin subdominio `r2.dev`), regla de ciclo de vida abortando *multipart uploads* incompletos tras `1 día`, API Token acotado únicamente a lectura/escritura sobre el bucket del entorno, y política CORS en el bucket permitiendo `GET`/`HEAD` desde el origen del frontend con `ExposeHeaders: ["ETag", "Content-Range", "Accept-Ranges", "Content-Length"]`.
- **Canal público (`GET /api/media/:uuid/stream`)**:
  - `GetMediaStreamUseCase` valida siempre en PostgreSQL `estado === 'ratificado'` y `deletedAt === null` (devolviendo `404` homogéneo para borradores o papelera) y resuelve `If-None-Match` (`304 Not Modified`) antes de firmar.
  - Para peticiones **`HEAD`**, el backend responde con los metadatos y cabeceras HTTP (`Content-Length`, `ETag`, `Accept-Ranges`, `Content-Type`) sin emitir `302` hacia R2, evitando errores de firma SigV4 vinculada al método `GET`.
  - En modo `MEDIA_DELIVERY_MODE=redirect` (activo en staging) y peticiones `GET` estándar (sin descarga), emite **`302 Found`** con `Location` hacia la URL prefirmada R2 de **`TTL = 300 s`** (`MEDIA_PRESIGN_PUBLIC_TTL_SECONDS`) y cabecera **`Cache-Control: private, max-age=240`** + `Vary: Accept` + `ETag`. Fijar `max-age=240` (`< TTL` con margen de `60 s`) permite al navegador reutilizar la respuesta de redirección entre navegaciones inmediatas sin reconsultar Render y sin servir URLs expiradas ni invalidar la caché al rotar la firma.
- **Canal administrativo (`GET /api/admin/medios/:id/stream` y `/uuid/:uuid/stream`)**:
  - Tras validar `authMiddlewareAllowMediaCookie`, `requirePasswordChanged` y `media:read`, en modo `redirect` emite `302 Found` hacia URL prefirmada efímera de **`TTL = 60 s`** (`MEDIA_PRESIGN_ADMIN_TTL_SECONDS`) con `ResponseCacheControl: private, no-store` y `Cache-Control: private, no-store` en la respuesta `302`, impidiendo almacenamiento en caché o Workbox.
- **Descargas (`?download=1`) y garantía `credentials` en cliente web**:
  - La auditoría del cliente web (`apps/web-client/src`) confirma **cero** llamadas `fetch(..., { credentials: 'include' })` hacia `/stream` y **cero** atributos `crossOrigin` en componentes visuales/audio/video (`LazyImage`, `AudioPlayerContext`, `CulturalVideoPlayer`); las 4 descargas admin existentes usan enlaces nativos `<a href="..." download>`.
  - Para `?download=1`, la URL prefirmada incluye `ResponseContentDisposition` (`attachment; filename="..."; filename*=UTF-8''...`) y `Cache-Control: private, no-store`, manteniéndose el conmutador `MEDIA_DOWNLOAD_DELIVERY=redirect|proxy` como respaldo operativo.
- **Exclusión explícita de `/stream` en Workbox / Service Worker**:
  - Se retira la regla `CacheFirst` sobre `/api/media/:uuid/stream` de `workbox.runtimeCaching` en `apps/web-client/vite.config.ts` (superando en este punto `Spec 007 R-012` y `Spec 017 R-002`) y se excluyen explícitamente `/api/media/*/stream` y `/api/admin/medios/*/stream` de cualquier intercepción de `runtimeCaching` (conservando `navigateFallbackDenylist: [/^\/api\//, /^\/auth\//]`). De este modo, el Service Worker nunca ejecuta `fetch()` sobre respuestas `302` hacia R2 (evitando bloqueos de `connect-src 'self'` e interferencias con `Range 206` de audio/video en Safari/iOS).

### 4. Proxy Same-Origin en Cloudflare Pages Functions y Anti-Spoofing de IP (`EDGE_PROXY_SECRET`)

- **Proxy Pages Functions**:
  - Se implementan `apps/web-client/functions/api/[[path]].ts` y `apps/web-client/functions/auth/[[path]].ts` apoyados en un helper compartido (`functions/_shared/proxy.ts`) que reenvía hacia `env.BACKEND_ORIGIN` con `redirect: 'manual'` (devolviendo intactos los `302` hacia R2 para que el binario fluya directo navegador ↔ R2 sin consumir CPU ni ancho de banda de Cloudflare Pages ni Render).
  - **Saneamiento estricto de cabeceras y `CORS_ORIGIN`**: `functions/_shared/proxy.ts` elimina obligatoriamente la cabecera entrante `host`, todas las cabeceras *hop-by-hop* RFC 9110 (`connection`, `keep-alive`, `proxy-authenticate`, `proxy-authorization`, `te`, `trailer`, `transfer-encoding`, `upgrade` y los nombres listados en `Connection`), así como cualquier cabecera `x-misak-edge-secret`/`x-misak-client-ip` enviada por el cliente antes de inyectar las de borde. Preserva `Origin` para que `CORS_ORIGIN` en Render —que **debe incluir `https://<proyecto>.pages.dev`** (y previews autorizados)— valide peticiones mutables (`POST`/`PUT`/`PATCH`/`DELETE`) y `AuthController.validateOrigin()`.
  - Propaga explícitamente cabeceras de streaming y autenticación (`Range`, `If-Range`, `If-None-Match`, `Authorization`, `Cookie`, `X-Client`) y reenvía **todas** las cabeceras `Set-Cookie` (`misak_rt` y `misak_at`) usando `response.headers.getSetCookie()` + `headers.append('set-cookie', ...)` para evitar el colapso en una sola cadena separada por comas.
- **Anti-spoofing de IP sin `trustProxy` permisivo**:
  - Fastify sustituye `trustProxy: true` por `TRUST_PROXY_HOPS` numérico (valor `1` en Render, confiando únicamente en el balanceador inmediato de la plataforma, nunca `trustProxy: 2` ciego).
  - Pages Functions adjunta `X-Misak-Edge-Secret` (`EDGE_PROXY_SECRET`) y `X-Misak-Client-IP` (`CF-Connecting-IP`).
  - Un hook temprano en Fastify valida `X-Misak-Edge-Secret` en tiempo constante (`crypto.timingSafeEqual`) en `/api/*`, `/auth/*` y **`GET /health/ready`** (**eximiendo únicamente `GET /health`** para permitir monitoreo y calentamiento legítimo sin credenciales ni consultas a BD):
    - Si el secreto coincide y `X-Misak-Client-IP` es una IP válida según `node:net` `isIP()`, fija esa IP como cliente efectivo para `rateLimitPolicy.ts`, `authRateLimitKey` y `AuditLog`.
    - Si `EDGE_PROXY_ENFORCE=true` y el secreto falta o no coincide, responde `403 EDGE_PROXY_REQUIRED` bloqueando accesos directos al origen de Render que intenten saltarse el borde, falsificar `X-Forwarded-For` o despertar Neon mediante `/health/ready`.

### 5. Endurecimiento de Memoria (512 MB RAM), Pool Neon y Cold Starts

- **Contención de RAM**:
  - `ImageProcessingService.ts` fija `sharp.cache(false)` y `sharp.concurrency(1)`, y procesa las 4 variantes WebP secuencialmente en lugar de `Promise.all`.
  - `apps/backend-service/Dockerfile` establece `ENV MALLOC_ARENA_MAX=2` y permite parametrizar `NODE_OPTIONS` (`--max-old-space-size=256` en 512 MB).
  - En staging se configura `ARGON2_MEMORY_KIB=19456`, `ARGON2_TIME_COST=3`, `ARGON2_PARALLELISM=1` (mínimo OWASP vigente) y tope `MAX_VIDEO_UPLOAD_MB` configurable (`25 MB` en staging de 512 MB) hasta incorporar subida directa prefirmada `PUT` en una spec futura.
- **Tolerancia a despertar de Neon Free**:
  - `env.ts` y `prisma.ts` incorporan `PG_CONNECT_TIMEOUT_MS` (default `5000`, fijado en **`15000`** ms para staging) y `PG_POOL_MAX` (`8` en staging).
- **Liveness vs. Readiness y mitigación limpia de cold starts**:
  - `GET /health` permanece público como liveness puro sin tocar PostgreSQL (permite mantener caliente el contenedor Render durante ventanas horarias de evaluación sin consumir `CU-hours` de Neon).
  - Se añade `GET /health/ready` con `SELECT 1` (`200` / `503`), protegido con `X-Misak-Edge-Secret` cuando `EDGE_PROXY_ENFORCE=true` y con rate limit estricto (`10 req/min`) para evitar que tráfico externo directo despierte Neon y consuma `CU-hours`.
  - En `web-client`, `queryRetry.ts` añade tolerancia acotada ante `502`/`503`/`504` transitorios de despertar sin reintentar errores `4xx`.

### 6. Paridad de Cabeceras `nginx.conf` y No-Indexación Reversible

- Se mantiene `apps/web-client/public/robots.txt` intacto para producción y se introduce un paso determinista en build gobernado por `VITE_ROBOTS_POLICY=noindex|allow` (default `allow`):
  - Genera `dist/_headers` con la paridad de `nginx.conf`: `Content-Security-Policy` (añadiendo `https://*.r2.cloudflarestorage.com` a `img-src` y `media-src`), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` y reglas de caché para `/sw.js`, `/registerSW.js`, `/manifest.webmanifest`, `/brand/*` y `/assets/*`.
  - Únicamente cuando `VITE_ROBOTS_POLICY=noindex`, inyecta `X-Robots-Tag: noindex, nofollow, noarchive` en `dist/_headers` y genera `dist/robots.txt` con `User-agent: *\nDisallow: /`. Cuando `VITE_ROBOTS_POLICY=allow` (o no se define), omite `X-Robots-Tag: noindex` y conserva el `robots.txt` público de producción.

---

## Consecuencias

### Positivas
- **Despliegue funcional completo a 0 USD/mes sin tarjetas nuevas**: Backend Fastify completo, búsqueda híbrida PG 18, panel admin RBAC con cookies first-party en todos los navegadores y DAM multimedia sobre R2 privado.
- **Protección estricta de soberanía cultural y gobernanza**: Ningún objeto en R2 es públicamente listable ni accesible sin ratificación y validación previa en PostgreSQL; borradores y papelera jamás se exponen.
- **Resistencia a OOM, spoofing y cold starts**: RSS acotado en 512 MB, protección criptográfica en el salto Edge → Backend y margen de 15 s para despertar de Neon.
- **Cero deuda para pasar a producción**: Cambiar de staging a producción dedicada solo requiere `VITE_ROBOTS_POLICY=allow`, ajustar variables de entorno y/o conmutar a `compose.prod.yml`.

### Negativas / Mitigaciones
- **Dependencia de `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner` en backend**: Incrementa ligeramente el tamaño de `node_modules` de producción.
  - *Mitigación*: Usar exclusivamente los paquetes modulares v3 necesarios (sin `aws-sdk` v2 monolítico) y fijar versiones en `pnpm-lock.yaml`.
- **Cold start de Render (~50–60 s) fuera de la ventana de evaluación**: Si un evaluador entra fuera del horario cubierto por el monitor de liveness, la primera petición demorará ~1 min.
  - *Mitigación*: Monitor en `/health` programado durante horario diurno de evaluación (~420–450 h/mes `< 750 h`), `queryRetry.ts` resiliente ante `502`/`503`/`504` y aviso claro en el estado de carga inicial.
- **Límite práctico de subida de video en instancia de 512 MB (`25 MB` en staging)**: `data.toBuffer()` en `adminMediaRoutes.ts` impide aceptar videos de 100 MB en 512 MB RAM.
  - *Mitigación*: Hacer parametrizable `MAX_VIDEO_UPLOAD_MB` (`25 MB` en staging, `100 MB` en VPS) y diferir subida directa prefirmada `PUT` a una spec posterior si los evaluadores requieren videos más pesados.
- **Ausencia de backups automáticos largos en Neon Free (PITR 6 h)**:
  - *Mitigación*: Workflow automatizado diario usando contenedor **`postgres:18-alpine`** (o `postgresql-client-18` para evitar *version mismatch* contra Neon PostgreSQL 18) que ejecuta `pg_dump` cifrado hacia el prefijo privado `backups/db/` de R2 con expiración a 30 días, más respaldo semanal local de R2 vía `rclone`.
