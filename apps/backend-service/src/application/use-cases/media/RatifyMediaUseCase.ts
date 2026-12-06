import type { MedioCultural } from '../../../domain/entities/MedioCultural.js';
import type { IMedioCulturalRepository } from '../../../domain/interfaces/IMedioCulturalRepository.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { type RatifiedMediaMetaCache, ratifiedMediaMetaCache } from './RatifiedMediaMetaCache.js';

export interface RatifyMediaInput {
  id: bigint;
  expectedVersion?: number | undefined;
  actorUserId: bigint;
  actorUsername?: string | undefined;
  actorRoles?: string[] | undefined;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

export class RatifyMediaUseCase {
  constructor(
    private readonly mediaRepository: IMedioCulturalRepository,
    private readonly auditService: AuditService,
    private readonly metaCache: RatifiedMediaMetaCache = ratifiedMediaMetaCache,
  ) {}

  async execute(input: RatifyMediaInput): Promise<MedioCultural> {
    const medio = await this.mediaRepository.findById(input.id);

    if (!medio) {
      throw new AppError('Medio cultural no encontrado', 404);
    }

    if (
      input.expectedVersion !== undefined &&
      medio.version !== undefined &&
      medio.version !== input.expectedVersion
    ) {
      throw new AppError(
        'El medio cultural cambió de versión antes de ratificar. Recarga antes de continuar.',
        409,
        true,
        'VERSION_CONFLICT',
        {
          serverVersion: medio.version,
          serverData: {
            id: medio.id.toString(),
            uuid: medio.uuid,
            version: medio.version,
            estado: medio.estado,
          },
        },
      );
    }

    if (medio.estado === 'ratificado') {
      return medio;
    }

    const isSuperAdmin = input.actorRoles?.includes('super_admin') ?? false;
    const lastAuthorId = medio.ultimoEditorId ?? medio.subidoPorId;
    if (
      !isSuperAdmin &&
      lastAuthorId !== null &&
      lastAuthorId !== undefined &&
      lastAuthorId === input.actorUserId
    ) {
      throw new AppError(
        'No puedes ratificar un medio cultural cargado o editado por tu propio usuario (separación de funciones)',
        409,
        true,
        'SELF_RATIFICATION_FORBIDDEN',
      );
    }

    if (medio.tipo === 'imagen' && (!medio.altText || medio.altText.trim().length === 0)) {
      throw new AppError(
        'No se puede ratificar una imagen cultural sin texto alternativo (altText) descriptivo.',
        422,
        true,
        'ALT_TEXT_REQUIRED',
      );
    }

    if (medio.tipo === 'video') {
      if (!medio.posterUuid) {
        throw new AppError(
          'No se puede ratificar un video cultural sin una imagen póster asociada.',
          422,
          true,
          'VIDEO_POSTER_REQUIRED',
        );
      }
      const poster = await this.mediaRepository.findByUuid(medio.posterUuid);
      if (!poster || poster.tipo !== 'imagen' || poster.estado !== 'ratificado') {
        throw new AppError(
          'El póster del video debe ser una imagen cultural en estado ratificado.',
          422,
          true,
          'VIDEO_POSTER_NOT_RATIFIED',
        );
      }
    }

    const buildAuditData = (ratified: MedioCultural) => ({
      action: 'MEDIA_RATIFY',
      entity: 'medios_culturales',
      entityId: input.id.toString(),
      actorUserId: input.actorUserId,
      actorUsername: input.actorUsername,
      oldData: { estado: medio.estado, version: medio.version },
      newData: {
        estado: 'ratificado',
        version: ratified.version,
        ratificadoPorId: input.actorUserId.toString(),
        uuid: medio.uuid,
        tipo: medio.tipo,
        proposito: medio.proposito,
      },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    if (this.mediaRepository.withTransaction) {
      const ratified = await this.mediaRepository.withTransaction(async (txRepo, txClient) => {
        const saved = await txRepo.ratify(input.id, input.actorUserId, input.expectedVersion);
        await this.auditService.recordInTx(
          txClient as Parameters<AuditService['recordInTx']>[0],
          buildAuditData(saved),
        );
        return saved;
      });
      this.metaCache.invalidate(medio.uuid);
      return ratified;
    }

    const ratified = await this.mediaRepository.ratify(
      input.id,
      input.actorUserId,
      input.expectedVersion,
    );
    await this.auditService.record(buildAuditData(ratified));
    this.metaCache.invalidate(medio.uuid);

    return ratified;
  }
}
