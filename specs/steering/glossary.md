---
id: glossary
version: 1.1.0
status: active
cultural-gate: true
description: >
  Vocabulario de dominio verificado contra src/constants/semanticFields.ts.
  Los nombres Misak son contrato cultural: cambiarlos requiere gate de
  ratificación comunitaria (Constitución C1.1).
---

# Steering — Glosario de Dominio

## Jerarquía de contenidos

| Término (código)                   | Definición                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `semantic field` / campo semántico | Unidad temática de primer nivel del diccionario (6 campos activos con contenido real, extensible a `N` conforme se incorpore corpus ratificado). Es la navegación primaria del sitio junto a la búsqueda. |
| `subfield` / subcampo              | Subdivisión de un campo semántico (opcional; un campo plano como `Tusrmera` puede alojar términos directos).                                                                                                    |
| `microfield` / microcampo          | Subdivisión de un subcampo; contiene términos o subniveles.                                                                                                                                                     |
| `term` / término                   | Unidad léxica con par Misak → español, ejemplo de uso y parte del discurso.                                                                                                                                     |

## Campos semánticos activos (fuente: `data/taxonomy/v1/taxonomia.yaml` y `src/constants/semanticFields.ts`)

| `id` / `slug`   | Código | Nombre Misak  | Español              |
| --------------- | ------ | ------------- | -------------------- |
| `ya`            | `C1`   | Ya            | La casa              |
| `ya-tul`        | `C2`   | Ya tul        | La huerta            |
| `tra-tul`       | `C3`   | Tra tul       | La huerta lejana     |
| `kau-ushamera`  | `C4`   | Kau ushamera  | Los animales originarios |
| `tusrmera`      | `C5`   | Tusrmera      | Las plantas          |
| `namui-nu-piro` | `C6`   | Namui nu pirɵ | Nuestro territorio   |

> Cualquier cambio a esta tabla o la incorporación de futuros campos (`Namui nu isuik`, `Srɵ wammera`, etc.) requiere evidencia de ratificación comunitaria registrada en la spec y un `/gate-cultural` pasado (Constitución `C1.1`). Spec 019 retiró los slots sin corpus real y dejó la constelación extensible a `N` campos.

## Términos técnicos del proyecto

| Término                | Definición                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| SDD                    | Spec-Driven Development: las specs versionadas son la fuente de verdad; el código las implementa. |
| EARS                   | Easy Approach to Requirements Syntax — notación de requisitos usada en `spec.md`.                 |
| Criterio de aceptación | Escenario Gherkin verifica un requisito; debe tener test vinculado.                               |
| Gate                   | Puerta de validación obligatoria (`version-gate`, `docs-gate`, `merge-gate`, `gate-cultural`).    |
| WIP                    | Trabajo en el working tree aún no commiteado; se reporta en gates pero no bloquea docs nuevas.    |
| Steering               | Contexto técnico estable (stack, convenciones, glosario) aplicable a toda spec.                   |
| `LazyImage`            | Componente único obligatorio para imágenes (Constitución C3.3).                                   |

## Convenciones de escritura

- En UI, el nombre Misak aparece en posición primaria; el español como apoyo.
- Los textos usan español neutro; los nombres propios Misak conservan su forma
  ratificada (p. ej. «Srɵ Wammera», con ɵ).
