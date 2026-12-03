---
id: 018-despliegue-staging-cloudflare-r2
version: 0.1.0
status: in_progress
---

# Tareas: 018 — Despliegue Staging a 0 USD con Cloudflare R2, Cloudflare Pages, Render y Neon

- **Spec**: [`spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/018-despliegue-staging-cloudflare-r2/spec.md)
- **Plan**: [`plan.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/018-despliegue-staging-cloudflare-r2/plan.md)
- **ADR**: [`0013-cloudflare-r2-y-despliegue-staging-cero-costo.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md)

> [!NOTE]
> Ejecutar `/version-gate` antes de modificar código (Constitución C2.4). Cada tarea atómica (`T-001`–`T-025`) se delega al agente especialista indicado (`@backend`, `@frontend`, `@tester`, `@devops`, `@reviewer`) con el contexto mínimo de la tarea y su requisito asociado.

## Fase 0 — Endurecimiento de Runtime, Seguridad Base, Tests y Release Baseline (`R-001`–`R-004`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-001 | **[@backend]** Extender `env.ts` y `prisma.ts` con `PG_CONNECT_TIMEOUT_MS` (default `5000`, staging `15000`), `PG_POOL_MAX`, `COOKIE_SAME_SITE`, `TRUST_PROXY_HOPS`, `MAX_VIDEO_UPLOAD_MB`, `FAIL_ON_DB_STARTUP_ERROR` y longitud mínima de `ROOT_BOOTSTRAP_PASSWORD` en `15` caracteres | R-001, R-002, R-003 | done |
| T-002 | **[@backend]** Endurecer `ImageProcessingService.ts` (`sharp.cache(false)`, `sharp.concurrency(1)`, generación secuencial de las 4 variantes WebP) y parametrizar el límite máximo de video en `MedioCultural.ts`, `UploadMediaUseCase.ts` y `adminMediaRoutes.ts` usando `MAX_VIDEO_UPLOAD_MB` | R-001 | done |
| T-003 | **[@backend]** Configurar `trustProxy: env.TRUST_PROXY_HOPS` en `app.ts`, mantener `GET /health` liveness sin BD, añadir `GET /health/ready` (`SELECT 1` + rate limit `10 req/min`, dejando el enlace con `edgeProxyGuard` estrictamente para `T-015`) y aplicar fail-fast en `server.ts` según `FAIL_ON_DB_STARTUP_ERROR` | R-002, R-010 | done |
| T-004 | **[@backend]** Leer `env.COOKIE_SAME_SITE` en `AuthController.ts` propagando `httpOnly`, `sameSite` y `secure` en `reply.clearCookie()` durante `logout`, y reforzar la guardia de `RootBootstrapService.ts` para impedir reseteo automático en `production` | R-003 | done |
| T-005 | **[@devops]** Actualizar `apps/backend-service/Dockerfile` (`ENV MALLOC_ARENA_MAX=2`, soporte `NODE_OPTIONS` y alinear directorio `/app/storage/media`) y sincronizar `nombreCientifico: Gastropoda` en `C4.S6.E021` dentro de `data/lexicon/v1/lexico.yaml` | R-001, R-004 | done |
| T-006 | **[@tester]** Completar suites unitarias backend faltantes (`authMiddlewareAllowMediaCookie` en `authMiddleware.test.ts`, crear `HeroSlideRepository.test.ts`, ampliar `RootBootstrapService.test.ts`, `adminHomeRoutes.test.ts`, `AuthController.test.ts`, `ImageProcessingService.test.ts` y `app.test.ts` para `/health` y `/health/ready`) | R-001..R-004 | done |
| T-007 | **[@tester]** Completar cobertura frontend de matriz de 6 roles/permisos en `/admin/portada` (`adminRoutes.test.ts` y `AdminPortadaPage.test.tsx`), añadir migración idempotente `0018_users_profile_and_lockout` para paridad de esquema limpio y verificar en verde las 5 suites de integración PostgreSQL (`0001`–`0018`) | R-004 | done |
| T-008 | **[@devops]** Ejecutar validación `/docs-gate` de Fase 0 (sin `/version-bump` ni creación de tags intermedios en la rama `feat/018`; el `/version-bump` final pasa a `T-025`) | R-004 | done |

## Fase 1 — Integración Cloudflare R2 (`S3StorageAdapter` y Entrega `302`) (`R-005`–`R-008`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-009 | **[@backend]** Instalar `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner` (`ADR-0013`), extender `IStorageService` (`storage.service.ts`) con `getPresignedReadUrl?`, y añadir variables `S3_*` (`S3_FORCE_PATH_STYLE=true` por defecto y obligatorio para R2), `MEDIA_DELIVERY_MODE`, `MEDIA_DOWNLOAD_DELIVERY` y TTLs en `env.ts` y `.env.example` | R-005, R-006, R-007 | pending |
| T-010 | **[@backend]** Implementar `S3StorageAdapter` (`src/shared/storage/s3-storage.service.ts`: `putObject`, `headObject`, `getObjectStream` con `Range`/`headOnly`, `deleteObjects` en lotes `≤ 1.000` claves, `getPresignedReadUrl` con `ResponseContentDisposition` y `ResponseCacheControl`) y habilitar `'s3'` en `storage.factory.ts` | R-005 | pending |
| T-011 | **[@backend]** Integrar `MEDIA_DELIVERY_MODE=redirect\|proxy` y `MEDIA_DOWNLOAD_DELIVERY` en `GetMediaStreamUseCase.ts`, `sendMediaStream.ts`, `mediaRoutes.ts` (`302` público `TTL=300s` + `Cache-Control: private, max-age=240`, `HEAD` sin `302`, `304`, `404` homogéneo en borradores) y `adminMediaRoutes.ts` (`302` admin `TTL=60s` + `private, no-store`, `?download=1` seguro), más `https://*.r2.cloudflarestorage.com` en Helmet CSP (`app.ts`) | R-006, R-007 | pending |
| T-012 | **[@backend]** Resolver `IStorageService` de forma perezosa/inyectable en `PapeleraUseCase.ts` con 1 reintento breve ante fallos transitorios en `deleteObjects`, y validar ejecución idempotente de `scripts/media-backfill-variants.ts` con `STORAGE_DRIVER=s3` | R-008 | pending |
| T-013 | **[@frontend]** Normalizar descarga en `RevisionPage.tsx` con `buildAdminMediaStreamUrl(item.id, { download: true })`, retirar `CacheFirst` sobre `/api/media/:uuid/stream` en `apps/web-client/vite.config.ts` excluyendo `/api/media/*/stream` y `/api/admin/medios/*/stream` de `workbox.runtimeCaching`, y actualizar `serviceWorkerConfig.test.ts` | R-007 | pending |
| T-014 | **[@tester]** Crear y ejecutar pruebas de Fase 1 (`s3-storage.service.test.ts`, `storage.factory.test.ts`, `mediaRoutes.test.ts` `302`/`max-age=240`/`HEAD`/`404`, `adminMediaRoutes.test.ts` `302`/`no-store`/`?download=1`, `PapeleraUseCase.test.ts` reintento, y test estático anti-`credentials: 'include'` / anti-`crossOrigin` en `/stream` + exclusión SW en `web-client`) | R-005..R-008 | pending |

## Fase 2 — Proxy Edge en Cloudflare Pages, Anti-Spoofing de IP y No-Indexación Reversible (`R-009`–`R-012`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-015 | **[@backend]** Implementar `edgeProxyGuard` (`src/presentation/middleware/edgeProxyGuard.ts` + registro en `app.ts` + `EDGE_PROXY_SECRET`/`EDGE_PROXY_ENFORCE` en `env.ts`): verificación `crypto.timingSafeEqual` en `/api/*`, `/auth/*` y `/health/ready` (eximiendo `GET /health`), rechazo `403 EDGE_PROXY_REQUIRED`, validación IP `node:net` `isIP()` sobre `X-Misak-Client-IP` y enlace a `rateLimitPolicy.ts`, `authRateLimitKey` y `AuditLog` | R-002, R-010 | pending |
| T-016 | **[@frontend]** Implementar `apps/web-client/functions/_shared/proxy.ts`, `functions/api/[[path]].ts` y `functions/auth/[[path]].ts`: eliminar `host`, cabeceras *hop-by-hop* RFC 9110 y `x-misak-*` entrantes; preservar `Origin`, `Range`, `If-Range`, `If-None-Match`, `Cookie`, `Authorization` y `X-Client`; inyectar `X-Misak-Edge-Secret` y `X-Misak-Client-IP` (`CF-Connecting-IP`); usar `redirect: 'manual'`; y propagar múltiples `Set-Cookie` mediante `getSetCookie()` + `append()` | R-009, R-010 | pending |
| T-017 | **[@frontend]** Crear `apps/web-client/scripts/generate-edge-files.mjs` e integrarlo al `build` de `apps/web-client/package.json` parametrizado por `VITE_ROBOTS_POLICY=noindex\|allow` (default `allow`), emitiendo `dist/_headers` (CSP con `https://*.r2.cloudflarestorage.com` + cachés `nginx.conf` + `X-Robots-Tag` solo en `noindex`) y `dist/robots.txt` (`Disallow: /` solo en `noindex`) sin alterar `public/robots.txt` | R-011 | pending |
| T-018 | **[@frontend]** Ajustar `apps/web-client/src/lib/queryRetry.ts` para aplicar *backoff* acotado ante `502`/`503`/`504` manteniendo cero reintentos `4xx`, verificar aviso amigable de despertar y validar presupuesto de bundle R-023 con `node scripts/check-bundle-size.mjs` | R-012 | pending |
| T-019 | **[@tester]** Crear suites unitarias de Fase 2 (`edgeProxyGuard.test.ts` anti-spoofing/`403`/`/health` exento/`/health/ready` protegido, `functions/_shared/proxy.test.ts` multi-`Set-Cookie` `getSetCookie()`/strip `host` y *hop-by-hop*/`Origin`/`302 manual`, `scripts/generate-edge-files.test.ts` `noindex` vs `allow`, y `queryRetry.test.ts` `502`/`503`/`504`) | R-009..R-012 | pending |
| T-020 | **[@reviewer]** Ejecutar validación integral de Fases 0–2 (`pnpm run ci`, `pnpm test:backend:coverage`, `pnpm test:coverage --run`, `pnpm build:backend`, `pnpm build:web` + `check-bundle-size.mjs`) y auditoría read-only `/check-arch` + `/review` | R-001..R-012 | pending |

## Fase 3 — Provisión Declarativa, Runbook Operativo, Respaldos y Smoke Test (`R-013`–`R-014`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-021 | **[@devops]** Crear manifiesto declarativo `render.yaml`, plantilla `.env.staging.example` (fijando `PG_CONNECT_TIMEOUT_MS=15000`, `PG_POOL_MAX=8`, `S3_FORCE_PATH_STYLE=true`, `CORS_ORIGIN=https://<proyecto>.pages.dev`, `ARGON2_MEMORY_KIB=19456`, `EDGE_PROXY_ENFORCE=true`) y actualizar `apps/web-client/.env.example` | R-013 | pending |
| T-022 | **[@devops]** Crear `.github/workflows/backup-db.yml` ejecutando `pg_dump` desde contenedor **`postgres:18-alpine`** cifrado hacia prefijo privado `backups/db/` en R2 (retención 30 días), y añadir flujo fallback `wrangler pages deploy` para Node `24.15.0` | R-013 | pending |
| T-023 | **[@devops]** Redactar `specs/features/018-despliegue-staging-cloudflare-r2/runbook-staging.md` (provisión Neon PG 18, bucket privado R2 + CORS + Lifecycle + token scoped, Render, CF Pages `Root directory: apps/web-client` + `CORS_ORIGIN`, secuencia `migrate deploy` → `db:seed` → `taxonomy:import` → `lexicon:import` → `equivalencias:sync`, retiro de `ROOT_BOOTSTRAP_*`, cuentas evaluadores, calentamiento diurno en `/health`, consulta directa a `BACKEND_ORIGIN/health/ready` enviando `X-Misak-Edge-Secret` sin Pages Function adicional y backup `rclone`) | R-013 | pending |
| T-024 | **[@devops]** Desplegar staging, ejecutar ingesta inicial + verificación de `C4.S6.E021` (`Gastropoda`) y completar la matriz de *smoke test* E2E (`1440×900`, `390×844`, `844×390`, Chrome y Safari/iOS) consultando `BACKEND_ORIGIN/health/ready` directamente con `X-Misak-Edge-Secret` y registrando evidencias | R-013, R-014 | pending |
| T-025 | **[@reviewer]** Completar `## Trazabilidad` en `spec.md`, actualizar `docs/CURRENT-STATE.md` y `specs/steering/tech-stack.md` (`@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner`), ejecutar `/docs-gate`, `/version-bump` (actualizando versión y `CHANGELOG.md` con `Specs 007–018`), `/merge-gate` y cerrar sesión en Engram | R-004, R-013, R-014 | pending |
