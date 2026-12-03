# Plan Técnico: 016 — Endurecimiento del Buscador Global, Identidad Única en React, Presupuesto GPU y Adaptación Landscape

- **Feature**: `016-endurecimiento-buscador-global-gpu-y-landscape`
- **Estado**: Completado
- **Fecha**: 2026-11-21
- **Spec**: [`specs/features/016-endurecimiento-buscador-global-gpu-y-landscape/spec.md`](file:///home/tumidev/developments/misak-dictionary/specs/features/016-endurecimiento-buscador-global-gpu-y-landscape/spec.md)

---

## Diseño

```mermaid
flowchart TD
    Backend["PalabraRepository (resultKey + page === 1 taxWords)"] --> Api["dictionaryApi.fetchSearch & getSearchResultKey"]
    Api --> Hook["useSearchTerms (.trim() + keepPreviousData)"]
    Hook --> SearchBox["SearchBox (SearchResultItem memo + layout vertical + C3.2)"]
    SearchBox --> Badge["AbbreviationBadge (StaticAbbreviationPill sin observers + singleton)"]
    Modal["GlobalSearchModal (onCancel nativo, piso --vvh 160px, sin backdrop-blur)"] --> SearchBox
    Modal --> Css["index.css (@media max-height: 500px/300px, hover/pointer, pausa background)"]
    Fab["DraggableSearchTrigger (sin backdrop-blur, persist=false en drag move)"] --> Modal
    Index["CamposIndex (sin layout, sin backdrop-blur-md, animated=false)"]
```

---

## Cambios por archivo

| Archivo | Cambio | Requisito |
| --- | --- | --- |
| `apps/backend-service/src/infrastructure/repositories/PalabraRepository.ts` | Emitir `resultKey`/`result_key` (`${tipo}:${id}`) y restringir `taxonomy_nodes` a `page === 1` | R-001 |
| `apps/web-client/src/services/dictionaryApi.ts` | Añadir `resultKey?: string` en `SearchResultWord`, exportar `getSearchResultKey` y normalizar en `fetchSearch` | R-001 |
| `apps/web-client/src/hooks/useDictionary.ts` | Aplicar `.trim()` y `placeholderData: keepPreviousData` en `useSearchTerms` | R-005 |
| `apps/web-client/src/components/ui/AbbreviationBadge.tsx` | Extraer `StaticAbbreviationPill` para `disabled=true` y compartir `MutationObserver` singleton | R-002 |
| `apps/web-client/src/pages/CamposIndex.tsx` | Retirar `layout` y `backdrop-blur-md` en tarjetas, fijar `animated={false}` en `SemanticFieldIcon` | R-002 |
| `apps/web-client/src/components/features/semantic-fields/DraggableSearchTrigger.tsx` | Retirar `backdrop-blur-md` y añadir `persist = true` a `commitUserPosition` (`false` en move) | R-002, R-005 |
| `apps/web-client/src/index.css` | Eliminar blur de `dialog::backdrop`, pausar animaciones bajo modal abierto, media queries landscape (`500px`/`300px`), `safe-area-inset-*` y puntero real | R-002, R-003 |
| `apps/web-client/src/contexts/GlobalSearchContext.tsx` | Proteger cierre `Escape` con guardia IME (`!event.isComposing && event.keyCode !== 229`) e invocar `closeSearch()` | R-005 |
| `apps/web-client/src/components/features/semantic-fields/GlobalSearchModal.tsx` | Bajar piso `--vvh` a `160px`, eliminar `onKeyDown`, `backdrop-blur-md` y `animate-pulse`, botón cerrar `w-12 h-12`, clases `.misak-search-*` y pistas por puntero | R-002, R-003, R-004, R-005 |
| `apps/web-client/src/components/features/semantic-fields/SearchBox.tsx` | `SearchResultItem = memo(...)`, `useMemo` con `getSearchResultKey` y deduplicación, diseño vertical anti-aplastamiento, tap targets C3.2, sin `backdrop-blur-xl` ni `animate-pulse` | R-001, R-002, R-003, R-004 |
| Suites de pruebas FE + BE | Pruebas unitarias e integración para claves duplicadas, `page > 1`, GPU/observers, landscape `--vvh`, IME `Escape` y tap targets | R-001..R-005 |

---

## Riesgos y mitigación

- **Sensibilidad de pruebas existentes sobre nombres accesibles y clases CSS**:
  - `GlobalSearchModal.test.tsx` y `DraggableSearchTrigger.test.tsx` seleccionan `<dialog>` por `aria-label="Buscador global del diccionario"`, `SearchBox.test.tsx` verifica `buscando…` y `font-display` (sin `font-mono`) en `ɵ`, y `DraggableSearchTrigger.test.tsx` aserta `toHaveStyle({ left, top })`. Todos esos contratos permanecen intactos.
- **Tema Admin Claro vs Oscuro en `AbbreviationBadge`**:
  - `StaticAbbreviationPill` solo se utiliza cuando `disabled={true}` (p. ej. `SearchBox` dentro de `.misak-public-scope`, donde `@custom-variant dark` está activo por CSS), mientras los tooltips interactivos mantienen detección sincronizada mediante el observador singleton.
