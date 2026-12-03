---
id: 016-endurecimiento-buscador-global-gpu-y-landscape
version: 0.1.0
status: done
cultural-gate: false
---

# 016 — Endurecimiento del Buscador Global, Identidad Única en React, Presupuesto GPU y Adaptación Landscape

## Contexto

La auditoría técnica y de UX realizada tras la consolidación local de la `Spec 015` identificó cuatro defectos acoplados en el buscador global público (`SearchBox`, `GlobalSearchModal`, `DraggableSearchTrigger`), la vista `/campos` (`CamposIndex`) y los badges gramaticales (`AbbreviationBadge`):

1. **Colisión de claves en React (`Encountered two children with the same key, '9'` / `'8'`)**: `PalabraRepository.searchModelo1` combina resultados de cuatro tablas PostgreSQL con secuencias `BIGSERIAL` independientes (`campos_semanticos`, `subcampos_semanticos`, `microcampos`, `sentidos_lexicos`), mientras `SearchBox.tsx` utiliza únicamente `word.id` como `key`. Además, las consultas de `taxonomy_nodes` se ejecutan y anteponen incluso cuando `page > 1`.
2. **Consumo elevado y acumulativo de GPU**: El modal `<dialog>` apila triple `backdrop-filter` (`dialog::backdrop` `blur(10px)` + `<dialog>` `backdrop-blur-md` + `listbox` `backdrop-blur-xl` sobre fondo 98 % opaco), mantiene `animate-pulse` continuos en cabecera y estado `buscando…`, deja activas animaciones de fondo y SVG mientras el modal está abierto, y en `/campos` combina `backdrop-blur-md`, `<motion.div layout>` y `SemanticFieldIcon animated={true}` (~18 `@keyframes` infinitos). Al escribir se re-renderizan todas las filas sin memoización compilando `new RegExp` en línea, agravado por un `MutationObserver` por instancia en `AbbreviationBadge` (incluso con `disabled={true}`).
3. **Colapso del `listbox` en móvil *landscape* (`800×360`), atajos incorrectos y compresión de columna**: El cromo vertical en `800×360` consume ~350 px de 360 px por usar `md:pt-20`, paddings fijos y barra inferior visible, aplastando el área de resultados a ~8 px. Además, los atajos de teclado se muestran según `sm:` (`width >= 640px`) en lugar de capacidades de puntero (`hover: hover` y `pointer: fine`), la píldora taxonómica `shrink-0` comprime la columna izquierda en rutas largas, y los botones de acción del buscador son `< 48px` (C3.2).
4. **Fugas de ergonomía y resiliencia**: Piso artificial de `--vvh` en `240px`, listener `Escape` redundante en `<dialog>` sin guardia IME consistente, `useSearchTerms` sin `.trim()` ni `keepPreviousData`, y escrituras síncronas en `localStorage` a 60–120 Hz durante el arrastre de `DraggableSearchTrigger`.

---

## Requisitos (EARS)

- **R-001 (Clave compuesta determinista `resultKey` y paginación taxonómica en backend y cliente)** — `PalabraRepository.searchModelo1` DEBERÁ emitir `resultKey` (`"${tipoResultado}:${id}"`) en `taxWords`, `mappedWords` y fallback Prisma manteniendo intactos `id` y `ubicacion.ruta`, y DEBERÁ restringir la consulta de `taxonomy_nodes` únicamente a `page === 1`. En `apps/web-client`, `dictionaryApi.fetchSearch` y `getSearchResultKey` DEBERÁN normalizar `resultKey` con fallback compuesto (`${tipoResultado}:${id}:${codigo|ruta}`) y `SearchBox.tsx` DEBERÁ renderizar las filas usando esa clave única con deduplicación defensiva garantizando `0` errores React de claves duplicadas.
- **R-002 (Presupuesto GPU ~0 % en reposo y optimización al teclear)** — EL SISTEMA DEBERÁ eliminar los `backdrop-filter` redundantes y las animaciones continuas en reposo: (a) retirar `backdrop-filter: blur(10px)` en `dialog.misak-search-dialog::backdrop`, `backdrop-blur-md` en `GlobalSearchModal` y `DraggableSearchTrigger`, y `backdrop-blur-xl` en `SearchBox` listbox; (b) retirar `animate-pulse` infinitos en el indicador de cabecera de `GlobalSearchModal` y en `buscando…` de `SearchBox`; (c) pausar animaciones de fondo (`.misak-field-node-drift`, `.misak-scroll-cue`, `.misak-field-icon *`) mediante `body:has(dialog.misak-search-dialog[open])`; (d) retirar `layout`, `backdrop-blur-md` y pasar `animated={false}` en las tarjetas de `CamposIndex.tsx`; (e) memoizar filas en `SearchBox` mediante `SearchResultItem = memo(...)` + `useMemo` (sin compilar `new RegExp` por pulsación); y (f) renderizar `StaticAbbreviationPill` sin `MutationObserver` ni hooks cuando `disabled={true}` y compartir un único `MutationObserver` singleton cuando existan píldoras interactivas montadas.
- **R-003 (Arquitectura adaptable a *landscape*, `visualViewport` y dispositivo de puntero real)** — CUANDO `GlobalSearchModal` se muestre en viewports horizontales cortos (`@media (max-height: 500px)`, p. ej. `800×360`) o con teclado virtual abierto (`--vvh` con piso mínimo `160px`), EL SISTEMA DEBERÁ compactar paddings/márgenes respetando `env(safe-area-inset-*)`, ocultar la barra inferior de atajos, colapsar visualmente la fila de etiqueta manteniendo accesibilidad en `max-height: 300px`, y ceder toda la altura restante a `role="listbox"` vía `flex-1 min-h-0` (restringiendo `max-height: 26rem` solo a `@media (min-height: 620px)`). Además, la ayuda de teclado de escritorio DEBERÁ mostrarse únicamente bajo `@media (hover: hover) and (pointer: fine)` en lugar de `sm:`.
- **R-004 (Layout anti-aplastamiento para rutas taxonómicas largas y tap targets C3.2)** — `SearchBox.tsx` DEBERÁ disponer cada resultado en flujo vertical (`lema + insignias` → `glosa + nombre científico` al 100 % del ancho → `píldora de ruta taxonómica` debajo con `self-start max-w-full break-words`, sin `shrink-0`), y TODOS los controles de acción del buscador (botón cerrar del modal `w-12 h-12`, lupa submit `w-12 h-12`, limpiar `w-11 h-11` e insertar `ɵ` `min-w-11 min-h-11 sm:min-w-12 sm:min-h-12`) DEBERÁN cumplir área táctil accesible (Constitución C3.2 / WCAG 2.5.8).
- **R-005 (Resiliencia de consulta, foco/teclado IME en modal y arrastre sin bloqueo I/O)** — `useSearchTerms` DEBERÁ normalizar la consulta con `.trim()` y conservar resultados previos mediante `placeholderData: keepPreviousData`; `GlobalSearchModal` DEBERÁ eliminar el manejador `onKeyDown` redundante confiando en `onCancel` nativo mientras `GlobalSearchContext` protege `Escape` con guardia IME (`!event.isComposing && event.keyCode !== 229`) e invoca `closeSearch()`; y `DraggableSearchTrigger` DEBERÁ omitir `localStorage.setItem` durante `pointermove`/`touchmove` (`commitUserPosition(..., false)`), persistiendo al soltar o al mover con flechas de teclado.

---

## Criterios de Aceptación (Gherkin)

```gherkin
Escenario: Búsqueda con entidades heterogéneas sin colisión de claves ni duplicación en page > 1 (R-001)
  Dado que "PalabraRepository.searchModelo1" encuentra campo (id=8), subcampo (id=8), microcampo (id=9) y termino (id=9) para "ya" en page=1
  Cuando SearchBox renderiza los resultados y el usuario navega con ArrowDown y ArrowUp
  Entonces cada fila recibe una resultKey única ("campo:8", "subcampo:8", "microcampo:9", "termino:9")
  Y React emite 0 advertencias "Encountered two children with the same key" en consola
  Y cuando se consulta page=2, PalabraRepository omite la consulta SQL de taxonomy_nodes
```

```gherkin
Escenario: Reducción de trabajo GPU en /campos, modal y AbbreviationBadge (R-002)
  Dado que la persona usuaria visita "/campos" o abre "GlobalSearchModal" sobre cualquier ruta pública
  Entonces CamposIndex no renderiza backdrop-blur-md, prop layout ni animaciones SVG infinitas (data-animated="false")
  Y GlobalSearchModal y SearchBox no aplican backdrop-filter en ::backdrop, dialog ni listbox ni animate-pulse continuos
  Y cada AbbreviationBadge con disabled=true crea 0 instancias de MutationObserver
```

```gherkin
Escenario: Usabilidad completa en móvil landscape 800x360 con puntero táctil y rutas largas (R-003, R-004)
  Dado que la persona usuaria abre el buscador global en un teléfono en landscape (800x360) con teclado virtual (visualViewport.height = 180)
  Cuando escribe una consulta con rutas taxonómicas extensas ("Kaulli mɵsr")
  Entonces --vvh se actualiza hasta el piso seguro de 160px (180px en este caso)
  Y las clases .misak-search-* compactan el cromo sin aplastar role="listbox" ni mostrar atajos de escritorio bajo pointer: coarse
  Y las filas de SearchBox ubican la píldora taxonómica en su propia línea inferior sin comprimir el lema ni la glosa
```

```gherkin
Escenario: Resiliencia de caché, cierre IME seguro y arrastre fluido del FAB (R-005)
  Dado que el usuario escribe consultas con espacios extremos o abre el buscador mediante teclado/toque
  Cuando se ejecuta useSearchTerms, se cierra con Escape durante composición IME o se arrastra DraggableSearchTrigger
  Entonces useSearchTerms recorta la consulta (.trim()) y conserva resultados previos con keepPreviousData
  Y Escape con isComposing=true no cierra el modal global
  Y pointerMove en DraggableSearchTrigger no escribe en localStorage hasta soltar el puntero
```

---

## Fuera de alcance

- Paginación infinita o paginador visual de múltiples páginas en `SearchBox.tsx` (la UI pública consulta `page=1`; la restricción `page === 1` en backend protege el contrato de página > 1).
- Reemplazo de `style={{ left, top }}` en `DraggableSearchTrigger.tsx` por `transform: translate3d`, reservado para mantener compatibilidad directa con las pruebas geométricas existentes mientras se elimina el bloqueo síncrono de `localStorage` y el `backdrop-blur-md`.

---

## Trazabilidad

| Requisito | Archivos | Tests |
| --- | --- | --- |
| R-001 | `PalabraRepository.ts`, `dictionaryApi.ts`, `SearchBox.tsx` | `PalabraRepository.test.ts`, `dictionaryApi.test.ts`, `SearchBox.test.tsx` |
| R-002 | `index.css`, `GlobalSearchModal.tsx`, `SearchBox.tsx`, `CamposIndex.tsx`, `DraggableSearchTrigger.tsx`, `AbbreviationBadge.tsx` | `GlobalSearchModal.test.tsx`, `SearchBox.test.tsx`, `CamposIndex.test.tsx`, `DraggableSearchTrigger.test.tsx`, `AbbreviationBadge.test.tsx` |
| R-003 | `index.css`, `GlobalSearchModal.tsx`, `SearchBox.tsx` | `GlobalSearchModal.test.tsx`, `SearchBox.test.tsx` |
| R-004 | `GlobalSearchModal.tsx`, `SearchBox.tsx` | `GlobalSearchModal.test.tsx`, `SearchBox.test.tsx` |
| R-005 | `useDictionary.ts`, `GlobalSearchContext.tsx`, `GlobalSearchModal.tsx`, `DraggableSearchTrigger.tsx` | `useDictionary.test.tsx`, `GlobalSearchModal.test.tsx`, `DraggableSearchTrigger.test.tsx` |
