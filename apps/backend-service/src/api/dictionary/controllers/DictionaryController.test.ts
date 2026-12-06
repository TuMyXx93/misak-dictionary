/**
 * DictionaryController Integration Tests
 * Spec 003 — Dictionary API
 * Tests de integración para endpoints públicos del diccionario
 */

import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetHomeSlotsUseCase } from '../../../application/use-cases/dictionary/GetHomeSlotsUseCase.js';
import type { GetSemanticFieldsUseCase } from '../../../application/use-cases/dictionary/GetSemanticFieldsUseCase.js';
import type { GetWordByIdUseCase } from '../../../application/use-cases/dictionary/GetWordByIdUseCase.js';
import type { SearchWordsUseCase } from '../../../application/use-cases/dictionary/SearchWordsUseCase.js';
import type { GetHomeHeroUseCase } from '../../../application/use-cases/home/GetHomeHeroUseCase.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { DictionaryController } from './DictionaryController.js';

describe('DictionaryController Integration Tests', () => {
  let app: FastifyInstance;
  let mockSearchWordsExecute: ReturnType<typeof vi.fn>;
  let mockGetWordByIdExecuteModelo1: ReturnType<typeof vi.fn>;
  let mockGetWordByIdExecuteModelo2: ReturnType<typeof vi.fn>;
  let mockGetSemanticFieldsExecute: ReturnType<typeof vi.fn>;
  let mockGetSemanticFieldsSummaryExecute: ReturnType<typeof vi.fn>;
  let mockGetSemanticFieldsExecuteById: ReturnType<typeof vi.fn>;
  let mockGetSemanticFieldsExecuteBySlug: ReturnType<typeof vi.fn>;
  let mockGetHomeSlotsExecute: ReturnType<typeof vi.fn>;
  let mockGetHomeHeroExecute: ReturnType<typeof vi.fn>;

  // ========== MOCK DATA ==========

  const mockPaginatedResult = {
    data: [
      {
        id: BigInt(1),
        namtrikTermino: 'misak',
        espanolTermino: 'gente',
        namtrikDescripcion: 'Pueblo originario',
        espanolDescripcion: 'Pueblo indígena del Cauca',
        microcampos: [
          {
            microcampoId: BigInt(10),
            microcampo: {
              id: BigInt(10),
              namtrikTermino: 'identidad',
              espanolTermino: 'identidad',
              subcampoSemanticoId: BigInt(5),
            },
          },
        ],
      },
    ],
    pagination: {
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    },
  };

  const mockWordModelo1 = {
    id: BigInt(1),
    namtrikTermino: 'misak',
    espanolTermino: 'gente',
    namtrikDescripcion: 'Pueblo originario',
    espanolDescripcion: 'Pueblo indígena del Cauca',
    namtrikAudio: null,
    espanolAudio: null,
    imagen: null,
    microcampos: [
      {
        microcampoId: BigInt(10),
        microcampo: {
          id: BigInt(10),
          namtrikTermino: 'identidad',
          espanolTermino: 'identidad',
          subcampoSemanticoId: BigInt(5),
          subcampoSemantico: {
            id: BigInt(5),
            namtrikTermino: 'cultura',
            espanolTermino: 'cultura',
            campoSemanticoId: BigInt(2),
            campoSemantico: {
              id: BigInt(2),
              namtrikTermino: 'sociedad',
              espanolTermino: 'sociedad',
            },
          },
        },
      },
    ],
  };

  const mockWordModelo2 = {
    id: BigInt(2),
    namtrikTermino: 'ñimak',
    espanolTermino: '¿Cómo estás?',
    microcampos: [
      {
        microcampoId: BigInt(10),
        microcampo: {
          id: BigInt(10),
          namtrikTermino: 'saludos',
          espanolTermino: 'saludos',
          subcampoSemanticoId: BigInt(5),
          subcampoSemantico: {
            id: BigInt(5),
            namtrikTermino: 'convivencia',
            espanolTermino: 'convivencia',
            campoSemanticoId: BigInt(2),
            campoSemantico: {
              id: BigInt(2),
              namtrikTermino: 'sociedad',
              espanolTermino: 'sociedad',
            },
          },
        },
      },
    ],
  };

  const mockSemanticFieldsHierarchy = [
    {
      id: BigInt(1),
      namtrikTermino: 'naturaleza',
      espanolTermino: 'naturaleza',
      subcampos: [
        {
          id: BigInt(10),
          namtrikTermino: 'animales',
          espanolTermino: 'animales',
          microcampos: [
            {
              id: BigInt(100),
              namtrikTermino: 'aves',
              espanolTermino: 'aves',
            },
          ],
        },
      ],
    },
  ];

  const mockSingleSemanticField = {
    id: BigInt(1),
    namtrikTermino: 'naturaleza',
    espanolTermino: 'naturaleza',
    subcampos: [
      {
        id: BigInt(10),
        namtrikTermino: 'animales',
        espanolTermino: 'animales',
      },
    ],
  };

  beforeEach(async () => {
    // 1. Crear funciones mock
    mockSearchWordsExecute = vi.fn();
    mockGetWordByIdExecuteModelo1 = vi.fn();
    mockGetWordByIdExecuteModelo2 = vi.fn();
    mockGetSemanticFieldsExecute = vi.fn();
    mockGetSemanticFieldsSummaryExecute = vi.fn();
    mockGetSemanticFieldsExecuteById = vi.fn();
    mockGetSemanticFieldsExecuteBySlug = vi.fn();
    mockGetHomeSlotsExecute = vi.fn();
    mockGetHomeHeroExecute = vi.fn();

    // 2. Crear mock use cases
    const mockSearchWordsUseCase = {
      execute: mockSearchWordsExecute,
    } as unknown as SearchWordsUseCase;
    const mockGetWordByIdUseCase = {
      executeModelo1: mockGetWordByIdExecuteModelo1,
      executeModelo2: mockGetWordByIdExecuteModelo2,
    } as unknown as GetWordByIdUseCase;
    const mockGetSemanticFieldsUseCase = {
      execute: mockGetSemanticFieldsExecute,
      executeSummary: mockGetSemanticFieldsSummaryExecute,
      executeById: mockGetSemanticFieldsExecuteById,
      executeBySlug: mockGetSemanticFieldsExecuteBySlug,
    } as unknown as GetSemanticFieldsUseCase;
    const mockGetHomeSlotsUseCase = {
      execute: mockGetHomeSlotsExecute,
    } as unknown as GetHomeSlotsUseCase;
    const mockGetHomeHeroUseCase = {
      execute: mockGetHomeHeroExecute,
    } as unknown as GetHomeHeroUseCase;

    // 3. Crear controller con use cases mockeados
    const controller = new DictionaryController(
      mockSearchWordsUseCase,
      mockGetWordByIdUseCase,
      mockGetSemanticFieldsUseCase,
      mockGetHomeSlotsUseCase,
      mockGetHomeHeroUseCase,
    );

    // 4. Crear instancia Fastify y registrar rutas manualmente
    app = Fastify({ logger: false });
    app.get('/words/search', controller.searchWords.bind(controller));
    app.get('/words/modelo1/:id', controller.getWordModelo1ById.bind(controller));
    app.get('/words/modelo2/:id', controller.getWordModelo2ById.bind(controller));
    app.get('/semantic-fields', controller.getSemanticFields.bind(controller));
    app.get('/semantic-fields/slug/:slug', controller.getSemanticFieldBySlug.bind(controller));
    app.get('/semantic-fields/:id', controller.getSemanticFieldById.bind(controller));
    app.get('/home-slots', controller.getHomeSlots.bind(controller));
    app.get('/home-hero', controller.getHomeHero.bind(controller));
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    vi.clearAllMocks();
  });

  // ========== GET /words/search ==========

  describe('GET /words/search', () => {
    it('debería retornar resultados paginados con BigInt serializado', async () => {
      // Arrange
      mockSearchWordsExecute.mockResolvedValue(mockPaginatedResult);

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/words/search',
        query: { q: 'misak', page: '1', limit: '20' },
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.data).toBeDefined();
      expect(body.data).toHaveLength(1);
      expect(body.data[0].id).toBe('1');
      expect(body.data[0].namtrikTermino).toBe('misak');
      expect(body.data[0].microcampos[0].microcampoId).toBe('10');
      expect(body.data[0].microcampos[0].microcampo.id).toBe('10');
      expect(body.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      });
    });

    it('debería pasar los query params correctamente al use case', async () => {
      // Arrange
      mockSearchWordsExecute.mockResolvedValue({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      });

      // Act
      await app.inject({
        method: 'GET',
        url: '/words/search',
        query: {
          q: 'agua',
          microcampoId: '5',
          page: '2',
          limit: '10',
          orderBy: 'espanol',
        },
      });

      // Assert
      expect(mockSearchWordsExecute).toHaveBeenCalledTimes(1);
      const callArgs = mockSearchWordsExecute.mock.calls[0][0];
      expect(callArgs.query).toBe('agua');
      expect(callArgs.microcampoId).toBe(BigInt(5));
      expect(callArgs.page).toBe(2);
      expect(callArgs.limit).toBe(10);
      expect(callArgs.orderBy).toBe('espanol');
    });

    it('debería retornar 400 INVALID_QUERY si microcampoId no es un entero positivo', async () => {
      for (const badMicrocampoId of ['abc', '0', '-5']) {
        const response = await app.inject({
          method: 'GET',
          url: '/words/search',
          query: { microcampoId: badMicrocampoId },
        });

        expect(response.statusCode).toBe(400);
        expect(JSON.parse(response.body)).toMatchObject({ code: 'INVALID_QUERY' });
      }
      expect(mockSearchWordsExecute).not.toHaveBeenCalled();
    });

    it('debería manejar AppError del use case correctamente', async () => {
      // Arrange
      mockSearchWordsExecute.mockRejectedValue(
        new AppError('Parámetros de búsqueda inválidos', 400),
      );

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/words/search',
        query: { q: 'misak' },
      });

      // Assert
      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Parámetros de búsqueda inválidos');
    });

    it('debería retornar 500 ante errores inesperados', async () => {
      // Arrange
      mockSearchWordsExecute.mockRejectedValue(new Error('Database connection failed'));

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/words/search',
        query: { q: 'misak' },
      });

      // Assert
      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Error interno del servidor');
    });

    it('GET /semantic-fields?view=summary invoca executeSummary() sin devolver sentidos', async () => {
      mockGetSemanticFieldsSummaryExecute.mockResolvedValue([
        {
          id: BigInt(1),
          codigo: 'C1',
          slug: 'ya',
          namtrikTermino: 'Ya',
          espanolTermino: 'La casa',
          portada: null,
          _count: { subcampos: 2 },
        },
      ]);

      const response = await app.inject({
        method: 'GET',
        url: '/semantic-fields?view=summary',
      });

      expect(response.statusCode).toBe(200);
      expect(mockGetSemanticFieldsSummaryExecute).toHaveBeenCalledTimes(1);
      expect(mockGetSemanticFieldsExecute).not.toHaveBeenCalled();
      const body = JSON.parse(response.body);
      expect(body[0].id).toBe('1');
      expect(body[0].portada).toBeNull();
    });
  });

  // ========== GET /words/modelo1/:id ==========

  describe('GET /words/modelo1/:id', () => {
    it('debería retornar palabra Modelo 1 con BigInt serializado', async () => {
      // Arrange
      mockGetWordByIdExecuteModelo1.mockResolvedValue(mockWordModelo1);

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/words/modelo1/1',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe('1');
      expect(body.namtrikTermino).toBe('misak');
      expect(body.microcampos[0].microcampoId).toBe('10');
      expect(body.microcampos[0].microcampo.id).toBe('10');
      expect(body.microcampos[0].microcampo.subcampoSemanticoId).toBe('5');
      expect(body.microcampos[0].microcampo.subcampoSemantico.id).toBe('5');
      expect(body.microcampos[0].microcampo.subcampoSemantico.campoSemanticoId).toBe('2');
      expect(body.microcampos[0].microcampo.subcampoSemantico.campoSemantico.id).toBe('2');
    });

    it('debería manejar AppError 404 cuando la palabra no existe', async () => {
      // Arrange
      mockGetWordByIdExecuteModelo1.mockRejectedValue(new AppError('Palabra no encontrada', 404));

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/words/modelo1/999',
      });

      // Assert
      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Palabra no encontrada');
    });

    it('debería retornar 500 ante error inesperado', async () => {
      // Arrange
      mockGetWordByIdExecuteModelo1.mockRejectedValue(new Error('Connection lost'));

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/words/modelo1/1',
      });

      // Assert
      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Error interno del servidor');
    });

    it('GET /semantic-fields?view=summary invoca executeSummary() sin devolver sentidos', async () => {
      mockGetSemanticFieldsSummaryExecute.mockResolvedValue([
        {
          id: BigInt(1),
          codigo: 'C1',
          slug: 'ya',
          namtrikTermino: 'Ya',
          espanolTermino: 'La casa',
          portada: null,
          _count: { subcampos: 2 },
        },
      ]);

      const response = await app.inject({
        method: 'GET',
        url: '/semantic-fields?view=summary',
      });

      expect(response.statusCode).toBe(200);
      expect(mockGetSemanticFieldsSummaryExecute).toHaveBeenCalledTimes(1);
      expect(mockGetSemanticFieldsExecute).not.toHaveBeenCalled();
      const body = JSON.parse(response.body);
      expect(body[0].id).toBe('1');
      expect(body[0].portada).toBeNull();
    });
  });

  // ========== GET /words/modelo2/:id ==========

  describe('GET /words/modelo2/:id', () => {
    it('debería retornar palabra Modelo 2 con BigInt serializado', async () => {
      // Arrange
      mockGetWordByIdExecuteModelo2.mockResolvedValue(mockWordModelo2);

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/words/modelo2/2',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe('2');
      expect(body.namtrikTermino).toBe('ñimak');
      expect(body.microcampos[0].microcampoId).toBe('10');
      expect(body.microcampos[0].microcampo.subcampoSemantico.campoSemantico.id).toBe('2');
    });
  });

  // ========== GET /semantic-fields ==========

  describe('GET /semantic-fields', () => {
    it('debería retornar jerarquía semántica serializada', async () => {
      // Arrange
      mockGetSemanticFieldsExecute.mockResolvedValue(mockSemanticFieldsHierarchy);

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/semantic-fields',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe('1');
      expect(body[0].namtrikTermino).toBe('naturaleza');
      expect(body[0].subcampos[0].id).toBe('10');
      expect(body[0].subcampos[0].microcampos[0].id).toBe('100');
    });

    it('debería retornar 500 ante error inesperado', async () => {
      // Arrange
      mockGetSemanticFieldsExecute.mockRejectedValue(new Error('Database timeout'));

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/semantic-fields',
      });

      // Assert
      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Error interno del servidor');
    });

    it('GET /semantic-fields?view=summary invoca executeSummary() sin devolver sentidos', async () => {
      mockGetSemanticFieldsSummaryExecute.mockResolvedValue([
        {
          id: BigInt(1),
          codigo: 'C1',
          slug: 'ya',
          namtrikTermino: 'Ya',
          espanolTermino: 'La casa',
          portada: null,
          _count: { subcampos: 2 },
        },
      ]);

      const response = await app.inject({
        method: 'GET',
        url: '/semantic-fields?view=summary',
      });

      expect(response.statusCode).toBe(200);
      expect(mockGetSemanticFieldsSummaryExecute).toHaveBeenCalledTimes(1);
      expect(mockGetSemanticFieldsExecute).not.toHaveBeenCalled();
      const body = JSON.parse(response.body);
      expect(body[0].id).toBe('1');
      expect(body[0].portada).toBeNull();
    });
  });

  // ========== GET /semantic-fields/:id ==========

  describe('GET /semantic-fields/:id', () => {
    it('debería retornar 400 INVALID_ID ante identificadores no numéricos o no positivos sin consultar Prisma', async () => {
      for (const invalidId of ['ya', '0', '-5', '1.5']) {
        const response = await app.inject({
          method: 'GET',
          url: `/semantic-fields/${invalidId}`,
        });

        expect(response.statusCode).toBe(400);
        const body = JSON.parse(response.body);
        expect(body.code).toBe('INVALID_ID');
        expect(body.message).toContain('entero positivo');
      }
      expect(mockGetSemanticFieldsExecuteById).not.toHaveBeenCalled();
    });

    it('debería retornar 404 cuando el campo semántico no existe', async () => {
      // Arrange
      mockGetSemanticFieldsExecuteById.mockResolvedValue(null);

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/semantic-fields/999',
      });

      // Assert
      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Campo semántico no encontrado');
    });

    it('debería retornar campo semántico serializado cuando existe', async () => {
      // Arrange
      mockGetSemanticFieldsExecuteById.mockResolvedValue(mockSingleSemanticField);

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/semantic-fields/1',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe('1');
      expect(body.namtrikTermino).toBe('naturaleza');
      expect(body.slug).toBe('naturaleza');
      expect(body.subcampos).toHaveLength(1);
      expect(body.subcampos[0].id).toBe('10');
      expect(body.subcampos[0].slug).toBe('animales');
    });
  });

  // ========== GET /home-slots ==========

  describe('GET /home-slots', () => {
    it('debería retornar 200 con los slots serializados correctamente', async () => {
      // Arrange
      const mockSlots = [
        {
          id: BigInt(1),
          clave: 'ya',
          etiqueta: 'Ya',
          posicion: 1,
          campo: {
            id: BigInt(10),
            codigo: 'C1',
            slug: 'ya',
            namtrikTermino: 'Ya',
            espanolTermino: 'La casa',
            espanolDescripcion: 'El hogar',
          },
        },
        {
          id: BigInt(5),
          clave: 'namui-nu-piro',
          etiqueta: 'Namui Nu Pirɵ',
          posicion: 5,
          campo: null,
        },
      ];
      mockGetHomeSlotsExecute.mockResolvedValue(mockSlots);

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/home-slots',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveLength(2);
      expect(body[0].id).toBe('1');
      expect(body[0].clave).toBe('ya');
      expect(body[0].campo.id).toBe('10');
      expect(body[0].campo.codigo).toBe('C1');
      expect(body[1].id).toBe('5');
      expect(body[1].campo).toBeNull();
    });

    it('debería retornar 500 si el caso de uso falla', async () => {
      // Arrange
      mockGetHomeSlotsExecute.mockRejectedValue(new Error('DB error'));

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/home-slots',
      });

      // Assert
      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Error interno del servidor');
    });

    it('GET /semantic-fields?view=summary invoca executeSummary() sin devolver sentidos', async () => {
      mockGetSemanticFieldsSummaryExecute.mockResolvedValue([
        {
          id: BigInt(1),
          codigo: 'C1',
          slug: 'ya',
          namtrikTermino: 'Ya',
          espanolTermino: 'La casa',
          portada: null,
          _count: { subcampos: 2 },
        },
      ]);

      const response = await app.inject({
        method: 'GET',
        url: '/semantic-fields?view=summary',
      });

      expect(response.statusCode).toBe(200);
      expect(mockGetSemanticFieldsSummaryExecute).toHaveBeenCalledTimes(1);
      expect(mockGetSemanticFieldsExecute).not.toHaveBeenCalled();
      const body = JSON.parse(response.body);
      expect(body[0].id).toBe('1');
      expect(body[0].portada).toBeNull();
    });
  });

  // ========== GET /home-hero ==========

  describe('GET /home-hero', () => {
    it('debería retornar 200 con ETag, Cache-Control público y payload de Hero', async () => {
      mockGetHomeHeroExecute.mockResolvedValue({
        config: {
          autoRotateEnabled: true,
          intervalSeconds: 8,
          transitionDurationMs: 700,
          transitionStyle: 'fade',
          pauseOnHoverOrFocus: true,
          showIndicators: true,
          showCreditsChip: true,
        },
        slides: [],
        etag: '"hero-abc123def456"',
      });

      const response = await app.inject({
        method: 'GET',
        url: '/home-hero',
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['etag']).toBe('"hero-abc123def456"');
      expect(response.headers['cache-control']).toBe(
        'public, max-age=60, stale-while-revalidate=300',
      );
      const body = JSON.parse(response.body);
      expect(body.slides).toEqual([]);
      expect(body.config.intervalSeconds).toBe(8);
    });

    it('debería retornar 304 Not Modified cuando If-None-Match coincide con el ETag', async () => {
      mockGetHomeHeroExecute.mockResolvedValue({
        config: {
          autoRotateEnabled: true,
          intervalSeconds: 8,
          transitionDurationMs: 700,
          transitionStyle: 'fade',
          pauseOnHoverOrFocus: true,
          showIndicators: true,
          showCreditsChip: true,
        },
        slides: [],
        etag: '"hero-match123"',
      });

      const response = await app.inject({
        method: 'GET',
        url: '/home-hero',
        headers: {
          'if-none-match': '"hero-match123"',
        },
      });

      expect(response.statusCode).toBe(304);
      expect(response.headers['etag']).toBe('"hero-match123"');
    });
  });

  // ========== HTTP Cache-Control + ETag / 304 (Spec 020 T-011 / R-006) ==========

  describe('Cache-Control y ETag determinista en endpoints públicos (Spec 020 T-011 / R-006)', () => {
    it('emite Cache-Control e ETag determinista y responde 304 en /home-slots, /semantic-fields y /semantic-fields/slug/:slug', async () => {
      mockGetHomeSlotsExecute.mockResolvedValue([
        {
          id: BigInt(1),
          clave: 'ya',
          etiqueta: 'La casa',
          campo: { id: BigInt(10), codigo: 'C1' },
        },
      ]);
      const slotsRes1 = await app.inject({ method: 'GET', url: '/home-slots' });
      const slotsRes2 = await app.inject({ method: 'GET', url: '/home-slots' });
      expect(slotsRes1.statusCode).toBe(200);
      expect(slotsRes1.headers['cache-control']).toBe(
        'public, max-age=60, stale-while-revalidate=300',
      );
      const slotsEtag = slotsRes1.headers['etag'];
      expect(slotsEtag).toMatch(/^"[a-f0-9]{16}"$/);
      expect(slotsRes2.headers['etag']).toBe(slotsEtag);

      const slots304 = await app.inject({
        method: 'GET',
        url: '/home-slots',
        headers: { 'if-none-match': `W/${slotsEtag}` },
      });
      expect(slots304.statusCode).toBe(304);

      // Distinto ETag entre ?view=summary, vista completa y efecto PUBLIC_ONLY_RATIFIED
      mockGetSemanticFieldsSummaryExecute.mockResolvedValue([
        { id: BigInt(1), codigo: 'C1', slug: 'ya', namtrikTermino: 'Ya', portada: null },
      ]);
      mockGetSemanticFieldsExecute.mockResolvedValueOnce(mockSemanticFieldsHierarchy);
      mockGetSemanticFieldsExecute.mockResolvedValueOnce([
        ...mockSemanticFieldsHierarchy,
        { id: BigInt(2), namtrikTermino: 'borrador', espanolTermino: 'borrador', subcampos: [] },
      ]);

      const summaryRes = await app.inject({
        method: 'GET',
        url: '/semantic-fields?view=summary',
      });
      const fullRatifiedRes = await app.inject({ method: 'GET', url: '/semantic-fields' });
      const fullWithDraftRes = await app.inject({ method: 'GET', url: '/semantic-fields' });

      expect(summaryRes.headers['cache-control']).toBe(
        'public, max-age=60, stale-while-revalidate=300',
      );
      expect(summaryRes.headers['etag']).not.toBe(fullRatifiedRes.headers['etag']);
      expect(fullRatifiedRes.headers['etag']).not.toBe(fullWithDraftRes.headers['etag']);

      const summary304 = await app.inject({
        method: 'GET',
        url: '/semantic-fields?view=summary',
        headers: { 'if-none-match': String(summaryRes.headers['etag']) },
      });
      expect(summary304.statusCode).toBe(304);

      // Endpoint /semantic-fields/slug/:slug
      mockGetSemanticFieldsExecuteBySlug.mockResolvedValue(mockSingleSemanticField);
      const slugRes = await app.inject({
        method: 'GET',
        url: '/semantic-fields/slug/naturaleza',
      });
      expect(slugRes.statusCode).toBe(200);
      expect(slugRes.headers['cache-control']).toBe(
        'public, max-age=60, stale-while-revalidate=300',
      );
      const slugEtag = String(slugRes.headers['etag']);
      expect(slugEtag).toMatch(/^"[a-f0-9]{16}"$/);

      const slug304 = await app.inject({
        method: 'GET',
        url: '/semantic-fields/slug/naturaleza',
        headers: { 'if-none-match': slugEtag },
      });
      expect(slug304.statusCode).toBe(304);
    });
  });
});
