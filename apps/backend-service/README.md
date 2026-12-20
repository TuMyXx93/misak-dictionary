# Backend Service — Diccionario Misak

**Última Actualización**: 2026-12-18  
**Versión**: `0.9.1`  
**Paquete**: `@misak/backend-service`

Servicio API HTTP del **Diccionario Misak** (`Wamtɵrmarɵpik`), implementado sobre **Fastify 5**, **Prisma 7** y **PostgreSQL 18** bajo principios estrictos de **Clean Architecture** y **ESM** en TypeScript 5.9.

---

## Stack Tecnológico

| Categoría | Tecnología | Detalle |
| --- | --- | --- |
| **Runtime & Lenguaje** | Node.js `>= 24.15.0` LTS · TypeScript `5.9` | ESM nativo (`"type": "module"`), `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` |
| **Servidor HTTP** | Fastify `5.8` | `@fastify/sensible`, `@fastify/helmet` (CSP), `@fastify/cors`, `@fastify/cookie`, `@fastify/multipart` (100 MB), `@fastify/rate-limit` |
| **ORM & Base de Datos** | Prisma `7.4` + `@prisma/adapter-pg` · PostgreSQL `18.1` | Driver `pg 8.20`; cliente generado en `src/generated/prisma/`. Extensiones: `citext`, `pg_trgm`, `unaccent`, `btree_gin`, `btree_gist`, `uuid-ossp`, `pgvector`, `pg_stat_statements` |
| **Seguridad & Auth** | `@node-rs/argon2` · `jsonwebtoken` · `bcryptjs` | Hashing primario **Argon2id** (parámetros OWASP); `bcryptjs` reservado exclusivamente para verificación y rehash transparente de hashes heredados en login; access token JWT HS256 (15 min) + refresh token opaco en cookie `HttpOnly` (7 días) con rotación *single-flight* |
| **Validación & Config** | Zod `4.3` · `yaml` `2.9` | Validación tipada de variables de entorno al arranque (`src/shared/config/env.ts`), DTOs HTTP y manifiestos de taxonomía/léxico |
| **Medios & Imágenes** | `sharp` | Auto-rotación `.rotate()`, stripping EXIF/GPS/IPTC, bloqueo SVG y generación de 4 perfiles WebP (`thumb_320`, `card_640`, `medium_1024`, `hero_1600`) |
| **Testing** | Vitest `4.1` · `@testcontainers/postgresql` | `727` pruebas unitarias/API aisladas en `94` suites con cobertura V8 (`> 87 %` stmts / `> 88 %` lines) y `5` suites de integración (`32` tests) contra contenedores PostgreSQL 18 reales |

---

## Arquitectura (Clean Architecture)

Las dependencias fluyen exclusivamente hacia adentro (`presentation` / `api` → `application` → `domain` ← `infrastructure`):

```text
apps/backend-service/
├── prisma/
│   ├── schema.prisma           # Esquema relacional PostgreSQL 18
│   ├── migrations/             # Historial inmutable de migraciones (0001..0019)
│   └── seed.ts                 # Semilla idempotente de roles, permisos, abreviaturas (46), ajustes y super_admin opcional
├── scripts/
│   ├── taxonomy-import.ts      # Importador declarativo no destructivo de taxonomía v1 (76 nodos + HomeSlots dinámicos)
│   ├── lexicon-extract.ts      # Extractor OOXML seguro (xlsm) con UTS #39, runs inline (<b/>/<i/> Spec 022), cotas anti-ZIP bomb (Spec 023) y preservación estable de códigos
│   ├── lexicon-consolidate.ts  # Consolidación idempotente de duplicados C3 / C4.S6 transfiriendo FKs y ratificaciones
│   ├── lexicon-import.ts       # Ingesta bulk no destructiva de sentidos (1.671) y formas Namtrik (1.789) in-place
│   ├── equivalencias-sync.ts   # Sincronizador transaccional de matriz bilingüe (1.960+ equivalencias)
│   └── media-backfill-variants.ts # Script CLI idempotente para generar variantes WebP de medios existentes
└── src/
    ├── domain/                 # Entidades de negocio e interfaces de puerto (I*Repository, I*Service)
    ├── application/            # Casos de uso puros y DTOs/esquemas Zod de aplicación
    ├── infrastructure/         # Adaptadores Prisma, Argon2id/JWT, almacenamiento S3/R2, caching (`RefreshGraceStore`, `rbacMicroCache`, `RatifiedMediaMetaCache`) y MagicByteValidator
    ├── presentation/           # Controladores base, `edgeProxyGuard`, `publicAccessGuard`, middlewares auth/RBAC y rutas `/auth` y `/api/media`
    ├── api/                    # Grupos de rutas modulares (`/api/dictionary`, `/api/public` y `/api/admin/*`)
    ├── shared/                 # Configuración env (Zod), `LocalStorageAdapter` (`storage/media/` + fallback `uploads/media`), `S3StorageAdapter`, `AppError`, RBAC y auditoría
    ├── generated/prisma/       # Cliente Prisma generado (excluido de Git y Biome)
    ├── app.ts                  # Factoría Fastify (plugins, CSP, `edgeProxyGuard`, `publicAccessGuard`, rate-limit, hooks Cache-Control, error handler)
    └── server.ts               # Arranque HTTP, bootstrap root opcional y apagado graceful
```

---

## Modelo de Datos

### Entidades Canónicas Activas

- **Identidad, Sesiones y Gobernanza**: `User` (con bloqueo temporal tras intentos fallidos y cambio obligatorio de clave temporal), `Role`, `Permission`, `UserRole`, `RolePermission`, `Session` (refresh tokens rotativos con revocación en cascada), `AuditLog` (bitácora inmutable de acciones editoriales y administrativas), `SystemSetting` (con soporte `version` OCC para `PUBLIC_ONLY_RATIFIED` y `HOME_HERO_CONFIG`).
- **Taxonomía Semántica (`v1`)**: `CampoSemantico` (6 campos raíz: *Ya*, *Ya tul*, *Tra tul*, *Kau ushamera*, *Tusrmera*, *Namui nu pirɵ*), `SubcampoSemantico` (27 subcampos), `Microcampo` (43 microcampos con jerarquía recursiva `padreId` y `profundidad`), `HomeSlot` (6 slots de portada canónicos vinculados 1:1 a `C1..C6`, extensibles dinámicamente a `N`).
- **Léxico Canónico (`Sentido + Formas` + Equivalencias + Abreviaturas)**: `SentidoLexico` (acepción semántica con glosa castellana, categoría gramatical, `nombreCientifico`, diálogo/ejemplo contextual, vector `embedding`, estado editorial `borrador` | `ratificado` y borrado lógico `deletedAt`), `FormaNamtrik` (variantes ortográficas/fonéticas reconciliadas *in-place* preservando `forma_id` en medios), `SentidoUbicacion` (asignación multinivel a campo, subcampo o microcampo), `EquivalenciaBilingue` (`1.960` relaciones indexadas en Neon / `2.055` en dev local, migración `0014`) y `AbreviaturaGramatical` (`46` abreviaturas lingüísticas oficiales en migraciones `0015` y `0019`).
- **Medios Culturales, WebP, Hero y Taxonomía Visual (`Spec 017`, `Spec 018`, `Spec 021`, `Spec 023`)**: `MedioCultural` (audios, videos e imágenes culturales saneadas con `sharp` sin EXIF/GPS ni SVG, validados con `detectDangerousSignature` + cabecera MPEG Layer III de `4` bytes contra BOM UTF-16LE, allowlist cerrada de `10` MIMEs con `nosniff`/`415`, almacenamiento mediante `IStorageService` por claves POSIX en `storage/media/` con fallback de solo lectura a `uploads/media/` cuando `baseDir` es por defecto en `LocalStorageAdapter`, o en bucket privado S3/R2 vía `S3StorageAdapter` con entrega `302` en `MEDIA_DELIVERY_MODE=redirect` y escaneo diario ClamAV en CI con cuarentena forense `quarantine/`), `MedioVariante` (perfiles WebP `thumb_320`, `card_640`, `medium_1024`, `hero_1600`), `HeroSlide` (diapositivas administrables del Hero con índice único parcial `uq_hero_slides_medio_active` en migración `0017` y OCC `version`) y `TaxonomiaMedio` (portada única y galería ordenada por nodo taxonómico en migración `0016`, con proyección cruzada hacia el Hero).

> **Nota sobre tablas heredadas (Estrategia Opción B — ADR-0007):** El archivo `prisma/schema.prisma` conserva temporalmente las definiciones inactivas `PalabraModelo1`, `PalabraModelo2`, `PalabraM1Microcampo`, `PalabraM2Microcampo` y `PasswordReset` (`0` filas activas) para preservar la reproducibilidad íntegra de las migraciones históricas `0001`–`0019` antes del retiro físico programado mediante migración dedicada. Toda operación de lectura/escritura nueva debe operar sobre `SentidoLexico` + `FormaNamtrik`.

---

## Autenticación, Seguridad de Borde y Autorización (RBAC)

- **Tokens y Resiliencia (`/auth/refresh`)**: `POST /auth/login` emite un `accessToken` JWT de corta duración (`15m`, mantenido únicamente en memoria en el cliente) y establece cookies `HttpOnly`, `SameSite=Lax` (`Secure` en producción) (`misak_rt` en `/auth` y `misak_at` en `/api`) con rotación atómica CAS (`SessionRepository.rotateSession()`) y ventana idempotente `RefreshGraceStore` (`15 s`) manteniendo detección de reuso RFC 9700.
- **Protección de Fuerza Bruta, Borde y Acceso Público (`edgeProxyGuard` + `publicAccessGuard`)**: Límite estricto por clave compuesta `IP + identificador` en `/auth/login` (`5` intentos / `15m` en producción), bloqueo automático de cuenta (`lockedUntil`), `edgeProxyGuard` (verifica `X-Misak-Edge-Secret` cuando `EDGE_PROXY_SECRET` está activo y extrae `X-Misak-Client-IP`), `publicAccessGuard` (controla `PUBLIC_ACCESS_ENABLED`, retornando `503 PUBLIC_ACCESS_RESTRICTED` al cerrar el diccionario público y permitiendo vista previa editorial `X-Misak-Preview: 1` con sesión autorizada) y micro-caché RBAC de `15 s` (`rbacMicroCache`).
- **Cabeceras de Seguridad**: Todas las respuestas bajo `/auth/*` y `/api/admin/*` fuerzan `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate`.
- **6 Roles del Sistema** (`src/shared/auth/permissions.ts`):
  - `super_admin`: Control total de la plataforma, configuración técnica, gestión de `super_admin` y purga definitiva de papelera.
  - `admin`: Creación de cuentas, asignación de roles no-root, revisión de auditoría y gestión editorial (`dictionary:read/write/delete`, `users:manage`, `audit:read`, `settings:manage`, `media:read`).
  - `cultural_reviewer`: Validación, ratificación y reversión cultural individual o por lote (`taxonomy:ratify`, `taxonomy:revert`, `dictionary:read`, `media:read`).
  - `content_admin`: Registro y edición de sentidos léxicos, formas Namtrik y medios culturales (`dictionary:read/write`, `media:read/write`).
  - `media_admin`: Carga, catalogación, edición de metadatos y borrado de recursos multimedia (`media:read/write/delete`).
  - `analytics_viewer`: Consulta en solo lectura de métricas de progreso, diccionario, medios y bitácora de auditoría (`audit:read`, `dictionary:read`, `media:read`).

---

## Superficie HTTP (Endpoints)

### Sistema y Salud

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| `GET` | `/` | Público | Metadatos del servicio, versión (`0.9.1`) e índice de prefijos |
| `GET` / `HEAD` | `/health` | Público (exento de `edgeProxyGuard` y `@fastify/rate-limit`) | Liveness puro de proceso y `uptime` (sin consultar PostgreSQL) |
| `GET` | `/health/ready` | Protegido por `edgeProxyGuard` | Readiness real contra PostgreSQL (`200` / `503`) |
| `GET` | `/api/public/status` | Público (`no-store`) | Estado efectivo de `PUBLIC_ACCESS_ENABLED` e indicación editorial |

### Autenticación (`/auth`)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Público (rate-limited) | Autenticación por `username` o `email`, emisión de access token y cookie refresh |
| `POST` | `/auth/refresh` | Cookie `HttpOnly` | Renovación y rotación atómica de sesión |
| `POST` | `/auth/logout` | Cookie / Sesión | Revocación inmediata de sesión y limpieza de cookie |
| `GET` | `/auth/me` | Autenticado | Perfil del usuario actual con roles y permisos efectivos |
| `POST` | `/auth/change-password` | Autenticado | Cambio obligatorio o voluntario de contraseña |

### Diccionario Público (`/api/dictionary`) y Medios (`/api/media`)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/dictionary/home-hero` | Público | Configuración `HOME_HERO_CONFIG` y slides activos/ratificados del carrusel Hero con variantes WebP y `ETag` |
| `GET` | `/api/dictionary/home-slots` | Público | Slots semánticos activos de portada con campo vinculado (`6` slots 1:1 para `C1..C6`, extensibles a `N`) |
| `GET` | `/api/dictionary/semantic-fields` | Público | Árbol completo de campos semánticos (`?view=summary` retorna resumen ligero con portadas ratificadas, `_count.subcampos` y `_count.sentidosUbicacion`) |
| `GET` | `/api/dictionary/semantic-fields/slug/:slug` | Público | Detalle jerárquico, portadas/galerías y sentidos publicados de un campo por `slug` |
| `GET` | `/api/dictionary/semantic-fields/:id` | Público | Detalle jerárquico y portadas/galerías de un campo semántico por `id` |
| `GET` | `/api/dictionary/words/search` | Público | Buscador híbrido multinivel (`>= 1` car) sobre taxonomía (`nivel 1..4`, acotada a `page = 1`) y léxico (`nivel 5`) con RRF y clave compuesta `resultKey` (`Spec 016`) |
| `GET` | `/api/dictionary/abreviaturas` | Público | Catálogo dinámico de abreviaturas gramaticales activas |
| `GET` | `/api/dictionary/words/modelo1/:id` | Público (legado Opción B) | Lectura residual de compatibilidad previa a `Spec 012` |
| `GET` | `/api/dictionary/words/modelo2/:id` | Público (legado Opción B) | Lectura residual de compatibilidad previa a `Spec 012` |
| `GET` | `/api/media/:uuid/meta` | Público | Metadatos públicos de un recurso multimedia validado |
| `GET` | `/api/media/:uuid/stream` | Público | Streaming RFC 9110 (`?v=<perfil>`, `?h=<hash>`, `ETag`, `Last-Modified`, `HTTP 206`) solo para medios `ratificado` (`404` homogéneo en borradores) |

### Administración y Gobierno Editorial (`/api/admin/*`)

| Prefijo | Operaciones principales | Permiso / Guard requerido |
| --- | --- | --- |
| `/api/admin/dictionary/sentidos` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` (papelera), `POST /:id/ratificar`, `POST /:id/revertir` | `dictionary:read`, `dictionary:write`, `dictionary:delete`, `taxonomy:ratify`, `taxonomy:revert` |
| `/api/admin/dictionary/abreviaturas` | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id` (bloqueo `409` si está en uso en sentidos activos) | `dictionary:read`, `dictionary:write`, `dictionary:delete` |
| `/api/admin/dictionary/taxonomia` | CRUD de campos/subcampos/microcampos (OCC `version` + `409`) y `/api/admin/dictionary/taxonomia/:nivel/:id/medios*` (portada única y galería con estado `heroSlide`) | `dictionary:read`, `dictionary:write`, `dictionary:delete`, `media:write`, `taxonomy:ratify` |
| `/api/admin/home` | `hero-slides` (`GET`, `POST`, `PATCH`, `PUT /reordenar`, `POST /:id/ratificar`, `DELETE`) con `origenTaxonomia` y unicidad `409`; `slots` (`GET`, `PATCH /:id`) | `media:read/write`, `taxonomy:ratify`, `settings:manage` |
| `/api/admin/governance` | `GET /progreso`, `POST /nodos/:nivel/:id/ratificar`, `POST /nodos/:nivel/:id/ratificar-lote`, `POST /ratificar-lote/:nivel/:id` | `dictionary:read`, `taxonomy:ratify` |
| `/api/admin/papelera` | `GET /`, `POST /:nivel/:id/restaurar`, `DELETE /:nivel/:id` (`media_admin` acotado a `nivel === 'medio'`; purga definitiva con código) | `dictionary:delete` o `media:delete` (`super_admin` para purga) |
| `/api/admin/medios` | `POST /upload`, `GET /` (filtro `?origen=taxonomia\|directo`, `usos`, `taxonomiaUsos`), `GET /:id/stream` (cookie/Bearer `private, no-store`), `PATCH /:id`, `POST /:id/ratificar`, `DELETE /:id` | `media:read`, `media:write`, `media:delete`, `taxonomy:ratify` |
| `/api/admin/users` | `GET /`, `GET /suggest-username`, `POST /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `POST /:id/reset-password`, `POST /:id/unlock`, `POST/PATCH/DELETE /:id/roles` | `users:manage` (`super_admin` para asignar/revocar `super_admin`) |
| `/api/admin/audit` | `GET /` (filtros por entidad, acción, actor y paginación por cursor) | `audit:read` |
| `/api/admin/settings` | `GET/PUT/PATCH /public-only-ratified`, `GET/PUT /home-hero` (OCC `version`) | `settings:manage` |

---

## Configuración y Desarrollo Local

### 1. Variables de Entorno

Copia la plantilla oficial y ajusta las credenciales según tu entorno local (puerto `5432` nativo o `5434` con el contenedor PostgreSQL de `docker/compose.yml`):

```bash
cp apps/backend-service/.env.example apps/backend-service/.env
```

Variables principales validadas en `src/shared/config/env.ts`:

- `NODE_ENV` (`development` | `production` | `test`), `PORT` (`3000`), `HOST` (`0.0.0.0`)
- `DATABASE_URL` (cadena de conexión PostgreSQL 18), `NEON_DIRECT_DATABASE_URL` (opcional/requerida para CLIs y migraciones sobre Neon sin `-pooler.`), `LEXICON_IMPORT_TX_TIMEOUT_MS` (opcional; timeout de transacción WAN en `lexicon:import`, por defecto `600000` ms)
- `JWT_SECRET`, `JWT_REFRESH_SECRET` (mínimo 32 caracteres), `JWT_EXPIRES_IN` (`15m`), `JWT_REFRESH_EXPIRES_IN` (`7d`)
- `ARGON2_MEMORY_KIB` (`65536`), `ARGON2_TIME_COST` (`3`), `ARGON2_PARALLELISM` (`4`)
- `CORS_ORIGIN`, `RATE_LIMIT_MAX`, `RATE_LIMIT_TIMEWINDOW`, `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW`, `EDGE_PROXY_SECRET` (opcional en dev, obligatorio detrás del proxy Edge)
- `STORAGE_DRIVER` (`local` | `s3`), `MEDIA_STORAGE_DIR` (por defecto `storage/media/`), `MEDIA_DELIVERY_MODE` (`stream` | `redirect`), `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`, `MEDIA_PUBLIC_BASE_URL` (opcional)
- `ROOT_BOOTSTRAP_EMAIL`, `ROOT_BOOTSTRAP_PASSWORD` (opcionales; crean el `super_admin` inicial al arranque si la tabla `users` está vacía)
- `SEED_ADMIN_PASSWORD` (opcional para `prisma/seed.ts`, mínimo `15` caracteres)

### 2. Comandos Principales

Ejecutar desde la raíz del monorepo o filtrando el paquete `@misak/backend-service`:

```bash
# Generar cliente Prisma en src/generated/prisma
pnpm --filter @misak/backend-service prisma:generate

# Aplicar migraciones y semilla base (roles, permisos, ajustes)
pnpm --filter @misak/backend-service prisma:migrate
pnpm --filter @misak/backend-service db:seed

# Pipelines idempotentes de corpus oficial (data/taxonomy/v1 y data/lexicon/v1)
pnpm --filter @misak/backend-service taxonomy:import
pnpm --filter @misak/backend-service lexicon:consolidate
pnpm --filter @misak/backend-service lexicon:extract
pnpm --filter @misak/backend-service lexicon:import
pnpm --filter @misak/backend-service equivalencias:sync

# Servidor de desarrollo con recarga en caliente (tsx watch)
pnpm dev:backend

# Compilación de producción (dist/)
pnpm build:backend
```

---

## Testing y Calidad

```bash
# Suite unitaria completa (Vitest 4)
pnpm --filter @misak/backend-service test -- --run

# Cobertura V8 (umbral >= 80%)
pnpm --filter @misak/backend-service test:coverage

# Suite de integración real con PostgreSQL vía Testcontainers (requiere Docker activo)
pnpm --filter @misak/backend-service test:integration

# Verificación estática (Biome + TypeScript)
pnpm run ci
pnpm --filter @misak/backend-service exec tsc --noEmit
```

---

## Ejecución en Docker

El servicio cuenta con un `Dockerfile` multi-stage (`base` → `deps` → `dev` | `build` → `deploy-deps` → `migrate` | `runner`) sobre `node:24.15.0-slim`, ejecutándose como usuario sin privilegios (`nodejs:1001`) y montando el volumen persistente `media_data` para los recursos culturales.

Consulta la sección **Infraestructura Docker y Despliegue** en el [README principal del monorepo](../../README.md) para los comandos completos de desarrollo y producción.
