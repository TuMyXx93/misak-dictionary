---
id: 022-formato-inline-negrilla-cursiva-y-editor-admin
spec: ./spec.md
plan: ./plan.md
version: 0.1.0
status: done
created: 2026-12-13
updated: 2026-12-13
---

# Tareas Atómicas — 022 Formato Inline Negrilla/Cursiva, `.xlsm` y Editor `/admin`

> [!NOTE]
> Aprobado para ejecución secuencial TDD (`T-001`..`T-015`).

| ID | Tarea | Requisito | Agente | Estado |
| --- | --- | --- | --- | --- |
| T-001 | Aprobar `spec.md`/`plan.md`/`tasks.md` (`draft` → `approved`) tras revisión humana, ejecutar `/version-gate` y crear rama `feat/022-formato-inline-negrilla-cursiva-y-editor-admin` desde `dev` | R-001..R-007 | `architect` | done |
| T-002 | Evolucionar `namtrikInlineTokenizer.ts` (`language: 'spanish' \| 'namtrik'`, `**`/`_`/`**_`/`_**`, `stripInlineFormatting`, `export escapeRegExp`) y `NamtrikInlineText.tsx` (`font-bold` `700`, `0` `dangerouslySetInnerHTML`) | R-001 | `frontend` | done |
| T-003 | Ampliar tests TDD en `namtrikInlineTokenizer.test.ts` y `NamtrikInlineText.test.tsx` (modos `namtrik`/`spanish`, combinaciones, `snake_case`, XSS, `stripInlineFormatting`, `escapeRegExp`) | R-001 | `tester` | done |
| T-004 | Integrar `<NamtrikInlineText language="namtrik" />`, `stripInlineFormatting` en `aria-label`/`alt`/`lema` y `escapeRegExp` compartido en vistas públicas (`TermRow`, `SearchBox`, `FieldHero`, `SubfieldCard`, `MicrofieldCard`, `MicrofieldSubnivel`, `CamposIndex`, `CulturalMediaLightbox`, `CulturalResourceRegistry`, `mediaUrl`) | R-002, R-007 | `frontend` | done |
| T-005 | Actualizar tests colocados de vistas públicas (`TermRow.test.tsx`, `SearchBox.test.tsx`, `CulturalMediaLightbox.test.tsx` y vistas con `descriptionMisak`) validando `language="namtrik"` y atributos accesibles limpios | R-002 | `tester` | done |
| T-006 | Implementar helper puro `apps/web-client/src/utils/inlineFormatEditor.ts` (`applyInlineFormat`: toggle en selección, recorte de espacios periféricos móvil, forma canónica `**_texto_**` y cursor centrado sin selección) | R-003 | `frontend` | done |
| T-007 | Crear suite TDD `apps/web-client/src/utils/inlineFormatEditor.test.ts` cubriendo selección activa, doble toque móvil, pares vacíos y combinación negrita+cursiva | R-003 | `tester` | done |
| T-008 | Evolucionar `CampoNamtrik.tsx` con `language?: 'namtrik' \| 'spanish'` y `formatting?: 'none' \| 'italic' \| 'full'`, `role="toolbar"`, `preventDefault` en `pointerdown`/`mousedown` (incl. `[ɵ][Ɵ]`), caché de selección, atajos `Ctrl/Cmd+B`/`I`, tap targets `>= 44px` y vista previa viva | R-003 | `frontend` | done |
| T-009 | Ampliar `CampoNamtrik.test.tsx` validando los 3 modos (`none`, `italic`, `full`), ambos idiomas, atajos, bloqueo de `Ctrl/Cmd+B` en `italic`, preservación de foco táctil, tap targets y vista previa | R-003 | `tester` | done |
| T-010 | Cablear la matriz editorial en `/admin`: `SentidoEditorPage.tsx` (`4` `full`, `2` `italic`, resto `none`), `TaxonomiaAdminPage.tsx` (`2` `full`), `AdminMediaUploadModal.tsx` (`2` `full`) y `AdminMediaEditModal.tsx` (`2` `full`) | R-004 | `frontend` | done |
| T-011 | Actualizar tests de formularios `/admin` (`SentidoEditorPage.test.tsx`, `TaxonomiaAdminPage.test.tsx`, `AdminMediaUploadModal.test.tsx`, `AdminMediaEditModal.test.tsx`) verificando controles exactos por modo | R-004 | `tester` | done |
| T-012 | Implementar `stripInlineFormatting` en `apps/backend-service/src/shared/utils/namtrik.ts` y ajustar comparaciones `espanol_glosa` + `buildSearchExcerpt` en `PalabraRepository.ts`, `ListSentidosAdminUseCase.ts` y `equivalenciasBilingues.ts` con `0` migraciones SQL | R-005 | `backend` | done |
| T-013 | Evolucionar `ooxmlWorkbookReader.ts` (`columnasFormateadas` para `<b/>`/`<i/>`/`<b/><i/>` con fusión de runs, `val="0"`/`false` y limpieza de bordes) y `lexiconParser.ts` (campos descriptivos, `nombreCientifico` limpio y `espanolGlosa` sin `**`) | R-006 | `backend` | done |
| T-014 | Añadir tests TDD backend en `PalabraRepository.test.ts`, `ooxmlWorkbookReader.test.ts`, `lexiconParser.test.ts` y `equivalenciasBilingues`/`namtrik` (más caso de integración PG 18 con `_cursiva_` y `**negrita**`) | R-005, R-006 | `tester` | done |
| T-015 | Añadir verificación *lean* en `.opencode/agents/reviewer.md`, ejecutar `pnpm agents:sync` + `pnpm agents:check`, validar `pnpm run ci`, `vitest`, `build`, `check-bundle-size.mjs`, `0` cambios en `data/`/`migrations/` y `0 B` extra en fuentes, rellenar `Trazabilidad` y pasar `@reviewer` read-only | R-007 | `reviewer` | done |
