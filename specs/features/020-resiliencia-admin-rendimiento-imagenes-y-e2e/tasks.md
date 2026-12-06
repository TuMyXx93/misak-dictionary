---
id: 020-resiliencia-admin-rendimiento-imagenes-y-e2e
version: 0.1.0
status: done
---

# Tareas: 020 — Resiliencia de Sesiones Admin y BD, Rendimiento de Imágenes ($0 USD) y Verificación E2E (Slow 3G + WCAG 2.2)

- **Spec**: [`spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/020-resiliencia-admin-rendimiento-imagenes-y-e2e/spec.md) (`status: done`, `cultural-gate: false`)
- **Plan**: [`plan.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/020-resiliencia-admin-rendimiento-imagenes-y-e2e/plan.md)
- **Rama**: `feat/020-resiliencia-admin-rendimiento-imagenes-y-e2e`

> [!NOTE]
> Cero cambios en código, `data/`, migraciones SQL ni Neon antes de confirmar inicio de fase. Cada tarea atómica (`T-001`–`T-019`) se delega al especialista indicado (`@architect`, `@backend`, `@frontend`, `@tester`, `@devops`, `@reviewer`) aplicando TDD desde los criterios Gherkin (Constitución `C2.3`) y guardas `/version-gate` (ya validado) + `/check-arch` + `/review`.

---

## Fase 0 — ADR-0015 y Fundamentos Compartidos (`R-001`, `R-004`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-001 | **[@architect]** Redactar `specs/adr/0015-resiliencia-sesiones-edge-stream-mismo-origen-cero-costo.md` en formato Nygard documentando la ventana de gracia idempotente de `15 s` + *in-flight* en memoria sobre Render Free, la entrega mismo origen `200`/`206` con anti-SSRF y el filtro Workbox `request.destination === 'image'` | R-001..R-009 | done |
| T-002 | **[@backend]** Extraer `hashToken(token)` desde `SessionRepository.ts` hacia `apps/backend-service/src/shared/utils/hashToken.ts` y crear `apps/backend-service/src/shared/errors/transientDatabaseError.ts` con `isTransientDatabaseError()` (`PrismaClientInitializationError`, `P1001/P1002/P1017/P2024`, PG `57P01/08006/08003`, `ECONNRESET`/`ETIMEDOUT`) | R-001, R-004 | done |

---

## Fase 1 — Frente A Backend: Rotación Atómica + Gracia `15 s`, Pool BD, `503` y Micro-caché RBAC (`R-001`, `R-003`, `R-004`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-003 | **[@backend]** Añadir `rotateSession()` transaccional con CAS (`revokedAt: null`) en `ISessionRepository` (`IAuthServices.ts`) + `SessionRepository.ts` (filtrando `revokedAt: null` en `findByTokenHash()`), crear `RefreshGraceStore.ts` (deduplicación *in-flight* por `oldTokenHash`, mapa acotado con TTL `15 s`, purga inmediata por `familyId` y `userId`), e integrarlo en `RefreshTokenUseCase.ts` y `LogoutUseCase.ts` | R-001 | done |
| T-004 | **[@backend]** Configurar `keepAlive: true`, `keepAliveInitialDelayMillis` y hooks `onPoolError`/`onConnectionError` en `apps/backend-service/src/shared/config/prisma.ts`; unificar el mapeo `isTransientDatabaseError` → `503 SERVICE_UNAVAILABLE` en `app.ts` y en todos los `catch` de `AuthController.ts` | R-004 | done |
| T-005 | **[@backend]** Reclasificar `/auth/me`, `/auth/logout` y `/auth/change-password` fuera del bucket `'global'` en `rateLimitPolicy.ts` y `authRoutes.ts` (llave por `actorId` verificable); implementar micro-caché RBAC de `15 s` con `invalidateRbacCache(userId)` en `authorizationMiddleware.ts` e invocar la invalidación RBAC + purga de `RefreshGraceStore` por `userId` en `ManageUserRolesUseCase.ts`, `ToggleUserStatusUseCase.ts`, `ResetUserPasswordUseCase.ts` y `ChangePasswordUseCase.ts` | R-001, R-003, R-004 | done |
| T-006 | **[@tester]** Implementar/ampliar pruebas unitarias TDD para Fase 1 (`hashToken.test.ts`, `transientDatabaseError.test.ts`, `RefreshGraceStore.test.ts`, `RefreshTokenUseCase.test.ts`, `LogoutUseCase.test.ts`, `SessionRepository` CAS, `AuthController.test.ts`, `rateLimitPolicy.test.ts`, `authorizationMiddleware.test.ts` e invalidaciones en `ToggleUserStatus`/`ResetUserPassword`/`ChangePassword`/`ManageUserRoles`) | R-001, R-003, R-004 | done |

---

## Fase 2 — Frente A Edge Proxy y Frontend `/admin` No Destructivo (`R-002`, `R-003`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-007 | **[@frontend]** Actualizar `apps/web-client/functions/_shared/proxy.ts` añadiendo `AbortSignal.timeout` (`28_000 ms`, rango `25_000–30_000 ms`) y hasta 2 reintentos acotados exclusivamente en métodos `GET`/`HEAD` ante fallo de conexión o `502`/`503` (sin reintentar `POST`/`PUT`/`PATCH`/`DELETE`), exportando utilidades limpias reutilizables | R-003 | done |
| T-008 | **[@frontend]** Añadir `connectionIssue` no destructivo en `authStore.ts`; refactorizar `adminHttp.ts` con coordinación cross-tab (`navigator.locks` + fallback `BroadcastChannel`), refresh silencioso proactivo (~12 min) y limpieza de sesión únicamente ante `401` definitivo/`403` bloqueante; integrar banner de reconexión no destructivo (preservando formularios) en `RequireAuth.tsx` y `AdminLayout.tsx` con botón `"Reintentar"` y autorecuperación automática en `online` / `visibilitychange` | R-002 | done |
| T-009 | **[@tester]** Implementar pruebas unitarias TDD de Fase 2 en `proxy.test.ts` (timeout `28_000 ms`, reintentos solo `GET`/`HEAD` ante `502`/`503`/red), `adminHttp.test.ts` (coordinación bi-pestaña, timer proactivo, preservación de sesión en `502`/`503`/`429`/red y logout solo en `401`) y `RequireAuth.test.tsx`/`AdminLayout.test.tsx` (banner no destructivo y reconexión en `online`/`visibilitychange`) | R-002, R-003 | done |

---

## Fase 3 — Frente B Backend Ligero, Edge Media Proxy `$0 USD` y Workbox Imagen-Only (`R-005`, `R-006`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-010 | **[@backend]** Añadir `findByUuidForStream(uuid)` en `IMedioCulturalRepository.ts` y `MedioCulturalRepository.ts` (sin `MEDIO_RELATION_INCLUDE` de 9+ tablas), crear `RatifiedMediaMetaCache.ts` (TTL `60 s` solo para medios `ratificado`) e integrarlo en `GetMediaStreamUseCase.ts`, añadiendo invalidación explícita en `UpdateMediaMetadataUseCase.ts`, `RatifyMediaUseCase.ts`, `DeleteMediaUseCase.ts` y `PapeleraUseCase.ts` | R-006 | done |
| T-011 | **[@backend]** Proyectar únicamente `{ perfil, anchoPx, hashPrefix, url }` en `CampoSemanticoRepository.ts` (`mapearMedioPublico` y jerarquía pública, prohibiendo exponer `objectKey`) y añadir cabeceras `Cache-Control: public, max-age=60, stale-while-revalidate=300` + `ETag`/`304` en `DictionaryController.ts` (`getHomeSlots`, `getSemanticFields`, `getSemanticFieldBySlug`) | R-006, R-007 | done |
| T-012 | **[@frontend]** Crear `apps/web-client/functions/api/media/[uuid]/stream.ts` (pass-through directo ante `200`/`206`/`304`/`404`, validación anti-SSRF `https:` + host R2 en `302`, whitelist estricta `Range`/`If-Range`/`If-None-Match`, streaming `ReadableStream` sin buffer RAM, `caches.default` solo imagen `200` documentando *no-op* `*.pages.dev` y prohibición en `206`/`403`/`404`/`?download=1`), y actualizar `vite.config.ts` con regla Workbox `request.destination === 'image'` + `statuses: [200]` (`CacheFirst` con `&h=`, `StaleWhileRevalidate` sin `&h=`) | R-005 | done |
| T-013 | **[@tester]** Implementar pruebas unitarias TDD de Fase 3 (`GetMediaStreamUseCase` con `findByUuidForStream` e invalidación en los 4 use cases, `CampoSemanticoRepository` sin `objectKey`, `DictionaryController` `ETag`/`304`, nueva suite `functions/api/media/[uuid]/stream.test.ts` y actualización de `serviceWorkerConfig.test.ts`) | R-005, R-006, R-007 | done |

---

## Fase 4 — Frente B Frontend UI (`R-007`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-014 | **[@frontend]** Actualizar `semanticField.ts`, `mediaUrl.ts`, `CulturalResourceRegistry.tsx`, `CulturalMediaLightbox.tsx` y `TermRow.tsx` para consumir `webpSrcSet` y variantes WebP con `&h=<hash>` en miniaturas (`thumb_320`) y Lightbox (`medium_1024`/`hero_1600`) en lugar de originales sin versionar | R-007 | done |
| T-015 | **[@frontend]** Retirar `staggerChildren: 0.07` en `TermList.tsx` aplicando clase CSS con `content-visibility: auto` y `contain-intrinsic-size` en `index.css`; simplificar `LazyImage.tsx` y `useLazyImage.ts` (sin ocultar `srcSet` al preload scanner ni `animate-pulse` continuo, preservando `CLS = 0`) y eliminar `initial="hidden"` bloqueante en primeras tarjetas LCP de `CamposIndex.tsx`; hacer adaptativo `resolveBestPreloadUrl` en `HeroSection.tsx` por viewport y `saveData`/`2g` | R-007 | done |
| T-016 | **[@tester]** Ampliar y ejecutar pruebas unitarias TDD de Fase 4 (`mediaUrl.test.ts`, `CulturalMediaLightbox.test.tsx`, `TermRow.test.tsx`, `TermList.test.tsx`, `LazyImage.test.tsx`, `LazyImageLifecycle.test.tsx`, `CamposIndex.test.tsx`, `HeroSection.test.tsx`) verificando WebP `&h=`, no stagger bloqueante y `saveData` | R-007 | done |

---

## Fase 5 — Frente C E2E (`Slow 3G` + WCAG 2.2 AA), CI y Cierre SDD (`R-008`, `R-009`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-017 | **[@devops]** Instalar `@playwright/test` y `@axe-core/playwright` en `devDependencies`, configurar `playwright.config.ts` + script `pnpm test:e2e` en servidor local contra PG local (`0` variables ni conexión a Neon), y crear `.github/workflows/e2e.yml` con disparadores exclusivos `workflow_dispatch` y `pull_request` hacia `main` | R-008 | done |
| T-018 | **[@tester]** Implementar y ejecutar las suites Playwright `e2e/*.spec.ts` bajo emulación CDP `Slow 3G` e intercepción `page.route()`: resiliencia `/admin` sin expulsión ni pérdida de formulario ante `502`/corte en `/auth/refresh`, concurrencia bi-pestaña sin `reuse_detected`, carga WebP mismo origen `200` con `CLS < 0.1`, y auditoría `AxeBuilder` (`0` violaciones críticas/serias WCAG 2.2 AA) en `/`, 6 nodos, `/campos`, `/campos/tusrmera`, diálogo de búsqueda con `ɵ` y `/admin` (incluye corrección WCAG 2.5.3 en `UsuariosPage.tsx`) | R-008 | done |
| T-019 | **[@reviewer]** Ejecutar validación integral final (`pnpm run ci`, `pnpm agents:check`, `pnpm test:backend:coverage` `686/686`, `pnpm test:coverage --run` `764/764`, PG 18 `5/5`, `pnpm build:backend`, `pnpm build:web`, `check-bundle-size.mjs -68.39 %`, `pnpm test:e2e` `4/4`), verificar `0` cambios en `data/`/`prisma/migrations/`/`<CF_ACCOUNT_ID>`, correr `/check-arch` + `/review` (`APPROVED`), completar `## Trazabilidad` en `spec.md`, `/docs-gate` y marcar `Spec 020` como `done` | R-009 | done |

---

## Fase 6 — Hotfix P1 Lightbox, Control de Acceso Público (`PUBLIC_ACCESS_ENABLED`) y Keep-Warm (`pre-v0.7.1`)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-020 | **[@frontend]** Migrar `CulturalMediaLightbox` a `<dialog>` nativo portaleado vía `createPortal(..., document.body)` con top-layer (`showModal()`) y `overscroll-behavior: contain` sin mutar `document.body.style.overflow`, preservando `content-visibility: auto` en `.misak-term-row-item`; auditar overlays en `TermRow`/`TermList` y añadir E2E desktop + móvil (`375×667`) en `e2e/media-performance.spec.ts` | P1 Lightbox | done |
| T-021 | **[@backend/@frontend]** Implementar `PUBLIC_ACCESS_ENABLED` (default `true`) en `SystemSettingsService`, `GET/PATCH /api/admin/settings` (con auditoría `settings:manage`), `GET /api/public/status` (`200`, `no-store`), `publicAccessGuard` (`503 PUBLIC_ACCESS_RESTRICTED` + `Retry-After: 3600` vs vista previa editorial `private, no-store` + `X-Misak-Preview: 1`), ajuste Edge `functions/api/media/[uuid]/stream.ts` + `proxy.ts`, interruptor con confirmación en `AjustesPage.tsx`, gate en `PublicLayout.tsx` + `PublicRestrictedScreen.tsx` y E2E `e2e/public-access-control.spec.ts` | Mejora #7 | done |
| T-022 | **[@backend]** Validar `:id` entero positivo en `DictionaryController.ts` (`400 Bad Request` `INVALID_ID` en lugar de `500` para valores como `/api/dictionary/semantic-fields/ya`) y documentar el monitor *keep-warm* (`cron-job.org`) en `runbook-staging.md` y `docs/CURRENT-STATE.md` | Hardening + Docs | done |
