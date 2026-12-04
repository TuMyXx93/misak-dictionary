---
id: 018-despliegue-staging-cloudflare-r2
version: 0.1.0
status: approved
cultural-gate: false
supersedes:
  - specs/archive/007-medios-escalonados (R-012 CacheFirst en Workbox sobre /api/media/:uuid/stream)
  - specs/features/017-gestion-visual-hero-taxonomia-dam (R-002 plugin cacheWillUpdate sobre /api/media/:uuid/stream)
---

# 018 — Despliegue Staging a 0 USD con Cloudflare R2, Cloudflare Pages, Render y Neon

## Contexto

Con las Specs `001`–`017` consolidadas en `main`, el Diccionario Misak (`Wamtɵrmarɵpik`) requiere publicarse en un entorno de prueba y evaluación con dominio HTTPS limpio (`*.pages.dev`) a presupuesto estricto **0 USD/mes** y **sin tarjetas adicionales**, manteniendo operativos el backend Fastify 5, la búsqueda híbrida PostgreSQL 18, el panel administrativo RBAC y el ecosistema DAM sobre el almacenamiento ya disponible en **Cloudflare R2** (`ADR-0012` y `ADR-0013`).

La auditoría técnica del repositorio detectó brechas concretas que deben cerrarse en cuatro fases ordenadas (`Fase 0` → `Fase 1` → `Fase 2` → `Fase 3`) antes de abrir acceso a evaluadores externos: riesgo de OOM en `512 MB RAM` (`sharp` en paralelo y tope de subida de video), timeout corto para el despertar en frío de Neon (`5 s`), atributos faltantes en `clearCookie` y validación de `COOKIE_SAME_SITE`, cobertura de tests incompleta en middleware/Hero/bootstrap, paridad de `nombreCientifico` para `C4.S6.E021` en `lexico.yaml`, implementación del adaptador `S3StorageAdapter` con entrega `302` prefirmada a R2 privado, proxy `same-origin` en Cloudflare Pages Functions con protección anti-spoofing de IP y no-indexación reversible.

> **Nota sobre `cultural-gate: false`:** Esta spec no introduce, renombra ni altera nombres propios en Namtrik, glosas culturales ni términos del glosario (`C1.1`–`C1.3`); únicamente sincroniza en `data/lexicon/v1/lexico.yaml` el nombre científico `Gastropoda` en `C4.S6.E021` ya ratificado previamente en `Spec 012` (migración `0015`).

---

## Requisitos (EARS)

### Fase 0 — Endurecimiento de Runtime, Seguridad Base, Tests y Release Baseline

- **R-001 (Endurecimiento de memoria `sharp` y contenedor 512 MB)** — CUANDO `ImageProcessingService` procese una imagen raster, EL SISTEMA DEBERÁ configurar `sharp.cache(false)` y `sharp.concurrency(1)` y generar las 4 variantes WebP de forma secuencial para minimizar picos de RSS; ADEMÁS, `apps/backend-service/Dockerfile` DEBERÁ fijar `MALLOC_ARENA_MAX=2` y soportar `NODE_OPTIONS` configurable, y `env.ts`/`UploadMediaUseCase` DEBERÁN parametrizar `MAX_VIDEO_UPLOAD_MB` (default `100` MB, configurable a `25` MB en instancias de `512 MB`).
- **R-002 (Tolerancia a despertar en frío de Neon y healthchecks desacoplados)** — EL SISTEMA DEBERÁ exponer `PG_CONNECT_TIMEOUT_MS` (default `5000`, configurable a `15000` en staging) y `PG_POOL_MAX` (default `15`) en `env.ts` y aplicarlos en `prisma.ts`; `GET /health` DEBERÁ permanecer público y responder liveness HTTP `200` sin consultar PostgreSQL para evitar despertares innecesarios de Neon; `GET /health/ready` DEBERÁ ejecutar `SELECT 1` respondiendo `200` o `503 SERVICE_UNAVAILABLE`, protegido por `X-Misak-Edge-Secret` cuando `EDGE_PROXY_ENFORCE=true` (`403 EDGE_PROXY_REQUIRED`) y con rate limit estricto de ruta (`10 req/min`) incluso si `EDGE_PROXY_ENFORCE=false`; y en `NODE_ENV=production` `server.ts` DEBERÁ fallar de forma explícita si la configuración crítica o el arranque inicial de BD son inválidos según `FAIL_ON_DB_STARTUP_ERROR`.
- **R-003 (Validación de cookies, `clearCookie` coherente y `RootBootstrapService` seguro)** — EL SISTEMA DEBERÁ validar `COOKIE_SAME_SITE` (`lax | strict | none`) en `env.ts` y elevar la longitud mínima de `ROOT_BOOTSTRAP_PASSWORD` a `15` caracteres (alineada con `seed.ts`); `AuthController.logout` DEBERÁ invocar `reply.clearCookie` propagando `httpOnly`, `sameSite` y `secure` coherentes con `buildCookieOptions`; y `RootBootstrapService` NO DEBERÁ ejecutar su rama de reseteo automático de contraseña cuando `NODE_ENV === 'production'`.
- **R-004 (Cobertura de brechas críticas, paridad de `lexico.yaml` y validación documental)** — EL SISTEMA DEBERÁ completar pruebas unitarias para `authMiddlewareAllowMediaCookie` (`authMiddleware.test.ts`), `HeroSlideRepository` (`HeroSlideRepository.test.ts`), `RootBootstrapService` en modo producción/error (`RootBootstrapService.test.ts`) y matriz completa de roles/permisos de `/admin/portada` (`adminRoutes.test.ts`, `AdminPortadaPage.test.tsx` y `adminHomeRoutes.test.ts`); DEBERÁ sincronizar `nombreCientifico: Gastropoda` en `C4.S6.E021` dentro de `data/lexicon/v1/lexico.yaml`, verificar en Verde las 5 suites de integración PostgreSQL (`0001`–`0017`) y ejecutar validación `/docs-gate` en Fase 0 (reservando el `/version-bump` final con versión y `CHANGELOG.md` de `Specs 007–018` para el cierre de la feature en `T-025`).

### Fase 1 — Integración Cloudflare R2 (`S3StorageAdapter` y Entrega Presigned `302`)

- **R-005 (Adaptador `S3StorageAdapter` sobre `IStorageService` y `StorageFactory`)** — CUANDO `STORAGE_DRIVER=s3`, `createStorageService()` DEBERÁ instanciar `S3StorageAdapter` (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, `ADR-0013`) validando en `env.ts` la presencia condicional de `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` (default `true`, **obligatorio `true` para endpoints Cloudflare R2**), `MEDIA_DELIVERY_MODE` y los TTLs; EL ADAPTADOR DEBERÁ implementar `putObject`, `headObject` (`null` ante `404`/`NotFound`), `getObjectStream` con cabecera `Range` S3 y `headOnly`, `deleteObjects` en lotes de hasta `1.000` claves, y `getPresignedReadUrl`.
- **R-006 (Entrega pública `302` con caché efectiva `max-age=240` y gobernanza estricta)** — MIENTRAS `MEDIA_DELIVERY_MODE=redirect`, `GET /api/media/:uuid/stream` DEBERÁ verificar en PostgreSQL `estado === 'ratificado'` y `deletedAt === null` (devolviendo `404` homogéneo ante borradores o eliminados) y evaluar `If-None-Match` (`304 Not Modified`) antes de firmar; ante `HEAD` DEBERÁ responder cabeceras de metadatos sin redirigir a una firma `GET`; ante `GET` (sin `?download=1`) DEBERÁ responder `302 Found` hacia una URL prefirmada de R2 privado con `TTL = 300 s` (`MEDIA_PRESIGN_PUBLIC_TTL_SECONDS`, configurable) y `Cache-Control: private, max-age=240` (`≤ TTL - 60 s`), `ETag` y `Vary: Accept`.
- **R-007 (Streaming admin efímero, descargas seguras, exclusión SW en `/stream` e invariante anti-`credentials`)** — MIENTRAS `MEDIA_DELIVERY_MODE=redirect`, `GET /api/admin/medios/:id/stream` y `/uuid/:uuid/stream` DEBERÁN emitir `302 Found` hacia URL prefirmada R2 de `TTL = 60 s` (`MEDIA_PRESIGN_ADMIN_TTL_SECONDS`) con `Cache-Control: private, no-store` tanto en la respuesta `302` como en `ResponseCacheControl` de R2; las descargas `?download=1` DEBERÁN fijar `ResponseContentDisposition` (`attachment`) con soporte de respaldo `MEDIA_DOWNLOAD_DELIVERY=proxy`; `RevisionPage.tsx` DEBERÁ usar `buildAdminMediaStreamUrl(..., { download: true })`; `apps/web-client/vite.config.ts` DEBERÁ excluir explícitamente `/api/media/*/stream` y `/api/admin/medios/*/stream` de `workbox.runtimeCaching` (conservando `navigateFallbackDenylist: [/^\/api\//, /^\/auth\//]`) para evitar que un `fetch()` del Service Worker dispare bloqueos de `connect-src` al seguir `302` hacia R2 o interfiera con `Range 206` en Safari; y EL CLIENTE WEB NO DEBERÁ invocar `fetch(..., { credentials: 'include' })` ni usar `crossOrigin="use-credentials"` sobre URLs `/stream`, garantizado por prueba automatizada.
- **R-008 (Limpieza resiliente en Papelera y backfill contra R2)** — `PapeleraUseCase` DEBERÁ resolver `IStorageService` de forma perezosa o inyectable y aplicar 1 reintento breve ante fallos transitorios de red en `deleteObjects` manteniendo logging estructurado; ADEMÁS, el script CLI `media-backfill-variants.ts` DEBERÁ operar de forma idempotente cuando `STORAGE_DRIVER=s3` esté activo.

### Fase 2 — Proxy Edge en Cloudflare Pages, Anti-Spoofing de IP y No-Indexación Reversible

- **R-009 (Proxy streaming same-origin en Pages Functions con propagación multi-`Set-Cookie` y saneamiento de cabeceras)** — LOS MANEJADORES `apps/web-client/functions/api/[[path]].ts` y `apps/web-client/functions/auth/[[path]].ts` (vía helper compartido `functions/_shared/proxy.ts`) DEBERÁN eliminar la cabecera entrante `host`, cabeceras *hop-by-hop* RFC 9110 (`connection`, `keep-alive`, `proxy-*`, `te`, `trailer`, `transfer-encoding`, `upgrade`) y cabeceras `x-misak-*` del cliente antes de reenviar hacia `BACKEND_ORIGIN` con `redirect: 'manual'`, preservando `Origin` (alineado con `CORS_ORIGIN` incluyendo `https://<proyecto>.pages.dev`), método, cuerpo en streaming, `Range`, `If-Range`, `If-None-Match`, `Authorization`, `Cookie` y `X-Client`, y propagando múltiples cabeceras `Set-Cookie` (`misak_rt` y `misak_at`) mediante `getSetCookie()` + `headers.append('set-cookie', ...)`, validado con pruebas unitarias dedicadas.
- **R-010 (Verificación anti-spoofing de IP en el salto Edge → Backend)** — FASTIFY DEBERÁ configurar `trustProxy` al entero `TRUST_PROXY_HOPS` (`1` en Render, nunca `trustProxy: true` ilimitado); LAS PAGES FUNCTIONS DEBERÁN adjuntar `X-Misak-Edge-Secret` (`EDGE_PROXY_SECRET`) y `X-Misak-Client-IP` (`CF-Connecting-IP`); EL BACKEND DEBERÁ validar `X-Misak-Edge-Secret` en tiempo constante (`crypto.timingSafeEqual`) en `/api/*`, `/auth/*` y `/health/ready` (eximiendo únicamente `GET /health`), aceptar `X-Misak-Client-IP` solo tras validar formato con `node:net` `isIP()` para `rateLimitPolicy.ts`, `authRateLimitKey` y `AuditLog`, y rechazar peticiones directas sin secreto válido con `403 EDGE_PROXY_REQUIRED` cuando `EDGE_PROXY_ENFORCE=true`.
- **R-011 (Paridad de cabeceras `nginx.conf` y no-indexación reversible por entorno)** — EL BUILD DE `apps/web-client` DEBERÁ ejecutar un generador parametrizado por `VITE_ROBOTS_POLICY=noindex|allow` (default `allow`) que emita `dist/_headers` replicando CSP (incluyendo `https://*.r2.cloudflarestorage.com` en `img-src` y `media-src`), cabeceras de seguridad y políticas de caché PWA/estáticos de `nginx.conf`; CUANDO `VITE_ROBOTS_POLICY=noindex`, DEBERÁ añadir `X-Robots-Tag: noindex, nofollow, noarchive` en `dist/_headers` y emitir `dist/robots.txt` con `Disallow: /`; CUANDO `VITE_ROBOTS_POLICY=allow`, NO DEBERÁ incluir `X-Robots-Tag: noindex` y conservará `public/robots.txt`, respaldado por pruebas unitarias de ambos modos.
- **R-012 (Resiliencia UX ante *cold starts* en frontend)** — `queryRetry.ts` DEBERÁ aplicar reintento con *backoff* acotado ante respuestas transitorias `502`, `503` o `504` (manteniendo cero reintentos ante `4xx` incluyendo `401`, `403`, `409` y `429`), permitiendo que la UI pública informe de manera amigable cuando el entorno de prueba esté despertando.

### Fase 3 — Provisión Declarativa, Runbook Operativo, Respaldos y Smoke Test

- **R-013 (Provisión reproducible, cuentas de evaluadores y respaldos a 0 USD)** — EL REPOSITORIO DEBERÁ incluir configuración declarativa de staging (`render.yaml` o manifiesto equivalente y `.env.staging.example` fijando `S3_FORCE_PATH_STYLE=true` para R2 y documentando `CORS_ORIGIN` incluyendo `https://<proyecto>.pages.dev`), secuencia documentada de inicialización idempotente sobre Neon PostgreSQL 18 (`prisma migrate deploy` → `db:seed` → `taxonomy:import -- --apply` → `lexicon:import -- --apply` → `equivalencias:sync`), guía operativa para retirar `ROOT_BOOTSTRAP_*` tras el primer login y crear cuentas nominales por rol de evaluación, y workflow diario usando **`postgres:18-alpine`** (o `postgresql-client-18`) para ejecutar `pg_dump` cifrado hacia prefijo privado `backups/db/` en R2 con retención de 30 días.
- **R-014 (Smoke test integral post-despliegue en Desktop y Móvil)** — TRAS DESPLEGAR EN STAGING, EL EQUIPO DEBERÁ ejecutar y registrar el plan de *smoke test* completo cubriendo `/health` y `/health/ready`, cabeceras CSP/`X-Robots-Tag`, navegación Home/Taxonomía, buscador híbrido (`ɵ`/`o`, `ú`/`u`, `Gastropoda`), streaming R2 `302` + `206 Range` + `404` en borradores, flujo de cookies admin (`misak_rt`/`misak_at`) en Chrome y Safari/iOS, límites `403`/`429`, y validación responsive en desktop (`1440×900`) y móvil vertical/horizontal (`390×844` y `844×390`).

---

## Criterios de Aceptación (Gherkin)

### R-001

```gherkin
Escenario: Procesamiento de imagen de alta resolución en entorno de 512 MB RAM sin fuga de caché
  Dado un backend configurado con sharp.cache(false), sharp.concurrency(1) y MAX_VIDEO_UPLOAD_MB=25
  Cuando un editor sube una fotografía válida de 12 MP por POST /api/admin/medios/upload
  Entonces ImageProcessingService genera secuencialmente las 4 variantes WebP (thumb_320, card_640, medium_1024, hero_1600) sin EXIF/GPS
  Y una subida de video de 30 MB es rechazada con HTTP 400 antes de saturar la memoria del contenedor
```

### R-002

```gherkin
Escenario: Neon Free despierta sin timeout prematuro y /health/ready está protegido contra abuso externo
  Dado PG_CONNECT_TIMEOUT_MS=15000, EDGE_PROXY_ENFORCE=true y la base de datos Neon suspendida por inactividad
  Cuando un monitor externo consulta GET /health sin secreto de borde
  Entonces Fastify responde HTTP 200 sin abrir conexión hacia Neon
  Cuando un cliente directo sin X-Misak-Edge-Secret válido consulta GET /health/ready
  Entonces Fastify rechaza la petición con HTTP 403 EDGE_PROXY_REQUIRED antes de consultar PostgreSQL
  Cuando llega una petición pública legítima que consulta PostgreSQL y Neon tarda 4 segundos en despertar
  Entonces Prisma espera dentro del umbral de 15000 ms y responde HTTP 200 sin error P1001
  Y GET /health/ready con secreto válido (respetando rate limit 10 req/min) ejecuta SELECT 1 devolviendo 200 o 503
```

### R-003

```gherkin
Escenario: Logout limpia cookies HttpOnly con atributos coherentes y RootBootstrapService protege producción
  Dado NODE_ENV=production y un super_admin existente en base de datos
  Cuando se arranca el servidor con variables ROOT_BOOTSTRAP_* definidas
  Entonces RootBootstrapService devuelve false sin ejecutar ningún reseteo automático de contraseña
  Y cuando un administrador cierra sesión vía POST /auth/logout con X-Client: web-admin
  Entonces Fastify emite Set-Cookie de limpieza para misak_rt y misak_at conservando httpOnly, sameSite y secure
```

### R-004

```gherkin
Escenario: Brechas de pruebas cubiertas, paridad de C4.S6.E021 y validación /docs-gate
  Dado un entorno PostgreSQL limpio inicializado con migraciones 0001-0017 e importación de data/lexicon/v1/lexico.yaml
  Cuando se busca "Gastropoda" en la API pública
  Entonces el sentido C4.S6.E021 (Milu kalik) aparece con su nombreCientifico intacto
  Y las suites unitarias de authMiddlewareAllowMediaCookie, HeroSlideRepository, RootBootstrapService y /admin/portada junto con las 5 suites de integración PG y /docs-gate pasan al 100%
```

### R-005

```gherkin
Escenario: StorageFactory instancia S3StorageAdapter contra Cloudflare R2 y borra en lotes
  Dado STORAGE_DRIVER=s3 con credenciales válidas para endpoint R2 y forcePathStyle habilitado
  Cuando UploadMediaUseCase sube un archivo original y 4 variantes WebP y luego PapeleraUseCase purga los registros
  Entonces S3StorageAdapter ejecuta PutObjectCommand con objectKey POSIX y DeleteObjectsCommand en lotes <= 1000 claves
  Y headObject ante clave inexistente retorna null sin lanzar excepción no controlada
```

### R-006

```gherkin
Escenario: Streaming público emite 302 a R2 privado con Cache-Control max-age=240 y protege borradores
  Dado MEDIA_DELIVERY_MODE=redirect, MEDIA_PRESIGN_PUBLIC_TTL_SECONDS=300 y un medio ratificado en R2 privado
  Cuando un visitante solicita GET /api/media/:uuid/stream?v=card_640&h=<hash8>
  Entonces el backend responde HTTP 302 Found con Location prefirmada de R2, ETag, Vary: Accept y Cache-Control: private, max-age=240
  Cuando el cliente envía HEAD /api/media/:uuid/stream o If-None-Match coincidente
  Entonces HEAD responde cabeceras de metadatos sin 302 hacia firma GET y If-None-Match responde 304 Not Modified
  Cuando el medio está en estado "borrador" o eliminado en papelera
  Entonces GET /api/media/:uuid/stream responde HTTP 404 sin generar URL firmada ni tocar R2
```

### R-007

```gherkin
Escenario: Preview admin efímero, descarga segura, exclusión Workbox en /stream y cero fetch con credentials
  Dado MEDIA_DELIVERY_MODE=redirect y MEDIA_PRESIGN_ADMIN_TTL_SECONDS=60
  Cuando un usuario autenticado con cookie misak_at abre GET /api/admin/medios/:id/stream
  Entonces el backend responde HTTP 302 Found con Cache-Control: private, no-store hacia una URL firmada por 60 s con ResponseCacheControl=private, no-store
  Cuando pulsa el enlace nativo <a href="...?download=1" download>
  Entonces recibe la descarga con Content-Disposition attachment y ningún módulo de apps/web-client usa fetch(..., { credentials: 'include' }) ni crossOrigin="use-credentials" sobre /stream
  Y vite.config.ts excluye /api/media/*/stream y /api/admin/medios/*/stream de workbox.runtimeCaching evitando intercepción del Service Worker sobre 302 o Range 206 en Safari
```

### R-008

```gherkin
Escenario: Purga en papelera y backfill de variantes operan de forma resiliente contra R2
  Dado un medio en papelera con más de 30 días de retención y sus 4 variantes WebP en R2
  Cuando super_admin ejecuta la purga con confirmación de código
  Entonces PapeleraUseCase elimina los registros en PostgreSQL y ejecuta deleteObjects con reintento ante fallo transitorio de red
  Y ejecutar media:backfill-variants --apply con STORAGE_DRIVER=s3 genera únicamente las variantes WebP faltantes en R2
```

### R-009

```gherkin
Escenario: Proxy de Cloudflare Pages Functions limpia host/hop-by-hop, reenvía múltiples Set-Cookie y devuelve 302 manual
  Dado una petición con cabeceras host, connection, Origin="https://misak-staging.pages.dev" y una respuesta de POST /auth/login con dos Set-Cookie (misak_rt y misak_at)
  Cuando la petición pasa por functions/auth/[[path]].ts
  Entonces functions/_shared/proxy.ts elimina host y cabeceras hop-by-hop antes de llamar a BACKEND_ORIGIN, preserva Origin y propaga ambas Set-Cookie usando getSetCookie() y append()
  Cuando GET /api/media/:uuid/stream pasa por functions/api/[[path]].ts y el origen responde 302 hacia R2
  Entonces la Pages Function usa redirect: 'manual' y entrega el 302 directamente al navegador sin seguir la redirección ni proxear bytes
```

### R-010

```gherkin
Escenario: Verificación EDGE_PROXY_SECRET previene spoofing de IP en /api, /auth y /health/ready manteniendo /health accesible
  Dado TRUST_PROXY_HOPS=1, EDGE_PROXY_ENFORCE=true y EDGE_PROXY_SECRET configurado en ambos lados
  Cuando un cliente accede directo al dominio de Render sobre /api/dictionary/words/search o /health/ready falsificando X-Forwarded-For y sin X-Misak-Edge-Secret válido
  Entonces Fastify rechaza la petición con HTTP 403 EDGE_PROXY_REQUIRED
  Cuando Cloudflare Pages Functions reenvía con X-Misak-Edge-Secret válido y X-Misak-Client-IP="190.10.20.30"
  Entonces Fastify aplica rateLimitPolicy y AuditLog sobre la IP "190.10.20.30"
  Y GET /health sigue respondiendo HTTP 200 sin requerir X-Misak-Edge-Secret
```

### R-011

```gherkin
Escenario: No-indexación y cabeceras de seguridad en dist/_headers y robots.txt son reversibles por build
  Dado el script de generación de cabeceras del build de web-client
  Cuando se compila con VITE_ROBOTS_POLICY=noindex
  Entonces dist/_headers incluye CSP (con https://*.r2.cloudflarestorage.com), reglas de caché PWA y X-Robots-Tag: noindex, nofollow, noarchive
  Y dist/robots.txt contiene "Disallow: /"
  Cuando se compila con VITE_ROBOTS_POLICY=allow (o por defecto)
  Entonces dist/_headers conserva CSP y reglas de caché sin emitir X-Robots-Tag: noindex
  Y dist/robots.txt conserva el contenido de producción de public/robots.txt
```

### R-012

```gherkin
Escenario: Frontend tolera cold starts 502/503/504 con backoff sin reintentar errores 4xx
  Dado el hook público de consultas configurado con shouldRetryQuery
  Cuando la API responde 503 durante el despertar del servicio
  Entonces TanStack Query ejecuta un reintento acotado con backoff antes de mostrar estado de error
  Pero si la API responde 401, 403, 409 o 429
  Entonces shouldRetryQuery retorna false de inmediato sin generar bucles de reintento
```

### R-013

```gherkin
Escenario: Inicialización reproducible en Neon 18 + R2 y respaldo diario con pg_dump 18 a 0 USD
  Dado un proyecto Neon PostgreSQL 18 vacío, S3_FORCE_PATH_STYLE=true, CORS_ORIGIN con https://<proyecto>.pages.dev y un bucket privado Cloudflare R2
  Cuando se sigue el runbook de despliegue (migrate deploy -> db:seed -> taxonomy:import -> lexicon:import -> equivalencias:sync) y corre el workflow diario de backup sobre postgres:18-alpine
  Entonces el corpus completo queda operativo sin usuarios con contraseñas débiles residuales
  Y el backup diario ejecuta pg_dump v18 sin version mismatch generando un volcado cifrado en R2 con retención a 30 días
```

### R-014

```gherkin
Escenario: Validación smoke test E2E en entorno staging publicado
  Dado el entorno staging publicado en *.pages.dev conectado a Render, Neon y R2
  Cuando se ejecuta la matriz de smoke test en desktop (1440x900) y móvil (390x844 y 844x390) con Chrome y Safari/iOS
  Entonces todas las pruebas de búsqueda híbrida, streaming 302/206 en R2, sesiones admin HttpOnly, permisos 403/429 y no-indexación pasan sin errores de consola ni regresiones visuales
```

---

## Fuera de alcance

- Compra de dominio propio o despliegue en VPS dedicado (`docker/compose.prod.yml`), que quedan facilitados sin retrabajo para la etapa de producción final.
- Subidas directas desde el navegador a R2 mediante URLs prefirmadas `PUT` para videos `> 25 MB` en instancias de `512 MB` (se abordará en una spec dedicada si crece la carga de video largo).
- Generación de variantes `AVIF` en `sharp` o activación de un proveedor externo de embeddings (se mantiene `NullEmbeddingProvider`).
- Cambios en nombres Misak, glosas culturales o catálogo RBAC (`ROLE_CATALOG`).
- Cualquier edición de código fuente o provisión real de recursos antes de la aprobación humana de `ADR-0013` y `Spec 018`.

---

## Trazabilidad

| Requisito | Archivos | Tests |
| --------- | -------- | ----- |
| R-001 | `apps/backend-service/src/shared/media/ImageProcessingService.ts`, `apps/backend-service/src/domain/entities/MedioCultural.ts`, `apps/backend-service/src/application/use-cases/media/UploadMediaUseCase.ts`, `apps/backend-service/src/api/admin/routes/adminMediaRoutes.ts`, `apps/backend-service/src/app.ts`, `apps/backend-service/src/shared/config/env.ts`, `apps/backend-service/Dockerfile` | `ImageProcessingService.test.ts`, `UploadMediaUseCase.test.ts`, `env.test.ts` |
| R-002 | `apps/backend-service/src/shared/config/env.ts`, `apps/backend-service/src/shared/config/prisma.ts`, `apps/backend-service/src/app.ts`, `apps/backend-service/src/server.ts`, `apps/backend-service/.env.example` | `env.test.ts`, `app.test.ts` |
| R-003 | `apps/backend-service/src/shared/config/env.ts`, `apps/backend-service/src/presentation/controllers/AuthController.ts`, `apps/backend-service/src/application/use-cases/auth/RootBootstrapService.ts` | `env.test.ts`, `AuthController.test.ts`, `RootBootstrapService.test.ts` |
| R-004 | `data/lexicon/v1/lexico.yaml` (`C4.S6.E021`), `apps/backend-service/prisma/migrations/0018_users_profile_and_lockout/migration.sql`, `apps/backend-service/src/integration/editorialGovernance.integration.test.ts`, `apps/backend-service/src/shared/http/rateLimitPolicy.integration.test.ts` | `authMiddleware.test.ts`, `HeroSlideRepository.test.ts`, `RootBootstrapService.test.ts`, `adminHomeRoutes.test.ts`, `adminRoutes.test.ts`, `AdminPortadaPage.test.tsx`, 5 suites `test:integration` + `/docs-gate` |
| R-005 | `apps/backend-service/src/shared/storage/{storage.service.ts,s3-storage.service.ts,storage.factory.ts}`, `env.ts`, `.env.example` | `s3-storage.service.test.ts`, `storage.factory.test.ts`, `env.test.ts` |
| R-006 | `apps/backend-service/src/{application/use-cases/media/GetMediaStreamUseCase.ts,presentation/helpers/sendMediaStream.ts,presentation/routes/mediaRoutes.ts,api/admin/routes/adminMediaRoutes.ts,app.ts}` | `GetMediaStreamUseCase.test.ts`, `mediaRoutes.test.ts`, `adminMediaRoutes.test.ts` |
| R-007 | `apps/web-client/{src/pages/admin/RevisionPage.tsx,vite.config.ts}`, `mediaRoutes.ts`, `adminMediaRoutes.ts`, `app.ts` | `serviceWorkerConfig.test.ts`, `streamCredentialsInvariant.test.ts`, `mediaRoutes.test.ts`, `adminMediaRoutes.test.ts` |
| R-008 | `apps/backend-service/{src/application/use-cases/admin/PapeleraUseCase.ts,scripts/media-backfill-variants.ts}` | `PapeleraUseCase.test.ts` |
| R-009 | `apps/web-client/functions/{_shared/proxy.ts,api/[[path]].ts,auth/[[path]].ts}`, `apps/web-client/tsconfig.functions.json`, `apps/web-client/tsconfig.json` | `functions/_shared/proxy.test.ts` |
| R-010 | `apps/backend-service/src/{shared/http/clientIp.ts,shared/config/env.ts,presentation/middleware/edgeProxyGuard.ts,app.ts,shared/http/rateLimitPolicy.ts,presentation/routes/authRoutes.ts}`, `apps/backend-service/.env.example` | `edgeProxyGuard.test.ts`, `app.test.ts`, `env.test.ts`, `rateLimitPolicy.test.ts` |
| R-011 | `apps/web-client/{scripts/generate-edge-files.mjs,package.json,nginx.conf}` | `scripts/generate-edge-files.test.ts` |
| R-012 | `apps/web-client/src/{lib/queryRetry.ts,main.tsx,hooks/useDictionary.ts,components/ui/QueryBoundary.tsx,pages/CamposIndex.tsx,pages/CampoPage.tsx,pages/SubfieldPage.tsx,pages/MicrofieldPage.tsx}` | `queryRetry.test.ts`, `QueryBoundary.test.tsx` |
| R-013 | `render.yaml`, `.env.staging.example`, `apps/web-client/.env.example`, `.github/workflows/backup-db.yml`, `.github/workflows/deploy-pages-staging.yml`, `apps/backend-service/{Dockerfile,prisma/schema.prisma}`, `.dockerignore`, `specs/features/018-despliegue-staging-cloudflare-r2/runbook-staging.md` | Validación YAML + `securitySecretScanner.test.ts` + `pnpm run ci` + provisión verificada en staging el `2026-12-04` (`https://misak-dictionary.pages.dev`, `https://misak-dictionary-api-staging.onrender.com`, R2 privado `misak-staging-media` bajo `<CF_ACCOUNT_ID>`, Neon PG 18) |
| R-014 | `docs/CURRENT-STATE.md`, `docs/project.md`, `specs/steering/tech-stack.md`, `README.md`, `apps/{web-client,backend-service}/README.md`, `CHANGELOG.md` | Smoke test E2E en vivo (`2026-12-04`): `GET /health` `200`, `GET /health/ready` `403 EDGE_PROXY_REQUIRED` sin secreto y `200` con `X-Misak-Edge-Secret`, `C4.S6.E021`/`Gastropoda` `200`, `X-Robots-Tag: noindex, nofollow, noarchive` + `robots.txt Disallow: /`, imagen ratificada (`cc47ce7d-...`) y audio ratificado (`b317bc08-...` `kamɵ.mp3`) `302` (`Cache-Control: private, max-age=240`, `Location` R2 `<CF_ACCOUNT_ID>`), `HEAD` `200`, `304`, `Range 206` con CORS Pages, `?download=1` `302 private, no-store`, borradores reales Neon `5611fcf9-...` (`kɵrɵ.mp3`) y `0457a262-...` (`43-ajo.webp`) `404`, login admin + `F5` + multi-dispositivo + rotación y retiro de `ROOT_BOOTSTRAP_*`, navegador `1440×900` / `390×844` / `844×390` con `0` errores CSP/CORS ni overflow (diferidos externos: monitor keep-warm `/health` y prueba física Safari/iOS) |
