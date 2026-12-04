# Plan Técnico: 018 — Despliegue Staging a 0 USD con Cloudflare R2, Cloudflare Pages, Render y Neon

- **Feature**: `018-despliegue-staging-cloudflare-r2`
- **Estado**: Planificado (listo para `/sdd-tasks`)
- **Fecha**: 2026-12-02
- **Spec**: [`specs/features/018-despliegue-staging-cloudflare-r2/spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/018-despliegue-staging-cloudflare-r2/spec.md)
- **ADR**: [`specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md)

---

## Diseño

```mermaid
flowchart TD
    Browser["Navegador (Chrome / Safari iOS)"] -->|"HTTPS Same-Origin (Cookies HttpOnly, sin SW en /stream)"| CFPages["Cloudflare Pages ('dist/_headers', 'dist/robots.txt', SPA)"]
    CFPages -->|"Functions Proxy (/api/*, /auth/*, sin host/hop-by-hop + X-Misak-Edge-Secret + X-Misak-Client-IP)"| RenderAPI["Render Free ('node:24.15.0-slim', 512 MB RAM, trustProxy: 1, edgeProxyGuard, sharp secuencial)"]
    Monitor["Monitor Diurno Liveness"] -->|"GET /health (público, sin BD)"| RenderAPI
    Ops["SmokeTest / Ops"] -->|"GET /health/ready directo (X-Misak-Edge-Secret + 10 req/min)"| RenderAPI
    RenderAPI -->|"PG_CONNECT_TIMEOUT_MS=15000, PG_POOL_MAX=8"| NeonPG["Neon Free ('PostgreSQL 18', 9 extensiones en public, scale-to-zero < 1s)"]
    RenderAPI -->|"302 Found (TTL 300s / max-age=240 público; TTL 60s / no-store admin)"| Browser
    Browser -->|"GET/HEAD directo con Range 206 nativo (0 egress)"| R2["Cloudflare R2 Privado ('S3_FORCE_PATH_STYLE=true', CORS GET/HEAD, sin r2.dev)"]
    GHA["GitHub Actions Diario ('postgres:18-alpine' pg_dump cifrado)"] -->|"S3 PutObject backups/db/ (30d)"| R2
```

### Arquitectura por Fases

1. **Fase 0 — Endurecimiento de Runtime, Seguridad Base, Tests y Release Baseline (`R-001`–`R-004`)**:
   - **Contención de RAM en 512 MB (`R-001`)**: `ImageProcessingService` aplica `sharp.cache(false)`, `sharp.concurrency(1)` y procesa las 4 variantes WebP secuencialmente; `apps/backend-service/Dockerfile` fija `MALLOC_ARENA_MAX=2` y `NODE_OPTIONS` configurable; `env.ts` / `UploadMediaUseCase` / `adminMediaRoutes` parametrizan `MAX_VIDEO_UPLOAD_MB` (`100` MB por defecto, `25` MB en staging).
   - **Tolerancia Neon y Healthchecks (`R-002`)**: `env.ts` y `prisma.ts` añaden `PG_CONNECT_TIMEOUT_MS` (`5000` default, `15000` en staging) y `PG_POOL_MAX` (`15` default, `8` en staging). `GET /health` queda como liveness puro sin tocar Neon; `GET /health/ready` se implementa en `T-003` con `SELECT 1` y rate limit `10 req/min` (desacoplado de `edgeProxyGuard`, que se conecta en `T-015` de Fase 2 para exigir `X-Misak-Edge-Secret` cuando `EDGE_PROXY_ENFORCE=true`); `server.ts` respeta `FAIL_ON_DB_STARTUP_ERROR` en `production`.
   - **Cookies y Bootstrap (`R-003`)**: `env.ts` valida `COOKIE_SAME_SITE` y exige mínimo 15 caracteres en `ROOT_BOOTSTRAP_PASSWORD`; `AuthController.logout` propaga `httpOnly`, `sameSite` y `secure` al limpiar `misak_rt` y `misak_at`; `RootBootstrapService` blinda que no haya reseteo automático en `production`.
   - **Brechas de tests, datos y validación documental (`R-004`)**: completar tests de `authMiddlewareAllowMediaCookie`, `HeroSlideRepository`, `RootBootstrapService` y `/admin/portada`; añadir `nombreCientifico: Gastropoda` a `C4.S6.E021` en `data/lexicon/v1/lexico.yaml`; validar las 5 suites de integración PG (`0001`–`0017`); y ejecutar únicamente `/docs-gate` en Fase 0 (trasladando el `/version-bump` final de `Specs 007–018` al cierre en Fase 3 / `T-025`).

2. **Fase 1 — Integración Cloudflare R2 (`S3StorageAdapter` y Entrega `302`) (`R-005`–`R-008`)**:
   - **Adaptador S3/R2 (`R-005`)**: incorporar `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner` (`ADR-0013`), extender `IStorageService` con `getPresignedReadUrl?`, implementar `S3StorageAdapter` (`S3_FORCE_PATH_STYLE=true` obligatorio para R2, `putObject`, `headObject`, `getObjectStream` con `Range`/`headOnly`, `deleteObjects` en lotes ≤ 1.000) y habilitar `'s3'` en `StorageFactory`.
   - **Entrega pública `302` y gobernanza (`R-006`)**: en `MEDIA_DELIVERY_MODE=redirect`, `GET /api/media/:uuid/stream` valida `ratificado` + `deletedAt === null` (`404` homogéneo) y `If-None-Match` (`304`) antes de firmar; `HEAD` responde metadatos sin `302` hacia firma `GET`; `GET` (no descarga) responde `302 Found` a R2 con `TTL = 300 s` y `Cache-Control: private, max-age=240`, `ETag` y `Vary: Accept`.
   - **Entrega admin, descargas y SW (`R-007`)**: `GET /api/admin/medios/:id/stream` y `/uuid/:uuid/stream` emiten `302` con `TTL = 60 s` y `Cache-Control: private, no-store`; `?download=1` usa `ResponseContentDisposition: attachment` con respaldo `MEDIA_DOWNLOAD_DELIVERY=proxy`; `RevisionPage.tsx` normaliza a `buildAdminMediaStreamUrl(..., { download: true })`; `vite.config.ts` excluye `/api/media/*/stream` y `/api/admin/medios/*/stream` de `workbox.runtimeCaching` evitando bloqueos `connect-src` en SW y fallos `Range 206` en Safari; y un test estático garantiza cero `fetch(..., { credentials: 'include' })` o `crossOrigin="use-credentials"` sobre `/stream`.
   - **Papelera y Backfill (`R-008`)**: `PapeleraUseCase` resuelve `storageService` de forma perezosa/inyectable con 1 reintento breve ante fallo transitorio en `deleteObjects`, y `media-backfill-variants.ts` opera idempotentemente con `STORAGE_DRIVER=s3`.

3. **Fase 2 — Proxy Edge en Cloudflare Pages, Anti-Spoofing de IP y No-Indexación Reversible (`R-009`–`R-012`)**:
   - **Pages Functions Proxy (`R-009`)**: `functions/_shared/proxy.ts`, `functions/api/[[path]].ts` y `functions/auth/[[path]].ts` eliminan `host`, cabeceras *hop-by-hop* RFC 9110 y `x-misak-*` entrantes, preservan `Origin` (alineado con `CORS_ORIGIN` incluyendo `https://<proyecto>.pages.dev`), usan `redirect: 'manual'` y propagan múltiples `Set-Cookie` mediante `getSetCookie()` + `append()`.
   - **Anti-Spoofing de IP (`R-010`)**: `app.ts` fija `trustProxy: env.TRUST_PROXY_HOPS` (`1` en Render); `edgeProxyGuard` valida `X-Misak-Edge-Secret` con `crypto.timingSafeEqual` en `/api/*`, `/auth/*` y `/health/ready` (eximiendo `GET /health`), valida `X-Misak-Client-IP` con `node:net` `isIP()` para `rateLimitPolicy.ts`, `authRateLimitKey` y `AuditLog`, y responde `403 EDGE_PROXY_REQUIRED` cuando `EDGE_PROXY_ENFORCE=true`.
   - **Cabeceras `nginx.conf` y Build Reversible (`R-011`)**: `apps/web-client/scripts/generate-edge-files.mjs` ejecutado al final de `pnpm build` emite `dist/_headers` (CSP completa con `https://*.r2.cloudflarestorage.com` + cachés PWA/estáticos) y, **solo cuando `VITE_ROBOTS_POLICY=noindex`**, añade `X-Robots-Tag: noindex, nofollow, noarchive` y sobrescribe `dist/robots.txt` con `Disallow: /`.
   - **Resiliencia Cold Start (`R-012`)**: `queryRetry.ts` reintenta con *backoff* acotado `502`/`503`/`504` sin reintentar `4xx`.
   - **Integración Monorepo Cloudflare Pages**: configuración nativa con `Root directory: apps/web-client`, `Build command: pnpm build`, `Build output directory: dist`, `NODE_VERSION=24.15.0` (con descubrimiento nativo de `apps/web-client/functions/`), y respaldo documentado vía GitHub Actions + `wrangler pages deploy` si la imagen nativa de Cloudflare Pages no incluyera Node `24.15.0`.

4. **Fase 3 — Provisión Declarativa, Backups y Smoke Test (`R-013`–`R-014`)**:
   - Manifiesto `render.yaml`, `.env.staging.example`, workflow diario `.github/workflows/backup-db.yml` usando **`postgres:18-alpine`** (`pg_dump` cifrado → R2 `backups/db/` con retención 30 d), `runbook-staging.md` (provisión Neon/R2/Render/Pages, `migrate deploy` → `db:seed` → `taxonomy:import` → `lexicon:import` → `equivalencias:sync`, retiro de `ROOT_BOOTSTRAP_*`, cuentas evaluadores, calentamiento diurno en `/health` y consulta directa a `BACKEND_ORIGIN/health/ready` enviando `X-Misak-Edge-Secret` sin Pages Function adicional), ejecución del smoke test E2E (`1440×900`, `390×844`, `844×390`, Chrome y Safari/iOS) y cierre SDD con `/version-bump` (`Specs 007–018`).

---

## Cambios por archivo

### Backend (`apps/backend-service`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/backend-service/package.json` | Añadir `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner` (`ADR-0013`) | R-005 |
| `apps/backend-service/Dockerfile` | Añadir `ENV MALLOC_ARENA_MAX=2`, soporte `NODE_OPTIONS` y alinear directorio local `/app/storage/media` | R-001 |
| `apps/backend-service/.env.example` | Documentar variables `S3_*` (`S3_FORCE_PATH_STYLE=true`), `MEDIA_DELIVERY_MODE`, `MEDIA_DOWNLOAD_DELIVERY`, `PG_CONNECT_TIMEOUT_MS`, `PG_POOL_MAX`, `COOKIE_SAME_SITE`, `TRUST_PROXY_HOPS`, `MAX_VIDEO_UPLOAD_MB`, `EDGE_PROXY_*`, `FAIL_ON_DB_STARTUP_ERROR` | R-001..R-007, R-010 |
| `apps/backend-service/src/shared/config/env.ts` | Validar con Zod las nuevas variables y validación condicional cuando `STORAGE_DRIVER=s3` (fijando `S3_FORCE_PATH_STYLE` default `true`) y `ROOT_BOOTSTRAP_PASSWORD` min 15 chars | R-001..R-007, R-010 |
| `apps/backend-service/src/shared/config/prisma.ts` | Leer `PG_POOL_MAX` y `PG_CONNECT_TIMEOUT_MS` desde `env.ts` | R-002 |
| `apps/backend-service/src/shared/media/ImageProcessingService.ts` | Aplicar `sharp.cache(false)`, `sharp.concurrency(1)` y procesamiento secuencial de variantes WebP | R-001 |
| `apps/backend-service/src/domain/entities/MedioCultural.ts` | Exponer helper/constante de tope dinámico para video sin romper `MAX_SIZE_VIDEO_BYTES` | R-001 |
| `apps/backend-service/src/application/use-cases/media/UploadMediaUseCase.ts` | Respetar `MAX_VIDEO_UPLOAD_MB` en validación temprana de tamaño de video | R-001 |
| `apps/backend-service/src/api/admin/routes/adminMediaRoutes.ts` | Integrar `MEDIA_DELIVERY_MODE=redirect\|proxy`, `MEDIA_DOWNLOAD_DELIVERY`, URLs prefirmadas de 60 s (`private, no-store`), descarga `?download=1` con `ResponseContentDisposition` y límite dinámico multipart | R-001, R-007 |
| `apps/backend-service/src/shared/storage/storage.service.ts` | Añadir interfaz opcional `PresignReadUrlOptions` y método `getPresignedReadUrl?` en `IStorageService` | R-005 |
| `apps/backend-service/src/shared/storage/s3-storage.service.ts` | Implementar `S3StorageAdapter` (`putObject`, `headObject`, `getObjectStream`, `deleteObjects` en lotes ≤ 1.000, `getPresignedReadUrl`) | R-005, R-006, R-007 |
| `apps/backend-service/src/shared/storage/storage.factory.ts` | Cablear `STORAGE_DRIVER === 's3'` hacia `S3StorageAdapter` usando `env` | R-005 |
| `apps/backend-service/src/presentation/routes/mediaRoutes.ts` | Integrar modo `redirect` (`302` con `TTL=300s`, `Cache-Control: private, max-age=240`, `ETag`, `Vary: Accept`), respuesta `HEAD` sin `302` y `404` homogéneo en borradores | R-006 |
| `apps/backend-service/src/presentation/helpers/sendMediaStream.ts` | Soportar emisión estandarizada de redirección `302` con `ETag`, `Vary: Accept`, `Cache-Control` configurable y cabeceras `nosniff`/`CORP` | R-006, R-007 |
| `apps/backend-service/src/application/use-cases/media/GetMediaStreamUseCase.ts` | Añadir modo metadatos/presign (`skipStreamOpen`) para resolver `304`, `404`, `HEAD` y `302` sin abrir stream binario innecesario | R-006, R-007 |
| `apps/backend-service/src/application/use-cases/admin/PapeleraUseCase.ts` | Resolver `IStorageService` de forma perezosa/inyectable y añadir 1 reintento breve ante error transitorio en `deleteObjects` | R-008 |
| `apps/backend-service/src/presentation/controllers/AuthController.ts` | Usar `env.COOKIE_SAME_SITE` y propagar `httpOnly`, `sameSite` y `secure` en `clearCookie` al hacer logout | R-003 |
| `apps/backend-service/src/application/use-cases/auth/RootBootstrapService.ts` | Asegurar guardia explícita `env.NODE_ENV === 'development'` en reseteo automático | R-003 |
| `apps/backend-service/src/presentation/middleware/edgeProxyGuard.ts` | Validar `X-Misak-Edge-Secret` en tiempo constante en `/api/*`, `/auth/*` y `/health/ready` (eximiendo `/health`) y validar IP cliente con `isIP()` | R-002, R-010 |
| `apps/backend-service/src/app.ts` | Configurar `trustProxy: env.TRUST_PROXY_HOPS`, registrar `edgeProxyGuard`, `GET /health/ready` (rate limit `10 req/min`), y añadir `https://*.r2.cloudflarestorage.com` a Helmet CSP | R-002, R-006, R-007, R-010 |
| `apps/backend-service/src/server.ts` | Aplicar comportamiento fail-fast en `production` cuando `FAIL_ON_DB_STARTUP_ERROR=true` | R-002 |
| `apps/backend-service/src/**/*.test.ts` | Completar y añadir tests unitarios de Fases 0, 1 y 2 (`authMiddleware`, `HeroSlideRepository`, `RootBootstrapService`, `adminHomeRoutes`, `s3-storage`, `storage.factory`, `mediaRoutes`, `adminMediaRoutes`, `edgeProxyGuard`, `app`) | R-001..R-010 |

### Frontend (`apps/web-client`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/web-client/package.json` | Integrar `node scripts/generate-edge-files.mjs` en el script `build` | R-011 |
| `apps/web-client/vite.config.ts` | Retirar regla `CacheFirst` sobre `/api/media/:uuid/stream` y excluir explícitamente `/api/media/*/stream` y `/api/admin/medios/*/stream` de `workbox.runtimeCaching` | R-007 |
| `apps/web-client/src/pages/admin/RevisionPage.tsx` | Normalizar descarga hacia `buildAdminMediaStreamUrl(item.id, { download: true })` | R-007 |
| `apps/web-client/src/lib/queryRetry.ts` | Aplicar reintento con *backoff* acotado en `502`/`503`/`504` sin reintentar `4xx` | R-012 |
| `apps/web-client/functions/_shared/proxy.ts` | Helper proxy Pages Functions: strip de `host`, *hop-by-hop* y `x-misak-*`; preservación de `Origin`; inyección de `X-Misak-Edge-Secret` y `X-Misak-Client-IP`; `redirect: 'manual'`; propagación multi-`Set-Cookie` vía `getSetCookie()` + `append()` | R-009, R-010 |
| `apps/web-client/functions/api/[[path]].ts` | Punto de entrada Pages Function para `/api/*` delegando al helper compartido | R-009, R-010 |
| `apps/web-client/functions/auth/[[path]].ts` | Punto de entrada Pages Function para `/auth/*` delegando al helper compartido | R-009, R-010 |
| `apps/web-client/scripts/generate-edge-files.mjs` | Generador post-build de `dist/_headers` (CSP con `https://*.r2.cloudflarestorage.com` + cachés `nginx.conf`) y no-indexación reversible con `VITE_ROBOTS_POLICY=noindex\|allow` | R-011 |
| `apps/web-client/.env.example` | Documentar `VITE_API_URL=""` (same-origin proxy) y `VITE_ROBOTS_POLICY` | R-011, R-013 |
| `apps/web-client/**/*.test.{ts,tsx}` | Actualizar `serviceWorkerConfig.test.ts`, ampliar permisos `/admin/portada`, añadir test anti-`credentials: 'include'` en `/stream`, tests de `functions/_shared/proxy.test.ts`, `generate-edge-files.test.ts` y `queryRetry.test.ts` | R-004, R-007, R-009..R-012 |

### Infraestructura, Datos y CI/CD

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `data/lexicon/v1/lexico.yaml` | Sincronizar `nombreCientifico: Gastropoda` en la entrada `C4.S6.E021` (*Milu kalik*) | R-004 |
| `package.json` / `CHANGELOG.md` / `apps/*/package.json` | Validación documental `/docs-gate` en Fase 0 y `/version-bump` final de `Specs 007–018` al cierre en `T-025` | R-004 |
| `render.yaml` | Manifiesto declarativo de servicio web Docker gratuito con healthcheck `/health` y variables base documentadas | R-013 |
| `.env.staging.example` | Plantilla completa de variables de staging (`PG_CONNECT_TIMEOUT_MS=15000`, `S3_FORCE_PATH_STYLE=true`, `CORS_ORIGIN`, `ARGON2_MEMORY_KIB=19456`, `EDGE_PROXY_ENFORCE=true`) | R-013 |
| `.github/workflows/backup-db.yml` | Workflow diario (y `workflow_dispatch`) con **`postgres:18-alpine`** ejecutando `pg_dump` cifrado hacia R2 `backups/db/` (30 días) | R-013 |
| `specs/features/018-despliegue-staging-cloudflare-r2/runbook-staging.md` | Guía paso a paso de provisión Neon/R2/Render/CF Pages, secuencia de ingesta, retiro de `ROOT_BOOTSTRAP_*`, cuentas evaluadores, fallback `wrangler` y smoke test | R-013, R-014 |
| `docs/CURRENT-STATE.md` y `specs/steering/tech-stack.md` | Registrar `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` y resultados verificados | R-004, R-013, R-014 |

---

## Contratos de UI/API

### 1. Variables de Entorno Backend (`env.ts`, esquema Zod)

| Variable | Tipo / Validación | Default | Uso en Staging |
| --- | --- | --- | --- |
| `STORAGE_DRIVER` | `enum('local', 's3')` | `'local'` | `'s3'` (Cloudflare R2) |
| `MEDIA_DELIVERY_MODE` | `enum('proxy', 'redirect')` | `'proxy'` | `'redirect'` |
| `MEDIA_DOWNLOAD_DELIVERY` | `enum('proxy', 'redirect')` | `'redirect'` | `'redirect'` (respaldo `'proxy'`) |
| `MEDIA_PRESIGN_PUBLIC_TTL_SECONDS` | `number` (`60..3600`) | `300` | `300` |
| `MEDIA_PRESIGN_ADMIN_TTL_SECONDS` | `number` (`30..300`) | `60` | `60` |
| `S3_ENDPOINT` | `string.url()` (requerido si `s3`) | — | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `S3_REGION` | `string.min(1)` | `'auto'` | `'auto'` |
| `S3_BUCKET` | `string.min(1)` (requerido si `s3`) | — | `'misak-media-staging'` |
| `S3_ACCESS_KEY_ID` | `string.min(1)` (requerido si `s3`) | — | Token scoped solo este bucket |
| `S3_SECRET_ACCESS_KEY` | `string.min(1)` (requerido si `s3`) | — | Secret del token scoped |
| `S3_FORCE_PATH_STYLE` | boolean string (`'true' \| 'false'`) | `true` | **`true`** (obligatorio R2) |
| `PG_POOL_MAX` | `number` (`1..50`) | `15` | `8` |
| `PG_CONNECT_TIMEOUT_MS` | `number` (`1000..60000`) | `5000` | **`15000`** |
| `FAIL_ON_DB_STARTUP_ERROR` | boolean string | `false` | `true` |
| `COOKIE_SAME_SITE` | `enum('lax', 'strict', 'none')` | `'lax'` | `'lax'` (same-origin proxy) |
| `TRUST_PROXY_HOPS` | `number` (`0..10`) | `1` | `1` |
| `EDGE_PROXY_SECRET` | `string.min(32).optional()` | — | Secreto ≥ 32 chars |
| `EDGE_PROXY_ENFORCE` | boolean string | `false` | `true` |
| `MAX_VIDEO_UPLOAD_MB` | `number` (`1..100`) | `100` | `25` |
| `ROOT_BOOTSTRAP_PASSWORD` | `string.min(15).optional()` | — | Retirar tras primer login |
| `CORS_ORIGIN` | CSV de orígenes | `http://localhost:5173,...` | `https://<proyecto>.pages.dev` |

### 2. Puerto `IStorageService` (`storage.service.ts`)

- Se mantiene intacta la firma de `putObject`, `getObjectStream`, `deleteObjects` y `headObject`.
- Se añade método opcional:
  - `getPresignedReadUrl?(objectKey: string, options: { expiresInSeconds: number; responseContentType?: string; responseCacheControl?: string; responseContentDisposition?: string }): Promise<string>`

### 3. Contratos HTTP Backend

- **`GET /health`**: público sin secreto de borde ni BD → `200 { status: 'ok', timestamp, uptime, environment }`.
- **`GET /health/ready`**: protegido por `edgeProxyGuard` (`403 EDGE_PROXY_REQUIRED` si `EDGE_PROXY_ENFORCE=true` y falta secreto) + rate limit de ruta (`10 req/min` por IP efectiva) → ejecuta `SELECT 1` y responde `200 { status: 'ready', database: 'up' }` o `503 { statusCode: 503, code: 'SERVICE_UNAVAILABLE', ... }`.
- **`GET /api/media/:uuid/stream` (modo `redirect`)**:
  - `estado !== 'ratificado'` o eliminado → `404` homogéneo sin consultar R2.
  - `If-None-Match` coincidente → `304 Not Modified`.
  - `HEAD` → `200 OK` con `Content-Type`, `Content-Length`, `ETag`, `Last-Modified`, `Accept-Ranges: bytes` (sin `302` hacia firma `GET`).
  - `GET` (sin `?download=1`) → `302 Found` con `Location: <presigned R2 TTL 300s>`, `ETag`, `Vary: Accept`, `Cache-Control: private, max-age=<min(240, ttl - 60)>`.
- **`GET /api/admin/medios/:id/stream` y `/uuid/:uuid/stream` (modo `redirect`)**:
  - Exige `authMiddlewareAllowMediaCookie` + `requirePasswordChanged` + `media:read`.
  - `GET` → `302 Found` con `Location: <presigned R2 TTL 60s>` y `Cache-Control: private, no-store`; en `?download=1` añade `ResponseContentDisposition: attachment` o usa modo `proxy` si `MEDIA_DOWNLOAD_DELIVERY=proxy`.

### 4. Contrato Proxy Cloudflare Pages Functions (`functions/_shared/proxy.ts`)

- **Bindings `Env`**: `BACKEND_ORIGIN: string`, `EDGE_PROXY_SECRET: string`.
- **Cabeceras eliminadas antes de reenviar**: `host`, `connection`, `keep-alive`, `proxy-authenticate`, `proxy-authorization`, `te`, `trailer`, `transfer-encoding`, `upgrade`, cualquier cabecera listada en `Connection`, y cabeceras entrantes `x-misak-edge-secret` / `x-misak-client-ip`.
- **Cabeceras preservadas / inyectadas**: preserva `Origin`, `Cookie`, `Authorization`, `X-Client`, `Range`, `If-Range`, `If-None-Match`, `Content-Type`; inyecta `X-Misak-Edge-Secret` y `X-Misak-Client-IP` (`CF-Connecting-IP`).
- **Opciones `fetch`**: `{ method, headers, body, redirect: 'manual' }`.
- **Respuesta al navegador**: copia estado y cabeceras excluyendo *hop-by-hop* y `set-cookie`, y añade cada cookie retornada por `upstreamResponse.headers.getSetCookie()` mediante `outHeaders.append('set-cookie', cookie)` (con fallback si `getSetCookie` no existiera en entorno de test).

### 5. Contrato Generador Edge Build (`VITE_ROBOTS_POLICY`) y Workbox

- `VITE_ROBOTS_POLICY` acepta `'noindex'` o `'allow'` (default `'allow'`).
- Emite `dist/_headers` con cabeceras de seguridad y caché equivalentes a `apps/web-client/nginx.conf`, actualizando CSP `img-src` y `media-src` para permitir `https://*.r2.cloudflarestorage.com`.
- Solo si `VITE_ROBOTS_POLICY === 'noindex'`: añade `X-Robots-Tag: noindex, nofollow, noarchive` en `/*` dentro de `dist/_headers` y escribe `dist/robots.txt` (`User-agent: *\nDisallow: /`).
- En `apps/web-client/vite.config.ts`, `workbox.runtimeCaching` excluye `/api/media/*/stream` y `/api/admin/medios/*/stream` (conservando caché de fuentes externas y `navigateFallbackDenylist: [/^\/api\//, /^\/auth\//]`).

---

## Decisiones tomadas

- [`ADR-0013`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md) (**Aceptado**): Arquitectura A a 0 USD/mes, `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, bucket R2 privado con `S3_FORCE_PATH_STYLE=true`, entrega `302` (`max-age=240` público / `no-store` admin), exclusión de `/stream` en Workbox, proxy Pages Functions con limpieza `host`/`hop-by-hop` + `getSetCookie()`, `EDGE_PROXY_SECRET` en `/api/*`, `/auth/*` y `/health/ready`, `PG_CONNECT_TIMEOUT_MS=15000`, `postgres:18-alpine` para backups y no-indexación reversible.
- [`ADR-0012`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md): Reutiliza `IStorageService` sobre `objectKey` POSIX y pipeline `sharp` WebP.
- [`ADR-0010`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0010-ecosistema-dam-streaming-rfc9110-y-aislamiento-cuotas.md): Conserva semántica RFC 9110 (`ETag`, `304`, `Range`, `If-Range`, `416`) y cuotas aisladas por dominio/actor.
- [`ADR-0005`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0005-medios-culturales-storage-y-streaming.md) y [`ADR-0004`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0004-sesion-admin-y-gobierno-editorial.md): Mantienen gobierno editorial (`borrador` vs `ratificado`) y cookies `HttpOnly` `misak_rt`/`misak_at`.

---

## Riesgos y mitigación

| Riesgo | Impacto | Mitigación en Diseño |
| --- | --- | --- |
| Pico OOM de `sharp` o subida de video en 512 MB RAM | Alto | `sharp.cache(false)`, `sharp.concurrency(1)`, bucle secuencial de variantes, `MALLOC_ARENA_MAX=2`, `NODE_OPTIONS=--max-old-space-size=256`, `ARGON2_MEMORY_KIB=19456` y `MAX_VIDEO_UPLOAD_MB=25` en staging |
| Abuso directo de `GET /health/ready` despertando Neon Free | Alto | Exigir `X-Misak-Edge-Secret` cuando `EDGE_PROXY_ENFORCE=true` y rate limit estricto (`10 req/min`), manteniendo `GET /health` sin acceso a BD |
| Service Worker interceptando `302` → R2 (`connect-src`) o `Range 206` en Safari | Alto | Retirar `/api/media/*/stream` de `workbox.runtimeCaching` en `vite.config.ts` y verificar con test estático |
| Fallo de enrutamiento Render o `CORS` por cabecera `host`/hop-by-hop en proxy | Alto | Eliminar `host`, hop-by-hop y `x-misak-*` en `functions/_shared/proxy.ts`, preservar `Origin` y documentar `CORS_ORIGIN=https://<proyecto>.pages.dev` |
| Pérdida de `misak_at` o `misak_rt` en login/refresh proxy | Alto | Usar `headers.getSetCookie()` + `outHeaders.append('set-cookie', ...)` con test unitario dedicado |
| Spoofing de `X-Forwarded-For` directo contra Render | Alto | `trustProxy: 1` + verificación `crypto.timingSafeEqual` de `X-Misak-Edge-Secret` y `isIP()` sobre `X-Misak-Client-IP` |
| Error TLS virtual-hosted contra Cloudflare R2 | Medio | Fijar `S3_FORCE_PATH_STYLE=true` por defecto y obligatorio para R2 |
| Timeout falso al despertar Neon Free desde scale-to-zero | Medio | `PG_CONNECT_TIMEOUT_MS=15000` + backoff acotado en `queryRetry.ts` ante `502`/`503`/`504` |
| *Version mismatch* de `pg_dump` en GitHub Actions | Medio | Usar explícitamente imagen `postgres:18-alpine` (o `postgresql-client-18`) en `.github/workflows/backup-db.yml` |
| Desfase de Node `24.15.0` en build nativo de Cloudflare Pages | Medio | Configurar `NODE_VERSION=24.15.0` y proveer flujo fallback en GitHub Actions con `wrangler pages deploy` |
| Arrastrar `noindex` por error a producción | Alto | `VITE_ROBOTS_POLICY` vale `'allow'` por defecto; `noindex` solo se activa explícitamente en staging |
