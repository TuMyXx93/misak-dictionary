import type {
  MedioCultural,
  UpdateMedioCulturalMetadataPayload,
} from '../../../domain/entities/MedioCultural.js';
import type { IMedioCulturalRepository } from '../../../domain/interfaces/IMedioCulturalRepository.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { type RatifiedMediaMetaCache, ratifiedMediaMetaCache } from './RatifiedMediaMetaCache.js';

export interface UpdateMediaMetadataInput {
  id: bigint;
  payload: UpdateMedioCulturalMetadataPayload;
  expectedVersion?: number | undefined;
  actorUserId: bigint;
  actorUsername?: string | undefined;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

const EDITORIAL_SENSITIVE_FIELDS: readonly (keyof UpdateMedioCulturalMetadataPayload)[] = [
  'proposito',
  'sentidoId',
  'formaId',
  'campoSemanticoId',
  'subcampoSemanticoId',
  'microcampoId',
  'hablanteAutor',
  'varianteDialectal',
  'descripcionEspanol',
  'descripcionNamtrik',
  'licenciaComunitaria',
  'posterUuid',
  'altText',
  'consentimientoComunitario',
  'consentimientoVerificado',
] as const;

function buildConflictDetails(existing: MedioCultural): Record<string, unknown> {
  return {
    serverVersion: existing.version,
    serverData: {
      id: existing.id.toString(),
      uuid: existing.uuid,
      version: existing.version,
      estado: existing.estado,
      proposito: existing.proposito,
      hablanteAutor: existing.hablanteAutor,
      varianteDialectal: existing.varianteDialectal,
      descripcionEspanol: existing.descripcionEspanol,
      descripcionNamtrik: existing.descripcionNamtrik,
      licenciaComunitaria: existing.licenciaComunitaria,
      altText: existing.altText,
      consentimientoComunitario: existing.consentimientoComunitario,
      consentimientoVerificado: existing.consentimientoVerificado,
      posterUuid: existing.posterUuid,
      updatedAt: existing.updatedAt?.toISOString?.() ?? null,
    },
  };
}

/**
 * Actualiza metadatos y vínculos de un medio cultural aplicando:
 * - Concurrencia optimista (`expectedVersion` -> 409 `VERSION_CONFLICT`).
 * - Regla R-010: solo si hay diff real en campos sensibles, un medio `ratificado` retorna a `borrador`.
 * - Registro de `ultimoEditorId` y auditoría transaccional.
 */
export class UpdateMediaMetadataUseCase {
  constructor(
    private readonly mediaRepository: IMedioCulturalRepository,
    private readonly auditService: AuditService,
    private readonly metaCache: RatifiedMediaMetaCache = ratifiedMediaMetaCache,
  ) {}

  async execute(input: UpdateMediaMetadataInput): Promise<MedioCultural> {
    const existing = await this.mediaRepository.findById(input.id);
    if (!existing) {
      throw new AppError('Medio cultural no encontrado', 404);
    }

    if (
      input.expectedVersion !== undefined &&
      existing.version !== undefined &&
      existing.version !== input.expectedVersion
    ) {
      throw new AppError(
        'El medio cultural fue modificado por otro editor. Recarga los datos antes de guardar.',
        409,
        true,
        'VERSION_CONFLICT',
        buildConflictDetails(existing),
      );
    }

    const effectivePayload: UpdateMedioCulturalMetadataPayload = { ...input.payload };

    if (effectivePayload.altText !== undefined && effectivePayload.altText !== null) {
      const trimmedAlt = effectivePayload.altText.trim();
      if (existing.tipo === 'imagen' && trimmedAlt.length === 0) {
        throw new AppError(
          'El texto alternativo (altText) no puede estar vacío ni contener solo espacios.',
          400,
          true,
          'ALT_TEXT_INVALID',
        );
      }
      effectivePayload.altText = trimmedAlt.length > 0 ? trimmedAlt : null;
    }

    // Si se desvincula el sentido sin enviar formaId explícitamente, limpiar formaId huérfana
    if (effectivePayload.sentidoId === null && effectivePayload.formaId === undefined) {
      effectivePayload.formaId = null;
    }

    const targetFormaId =
      effectivePayload.formaId !== undefined ? effectivePayload.formaId : existing.formaId;
    const targetSentidoId =
      effectivePayload.sentidoId !== undefined ? effectivePayload.sentidoId : existing.sentidoId;

    if (targetFormaId != null && this.mediaRepository.findSentidoIdByFormaId) {
      const parentSentidoId = await this.mediaRepository.findSentidoIdByFormaId(targetFormaId);
      if (parentSentidoId === null) {
        throw new AppError('La forma léxica seleccionada no existe', 400);
      }
      if (targetSentidoId != null && parentSentidoId !== targetSentidoId) {
        throw new AppError('La forma léxica seleccionada no pertenece al sentido indicado', 400);
      }
      if (effectivePayload.sentidoId === undefined && existing.sentidoId === null) {
        effectivePayload.sentidoId = parentSentidoId;
      }
    }

    const touchesEditorialData = EDITORIAL_SENSITIVE_FIELDS.some((field) => {
      const incoming = effectivePayload[field];
      if (incoming === undefined) {
        return false;
      }
      const current = existing[field as keyof MedioCultural];
      return incoming !== current;
    });

    // Regla R-010: solo un cambio real de datos sensibles devuelve el medio ratificado a borrador
    if (existing.estado === 'ratificado' && touchesEditorialData) {
      effectivePayload.estado = 'borrador';
      effectivePayload.ratificadoPorId = null;
      effectivePayload.ratificadoAt = null;
    }

    effectivePayload.ultimoEditorId = input.actorUserId;
    effectivePayload.ultimoEditorAt = new Date();

    const buildAuditData = (updated: MedioCultural) => ({
      actorUserId: input.actorUserId,
      actorUsername: input.actorUsername,
      action: 'MEDIA_UPDATE',
      entity: 'medios_culturales',
      entityId: input.id.toString(),
      oldData: {
        estado: existing.estado,
        version: existing.version,
        sentidoId: existing.sentidoId?.toString() ?? null,
        formaId: existing.formaId?.toString() ?? null,
        proposito: existing.proposito,
        altText: existing.altText ?? null,
      },
      newData: {
        estado: updated.estado,
        version: updated.version,
        sentidoId: updated.sentidoId?.toString() ?? null,
        formaId: updated.formaId?.toString() ?? null,
        proposito: updated.proposito,
        altText: updated.altText ?? null,
        revertedToDraft: existing.estado === 'ratificado' && updated.estado === 'borrador',
      },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    if (this.mediaRepository.withTransaction) {
      const updated = await this.mediaRepository.withTransaction(async (txRepo, txClient) => {
        const saved = await txRepo.updateMetadata(
          input.id,
          effectivePayload,
          input.expectedVersion,
        );
        await this.auditService.recordInTx(
          txClient as Parameters<AuditService['recordInTx']>[0],
          buildAuditData(saved),
        );
        return saved;
      });
      this.metaCache.invalidate(existing.uuid);
      if (updated.uuid !== existing.uuid) {
        this.metaCache.invalidate(updated.uuid);
      }
      return updated;
    }

    const updated = await this.mediaRepository.updateMetadata(
      input.id,
      effectivePayload,
      input.expectedVersion,
    );
    await this.auditService.record(buildAuditData(updated));
    this.metaCache.invalidate(existing.uuid);
    if (updated.uuid !== existing.uuid) {
      this.metaCache.invalidate(updated.uuid);
    }

    return updated;
  }
}
