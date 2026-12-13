# Runbook Operativo — Despliegue Staging \$0 USD (`Wamtɵrmarɵpik`)

> **Arquitectura A (`ADR-0013` / `Spec 018`):** Cloudflare Pages (SPA + PWA + Pages Functions BFF en `https://<PUBLIC_DOMAIN>`) → Render Docker (`<BACKEND_SERVICE>` en `https://<BACKEND_ORIGIN>`) → Neon PostgreSQL 18.x + Cloudflare R2 (`<R2_MEDIA_BUCKET>`, bucket privado, 0 USD egress).
>
> **Regla de oro:** Usar `VITE_ROBOTS_POLICY=noindex` durante evaluación/staging y **nunca** almacenar secretos reales en Git.

---

## 0. Generación local de secretos seguros

Ejecuta en tu terminal local (conserva estos valores en tu gestor de contraseñas temporalmente mientras cargas Neon, Render, Cloudflare y GitHub Secrets):

```bash
export JWT_SECRET="$(openssl rand -hex 32)"
export JWT_REFRESH_SECRET="$(openssl rand -hex 32)"
export EDGE_PROXY_SECRET="$(openssl rand -hex 32)"
export BACKUP_ENCRYPTION_PASSPHRASE="$(openssl rand -hex 32)"
export ROOT_BOOTSTRAP_EMAIL="admin-staging@misak.example"
export ROOT_BOOTSTRAP_PASSWORD="$(openssl rand -base64 18)"

printf 'JWT_SECRET=%s\nJWT_REFRESH_SECRET=%s\nEDGE_PROXY_SECRET=%s\nBACKUP_ENCRYPTION_PASSPHRASE=%s\nROOT_BOOTSTRAP_PASSWORD=%s\n' \
  "$JWT_SECRET" "$JWT_REFRESH_SECRET" "$EDGE_PROXY_SECRET" "$BACKUP_ENCRYPTION_PASSPHRASE" "$ROOT_BOOTSTRAP_PASSWORD"
```

---

## 1. Base de datos: Neon Free (PostgreSQL 18)

1. Crea un proyecto nuevo en [Neon](https://console.neon.tech):
   - **PostgreSQL version:** `18`
   - **Region:** elige la misma región que usarás en Render (recomendado `US East (Ohio)` / `AWS us-east-2` o `US East (N. Virginia)` / `us-east-1`).
   - **Database name:** `misak_dictionary` (o renombra el endpoint en la cadena).
2. Copia **ambas** cadenas de conexión desde **Connection Details**:
   - **Pooled connection** (contiene `-pooler` en el hostname) → se usará en **`DATABASE_URL`** dentro de Render (`PG_POOL_MAX=8`, `PG_CONNECT_TIMEOUT_MS=15000`).
   - **Direct connection** (**sin `-pooler`**) → se usará exclusivamente para:
     1) ejecutar `prisma migrate deploy` e ingesta inicial desde tu máquina local;
     2) el secreto `NEON_DIRECT_DATABASE_URL` en `.github/workflows/backup-db.yml`.

> **¿Por qué sin `-pooler` para migraciones?** PgBouncer en modo *transaction pooling* bloquea advisory locks y sentencias DDL transaccionales de Prisma y `pg_dump` multi-objeto.

Guarda la URL directa en tu sesión local (no la guardes en archivos trackeados):

```bash
export NEON_DIRECT_DATABASE_URL="postgresql://<USER>:<PASSWORD>@<EP_HOST>.<REGION>.aws.neon.tech/misak_dictionary?sslmode=require"
```

---

## 2. Almacenamiento: Cloudflare R2 (Bucket privado)

1. En **Cloudflare Dashboard → R2 Object Storage → Create bucket**:
   - **Name:** `<R2_MEDIA_BUCKET>` (nombre privado de entorno).
   - **Location:** Automatic (o ENAM cercano a Render/Neon).
   - **Public Access / r2.dev subdomain:** **Deshabilitado** (todo acceso pasa por URLs prefirmadas `302` emitidas por el backend).

2. En **Bucket → Settings → CORS Policy → Edit CORS policy**, pega este JSON exacto (reemplaza `<PUBLIC_DOMAIN>` con tu dominio asignado):

```json
[
  {
    "AllowedOrigins": [
      "https://<PUBLIC_DOMAIN>"
    ],
    "AllowedMethods": [
      "GET",
      "HEAD"
    ],
    "AllowedHeaders": [
      "Range",
      "If-None-Match",
      "If-Range"
    ],
    "ExposeHeaders": [
      "ETag",
      "Content-Length",
      "Content-Range",
      "Accept-Ranges",
      "Content-Disposition",
      "Last-Modified"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

3. En **Bucket → Settings → Object lifecycle rules**, crea **2 reglas**:
   - **Regla 1 (`abort-incomplete-multipart`):**
     - Scope: Apply to all objects in bucket
     - Action: **Abort incomplete multipart uploads** after **`1` day**.
   - **Regla 2 (`expire-db-backups`):**
     - Scope: Prefix **`backups/db/`**
     - Action: **Delete uploaded objects** after **`30` days**.

4. En **R2 → Manage R2 API Tokens → Create API Token**, crea **dos tokens acotados**:
   - **Token A (Runtime Backend):** Permission `Object Read & Write`, Apply to specific bucket `<R2_MEDIA_BUCKET>`. Anota `Access Key ID` (`S3_ACCESS_KEY_ID`) y `Secret Access Key` (`S3_SECRET_ACCESS_KEY`).
   - **Token B (GitHub Actions Backup):** Permission `Object Read & Write`, Apply to specific bucket `<R2_MEDIA_BUCKET>`. Anota `R2_BACKUP_ACCESS_KEY_ID` y `R2_BACKUP_SECRET_ACCESS_KEY`.
   - Endpoint S3 de R2: `https://<CF_ACCOUNT_ID>.r2.cloudflarestorage.com`.

---

## 3. Inicialización y migración de Neon (antes de exponer tráfico)

Con `NEON_DIRECT_DATABASE_URL` (directa, **sin `-pooler`**) exportada en tu shell:

```bash
export DATABASE_URL="$NEON_DIRECT_DATABASE_URL"

# 1. Aplicar las 19 migraciones idempotentes (0001..0019)
pnpm --filter @misak/backend-service exec prisma migrate deploy

# 2. Seed de estructura base (roles, permisos, settings, campos iniciales)
pnpm --filter @misak/backend-service db:seed

# 3. Ingesta gobernada de taxonomía v1
pnpm --filter @misak/backend-service taxonomy:import -- --apply --approved-by "Staging Bootstrap"

# 4. Ingesta gobernada del léxico v1 (incluye C4.S6.E021 Milu kalik / Gastropoda)
pnpm --filter @misak/backend-service lexicon:import -- --apply --approved-by "Staging Bootstrap"

# 5. Sincronización de equivalencias bilingües (Spec 012)
pnpm --filter @misak/backend-service equivalencias:sync
```

> **Backfill de variantes multimedia (solo si ya existieran registros heredados sin WebP):**
> Exporta `STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE=true` y ejecuta primero en modo dry-run:
> `pnpm --filter @misak/backend-service media:backfill-variants`
> y luego con `--apply`:
> `pnpm --filter @misak/backend-service media:backfill-variants -- --apply`

---

## 4. Backend: Render Docker (Blueprint [`render.yaml`](../../../render.yaml))

1. En **Render Dashboard → Blueprints → New Blueprint Instance**:
   - Selecciona el repositorio y rama `dev` (o la rama de despliegue configurada).
   - Render detectará [`render.yaml`](../../../render.yaml) (`runtime: docker`, `plan: free`, `dockerContext: .`, `dockerfilePath: ./apps/backend-service/Dockerfile`, `healthCheckPath: /health`).
2. Carga manualmente los valores `sync: false`:
   - `DATABASE_URL`: cadena **pooled (`-pooler`)** de Neon.
   - `CORS_ORIGIN`: temporalmente `https://localhost` (se actualizará en el Paso 5 al conocer `https://<PUBLIC_DOMAIN>`).
   - `JWT_SECRET`, `JWT_REFRESH_SECRET`, `EDGE_PROXY_SECRET`: generados en el Paso 0.
   - `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`: Token A de R2 (`<R2_MEDIA_BUCKET>`).
   - `ROOT_BOOTSTRAP_EMAIL`, `ROOT_BOOTSTRAP_PASSWORD`: del Paso 0 (temporales).
3. Espera a que el primer build Docker (`node:24.15.0-slim`) pase el health check y anota el origen privado del servicio (`https://<BACKEND_ORIGIN>`). En despliegues locales Docker (`docker/compose.yml` y `docker/compose.prod.yml`), el volumen persistente `media_data` se monta en `storage/media` (con fallback de solo lectura en `LocalStorageAdapter` hacia `uploads/media` para compatibilidad con activos locales heredados).

Verificación rápida de seguridad en el origen backend:

```bash
export BACKEND_ORIGIN="https://<BACKEND_ORIGIN>"

# 1. /health debe responder 200 sin secreto (liveness puro, sin BD)
curl -i "$BACKEND_ORIGIN/health"

# 2. /health/ready directo SIN secreto debe responder 403 EDGE_PROXY_REQUIRED
curl -i "$BACKEND_ORIGIN/health/ready"

# 3. /health/ready directo CON secreto debe responder 200 { status: "ready", database: "up" }
curl -i -H "X-Misak-Edge-Secret: $EDGE_PROXY_SECRET" "$BACKEND_ORIGIN/health/ready"
```

---

## 5. Frontend + BFF Edge: Cloudflare Pages

1. En **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - **Production branch:** `dev` (o `main` tras merge).
   - **Root directory:** `apps/web-client` *(obligatorio para compilar `apps/web-client/functions/` automáticamente).*
   - **Build command:** `pnpm build`
   - **Build output directory:** `dist`
2. En **Settings → Environment variables** (Production y Preview):
   - **Plaintext build vars:**
     - `NODE_VERSION` = `24.15.0`
     - `VITE_API_URL` = `` *(vacío explícito o usar workflow fallback si la UI no admite vacío; sin `localhost`)*
     - `VITE_ROBOTS_POLICY` = `noindex`
   - **Runtime Bindings / Variables de Pages Functions:**
     - `BACKEND_ORIGIN` = `https://<BACKEND_ORIGIN>`
     - `EDGE_PROXY_SECRET` = `<mismo secreto del backend>` *(marcar como Secret / Encrypt)*
3. Al completar el primer deploy, anota la URL asignada: `https://<PUBLIC_DOMAIN>`.
4. **Cierra el triángulo CORS (paso obligatorio):**
   - En **Render** → actualiza `CORS_ORIGIN=https://<PUBLIC_DOMAIN>` (trigger deploy).
   - En **R2 CORS Policy** → confirma `AllowedOrigins: ["https://<PUBLIC_DOMAIN>"]`.

### Flujo alternativo si el builder nativo de Pages falla por Node `24.15.0`
Configura en **GitHub → Settings → Secrets and variables → Actions** los 3 secretos:
- `CLOUDFLARE_API_TOKEN` (permiso `Account: Cloudflare Pages: Edit`)
- `CLOUDFLARE_ACCOUNT_ID`
- `CF_PAGES_PROJECT_NAME`

Y ejecuta manualmente **Actions → Deploy Web Staging to Cloudflare Pages (Fallback)** (`.github/workflows/deploy-pages-staging.yml`), que compila con `.node-version` (`24.15.0`), `VITE_ROBOTS_POLICY=noindex`, `VITE_API_URL=""` y ejecuta `wrangler pages deploy dist` desde `working-directory: apps/web-client`.

---

## 6. Verificación de ingesta, bootstrap seguro y cuentas de evaluadores

1. Verifica que `C4.S6.E021` (`Gastropoda`) responde desde el borde público:

```bash
export PAGES_URL="https://<PUBLIC_DOMAIN>"
curl -sS "$PAGES_URL/api/dictionary/words/search?q=Gastropoda" | grep -E "C4\.S6\.E021|Gastropoda"
```

2. Inicia sesión en `https://<PUBLIC_DOMAIN>/admin/login` con `ROOT_BOOTSTRAP_EMAIL` y `ROOT_BOOTSTRAP_PASSWORD`:
   - El sistema exigirá rotación obligatoria de contraseña en el primer ingreso (`mustChangePassword: true`).
3. **Retira de inmediato las variables de bootstrap de Render:**
   - Elimina `ROOT_BOOTSTRAP_EMAIL` y `ROOT_BOOTSTRAP_PASSWORD` en Render Environment Variables y guarda (dispara redeploy limpio).
4. Desde `/admin/usuarios`, crea cuentas nominales individuales para evaluadores con rol `editor` o `revisor` (evitando compartir la cuenta `super_admin`).

---

## 7. Operación, monitoreo diurno y respaldos automáticos

### Monitor keep-warm operativo (`cron-job.org`, activo 24/7)
Configuración activa en `cron-job.org` (plan gratuito):
- **Título:** `Keep-warm Diccionario Misak API`
- **Endpoint:** `GET https://<BACKEND_ORIGIN>/health` *(exento de `edgeProxyGuard`; liveness puro que **no** consulta PostgreSQL ni despierta Neon Free)*
- **Frecuencia:** cada `10 minutos` (`*/10 * * * *`, zona horaria `America/Bogota`, 24/7 — único servicio en Render Free, consumo máximo `744 h/mes <= 750 h/mes`)
- **Timeout:** `30 segundos`
- **Notificaciones:** correo electrónico tras `3` fallos consecutivos, al recuperarse tras fallo y al deshabilitarse por fallos continuos
- **Expectativa:** HTTP `200` (`{ "status": "ok" }`)

### Respaldo diario cifrado en R2 ([`.github/workflows/backup-db.yml`](../../../.github/workflows/backup-db.yml))
1. Carga en **GitHub → Settings → Secrets and variables → Actions**:
   - `NEON_DIRECT_DATABASE_URL` (directa **sin `-pooler`**)
   - `BACKUP_ENCRYPTION_PASSPHRASE` (del Paso 0)
   - `R2_ENDPOINT` (`https://<CF_ACCOUNT_ID>.r2.cloudflarestorage.com`)
   - `R2_BUCKET` (`<R2_MEDIA_BUCKET>`)
   - `R2_BACKUP_ACCESS_KEY_ID` (Token B)
   - `R2_BACKUP_SECRET_ACCESS_KEY` (Token B)
2. Ejecuta **Actions → Backup PostgreSQL Staging to R2 → Run workflow** y confirma ejecución verde (`postgres:18-alpine` → `.dump.enc` + `.sha256` en `backups/db/`).

### Verificación de restauración desde respaldo cifrado

```bash
# Descargar último backup y verificar SHA-256
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
aws s3 cp "s3://<R2_BUCKET>/backups/db/<ARCHIVO>.dump.enc" ./ --endpoint-url "https://<CF_ACCOUNT_ID>.r2.cloudflarestorage.com"
aws s3 cp "s3://<R2_BUCKET>/backups/db/<ARCHIVO>.dump.enc.sha256" ./ --endpoint-url "https://<CF_ACCOUNT_ID>.r2.cloudflarestorage.com"
sha256sum -c "<ARCHIVO>.dump.enc.sha256"

# Descifrar y validar cabecera de dump personalizado PostgreSQL 18
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in "<ARCHIVO>.dump.enc" -out "<ARCHIVO>.dump"
docker run --rm -v "$PWD:/backup" postgres:18-alpine pg_restore --list "/backup/<ARCHIVO>.dump" | head -n 25
rm -f "<ARCHIVO>.dump"
```

### Espejo semanal off-site con `rclone` (medios + backups)

```bash
# Configurar remoto "r2-misak" una vez (type=s3, provider=Cloudflare, endpoint=https://<CF_ACCOUNT_ID>.r2.cloudflarestorage.com)
rclone sync r2-misak:<R2_MEDIA_BUCKET> ./backups-locales/r2-misak-staging --fast-list --transfers 8
```

### Escaneo antimalware diario de medios en R2 ([`.github/workflows/scan-media-r2.yml`](../../../.github/workflows/scan-media-r2.yml))

1. Carga en **GitHub → Settings → Secrets and variables → Actions**:
   - `R2_ENDPOINT` (`https://<CF_ACCOUNT_ID>.r2.cloudflarestorage.com`) — compartido con `backup-db.yml`.
   - `R2_BUCKET` (`<R2_MEDIA_BUCKET>`) — compartido con `backup-db.yml`.
   - `R2_ACCESS_KEY_ID` (Token C S3 con permiso `Object Read & Write` sobre `<R2_MEDIA_BUCKET>` si se usa cuarentena, o `Object Read only` en solo-escaneo).
   - `R2_SECRET_ACCESS_KEY` (secreto del Token C en GitHub Actions).
2. Verificación controlada (`0` llamadas a R2/Neon): ejecuta **Actions → Antimalware Scan Cloudflare R2 Media → Run workflow** con `mode=eicar-dry-run` y confirma la detección positiva en `GITHUB_STEP_SUMMARY`.
3. Ejecución manual sobre R2: usa `mode=scan` (y `quarantine_infected=true` para aislar amenazas en `quarantine/<TIMESTAMP>/<object_key>` + `.forensic.json` previa verificación `head-object`, excluyendo siempre `backups/db/` y `quarantine/`).
4. **Regla recomendada de ciclo de vida en R2 (`quarantine/`):** configura en Cloudflare R2 → `<R2_MEDIA_BUCKET>` → *Settings* → *Object lifecycle rules* la expiración automática de objetos con prefijo `quarantine/` a `90 días` (con retención forense suficiente tras revisión en `/admin`, sin costos acumulados indefinidos).

---

## 8. Matriz de *Smoke Test* E2E para `T-024`

| Caso | Qué verificar | Evidencia esperada |
| --- | --- | --- |
| Liveness & Edge Guard | `GET $BACKEND_ORIGIN/health` · `GET $BACKEND_ORIGIN/health/ready` (con y sin `X-Misak-Edge-Secret`) | `/health` `200`, `/health/ready` sin secreto `403 EDGE_PROXY_REQUIRED`, con secreto `200` |
| No-indexación staging | `curl -I $PAGES_URL/` y `curl $PAGES_URL/robots.txt` | `X-Robots-Tag: noindex, nofollow, noarchive` y `Disallow: /` |
| Búsqueda pública y datos | Buscar `Gastropoda` en UI y API (`C4.S6.E021`) | Resultado exacto con `nombreCientifico` y audio/medios funcionales |
| Streaming R2 (`302` / `Range` / `304`) | Abrir imagen variante, audio (seek `Range 206`) y descarga `?download=1` en Chrome y Safari/iOS | `302 Location` hacia `*.r2.cloudflarestorage.com`, `Cache-Control: private, max-age=240`, `206` y descarga con `Content-Disposition: attachment` |
| Sesión Admin y cookies | Login, `F5` en `/admin`, rotación `/auth/refresh` y logout | Doble `Set-Cookie` (`misak_rt` + `misak_at`), sesión persiste tras `F5` |
| Gobierno editorial DAM | Subir media en borrador → `GET /api/media/:uuid/stream` vs preview admin `/api/admin/medios/:id/stream` | Público `404`; Admin `302` con `Cache-Control: private, no-store` |
| Diseño responsive | Revisar vistas clave en `1440×900`, `390×844` y `844×390` | Sin desbordamientos horizontales ni regresiones visuales |
