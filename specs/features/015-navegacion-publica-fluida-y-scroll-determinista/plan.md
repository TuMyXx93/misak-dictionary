# Plan Técnico: 015 — Navegación Pública Fluida (Opción 2), Header GPU sin Saltos y Restauración Determinista de Scroll

- **Feature**: `015-navegacion-publica-fluida-y-scroll-determinista`
- **Estado**: Completado
- **Fecha**: 2026-11-21
- **Spec**: [`specs/features/015-navegacion-publica-fluida-y-scroll-determinista/spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/015-navegacion-publica-fluida-y-scroll-determinista/spec.md)
- **ADR**: [`specs/adr/0011-scroll-documento-raiz-y-restauracion-determinista.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0011-scroll-documento-raiz-y-restauracion-determinista.md)

---

## Diseño

```mermaid
flowchart TD
    Root["RootLayout (&lt;Outlet /&gt; + &lt;ScrollRestoration /&gt;)"] --> Public["PublicLayout + PublicShellContext"]
    Root --> Admin["Admin routes (route.lazy)"]
    Public --> HomeHeader["HomeHeader (solo en '/'; aísla useHomeNavigation)"]
    Public --> StickyHeader["PublicHeader variant='sticky' (en /campos/*)"]
    Public --> Main["&lt;main id='main-content'&gt;&lt;Outlet /&gt;&lt;/main&gt;"]
    Public --> GlobalTools["DraggableSearchTrigger + GlobalSearchModal"]
    HomeHeader --> Spy["useHomeNavigation (3 IntersectionObservers + lock en scrollend)"]
    Main --> Home["Home (min-h-svh Hero + capítulos naturales + #home-end-sentinel)"]
    Main --> Taxonomy["CamposIndex / CampoPage / SubfieldPage / MicrofieldPage"]
```

---

## Cambios por archivo

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/web-client/src/contexts/PublicShellContext.tsx` | Contexto `PublicShellProvider` y hook `usePublicShell` (`hasPublicShell`, `setPageTitle`) | R-003 |
| `apps/web-client/src/components/layouts/PublicLayout.tsx` | Shell persistente con `HomeHeader` aislado, live region fuera de `<main>`, barra de carga `useNavigation` | R-003, R-005 |
| `apps/web-client/src/router/index.tsx` | `RootLayout` con `<ScrollRestoration />`, `HydrateFallback`, `PublicLayout`, migración a `route.lazy` | R-002, R-003 |
| `apps/web-client/src/main.tsx` | `<MotionConfig reducedMotion="user">` y retiro de `<Suspense>` global | R-002, R-005 |
| `apps/web-client/src/hooks/useRouteFocus.ts` | Recuperación de foco `<h1>` tras carga async vía `MutationObserver` e inhibición ante cualquier hash | R-007 |
| `apps/web-client/src/components/features/semantic-fields/FieldHero.tsx` | Supresión de contorno blanco UA en `<h1>[tabIndex=-1]` (`focus:outline-none focus-visible:outline-none`) (Enmienda v0.1.1) | R-007 |
| `apps/web-client/src/pages/{CampoPage,SubfieldPage,MicrofieldPage,NotFound}.tsx` | `tabIndex={-1}` + `focus:outline-none focus-visible:outline-none` en `<h1>` de estados no encontrado (Enmienda v0.1.1) | R-007 |
| `apps/web-client/src/components/features/semantic-fields/{SubfieldCard,MicrofieldCard}.tsx` | Anillo `:focus-visible` magenta `#E52D6D` con `outline` nativo (Enmienda v0.1.1) | R-007 |
| `apps/web-client/src/pages/CamposIndex.tsx` | `tabIndex={-1}` en `<h1>` y respeto a `useReducedMotion` | R-007 |
| `apps/web-client/src/components/layouts/FieldLayout.tsx` | Delegación al shell persistente, retiro de fade `150ms` y fallback `StandaloneFieldLayout` | R-003 |
| `apps/web-client/src/components/layouts/MainLayout.tsx` | Retiro de scroller interno `h-dvh overflow-y-scroll` y `snap-*` (Opción 2) | R-001, R-003 |
| `apps/web-client/src/hooks/useHomeNavigation.ts` | Multi-observador (`Hero`, franja central `-38% 0px -54% 0px`, `#home-end-sentinel`) + bloqueo en `scrollend` + `navigate(..., replace, preventScrollReset)` | R-004, R-006 |
| `apps/web-client/src/components/layouts/PublicHeader.tsx` | `inert` + blur al ocultar, `transition-[transform,opacity]`, píldora `layoutId`, métricas fijas, `navigate` sin `replaceState(null)`, tap targets `48px` | R-005, R-006, R-009 |
| `apps/web-client/src/pages/Home.tsx` | Desacoplar `useHomeNavigation`, sincronizar `pageTitle` con shell y renderizar `HomeHeader` solo en modo *standalone* | R-003, R-005 |
| `apps/web-client/src/components/sections/HeroSection.tsx` | `min-h-svh`, `LazyImage priority`, subcomponente `HeroRotatingHeading` aislado, `<h1>` accesible estable, flecha CSS `.misak-scroll-cue` | R-001, R-007, R-008 |
| `apps/web-client/src/components/sections/VideoSection.tsx` | Altura natural + `scroll-mt-16 sm:scroll-mt-20`, `useReducedMotion`, fachada ligera `youtube-nocookie.com` | R-001, R-008 |
| `apps/web-client/src/components/sections/InfoSection.tsx` | Altura natural + `scroll-mt-16 sm:scroll-mt-20`, `useReducedMotion` | R-001 |
| `apps/web-client/src/components/sections/GallerySection.tsx` | Altura natural + `scroll-mt-16 sm:scroll-mt-20`, `useReducedMotion` | R-001 |
| `apps/web-client/src/components/sections/CreditsSection.tsx` | Altura natural + `scroll-mt-16 sm:scroll-mt-20`, retiro de links `#`, tap targets `min-h-12`, `#home-end-sentinel` | R-001, R-004, R-009 |
| `apps/web-client/src/hooks/useRotatingText.ts` | Limpieza del `setTimeout` anidado en `cleanup` | R-008 |
| `apps/web-client/src/hooks/useLazyImage.ts` | Modo `eager` inmediato para imágenes prioritarias sin `IntersectionObserver` | R-008 |
| `apps/web-client/src/components/ui/LazyImage.tsx` | Prop `priority?: boolean` (`fetchPriority="high"`, sin `loading="lazy"`, sin skeleton) | R-008 |
| `apps/web-client/index.html` | `<link rel="preconnect" href="https://lh3.googleusercontent.com" crossorigin />` | R-008 |
| `apps/web-client/src/index.css` | `@keyframes misakNodeDrift` y `.misak-scroll-cue` bajo `prefers-reduced-motion: no-preference`, pausa `[data-drift-paused='true']` | R-008 |
| `apps/web-client/src/components/features/semantic-fields/SemanticFieldsLayer.tsx` | Pausa de animación drift fuera de viewport (`data-drift-paused`) y `min-h-[220px]` | R-008 |
| `apps/web-client/src/components/features/semantic-fields/SemanticFieldButton.tsx` | Retiro de `layout`, `backdrop-blur-md` y drift JS; escala CSS en hover/focus + clase `.misak-field-node-drift` | R-008 |
| `apps/web-client/src/router/PublicRouterScroll.test.tsx` + suites existentes | Integración real de router/scroll y actualización de aserciones por nuevos contratos | R-010 |

---

## Contratos de UI/API

- `PublicShellContextValue`: `{ hasPublicShell: boolean; setPageTitle: (title: string) => void }`.
- `PublicHeaderProps`: añade `onNavigateSection?: (sectionId: HomeSectionId) => void`.
- `LazyImageProps`: añade `priority?: boolean` (por defecto `false`).
- `useRouteFocus(pageTitle?: string)`: parámetro opcional retrocompatible.

---

## Decisiones tomadas

- [`specs/adr/0011-scroll-documento-raiz-y-restauracion-determinista.md`](file:///home/tumidev/developments/misak-dictionary/specs/adr/0011-scroll-documento-raiz-y-restauracion-determinista.md) — Sustituye el scroller interno y el scroll-spy de umbral `0.5` (`Spec 009 R-006..R-008`) por scroll en documento raíz, `<ScrollRestoration />` y observadores desacoplados.

---

## Riesgos y mitigación

- **Regresión en chunks Vite/Rolldown (`Spec 006 R-023`)**: El uso de `route.lazy` sobre rutas administrativas podría alterar el agrupamiento manual en `vite.config.ts`.
  - *Mitigación*: Verificar tras `pnpm build:web` que `admin*.js` permanecen separados en `dist/assets/` y excluidos del chunk público principal.
- **Compatibilidad de tests *standalone***: Suites unitarias existentes montan páginas o `Home` sin `RootLayout`.
  - *Mitigación*: `PublicShellContext` provee respaldo automático cuando `hasPublicShell === false`, y se agrega `PublicRouterScroll.test.tsx` para validar el árbol real del router.
