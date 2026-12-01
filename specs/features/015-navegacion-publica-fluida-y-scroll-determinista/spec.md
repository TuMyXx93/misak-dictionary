---
id: 015-navegacion-publica-fluida-y-scroll-determinista
version: 0.1.1
status: done
cultural-gate: false
supersedes:
  - specs/archive/009-rediseno-ux-home-navegacion-busqueda (R-006, R-007, R-008)
---

# 015 — Navegación Pública Fluida (Opción 2), Header GPU sin Saltos y Restauración Determinista de Scroll

## Contexto

La auditoría quirúrgica sobre el cliente web público (`apps/web-client`) identificó tres fallos acoplados en la experiencia de navegación y desplazamiento:

1. **Scroller anidado y *scroll-snap* en el Home (Frente A)**: `MainLayout` envuelve la portada en un contenedor `h-dvh overflow-y-scroll snap-y snap-proximity md:snap-mandatory` con secciones `min-h-dvh snap-start`. En móviles (especialmente en `landscape` y en secciones más altas que el viewport como `GallerySection`), el *snap* secuestra la inercia táctil, impide el ocultamiento natural de la barra del navegador móvil y bloquea la restauración nativa de scroll del documento.
2. **Saltos visuales en el `PublicHeader` e indicador activo (Frente B)**: `useHomeNavigation` utiliza `IntersectionObserver` con `threshold: 0.5` sobre secciones enteras y excluye `#territorio-metafora`, provocando saltos de `Recorrido` a `Créditos` o bloqueo en `inicio`. A ello se suma un re-render completo del `Home` en cada transición, cambios de grosor tipográfico y borde (`font-medium` vs `font-semibold` + `border`) que desplazan enlaces vecinos, ausencia de `inert` cuando el header está oculto y corrupción de `history.state` mediante `window.history.replaceState(null, '', to)`.
3. **Pérdida de reinicio/restauración de scroll en taxonomía (Frente C)**: `router/index.tsx` carece de ruta raíz con `<ScrollRestoration />` y delega las vistas a `React.lazy` con `<Suspense>` global; al navegar de `Campo` → `Subcampo` → `Microcampo` con caché activa de TanStack Query, el navegador conserva el `window.scrollY` anterior y abre la vista destino desplazada hacia abajo.

---

## Requisitos (EARS)

- **R-001 (Documento raíz único y capítulos sin *scroll-snap*)** — EL SISTEMA DEBERÁ unificar el desplazamiento del portal público sobre el documento raíz (`window`), eliminando el contenedor `h-dvh overflow-y-scroll` y las clases CSS `snap-y`, `snap-proximity`, `md:snap-mandatory`, `snap-start` y `[-webkit-overflow-scrolling:touch]` en `MainLayout` y en todas las secciones del Home; `HeroSection` DEBERÁ ocupar `min-h-svh` como portada completa y las secciones capitulares (`#recorrido`, `#territorio-metafora`, `#simbolos`, `#creditos`) DEBERÁN usar su altura natural con `scroll-mt-16 sm:scroll-mt-20`.
- **R-002 (Restauración determinista de scroll y `route.lazy`)** — EL SISTEMA DEBERÁ envolver las rutas públicas y administrativas en un `RootLayout` con `<ScrollRestoration />` y `HydrateFallback` (`LoadingScreen`), migrando las rutas de `React.lazy` a `route.lazy` de React Router 7 (eliminando el `<Suspense>` global en `main.tsx`) para garantizar que: (a) toda navegación hacia adelante (`Campo → Subcampo → Microcampo`) inicie en `y = 0`, (b) la navegación atrás restaure la posición guardada por `location.key`, y (c) los enlaces profundos `#term-*` y `#subnivel-*` de `Spec 012 R-018` mantengan prioridad absoluta de anclaje.
- **R-003 (Shell público persistente sin parpadeos)** — EL SISTEMA DEBERÁ proveer `PublicLayout` y `PublicShellContext` montando una única vez `PublicHeader`, `<main id="main-content">`, la región `aria-live="polite"` fuera de `<main>`, `DraggableSearchTrigger` y `GlobalSearchModal` entre rutas públicas, eliminando el fade/remontaje de `150ms` y el estado intermedio de `FieldLayout` mientras preserva compatibilidad *standalone* cuando `FieldLayout` o `MainLayout` se renderizan fuera del router completo.
- **R-004 (Scroll-spy multi-observador desacoplado de altura)** — MIENTRAS la persona usuaria recorre el Home (`/`), `useHomeNavigation` DEBERÁ coordinar tres `IntersectionObserver` ligeros: (1) observador de visibilidad de `#inicio` (`threshold` configurable, por defecto `0.25`) para gobernar `isHeaderVisible`, (2) observador de franja central (`rootMargin: '-38% 0px -54% 0px'`, `threshold: 0`) que mapea `#recorrido` y `#territorio-metafora` bajo `'recorrido'`, `#simbolos` bajo `'simbolos'` y `#creditos` bajo `'creditos'`, y (3) sentinela inferior `#home-end-sentinel` para activar `'creditos'` en viewports altos. Al invocar `scrollToSection`, DEBERÁ bloquear el spy hasta recibir `scrollend`, disparo del temporizador de respaldo o interacción manual (`wheel`, `touchstart`, teclas de navegación).
- **R-005 (Transición GPU del Header, aislamiento de re-renders, píldora FLIP e `inert`)** — `HomeHeader` DEBERÁ aislar el consumo de `useHomeNavigation` para evitar re-renderizar las secciones del Home al cambiar la sección activa; `PublicHeader` DEBERÁ transicionar únicamente `transform` y `opacity`, aplicar el atributo `inert` (y desenfocar foco contenido) mientras esté oculto, renderizar todos los enlaces de escritorio con ancho/peso constante (`font-semibold` y `border border-transparent`, CLS horizontal = `0`), animar la píldora activa compartida mediante `motion.span layoutId="public-nav-active-pill"` bajo `<MotionConfig reducedMotion="user">` y respetar `prefers-reduced-motion` sin desplazamientos espaciales.
- **R-006 (Integridad del historial del router)** — CUANDO se pulse un enlace ancla del Home (`/`, `/#recorrido`, `/#simbolos`, `/#creditos`) estando en `/`, `PublicHeader` y `useHomeNavigation` NO DEBERÁN invocar `window.history.replaceState(null, ...)`, actualizando la URL mediante `navigate(to, { replace: true, preventScrollReset: true })` para preservar el estado interno `{ usr, key, idx }` de React Router.
- **R-007 (Recuperación accesible de foco en `<h1>` tras carga asíncrona — Enmienda v0.1.1)** — CUANDO cambie `location.pathname` sin `location.hash`, `useRouteFocus` DEBERÁ enfocar el `<h1>` de la vista destino con `{ preventScroll: true }` incluso si el encabezado aparece tras un estado `isLoading` (mediante `MutationObserver` acotado y seguimiento por ruta enfocada), omitiendo el foco si existe cualquier `location.hash`. Todos los encabezados `<h1>` destino de foco programático (`FieldHero`, estados «no encontrado» en `CampoPage`, `SubfieldPage` y `MicrofieldPage`, además de `NotFound`, `HeroSection` y `CamposIndex`) DEBERÁN mantener `tabIndex={-1}` suprimiendo el contorno blanco del *User-Agent* (`focus:outline-none focus-visible:outline-none` y regla base `#main-content h1[tabindex='-1']:focus { outline: none; }`) sin alterar `document.activeElement === h1`; y las tarjetas navegables `SubfieldCard` y `MicrofieldCard` DEBERÁN aplicar indicador `:focus-visible` con `outline` magenta Misak (`#E52D6D`).
- **R-008 (Optimización de rendimiento, LCP y limpieza de fugas en el Home)** — EL SISTEMA DEBERÁ: (a) eliminar `layout` y `backdrop-blur-md` de los nodos en `SemanticFieldButton` sustituyendo el drift infinito de Framer Motion por `@keyframes misakNodeDrift` CSS compositor-only bajo `@media (prefers-reduced-motion: no-preference)` pausado fuera de viewport (`data-drift-paused`); (b) aislar `useRotatingText` en `HeroRotatingHeading` manteniendo un `<h1>` estable para lectores de pantalla y limpiando cualquier `setTimeout` anidado al desmontar; (c) añadir `priority?: boolean` a `LazyImage` (sin `loading="lazy"` ni skeleton, con `fetchPriority="high"`) para la imagen hero del territorio Misak junto con `<link rel="preconnect">` en `index.html`; y (d) sustituir el `<iframe>` inmediato de `VideoSection` por una fachada accesible ligera que carga `youtube-nocookie.com` solo al pulsar reproducir.
- **R-009 (Tap targets ≥ 48px y retiro de enlaces muertos)** — TODOS los controles interactivos de `PublicHeader` (marca, enlaces desktop, acceso móvil `"Campos"`, hamburguesa y cierre de cajón móvil) y los enlaces de contacto en `CreditsSection` DEBERÁN garantizar un área mínima de `48×48px` (`min-h-12` / `min-w-12`, Constitución C3.2); `CreditsSection` DEBERÁ eliminar los enlaces sociales muertos `href="#"` que corrompían el hash de la Home.
- **R-010 (Cobertura automatizada de regresión)** — EL SISTEMA DEBERÁ incorporar pruebas unitarias actualizadas y una prueba de integración de router real (`PublicRouterScroll.test.tsx` con `createMemoryRouter`) que validen el reset de scroll hacia adelante, restauración hacia atrás, prioridad de deep linking `#term-*`, persistencia de shell, scroll-spy multi-observador, atributo `inert`, limpieza de timers en `useRotatingText`, variante `priority` de `LazyImage` y fachada de `VideoSection`.

---

## Criterios de aceptación (Gherkin)

### R-001, R-004, R-005, R-006 (Navegación del Home y Header)

```gherkin
Escenario: Navegación fluida por capítulos del Home sin saltos de scroll-spy ni focus en header oculto
  Dado que el usuario abre la Home ("/") en un viewport móvil vertical u horizontal
  Cuando observa el Hero inicial (#inicio)
  Entonces el contenedor principal no aplica scroll-snap ni overflow-y-scroll interno
  Y el PublicHeader está oculto con atributo inert para impedir foco por teclado
  Cuando el usuario hace scroll hacia la sección de Símbolos (#simbolos) cuya altura supera el viewport
  Entonces el observador del Hero muestra el PublicHeader con transición de transform/opacity
  Y el observador de franja central activa la píldora compartida en "Símbolos" sin alterar el ancho de los enlaces vecinos
  Y al llegar al final de Créditos (#creditos), el sentinela #home-end-sentinel asegura el estado activo "Créditos"
```

```gherkin
Escenario: Clic en ancla del Home conserva el estado de historial de React Router
  Dado que el usuario se encuentra en "/"
  Cuando hace clic en "Recorrido" ("/#recorrido") en PublicHeader
  Entonces el spy queda bloqueado hasta concluir el desplazamiento (scrollend o fallback)
  Y la URL se actualiza vía navigate("/#recorrido", { replace: true, preventScrollReset: true }) sin llamar history.replaceState(null, ...)
```

### R-002, R-003, R-007 (Taxonomía y ScrollRestoration)

```gherkin
Escenario: Reinicio determinista al avanzar y restauración al retroceder en la jerarquía taxonómica
  Dado que el usuario navega a "/campos/ya" con datos cacheados y hace scroll hasta window.scrollY = 640
  Cuando abre el subcampo "/campos/ya/namui"
  Entonces el shell público persiste sin desmontar PublicHeader ni DraggableSearchTrigger
  Y ScrollRestoration reinicia el desplazamiento del documento a window.scrollTo(0, 0)
  Y useRouteFocus mueve el foco al <h1> destino con preventScroll: true aunque la vista haya pasado por estado isLoading
  Cuando posteriormente navega atrás en el historial
  Entonces ScrollRestoration restaura la posición guardada previamente para esa entrada de historial
```

```gherkin
Escenario: Prioridad de deep linking sobre ScrollRestoration y useRouteFocus
  Dado que el usuario navega a "/campos/ya/namui/kawe#term-745" desde el buscador global
  Entonces useDeepLinkAnchor desplaza el elemento #term-745 y aplica data-deep-linked="true"
  Y useRouteFocus omite mover el foco al <h1> para no interferir con el anclaje
```

```gherkin
Escenario: Foco programático en <h1> de taxonomía sin contorno rectangular blanco (R-007 v0.1.1)
  Dado que el usuario navega mediante teclado o buscador hacia "/campos/kau-ushamera/illimera" (sin hash)
  Cuando useRouteFocus enfoca el encabezado principal <h1> de FieldHero con preventScroll: true
  Entonces document.activeElement corresponde al <h1> destino (tabIndex=-1) para el lector de pantalla
  Y el <h1> aplica focus:outline-none y focus-visible:outline-none evitando el contorno blanco del navegador
  Y al tabular posteriormente sobre SubfieldCard o MicrofieldCard se muestra outline magenta (#E52D6D) en :focus-visible
```

### R-008, R-009, R-010 (Rendimiento, LCP, Accesibilidad y Fachada)

```gherkin
Escenario: Imagen LCP prioritaria, fachada de video diferida y drift GPU pausado fuera de pantalla
  Dado que el usuario carga la Home ("/")
  Entonces HeroSection renderiza la fotografía territorial mediante LazyImage con priority=true (fetchpriority="high" y sin loading="lazy")
  Y VideoSection renderiza inicialmente la fachada ligera sin montar el iframe de YouTube hasta que el usuario pulsa "Reproducir video: Recorrido del territorio Misak"
  Y los 7 nodos de SemanticFieldButton usan animación CSS en transform pausada cuando el escenario sale del viewport
  Y al desmontar useRotatingText durante la ventana de fade no quedan timeouts pendientes
```

---

## Fuera de alcance

- Auto-hospedaje o conversión a múltiples tamaños del binario remoto actual de la fotografía territorial en `IMAGES.HERO` (se agrega `<link rel="preconnect">` y carga prioritaria vía `LazyImage priority`, dejando el reemplazo de activo editorial para una tarea de medios dedicada).
- Modificaciones de rutas o lógica del panel administrativo (`/admin/*`), más allá de heredar el `RootLayout` con `<ScrollRestoration />` y `route.lazy`.
- Cambios en `apps/backend-service` o esquema de base de datos.

---

## Trazabilidad

| Requisito | Archivos | Tests |
| --- | --- | --- |
| R-001 | `MainLayout.tsx`, `HeroSection.tsx`, `VideoSection.tsx`, `InfoSection.tsx`, `GallerySection.tsx`, `CreditsSection.tsx` | `MainLayout.test.tsx`, `Home.test.tsx`, `HeroSection.test.tsx`, `VideoSection.test.tsx`, `InfoSection.test.tsx`, `GallerySection.test.tsx`, `CreditsSection.test.tsx` |
| R-002 | `router/index.tsx`, `main.tsx` | `PublicRouterScroll.test.tsx`, `adminRoutes.test.tsx` |
| R-003 | `PublicShellContext.tsx`, `PublicLayout.tsx`, `FieldLayout.tsx`, `MainLayout.tsx` | `PublicRouterScroll.test.tsx`, `MainLayout.test.tsx` |
| R-004 | `useHomeNavigation.ts`, `CreditsSection.tsx` | `useHomeNavigation.test.tsx`, `CreditsSection.test.tsx` |
| R-005 | `PublicLayout.tsx`, `PublicHeader.tsx`, `Home.tsx`, `main.tsx` | `PublicHeader.test.tsx`, `Home.test.tsx` |
| R-006 | `PublicHeader.tsx`, `useHomeNavigation.ts` | `PublicHeader.test.tsx`, `useHomeNavigation.test.tsx` |
| R-007 | `useRouteFocus.ts`, `HeroSection.tsx`, `CamposIndex.tsx`, `FieldHero.tsx`, `CampoPage.tsx`, `SubfieldPage.tsx`, `MicrofieldPage.tsx`, `NotFound.tsx`, `SubfieldCard.tsx`, `MicrofieldCard.tsx`, `index.css` | `useDeepLinkAnchor.test.tsx`, `PublicRouterScroll.test.tsx`, `HeroSection.test.tsx`, `FieldHero.test.tsx` |
| R-008 | `SemanticFieldButton.tsx`, `SemanticFieldsLayer.tsx`, `index.css`, `useRotatingText.ts`, `useLazyImage.ts`, `LazyImage.tsx`, `HeroSection.tsx`, `VideoSection.tsx`, `index.html` | `useRotatingText.test.ts`, `LazyImage.test.tsx`, `HeroSection.test.tsx`, `VideoSection.test.tsx`, `SemanticFieldButton.test.tsx`, `SemanticFieldsLayer.test.tsx` |
| R-009 | `PublicHeader.tsx`, `CreditsSection.tsx` | `PublicHeader.test.tsx`, `CreditsSection.test.tsx` |
| R-010 | `apps/web-client/src/router/PublicRouterScroll.test.tsx`, `apps/web-client/src/router/adminRoutes.test.tsx` y suites unitarias asociadas | `pnpm --filter web-client exec vitest run` (89/89 archivos, 660/660 tests) |
