/**
 * Dictionary DTOs
 * Spec 003 — Dictionary API (Public endpoints)
 * Validación con Zod para búsqueda y respuestas
 */

import { z } from 'zod';

/**
 * Query params para búsqueda de palabras
 */
export const SearchWordsQuerySchema = z.object({
  q: z.string().optional(), // query de búsqueda
  microcampoId: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[1-9]\d*$/.test(val), {
      message: 'El parámetro microcampoId debe ser un entero positivo',
    })
    .transform((val) => (val ? BigInt(val) : undefined)),
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1)),
  limit: z
    .string()
    .optional()
    .transform((val) => {
      const parsed = val ? parseInt(val, 10) : 20;
      return Math.min(parsed, 100); // máximo 100 items por página
    }),
  orderBy: z.enum(['namtrik', 'espanol', 'recent']).optional().default('namtrik'),
});

export type SearchWordsQuery = z.infer<typeof SearchWordsQuerySchema>;

/**
 * Path params para obtener palabra o campo semántico por ID entero positivo
 */
export const WordIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, 'El identificador debe ser un entero positivo')
    .transform((val) => BigInt(val)),
});

export type WordIdParam = z.infer<typeof WordIdParamSchema>;
