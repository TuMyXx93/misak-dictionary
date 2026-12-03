---
id: 016-endurecimiento-buscador-global-gpu-y-landscape
version: 0.1.0
status: done
---

# Tareas: 016 — Endurecimiento del Buscador Global, Identidad Única en React, Presupuesto GPU y Adaptación Landscape

- **Spec**: [`spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/016-endurecimiento-buscador-global-gpu-y-landscape/spec.md)
- **Plan**: [`plan.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/016-endurecimiento-buscador-global-gpu-y-landscape/plan.md)

## Ejecución y Trazabilidad

| ID | Tarea | Requisito | Estado |
| --- | --- | --- | --- |
| T-001 | Emitir `resultKey`/`result_key` en `PalabraRepository.ts` y restringir `taxonomy_nodes` a `page === 1` | R-001 | done |
| T-002 | Exportar `getSearchResultKey` y normalizar `resultKey` en `dictionaryApi.ts`; aplicar `.trim()` y `keepPreviousData` en `useDictionary.ts` | R-001, R-005 | done |
| T-003 | Extraer `StaticAbbreviationPill` e implementar `MutationObserver` singleton en `AbbreviationBadge.tsx` | R-002 | done |
| T-004 | Optimizar GPU en `CamposIndex.tsx` (sin `layout`, sin `backdrop-blur-md`, `animated={false}`) y `DraggableSearchTrigger.tsx` (sin `backdrop-blur-md`, `persist=false` al arrastrar) | R-002, R-005 | done |
| T-005 | Actualizar `index.css` para modal sin blur redundante, pausa de animaciones bajo `[open]`, compactación landscape (`max-height: 500px`/`300px`), `safe-area-inset-*` y media queries de puntero | R-002, R-003 | done |
| T-006 | Actualizar `GlobalSearchContext.tsx` (guardia IME en `Escape`) y `GlobalSearchModal.tsx` (piso `--vvh 160px`, clases `.misak-search-*`, botón `w-12 h-12`, sin `backdrop-blur-md` ni `animate-pulse`) | R-002, R-003, R-004, R-005 | done |
| T-007 | Refactorizar `SearchBox.tsx` (`SearchResultItem = memo`, `useMemo` + deduplicación con `getSearchResultKey`, layout vertical anti-aplastamiento, tap targets C3.2, sin `backdrop-blur-xl` ni `animate-pulse`) | R-001, R-002, R-003, R-004 | done |
| T-008 | Actualizar y crear pruebas unitarias e integración en backend (`PalabraRepository.test.ts`) y frontend (`dictionaryApi.test.ts`, `useDictionary.test.tsx`, `SearchBox.test.tsx`, `GlobalSearchModal.test.tsx`, `AbbreviationBadge.test.tsx`, `CamposIndex.test.tsx`, `DraggableSearchTrigger.test.tsx`) | R-001..R-005 | done |
| T-009 | Validar `pnpm run ci`, Vitest completo de `backend-service` (`64` suites / `501` tests) y `web-client` (`91` suites / `672` tests), `pnpm build:backend` y `pnpm build:web` | R-001..R-005 | done |
| T-010 | Cierre SDD (`spec.md`, `tasks.md`, `docs/CURRENT-STATE.md`) y persistencia en Engram | R-001..R-005 | done |
