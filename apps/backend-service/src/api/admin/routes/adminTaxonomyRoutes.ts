/**
 * adminTaxonomyRoutes
 * Spec 012 v0.2.0 — Rutas administrativas protegidas para gestión taxonómica integral:
 * Árbol completo con métricas de términos, CRUD para campos, subcampos y microcampos
 * con protección estricta contra eliminación de nodos con dependencias activas (HTTP 409).
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  AssignTaxonomyMediaSchema,
  CreateCampoSchema,
  CreateMicrocampoSchema,
  CreateSubcampoSchema,
  OptionalTaxonomyMediaVersionSchema,
  ReorderTaxonomyMediaSchema,
  TaxonomyIdParamSchema,
  TaxonomyMediaLinkParamSchema,
  TaxonomyMediaNodeParamSchema,
  UpdateCampoSchema,
  UpdateMicrocampoSchema,
  UpdateSubcampoSchema,
  UpdateTaxonomyMediaSchema,
} from '../../../application/dtos/AdminTaxonomiaDto.js';
import { ManageTaxonomiaMediosUseCase } from '../../../application/use-cases/admin/ManageTaxonomiaMediosUseCase.js';
import { ManageTaxonomiaUseCase } from '../../../application/use-cases/admin/ManageTaxonomiaUseCase.js';
import { authMiddleware } from '../../../presentation/middleware/authMiddleware.js';
import {
  requireAnyPermission,
  requirePasswordChanged,
  requirePermission,
} from '../../../presentation/middleware/authorizationMiddleware.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { serializeBigInt } from '../../../shared/utils/serializeBigInt.js';

export async function adminTaxonomyRoutes(app: FastifyInstance): Promise<void> {
  const useCase = new ManageTaxonomiaUseCase();
  const mediosUseCase = new ManageTaxonomiaMediosUseCase();

  app.addHook('onRequest', authMiddleware);
  app.addHook('onRequest', requirePasswordChanged());

  /**
   * GET /api/admin/dictionary/taxonomia/arbol
   * Árbol taxonómico completo con conteos de hijos y términos
   */
  app.get(
    '/arbol',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_LEER)] },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const tree = await useCase.obtenerArbol();
      return reply.code(200).send(serializeBigInt(tree));
    },
  );

  /**
   * POST /api/admin/dictionary/taxonomia/campos
   */
  app.post(
    '/campos',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = CreateCampoSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const created = await useCase.crearCampo(parsed.data, {
        userId: BigInt(actor.userId),
        username: actor.username,
      });
      return reply.code(201).send(serializeBigInt(created));
    },
  );

  /**
   * PATCH /api/admin/dictionary/taxonomia/campos/:id
   */
  app.patch(
    '/campos/:id',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyIdParamSchema.safeParse(request.params);
      if (!params.success) throw new AppError('ID inválido', 400);

      const parsed = UpdateCampoSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const updated = await useCase.actualizarCampo(params.data.id, parsed.data, {
        userId: BigInt(actor.userId),
        username: actor.username,
      });
      return reply.code(200).send(serializeBigInt(updated));
    },
  );

  /**
   * DELETE /api/admin/dictionary/taxonomia/campos/:id
   */
  app.delete(
    '/campos/:id',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_BORRAR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyIdParamSchema.safeParse(request.params);
      if (!params.success) throw new AppError('ID inválido', 400);

      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const res = await useCase.eliminarCampo(params.data.id, {
        userId: BigInt(actor.userId),
        username: actor.username,
      });
      return reply.code(200).send(res);
    },
  );

  /**
   * POST /api/admin/dictionary/taxonomia/subcampos
   */
  app.post(
    '/subcampos',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = CreateSubcampoSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const created = await useCase.crearSubcampo(parsed.data, {
        userId: BigInt(actor.userId),
        username: actor.username,
      });
      return reply.code(201).send(serializeBigInt(created));
    },
  );

  /**
   * PATCH /api/admin/dictionary/taxonomia/subcampos/:id
   */
  app.patch(
    '/subcampos/:id',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyIdParamSchema.safeParse(request.params);
      if (!params.success) throw new AppError('ID inválido', 400);

      const parsed = UpdateSubcampoSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const updated = await useCase.actualizarSubcampo(params.data.id, parsed.data, {
        userId: BigInt(actor.userId),
        username: actor.username,
      });
      return reply.code(200).send(serializeBigInt(updated));
    },
  );

  /**
   * DELETE /api/admin/dictionary/taxonomia/subcampos/:id
   */
  app.delete(
    '/subcampos/:id',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_BORRAR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyIdParamSchema.safeParse(request.params);
      if (!params.success) throw new AppError('ID inválido', 400);

      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const res = await useCase.eliminarSubcampo(params.data.id, {
        userId: BigInt(actor.userId),
        username: actor.username,
      });
      return reply.code(200).send(res);
    },
  );

  /**
   * POST /api/admin/dictionary/taxonomia/microcampos
   */
  app.post(
    '/microcampos',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = CreateMicrocampoSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const created = await useCase.crearMicrocampo(parsed.data, {
        userId: BigInt(actor.userId),
        username: actor.username,
      });
      return reply.code(201).send(serializeBigInt(created));
    },
  );

  /**
   * PATCH /api/admin/dictionary/taxonomia/microcampos/:id
   */
  app.patch(
    '/microcampos/:id',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyIdParamSchema.safeParse(request.params);
      if (!params.success) throw new AppError('ID inválido', 400);

      const parsed = UpdateMicrocampoSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const updated = await useCase.actualizarMicrocampo(params.data.id, parsed.data, {
        userId: BigInt(actor.userId),
        username: actor.username,
      });
      return reply.code(200).send(serializeBigInt(updated));
    },
  );

  /**
   * DELETE /api/admin/dictionary/taxonomia/microcampos/:id
   */
  app.delete(
    '/microcampos/:id',
    { preHandler: [requirePermission(PERMISSIONS.DICCIONARIO_BORRAR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyIdParamSchema.safeParse(request.params);
      if (!params.success) throw new AppError('ID inválido', 400);

      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const res = await useCase.eliminarMicrocampo(params.data.id, {
        userId: BigInt(actor.userId),
        username: actor.username,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      });
      return reply.code(200).send(res);
    },
  );

  // ===========================================================================
  // Gestión de portada y galería por nodo (:nivel ∈ campo|subcampo|microcampo)
  // ===========================================================================

  /**
   * GET /api/admin/dictionary/taxonomia/:nivel/:id/medios
   */
  app.get(
    '/:nivel/:id/medios',
    {
      preHandler: [requireAnyPermission([PERMISSIONS.DICCIONARIO_LEER, PERMISSIONS.MEDIOS_LEER])],
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyMediaNodeParamSchema.safeParse(request.params);
      if (!params.success) {
        throw new AppError('Parámetros de nodo inválidos', 400);
      }
      const collection = await mediosUseCase.list(params.data.nivel, BigInt(params.data.id));
      return reply.code(200).send({ success: true, data: collection });
    },
  );

  /**
   * POST /api/admin/dictionary/taxonomia/:nivel/:id/medios
   */
  app.post(
    '/:nivel/:id/medios',
    {
      preHandler: [
        requireAnyPermission([PERMISSIONS.MEDIOS_ESCRIBIR, PERMISSIONS.DICCIONARIO_ESCRIBIR]),
      ],
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyMediaNodeParamSchema.safeParse(request.params);
      if (!params.success) {
        throw new AppError('Parámetros de nodo inválidos', 400);
      }
      const parsedBody = AssignTaxonomyMediaSchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos inválidos', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const collection = await mediosUseCase.assign(
        params.data.nivel,
        BigInt(params.data.id),
        {
          medioId: BigInt(parsedBody.data.medioId),
          rol: parsedBody.data.rol,
          focalX: parsedBody.data.focalX,
          focalY: parsedBody.data.focalY,
          caption: parsedBody.data.caption,
          orden: parsedBody.data.orden,
          nodeVersion: parsedBody.data.nodeVersion,
        },
        {
          userId: BigInt(actor.userId),
          username: actor.username,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      );
      return reply.code(201).send({ success: true, data: collection });
    },
  );

  /**
   * PUT /api/admin/dictionary/taxonomia/:nivel/:id/medios/reordenar
   * Debe registrarse antes de /:vinculoId para evitar colisión en radix router.
   */
  app.put(
    '/:nivel/:id/medios/reordenar',
    {
      preHandler: [
        requireAnyPermission([PERMISSIONS.MEDIOS_ESCRIBIR, PERMISSIONS.DICCIONARIO_ESCRIBIR]),
      ],
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyMediaNodeParamSchema.safeParse(request.params);
      if (!params.success) {
        throw new AppError('Parámetros de nodo inválidos', 400);
      }
      const parsedBody = ReorderTaxonomyMediaSchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Lista de orden inválida', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const collection = await mediosUseCase.reorderGaleria(
        params.data.nivel,
        BigInt(params.data.id),
        parsedBody.data.items.map((item) => ({
          id: BigInt(item.id),
          orden: item.orden,
          version: item.version,
        })),
        {
          userId: BigInt(actor.userId),
          username: actor.username,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      );
      return reply.code(200).send({ success: true, data: collection });
    },
  );

  /**
   * PATCH /api/admin/dictionary/taxonomia/:nivel/:id/medios/:vinculoId
   */
  app.patch(
    '/:nivel/:id/medios/:vinculoId',
    {
      preHandler: [
        requireAnyPermission([PERMISSIONS.MEDIOS_ESCRIBIR, PERMISSIONS.DICCIONARIO_ESCRIBIR]),
      ],
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyMediaLinkParamSchema.safeParse(request.params);
      if (!params.success) {
        throw new AppError('Parámetros de vínculo inválidos', 400);
      }
      const parsedBody = UpdateTaxonomyMediaSchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos inválidos', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const collection = await mediosUseCase.updateLink(
        params.data.nivel,
        BigInt(params.data.id),
        BigInt(params.data.vinculoId),
        {
          rol: parsedBody.data.rol,
          focalX: parsedBody.data.focalX,
          focalY: parsedBody.data.focalY,
          caption: parsedBody.data.caption,
          version: parsedBody.data.version,
        },
        {
          userId: BigInt(actor.userId),
          username: actor.username,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      );
      return reply.code(200).send({ success: true, data: collection });
    },
  );

  /**
   * DELETE /api/admin/dictionary/taxonomia/:nivel/:id/medios/:vinculoId
   */
  app.delete(
    '/:nivel/:id/medios/:vinculoId',
    {
      preHandler: [
        requireAnyPermission([PERMISSIONS.MEDIOS_ESCRIBIR, PERMISSIONS.DICCIONARIO_ESCRIBIR]),
      ],
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = TaxonomyMediaLinkParamSchema.safeParse(request.params);
      if (!params.success) {
        throw new AppError('Parámetros de vínculo inválidos', 400);
      }
      const parsedVersion = OptionalTaxonomyMediaVersionSchema.safeParse(
        request.body && typeof request.body === 'object' ? request.body : (request.query ?? {}),
      );
      if (!parsedVersion.success) {
        throw new AppError('Versión inválida', 400);
      }
      const actor = request.user;
      if (!actor) throw new AppError('No autenticado', 401);

      const collection = await mediosUseCase.unlink(
        params.data.nivel,
        BigInt(params.data.id),
        BigInt(params.data.vinculoId),
        parsedVersion.data.version,
        {
          userId: BigInt(actor.userId),
          username: actor.username,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      );
      return reply.code(200).send({ success: true, data: collection });
    },
  );
}
