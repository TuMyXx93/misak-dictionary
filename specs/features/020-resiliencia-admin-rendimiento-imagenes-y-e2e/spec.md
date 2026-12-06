---
id: 020-resiliencia-admin-rendimiento-imagenes-y-e2e
version: 0.1.0
status: done
cultural-gate: false
supersedes:
  - specs/features/018-despliegue-staging-cloudflare-r2 (R-007: reemplaza exclusión absoluta de /api/media/*/stream en Workbox por caché restringida estrictamente a request.destination === 'image' y status 200 en mismo origen)
---

# 020 — Resiliencia de Sesiones Admin y BD, Rendimiento de Imágenes ($0 USD) y Verificación E2E (Slow 3G + WCAG 2.2)

## Contexto

Durante la presentación beta de `v0.6.0` bajo conectividad inestable y uso concurrente de editores lingüísticos sobre un mismo punto de red, se identificaron tres incidencias reales: **(1)** expulsiones abruptas de sesión en `/admin` ante microcortes, errores `502`/`503`/`504`/`429`, colisiones de rotación sin ventana de gracia y cortes percibidos hacia PostgreSQL/Neon; **(2)** demoras de carga en el lado usuario causadas por redirecciones `302` (`Cache-Control: private, max-age=240`) con URLs prefirmadas rotativas, consultas de 9+ tablas por miniatura, ausencia de caché HTTP en endpoints públicos del diccionario y bloqueos de renderizado/animación; y **(3)** descarga de originales pesados en visor/miniaturas con doble *lazy loading* y sin suite E2E bajo emulación de red lenta ni auditoría automatizada WCAG 2.2 AA. Esta especificación define el endurecimiento integral en entorno local y edge de **costo fijo `$0 USD`**, garantizando **cero cambios en `data/`, cero migraciones SQL y cero escrituras sobre Neon**.

---

## Decisiones ratificadas (D1–D4)

| Decisión | Resumen ratificado | Requisitos trazados |
| :--- | :--- | :--- |
| **D1 — Sesiones `/admin`, rotación atómica y pool BD** | Mantener `JWT_EXPIRES_IN=15m`; rotación de refresh token dentro de `$transaction` con deduplicación *in-flight* + ventana de gracia idempotente de `15 s` en memoria (`0` cambios SQL) con purga por `familyId` y `userId`, más extracción de `hashToken`; coordinación multi-pestaña (`navigator.locks` / `BroadcastChannel`) + refresh proactivo (~12 min) + banner de reconexión no destructivo con autorecuperación en eventos `online`/`visibilitychange`; reclasificar `/auth/me` fuera de `'global'`; `keepAlive` + hooks de pool en `prisma.ts`, mapeo unificado `503` (incluyendo `AuthController.ts`), timeout `25_000–30_000 ms` + reintentos `GET`/`HEAD` en `proxy.ts` y micro-caché RBAC de `15 s` con invalidación explícita. | `R-001`, `R-002`, `R-003`, `R-004` |
| **D2 — Entrega de medios públicos en mismo origen (`$0 USD`) y rendimiento web** | Opción A: Cloudflare Pages Function dedicada `functions/api/media/[uuid]/stream.ts` en mismo origen (`200`/`206`) + *pass-through* local/directo + `caches.default` (documentando comportamiento *no-op* en Edge bajo `*.pages.dev` y activación automática en dominio propio), validación anti-SSRF en `Location`, whitelist estricta hacia R2 (`Range`, `If-Range`, `If-None-Match`, nunca cookies ni secretos) y streaming sin buffer en RAM; Workbox filtrado por `request.destination === 'image'` y `status: 200` (`CacheFirst` con `&h=`, `StaleWhileRevalidate` sin `&h=`); consulta ligera `findByUuidForStream()` con invalidación en los 4 use cases de medios, `Cache-Control`/`ETag` en diccionario, proyección segura sin `objectKey`, `webpSrcSet` + `&h=<hash>` en Lightbox y `TermRow`, retiro de stagger bloqueante en `TermList` + `content-visibility: auto`, simplificación de `LazyImage` y precarga adaptativa en `HeroSection`. | `R-005`, `R-006`, `R-007` |
| **D3 — Verificación E2E (`Slow 3G`) + WCAG 2.2 AA** | Incorporar `@playwright/test` + `@axe-core/playwright` (`devDependencies`) ejecutables con `pnpm test:e2e` exclusivamente contra entorno local + PG local (`0` conexión a Neon) y workflow CI dedicado `.github/workflows/e2e.yml` (`workflow_dispatch` y `pull_request` hacia `main`). | `R-008` |
| **D4 — Alcance de deuda y protección absoluta de datos** | Incluir en esta spec únicamente la extracción de `hashToken` desde `SessionRepository.ts` hacia `shared/utils/` al intervenir `RefreshTokenUseCase.ts`; prohibido modificar `data/`, generar migraciones SQL, ejecutar escrituras sobre Neon o incurrir en costos fijos `> $0 USD`. | `R-001`, `R-009` |

---

## Requisitos (EARS)

### Frente A — Resiliencia de sesiones `/admin`, Auth/RBAC y pool de base de datos (D1, D4)

- **R-001 (Rotación atómica en `$transaction`, ventana de gracia idempotente de `15 s` y extracción de `hashToken`)** —
  1. EL SISTEMA DEBERÁ extraer `hashToken` desde `apps/backend-service/src/infrastructure/repositories/SessionRepository.ts` hacia `apps/backend-service/src/shared/utils/hashToken.ts` (o módulo compartido equivalente en `shared/`), eliminando la importación runtime `application -> infrastructure` en `RefreshTokenUseCase.ts`, y mantener `JWT_EXPIRES_IN=15m`.
  2. `SessionRepository.findByTokenHash()` DEBERÁ filtrar explícitamente `revokedAt: null` al buscar sesiones activas.
  3. CUANDO `RefreshTokenUseCase.execute()` rote un refresh token válido, EL SISTEMA DEBERÁ deduplicar llamadas simultáneas mediante una tabla *in-flight* en memoria indexada por `oldTokenHash` (compartiendo la misma promesa antes de cerrar `$transaction` para evitar colisiones en el CAS), y ejecutar dentro de una única transacción (`$transaction`) el CAS atómico que revoca la sesión anterior solo si `revokedAt IS NULL` y crea el nuevo registro sucesor en la misma `familyId`, impidiendo sesiones huérfanas ante fallos intermedios.
  4. SI un cliente reenvía el `oldTokenHash` dentro de una **ventana de gracia acotada de `15 s`** posterior a una rotación exitosa (por pérdida transitoria de la respuesta `Set-Cookie`), EL SISTEMA DEBERÁ retornar de manera idempotente exactamente el mismo par `{ accessToken, refreshToken, user }` almacenado en un mapa en memoria acotado por tamaño, con TTL de `15 s` y soporte de purga inmediata tanto por `familyId` como por `userId` (**`0` cambios de esquema SQL**), sin crear nuevas filas ni extender indefinidamente la vida del token.
  5. PASADOS los `15 s` de la ventana de gracia, o CUANDO ocurra `LogoutUseCase` (purga por `familyId`), detección de reuso (`revokeFamily` con purga por `familyId`), o cambios de seguridad de cuenta mediante `ToggleUserStatusUseCase`, `ResetUserPasswordUseCase` o `ChangePasswordUseCase` (purga por `userId`), EL SISTEMA DEBERÁ purgar inmediatamente todas las entradas asociadas del mapa de gracia y aplicar `revokeFamily()` + registro de auditoría `auth.refresh.reuse_detected` conforme a RFC 9700 cuando proceda.

- **R-002 (Coordinación multi-pestaña, refresh proactivo y resiliencia no destructiva en `/admin`)** —
  1. EN `apps/web-client/src/services/adminHttp.ts`, EL SISTEMA DEBERÁ coordinar los refrescos `/auth/refresh` entre múltiples pestañas abiertas del mismo origen mediante `navigator.locks` (con respaldo `BroadcastChannel` y bloqueo `refreshPromise` por pestaña), evitando peticiones concurrentes que disparen falsos positivos de reuso.
  2. MIENTRAS exista una sesión administrativa activa en memoria, EL SISTEMA DEBERÁ programar un **refresco silencioso proactivo** antes de que expire `JWT_EXPIRES_IN=15m` (al ~80 % del TTL, ~12 min, y al recuperar foco/visibilidad de pestaña cuando el token esté próximo a vencer), renovando también la cookie `misak_at` usada por `/api/admin/medios/:id/stream`.
  3. CUANDO una petición `/auth/refresh`, `restoreSession()` o llamada de lectura/escritura en `/admin` falle por error de red (`TypeError` / timeout) o reciba códigos HTTP transitorios (`429`, `500`, `502`, `503`, `504`), EL SISTEMA **NO DEBERÁ** invocar `clearSession()` ni redirigir a `/admin/login`.
  4. EL SISTEMA DEBERÁ cerrar la sesión local (`clearSession()`) **únicamente** cuando el backend confirme un rechazo definitivo `401 Unauthorized` (o `403` por cuenta suspendida / cambio de contraseña requerido). Ante indisponibilidad transitoria, `RequireAuth.tsx` / `AdminLayout.tsx` DEBERÁ mostrar un **banner de reconexión no destructivo** con acción manual "Reintentar", disparar reintento automático de reconexión al recuperarse la red (`online`) o al volver a primer plano (`visibilitychange`), limpiar el banner automáticamente al restablecer la conectividad, y preservar intactos los formularios abiertos en pantalla junto con reintentos acotados con *backoff* en `restoreSession()` y lecturas idempotentes.

- **R-003 (Rate limiting bajo IP/NAT compartido y resiliencia de proxy edge)** —
  1. EN `apps/backend-service/src/shared/http/rateLimitPolicy.ts` y `authRoutes.ts`, EL SISTEMA DEBERÁ retirar `/auth/me`, `/auth/logout` y `/auth/change-password` del bucket `'global'` (`100 req / 15m` por IP compartida) hacia un bucket o llave aislada por actor autenticado (`actorId` cuando exista cookie/bearer verificable, sin castigar a múltiples editores lingüísticos operando tras la misma IP/NAT).
  2. EN `apps/web-client/functions/_shared/proxy.ts`, la función de reenvío hacia Render DEBERÁ configurar `AbortSignal.timeout` dimensionado para arranques en frío de Render Free (`25_000–30_000 ms` en `GET`/`HEAD` idempotentes, sin abortar antes de que despierte el contenedor) y aplicar **reintentos acotados (hasta 2 reintentos con espera breve)** exclusivamente para peticiones `GET` o `HEAD` idempotentes que fallen por error de conexión o respondan `502`/`503`. EL SISTEMA **NO DEBERÁ** reintentar automáticamente métodos con efecto mutador (`POST`, `PUT`, `PATCH`, `DELETE`).

- **R-004 (Resiliencia de `prisma.ts` / `pg.Pool`, mapeo `503` unificado y micro-caché RBAC de `15 s`)** —
  1. EN `apps/backend-service/src/shared/config/prisma.ts`, la configuración de `PrismaPg` DEBERÁ habilitar `keepAlive: true`, `keepAliveInitialDelayMillis` (ej. `10_000`) y manejadores `onPoolError` / `onConnectionError` para detectar y descartar sockets TCP muertos tras eventos *scale-to-zero* de Neon sin derribar el proceso.
  2. EL SISTEMA DEBERÁ unificar en `app.ts` y en los bloques `catch` de `AuthController.ts` un helper común que mapee a **`503 Service Unavailable`** (`code: 'SERVICE_UNAVAILABLE'`) los errores transitorios de inicialización, pool o socket de Prisma/`pg` (`PrismaClientInitializationError`, `P1001`, `P1002`, `P1017`, `P2024`, códigos PG `57P01`/`08006`/`08003`, `ECONNRESET`, `ETIMEDOUT`, `Connection terminated unexpectedly`), impidiendo que se devuelvan como `500 Internal Server Error`.
  3. EN `apps/backend-service/src/presentation/middleware/authorizationMiddleware.ts`, EL SISTEMA DEBERÁ implementar una **micro-caché en memoria con TTL de `15 s`** (acotada por tamaño máximo) para los permisos efectivos y el estado de cuenta (`isActive`, `mustChangePassword`) indexada por `userId`, evitando ejecutar 2 consultas SQL por cada petición admin y miniatura de galería.
  4. CUANDO se ejecuten `ManageUserRolesUseCase`, `ToggleUserStatusUseCase`, `ResetUserPasswordUseCase` o `ChangePasswordUseCase`, EL SISTEMA DEBERÁ invalidar de inmediato la entrada de micro-caché RBAC para el `userId` afectado.

---

### Frente B — Rendimiento de imágenes, entrega mismo origen `$0 USD` y caché HTTP (D2)

- **R-005 (Pages Function mismo origen `200`/`206` con `caches.default`, salvaguardas anti-SSRF y Workbox imagen-only)** —
  1. EL SISTEMA DEBERÁ implementar `apps/web-client/functions/api/media/[uuid]/stream.ts` (delegando o integrándose con `_shared/proxy.ts`) para interceptar `GET`/`HEAD` públicos sobre `/api/media/:uuid/stream` y responder **en el mismo origen (`200 OK` o `206 Partial Content`)** usando la Cache API (`caches.default`) de Cloudflare Pages Functions, documentando explícitamente en código y plan que en `*.pages.dev` `caches.default` opera como *no-op* en Edge pero habilita de inmediato caché estable `immutable` en navegador y Workbox, y activa caché CDN en Edge de forma automática al conectar un dominio propio.
  2. CUANDO la Pages Function resuelva un *cache miss*, DEBERÁ consultar al backend (incluyendo `X-Misak-Edge-Secret`):
     - **(a) Pass-through directo**: SI el backend responde directamente `200`, `206`, `304` o `404` (modo local / E2E / `HEAD`), la Function DEBERÁ realizar *pass-through* limpio preservando cabeceras de streaming/rango (`Accept-Ranges`, `Content-Range`, `ETag`, `Cache-Control`).
     - **(b) Redirección `302`/`307` hacia R2**: SI el backend responde `302`/`307` con cabecera `Location`, la Function DEBERÁ validar estrictamente que la URL de destino use `https:` y pertenezca al host permitido de Cloudflare R2 (`*.r2.cloudflarestorage.com` o host configurado explícito, **salvaguarda anti-SSRF**), reenviar hacia R2 **únicamente** las cabeceras `Range`, `If-Range` e `If-None-Match` (**nunca** `Cookie`, `Authorization` ni `X-Misak-Edge-Secret`), preservar `206 Partial Content` y `Accept-Ranges` para Safari/iOS, y transmitir el cuerpo mediante **`ReadableStream` directo (`response.body`) sin bufferear el binario en RAM**.
     - En respuestas `200` de imagen pública ratificada sin `download=1` ni parámetro `Range`, DEBERÁ escribir `Cache-Control: public, max-age=31536000, immutable` cuando la URL incluya `&h=<hash>` válido (o `public, max-age=3600, stale-while-revalidate=86400` sin hash) y guardar una copia segura en `caches.default` mediante `context.waitUntil(...)`.
     - EL SISTEMA **NO DEBERÁ** almacenar en `caches.default` respuestas `206 Partial Content`, `403`, `404` (preservando `borrador = 404` homogéneo), descargas con `?download=1` ni ninguna ruta bajo `/api/admin/*`.
  3. EN `apps/web-client/vite.config.ts`, Workbox DEBERÁ filtrar la regla de caché para `/api/media/*/stream` estrictamente por **`request.destination === 'image'`** y **`status: 200`** (usando **`CacheFirst`** para URLs con `&h=` y **`StaleWhileRevalidate`** para imágenes sin `&h=`), garantizando que ningún audio o video (incluso sin cabecera `Range`) ni descargas `?download=1` o rutas `/api/admin/*` entren en la caché de imágenes.

- **R-006 (Consulta ligera `findByUuidForStream` y caché HTTP en endpoints públicos del diccionario)** —
  1. EN `IMedioCulturalRepository` (`apps/backend-service/src/domain/interfaces/IMedioCulturalRepository.ts`) y `PrismaMedioCulturalRepository`, EL SISTEMA DEBERÁ añadir `findByUuidForStream(uuid: string)` (cargando únicamente los campos de `medios_culturales` + `variantes` necesarios para autorizar y resolver el `objectKey`/`hashSha256`, **sin joins de `MEDIO_RELATION_INCLUDE` de 9+ tablas**), y utilizarlo en `GetMediaStreamUseCase.ts` junto con una micro-caché corta en memoria (ej. 60 s) exclusiva para metadatos de medios `ratificado`, invalidada explícitamente por `uuid` en `UpdateMediaMetadataUseCase`, `RatifyMediaUseCase`, `DeleteMediaUseCase` y `PapeleraUseCase`.
  2. EN `apps/backend-service/src/api/dictionary/controllers/DictionaryController.ts`, los endpoints públicos `GET /api/dictionary/home-slots`, `GET /api/dictionary/semantic-fields?view=summary` y `GET /api/dictionary/semantic-fields/slug/:slug` DEBERÁN emitir cabeceras `Cache-Control: public, max-age=60, stale-while-revalidate=300` y validación condicional `ETag` / `304 Not Modified` coherente con `GET /api/dictionary/home-hero`.

- **R-007 (Variantes WebP con `&h=<hash>`, fin del stagger bloqueante y Hero adaptativo)** —
  1. EN `CampoSemanticoRepository.ts` (`mapearMedioPublico` y jerarquía pública de sentidos/formas), EL SISTEMA DEBERÁ proyectar hacia la API pública **únicamente** las variantes WebP y el prefijo de hash requeridos para construir `?v=...&h=...` (`perfil`, `anchoPx`, `hashPrefix`, `url`), **sin exponer `objectKey` ni rutas internas de almacenamiento**, actualizando DTOs/adaptadores web (`mediaUrl.ts`, `CulturalResourceRegistry.tsx`) para que tanto `TermRow.tsx` (`thumb_320`) como `CulturalMediaLightbox.tsx` (`medium_1024` / `webpSrcSet`) soliciten variantes WebP versionadas con **`&h=<hash>`** en lugar del original sin versionar.
  2. EN `apps/web-client/src/components/features/semantic-fields/TermList.tsx`, EL SISTEMA **NO DEBERÁ** aplicar `staggerChildren: 0.07` sobre listas extensas; renderizará las filas de forma inmediata usando CSS `content-visibility: auto` y `contain-intrinsic-size` para evitar trabajo de *layout/paint* fuera del *viewport*.
  3. EN `apps/web-client/src/components/ui/LazyImage.tsx` y `apps/web-client/src/hooks/useLazyImage.ts`, EL SISTEMA DEBERÁ simplificar la cadena de doble carga diferida (`IntersectionObserver` ocultando `srcSet` al *preload scanner* + `loading="lazy"` + animación CSS/`animate-pulse` prolongada), preservando dimensiones intrínsecas (`aspect-ratio` / `width` / `height` con `CLS = 0`) y eliminando estados `initial="hidden"` bloqueantes en las primeras tarjetas visibles de `CamposIndex.tsx` para no retrasar el LCP.
  4. EN `apps/web-client/src/components/sections/HeroSection.tsx`, `resolveBestPreloadUrl` DEBERÁ seleccionar la variante acorde al ancho real del *viewport* (`<= 640px` → `medium_1024` / móvil en lugar de forzar `hero_1600`) y omitir la precarga especulativa cuando `navigator.connection?.saveData === true` o `effectiveType` sea `'slow-2g'` / `'2g'`.

---

### Frente C — Verificación E2E (`Slow 3G`), Accesibilidad WCAG 2.2 AA e Integridad (D3, D4)

- **R-008 (Suite E2E Playwright `Slow 3G` + `@axe-core/playwright` y workflow CI dedicado)** —
  1. EL SISTEMA DEBERÁ incorporar `@playwright/test` y `@axe-core/playwright` únicamente como `devDependencies` (cero dependencias nuevas de runtime), ejecutables mediante `pnpm test:e2e` contra el backend y frontend en servidor local conectado a la base de datos local de pruebas (**`0` conexión o escritura sobre Neon**).
  2. La suite E2E DEBERÁ cubrir como mínimo:
     - **Resiliencia `/admin` bajo emulación CDP `Slow 3G` + fallos inyectados (`page.route()`)**: fallo `502`/`503` y corte transitorio en `/auth/refresh` durante edición sin expulsión a `/admin/login` y preservando los datos del formulario abierto; y refresco concurrente en dos pestañas sin provocar `reuse_detected`.
     - **Rendimiento de imágenes en red `Slow 3G`**: navegación por `/`, `/campos` y `/campos/tusrmera` verificando respuesta mismo origen `200 OK` en WebP (`/api/media/:uuid/stream?v=...&h=...`), ausencia de descargas duplicadas en el Hero inicial y `CLS < 0.1`.
     - **Accesibilidad WCAG 2.2 AA**: auditoría automática con `AxeBuilder` (`['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']`) con **`0` violaciones `critical` o `serious`** en `/`, constelación de 6 nodos, `/campos`, `/campos/tusrmera`, diálogo `<dialog>` de búsqueda global buscando `ɵ` y flujo autenticado básico de `/admin`.
  3. EL SISTEMA DEBERÁ añadir el workflow dedicado `.github/workflows/e2e.yml` configurado exclusivamente con disparadores `workflow_dispatch` y `pull_request` hacia `main` (sin ejecutarse automáticamente en cada push rutinario sobre `dev`).

- **R-009 (Integridad absoluta de datos Neon, higiene de secretos y regresión cero)** —
  1. EL SISTEMA **NO DEBERÁ** modificar ningún archivo dentro de `data/`, crear nuevas migraciones SQL en `apps/backend-service/prisma/migrations/`, ejecutar scripts de importación/consolidación/backfill contra Neon ni almacenar Account IDs literales de Cloudflare R2 (`<CF_ACCOUNT_ID>`) o secretos en el repositorio.
  2. Al completar la implementación de `Spec 020`, todas las verificaciones del baseline DEBERÁN mantenerse en verde sin degradación: `pnpm run ci` (`0` errores), `pnpm agents:check` (`OK`), `pnpm test:backend:coverage` (`≥ 656` tests backend), `pnpm test:coverage --run` (`≥ 737` tests web), `pnpm --filter @misak/backend-service test:integration` (`5/5` suites PG 18), `pnpm build:backend`, `pnpm build:web`, `scripts/check-bundle-size.mjs` (`≤ +5 %`) y `pnpm test:e2e`.

---

## Criterios de aceptación (Gherkin)

### R-001 (Rotación atómica en `$transaction`, ventana de gracia de `15 s` y extracción de `hashToken`)

```gherkin
Escenario: Deduplicación in-flight concurrente, reintento en ventana de gracia de 15 s y purga por familyId/userId
  Dado un refresh token válido RT_1 rotado a RT_2 dentro de $transaction y dos solicitudes simultáneas previas al commit compartiendo la misma promesa in-flight por oldTokenHash
  Y el hash de RT_1 almacenado en la ventana de gracia en memoria con TTL de 15 segundos
  Cuando ambas llamadas concurrentes invocan POST /auth/refresh con RT_1 o un cliente reintenta a los 4 segundos por pérdida de la respuesta
  Entonces solo ocurre una rotación atómica CAS en BD y el backend devuelve 200 OK con el mismo par (AT_2, RT_2)
  Y cuando transcurren 16 segundos o se ejecuta LogoutUseCase, ToggleUserStatusUseCase, ResetUserPasswordUseCase o ChangePasswordUseCase
  Entonces las entradas se purgan de inmediato por familyId o userId y cualquier reuso posterior de RT_1 revoca la familia, registra auth.refresh.reuse_detected y responde 401 Unauthorized
```

### R-002 (Coordinación multi-pestaña, refresh proactivo y resiliencia no destructiva en `/admin`)

```gherkin
Escenario: Indisponibilidad transitoria 502/503 en /auth/refresh preserva el formulario abierto en /admin
  Dado un editor lingüístico autenticado en /admin con un formulario parcialmente editado
  Y dos pestañas abiertas coordinadas mediante navigator.locks o BroadcastChannel
  Cuando el access token requiere renovación y POST /auth/refresh falla por corte de red o responde 502 Bad Gateway
  Entonces adminHttp no invoca clearSession() ni redirige a /admin/login
  Y /admin muestra el banner de reconexión con el botón "Reintentar" conservando intactos los campos del formulario
  Y al dispararse el evento online o visibilitychange la reconexión se reintenta automáticamente y limpia el banner al restablecerse
  Y únicamente cuando /auth/refresh devuelve 401 definitivo se limpia la sesión y redirige a /admin/login
```

### R-003 (Rate limiting bajo NAT compartido y reintentos idempotentes en `proxy.ts`)

```gherkin
Escenario: Múltiples editores tras la misma IP NAT y reintento seguro de GET en cold start
  Dado un grupo de editores realizando peticiones frecuentes a /auth/me desde una misma IP NAT compartida
  Cuando consultan /auth/me con su sesión activa
  Entonces las peticiones se contabilizan en su bucket de actor autenticado sin agotar el bucket global de IP
  Cuando proxy.ts reenvía una petición GET idempotente ante un 502 inicial por arranque en frío de Render
  Entonces proxy.ts usa AbortSignal.timeout (25_000-30_000 ms) y reintenta sin abortar el despertar del contenedor, mientras nunca reintenta peticiones POST mutadoras
```

### R-004 (Resiliencia de `prisma.ts` / `pg.Pool`, mapeo `503` y micro-caché RBAC de `15 s`)

```gherkin
Escenario: Reconexión tras scale-to-zero, error 503 unificado e invalidación inmediata de micro-caché RBAC
  Dado el pool PrismaPg configurado con keepAlive y hooks de error tras un corte de socket inactivo en PostgreSQL
  Cuando ocurre un error transitorio P1017 o Connection terminated unexpectedly durante AuthController o una ruta administrativa
  Entonces el backend responde 503 Service Unavailable con code SERVICE_UNAVAILABLE en lugar de 500 Internal Server Error
  Y las peticiones consecutivas en 15 s reutilizan la micro-caché RBAC de authorizationMiddleware
  Y cuando un administrador cambia roles o desactiva al usuario mediante ManageUserRolesUseCase o ToggleUserStatusUseCase
  Entonces la micro-caché RBAC de ese userId se invalida de inmediato y el siguiente request refleja el nuevo permiso o bloqueo 403
```

### R-005 (Pages Function mismo origen `200`/`206`, anti-SSRF y Workbox imagen-only)

```gherkin
Escenario: Streaming mismo origen con whitelist de cabeceras, pass-through local y Workbox image-only
  Dado un medio cultural imagen ratificado con hash y variante thumb_320 en R2
  Cuando el navegador solicita GET /api/media/<uuid>/stream?v=thumb_320&h=<hash> a través de la Pages Function
  Entonces la Function soporta pass-through directo ante 200/206/304/404 locales o, ante 302 de Render, valida https hacia el host R2 permitido reenviando solo Range/If-Range/If-None-Match (sin Cookie, Authorization ni X-Misak-Edge-Secret)
  Y transmite mediante ReadableStream sin buffer en RAM respondiendo 200 OK (o 206 Partial Content con Accept-Ranges) en mismo origen con Cache-Control immutable
  Y Workbox solo cachea solicitudes con request.destination === 'image' y status 200 (CacheFirst con &h=, StaleWhileRevalidate sin &h=), excluyendo audio, video, 206, ?download=1, borradores 404 y /api/admin/*
```

### R-006 (Consulta ligera `findByUuidForStream` y caché HTTP en diccionario público)

```gherkin
Escenario: Resolución de streaming sin joins de 9 tablas y revalidación condicional en diccionario público
  Dado un medio ratificado consultado mediante GetMediaStreamUseCase
  Cuando el repositorio resuelve el archivo con findByUuidForStream(uuid)
  Entonces Prisma ejecuta la consulta sin incluir relaciones ajenas al streaming ni joins innecesarios de taxonomía/auditoría
  Y cuando se actualiza, ratifica/revierte o elimina el medio mediante UpdateMediaMetadataUseCase, RatifyMediaUseCase, DeleteMediaUseCase o PapeleraUseCase
  Entonces la micro-caché de metadatos ratificados se invalida de inmediato para ese uuid
  Y cuando el cliente solicita GET /api/dictionary/home-slots o /api/dictionary/semantic-fields?view=summary con If-None-Match coincidente
  Entonces DictionaryController responde 304 Not Modified con cabecera Cache-Control public, max-age=60, stale-while-revalidate=300
```

### R-007 (Variantes WebP con `&h=<hash>`, fin de stagger y Hero adaptativo)

```gherkin
Escenario: Renderizado inmediato de Tusrmera (143 términos), Lightbox WebP y Hero respetando Save-Data
  Dado el usuario navegando a /campos/tusrmera con 143 términos y abriendo una ilustración en CulturalMediaLightbox
  Cuando se monta TermList y se visualizan las miniaturas en TermRow
  Entonces CampoSemanticoRepository proyecta únicamente las variantes y el prefijo de hash sin exponer objectKey ni rutas internas
  Y TermRow y CulturalMediaLightbox solicitan URLs WebP con variante (?v=...) y hash (?h=...) sin requerir el original sin versionar
  Y TermList renderiza sin retardo acumulado de staggerChildren utilizando content-visibility: auto
  Y cuando un dispositivo móvil de 360px o con Save-Data activo carga la portada HeroSection
  Entonces HeroSection no fuerza la precarga especulativa del asset hero_1600
```

### R-008 (Suite E2E Playwright `Slow 3G` + `axe-core` WCAG 2.2 AA y CI dedicado)

```gherkin
Escenario: Ejecución E2E local bajo emulación Slow 3G y auditoría WCAG 2.2 AA sin conectar a Neon
  Dado el entorno local levantado contra PostgreSQL de pruebas sin variables ni credenciales de Neon
  Cuando se ejecuta pnpm test:e2e bajo perfil CDP Slow 3G e inyección de fallo transitorio en /auth/refresh
  Entonces la sesión /admin permanece activa tras el fallo 502/red, dos pestañas no disparan reuse_detected y las imágenes WebP cargan en mismo origen con CLS < 0.1
  Y AxeBuilder verifica 0 violaciones críticas o serias WCAG 2.2 AA en /, /campos, /campos/tusrmera, diálogo de búsqueda con "ɵ" y /admin
  Y .github/workflows/e2e.yml define únicamente disparadores workflow_dispatch y pull_request hacia main
```

### R-009 (Integridad de datos Neon, higiene y regresión cero)

```gherkin
Escenario: Protección intacta de corpus/migraciones y mantenimiento de todo el baseline de calidad
  Dado el cierre completo de la implementación de Spec 020
  Cuando se inspecciona git diff contra la base de la rama y se ejecuta la batería completa de validación
  Entonces no existen archivos alterados en data/ ni nuevas migraciones en apps/backend-service/prisma/migrations/ ni Account IDs literales de R2
  Y pasan pnpm run ci, pnpm agents:check, tests unitarios backend/web sin regresiones, 5/5 suites PG 18, builds y check-bundle-size <= +5 %
```

---

## Fuera de alcance

1. Cualquier modificación a `data/` (`taxonomia.yaml`, `lexico.yaml`, `home-slots.yaml`, `equivalencias-bilingues.yaml`, `abreviaturas.yaml`), cambios de nombres Namtrik/español o cambios en la simbología SVG cultural (`cultural-gate: false`).
2. Nuevas migraciones SQL en `apps/backend-service/prisma/migrations/`, cambios de esquema Prisma o ejecuciones de `lexicon:import`, `taxonomy:import`, `lexicon:consolidate` o `media:backfill-variants` sobre Neon.
3. Configuración de subdominio custom de Cloudflare R2 (Opción B) o contratación de infraestructura con costo fijo mensual (`> $0 USD`, Redis/Upstash externo, planes pagos de Render o Neon).
4. Refactorización integral de todos los puertos `I*` y tipos de `CampoSemanticoRepository` señalados en `/check-arch` fuera de la extracción puntual de `hashToken` requerida en `R-001`.
5. Integración o despliegue hacia `main` antes de validar `Spec 020` en entorno local y staging.

---

## Trazabilidad

| Requisito | Archivos | Tests |
| :--- | :--- | :--- |
| `R-001` | `shared/utils/hashToken.ts`, `domain/interfaces/IAuthServices.ts`, `infrastructure/repositories/SessionRepository.ts`, `application/use-cases/auth/RefreshGraceStore.ts`, `application/use-cases/auth/RefreshTokenUseCase.ts`, `LogoutUseCase.ts`, `ChangePasswordUseCase.ts`, `ToggleUserStatusUseCase.ts`, `ResetUserPasswordUseCase.ts` | `hashToken.test.ts`, `RefreshGraceStore.test.ts`, `RefreshTokenUseCase.test.ts`, `LogoutUseCase.test.ts`, `ChangePasswordUseCase.test.ts`, `ToggleUserStatusUseCase.test.ts`, `ResetUserPasswordUseCase.test.ts` |
| `R-002` | `apps/web-client/src/stores/authStore.ts`, `apps/web-client/src/services/adminHttp.ts`, `apps/web-client/src/components/admin/RequireAuth.tsx`, `apps/web-client/src/components/admin/AdminLayout.tsx` | `authStore.test.ts`, `adminHttp.test.ts`, `guards.test.tsx`, `AdminLayout.test.tsx` |
| `R-003` | `apps/backend-service/src/shared/http/rateLimitPolicy.ts`, `apps/backend-service/src/presentation/routes/authRoutes.ts`, `apps/web-client/functions/_shared/proxy.ts` | `rateLimitPolicy.test.ts`, `rateLimitPolicy.integration.test.ts`, `apps/web-client/functions/_shared/proxy.test.ts` |
| `R-004` | `shared/errors/transientDatabaseError.ts`, `shared/config/prisma.ts`, `app.ts`, `presentation/controllers/AuthController.ts`, `shared/auth/rbacMicroCache.ts`, `presentation/middleware/authorizationMiddleware.ts`, `ManageUserRolesUseCase.ts`, `ToggleUserStatusUseCase.ts`, `ResetUserPasswordUseCase.ts`, `ChangePasswordUseCase.ts` | `transientDatabaseError.test.ts`, `AuthController.test.ts`, `rbacMicroCache.test.ts`, `requirePermission.test.ts`, `ManageUserRolesUseCase.test.ts`, `ToggleUserStatusUseCase.test.ts`, `ResetUserPasswordUseCase.test.ts`, `ChangePasswordUseCase.test.ts` |
| `R-005` | `apps/web-client/functions/_shared/proxy.ts`, `apps/web-client/functions/api/media/[uuid]/stream.ts`, `apps/web-client/vite.config.ts` | `apps/web-client/functions/api/media/[uuid]/stream.test.ts`, `apps/web-client/src/test/serviceWorkerConfig.test.ts` |
| `R-006` | `apps/backend-service/src/domain/entities/MedioCultural.ts`, `apps/backend-service/src/domain/interfaces/IMedioCulturalRepository.ts`, `apps/backend-service/src/infrastructure/repositories/MedioCulturalRepository.ts`, `apps/backend-service/src/application/use-cases/media/RatifiedMediaMetaCache.ts`, `GetMediaStreamUseCase.ts`, `UpdateMediaMetadataUseCase.ts`, `RatifyMediaUseCase.ts`, `DeleteMediaUseCase.ts`, `application/use-cases/admin/PapeleraUseCase.ts`, `api/dictionary/controllers/DictionaryController.ts` | `MedioCulturalRepository.test.ts`, `RatifiedMediaMetaCache.test.ts`, `GetMediaStreamUseCase.test.ts`, `UpdateMediaMetadataUseCase.test.ts`, `RatifyMediaUseCase.test.ts`, `DeleteAndListMediaUseCase.test.ts`, `PapeleraUseCase.test.ts`, `DictionaryController.test.ts` |
| `R-007` | `apps/backend-service/src/infrastructure/repositories/CampoSemanticoRepository.ts`, `apps/web-client/src/types/semanticField.ts`, `apps/web-client/src/services/dictionaryApi.ts`, `apps/web-client/src/utils/mediaUrl.ts`, `apps/web-client/src/components/media/CulturalResourceRegistry.tsx`, `apps/web-client/src/components/ui/CulturalMediaLightbox.tsx`, `apps/web-client/src/components/features/semantic-fields/TermRow.tsx`, `apps/web-client/src/components/features/semantic-fields/TermList.tsx`, `apps/web-client/src/index.css`, `apps/web-client/src/hooks/useLazyImage.ts`, `apps/web-client/src/components/ui/LazyImage.tsx`, `apps/web-client/src/pages/CamposIndex.tsx`, `apps/web-client/src/components/sections/HeroSection.tsx` | `CampoSemanticoRepository.test.ts`, `mediaUrl.test.ts`, `CulturalMediaLightbox.test.tsx`, `TermRow.test.tsx`, `TermList.test.tsx`, `LazyImage.test.tsx`, `LazyImageLifecycle.test.tsx`, `CamposIndex.test.tsx`, `HeroSection.test.tsx` |
| `R-008` | `package.json`, `playwright.config.ts`, `.gitignore`, `biome.json`, `apps/web-client/vitest.config.ts`, `apps/backend-service/vitest.config.ts`, `.github/workflows/e2e.yml`, `apps/web-client/src/pages/admin/UsuariosPage.tsx`, `e2e/global-setup.ts`, `e2e/global-teardown.ts`, `e2e/helpers/localDbGuard.ts`, `e2e/helpers/e2eSeed.ts`, `e2e/helpers/testUtils.ts` | `e2e/admin-resilience.spec.ts`, `e2e/media-performance.spec.ts`, `e2e/accessibility.spec.ts`, `apps/web-client/src/pages/admin/UsuariosPage.test.tsx` |
| `R-009` | Sin modificaciones en `data/` ni `apps/backend-service/prisma/migrations/`; guarda *fail-closed* anti-Neon y verificación integral Spec 020 (`adminUserRoutes.ts`, `stream.ts`) | Validación completa: `pnpm run ci` (`499` archivos), `pnpm agents:check` (`24` archivos), `pnpm test:backend:coverage` (`92/92`, `686/686`), `pnpm test:coverage --run` (`105/105`, `764/764`), PG 18 `5/5` (`32/32`), `build:backend`/`build:web`, `check-bundle-size.mjs` (`-68.39 %`), `pnpm test:e2e` (`4/4` en `57.6s`) y `/review` (`APPROVED`) |
| `Hotfix v0.7.1` | `CulturalMediaLightbox.tsx`, `index.css`, `vite.config.ts`, `DictionaryDto.ts`, `DictionaryController.ts`, `SystemSettingsService.ts`, `adminSettingsRoutes.ts`, `AuthController.ts`, `publicAccessGuard.ts`, `publicStatusRoutes.ts`, `mediaRoutes.ts`, `rateLimitPolicy.ts`, `app.ts`, `functions/_shared/proxy.ts`, `functions/api/media/[uuid]/stream.ts`, `queryRetry.ts`, `dictionaryApi.ts`, `useDictionary.ts`, `useAdmin.ts`, `AjustesPage.tsx`, `PublicRestrictedScreen.tsx`, `PublicLayout.tsx`, `README.md`, `docs/CURRENT-STATE.md`, `specs/features/018-despliegue-staging-cloudflare-r2/runbook-staging.md` | `CulturalMediaLightbox.test.tsx`, `serviceWorkerConfig.test.ts`, `DictionaryController.test.ts`, `SystemSettingsService.test.ts`, `adminSettingsRoutes.test.ts`, `AuthController.test.ts`, `publicAccessGuard.test.ts`, `mediaRoutes.test.ts`, `app.test.ts`, `functions/_shared/proxy.test.ts`, `functions/api/media/[uuid]/stream.test.ts`, `queryRetry.test.ts`, `useAdmin.test.tsx`, `AjustesPage.test.tsx`, `PublicLayout.test.tsx`, `e2e/media-performance.spec.ts` (desktop + móvil `375×667`), `e2e/public-access-control.spec.ts` · Batería total: Biome CI (`505` archivos, `0` errores/warnings), `93/93` backend (`700/700`), `106/106` web (`772/772`), `5/5` PG 18 (`32/32`), `check-bundle-size.mjs` (`-65.83 %`), `pnpm test:e2e` (`7/7` en `56.8s`) |
