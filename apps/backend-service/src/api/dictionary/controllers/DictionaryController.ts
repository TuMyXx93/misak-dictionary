/**
 * DictionaryController
 * Spec 003 — Dictionary API
 * Controlador para endpoints públicos del diccionario
 */

import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { GetHomeSlotsUseCase } from '../../../application/use-cases/dictionary/GetHomeSlotsUseCase.js';
import type { GetSemanticFieldsUseCase } from '../../../application/use-cases/dictionary/GetSemanticFieldsUseCase.js';
import type { GetWordByIdUseCase } from '../../../application/use-cases/dictionary/GetWordByIdUseCase.js';
import type { SearchWordsUseCase } from '../../../application/use-cases/dictionary/SearchWordsUseCase.js';
import type { GetHomeHeroUseCase } from '../../../application/use-cases/home/GetHomeHeroUseCase.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { serializeBigInt as serializeBigIntSafe } from '../../../shared/utils/serializeBigInt.js';
import { toSlug } from '../../../shared/utils/slug.js';
import { SearchWordsQuerySchema, WordIdParamSchema } from '../dtos/DictionaryDto.js';

export class DictionaryController {
  constructor(
    private readonly searchWordsUseCase: SearchWordsUseCase,
    private readonly getWordByIdUseCase: GetWordByIdUseCase,
    private readonly getSemanticFieldsUseCase: GetSemanticFieldsUseCase,
    private readonly getHomeSlotsUseCase: GetHomeSlotsUseCase,
    private readonly getHomeHeroUseCase?: GetHomeHeroUseCase,
  ) {}

  /**
   * GET /api/dictionary/words/search
   * Búsqueda de palabras con filtros y paginación
   */
  async searchWords(request: FastifyRequest, reply: FastifyReply) {
    try {
      // Validar query params
      const parsed = SearchWordsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          code: 'INVALID_QUERY',
          message: 'Parámetros de búsqueda inválidos',
        });
      }
      const queryParams = parsed.data;

      // Ejecutar use case
      // biome-ignore lint/suspicious/noExplicitAny: serialización dinámica de modelos heredados y filtros
      const searchParams: any = {
        page: queryParams.page,
        limit: queryParams.limit,
        orderBy: queryParams.orderBy,
      };
      if (queryParams.q) searchParams.query = queryParams.q;
      if (queryParams.microcampoId) searchParams.microcampoId = queryParams.microcampoId;

      const result = await this.searchWordsUseCase.execute(searchParams);

      // Serializar BigInt a string para JSON (incluyendo medios y jerarquía anidada)
      const serializedData = serializeBigIntSafe(result.data);

      return reply.status(200).send({
        data: serializedData,
        pagination: result.pagination,
      });
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      request.log.error(error);
      return reply.status(500).send({ error: 'Error interno del servidor' });
    }
  }

  /**
   * GET /api/dictionary/words/modelo1/:id
   * Obtener palabra Modelo 1 por ID
   */
  async getWordModelo1ById(request: FastifyRequest, reply: FastifyReply) {
    try {
      // Validar path params
      const parsed = WordIdParamSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          code: 'INVALID_ID',
          message: 'El parámetro id debe ser un entero positivo',
        });
      }
      const { id } = parsed.data;

      // Ejecutar use case
      const word = await this.getWordByIdUseCase.executeModelo1(id);

      // Serializar BigInt a string
      const serializedWord = {
        ...word,
        id: word.id.toString(),
        // biome-ignore lint/suspicious/noExplicitAny: serialización dinámica de modelos heredados y filtros
        microcampos: word.microcampos?.map((rel: any) => ({
          ...rel,
          microcampoId: rel.microcampoId?.toString(),
          microcampo: {
            ...rel.microcampo,
            id: rel.microcampo.id.toString(),
            subcampoSemanticoId: rel.microcampo.subcampoSemanticoId?.toString(),
            subcampoSemantico: {
              ...rel.microcampo.subcampoSemantico,
              id: rel.microcampo.subcampoSemantico.id.toString(),
              campoSemanticoId: rel.microcampo.subcampoSemantico.campoSemanticoId?.toString(),
              campoSemantico: {
                ...rel.microcampo.subcampoSemantico.campoSemantico,
                id: rel.microcampo.subcampoSemantico.campoSemantico.id.toString(),
              },
            },
          },
        })),
      };

      return reply.status(200).send(serializedWord);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      request.log.error(error);
      return reply.status(500).send({ error: 'Error interno del servidor' });
    }
  }

  /**
   * GET /api/dictionary/words/modelo2/:id
   * Obtener palabra Modelo 2 por ID
   */
  async getWordModelo2ById(request: FastifyRequest, reply: FastifyReply) {
    try {
      // Validar path params
      const parsed = WordIdParamSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          code: 'INVALID_ID',
          message: 'El parámetro id debe ser un entero positivo',
        });
      }
      const { id } = parsed.data;

      // Ejecutar use case
      const word = await this.getWordByIdUseCase.executeModelo2(id);

      // Serializar BigInt a string
      const serializedWord = {
        ...word,
        id: word.id.toString(),
        // biome-ignore lint/suspicious/noExplicitAny: serialización dinámica de modelos heredados y filtros
        microcampos: word.microcampos?.map((rel: any) => ({
          ...rel,
          microcampoId: rel.microcampoId?.toString(),
          microcampo: {
            ...rel.microcampo,
            id: rel.microcampo.id.toString(),
            subcampoSemanticoId: rel.microcampo.subcampoSemanticoId?.toString(),
            subcampoSemantico: {
              ...rel.microcampo.subcampoSemantico,
              id: rel.microcampo.subcampoSemantico.id.toString(),
              campoSemanticoId: rel.microcampo.subcampoSemantico.campoSemanticoId?.toString(),
              campoSemantico: {
                ...rel.microcampo.subcampoSemantico.campoSemantico,
                id: rel.microcampo.subcampoSemantico.campoSemantico.id.toString(),
              },
            },
          },
        })),
      };

      return reply.status(200).send(serializedWord);
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      request.log.error(error);
      return reply.status(500).send({ error: 'Error interno del servidor' });
    }
  }

  /**
   * GET /api/dictionary/semantic-fields
   * Obtener jerarquía semántica completa
   */
  async getSemanticFields(request: FastifyRequest, reply: FastifyReply) {
    try {
      const query = request.query as { view?: string } | undefined;
      const fields =
        query?.view === 'summary'
          ? await this.getSemanticFieldsUseCase.executeSummary()
          : await this.getSemanticFieldsUseCase.execute();
      const serialized = this.serializeBigInt(fields);
      return this.sendCacheableJson(request, reply, this.enrichWithSlugs(serialized));
    } catch (error) {
      request.log.error(error);
      return reply.status(500).send({ error: 'Error interno del servidor' });
    }
  }

  /**
   * GET /api/dictionary/home-slots
   * Spec 004 / Spec 019 R-011: Obtener los slots activos del home con sus campos semánticos vinculados
   */
  async getHomeSlots(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const slots = await this.getHomeSlotsUseCase.execute();
      const serialized = this.serializeBigInt(slots);
      return this.sendCacheableJson(request, reply, serialized);
    } catch (error) {
      request.log.error(error);
      return reply.status(500).send({ error: 'Error interno del servidor' });
    }
  }

  /**
   * GET /api/dictionary/home-hero
   * Spec 017 R-010: Configuración global del Hero y slides públicos ratificados/vigentes (ETag + 304)
   */
  async getHomeHero(request: FastifyRequest, reply: FastifyReply) {
    try {
      if (!this.getHomeHeroUseCase) {
        return reply.status(501).send({ error: 'GetHomeHeroUseCase no configurado' });
      }
      const { config, slides, etag } = await this.getHomeHeroUseCase.execute();

      reply.header('ETag', etag);
      reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');

      const ifNoneMatch =
        typeof request.headers['if-none-match'] === 'string'
          ? request.headers['if-none-match']
          : undefined;
      if (ifNoneMatch) {
        const candidates = ifNoneMatch.split(',').map((token) => {
          const t = token.trim();
          return t.startsWith('W/') ? t.slice(2).trim() : t;
        });
        if (candidates.includes('*') || candidates.includes(etag)) {
          return reply.status(304).send();
        }
      }

      return reply.status(200).send({ config, slides });
    } catch (error) {
      request.log.error(error);
      return reply.status(500).send({ error: 'Error interno del servidor' });
    }
  }

  /**
   * GET /api/dictionary/semantic-fields/:id
   * Obtener un campo semántico específico con su jerarquía
   */
  async getSemanticFieldById(request: FastifyRequest, reply: FastifyReply) {
    try {
      const parsed = WordIdParamSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          code: 'INVALID_ID',
          message: 'El parámetro id debe ser un entero positivo',
        });
      }
      const { id } = parsed.data;
      const field = await this.getSemanticFieldsUseCase.executeById(id);

      if (!field) {
        return reply.status(404).send({ error: 'Campo semántico no encontrado' });
      }

      const serialized = this.serializeBigInt(field);
      return this.sendCacheableJson(request, reply, this.enrichWithSlugs(serialized));
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      request.log.error(error);
      return reply.status(500).send({ error: 'Error interno del servidor' });
    }
  }

  /**
   * GET /api/dictionary/semantic-fields/slug/:slug
   * Spec 003: campo por slug (rutas estables sin IDs numéricos)
   */
  async getSemanticFieldBySlug(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { slug } = request.params as { slug: string };
      const field = await this.getSemanticFieldsUseCase.executeBySlug(slug);

      if (!field) {
        return reply.status(404).send({ error: 'Campo semántico no encontrado' });
      }

      const serialized = this.serializeBigInt(field);
      return this.sendCacheableJson(request, reply, this.enrichWithSlugs(serialized));
    } catch (error) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      request.log.error(error);
      return reply.status(500).send({ error: 'Error interno del servidor' });
    }
  }

  private sendCacheableJson(
    request: FastifyRequest,
    reply: FastifyReply,
    payload: unknown,
  ): FastifyReply {
    const serialized = JSON.stringify(payload) ?? 'null';
    const digest = createHash('sha256').update(serialized).digest('hex').slice(0, 16);
    const etag = `"${digest}"`;

    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');

    const ifNoneMatch =
      typeof request.headers['if-none-match'] === 'string'
        ? request.headers['if-none-match']
        : undefined;
    if (ifNoneMatch) {
      const candidates = ifNoneMatch.split(',').map((token) => {
        const trimmed = token.trim();
        return trimmed.startsWith('W/') ? trimmed.slice(2).trim() : trimmed;
      });
      if (candidates.includes('*') || candidates.includes(etag)) {
        return reply.status(304).send();
      }
    }

    return reply.status(200).send(payload);
  }

  /**
   * Garantiza que cada nodo jerárquico exponga un slug derivado cuando no esté
   * presente en registros anidados o heredados.
   */
  private enrichWithSlugs(node: unknown): unknown {
    if (Array.isArray(node)) return node.map((n) => this.enrichWithSlugs(n));
    if (node && typeof node === 'object') {
      const out: {
        slug?: unknown;
        namtrikTermino?: unknown;
        palabra?: unknown;
        [key: string]: unknown;
      } = { ...(node as Record<string, unknown>) };
      if (!out.slug && typeof out.namtrikTermino === 'string')
        out.slug = toSlug(out.namtrikTermino);
      for (const key of Object.keys(out)) {
        if (['subcampos', 'microcampos', 'subniveles', 'palabrasM1', 'sentidos'].includes(key)) {
          out[key] = this.enrichWithSlugs(out[key]);
        }
      }
      // En puentes palabra↔microcampo, enriquecer la palabra hija
      if (out.palabra && typeof out.palabra === 'object') {
        out.palabra = this.enrichWithSlugs(out.palabra);
      }
      return out;
    }
    return node;
  }

  private serializeBigInt(obj: unknown): unknown {
    if (obj === null || obj === undefined) return obj;
    if (typeof obj === 'bigint') return obj.toString();
    if (Array.isArray(obj)) return obj.map((item) => this.serializeBigInt(item));
    if (typeof obj === 'object') {
      const record = obj as Record<string, unknown>;
      const result: Record<string, unknown> = {};
      for (const key in record) {
        if (Object.hasOwn(record, key)) {
          result[key] = this.serializeBigInt(record[key]);
        }
      }
      return result;
    }
    return obj;
  }
}
