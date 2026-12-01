# Estado Actual del Proyecto — Diccionario Misak

**Última Actualización**: 2026-11-30  
**Versión**: `v0.5.0-alpha.0`  
**Rama Base de Integración**: `dev` / `main` (`Spec 001` – `Spec 015` consolidadas; enmienda `Spec 015 v0.1.1` + `Spec 016` implementadas en `fix/015-navegacion-publica-scroll-determinista`)  
**Estado Operativo**: Plataforma funcional de extremo a extremo (Exploración Pública + Buscador Global Híbrido Multinivel con Deep Linking Anti-CLS + Catálogo Dinámico de Abreviaturas + Panel Editorial RBAC Endurecido con Máquina de Estados Editorial y Fuente Única de Rutas `ADMIN_ROUTE_POLICIES`)

---

## Resumen Ejecutivo

**Wamtɵrmarɵpik — Diccionario Misak** es la plataforma digital bilingüe (`Namtrik – Castellano`) del pueblo Misak. El sistema integra una aplicación web progresiva (**PWA**) de alto rendimiento visual y cultural con un servicio **API Clean Architecture** sobre **Fastify 5**, **Prisma 7** y **PostgreSQL 18**.

### Hitos Consolidados (`Spec 001` – `Spec 016`)

1. **Gobernanza SDD y Ecosistema Multi-Agente (`Spec 001`, `ADR-0001`, `ADR-0002`)**: Constitución del proyecto, contratos EARS + Gherkin, sincronización determinista `.opencode/` → `.agents/` y gates de calidad (`/version-gate`, `/docs-gate`, `/merge-gate`).
2. **Seguridad, Autenticación y RBAC (`Spec 002`, `Spec 008`, `ADR-0004`)**: Hashing primario **Argon2id** (`@node-rs/argon2`) con migración transparente de hashes heredados, `accessToken` JWT en memoria (`15m`), `refreshToken` opaco en cookie `HttpOnly` (`7d`) con rotación *single-flight*, bloqueo ante intentos fallidos, flujo forzoso de cambio de clave temporal y 6 roles con permisos granulares.
3. **Taxonomía Semántica Recursiva v1 (`Spec 003`, `Spec 004`)**: Árbol declarativo e idempotente de `65` nodos (`4` campos semánticos ratificados: *Ya*, *Ya tul*, *Tra tul* y *Kau ushamera*; `18` subcampos y `43` microcampos con soporte recursivo) más `7` Home Slots de portada (`4` activos vinculados a `C1..C4` y `3` proyectados).
4. **Modelo Léxico Canónico `Sentido + Formas` (`Spec 005`, `ADR-0003`)**: Persistencia e ingesta gobernada de `1.351` sentidos léxicos activos y `1.451` formas en lengua Namtrik con ubicación taxonómica multinivel.
5. **Panel Administrativo y Gobierno Editorial (`Spec 006`, `ADR-0004`)**: Gestión CRUD de sentidos y formas, ratificación y reversión cultural individual o en lote, papelera con restauración y purga protegida por código, expediente de usuarios, bitácora de auditoría inmutable, modo Claro/Oscuro WCAG 2.2 AA y aislamiento total en el chunk diferido `admin`.
6. **Medios Culturales Escalonados (`Spec 007`, `ADR-0005`)**: Validación de firmas binarias (`MagicByteValidator`), almacenamiento local en subdirectorios opacos UUIDv4, streaming parcial `HTTP 206`, reproductor de pronunciación accesible de instancia única (`AudioPlayerContext`), *lightbox* cultural WAI-ARIA y caché offline Workbox.
7. **Experiencia Pública, Búsqueda Vectorizada y Tipografía Namtrik (`Spec 009`, `Spec 010`, `ADR-0006`)**: Portada *scrollytelling* con `HeroSection` de 3 zonas y constelación 2D sin colisiones, header condicional inteligente con navegación unificada a `/campos`, tarjetas interactivas de símbolos Misak con giro 3D y lectura progresiva accesible, buscador bilingüe vectorizado multi-nivel con ranking cultural Misak (soporte de monografemas `ú`/`u`, parametrización regex POSIX ERE y transparencia semántica con extractos contextuales), y tipografía compuesta con `@font-face` (`Spline Sans` + `Noto Sans`) para renderizado armónico del grafema `ɵ` (`U+0275`).
8. **Saneamiento Integral de Deuda Técnica y Alineación Documental (`Spec 011`, `ADR-0007`)**: Eliminación de código legado (`PalabraModelo1` admin, componentes huérfanos, prototipos HTML estáticos heredados y esqueletos vacíos), alineación de Docker/Nginx para producción en mismo origen, regeneración binaria de iconos PWA con la paleta oficial Misak y actualización integral de la documentación canónica.
9. **Matriz de Equivalencias Bilingüe, Búsqueda Híbrida Multinivel, Deep Linking y Gobierno Integral (`Spec 012 v0.3.0`, `ADR-0008`)**:
   - **Búsqueda Multinivel Semaforizada (`>= 1` car) y Deep Linking Anti-CLS**: Indexa y jerarquiza simultáneamente tanto nodos del árbol taxonómico (`Campo`, `Subcampo`, `Microcampo`, `Subnivel` recursivo) como términos léxicos y nombres científicos taxonómicos (`Gastropoda` ↔ *Milu kalik*). Navegación con anclaje profundo determinista (`#term-{id}` y `#subnivel-{slug}`) estabilizado con `MutationObserver` + `ResizeObserver` (`useDeepLinkAnchor`) y resaltado accesible post-scroll.
   - **Buscador Global Público `<dialog>` y Suite "Keyboard Geek"**: Acceso rápido en una sola acción (`⌘K` / `Ctrl+K` / `/`), modal nativo `<dialog>` (`showModal()`, `closedby="any"`) con auto-enfoque síncrono (`flushSync`) en móvil y adaptable en tiempo real a `window.visualViewport`, auto-scroll determinista acotado al `listbox` (`container.scrollTop`), comandos avanzados (`Ctrl+N/P`, `PageUp/Down`, `Ctrl+Home/End`, `Ctrl+Enter`, `Alt+O`, `Ctrl+U`), guardia IME y gatillo arrastrable flotante (`DraggableSearchTrigger`) con persistencia canónica de coordenadas (`FabAnchor` + proyección proporcional en `resize`/`orientationchange` y guardia `POST_MODAL_KEYBOARD_GUARD_MS`).
   - **Catálogo Dinámico de Abreviaturas Gramaticales**: Tabla `abreviaturas_gramaticales` (migración `0015`), 41 abreviaturas normalizadas del documento lingüístico oficial (`Abreviaturas.pdf`), API CRUD con protección 409 Conflict ante uso activo, componente `AbbreviationBadge` responsivo (portal `position: fixed` en modo interactivo y `<abbr>` estático HTML5 válido dentro de `<Link role="option">`) y modal in-situ en el panel editorial.
   - **Normalización Fonética Armónica y Filtros Admin**: Búsqueda en panel administrativo insensible a tildes y diacríticos (`corazon` ↔ `corazón`, `malo` ↔ `malɵ`), filtros de categoría gramatical y presencia de nombre científico.
   - **Reconstrucción de SentidoEditorPage**: Soporte integral de múltiples formas (`formas[]`), variantes (`V. 1..3`), sección especializada de Taxonomía Biológica (`nombreCientifico`), contexto cultural y estructuras dialógicas.
   - **Módulo de Gestión Taxonómica (`/admin/taxonomia`)**: Árbol jerárquico interactivo con bloqueo estricto de borrado (`HTTP 409 Conflict`) si existen nodos dependientes o términos asociados, garantizando la preservación patrimonial.
10. **Endurecimiento de RBAC, Enrutamiento de Sesión y Máquina de Estados Editorial (`Spec 013`, `ADR-0009`)**:
    - **Propagación de Versión Real y Códigos de Conflicto Tipados (`409`)**: `RevisionPage` y `useAdmin` propagan `sentido.version` real en ratificación y reversión individual o por lote (`snapshot`), y el backend diferencia `VERSION_CONFLICT`, `SELF_RATIFICATION_FORBIDDEN`, `ALREADY_RATIFIED`, `INVALID_EDITORIAL_STATE` y `BATCH_RATIFICATION_CONFLICT` en `AppError.code`.
    - **Fuente Única de Verdad RBAC (`ADMIN_ROUTE_POLICIES`) y Saneamiento Post-Login**: Unifica router guards, sidebar de `AdminLayout`, `canAccessAdminPath` y `firstAllowedRoute`, eliminando redirecciones a rutas heredadas no autorizadas (`location.state.from`) y condiciones de carrera al cerrar sesión.
    - **Alineación de Permisos y Estado de Cuenta Activa**: `DELETE` de sentidos y `/api/admin/papelera` exigen `dictionary:delete`; `/revertir` exige `taxonomy:revert`; `/api/admin/settings` y `/admin/ajustes` usan `settings:manage` (habilitando a `admin` y `super_admin`); `/admin/dashboard` usa `dictionary:read`; `adminMediaRoutes` resuelve `user.userId` con alias `/ratify` y `PATCH /:id`; y `requirePasswordChanged` bloquea en tiempo real cuentas suspendidas (`isActive: false` → `403 AUTH_ACCOUNT_SUSPENDED`).
11. **Ecosistema Bidireccional de Medios Culturales, Streaming Móvil RFC 9110 y Layout Responsivo (`Spec 014`, `ADR-0010`)**: Vinculación bidireccional DAM ↔ `SentidoEditorPage` sin duplicar binarios (`PATCH /api/admin/medios/:id`, `AdminMediaEditModal`, `AdminMediaLinkExistingModal`, rollback de huérfanos y sanitización SVG/CSP), streaming autenticado con cookie `misak_at` y cumplimiento RFC 9110 (`HEAD`, sufijo `bytes=-N`, `ETag`/`If-None-Match` `304`/`If-Range`, `proxy_buffering off` y `416 Content-Range: bytes */total`), aislamiento de cuotas (`stream`/`admin`/`public`/`global`, pool acotado `PrismaPg` y caché compartida `SystemSettingsService`), resiliencia de `AudioPlayerContext` en navegadores móviles + `CulturalVideoPlayer` (`preload="none"` y relación de aspecto dinámica) + caché Workbox sólo `status 200`, visor `CulturalMediaLightbox` sin recortes (`fit="contain"`, `92dvh`), regiones de tabla operables por teclado, filtros admin con `useDebounce`, `<dialog>` nativo sin atributos/listeners redundantes y sidebar administrativo con scroll independiente en `<nav>` y desbloqueo `inert` vía `matchMedia` (`R-015`).
12. **Navegación Pública Fluida, Header GPU y Restauración Determinista de Scroll (`Spec 015` `v0.1.1`, `ADR-0011`)**: Adopción de desplazamiento único sobre el documento raíz sin `scroll-snap` ni scroller anidado (`MainLayout`, portada `HeroSection` en `min-h-svh` y capítulos `scroll-mt-16`), `RootLayout` con `<ScrollRestoration />` de React Router 7 + `HydrateFallback` y rutas `route.lazy`, shell público persistente (`PublicLayout` + `PublicShellContext` con `HomeHeader` aislado y live region fuera de `<main>`), scroll-spy multi-observador desacoplado de altura de sección (`Hero`, franja central `-38% 0px -54% 0px` y `#home-end-sentinel`) con bloqueo hasta `scrollend` y `navigate(..., { replace: true, preventScrollReset: true })`, `PublicHeader` con `inert` al ocultarse, píldora activa FLIP (`layoutId`) sin CLS horizontal y tap targets `>= 48px`, recuperación de foco programático en `<h1>` (`tabIndex={-1}`) tras carga asíncrona (`useRouteFocus`) suprimiendo el anillo UA en clic/redirección mediante `focus:outline-none focus-visible:outline-none` y regla `#main-content h1[tabindex='-1']:focus`, outlines magenta `#E52D6D` en `:focus-visible` para tarjetas `SubfieldCard`/`MicrofieldCard`, carga LCP prioritaria vía `LazyImage priority`, fachada ligera `youtube-nocookie.com` en `VideoSection` y deriva CSS compositor-only pausada fuera de viewport.
13. **Endurecimiento del Buscador Global, Reducción de GPU y Modo Landscape (`Spec 016`)**: Clave compuesta determinista `resultKey` (`${tipoResultado}:${id}`) en `PalabraRepository.ts` con consulta taxonómica restringida a `page === 1`, más deduplicación por `getSearchResultKey` en `dictionaryApi.ts` y `SearchBox.tsx` eliminando colisiones de `key` en React; mitigación de consumo sostenido de GPU suprimiendo `backdrop-filter` apilados y `animate-pulse`, pausando animaciones de fondo y SVGs al abrir `<dialog>` (`body:has(dialog.misak-search-dialog[open])`), desactivando `<motion.div layout>` y `animated` en `CamposIndex.tsx`, extrayendo `StaticAbbreviationPill` + `MutationObserver` singleton en `AbbreviationBadge.tsx`, memoizando `SearchResultItem` y difiriendo escritura en `localStorage` durante arrastre en `DraggableSearchTrigger.tsx`; ergonomía móvil/landscape (`--vvh` mínimo `160px`, media queries por altura `500px`/`300px` con `safe-area-inset-*`, hints por `@media (hover: hover) and (pointer: fine)`, tarjetas verticales anti-aplastamiento y tap targets `>= 44px`/`48px`), `keepPreviousData` + `.trim()` en `useSearchTerms` y guardia IME en `Escape` sobre `GlobalSearchContext.tsx`.

---

## Métricas Técnicas Verificadas

### Suite de Pruebas Automatizadas (Vitest 4.1)

| Paquete | Suites | Tests | Estado |
| --- | --- | --- | --- |
| `apps/web-client` | `91` archivos | `672` tests | `100% PASS` |
| `apps/backend-service` (unitarios) | `64` archivos | `501` tests | `100% PASS` |
| **Total Unitario Monorepo** | **`155` archivos** | **`1.173` tests** | **`100% PASS`** |
| `apps/backend-service` (integración) | Suite `integration` | PostgreSQL 18 real (`searchRankingMisak`: `13` tests PASS contra DB viva en puerto 5434) | `100% PASS` |

### Corpus y Base de Datos

| Indicador | Valor |
| --- | --- |
| Motor de Base de Datos | PostgreSQL `18.6` (`pgvector/pgvector:pg18`) + Prisma `7.4.2` (`@prisma/adapter-pg`) |
| Extensiones Activas | `citext`, `pg_trgm`, `unaccent`, `btree_gin`, `btree_gist`, `uuid-ossp`, `vector`, `pg_stat_statements` |
| Taxonomía Persistida (`v1`) | `4` campos · `18` subcampos · `43` microcampos (`65` nodos) · `7` Home Slots (`4` activos) |
| Léxico Persistido (`v1`) | `1.351` sentidos léxicos activos · `1.451` formas Namtrik |
| Matriz de Equivalencias (`v1`) | `1.633` equivalencias bilingües indexadas (`glosa_directa`, `sub_acepcion`, `nucleo_nominal`, `raiz_morfologica`) |
| Catálogo de Abreviaturas | `41` abreviaturas gramaticales ratificadas (`data/lexicon/v1/abreviaturas.yaml`, migración `0015`) |

### Calidad Estática, Build y PWA

- **Runtime**: Node.js `24.15.0` LTS · pnpm `10.20.0` · TypeScript `5.9.3` (`0` errores en `web-client` y `backend-service`).
- **Linting & Formato**: Biome `2.4.6` (`pnpm run ci` en verde sin advertencias ni errores).
- **CSS & Bundles**: Vite `8.3` (`Rolldown` + `Oxc`) + TailwindCSS `4.2.2` + `Lightning CSS` sobre `BROWSER_BASELINE`; chunks `admin`, `admin-editorial` y `admin-media-governance` separados del bundle público y excluidos del precache de Service Worker.
- **Infraestructura Contenedorizada**: `docker/compose.yml` (desarrollo) y `docker/compose.prod.yml` (producción endurecida con `read_only: true`, `cap_drop: ALL`, `media_data` persistente y proxy reverso Nginx) validados con `docker compose config`.

---

## Próximos Pasos Previos al Lanzamiento

1. **Retiro Físico Controlado de Esquema Heredado**: Crear migración Prisma dedicada (`DROP TABLE` de `palabrasm1_microcampos`, `palabrasm2_microcampos`, `palabras_modelo_1`, `palabras_modelo_2` y `password_resets`), retirar sus adaptadores residuales de lectura y actualizar el esquema Prisma tras respaldo verificado.
2. **Curaduría Multimedia y Ratificación Editorial**: Carga progresiva de grabaciones fonéticas de hablantes nativos e ilustraciones etnográficas desde `/admin/medios` y ratificación cultural por campos semánticos en `/admin/revision`.
3. **Preparación de Release de Producción**: Pruebas integrales E2E sobre el stack `compose.prod.yml`, verificación de presupuestos Core Web Vitals (LCP/INP/CLS) y corte de versión mediante `/docs-gate`, `/version-bump` y `/merge-gate`.
