# Plan Técnico: 020 — Resiliencia de Sesiones Admin y BD, Rendimiento de Imágenes ($0 USD) y Verificación E2E (Slow 3G + WCAG 2.2)

- **Feature**: `020-resiliencia-admin-rendimiento-imagenes-y-e2e`
- **Estado**: Planificado (listo para revisión humana antes de iniciar Fase 0)
- **Fecha**: 2026-12-06
- **Rama**: `feat/020-resiliencia-admin-rendimiento-imagenes-y-e2e`
- **Spec**: [`specs/features/020-resiliencia-admin-rendimiento-imagenes-y-e2e/spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/020-resiliencia-admin-rendimiento-imagenes-y-e2e/spec.md) (`status: approved`, `cultural-gate: false`)
- **ADRs referenciados**: `ADR-0004`, `ADR-0005`, `ADR-0009`, `ADR-0010`, `ADR-0012`, `ADR-0013` y nuevo **`ADR-0015`** (a redactar en `T-001`).

---

## Diseño

```mermaid
flowchart TD
    Browser["Navegador / PWA / Workbox (solo request.destination === 'image' & HTTP 200)"] -->|"/auth/* y /api/admin/* (navigator.locks + refresh 12m)"| Proxy["Pages Proxy (_shared/proxy.ts: AbortSignal 28 s + retry GET/HEAD)"]
    Browser -->|"/api/media/:uuid/stream?v=...&h=..."| MediaFn["Pages Function (functions/api/media/[uuid]/stream.ts: caches.default)"]
    MediaFn -->|"Cache miss + X-Misak-Edge-Secret"| API["Render Fastify API (keepAlive + 503 unificado + rate limit por actor)"]
    Proxy -->|"X-Misak-Edge-Secret + IP real"| API
    MediaFn -->|"302 validado (anti-SSRF *.r2.cloudflarestorage.com, solo Range/If-Range/If-None-Match)"| R2["Cloudflare R2 (ReadableStream 200/206 mismo origen, $0 egress)"]
    API -->|"RefreshGraceStore (in-flight + 15 s) + rbacMicroCache (15 s) + findByUuidForStream"| PG["PostgreSQL 18 / Neon (0 cambios SQL, pool resiliente)"]
```

### Arquitectura por Fases

1. **Fase 0 — ADR-0015 y Fundamentos Compartidos (`R-001`, `R-004`)**:
   - Redactar `specs/adr/0015-resiliencia-sesiones-edge-stream-mismo-origen-cero-costo.md` (formato Nygard).
   - Extraer `hashToken(token)` desde `SessionRepository.ts` hacia `apps/backend-service/src/shared/utils/hashToken.ts` para desacoplar `RefreshTokenUseCase.ts` de `infrastructure/`.
   - Crear `apps/backend-service/src/shared/errors/transientDatabaseError.ts` con un detector único de fallos transitorios de conexión/pool Prisma/`pg` (`PrismaClientInitializationError`, `P1001`, `P1002`, `P1017`, `P2024`, códigos PG `57P01`/`08006`/`08003`, `ECONNRESET`, `ETIMEDOUT`, `Connection terminated unexpectedly`).

2. **Fase 1 — Frente A Backend: Rotación Atómica + Gracia `15 s`, Pool BD, `503` y Micro-caché RBAC (`R-001`, `R-003`, `R-004`)**:
   - **Rotación atómica y ventana de gracia (`R-001`)**:
     - Mantener `JWT_EXPIRES_IN=15m` y filtrar `revokedAt: null` en `SessionRepository.findByTokenHash()`.
     - Añadir `rotateSession(...)` transaccional en `ISessionRepository` / `SessionRepository.ts`: dentro de `prisma.$transaction`, ejecuta `updateMany({ where: { id, revokedAt: null }, data: { revokedAt: now } })` (CAS) y, si `count === 1`, crea el registro sucesor en el mismo `familyId`.
     - Crear `RefreshGraceStore` en `apps/backend-service/src/application/use-cases/auth/RefreshGraceStore.ts` con: (a) tabla *in-flight* por `oldTokenHash` para compartir la promesa ante llamadas simultáneas antes del commit; y (b) mapa acotado con TTL `15 s` indexado por `oldTokenHash` + índices secundarios por `familyId` y `userId` para purga O(1) desde `LogoutUseCase`, `revokeFamily`, `ToggleUserStatusUseCase`, `ResetUserPasswordUseCase` y `ChangePasswordUseCase`.
   - **Pool, `503` unificado y rate-limit NAT (`R-003`, `R-004`)**:
     - En `prisma.ts`: añadir `keepAlive: true`, `keepAliveInitialDelayMillis: 10_000` y hooks `onPoolError`/`onConnectionError` en `PrismaPg`.
     - En `app.ts` y `AuthController.ts`: usar `isTransientDatabaseError(error)` para devolver siempre `503 SERVICE_UNAVAILABLE` (nunca `500`).
     - En `rateLimitPolicy.ts` y `authRoutes.ts`: sacar `/auth/me`, `/auth/logout` y `/auth/change-password` de `'global'` hacia un bucket `'auth-session'` con llave por `actorId` verificable (y fallback a IP si no hay token válido).
     - En `authorizationMiddleware.ts`: micro-caché RBAC + estado de cuenta (`15 s` TTL, máximo 500 usuarios) con método público `invalidateRbacCache(userId)` invocado desde `ManageUserRolesUseCase`, `ToggleUserStatusUseCase`, `ResetUserPasswordUseCase` y `ChangePasswordUseCase`.

3. **Fase 2 — Frente A Edge Proxy y Frontend `/admin` No Destructivo (`R-002`, `R-003`)**:
   - **Proxy Edge (`R-003`)**: en `apps/web-client/functions/_shared/proxy.ts`, aplicar `AbortSignal.timeout(28_000)` en `GET`/`HEAD` idempotentes (dentro del rango `25_000–30_000 ms` para tolerar *cold starts* de Render Free) y hasta 2 reintentos breves con jitter únicamente para `GET`/`HEAD` ante fallo de red o `502`/`503` (jamás `POST`/`PUT`/`PATCH`/`DELETE`).
   - **Cliente Auth/Admin (`R-002`)**:
     - En `authStore.ts`: añadir estado no destructivo `connectionIssue: { status: number | 'network'; message: string; occurredAt: number } | null` con `setConnectionIssue` / `clearConnectionIssue`.
     - En `adminHttp.ts`: coordinación cross-tab con `navigator.locks.request('misak_admin_refresh', ...)` + fallback `BroadcastChannel('misak_admin_auth')` + `refreshPromise` en pestaña; temporizador silencioso proactivo al ~80 % del TTL (~12 min) y revalidación al volver visible la pestaña; cerrar sesión (`clearSession()`) **únicamente** ante `401` definitivo (`403` suspendido/password); ante `network`/`429`/`500`/`502`/`503`/`504`, conservar tokens/formularios abiertos, activar `connectionIssue` y aplicar *backoff* acotado en `restoreSession()` / `GET`.
     - En `AdminLayout.tsx` y `RequireAuth.tsx`: renderizar banner accesible no destructivo (`role="status"`, botón manual `"Reintentar"`) y registrar listeners `window.addEventListener('online', ...)` y `document.addEventListener('visibilitychange', ...)` que disparen reconexión automática y limpien `connectionIssue` al recuperarse la conectividad.

4. **Fase 3 — Frente B Backend Ligero, Edge Media Proxy `$0 USD` y Workbox Imagen-Only (`R-005`, `R-006`)**:
   - **Consulta ligera e invalidación (`R-006`)**:
     - Añadir `findByUuidForStream(uuid)` a `IMedioCulturalRepository` y `PrismaMedioCulturalRepository` (`select` mínimo + `variantes`, sin joins de 9+ tablas) y micro-caché de metadatos `ratificado` (`60 s`, máx. 1.000 UUIDs) en `GetMediaStreamUseCase.ts`, invalidada explícitamente por `uuid` en `UpdateMediaMetadataUseCase`, `RatifyMediaUseCase`, `DeleteMediaUseCase` y `PapeleraUseCase`.
     - Añadir `Cache-Control: public, max-age=60, stale-while-revalidate=300` + `ETag` / `304` en `DictionaryController.getHomeSlots`, `getSemanticFields` (`?view=summary` y completo) y `getSemanticFieldBySlug`.
     - En `CampoSemanticoRepository.mapearMedioPublico`: proyectar solo `variantes: Array<{ perfil, anchoPx, hashPrefix, url }>` cuando existan en BD, sin exponer `objectKey` ni rutas de bucket.
   - **Edge Same-Origin Stream + Workbox (`R-005`)**:
     - Crear `apps/web-client/functions/api/media/[uuid]/stream.ts`: intercepta `GET`/`HEAD` sobre `/api/media/:uuid/stream`; consulta `caches.default` cuando sea elegible (nunca `?download=1` ni `Range`); en *miss* llama al proxy backend; si backend retorna `200`/`206`/`304`/`404` directo hace *pass-through* limpio; si backend retorna `302`/`307`, valida `https:` + host permitido R2 (`*.r2.cloudflarestorage.com` o `env.MEDIA_ALLOWED_REDIRECT_HOSTS`) anti-SSRF, reenvía a R2 **solo** `Range`, `If-Range` e `If-None-Match` (nunca cookies ni secretos) y transmite `response.body` (`ReadableStream`) sin buffer en RAM conservando `206` y `Accept-Ranges`. Cachea en `caches.default` solo imagen `200` sin `Range`/`download=1` (`immutable` con `&h=`, `stale-while-revalidate` sin `&h=`). Documenta explícitamente el comportamiento *no-op* de `caches.default` bajo `*.pages.dev` y su activación automática al conectar dominio propio.
     - En `vite.config.ts`: añadir reglas de `runtimeCaching` para `/api/media/.*/stream` restringidas por función matcher a `request.destination === 'image'` y no `?download=1`, separando `CacheFirst` (cuando la query contiene `&h=`/`?h=`) y `StaleWhileRevalidate` (sin hash), siempre con `cacheableResponse: { statuses: [200] }`, sin incluir audio/video ni `/api/admin/*`. Actualizar `serviceWorkerConfig.test.ts` en consonancia.

5. **Fase 4 — Frente B Frontend UI (`R-007`)**:
   - **WebP versionadas (`&h=`)**: actualizar `CulturalMediaSummary`, `toLightboxMediaItem` (`CulturalResourceRegistry.tsx`), `buildPublicVisualMedia` (`publicVisualMedia.ts`), `mediaUrl.ts`, `CulturalMediaLightbox.tsx` y `TermRow.tsx` para usar `webpSrcSet` y URLs `&h=<hash>` en miniaturas `thumb_320` y visor `medium_1024`/`hero_1600`.
   - **Renderizado rápido y Hero adaptativo**: retirar `staggerChildren: 0.07` en `TermList.tsx` usando CSS `content-visibility: auto; contain-intrinsic-size: auto 136px`; simplificar `LazyImage.tsx` y `useLazyImage.ts` evitando ocultar `srcSet` al preload scanner y retirando `animate-pulse` / `initial="hidden"` bloqueante en las primeras tarjetas de `CamposIndex.tsx` (manteniendo `CLS = 0`); adaptar `resolveBestPreloadUrl` en `HeroSection.tsx` al viewport (`<= 640px` → `medium_1024`) y omitir precarga especulativa con `saveData` o `2g`/`slow-2g`.

6. **Fase 5 — Frente C E2E (`Slow 3G` + WCAG 2.2 AA), CI y Cierre SDD (`R-008`, `R-009`)**:
   - Instalar `@playwright/test` y `@axe-core/playwright` en `devDependencies`, configurar `playwright.config.ts` y `pnpm test:e2e` apuntando únicamente a servidores locales y PG local (`0` variables de Neon).
   - Escribir pruebas E2E cubriendo CDP `Slow 3G`, inyección `502`/corte en `/auth/refresh` sin pérdida de formulario, concurrencia bi-pestaña, carga WebP mismo origen `200 OK` con `CLS < 0.1`, y auditoría `AxeBuilder` WCAG 2.2 AA en `/`, constelación de 6 nodos, `/campos`, `/campos/tusrmera`, buscador `<dialog>` (`ɵ`) y `/admin`.
   - Crear `.github/workflows/e2e.yml` con disparadores únicamente `workflow_dispatch` y `pull_request` hacia `main`.
   - Ejecutar validación total y cierre SDD (`/check-arch`, `/review`, `docs-gate`).

---

## Cambios por archivo

### Backend (`apps/backend-service`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/backend-service/src/shared/utils/hashToken.ts` | Extraer `hashToken(token)` desde `SessionRepository.ts` para desacoplar `application` de `infrastructure` | R-001 |
| `apps/backend-service/src/shared/errors/transientDatabaseError.ts` | Helper `isTransientDatabaseError` unificando detección de errores `PrismaClientInitializationError`, `P1001/P1002/P1017/P2024`, PG `57P01/08006/08003`, `ECONNRESET`/`ETIMEDOUT` | R-004 |
| `apps/backend-service/src/domain/interfaces/ISessionRepository.ts` / `IAuthServices.ts` | Añadir contrato `rotateSession(...)` atómico en `ISessionRepository` | R-001 |
| `apps/backend-service/src/infrastructure/repositories/SessionRepository.ts` | Importar `hashToken` desde `shared/utils/hashToken.js`, filtrar `revokedAt: null` en `findByTokenHash()` e implementar `rotateSession()` dentro de `$transaction` con CAS | R-001 |
| `apps/backend-service/src/application/use-cases/auth/RefreshGraceStore.ts` | Almacén en memoria con deduplicación *in-flight* por `oldTokenHash`, mapa de gracia `15 s` acotado y purga por `familyId` y `userId` | R-001 |
| `apps/backend-service/src/application/use-cases/auth/RefreshTokenUseCase.ts` | Usar `hashToken` de `shared/`, delegar deduplicación *in-flight* + gracia `15 s` a `RefreshGraceStore` y rotación CAS transaccional | R-001 |
| `apps/backend-service/src/application/use-cases/auth/LogoutUseCase.ts` | Purgar entrada de `RefreshGraceStore` por `familyId` al cerrar sesión | R-001 |
| `apps/backend-service/src/application/use-cases/auth/ChangePasswordUseCase.ts` | Purgar `RefreshGraceStore` y micro-caché RBAC por `userId` | R-001, R-004 |
| `apps/backend-service/src/application/use-cases/admin/ToggleUserStatusUseCase.ts` | Purgar `RefreshGraceStore` y micro-caché RBAC por `userId` | R-001, R-004 |
| `apps/backend-service/src/application/use-cases/admin/ResetUserPasswordUseCase.ts` | Purgar `RefreshGraceStore` y micro-caché RBAC por `userId` | R-001, R-004 |
| `apps/backend-service/src/application/use-cases/admin/ManageUserRolesUseCase.ts` | Invalidar micro-caché RBAC por `userId` al cambiar roles | R-004 |
| `apps/backend-service/src/shared/config/prisma.ts` | Configurar `keepAlive: true`, `keepAliveInitialDelayMillis` y hooks `onPoolError`/`onConnectionError` en `PrismaPg` | R-004 |
| `apps/backend-service/src/app.ts` | Mapear errores transitorios vía `isTransientDatabaseError` a `503 SERVICE_UNAVAILABLE` | R-004 |
| `apps/backend-service/src/presentation/controllers/AuthController.ts` | Reemplazar `500` en errores transitorios de BD dentro de `login`, `refresh`, `logout`, `me`, `changePassword` usando `isTransientDatabaseError` → `503` | R-004 |
| `apps/backend-service/src/shared/http/rateLimitPolicy.ts` | Añadir bucket `'auth-session'` con llave `actorId` para `/auth/me`, `/auth/logout` y `/auth/change-password` | R-003 |
| `apps/backend-service/src/presentation/routes/authRoutes.ts` | Alinear configuración por ruta `/auth/me`, `/auth/logout`, `/auth/change-password` y `/auth/refresh` sin bloqueo injusto bajo NAT compartido | R-003 |
| `apps/backend-service/src/presentation/middleware/authorizationMiddleware.ts` | Micro-caché RBAC + estado de cuenta (`15 s` TTL, acotada) con `invalidateRbacCache(userId)` | R-004 |
| `apps/backend-service/src/domain/interfaces/IMedioCulturalRepository.ts` | Añadir método `findByUuidForStream(uuid: string)` | R-006 |
| `apps/backend-service/src/infrastructure/repositories/MedioCulturalRepository.ts` | Implementar `findByUuidForStream(uuid)` sin `MEDIO_RELATION_INCLUDE` de 9+ tablas | R-006 |
| `apps/backend-service/src/application/use-cases/media/RatifiedMediaMetaCache.ts` | Micro-caché acotada en memoria (TTL `60 s`) para metadatos ratificados de streaming + `invalidate(uuid)` | R-006 |
| `apps/backend-service/src/application/use-cases/media/GetMediaStreamUseCase.ts` | Usar `findByUuidForStream` y `RatifiedMediaMetaCache` (solo para medios `ratificado`) | R-006 |
| `apps/backend-service/src/application/use-cases/media/UpdateMediaMetadataUseCase.ts` | Invalidar `RatifiedMediaMetaCache` para `uuid` al actualizar o revertir | R-006 |
| `apps/backend-service/src/application/use-cases/media/RatifyMediaUseCase.ts` | Invalidar `RatifiedMediaMetaCache` para `uuid` al ratificar | R-006 |
| `apps/backend-service/src/application/use-cases/media/DeleteMediaUseCase.ts` | Invalidar `RatifiedMediaMetaCache` para `uuid` al eliminar | R-006 |
| `apps/backend-service/src/application/use-cases/admin/PapeleraUseCase.ts` | Invalidar `RatifiedMediaMetaCache` al eliminar definitivamente o restaurar medios (y cascada) | R-006 |
| `apps/backend-service/src/infrastructure/repositories/CampoSemanticoRepository.ts` | Incluir `variantes` WebP en medios de sentidos/formas y proyectar únicamente `{ perfil, anchoPx, hashPrefix, url }` en `mapearMedioPublico` (sin `objectKey`) | R-007 |
| `apps/backend-service/src/api/dictionary/controllers/DictionaryController.ts` | Añadir `Cache-Control: public, max-age=60, stale-while-revalidate=300` + `ETag`/`304` en `/home-slots`, `/semantic-fields` y `/semantic-fields/slug/:slug` | R-006 |

### Edge Functions & Frontend (`apps/web-client`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/web-client/functions/_shared/proxy.ts` | Añadir `AbortSignal.timeout(28_000)` para `GET`/`HEAD` idempotentes y hasta 2 reintentos ante fallo de conexión o `502`/`503`; exportar helpers reutilizables de headers/validación sin duplicar lógica | R-003 |
| `apps/web-client/functions/api/media/[uuid]/stream.ts` | Nueva Pages Function mismo origen (`200`/`206`) con `caches.default`, *pass-through* directo local, anti-SSRF en `Location` hacia R2, whitelist estricta de cabeceras (`Range`, `If-Range`, `If-None-Match`), streaming sin buffer y exclusión de caché para `206`/`403`/`404`/`?download=1` | R-005 |
| `apps/web-client/vite.config.ts` | Añadir `runtimeCaching` Workbox sobre `/api/media/.*/stream` filtrado por `request.destination === 'image'` y `statuses: [200]` (`CacheFirst` con `&h=`, `StaleWhileRevalidate` sin `&h=`), excluyendo `?download=1` y `/api/admin/*` | R-005 |
| `apps/web-client/src/stores/authStore.ts` | Estado `connectionIssue` no destructivo y acciones `setConnectionIssue` / `clearConnectionIssue` | R-002 |
| `apps/web-client/src/services/adminHttp.ts` | `navigator.locks` + fallback `BroadcastChannel` para refresh único multi-pestaña, timer proactivo (~12 min), manejo no destructivo de red/`429`/`500`/`502`/`503`/`504` y cierre solo ante `401` definitivo | R-002 |
| `apps/web-client/src/components/admin/RequireAuth.tsx` y `AdminLayout.tsx` | Banner de reconexión no destructivo (preserva formularios), botón `"Reintentar"` y listeners automáticos `online` / `visibilitychange` | R-002 |
| `apps/web-client/src/types/semanticField.ts` y `src/utils/mediaUrl.ts` | Añadir descriptor opcional `variantes` y helpers para resolver `webpSrcSet` + variante `&h=<hash>` segura para términos y Lightbox | R-007 |
| `apps/web-client/src/components/media/CulturalResourceRegistry.tsx` y `src/components/ui/CulturalMediaLightbox.tsx` | Pasar `variantes` / `webpSrcSet` y `priority` al visor de imagen del Lightbox | R-007 |
| `apps/web-client/src/components/features/semantic-fields/TermRow.tsx` | Solicitar `thumb_320` con `&h=<hash>` y `webpSrcSet` cuando existan variantes proyectadas | R-007 |
| `apps/web-client/src/components/features/semantic-fields/TermList.tsx` y `src/index.css` | Eliminar `staggerChildren: 0.07` en listas largas y aplicar clase con `content-visibility: auto` y `contain-intrinsic-size` | R-007 |
| `apps/web-client/src/components/ui/LazyImage.tsx`, `src/hooks/useLazyImage.ts` y `src/pages/CamposIndex.tsx` | Simplificar doble lazy loading evitando ocultar `srcSet` al preload scanner, retirar `animate-pulse` continuo y evitar `initial="hidden"` en tarjetas iniciales LCP | R-007 |
| `apps/web-client/src/components/sections/HeroSection.tsx` | Ajustar `resolveBestPreloadUrl` al ancho del viewport (`medium_1024` en móvil) y respetar `navigator.connection?.saveData` / `2g`/`slow-2g` | R-007 |
| `apps/web-client/src/test/serviceWorkerConfig.test.ts` y tests unitarios afectados | Actualizar aserciones de `vite.config.ts` al nuevo filtro estricto `request.destination === 'image'` y añadir cobertura unitaria de Fase 2–4 | R-002, R-005, R-007 |

### E2E, CI y Documentación (`root`, `.github/`, `specs/`)

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `package.json` / `apps/web-client/package.json` | Añadir `@playwright/test` y `@axe-core/playwright` como `devDependencies` y script `test:e2e` en raíz | R-008 |
| `playwright.config.ts` y `e2e/*.spec.ts` | Configuración E2E contra servidores locales + PG local (`0` Neon) y suites `Slow 3G` (resiliencia `/auth/refresh`, bi-pestaña, WebP mismo origen `200`, WCAG 2.2 AA con `AxeBuilder`) | R-008 |
| `.github/workflows/e2e.yml` | Workflow CI dedicado con disparadores exclusivos `workflow_dispatch` y `pull_request` hacia `main` | R-008 |
| `specs/adr/0015-resiliencia-sesiones-edge-stream-mismo-origen-cero-costo.md` | ADR formal de arquitectura (formato Nygard) en `T-001` | R-001..R-009 |
| `specs/features/020-*/spec.md`, `plan.md`, `tasks.md` y `docs/CURRENT-STATE.md` | Trazabilidad y cierre SDD final (`R-009`) | R-009 |

---

## Contratos de UI/API

1. **Rotación atómica y ventana de gracia (`R-001`)**:
   - `ISessionRepository.rotateSession({ oldSessionId, newSession }) => Promise<Session | null>`: retorna `null` si el CAS (`WHERE id = oldSessionId AND revoked_at IS NULL`) no afectó ninguna fila, garantizando ausencia de rotaciones dobles concurrentes.
   - `RefreshGraceStore`: API `{ getOrRunInFlight(oldTokenHash, factory), getGraceEntry(oldTokenHash), saveGraceEntry({ oldTokenHash, familyId, userId, result }), purgeByFamilyId(familyId), purgeByUserId(userId) }` con TTL `15_000 ms` y cota máxima de entradas (`512` LRU/FIFO).
2. **Micro-cachés acotadas en backend (`R-004`, `R-006`)**:
   - `rbacMicroCache`: TTL `15_000 ms`, cota `500` entradas, almacena `{ permissions: string[]; isActive: boolean; mustChangePassword: boolean; cachedAt: number }`; `invalidateRbacCache(userId)` borra inmediatamente al modificar roles/estado/contraseña.
   - `ratifiedMediaMetaCache`: TTL `60_000 ms`, cota `1_000` entradas, almacena solo registros con `estado === 'ratificado'` obtenidos por `findByUuidForStream(uuid)`; nunca cachea `borrador` ni `deletedAt !== null`.
3. **Proyección segura de medios públicos (`R-007`)**:
   - `mapearMedioPublico` proyecta `variantes?: Array<{ perfil: VisualVariantProfile; anchoPx: number; hashPrefix: string; url: string }>` derivada únicamente de `uuid`, `perfil`, `anchoPx` y `hashSha256.slice(0, 8)`, excluyendo explícitamente `objectKey`, `bucket` o rutas internas de R2.
4. **Contrato Edge `functions/api/media/[uuid]/stream.ts` (`R-005`)**:
   - Métodos admitidos para flujo optimizado: `GET` y `HEAD`.
   - Lista blanca anti-SSRF en `Location` de `302`/`307`: protocolo estricto `https:` y hostname terminado en `.r2.cloudflarestorage.com` o incluido en `env.MEDIA_ALLOWED_REDIRECT_HOSTS`.
   - Lista blanca de cabeceras reenviadas hacia R2: únicamente `range`, `if-range`, `if-none-match`.
   - Política de caché HTTP y `caches.default`: solo respuestas `200 OK` de imagen (`image/*`) sin `download=1` ni `Range` (TTL `public, max-age=31536000, immutable` cuando trae `&h=` válido, o `public, max-age=3600, stale-while-revalidate=86400` sin hash). En `*.pages.dev`, `caches.default` actúa como *no-op* documentado y entra en vigor en Edge al asociar dominio propio.
5. **Contrato Workbox (`vite.config.ts`, `R-005`)**:
   - Matcher obligatorio: `({ url, request }) => /^\/api\/media\/[^/]+\/stream$/.test(url.pathname) && request.destination === 'image' && url.searchParams.get('download') !== '1'`.
   - Estrategia dual: `CacheFirst` cuando `url.searchParams.has('h')`, `StaleWhileRevalidate` cuando no hay `h`, ambos con `cacheableResponse: { statuses: [200] }`.
6. **Contrato `503` unificado y diccionario cacheable (`R-004`, `R-006`)**:
   - Respuesta estándar ante error transitorio de BD: HTTP `503`, `{ statusCode: 503, error: 'Service Unavailable', code: 'SERVICE_UNAVAILABLE', message: '...' }` (tanto en `app.ts` como en `AuthController.ts`).
   - Respuesta diccionario público: `Cache-Control: public, max-age=60, stale-while-revalidate=300` + `ETag` fuerte/débil normalizado con respuesta `304 Not Modified`.
7. **Contrato de reconexión `/admin` (`R-002`)**:
   - `AuthState.connectionIssue`: `null | { kind: 'network' | 'upstream' | 'rate_limit'; message: string; retryable: boolean }`.
   - `AdminLayout.tsx` escucha `window` (`online`) y `document` (`visibilitychange`) cuando `connectionIssue !== null`, reintenta `restoreSession()` / `adminGetMe()` automáticamente y limpia `connectionIssue` al tener respuesta `200`.

---

## Decisiones tomadas

- Se mantienen los principios vigentes de [`ADR-0004`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0004-sesion-admin-y-gobierno-editorial.md), [`ADR-0005`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0005-medios-culturales-storage-y-streaming.md), [`ADR-0009`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0009-endurecimiento-rbac-y-maquina-estados-editorial.md), [`ADR-0010`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0010-ecosistema-dam-streaming-rfc9110-y-aislamiento-cuotas.md), [`ADR-0012`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0012-pipeline-imagenes-portadas-taxonomia-hero-y-storage-cloud.md) y [`ADR-0013`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md).
- Se registrará el nuevo **`ADR-0015`** (`T-001`, formato Nygard):
  - **Contexto**: las expulsiones en `/admin` y lentitud de imágenes en redes inestables se deben a rotación no transaccional sin tolerancia a pérdidas de respuesta, errores transitorios mapeados a `500`/logout y redirecciones `302` `private, max-age=240` con URLs prefirmadas rotativas; todo ello bajo restricción de costo fijo `\$0 USD` y `0` migraciones SQL sobre Neon.
  - **Decisión**: adoptar ventana de gracia idempotente `15 s` + *in-flight* en memoria sobre rotación CAS `$transaction`, entrega pública mismo origen (`200`/`206`) en Pages Functions con anti-SSRF y Workbox `request.destination === 'image'`.
  - **Consecuencias**: diseño compatible con Render Free + Neon Free (`1` instancia backend en Render Free) y migración transparente a caché Edge al conectar dominio propio; requiere pruebas explícitas de purga y seguridad `borrador = 404` mientras se preserve la topología de instancia única en Render Free (una futura escala horizontal requeriría almacenamiento compartido para la ventana de `15 s`).

---

## Riesgos y mitigación

| Riesgo | Impacto | Mitigación |
| --- | --- | --- |
| **SSRF vía cabecera `Location` manipulada** | Alto | Validar protocolo `https:` estricto y hostname R2 permitido (`*.r2.cloudflarestorage.com` o `MEDIA_ALLOWED_REDIRECT_HOSTS`) con `redirect: 'manual'` antes de hacer `fetch` al objeto |
| **Fuga de cookies o secretos hacia Cloudflare R2** | Alto | Reenviar a R2 únicamente `Range`, `If-Range`, `If-None-Match`; prohibir `Cookie`, `Authorization` y `X-Misak-Edge-Secret` en la sub-petición |
| **Caché de borradores, `206` parciales o audio/video en Workbox/`caches.default`** | Alto | Excluir explícitamente `/api/admin/*`, `?download=1`, códigos `!= 200`, cabeceras `Range` y filtrar Workbox por `request.destination === 'image'` + `statuses: [200]` |
| **Permisos o estado de usuario obsoleto en micro-caché RBAC (`15 s`)** | Medio | Ventana corta de `15 s` + invalidación inmediata por `userId` en `ManageUserRolesUseCase`, `ToggleUserStatusUseCase`, `ResetUserPasswordUseCase` y `ChangePasswordUseCase`, más purga de `RefreshGraceStore` |
| **Metadatos obsoletos en micro-caché de medios (`60 s`)** | Medio | Cachear exclusivamente medios `ratificado` + invalidar por `uuid` en `UpdateMediaMetadataUseCase`, `RatifyMediaUseCase`, `DeleteMediaUseCase` y `PapeleraUseCase` |
| **Fallo de `serviceWorkerConfig.test.ts` tras habilitar caché image-only** | Bajo | Actualizar explícitamente `serviceWorkerConfig.test.ts` dentro de `T-013` para verificar `request.destination === 'image'`, `statuses: [200]`, ausencia de audio/video/`download=1`/`admin` |
| **Interacción accidental de Playwright con Neon o ralentización de PRs en `dev`** | Alto | `.github/workflows/e2e.yml` restringido a `workflow_dispatch` y `pull_request` hacia `main`; `playwright.config.ts` levanta entorno local aislado con PG local sin variables de Neon |
