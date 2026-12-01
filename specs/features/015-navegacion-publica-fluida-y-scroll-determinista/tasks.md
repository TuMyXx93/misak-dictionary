---
id: 015-navegacion-publica-fluida-y-scroll-determinista
version: 0.1.1
status: done
---

# Tareas: 015 — Navegación Pública Fluida (Opción 2), Header GPU sin Saltos y Restauración Determinista de Scroll

- **Spec**: [`spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/015-navegacion-publica-fluida-y-scroll-determinista/spec.md)
- **Plan**: [`plan.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/015-navegacion-publica-fluida-y-scroll-determinista/plan.md)

## Fase F0 — Shell Público Persistente, ScrollRestoration y Foco (Frente C)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-001 | Crear `PublicShellContext.tsx` y `PublicLayout.tsx` con `HomeHeader` aislado, live region fuera de `<main>` e indicador de navegación | R-003, R-005 | done |
| T-002 | Refactorizar `router/index.tsx` con `RootLayout`, `<ScrollRestoration />`, `HydrateFallback` y `route.lazy`, y envolver `main.tsx` con `<MotionConfig reducedMotion="user">` sin `<Suspense>` global | R-002, R-005 | done |
| T-003 | Actualizar `useRouteFocus.ts` con `MutationObserver` acotado para hidratación async, añadir `tabIndex={-1}` en `CamposIndex.tsx` y simplificar `FieldLayout.tsx` y `MainLayout.tsx` | R-001, R-003, R-007 | done |

## Fase F1 y F2 — Capítulos del Home, Scroll-Spy Multi-Observador y Header GPU (Frentes A y B)

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-004 | Refactorizar `useHomeNavigation.ts` con 3 `IntersectionObserver` (`Hero`, franja central, `#home-end-sentinel`), lock en `scrollend` y `navigate` sin `replaceState(null)` | R-004, R-006 | done |
| T-005 | Actualizar `PublicHeader.tsx` (`inert` + blur al ocultar, `transition-[transform,opacity]`, píldora `layoutId`, métricas constantes, tap targets `48px`, `navigate`) y desacoplar `Home.tsx` | R-005, R-006, R-009 | done |
| T-006 | Migrar las 5 secciones del Home a capítulos naturales sin `snap-start` (`HeroSection`, `VideoSection`, `InfoSection`, `GallerySection`, `CreditsSection`), con `#home-end-sentinel`, tap targets `48px` y sin `href="#"` | R-001, R-004, R-009 | done |

## Fase F3 — Rendimiento, LCP, Fachada Video y Limpieza de Timers

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-007 | Añadir soporte `priority` en `useLazyImage.ts` y `LazyImage.tsx`, conectar `HeroSection` y `<link rel="preconnect">` en `index.html`, e implementar fachada `youtube-nocookie.com` en `VideoSection.tsx` | R-008 | done |
| T-008 | Corregir cleanup del `setTimeout` anidado en `useRotatingText.ts`, aislar `HeroRotatingHeading` y migrar drift/flecha de `SemanticFieldButton.tsx` / `SemanticFieldsLayer.tsx` / `index.css` a CSS GPU pausable | R-007, R-008 | done |

## Fase F4 — Pruebas, Verificación y Cierre SDD

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-009 | Actualizar pruebas unitarias existentes afectadas (`MainLayout`, `Home`, `PublicHeader`, `useHomeNavigation`, secciones del Home, `useRotatingText`, `LazyImage`) | R-001..R-010 | done |
| T-010 | Crear prueba de integración `apps/web-client/src/router/PublicRouterScroll.test.tsx` verificando reset forward, restauración back, deep link y recuperación de foco async | R-002, R-003, R-007, R-010 | done |
| T-011 | Ejecutar `pnpm run ci`, `pnpm --filter web-client exec vitest run` y `pnpm build:web` verificando chunks separados y cero errores/warnings | R-010 | done |
| T-012 | Completar trazabilidad y cierre SDD en `spec.md`, `tasks.md`, `docs/CURRENT-STATE.md` y guardar en Engram | R-010 | done |
| T-013 | Enmienda v0.1.1: suprimir contorno blanco UA en `<h1>[tabIndex=-1]` (`FieldHero`, páginas not-found, `NotFound`, `index.css`) y añadir `:focus-visible` magenta en `SubfieldCard`/`MicrofieldCard` con `FieldHero.test.tsx` y `PublicRouterScroll.test.tsx` | R-007 | done |
