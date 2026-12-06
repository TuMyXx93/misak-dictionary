/**
 * Public Status Routes
 * Expone el estado de disponibilidad pública del diccionario sin bloqueo cuando
 * PUBLIC_ACCESS_ENABLED está desactivado.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { SystemSettingsService } from '../../shared/settings/SystemSettingsService.js';
import {
  PUBLIC_ACCESS_AVAILABLE_MESSAGE,
  PUBLIC_ACCESS_RESTRICTED_MESSAGE,
  verifyEditorialPreviewSession,
} from '../middleware/publicAccessGuard.js';

export async function publicStatusRoutes(fastify: FastifyInstance): Promise<void> {
  const settingsService = new SystemSettingsService();

  /**
   * GET /api/public/status
   * Siempre responde 200 OK con Cache-Control: no-store.
   */
  fastify.get('/status', async (request: FastifyRequest, reply: FastifyReply) => {
    const publicAccessEnabled = await settingsService.getPublicAccessEnabled();
    const previewAllowed = await verifyEditorialPreviewSession(request);

    reply.header('Cache-Control', 'no-store');
    reply.header('Vary', 'Cookie, Authorization');

    return reply.code(200).send({
      publicAccessEnabled,
      previewAllowed,
      message: publicAccessEnabled
        ? PUBLIC_ACCESS_AVAILABLE_MESSAGE
        : PUBLIC_ACCESS_RESTRICTED_MESSAGE,
    });
  });
}
