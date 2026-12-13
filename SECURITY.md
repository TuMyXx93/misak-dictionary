# Política de Seguridad — Diccionario Misak (`Wamtɵrmarɵpik`)

Este documento describe de forma verificable las capas defensivas implementadas en el repositorio, el alcance exacto del escaneo antimalware en la nube privada y el canal para reportar vulnerabilidades.

---

## Arquitectura de Defensa en Profundidad (7 Capas Activas)

1. **Perímetro, RBAC y Rate Limiting:**
   - Autenticación JWT con cookies `HttpOnly` + rotación de *refresh tokens*, control de acceso basado en `6` roles editoriales y limitación de tasa en rutas públicas, de autenticación y `/admin`.
   - Guardia de borde `edgeProxyGuard` (`X-Misak-Edge-Secret`) en modo estricto para staging/producción entre Cloudflare Pages Functions y el backend Fastify.
2. **Límites Estrictos de Carga Útil y Descompresión:**
   - Límites máximos por formato en subidas multimedia (`MedioCultural.ts`): **`10 MiB`** en audio e imagen (`MAX_SIZE_AUDIO_BYTES`, `MAX_SIZE_IMAGEN_BYTES`), **`25 MiB`** en documentos (`MAX_SIZE_DOCUMENTO_BYTES`) y hasta **`100 MiB`** configurable vía `MAX_VIDEO_UPLOAD_MB` en video (`25 MiB` en staging), junto a validación multipart estricta.
   - Lector OOXML puro (`ooxmlWorkbookReader.ts`) para `.xlsm`/`.xlsx`: solo lee entradas `.xml`/`.rels` (ignorando `xl/vbaProject.bin` y binarios/macros) con cotas anti-*ZIP bomb* (`maxTotalEntries: 5000`, `maxXmlEntries: 2000`, `maxEntryUncompressedBytes: 25 MiB`, `maxTotalUncompressedBytes: 64 MiB`, `maxCompressionRatio: 100` desde `1 MiB` y `inflateRawSync(..., { maxOutputLength })`), verificación de offsets/firma local y bloqueo de *path traversal* (`../`, `\`, `\0`).
3. **Validación Binaria (*Magic Bytes*) y Bloqueo de Firmas Peligrosas:**
   - Antes de clasificar el archivo (`magic-byte-validator.ts`), se rechazan explícitamente firmas ejecutables, archivos empaquetados/documentos activos y marcado web: `MZ` (`4D 5A`), `\x7fELF`, Mach-O (`FE ED FA CE`/`CF`, `CE FA ED FE`, `CA FE BA BE`), `PK\x03\x04`, `#!`, `%PDF-`, BOM UTF-16 (`FF FE` / `FE FF`), `<!doctype`, `<html`, `<script`, `<?php` y `<svg`.
   - Validación de cabecera MPEG **Layer III** de `4` bytes en MP3 crudos para impedir *bypasses* con payloads UTF-16LE BOM (`0xFF 0xFE`).
   - Normalización de `declaredMimetype` (eliminando parámetros como `; charset=...`) y fallo cerrado `400` en `UploadMediaUseCase` (sin extensiones `svg` ni respaldo `'bin'`, y saneado de `originalFilename`).
4. **Re-codificación y Desarme de Imágenes (*CDR*) con `sharp`:**
   - Todas las imágenes subidas pasan por re-codificación destructiva hacia `WebP` (removiendo metadatos EXIF/ICC/XMP y neutralizando cualquier *polyglot* oculto en cabeceras o bloques posteriores).
5. **Cuarentena Editorial Previa a Ratificación:**
   - Todo recurso multimedia recién subido nace con estado editorial `borrador` dentro del bucket privado de Cloudflare R2 y retorna **`HTTP 404`** en el endpoint público `/api/media/:uuid/stream` hasta su aprobación explícita (`ratificado`) en `/admin`.
6. **Frontera HTTP Fail-Closed (`nosniff`, Allowlist Cerrada de `10` MIMEs y Saneado):**
   - Lista blanca cerrada de `10` tipos MIME multimedia (`audio/mpeg`, `audio/ogg`, `audio/wav`, `audio/webm`, `image/webp`, `image/jpeg`, `image/png`, `video/mp4`, `video/webm`, `video/ogg`).
   - El proxy Edge (`apps/web-client/functions/api/media/[uuid]/stream.ts`) emite `X-Content-Type-Options: nosniff` en todas las respuestas (incluidos errores JSON `proxy.ts` y *pass-through*) y bloquea con **`HTTP 415 INVALID_MEDIA_CONTENT_TYPE`** (sin cachear en Edge) cualquier respuesta `200`/`206` de R2 fuera de la lista blanca.
   - En backend (`sendMediaStream.ts`, `mediaRoutes.ts`, `adminMediaRoutes.ts`), se bloquea con `415` la redirección prefirmada de MIMEs fuera de lista, se aplica degradación segura (`application/octet-stream`, `attachment`, `Content-Security-Policy: default-src 'none'; sandbox`, `private, no-store`) ante anomalías en proxy directo, y se sanea `Content-Disposition` (controles, `/`, `\`, `;`, `"`, máximo `180` caracteres).
7. **Escaneo Antimalware Asíncrono en GitHub Actions con ClamAV (`$0 USD`):**
   - El workflow [`.github/workflows/scan-media-r2.yml`](.github/workflows/scan-media-r2.yml) se ejecuta diariamente (`07:00 UTC`) y bajo demanda (`workflow_dispatch`) con permisos mínimos `contents: read`.
   - Sincroniza únicamente el prefijo acotado `media/` del bucket privado R2 hacia almacenamiento efímero del runner (excluyendo `backups/db/` y `quarantine/`) y analiza con `clamscan`.
   - **Alcance honesto:** el escaneo con ClamAV opera de forma **asíncrona por lotes en CI** (y no de forma síncrona dentro del contenedor backend de 512 MB RAM), complementando en diferido la validación binaria síncrona (capas 2–6).

---

## Procedimiento de Cuarentena Forense en R2 (`quarantine/`)

- Cuando `.github/workflows/scan-media-r2.yml` se ejecuta con `mode: scan` y `quarantine_infected: true` ante una detección positiva:
  1. Copia el objeto comprometido hacia `quarantine/<UTC_TIMESTAMP>/<object_key>`.
  2. Sube el manifiesto `<object_key>.forensic.json` (`keyOriginal`, `keyQuarantine`, `sha256`, `sizeBytes`, `signature`, `detectedAtUtc`, `runId`, `runAttempt`).
  3. Verifica ambos objetos en destino mediante `aws s3api head-object` antes de ejecutar `aws s3 rm` sobre la ruta activa en `media/`.
  4. No escribe ni modifica registros en PostgreSQL/Neon; el workflow falla (`::error::`) para alertar al equipo editorial y gestionar el retiro o rechazo definitivo desde `/admin`.
- **Prueba controlada (`eicar-dry-run`):** el workflow soporta `mode: eicar-dry-run`, que ensambla en runtime el archivo estándar de prueba EICAR (`68` bytes, sin almacenar la cadena cruda en Git) y verifica `clamscan` exit `1` sin conectarse a R2 ni a Neon.
- **Rotación ante incidentes reales:** si se detecta un objeto malicioso o sospecha de compromiso de credenciales R2, revocar inmediatamente el token S3 comprometido en Cloudflare R2, rotar `R2_ACCESS_KEY_ID`/`R2_SECRET_ACCESS_KEY` y auditar la auditoría editorial en `/admin`.

---

## Reporte Responsable de Vulnerabilidades

Si detectas una vulnerabilidad de seguridad, **no abras un issue público** ni incluyas credenciales, URLs firmadas ni datos sensibles en comentarios públicos.

1. Utiliza **GitHub Security Advisories** en la pestaña **Security → Advisories → Report a vulnerability** de este repositorio.
2. Incluye pasos mínimos de reproducción, componente afectado y el impacto observado.
3. Evita pruebas destructivas o contra instancias/buckets de terceros.
