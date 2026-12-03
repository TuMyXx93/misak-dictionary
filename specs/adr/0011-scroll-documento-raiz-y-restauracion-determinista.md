# ADR-0011: Scroll en Documento Raíz, Shell Público Persistente y Restauración Determinista (`Spec 015`)

- **Fecha**: 2026-11-21
- **Estado**: Aceptado
- **Relacionado con**: `specs/features/015-navegacion-publica-fluida-y-scroll-determinista/spec.md`, `specs/archive/009-rediseno-ux-home-navegacion-busqueda/spec.md`, `specs/archive/012-matriz-equivalencias-busqueda-hibrida/spec.md`

---

## Contexto

La auditoría técnica de navegación y desplazamiento en `apps/web-client` evidenció fallas estructurales en tres capas interconectadas:

1. **Contenedor de scroll anidado y `scroll-snap` en portada**: `MainLayout` definía `h-dvh overflow-y-scroll snap-y snap-proximity md:snap-mandatory` sobre `#home-scroll-container`, mientras que las 5 secciones del Home imponían `min-h-dvh snap-start`. En dispositivos móviles (particularmente en *landscape* y en secciones que exceden una pantalla como `GallerySection`), el *snap* generaba saltos abruptos de posición, bloqueaba el colapso nativo de la barra de direcciones móvil y desacoplaba el scroll de `window`.
2. **Scroll-spy dependiente de proporción de sección y acoplado al `Home`**: `useHomeNavigation` evaluaba un único `IntersectionObserver` con `threshold: 0.5` sobre el elemento completo de cada sección (omitiendo `#territorio-metafora`), de modo que secciones altas nunca alcanzaban el 50 % visible y el indicador saltaba de `Recorrido` a `Créditos` o se ocultaba. Además, mantener `activeSection` en `Home` re-renderizaba toda la portada —incluyendo nodos Framer Motion con `layout` y `backdrop-blur-md`— justo al iniciar la transición del header; `PublicHeader` variaba `font-weight` y `border` entre estados activo/inactivo produciendo desplazamientos horizontales, permanecía enfocable por teclado estando en `opacity-0`, e invocaba `window.history.replaceState(null, ...)` borrando el `state` de React Router.
3. **Ausencia de `<ScrollRestoration />` y montaje aislado por página**: Cada ruta pública montaba su propia copia de `FieldLayout` o `MainLayout`, sin ruta raíz compartida ni `<ScrollRestoration />`, y usaba `React.lazy` bajo un `<Suspense>` global en `main.tsx`. Al avanzar desde un `Campo` ya desplazado hacia un `Subcampo` o `Microcampo` con caché en React Query, la SPA conservaba el `window.scrollY` anterior y renderizaba la vista destino desplazada hacia abajo.

---

## Decisión

### 1. Adopción de Opción 2: Documento Raíz Único Sin `scroll-snap`
- Se retira el contenedor scrollable interno de `MainLayout` y las reglas `snap-*` en `MainLayout` y las 5 secciones del Home. Todo el portal público fluye sobre el scroll nativo de `window`.
- `HeroSection` conserva presencia de portada mediante `min-h-svh`; los capítulos narrativos (`#recorrido`, `#territorio-metafora`, `#simbolos`, `#creditos`) adoptan altura natural y `scroll-mt-16 sm:scroll-mt-20` para compensar la altura del `PublicHeader` fijo al navegar por anclas.

### 2. `RootLayout` + `<ScrollRestoration />` + `route.lazy` + `PublicLayout`
- `apps/web-client/src/router/index.tsx` introduce un `RootLayout` raíz que renderiza `<Outlet />` y `<ScrollRestoration />` de React Router 7, con `HydrateFallback: LoadingScreen`, migrando los imports diferidos de `React.lazy` a `route.lazy` para que React Router gestione transiciones sin desmontar el árbol completo bajo un `<Suspense>` global.
- Se crea `PublicLayout` + `PublicShellContext` para montar una sola vez `PublicHeader`, `<main id="main-content">`, la región `aria-live="polite"` (ubicada fuera de `<main>` para no quedar cubierta por `inert` al abrir el cajón móvil), `DraggableSearchTrigger` y `GlobalSearchModal`. `FieldLayout` y `MainLayout` permanecen como adaptadores ligeros retrocompatibles para tests *standalone* y `NotFound`.
- Se refuerza `useRouteFocus` con `MutationObserver` acotado para recuperar el foco del `<h1>` cuando la taxonomía termina de hidratarse y se inhibe ante cualquier `location.hash`, preservando la prioridad de `useDeepLinkAnchor` (`Spec 012 R-018`).

### 3. Scroll-Spy Multi-Observador Desacoplado, Píldora FLIP GPU e Integridad de Historial
- `useHomeNavigation` separa tres responsabilidades con `IntersectionObserver`: visibilidad de `#inicio` (`isHeaderVisible`), franja central fija del viewport (`rootMargin: '-38% 0px -54% 0px'`, `threshold: 0`) mapeando `#territorio-metafora` a `'recorrido'`, y un sentinela inferior `#home-end-sentinel` para activar `'creditos'` al llegar al pie.
- Durante `scrollToSection`, el spy se bloquea hasta `scrollend` (con temporizador de respaldo e interrupción inmediata ante `wheel`/`touchstart`/teclas) y sincroniza la URL mediante `navigate(..., { replace: true, preventScrollReset: true })` en lugar de `window.history.replaceState(null, ...)`.
- `HomeHeader` aísla el estado del spy en `PublicLayout` (y en modo *standalone* de `Home`) sin re-renderizar las secciones. `PublicHeader` aplica `inert` al ocultarse, anima solo `transform`/`opacity`, reserva métrica constante en enlaces de navegación (`font-semibold` + `border-transparent`) y desliza una píldora compartida (`motion.span layoutId="public-nav-active-pill"`) bajo `<MotionConfig reducedMotion="user">`.

### 4. Presupuesto de Rendimiento del Home y Accesibilidad (C3.1–C3.3)
- `SemanticFieldButton` retira `layout` y `backdrop-blur-md`, delegando la deriva suave a `@keyframes misakNodeDrift` CSS en GPU bajo `@media (prefers-reduced-motion: no-preference)` pausado fuera de viewport (`data-drift-paused` en `SemanticFieldsLayer`).
- `useRotatingText` se aísla en `HeroRotatingHeading` (con `<h1>` estable para lectores de pantalla y limpieza determinista de `swapTimeout`); `LazyImage` incorpora `priority?: boolean` para la fotografía hero (`fetchPriority="high"`, sin `loading="lazy"`) acompañada de `preconnect`; `VideoSection` adopta una fachada accesible bajo clic con `youtube-nocookie.com`; los controles interactivos cumplen `min-h-12`/`min-w-12` (`48px`) y se retiran enlaces muertos `href="#"` en `CreditsSection`.

---

## Consecuencias

### Positivas
- **Scroll móvil nativo y consistente**: Desaparecen el secuestro de inercia del *scroll-snap*, el bloqueo de la barra de direcciones y las asimetrías entre Safari y Chrome.
- **Restauración determinista entre niveles**: `Campo → Subcampo → Microcampo` arranca siempre arriba (`y = 0`), el botón «Atrás» restaura la posición real y los deep links `#term-*` / `#subnivel-*` mantienen precedencia.
- **Cero saltos visuales en Header y mejor rendimiento**: `PublicHeader` no re-renderiza el Home ni desplaza enlaces vecinos; el Hero reduce trabajo de compositor y evita carga anticipada de scripts de YouTube.

### Negativas / Mitigaciones
- **Dualidad en pruebas unitarias sin router completo**: Tests aislados renderizan `Home`, `CampoPage`, `SubfieldPage` o `MicrofieldPage` dentro de `<MemoryRouter>` sin `PublicLayout` ni `<ScrollRestoration />`.
  - *Mitigación*: `PublicShellContext` detecta si el shell raíz está montado (`hasPublicShell`) y permite a `MainLayout` y `FieldLayout` operar en modo *standalone* sin romper pruebas unitarias existentes, complementado por una prueba de integración real con `createMemoryRouter` (`PublicRouterScroll.test.tsx`).
- **Superposición conceptual con `Spec 009` archivada (`R-006..R-008`)**: La regla documental prohíbe editar requisitos ya archivados.
  - *Mitigación*: `Spec 015` declara explícitamente en su front-matter que reemplaza los requisitos `R-006`, `R-007` y `R-008` de `Spec 009`.
