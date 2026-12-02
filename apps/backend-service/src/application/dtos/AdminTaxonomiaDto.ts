/**
 * AdminTaxonomiaDto
 * Spec 012 v0.2.0 — DTOs y esquemas de validación Zod para la gestión taxonómica administrativa:
 * Creación, edición y eliminación jerárquicamente protegida (409 Conflict) de
 * Campos (Nivel 1), Subcampos (Nivel 2), Microcampos (Nivel 3) y Subniveles (Nivel 4+).
 */

import { z } from 'zod';

const SAFE_LEGACY_IMAGEN_REGEX = /^\/(?:api\/media|brand)\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]+$/;
const UNSAFE_SCHEME_REGEX = /^(?:javascript|data|vbscript|file|https?):/i;

export const SafeLegacyImagenSchema = z
  .string()
  .refine(
    (val) => {
      const trimmed = val.trim();
      if (trimmed === '') return true;
      if (UNSAFE_SCHEME_REGEX.test(trimmed) || trimmed.startsWith('//') || trimmed.includes('..')) {
        return false;
      }
      return SAFE_LEGACY_IMAGEN_REGEX.test(trimmed);
    },
    {
      message:
        'La ruta de imagen debe ser una ruta interna válida (/api/media/... o /brand/...) sin esquemas inseguros ni URLs externas',
    },
  )
  .optional()
  .nullable();

export const CreateCampoSchema = z.object({
  codigo: z.string().min(1, 'El código es requerido').max(20),
  slug: z.string().min(1, 'El slug es requerido').max(50),
  namtrikTermino: z.string().min(1, 'El término en Namtrik es requerido'),
  namtrikDescripcion: z.string().optional().nullable(),
  namtrikAudio: z.string().optional().nullable(),
  espanolTermino: z.string().min(1, 'El término en castellano es requerido'),
  espanolDescripcion: z.string().optional().nullable(),
  espanolAudio: z.string().optional().nullable(),
  imagen: SafeLegacyImagenSchema,
  posicion: z.number().int().default(0),
});

export const UpdateCampoSchema = z.object({
  namtrikTermino: z.string().min(1).optional(),
  namtrikDescripcion: z.string().optional().nullable(),
  namtrikAudio: z.string().optional().nullable(),
  espanolTermino: z.string().min(1).optional(),
  espanolDescripcion: z.string().optional().nullable(),
  espanolAudio: z.string().optional().nullable(),
  imagen: SafeLegacyImagenSchema,
  posicion: z.number().int().optional(),
  version: z.number().int().min(1).optional(),
});

export const CreateSubcampoSchema = z.object({
  campoSemanticoId: z.string().regex(/^\d+$/, 'ID de campo semántico inválido'),
  codigo: z.string().min(1, 'El código es requerido').max(30),
  slug: z.string().min(1, 'El slug es requerido').max(60),
  namtrikTermino: z.string().min(1, 'El término en Namtrik es requerido'),
  namtrikDescripcion: z.string().optional().nullable(),
  namtrikAudio: z.string().optional().nullable(),
  espanolTermino: z.string().min(1, 'El término en castellano es requerido'),
  espanolDescripcion: z.string().optional().nullable(),
  espanolAudio: z.string().optional().nullable(),
  imagen: SafeLegacyImagenSchema,
  posicion: z.number().int().default(0),
});

export const UpdateSubcampoSchema = z.object({
  namtrikTermino: z.string().min(1).optional(),
  namtrikDescripcion: z.string().optional().nullable(),
  namtrikAudio: z.string().optional().nullable(),
  espanolTermino: z.string().min(1).optional(),
  espanolDescripcion: z.string().optional().nullable(),
  espanolAudio: z.string().optional().nullable(),
  imagen: SafeLegacyImagenSchema,
  posicion: z.number().int().optional(),
  version: z.number().int().min(1).optional(),
});

export const CreateMicrocampoSchema = z.object({
  subcampoSemanticoId: z.string().regex(/^\d+$/, 'ID de subcampo semántico inválido'),
  padreId: z.string().regex(/^\d+$/).optional().nullable(),
  codigo: z.string().min(1, 'El código es requerido').max(40),
  slug: z.string().min(1, 'El slug es requerido').max(80),
  namtrikTermino: z.string().optional().nullable(),
  namtrikDescripcion: z.string().optional().nullable(),
  namtrikAudio: z.string().optional().nullable(),
  espanolTermino: z.string().min(1, 'El término en castellano es requerido'),
  espanolDescripcion: z.string().optional().nullable(),
  espanolAudio: z.string().optional().nullable(),
  imagen: SafeLegacyImagenSchema,
  posicion: z.number().int().default(0),
});

export const UpdateMicrocampoSchema = z.object({
  namtrikTermino: z.string().optional().nullable(),
  namtrikDescripcion: z.string().optional().nullable(),
  namtrikAudio: z.string().optional().nullable(),
  espanolTermino: z.string().min(1).optional(),
  espanolDescripcion: z.string().optional().nullable(),
  espanolAudio: z.string().optional().nullable(),
  imagen: SafeLegacyImagenSchema,
  posicion: z.number().int().optional(),
  version: z.number().int().min(1).optional(),
});

export const TaxonomyIdParamSchema = z.object({
  id: z.string().regex(/^\d+$/, 'ID numérico requerido'),
});

export const TaxonomyMediaNodeParamSchema = z.object({
  nivel: z.enum(['campo', 'subcampo', 'microcampo', 'subnivel']),
  id: z.string().regex(/^\d+$/, 'ID numérico de nodo requerido'),
});

export const TaxonomyMediaLinkParamSchema = TaxonomyMediaNodeParamSchema.extend({
  vinculoId: z.string().regex(/^\d+$/, 'ID numérico de vínculo requerido'),
});

export const AssignTaxonomyMediaSchema = z.object({
  medioId: z.string().regex(/^\d+$/, 'medioId numérico requerido'),
  rol: z.enum(['portada', 'galeria']),
  focalX: z.number().int().min(0).max(100).default(50),
  focalY: z.number().int().min(0).max(100).default(50),
  caption: z.string().trim().max(240).nullable().optional(),
  orden: z.number().int().min(0).optional(),
  nodeVersion: z.number().int().min(1).optional(),
});

export const UpdateTaxonomyMediaSchema = z.object({
  rol: z.enum(['portada', 'galeria']).optional(),
  focalX: z.number().int().min(0).max(100).optional(),
  focalY: z.number().int().min(0).max(100).optional(),
  caption: z.string().trim().max(240).nullable().optional(),
  version: z.number().int().min(1),
});

export const ReorderTaxonomyMediaSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().regex(/^\d+$/),
        orden: z.number().int().min(0),
        version: z.number().int().min(1),
      }),
    )
    .min(1),
});

export const OptionalTaxonomyMediaVersionSchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
});

export type AssignTaxonomyMediaDTO = z.infer<typeof AssignTaxonomyMediaSchema>;
export type UpdateTaxonomyMediaDTO = z.infer<typeof UpdateTaxonomyMediaSchema>;
export type ReorderTaxonomyMediaDTO = z.infer<typeof ReorderTaxonomyMediaSchema>;

export type CreateCampoDTO = z.infer<typeof CreateCampoSchema>;
export type UpdateCampoDTO = z.infer<typeof UpdateCampoSchema>;
export type CreateSubcampoDTO = z.infer<typeof CreateSubcampoSchema>;
export type UpdateSubcampoDTO = z.infer<typeof UpdateSubcampoSchema>;
export type CreateMicrocampoDTO = z.infer<typeof CreateMicrocampoSchema>;
export type UpdateMicrocampoDTO = z.infer<typeof UpdateMicrocampoSchema>;
