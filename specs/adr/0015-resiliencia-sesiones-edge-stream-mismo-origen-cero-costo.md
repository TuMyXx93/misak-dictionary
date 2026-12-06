# ADR-0015: Resiliencia de Sesiones Admin, Ventana de Gracia en Memoria y Entrega Edge de Medios ($0 USD)

- **Estado**: Aceptada
- **Fecha**: 2026-12-06
- **Contexto**: Spec 020 (`020-resiliencia-admin-rendimiento-imagenes-y-e2e`) · Post-beta `v0.6.0`
- **Relacionados**: `ADR-0004`, `ADR-0005`, `ADR-0009`, `ADR-0010`, `ADR-0012`, `ADR-0013`, `ADR-0014`

---

## Contexto

Durante la validación grupal de la beta `v0.6.0` en conectividad inestable y con varios editores lingüísticos compartiendo la misma red NAT/Wi-Fi, surgieron tres cuellos de botella operativos:

1. **Pérdida abrupta de sesiones `/admin` y percepción de caídas de base de datos**: la rotación del refresh token ejecutaba revocación y creación fuera de transacción, sin tolerancia a pérdida de respuesta HTTP ni coordinación entre pestañas, mientras el cliente HTTP limpiaba la sesión local ante errores transitorios de red, `502`/`503`/`504` o `429`. En paralelo, el pool `pg` carecía de `keepAlive` tras eventos *scale-to-zero* de Neon, fallos transitorios de Prisma/`pg` (`P1017`, `P2024`, socket cerrado) se emitían como `500`, cada petición admin/miniatura repetía consultas SQL de autorización y `/auth/me` compartía el bucket `'global'` por IP.
2. **Carga lenta de imágenes en el catálogo público**: los medios ratificados devolvían `302 Found` (`Cache-Control: private, max-age=240`) hacia URLs prefirmadas rotativas de R2 (invalidando la caché del navegador cada 4 minutos), consultando 9+ tablas por miniatura y saltando variantes WebP versionadas en el visor Lightbox y miniaturas.
3. **Ausencia de verificación automatizada en red lenta y WCAG 2.2**: faltaba cobertura Playwright bajo perfil `Slow 3G` + fallos inyectados en `/auth/refresh` junto con auditoría `@axe-core/playwright`.

Todo ello debía resolverse manteniendo **costo fijo `$0 USD`**, **cero modificaciones en `data/`**, **cero migraciones SQL nuevas** y **cero escrituras sobre Neon**.

---

## Decisión

1. **Rotación atómica CAS + ventana de gracia idempotente en memoria de `15 s` (`R-001`, `R-004`)**:
   - Mantener `JWT_EXPIRES_IN=15m` y evitar cambios de esquema SQL mediante `ISessionRepository.rotateSession()` atómico dentro de `prisma.$transaction` (CAS `WHERE revoked_at IS NULL`) combinado con `RefreshGraceStore` en memoria:
     - Deduplicación *in-flight* indexada por `oldTokenHash` (limpieza estricta en `finally`) para evitar colisiones simultáneas en el CAS.
     - Ventana de gracia acotada de `15 s` devolviendo el mismo par rotado si la respuesta `Set-Cookie` se perdió en red inestable, con purga inmediata por `familyId` y `userId` (`LogoutUseCase`, `revokeFamily`, `ToggleUserStatusUseCase`, `ResetUserPasswordUseCase`, `ChangePasswordUseCase`), preservando intacta la detección de reuso `auth.refresh.reuse_detected` (RFC 9700) pasado el umbral de `15 s`.
   - Configurar `keepAlive: true` + `onPoolError`/`onConnectionError` en `PrismaPg`, mapear de manera unificada errores transitorios de driver/pool a `503 SERVICE_UNAVAILABLE`, sacar `/auth/me`, `/auth/logout` y `/auth/change-password` del bucket `'global'` hacia llave por actor, y aplicar micro-caché RBAC de `15 s` con invalidación explícita por `userId`.

2. **Cliente `/admin` no destructivo y proxy edge tolerante a *cold starts* (`R-002`, `R-003`)**:
   - Coordinar refresh multi-pestaña en frontend (`navigator.locks` + fallback `BroadcastChannel`), refresh proactivo (~12 min), preservar formularios abiertos ante fallos transitorios con reconexión automática (`online` / `visibilitychange`) y cerrar sesión únicamente ante `401` definitivo (`403` de bloqueo).
   - En `functions/_shared/proxy.ts`, usar `AbortSignal.timeout` (`25_000–30_000 ms`) y reintentos breves solo en `GET`/`HEAD` idempotentes.

3. **Streaming público en mismo origen (`200`/`206`) y Workbox filtrado por `request.destination === 'image'` (`R-005`, `R-006`, `R-007`)**:
   - Servir `/api/media/:uuid/stream` desde una Pages Function dedicada con `caches.default` (documentando su comportamiento *no-op* en Edge bajo `*.pages.dev` y activación automática en dominio propio), validación anti-SSRF en `Location` hacia `*.r2.cloudflarestorage.com`, reenvío exclusivo de `Range`/`If-Range`/`If-None-Match` (nunca cookies ni `X-Misak-Edge-Secret`), *pass-through* local directo y streaming sin buffering en RAM, sin cachear nunca `206`, `403`, `404` ni `?download=1`.
   - Filtrar Workbox estrictamente por `request.destination === 'image'` y `statuses: [200]` (`CacheFirst` con `&h=`, `StaleWhileRevalidate` sin `&h=`), reduciendo consultas SQL con `findByUuidForStream()`, micro-caché de metadatos ratificados (`60 s`) invalidada explícitamente en mutaciones de medios y proyección pública segura sin `objectKey`.

4. **Playwright (`Slow 3G`) + `axe-core` WCAG 2.2 AA en entorno local (`R-008`, `R-009`)**:
   - Suite E2E local contra PostgreSQL local (`pnpm test:e2e`, `0` conexión a Neon) y workflow `.github/workflows/e2e.yml` bajo `workflow_dispatch` y PRs a `main`.

---

## Consecuencias

- **Positivas**: cero costo fijo (`$0 USD`), cero migraciones SQL sobre Neon, fin de expulsiones falsas en redes inestables o *cold starts* y eliminación de re-descargas de imágenes cada 240 s manteniendo privacidad (`borrador = 404`) y seguridad anti-SSRF.
- **Compromisos / Restricciones**: tanto `RefreshGraceStore` (`15 s`) como la micro-caché RBAC (`15 s`) y la de medios ratificados (`60 s`) residen en memoria de proceso, lo que asume topología de instancia única actual en Render Free; una eventual escala horizontal requeriría almacenamiento distribuido para mantener la coherencia entre réplicas. Además, en `*.pages.dev`, la caché de Edge (`caches.default`) actuará como *no-op* hasta asociar un dominio propio, aunque la caché estable del navegador y Workbox opera de inmediato.

---

## Alternativas consideradas

1. **Tabla SQL de gracia / Redis externo (Upstash)**: descartada en `Spec 020` por requerir migraciones SQL en Neon o dependencias/costos externos.
2. **Subdominio público dedicado en R2 (Opción B)**: diferida como optimización complementaria opcional cuando exista dominio propio en Cloudflare DNS; la Pages Function en mismo origen funciona hoy sin configuraciones DNS adicionales.

---

## Referencias

- [`specs/features/020-resiliencia-admin-rendimiento-imagenes-y-e2e/spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/020-resiliencia-admin-rendimiento-imagenes-y-e2e/spec.md)
- [`specs/features/020-resiliencia-admin-rendimiento-imagenes-y-e2e/plan.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/020-resiliencia-admin-rendimiento-imagenes-y-e2e/plan.md)
- [`specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0013-cloudflare-r2-y-despliegue-staging-cero-costo.md)
