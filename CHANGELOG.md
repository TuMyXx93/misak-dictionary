# Historial de Cambios (Changelog)

Todos los cambios notables del proyecto estan documentados en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
y el proyecto adhiere a [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.9.2](https://github.com/TuMyXx93/misak-dictionary/compare/v0.9.1...v0.9.2) (2026-12-20)


### Correcciones

* **backend:** blindar actualizaciones `PATCH` parciales contra sobrescritura silenciosa desacoplando `UpdateFormaNamtrikInputSchema` sin `.default()` y preservando `rasgosGramaticales`, `etiquetaOriginal`, `categoriaGramatical`, `variante` y `esNeologismo` existentes en `UpdateSentidoUseCase` (ampliando `huboEdicionCultural` R-010 y el snapshot de `audit_log`), desacoplando `UpdateHomeHeroConfigSchema` de defaults vía `HomeHeroConfigBaseSchema` en `SystemSettingsService`, preservando `focalX`/`focalY`/`caption` en `ManageTaxonomiaMediosUseCase` (`existingSameMedio`), permitiendo `null` explícito en `actualizarMicrocampo` (`ManageTaxonomiaUseCase`) y exigiendo `media:delete` para listar/restaurar `medio` en `PapeleraUseCase`/`adminPapeleraRoutes` (PR #74) ([1216f64](https://github.com/TuMyXx93/misak-dictionary/commit/1216f64))
* **web-client:** sincronizar `ABREVIATURAS_OFICIALES` de `41` a `46` (`loc. adv.`, `entom.`, `polit.`, `gén.`, `s.c.`) y fallback en `SentidosPage`, corregir alias erróneo `loc. adv.` vs. `loc. adv. l.`, hidratar/reenviar `rasgosGramaticales`/`etiquetaOriginal` sin forzar `'s.'`, excluir `V. 1..3`/`neol.` del selector preservando opciones *read-through* compuestas/heredadas con micro-nota UX en `SentidoEditorPage`, validar `namtrikTermino` obligatorio en Campo/Subcampo (`TaxonomiaAdminPage`), sincronizar `consentimientoComunitario || consentimientoVerificado` en `AdminMediaEditModal`, enrutar `ensureDynamicAbreviaturasLoaded` vía `fetchAbreviaturas` con reintento tras fallo y `credentials: 'include'` en llamadas JSON de `dictionaryApi` (preservando la invariante de `/stream`) + `resolveApiAssetUrl` en `posterUrl`/`streamUrl`, alinear RBAC UI ↔ Backend (`AdminAbreviaturasModal`, `TaxonomyMediaSection`, `RevisionPage`, `SentidoEditorPage`, `/admin/dashboard` y `PapeleraPage`) y completar invalidaciones de React Query en `useAdmin.ts` retirando claves fantasma (`['admin','governance']`, `['abreviaturas']`) (PR #74) ([d7c2351](https://github.com/TuMyXx93/misak-dictionary/commit/d7c2351))


### Documentacion

* **shared:** sincronizar documentos canónicos (`README.md`, `docs/CURRENT-STATE.md`, `docs/project.md`, `apps/backend-service/README.md`, `apps/web-client/README.md`) y métricas verificadas (`1.563` pruebas unitarias/API = `828` frontend en `111` suites + `735` backend en `94` suites, bundle principal `76,683` bytes / `-68.36 %` vs. baseline, `8/8` `.woff2` `Andika`, Biome `518` archivos) para `v0.9.2` manteniendo `ZERO_LEAKS_OK`

## [0.9.1](https://github.com/TuMyXx93/misak-dictionary/compare/v0.9.0...v0.9.1) (2026-12-18)


### Correcciones

* **backend:** eximir `GET`/`HEAD /health` de `@fastify/rate-limit` (`config: { rateLimit: false }` en `app.ts` + `isHealthLivenessRequest()` en `allowList` de `rateLimitPolicy.ts`) preservando límites y `edgeProxyGuard` en `/health/ready`, `/api/*` y `/auth/*` para eliminar el bucle determinista de reinicios `429`/`SIGTERM` cada ~8 min en Render, resolver dinámicamente `APP_VERSION` desde `apps/backend-service/package.json` vía `resolvePackageVersion()` en `env.ts` dentro del runner Docker (`CMD ["node", "dist/server.js"]`) y añadir tests TDD anti-regresión (`> 120` sondas consecutivas, PR #71) ([719cee4](https://github.com/TuMyXx93/misak-dictionary/commit/719cee4))


### Documentacion

* **shared:** sincronizar documentos canónicos (`README.md`, `docs/CURRENT-STATE.md`, `docs/project.md`, `apps/web-client/README.md`, `apps/backend-service/README.md`) y métricas verificadas (`1.542` pruebas unitarias/API = `815` frontend en `111` suites + `727` backend en `94` suites, Biome `518` archivos) para `v0.9.1` manteniendo `ZERO_LEAKS_OK`

## [0.9.0](https://github.com/TuMyXx93/misak-dictionary/compare/v0.8.0...v0.9.0) (2026-12-13)


### Funcionalidades

* **shared:** implementar motor dual seguro de formato inline (`**negrita**`, `_cursiva_`, `**_combinado_**`, `0` `dangerouslySetInnerHTML`, `0 B` extra en fuentes) en `<NamtrikInlineText language="namtrik" | "spanish" />` con cobertura pública completa y refinamiento de jerarquía/divisor móvil en `TermRow.tsx`, micro-barra editorial accesible en `/admin` (`CampoNamtrik` `none | italic | full` + `inlineFormatEditor.ts`), resiliencia de búsqueda PostgreSQL 18 sin migraciones SQL preservando índices GIN, extracción de runs inline `<b/>`/`<i/>` en OOXML `.xlsm` para campos futuros (`C7`+) y checklist *lean* en `@reviewer` (`Spec 022`) ([cb9c3a7](https://github.com/TuMyXx93/misak-dictionary/commit/cb9c3a7))
* **shared:** añadir escaneo antimalware asíncrono diario con ClamAV en CI sobre R2 (`.github/workflows/scan-media-r2.yml` a `$0 USD`, modo controlado `eicar-dry-run` sin literal en Git y cuarentena forense `quarantine/<TS>/` + `.forensic.json` previa verificación `head-object`), cierre del bypass UTF-16LE BOM en MP3 (`detectDangerousSignature` + validación MPEG Layer III de `4` bytes y retiro de `'svg'`/`'bin'` en `UploadMediaUseCase`), endurecimiento HTTP Edge/Backend (`nosniff`, allowlist cerrada de `10` MIMEs, bloqueo fail-closed `415 INVALID_MEDIA_CONTENT_TYPE` sin caché y `Content-Disposition` saneado), cotas anti-*ZIP bomb* en `ooxmlWorkbookReader.ts` y política de seguridad en [`SECURITY.md`](SECURITY.md) (`Spec 023`) ([5fc8bf3](https://github.com/TuMyXx93/misak-dictionary/commit/5fc8bf3))


### Documentacion

* **shared:** sincronizar documentos canónicos (`README.md`, `docs/CURRENT-STATE.md`, `docs/project.md`, `apps/web-client/README.md`, `apps/backend-service/README.md`), [`SECURITY.md`](SECURITY.md), Sección 7 de `runbook-staging.md` y métricas verificadas (`1.539` pruebas unitarias/API = `815` frontend en `111` suites + `724` backend en `94` suites, Biome `518` archivos) para `v0.9.0` manteniendo `ZERO_LEAKS_OK` ([5fc8bf3](https://github.com/TuMyXx93/misak-dictionary/commit/5fc8bf3))

## [0.8.0](https://github.com/TuMyXx93/misak-dictionary/compare/v0.7.1...v0.8.0) (2026-12-08)


### Funcionalidades

* **web-client:** adoptar tipografía **`Andika`** autoalojada WOFF2-only (`@fontsource/andika`: `8` archivos `.woff2` `latin` + `latin-ext`, `0` `.woff`, cobertura nativa de `ɵ` `U+0275` y `Ɵ` `U+019F`, retiro de `Spline Sans` y `MisakNamtrikHarmony`), promover jerarquía móvil Namtrik > Castellano y registrar [`ADR-0016`](specs/adr/0016-tipografia-andika-y-espiral-cosmovision-misak.md) (sustituyendo a `ADR-0006`) ([ead29b8](https://github.com/TuMyXx93/misak-dictionary/commit/ead29b8))
* **web-client:** implementar `<NamtrikInlineText />` (`namtrikInlineTokenizer.ts`, `0` `dangerouslySetInnerHTML`) para cursivas lexicográficas (`[ɵƟ]`, glosario puente `C1`–`C6`, `_texto_` cultural vs neutro y `Guambía` en redonda), renderizado directo `<ScientificName />` en `<i lang="la" className="italic">` y abreviaturas gramaticales públicas en cursiva real WCAG 2.2 AA ([ead29b8](https://github.com/TuMyXx93/misak-dictionary/commit/ead29b8))
* **web-client:** alinear `<title>` y regiones `aria-live` a `Wamtɵrmarɵpik – Diccionario`, suprimir `"Misak"` junto a `"Diccionario"` en el rotador del Hero y retirar puntos paginadores conservando `3` controles + anuncio accesible ([ead29b8](https://github.com/TuMyXx93/misak-dictionary/commit/ead29b8))
* **web-client:** implementar Espiral de Cosmovisión Misak mediante interpolación polar `C¹` monótona (Hermite / Fritsch-Carlson sobre `ρ(θ)` en `misakSpiralLayout.ts`, muestreo `~3.5°`, `0.0 px` de desvío nodal y moderación horizontal `rx <= 1.55 · ry`), manteniendo etiquetas Namtrik visibles en escritorio/móvil vertical e `icon-only` únicamente en *landscape* compacto ([ead29b8](https://github.com/TuMyXx93/misak-dictionary/commit/ead29b8))
* **web-client:** regenerar íntegramente el Escudo oficial del Resguardo de Guambia sin recorte (`escudo-misak.{png,webp}`, `favicon.ico`, `apple-touch-icon.png` e íconos PWA `any` / `maskable` con `18 %` de zona segura, retirando `icon.svg`) ([ead29b8](https://github.com/TuMyXx93/misak-dictionary/commit/ead29b8))


### Correcciones

* **backend:** añadir fallback de solo lectura hacia `uploads/media` en `LocalStorageAdapter` únicamente cuando `baseDir` es por defecto y alinear el montaje del volumen `media_data` hacia `storage/media` en `docker/compose.yml` y `docker/compose.prod.yml` tras `4ac46ff` ([ead29b8](https://github.com/TuMyXx93/misak-dictionary/commit/ead29b8))
* **web-client:** proteger `safeResetCurrentTime` y cancelación en carga de `AudioPlayerContext.tsx`, envolver `play()` y externalizar `aria-live` en `AudioPlayButton.tsx`, y normalizar rutas de activos/retry en `TermRow.tsx`, `CulturalResourceRegistry.tsx` y `CulturalVideoPlayer.tsx` ([ead29b8](https://github.com/TuMyXx93/misak-dictionary/commit/ead29b8))


### Documentacion

* **shared:** cerrar `Spec 021` (`status: done`), validar matriz Playwright multi-viewport (`10/10` espiral + `18/18` E2E completo) y ejecutar saneamiento documental **Zero-Leak (OWASP / arc42 §7)** en `docs/CURRENT-STATE.md`, `docs/project.md`, `runbook-staging.md` y `README.md` ([ead29b8](https://github.com/TuMyXx93/misak-dictionary/commit/ead29b8))

## [0.7.1](https://github.com/Tumi-dev/misak-dictionary/compare/v0.7.0...v0.7.1) (2026-12-06)


### Correcciones

* **shared:** migrar `CulturalMediaLightbox` a `<dialog>` nativo en *top-layer* (`showModal()` + `createPortal` en `document.body`) y contención `overscroll-behavior: contain` sin mutar `body.style.overflow`, preservando `content-visibility: auto` en `TermList` ([54c95b4](https://github.com/Tumi-dev/misak-dictionary/commit/54c95b4e848d9b2f0875233bec60507796cfe5d1))
* **shared:** implementar interruptor `PUBLIC_ACCESS_ENABLED` desde `/admin/ajustes` con vista previa editorial autenticada (`GET /api/public/status`, `503 PUBLIC_ACCESS_RESTRICTED` + `no-store` + `Retry-After: 3600`, cabeceras `private, no-store` + `X-Misak-Preview: 1`, bloqueo de caché en Edge `stream.ts`/`proxy.ts` y Workbox `cacheWillUpdate`, pantalla institucional WCAG 2.2 AA) ([54c95b4](https://github.com/Tumi-dev/misak-dictionary/commit/54c95b4e848d9b2f0875233bec60507796cfe5d1))
* **backend:** validar enteros positivos en `DictionaryController` (`:id` → `400 INVALID_ID` y `microcampoId` → `400 INVALID_QUERY`) antes de consultar Prisma ([54c95b4](https://github.com/Tumi-dev/misak-dictionary/commit/54c95b4e848d9b2f0875233bec60507796cfe5d1))
* **ci:** añadir `--approved-by` y `equivalencias:sync` en workflow E2E ([10e4227](https://github.com/Tumi-dev/misak-dictionary/commit/10e42279e2e2853e119c8c8d468659f1189e42db))


### Documentacion

* **shared:** documentar monitor *keep-warm* en `cron-job.org` (`GET /health` cada `10 min`, sin despertar Neon) en `docs/CURRENT-STATE.md` y `runbook-staging.md`, y sincronizar métricas verificadas de `v0.7.1` ([54c95b4](https://github.com/Tumi-dev/misak-dictionary/commit/54c95b4e848d9b2f0875233bec60507796cfe5d1))

## [0.7.0](https://github.com/Tumi-dev/misak-dictionary/compare/v0.6.0...v0.7.0) (2026-12-06)


### Funcionalidades

* **backend:** implementar resiliencia auth, pool PG, micro-cache RBAC y mapeo unificado `503` (Spec 020 Frente A) ([dcb9d28](https://github.com/Tumi-dev/misak-dictionary/commit/dcb9d28f0539da74459f9487a1353c12c14c6a60))
* **web-client:** añadir reintentos edge `GET`/`HEAD` (`28_000 ms`) y resiliencia no destructiva cross-tab en `/admin` ([db8489f](https://github.com/Tumi-dev/misak-dictionary/commit/db8489f0b4b21219f9aa79a8a75c81b001d77a3c))
* **shared:** entregar stream multimedia en mismo origen (`200`/`206` \$0 USD, anti-SSRF), caché `ETag`/`304` y Workbox `image`-only ([fc1a774](https://github.com/Tumi-dev/misak-dictionary/commit/fc1a774fe05da02f10ac7f49a6f5ed9528695dd9))
* **web-client:** adoptar variantes WebP `&h=`, `content-visibility: auto` y precarga adaptativa en Hero ([fcd3675](https://github.com/Tumi-dev/misak-dictionary/commit/fcd3675abb5d833ba91b3f2724533a0f3d46355f))
* **ci:** completar E2E Playwright (`Slow 3G`), auditoría WCAG 2.2 AA (`axe-core`), hardening final y cierre Spec 020 ([502d4df](https://github.com/Tumi-dev/misak-dictionary/commit/502d4dfd56238de8af1009272b4f7cfa8f29d624))


### Mantenimiento y Cierre Spec 019

* **shared:** cerrar formalmente Spec 019, reparar configuración del subagente `reviewer` y saldar deuda de Clean Architecture/accesibilidad ([6ac71b0](https://github.com/Tumi-dev/misak-dictionary/commit/6ac71b0))

## [0.6.0](https://github.com/Tumi-dev/misak-dictionary/compare/v0.5.0...v0.6.0) (2026-12-04)


### Funcionalidades

* **backend:** endurecer extractor OOXML, parser lexico, ADR-0014 y reporte linguistico ([05d7481](https://github.com/Tumi-dev/misak-dictionary/commit/05d7481125c7eb5bc2be3d9bd24046f4500ff5fa))
* **backend:** migracion 0019, importadores no destructivos, lexicon:consolidate y API dinamica ([cf5a485](https://github.com/Tumi-dev/misak-dictionary/commit/cf5a485e8043e2f5a6d03f9e426fb904b044aff9))
* **shared:** integrar campos C5-C6, 6 home-slots y lexico.yaml reconciliado Dev+Neon ([678d77c](https://github.com/Tumi-dev/misak-dictionary/commit/678d77c04f2bea54965a56dbf52e4df3c1553e78))
* **web-client:** implementar SVGs culturales C5-C6, constelacion 6 nodos y UI dinamica ([e65b7e8](https://github.com/Tumi-dev/misak-dictionary/commit/e65b7e80604b0c6288e72b0df13593f12a87f4cc))


### Correcciones

* **backend:** optimizar reconciliacion bulk y timeout WAN en lexicon:import ([74bd90d](https://github.com/Tumi-dev/misak-dictionary/commit/74bd90d0ee72d21e1979728db1fbb1536142e501))
* **ci:** exportar BACKUP_FILE en workflow backup-db ([#49](https://github.com/Tumi-dev/misak-dictionary/issues/49)) ([26f46df](https://github.com/Tumi-dev/misak-dictionary/commit/26f46df22a003abfb8b33b952090dc87561de682))


### Documentacion

* **shared:** sincronizar documentacion canonica, trazabilidad Spec 019 y metricas v0.6.0 ([09c1b26](https://github.com/Tumi-dev/misak-dictionary/commit/09c1b263e0d2d077765730c17c4887e9af9fc57b))

## [0.5.0](https://github.com/Tumi-dev/misak-dictionary/compare/v0.5.0-alpha.0...v0.5.0) (2026-12-04)


### Funcionalidades

* **admin:** implementar catalogo de medios, modal de carga y pestana en sentido editor (Spec 007 PR C) ([99c84fd](https://github.com/Tumi-dev/misak-dictionary/commit/99c84fd9a62bf8e5cd2438c803c868f22e59f463))
* **backend:** implementar ecosistema dam bidireccional, streaming rfc 9110 y cuotas por dominio ([6598caf](https://github.com/Tumi-dev/misak-dictionary/commit/6598caf6f252209603f9b60faa5952dcfcda27e4))
* **backend:** implementar modelo MedioCultural, StorageService, streaming Range 206 y RBAC ([774c703](https://github.com/Tumi-dev/misak-dictionary/commit/774c7034acef071912a75b1b3b9d9dd8ca685959))
* **backend:** migración 0011 medios culturales, video 100mb y hooks husky ([30b5589](https://github.com/Tumi-dev/misak-dictionary/commit/30b55897f1be6e7ac037a155e94eb9bfd5e42076))
* **backend:** normalizar gestion de usuarios, desbloqueo y ajustes del panel ([0d49a4d](https://github.com/Tumi-dev/misak-dictionary/commit/0d49a4df6bac76c20e7374c4010f463085307c4c))
* **backend:** soporte multimedia para video 100mb, magic bytes y streaming 206 ([23b9e5c](https://github.com/Tumi-dev/misak-dictionary/commit/23b9e5cebaf74752cbc0877cdfd601de7319c077))
* **shared:** colapso boton global campos semanticos y ranking vectorizado misak ([3c17f01](https://github.com/Tumi-dev/misak-dictionary/commit/3c17f01dff7511afd93991741c3642c4c9ad4688))
* **shared:** completar Fase 0 de endurecimiento, tests y migracion 0018 ([54206e6](https://github.com/Tumi-dev/misak-dictionary/commit/54206e66e16e3a46e493b84684b76a09059bdaa8))
* **shared:** gobierno de usuarios, credenciales y persistencia de sesion ([c3ea380](https://github.com/Tumi-dev/misak-dictionary/commit/c3ea380aa29aee708e6212de202034a7e1546150))
* **shared:** implementar proxy Pages Functions, edgeProxyGuard y resiliencia cold-start ([a2cdf89](https://github.com/Tumi-dev/misak-dictionary/commit/a2cdf89a4a2753a6854c41fe0a8608ac2523cabc))
* **shared:** implementar spec 012 v0.2.0 de busqueda multinivel semaforizada y gobierno admin ([401e98a](https://github.com/Tumi-dev/misak-dictionary/commit/401e98afb45c39081dcfb4b998373c625a527996))
* **shared:** integrar 41 abreviaturas oficiales PDF, modal CRUD admin y ajustes UI ([852c7de](https://github.com/Tumi-dev/misak-dictionary/commit/852c7deb29002f6e7fe2ac2f6b49920c3e90da32))
* **shared:** integrar Cloudflare R2, entrega 302 y exclusion SW ([68183fc](https://github.com/Tumi-dev/misak-dictionary/commit/68183fca02c665022df4271d05d5ba19666d861d))
* **shared:** matriz de equivalencias bilingue y busqueda hibrida RRF (Spec 012) ([750435b](https://github.com/Tumi-dev/misak-dictionary/commit/750435bba8cabda0bc9d4eb19c1b3d082e710462))
* **shared:** rediseno de botones home, header condicional y buscador bilingue vectorizado ([9de9cff](https://github.com/Tumi-dev/misak-dictionary/commit/9de9cff795f7f92eb31b539b1471d5bdaedd7073))
* **spec-017:** gestion visual administrable Hero multi-imagen, taxonomia y DAM ([#45](https://github.com/TuMyXx93/misak-dictionary/issues/45)) ([4ac46ff](https://github.com/Tumi-dev/misak-dictionary/commit/4ac46ff66543127fbf5eb480b1d3e3514f3afce9))
* **web-client:** armonizacion tipografica de grafema ɵ y marca Wamtɵrmarɵpik ([#36](https://github.com/TuMyXx93/misak-dictionary/issues/36)) ([032c719](https://github.com/Tumi-dev/misak-dictionary/commit/032c719536670df6e3624d3c77f74b76f183af48))
* **web-client:** close spec 012 v0.3.0 with deep linking, fab persistence and 41 abbreviations ([8598e60](https://github.com/Tumi-dev/misak-dictionary/commit/8598e6077b124091f8a7ee603a32747740b61b98))
* **web-client:** container queries en termrow y registro multimedia extensible ([6112172](https://github.com/Tumi-dev/misak-dictionary/commit/61121722ea309b003172848b620993bd249a5a81))
* **web-client:** escalado fluido de svgs C1-C4 y arquitectura responsiva 3-zonas en hero ([1720f21](https://github.com/Tumi-dev/misak-dictionary/commit/1720f211c652a0c207bd73990025da41324e1585))
* **web-client:** implementar reproductor de audio, lightbox cultural y cache PWA (Spec 007 PR B) ([474ed5f](https://github.com/Tumi-dev/misak-dictionary/commit/474ed5fb55a055cb122f106a980b18036128f617))
* **web-client:** integrar dam bidireccional, audio movil resiliente, lightbox y sidebar adaptativo ([94ed1ed](https://github.com/Tumi-dev/misak-dictionary/commit/94ed1ed7f1bbda9856a2eb4ecc52703c112a1717))
* **web-client:** portal público mobile-first con azul piurek y nuevo header ([d2196a5](https://github.com/Tumi-dev/misak-dictionary/commit/d2196a5fc81c165e0ade9e61bd26a3daccdc9d67))
* **web-client:** rediseño admin, temas light/dark y usuarios normalizados ([8596f3c](https://github.com/Tumi-dev/misak-dictionary/commit/8596f3c18706478e28057c449bfc2e7986e94603))
* **web-client:** tarjetas flip 3D y lectura asistida en símbolos Misak (Spec 009) ([23e0786](https://github.com/Tumi-dev/misak-dictionary/commit/23e0786b5ce7f7fab5883c43634338b24f5be12e)), closes [#E52D6](https://github.com/TuMyXx93/misak-dictionary/issues/E52D6)
* **web-client:** tokens cuatricolor misak, emblemas svg y modo claro/oscuro ([6717ae8](https://github.com/Tumi-dev/misak-dictionary/commit/6717ae816cd7039cb767fa2e5504300caa9a21a4))
* **web-client:** unificar jerarquía tipográfica, rol cromático y escala fluida (Spec 010) ([f1de25e](https://github.com/Tumi-dev/misak-dictionary/commit/f1de25ea591826f46c7907bb15d10afda0dd838d))


### Correcciones

* **backend:** alinear rutas de gobierno editorial y papelera ([638d381](https://github.com/Tumi-dev/misak-dictionary/commit/638d38176c7c5be4be2630111d69adaed444b38f))
* **backend:** corregir relacion sentidosUbicacion y login dual ([a5f8b5a](https://github.com/Tumi-dev/misak-dictionary/commit/a5f8b5a46fb27948552d3bf11c5f4411ffbb6f11))
* **backend:** endurecer streaming RFC 9110, pool PG, rollback de medios y contratos admin ([17f4227](https://github.com/Tumi-dev/misak-dictionary/commit/17f42279f092ce4fdfbf153e2ac645ec143b4585))
* **backend:** fijar importFileExtension js en Prisma y paridad Docker ([e636fb4](https://github.com/Tumi-dev/misak-dictionary/commit/e636fb4c37a436d9b205a0d8b7f9f4a08c4d50c7))
* **backend:** pasar --ignore-scripts y --store-dir en deploy-deps del Dockerfile ([6d57995](https://github.com/Tumi-dev/misak-dictionary/commit/6d57995042ccd9a6889fd4f0e56118ae4ce81aeb))
* **backend:** resolver tipos estrictos para exactOptionalPropertyTypes en medios y roles admin ([0afdd47](https://github.com/Tumi-dev/misak-dictionary/commit/0afdd47772138d5c6fc971f7206c0489ce15d4ce))
* **backend:** restaurar helper requireAdmin para compatibilidad de suite unitaria ([8da64c0](https://github.com/Tumi-dev/misak-dictionary/commit/8da64c048c5ede848b7a8687ffe42f506e40822a))
* **shared:** endurecer políticas RBAC, redirección post-login y concurrencia editorial ([5004a2c](https://github.com/Tumi-dev/misak-dictionary/commit/5004a2c6e3a5633f7f6572568e98ac99c312094c))
* **shared:** integrar Spec 015 v0.1.1 y Spec 016 (scroll determinista, buscador, GPU y landscape) ([#44](https://github.com/TuMyXx93/misak-dictionary/issues/44)) ([771e1b2](https://github.com/Tumi-dev/misak-dictionary/commit/771e1b2644023f34cb9f36bd3346272e7a67d5e4))
* **shared:** navegacion header /campos y optimizacion busqueda bilingue (Spec 009) ([3d50844](https://github.com/Tumi-dev/misak-dictionary/commit/3d50844a03f509118a0dc19ab919b32ae6bcc052))
* **web-client:** alinear contratos de auditoria, debounce, accesibilidad WCAG 2.2 y proxy nginx ([c982347](https://github.com/Tumi-dev/misak-dictionary/commit/c9823472bf4fe0abbfd2925576002eea92d06998))
* **web-client:** configurar proxy de desarrollo y alineacion de papelera ([b767c5b](https://github.com/Tumi-dev/misak-dictionary/commit/b767c5bfca8d35824c84a253bdf673d4c91cf8b9))
* **web-client:** normalize dev proxy origin header and configure Vite 8 Rolldown chunking ([9870046](https://github.com/Tumi-dev/misak-dictionary/commit/987004694c548dce5f2232364bda42521f115689))
* **web-client:** tipar error en mockListQueryState de AdminMediaPage.test.tsx ([e0b2568](https://github.com/Tumi-dev/misak-dictionary/commit/e0b25689e69e6bc2884fe9a110970383c0cca8cd))


### Refactorizaciones

* **backend:** eliminar casts any en auditoria y middlewares y dinamizar version de app ([88b1677](https://github.com/Tumi-dev/misak-dictionary/commit/88b1677eacf628dd39631e1eb81c3bc4dce164a0))
* **backend:** purge dead code, un-export internals and enforce strict typing ([d3b8c02](https://github.com/Tumi-dev/misak-dictionary/commit/d3b8c025b5b15eca14be9bfa951cf7c50f12d50f))
* **web-client:** delete orphan barrels, add getErrorMessage and clean warnings ([7c80974](https://github.com/Tumi-dev/misak-dictionary/commit/7c809741858146ee000090b225dff2a88651cbe2))
* **web-client:** limpiar codigo muerto, consolidar helpers y silenciar warnings de test ([e0ad21f](https://github.com/Tumi-dev/misak-dictionary/commit/e0ad21f60ba1239e4735ce33863a8bb46baac719))


### Documentacion

* **release:** archive specs 011 and 012, update tech-stack and align canonical docs ([ee230e9](https://github.com/Tumi-dev/misak-dictionary/commit/ee230e97778e4799273ec6e030faf41ba7c1116b))
* **shared:** align canonical docs and metrics with spec 012 v0.3.0 ([2fcb40a](https://github.com/Tumi-dev/misak-dictionary/commit/2fcb40a11ad1b38c6f590fee1f9ee8e4a7735bda))
* **shared:** cerrar Spec 018 (T-024..T-025) y alinear documentacion canonica para v0.5.0 ([2d36bc3](https://github.com/Tumi-dev/misak-dictionary/commit/2d36bc3b73dff9de86ab2069c4bf8fa8ff93f24e))
* **shared:** registrar ADR-0010 y sincronizar metricas canonicas del monorepo ([e7aae7c](https://github.com/Tumi-dev/misak-dictionary/commit/e7aae7c9e5ef9daf5de59c37971ec1e616f7a1a6))
* **shared:** registrar spec 014 completa y notas de trazabilidad en specs 006, 007 y 008 ([69ea7fd](https://github.com/Tumi-dev/misak-dictionary/commit/69ea7fd49f91a30d971587e0f743701904e35af2))
* **shared:** sincronizar estado actual, conteos de pruebas y referencia adr-0009 ([ca3e133](https://github.com/Tumi-dev/misak-dictionary/commit/ca3e1339003695eff173a6e86d94100394f8cd73))
* **shared:** sincronizar metricas y consolidacion de specs 009 y 010 ([87fd7b9](https://github.com/Tumi-dev/misak-dictionary/commit/87fd7b99b2230413b41410acba3ffe23e03fef3b))
* **specs:** aprobar spec 007, plan técnico, ADR-0005 y tareas de medios escalonados ([4cba2bf](https://github.com/Tumi-dev/misak-dictionary/commit/4cba2bffeac5c74eb438e448395ea90c40f3f541))


### Testing

* **backend:** standardize mocks and eliminate warnings in test suites ([d20ddc5](https://github.com/Tumi-dev/misak-dictionary/commit/d20ddc568e17bae82ee0c458f8c667480d56569c))
* **shared:** completar cobertura unitaria web/backend y calibrar exclusiones CI ([5661a5a](https://github.com/Tumi-dev/misak-dictionary/commit/5661a5af5d56279f075147083bd4fa5715ddf8c6))
* **web-client:** completar cobertura de ramas en modales admin y abreviaturas (>70%) ([6001333](https://github.com/Tumi-dev/misak-dictionary/commit/6001333c546483a8c2044e82fe955401258d113c))
* **web-client:** expandir cobertura de branches y hooks de medios (Spec 007 PR C) ([f0d9b91](https://github.com/Tumi-dev/misak-dictionary/commit/f0d9b91a668a27b65c1ae2cddff640f80856c328))
* **web-client:** pruebas unitarias para useAdmin, media y resolucion de cobertura en CI ([f11f475](https://github.com/Tumi-dev/misak-dictionary/commit/f11f4750e02c3b3606729746442e459a3fc681b7))
* **web-client:** type mock returns, fix assertions and clean test warnings ([efefccd](https://github.com/Tumi-dev/misak-dictionary/commit/efefccd4280c9f4ec273fbf1bb482c7ded3bd444))

## [0.5.0-alpha.0](https://github.com/Tumi-dev/misak-dictionary/compare/v0.4.0-alpha.0...v0.5.0-alpha.0) (2026-10-17)


### Funcionalidades

* **agents:** add /specify /plan /tasks SDD workflow commands ([aa03b13](https://github.com/Tumi-dev/misak-dictionary/commit/aa03b138c17e43cba1d404e2bd67db438be41428))
* **backend:** auth cookie mode, GET /auth/me, and change-password flow ([d581b86](https://github.com/Tumi-dev/misak-dictionary/commit/d581b86af2c231af81a9500a0c743c9b44beba18))
* **backend:** implement admin governance routes for node, batch ratification and progress (T-025) ([67f5a08](https://github.com/Tumi-dev/misak-dictionary/commit/67f5a08daee5bfcae8931c72829319d557444cc1))
* **backend:** implement admin sentido CRUD and review routes (T-024) ([a6d3f27](https://github.com/Tumi-dev/misak-dictionary/commit/a6d3f2716c16597bd227a7d6afc463ab7ca56441))
* **backend:** implement editorial governance use cases (A3) ([82d3e65](https://github.com/Tumi-dev/misak-dictionary/commit/82d3e6545e0e4968800d63f4df85e023920c1b94))
* **backend:** implement routes for purge, users, audit and settings (T-026) ([0a6358f](https://github.com/Tumi-dev/misak-dictionary/commit/0a6358ffb7e9d870926447b30b2c23aee99e7c34))
* **backend:** implement spec 002 auth RBAC (argon2id, rotation, audit) ([3fa0f87](https://github.com/Tumi-dev/misak-dictionary/commit/3fa0f87ae72bf8e36c3e8f2c0e707bca2555c7f5))
* **backend:** implement spec 004 taxonomy v1 governance and tree schema ([0022488](https://github.com/Tumi-dev/misak-dictionary/commit/0022488de5023540a565575cc15879a071d25c72))
* **backend:** permissions, requireAnyPermission middleware, and transactional audit ([c42119f](https://github.com/Tumi-dev/misak-dictionary/commit/c42119fd2b3a16a0c5004dac552f96931ac737d3))
* **backend:** register @fastify/cookie and configure X-Client header in app ([6175bc6](https://github.com/Tumi-dev/misak-dictionary/commit/6175bc658fa015ab8c021e8bc47ee6a53d4269fe))
* **backend:** register new admin plugins and no-store Cache-Control header (T-027) ([e6e63c8](https://github.com/Tumi-dev/misak-dictionary/commit/e6e63c88e90bacbc6c99d6f05ad08c700f7c7d3d))
* **backend:** schema and migration 0009 for editorial governance ([6e322b1](https://github.com/Tumi-dev/misak-dictionary/commit/6e322b1c31d94953988fa97b18b588cb1accbbf5))
* **lexicon:** expose sense review status and dual mode filtering (R-026) ([9f1a510](https://github.com/Tumi-dev/misak-dictionary/commit/9f1a510c70100f2d6d9e6c361f45ccb0ad5b177a))
* **lexicon:** implement sentido and formas model with xlsm ingestion and multilevel ui ([67b281f](https://github.com/Tumi-dev/misak-dictionary/commit/67b281f4a2130623734ac42372c1cd9a4fff93e0))
* **web-client:** add floating semantic field buttons on hero ([ae2e343](https://github.com/Tumi-dev/misak-dictionary/commit/ae2e3439891215b2665f57999b81ee59e790d583))
* **web-client:** add router, data layer and 4 new pages for Phase 2 ([eb35105](https://github.com/Tumi-dev/misak-dictionary/commit/eb35105e9f8755f6e95c3700072d815d4a90df86))
* **web-client:** connect home slots to API and align taxonomy v1 navigation ([ae9738d](https://github.com/Tumi-dev/misak-dictionary/commit/ae9738d290497213c5f1591db5fa15a9615c164f))
* **web-client:** extract FieldHero and FieldLayout components for semantic fields pages ([26a87ef](https://github.com/Tumi-dev/misak-dictionary/commit/26a87ef84e42ae1d92f6f63e34a0afc2294fff6f))
* **web-client:** extract semantic field card and list components ([871ebe7](https://github.com/Tumi-dev/misak-dictionary/commit/871ebe73eb688b9ef139486af11c93458efb4ded))
* **web-client:** implementar panel administrativo y gobierno editorial ([7edb998](https://github.com/Tumi-dev/misak-dictionary/commit/7edb99826102cb57aef896045b16ecf3c2963c33))
* **web-client:** polish SubfieldPage and MicrofieldPage ([a1526d6](https://github.com/Tumi-dev/misak-dictionary/commit/a1526d61bfa288e9a660ffabea0aa8e179b52e26))
* **web-client:** ratify 7 Misak semantic fields with icon-only hover-expand reveal ([5d2eaee](https://github.com/Tumi-dev/misak-dictionary/commit/5d2eaee0515a038b611f7d237e664ca2e5e87611))
* **web-client:** recursive microfield subniveles and deep slug navigation ([5f82597](https://github.com/Tumi-dev/misak-dictionary/commit/5f82597abaa656ef63e1cfdf7082abe0980f7af2))
* **web-client:** responsive mobile-first overhaul of landing and semantic fields ([fe622f4](https://github.com/Tumi-dev/misak-dictionary/commit/fe622f461662b254564548613d3916ba4726c28c))
* **web-client:** spec 003 vertical integration - pages on live API, seed and search ([b9bdccc](https://github.com/Tumi-dev/misak-dictionary/commit/b9bdccce8e29c56a425d62c2405e08702e869947))


### Correcciones

* **types:** align optional query properties with exactOptionalPropertyTypes ([04b0284](https://github.com/Tumi-dev/misak-dictionary/commit/04b0284b0005102153ea67288c0b75940b86bec3))
* **web-client:** align iconKey with shortDescription coherence ([31ef967](https://github.com/Tumi-dev/misak-dictionary/commit/31ef967b7762732df4265dffbc69f38b3a1ef0e9))
* **web-client:** campos index variants as const for animation generator type ([3f686f0](https://github.com/Tumi-dev/misak-dictionary/commit/3f686f0f8439ac366f38be2f11a60673cbc0be34))
* **web-client:** correct ApiMicrofield subniveles property in SubfieldPage test ([2f7fce9](https://github.com/Tumi-dev/misak-dictionary/commit/2f7fce96238dc785f91846e185db7e9c6d5e383f))
* **web-client:** correct Framer Motion animate/transition prop handling in SemanticFieldButton ([e6d6842](https://github.com/Tumi-dev/misak-dictionary/commit/e6d68429ade9196edb015963672207f94bc3b90a))
* **web-client:** update SemanticFieldsLayer tests for name change Ya ([104b556](https://github.com/Tumi-dev/misak-dictionary/commit/104b556ff971cffdb4855c2cdf436c82778dd38b))


### Refactorizaciones

* **agents:** slim router context and align reviewer/devops policies ([d52470e](https://github.com/Tumi-dev/misak-dictionary/commit/d52470e853d0bb93516ad1276305693bb9cf891f))


### Documentacion

* **adr:** add ADR-0004 admin session token security and editorial governance ([b5775d9](https://github.com/Tumi-dev/misak-dictionary/commit/b5775d9854c26e2d765352e0222fbd5df5c1f9c9))
* **agents:** add spec 002 auth-rbac (EARS + Gherkin) ([a83be6e](https://github.com/Tumi-dev/misak-dictionary/commit/a83be6ee7687db0f629eea0e0ef598462af813d1))
* **agents:** add specs 003 (vertical integration) and 004 (content schema design) ([2c3839c](https://github.com/Tumi-dev/misak-dictionary/commit/2c3839ce6365924548d98c942a6ba701ff65f607))
* **agents:** approve spec 004 content schema design with plan and tasks ([a256ac5](https://github.com/Tumi-dev/misak-dictionary/commit/a256ac5861290705e663a8941e160343e7853304))
* **agents:** archive feature 001 (campos responsivos) ([c68fcc4](https://github.com/Tumi-dev/misak-dictionary/commit/c68fcc43eb6f946e85bfb82c22caa28b2a681a7c)), closes [#14](https://github.com/TuMyXx93/misak-dictionary/issues/14)
* **agents:** bootstrap SDD foundation (constitution, steering, feature 001) ([dea0672](https://github.com/Tumi-dev/misak-dictionary/commit/dea06726fe8cb18667e04ee0ef50b206c4e69ee5))
* **agents:** optimize AGENTS.md per enterprise best practices ([c9b1452](https://github.com/Tumi-dev/misak-dictionary/commit/c9b1452d32cff507fc9b0ea449b32bc86ac51d93))
* **agents:** spec 002 auth-rbac plan, tasks and approval ([23f33c6](https://github.com/Tumi-dev/misak-dictionary/commit/23f33c6b23771f7e2ec8931d2739e45bc7fbb5c6))
* **metrics:** sincronizar metricas y estado para release v0.5.0-alpha.0 ([b04908a](https://github.com/Tumi-dev/misak-dictionary/commit/b04908a337035ae79843cc52cf9e1286d5c89fad))
* **ops:** add super_admin runbook and security secrets scanner test (T-029) ([8cc81a8](https://github.com/Tumi-dev/misak-dictionary/commit/8cc81a889083f2ff20b5b849a591f0d1313d81a1))
* **release:** add docs-gate, merge-gate and sync canonical docs for v0.4.0-alpha.0 ([5e72f7b](https://github.com/Tumi-dev/misak-dictionary/commit/5e72f7b543720e0af4e269e9ffe40a4d1957ede9))
* **spec-006:** archivar Spec 006 tras integracion completa de PR [#26](https://github.com/TuMyXx93/misak-dictionary/issues/26) ([6b2fb10](https://github.com/Tumi-dev/misak-dictionary/commit/6b2fb10a8f3702ceef2bb66be8db02ec145c5ddb))
* **spec-006:** update tasks.md progress for A0, A1, and A2 ([ff770ce](https://github.com/Tumi-dev/misak-dictionary/commit/ff770cee0ef579f2fda5e19b2ab52b339e061143))
* **specs:** add atomic tasks and finalize technical plan for spec 006 ([6d0ea3e](https://github.com/Tumi-dev/misak-dictionary/commit/6d0ea3e96dbf831d83a490a6a819c750212c3a4b))
* **specs:** add draft spec 006 panel admin y gobierno editorial ([11d5d39](https://github.com/Tumi-dev/misak-dictionary/commit/11d5d39c4be85c3cf82301a06aebbc29a1022409))
* **specs:** add technical plan for spec 006 and fix R-015 ([c8f0d82](https://github.com/Tumi-dev/misak-dictionary/commit/c8f0d828e9fa62253043b96c5e2b104b19019e51))
* **specs:** approve spec 006 with team decisions D-1..D-8 ([93c884e](https://github.com/Tumi-dev/misak-dictionary/commit/93c884e6c0e883dc43ab2620db0de03e4dd1dc59))
* **tasks:** mark PR A complete with T-030 verification ([7414535](https://github.com/Tumi-dev/misak-dictionary/commit/74145358a7e8a9ee8cd53c08963086648074d636))
* **tasks:** mark PR B complete with T-034 verification ([a4b7451](https://github.com/Tumi-dev/misak-dictionary/commit/a4b7451746dfe02f633efba7f64630744882f0aa))
* **tasks:** mark T-024 through T-029 as done ([3ac7f9b](https://github.com/Tumi-dev/misak-dictionary/commit/3ac7f9b4a3b5c9722cfc716492e6e6b7bc9247a6))


### Testing

* **backend:** add PostgreSQL integration suite for editorial governance (T-028) ([0c44d51](https://github.com/Tumi-dev/misak-dictionary/commit/0c44d51369e9558a12e3de6295396722d2de9cd6))
* **web-client:** add coverage tests for CampoPage, SubfieldPage, MicrofieldPage, router ([57fb021](https://github.com/Tumi-dev/misak-dictionary/commit/57fb02180ac2b8bcdfa91dce86e4b8b0c09b770f))
* **web-client:** add tests for CamposIndex semantic fields index page ([17eea89](https://github.com/Tumi-dev/misak-dictionary/commit/17eea89577b740a6864f63cdd27d0ecf0c9891a3))
* **web-client:** add tests for semantic field card components ([85d8b52](https://github.com/Tumi-dev/misak-dictionary/commit/85d8b523993191b03437157ae0247f952bd931a5))
* **web-client:** align tests with fluid typography and dvh layout ([54e3d53](https://github.com/Tumi-dev/misak-dictionary/commit/54e3d53cec68c0c9cdf6b381878daec21f7ffe48))
* **web-client:** aumentar cobertura de useAdmin y adminHttp para umbrales de CI ([98fe6ec](https://github.com/Tumi-dev/misak-dictionary/commit/98fe6ec72cf7d7e780e091f5f8810c045dede596))

## [0.4.0-alpha.0](https://github.com/Tumi-dev/misak-dictionary/compare/v0.3.0-alpha...v0.4.0-alpha.0) (2026-03-06)


### ⚠ BREAKING CHANGES

* ESLint and Prettier are no longer used. Use biome commands instead.

### Funcionalidades

* migrate from ESLint 9 + Prettier 3 to Biome v2 ([fdc5452](https://github.com/Tumi-dev/misak-dictionary/commit/fdc5452fbf9f67b7efe810f9ccb60b2aa7680501))


### Correcciones

* **backend:** add missing properties to mock objects in LoginUseCase tests ([4bcd6dc](https://github.com/Tumi-dev/misak-dictionary/commit/4bcd6dc252ac44ca648bc971ff90785748ebaf16))
* **backend:** revert dot notation for index signatures and fix parseFloat type errors ([b277364](https://github.com/Tumi-dev/misak-dictionary/commit/b277364338a81935f98a82e2342e5b9799d2096f))


### Documentacion

* update AGENTS.md for Biome v2 migration ([4ca1191](https://github.com/Tumi-dev/misak-dictionary/commit/4ca11913ed46cbb68323dd5e09891779d947ca4d))


### Testing

* **backend:** add comprehensive test suite achieving 80% coverage threshold ([9d8aaa9](https://github.com/Tumi-dev/misak-dictionary/commit/9d8aaa9f59d587edf50855dfb62f1448a4dc8329))

## [0.3.0-alpha] - 2025-10-20

### 🚀 Week 3-4: Backend Core Complete

Completación exitosa de los 4 sprints del backend, implementando el sistema completo de autenticación, API pública del diccionario y API administrativa.

#### Sprint 1: Backend Foundation (✅ 100%)

- **Fastify Server** - Framework de alto rendimiento configurado
- **Prisma ORM** - Schema completo (admin + diccionario) con PostgreSQL
- **Clean Architecture** - Estructura domain/application/infrastructure/presentation
- **Configuración de Seguridad** - Helmet, CORS, Rate Limiting
- **Variables de Entorno** - Validación con Zod
- **Health Check** - Endpoints de monitoreo

#### Sprint 2: Auth System (✅ 100%)

- **JWT Authentication** - Access tokens (15min) + Refresh tokens (7 días)
- **Auth Endpoints** - `/auth/login`, `/auth/refresh`, `/auth/logout`
- **Password Hashing** - Bcrypt con 10 rounds
- **RBAC** - 5 roles (super_admin, content_admin, media_admin, cultural_reviewer, analytics_viewer)
- **Session Management** - Gestión de sesiones en base de datos
- **Middleware** - Autenticación y autorización por roles
- **Database Seed** - Usuario admin inicial (admin@misak-dictionary.com / Admin123!)
- **56 Tests Implementados** - Coverage completo de Services, Use Cases y Controllers

#### Sprint 3: Dictionary API Público (✅ 100%)

- **12 Endpoints Públicos** - Sin autenticación requerida
- **Búsqueda Full-text** - Por término en Namtrik o Español
- **Filtros por Idioma** - namtrik/espanol
- **Jerarquía Semántica** - Campo Semántico → Subcampo → Microcampo
- **Paginación** - skip/take para listas grandes
- **Sorting** - Ordenamiento por diferentes campos

#### Sprint 4: Admin API Protegido (✅ 100%)

- **12 Endpoints CRUD** - Protegidos con JWT + Role authorization
- **CRUD Palabras** - Create, Update, Delete para Modelo 1 y Modelo 2
- **CRUD Estructura Semántica** - Campos, Subcampos y Microcampos
- **Soft Delete** - Campo deletedAt para eliminación lógica
- **Validación Duplicados** - Prevenir términos repetidos
- **DTOs con Zod** - Validación de entrada en todos los endpoints

### ✨ Testing & Quality

#### Tests Implementados (56 total)

- **PasswordService** - 7 tests (hash, compare)
- **TokenService** - 15 tests (JWT generation, verification)
- **LoginUseCase** - 7 tests (login flows, validations)
- **RefreshTokenUseCase** - 8 tests (token refresh scenarios)
- **LogoutUseCase** - 5 tests (logout and session cleanup)
- **AuthController** - 14 tests (HTTP endpoint integration)

#### Refactorizaciones

- **Dependency Injection** - AuthController refactorizado para testabilidad
- **Error Handling** - Manejo de ZodError para respuestas 400
- **Vitest Configuration** - Setup completo con coverage thresholds

### 🔌 API Endpoints

#### Autenticación (3 endpoints)

```
POST   /auth/login     - Login con username/password
POST   /auth/refresh   - Renovar access token
POST   /auth/logout    - Cerrar sesión
```

#### Dictionary API - Público (12 endpoints)

```
GET    /api/dictionary/words                             - Listar palabras
GET    /api/dictionary/words/:id                         - Obtener palabra
GET    /api/dictionary/words/search                      - Búsqueda
GET    /api/dictionary/semantic-fields                   - Listar campos
GET    /api/dictionary/semantic-fields/:id               - Campo + subcampos
GET    /api/dictionary/semantic-fields/:id/subcampos     - Subcampos
GET    /api/dictionary/subcampos/:id                     - Subcampo + microcampos
GET    /api/dictionary/subcampos/:id/microcampos         - Microcampos
GET    /api/dictionary/microcampos/:id                   - Microcampo + palabras
GET    /api/dictionary/microcampos/:id/words             - Palabras de microcampo
```

#### Admin API - Protegido (12 endpoints)

```
POST   /api/admin/dictionary/words/modelo1               - Crear palabra
PUT    /api/admin/dictionary/words/modelo1/:id           - Actualizar palabra
DELETE /api/admin/dictionary/words/modelo1/:id           - Eliminar palabra
POST   /api/admin/dictionary/semantic-fields             - Crear campo
PUT    /api/admin/dictionary/semantic-fields/:id         - Actualizar campo
DELETE /api/admin/dictionary/semantic-fields/:id         - Eliminar campo
POST   /api/admin/dictionary/semantic-fields/:id/subcampos  - Crear subcampo
PUT    /api/admin/dictionary/subcampos/:id               - Actualizar subcampo
DELETE /api/admin/dictionary/subcampos/:id               - Eliminar subcampo
POST   /api/admin/dictionary/subcampos/:id/microcampos   - Crear microcampo
PUT    /api/admin/dictionary/microcampos/:id             - Actualizar microcampo
DELETE /api/admin/dictionary/microcampos/:id             - Eliminar microcampo
```

### 📊 Estadísticas Week 3-4

- **4 Sprints completados** (Backend Foundation, Auth, Dictionary API, Admin API)
- **27 endpoints implementados** (3 auth + 12 públicos + 12 admin)
- **56 tests pasando** (100% success rate)
- **Clean Architecture** - Completamente implementada
- **0 deuda técnica** - Tests integrados desde el inicio

### 🔒 Seguridad

- JWT con secrets separados (access + refresh)
- Bcrypt para hashing de passwords (10 rounds)
- Rate limiting configurado (100 req/15min)
- Input validation con Zod en todos los endpoints
- RBAC con 5 roles y middleware de autorización
- Session management con expiración automática
- CORS configurado para orígenes permitidos

### 📦 Dependencias Añadidas

- `fastify@^5.1.0` - HTTP framework
- `@prisma/client@^6.6.0` - ORM
- `@fastify/jwt@^9.0.1` - JWT authentication
- `@fastify/helmet@^12.0.1` - Security headers
- `@fastify/cors@^10.0.1` - CORS support
- `@fastify/rate-limit@^10.1.1` - Rate limiting
- `bcryptjs@^2.4.3` - Password hashing
- `zod@^3.24.1` - Schema validation
- `vitest@^3.2.4` - Testing framework

### 📝 Documentación Actualizada

- `apps/backend-service/README.md` - Documentación completa del backend
- `README.md` (raíz) - Roadmap Week 3-4 marcado como completado
- `CHANGELOG.md` - Este archivo

### 🎯 Próximos Pasos (Week 5+)

- ElasticSearch para búsqueda semántica avanzada
- Upload de multimedia (Cloudinary/S3)
- Bulk import de palabras
- WebSockets para notificaciones en tiempo real
- Logging avanzado (Winston/Pino)
- Metrics y monitoring (Prometheus)

---

## [0.2.0-alpha] - 2025-10-11

### 🚀 Funcionalidades Principales Añadidas

#### CI/CD & Automation (Sprint 1)

- **GitHub Actions Workflows** - Testing, linting y validación de build automatizados
- **Codecov Integration** - Reportes de coverage automatizados con quality gates
- **Pre-commit Hooks** - Automatización de ESLint y Prettier con Husky + lint-staged
- **Quality Gates** - Validaciones automáticas aseguran calidad de código en cada commit

#### Optimizaciones de Performance (Sprint 2)

- **Code Splitting** - React.lazy y Suspense para división de código por ruta
- **Lazy Loading** - Imágenes y componentes cargan bajo demanda
- **PWA Support** - Progressive Web App completa con service worker y funcionalidad offline
- **Bundle Analyzer** - Visualización de composición del bundle con rollup-plugin-visualizer
- **Responsive Images** - Soporte WebP con fallback y optimización srcset

#### Mejoras UX (Sprint 3)

- **Error Boundaries** - Manejo robusto de errores con fallback UI amigable
- **Skeleton Loaders** - Estados de carga profesionales con 3 variantes y animaciones
- **Página 404** - Página Not Found personalizada con navegación y animaciones
- **Auditoría de Accesibilidad** - Conformidad WCAG 2.1 AA alcanzada (98.78% coverage)

#### Quality & Testing (Sprint 4)

- **Test Coverage** - Incrementado de 70% a 98.78% (+53 tests, 177 total)
- **Lighthouse Ready** - Optimizado para scores >95 en todas las categorías
- **Fundamentos SEO** - Meta tags, HTML semántico y crawlability listos
- **Documentación** - Reportes exhaustivos y guías para todas las funcionalidades

### ✨ Componentes Nuevos

#### Componentes UI

- `LoadingScreen` - Pantalla de carga profesional con animaciones
- `Skeleton` - Skeleton loader reutilizable (variantes rectangular, circular, text)
- `ErrorBoundary` - React error boundary con fallback UI
- `ErrorFallback` - Componente de visualización de errores amigable para el usuario

#### Páginas

- `NotFound` - Página 404 personalizada con animaciones Framer Motion

### 🔧 Mejoras

#### Build & Performance

- Tamaño de bundle optimizado: 66.37 KB gzipped (reducido desde ~350 KB)
- Tiempo de build: ~5s para builds de producción
- Service worker precachea 22 assets (775.96 KiB)
- Code splitting reduce carga inicial en ~80%

#### Testing

- **177 tests** distribuidos en 16 archivos (incremento desde 112)
- **98.78% coverage** (statements, lines)
- **95.08% branch coverage**
- **91.66% function coverage**
- Todos los tests pasan en ~13 segundos

#### Accesibilidad (Accessibility)

- Conformidad WCAG 2.1 AA completa
- Ratios de contraste de color exceden estándares AAA (8.2:1+)
- Soporte completo para navegación por teclado
- ARIA labels en todos los elementos interactivos
- Compatible con screen readers

#### Developer Experience

- ESLint: 0 errores, 0 warnings
- TypeScript: 0 errores
- Prettier: 100% formateado
- Pre-commit hooks previenen commits defectuosos
- Documentación exhaustiva

### 📦 Dependencias

#### Añadidas

- `vite-plugin-pwa@^0.21.1` - Soporte PWA
- `workbox-window@^7.3.0` - Gestión de service worker
- `rollup-plugin-visualizer@^5.12.0` - Análisis de bundle

#### Actualizadas

- Todas las dependencias actualizadas con parches de seguridad

### 📝 Documentación

#### Nueva Documentación

- `CURRENT-STATE.md` - Fuente única de verdad para el estado del proyecto
- `ACCESSIBILITY-AUDIT-SPRINT3.md` - Reporte completo de auditoría de accesibilidad
- `COVERAGE-REPORT-SPRINT4.md` - Análisis de test coverage
- `LIGHTHOUSE-SEO-READINESS-SPRINT4.md` - Readiness de performance y SEO
- `WEEK2-SPRINT2-SUMMARY.md` - Resumen de completado Sprint 2
- `WEEK2-SPRINT3-SUMMARY.md` - Resumen de completado Sprint 3
- `CHANGELOG.md` - Este archivo

#### Documentación Actualizada

- `README.md` - Actualizado con nuevos comandos y funcionalidades
- `project.md` - Documentación del proyecto actualizada
- Todos los reportes archivados y organizados

### 🐛 Correcciones de Bugs

- Corregido test de funcionalidad de reset de ErrorBoundary
- Corregido comportamiento de lazy loading de imágenes
- Mejorado timing de registro de service worker
- Corregida compatibilidad de TypeScript del bundle analyzer con Vite 7

### 🔒 Seguridad

- Sin dependencias vulnerables
- Listo para HTTPS en producción
- CSP (Content Security Policy) preparado
- Best practices de seguridad de service worker implementadas

### ⚡ Métricas de Performance

#### Core Web Vitals (Estimadas)

- First Contentful Paint: ~0.8s (target <1.8s) ✅
- Largest Contentful Paint: ~1.2s (target <2.5s) ✅
- Cumulative Layout Shift: ~0.01 (target <0.1) ✅
- Time to Interactive: ~2.0s (target <3.8s) ✅
- Total Blocking Time: ~100ms (target <200ms) ✅

#### Lighthouse Scores (Estimados)

- Performance: 95-98/100
- Accessibility: 98-100/100
- Best Practices: 95-98/100
- SEO: 95-98/100
- PWA: 90-95/100

### 📊 Estadísticas

#### Logros Week 2

- **4 Sprints completados** (CI/CD, Performance, UX, Quality)
- **15 tareas completadas** en todos los sprints
- **+65 tests añadidos** (112 → 177)
- **+28.78% incremento en coverage** (70% → 98.78%)
- **~36 horas de desarrollo enfocado**
- **50+ commits** con documentación exhaustiva

#### Comparativa Week 1 vs Week 2

| Métrica       | Week 1 | Week 2 | Cambio     |
| ------------- | ------ | ------ | ---------- |
| Tests         | 112    | 177    | +65 (+58%) |
| Coverage      | 70%    | 98.78% | +28.78%    |
| Test Files    | 11     | 16     | +5         |
| Componentes   | 13     | 17     | +4         |
| Páginas       | 1      | 2      | +1         |
| Build Time    | 3.84s  | 5.04s  | +1.2s      |
| Bundle (gzip) | ~334KB | 66KB   | -80%       |

### 🎯 Roadmap para v0.3.0

#### Funcionalidades Planificadas

- Backend API con integración Supabase
- Datos reales del diccionario y funcionalidad de búsqueda
- Autenticación de usuarios
- Favoritos y marcadores
- Pronunciaciones de audio
- Más pares de idiomas

#### Deuda Técnica

- Testing E2E con Playwright (opcional)
- Auditoría Lighthouse real en versión desplegada
- Iconos PWA de producción (PNG optimizados)
- Configuración CDN para assets
- Integración de analytics

### 💡 Cambios que Rompen Compatibilidad (Breaking Changes)

Ninguno - Esta es una versión alpha sin cambios que rompan compatibilidad con v0.1.0.

### 📦 Guía de Migración

No se requiere migración - Esta es la primera versión alpha con estas funcionalidades.

---

## [0.1.0] - 2025-10-01

### Lanzamiento Inicial (Initial Release)

#### Funcionalidades

- React 19.1.1 + TypeScript 5.9.2 + Vite 7.1.7
- Estilos con TailwindCSS 4.1.13
- Animaciones con Framer Motion 12.23.19
- 5 secciones principales: Hero, Video, Info, Gallery, Credits
- 13 componentes reutilizables
- Diseño responsivo
- Configuración básica de testing (112 tests)
- Configuración ESLint + Prettier

---

## Formato de Versiones

- **Major** (X.0.0): Cambios que rompen compatibilidad, rediseños mayores
- **Minor** (0.X.0): Nuevas funcionalidades, cambios sin romper compatibilidad
- **Patch** (0.0.X): Correcciones de bugs, mejoras menores
- **Alpha/Beta/RC**: Versiones pre-lanzamiento para testing

---

**Nota**: Este changelog sigue semantic versioning y documenta todos los cambios significativos. Para historial detallado de commits, consulta el Git log.

**Repositorio**: https://github.com/TuMyXx93/misak-dictionary.git  
**Licencia**: ISC  
**Mantenedor**: TuMyXx93 / Equipo Diccionario Misak
