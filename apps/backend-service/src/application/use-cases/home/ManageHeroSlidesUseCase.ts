import { Prisma } from '../../../generated/prisma/client.js';
import {
  HeroSlideRepository,
  type HeroSlideWithMedia,
  type UpdateHeroSlideRecordInput,
} from '../../../infrastructure/repositories/HeroSlideRepository.js';
import { AuditService } from '../../../shared/audit/AuditService.js';
import { prisma as defaultPrisma } from '../../../shared/config/prisma.js';
import { AppError } from '../../../shared/errors/AppError.js';

export interface HeroSlideActor {
  userId: bigint;
  username: string;
  roles: string[];
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

export interface CreateHeroSlideInput {
  medioId: bigint;
  orden?: number | undefined;
  activo?: boolean | undefined;
  altTextOverride?: string | null | undefined;
  tituloCortoNamtrik?: string | null | undefined;
  tituloCortoEspanol?: string | null | undefined;
  focalX?: number | undefined;
  focalY?: number | undefined;
  mobileFocalX?: number | undefined;
  mobileFocalY?: number | undefined;
  scrimIntensity?: 'suave' | 'medio' | 'alto' | undefined;
  vigenteDesde?: Date | null | undefined;
  vigenteHasta?: Date | null | undefined;
}

export interface UpdateHeroSlideInput {
  orden?: number | undefined;
  activo?: boolean | undefined;
  altTextOverride?: string | null | undefined;
  tituloCortoNamtrik?: string | null | undefined;
  tituloCortoEspanol?: string | null | undefined;
  focalX?: number | undefined;
  focalY?: number | undefined;
  mobileFocalX?: number | undefined;
  mobileFocalY?: number | undefined;
  scrimIntensity?: 'suave' | 'medio' | 'alto' | undefined;
  vigenteDesde?: Date | null | undefined;
  vigenteHasta?: Date | null | undefined;
  version: number;
}

const EDITORIAL_SLIDE_FIELDS = [
  'altTextOverride',
  'tituloCortoNamtrik',
  'tituloCortoEspanol',
  'focalX',
  'focalY',
  'mobileFocalX',
  'mobileFocalY',
  'scrimIntensity',
  'vigenteDesde',
  'vigenteHasta',
] as const;

function datesEqual(a: Date | null | undefined, b: Date | null | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.getTime() === b.getTime();
}

function validateVigenciaRange(desde?: Date | null, hasta?: Date | null): void {
  if (desde && hasta && hasta.getTime() <= desde.getTime()) {
    throw new AppError(
      'La fecha vigenteHasta debe ser posterior a vigenteDesde.',
      400,
      true,
      'INVALID_DATE_RANGE',
    );
  }
}

export class ManageHeroSlidesUseCase {
  constructor(
    private readonly heroSlideRepository: HeroSlideRepository = new HeroSlideRepository(),
    private readonly auditService: AuditService = new AuditService(),
    private readonly prisma = defaultPrisma,
  ) {}

  async list(): Promise<HeroSlideWithMedia[]> {
    return this.heroSlideRepository.findAllAdmin();
  }

  async create(input: CreateHeroSlideInput, actor: HeroSlideActor): Promise<HeroSlideWithMedia> {
    validateVigenciaRange(input.vigenteDesde, input.vigenteHasta);

    const medio = await this.prisma.medioCultural.findFirst({
      where: { id: input.medioId, deletedAt: null },
      select: { id: true, uuid: true, tipo: true, estado: true },
    });

    if (!medio) {
      throw new AppError('El medio cultural seleccionado no existe.', 404);
    }
    if (medio.tipo !== 'imagen') {
      throw new AppError(
        'Solo se pueden asignar imágenes culturales como slides del Hero.',
        400,
        true,
        'INVALID_MEDIA_TYPE',
      );
    }

    const existingSlide = await this.heroSlideRepository.findActiveByMedioId?.(input.medioId);
    if (existingSlide) {
      throw new AppError(
        'Esta imagen ya está vinculada al carrusel Hero.',
        409,
        true,
        'HERO_SLIDE_ALREADY_EXISTS',
      );
    }

    return this.heroSlideRepository.withTransaction(async (txRepo, tx) => {
      const orden = input.orden ?? (await txRepo.getNextOrden());
      let created: HeroSlideWithMedia;
      try {
        created = await txRepo.create({
          medioId: input.medioId,
          orden,
          activo: input.activo ?? true,
          altTextOverride: input.altTextOverride?.trim() || null,
          tituloCortoNamtrik: input.tituloCortoNamtrik?.trim() || null,
          tituloCortoEspanol: input.tituloCortoEspanol?.trim() || null,
          scrimIntensity: input.scrimIntensity ?? 'medio',
          focalX: input.focalX ?? 50,
          focalY: input.focalY ?? 50,
          mobileFocalX: input.mobileFocalX ?? 50,
          mobileFocalY: input.mobileFocalY ?? 50,
          vigenteDesde: input.vigenteDesde ?? null,
          vigenteHasta: input.vigenteHasta ?? null,
          creadoPorId: actor.userId,
        });
      } catch (err: unknown) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError(
            'Esta imagen ya está vinculada al carrusel Hero.',
            409,
            true,
            'HERO_SLIDE_ALREADY_EXISTS',
          );
        }
        throw err;
      }

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'HERO_SLIDE_CREATE',
        entity: 'hero_slides',
        entityId: created.id.toString(),
        newData: {
          medioId: created.medioId.toString(),
          medioUuid: medio.uuid,
          orden: created.orden,
          activo: created.activo,
          estado: created.estado,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return created;
    });
  }

  async update(
    id: bigint,
    input: UpdateHeroSlideInput,
    actor: HeroSlideActor,
  ): Promise<HeroSlideWithMedia> {
    const existing = await this.heroSlideRepository.findById(id);
    if (!existing) {
      throw new AppError('Slide del Hero no encontrado', 404);
    }

    const nextDesde = input.vigenteDesde !== undefined ? input.vigenteDesde : existing.vigenteDesde;
    const nextHasta = input.vigenteHasta !== undefined ? input.vigenteHasta : existing.vigenteHasta;
    validateVigenciaRange(nextDesde, nextHasta);

    const normalizedPayload: UpdateHeroSlideRecordInput = {
      ...(input.orden !== undefined ? { orden: input.orden } : {}),
      ...(input.activo !== undefined ? { activo: input.activo } : {}),
      ...(input.altTextOverride !== undefined
        ? { altTextOverride: input.altTextOverride?.trim() || null }
        : {}),
      ...(input.tituloCortoNamtrik !== undefined
        ? { tituloCortoNamtrik: input.tituloCortoNamtrik?.trim() || null }
        : {}),
      ...(input.tituloCortoEspanol !== undefined
        ? { tituloCortoEspanol: input.tituloCortoEspanol?.trim() || null }
        : {}),
      ...(input.focalX !== undefined ? { focalX: input.focalX } : {}),
      ...(input.focalY !== undefined ? { focalY: input.focalY } : {}),
      ...(input.mobileFocalX !== undefined ? { mobileFocalX: input.mobileFocalX } : {}),
      ...(input.mobileFocalY !== undefined ? { mobileFocalY: input.mobileFocalY } : {}),
      ...(input.scrimIntensity !== undefined ? { scrimIntensity: input.scrimIntensity } : {}),
      ...(input.vigenteDesde !== undefined ? { vigenteDesde: input.vigenteDesde } : {}),
      ...(input.vigenteHasta !== undefined ? { vigenteHasta: input.vigenteHasta } : {}),
      ultimoEditorId: actor.userId,
      ultimoEditorAt: new Date(),
    };

    const hasEditorialDiff = EDITORIAL_SLIDE_FIELDS.some((field) => {
      const incoming = normalizedPayload[field];
      if (incoming === undefined) return false;
      const current = existing[field];
      if (field === 'vigenteDesde' || field === 'vigenteHasta') {
        return !datesEqual(incoming as Date | null, current as Date | null);
      }
      return incoming !== current;
    });

    if (existing.estado === 'ratificado' && hasEditorialDiff) {
      normalizedPayload.estado = 'borrador';
      normalizedPayload.ratificadoPorId = null;
      normalizedPayload.ratificadoAt = null;
    }

    return this.heroSlideRepository.withTransaction(async (txRepo, tx) => {
      const updated = await txRepo.updateWithVersion(id, input.version, normalizedPayload);

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'HERO_SLIDE_UPDATE',
        entity: 'hero_slides',
        entityId: id.toString(),
        oldData: {
          estado: existing.estado,
          version: existing.version,
          activo: existing.activo,
          orden: existing.orden,
        },
        newData: {
          estado: updated.estado,
          version: updated.version,
          activo: updated.activo,
          orden: updated.orden,
          revertedToDraft: existing.estado === 'ratificado' && updated.estado === 'borrador',
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return updated;
    });
  }

  async ratify(
    id: bigint,
    expectedVersion: number,
    actor: HeroSlideActor,
  ): Promise<HeroSlideWithMedia> {
    const existing = await this.heroSlideRepository.findById(id);
    if (!existing) {
      throw new AppError('Slide del Hero no encontrado', 404);
    }

    if (existing.version !== expectedVersion) {
      throw new AppError(
        'El slide del Hero cambió de versión antes de ratificar.',
        409,
        true,
        'VERSION_CONFLICT',
        {
          serverVersion: existing.version,
          serverData: {
            id: existing.id.toString(),
            version: existing.version,
            estado: existing.estado,
            updatedAt: existing.updatedAt.toISOString(),
          },
        },
      );
    }

    if (existing.estado === 'ratificado') {
      return existing;
    }

    const isSuperAdmin = actor.roles.includes('super_admin');
    const lastAuthorId = existing.ultimoEditorId ?? existing.creadoPorId;
    if (!isSuperAdmin && lastAuthorId !== null && lastAuthorId === actor.userId) {
      throw new AppError(
        'No puedes ratificar un slide del Hero creado o editado por tu propio usuario (separación de funciones).',
        409,
        true,
        'SELF_RATIFICATION_FORBIDDEN',
      );
    }

    if (
      existing.medio.deletedAt !== null ||
      existing.medio.tipo !== 'imagen' ||
      existing.medio.estado !== 'ratificado'
    ) {
      throw new AppError(
        'La imagen vinculada al slide debe estar activa y ratificada en Medios Culturales.',
        422,
        true,
        'SLIDE_MEDIA_NOT_RATIFIED',
      );
    }

    const effectiveAltText =
      existing.altTextOverride?.trim() || existing.medio.altText?.trim() || '';
    if (effectiveAltText.length === 0) {
      throw new AppError(
        'El slide requiere texto alternativo (altText en el medio o altTextOverride) antes de ratificarse.',
        422,
        true,
        'ALT_TEXT_REQUIRED',
      );
    }

    return this.heroSlideRepository.withTransaction(async (txRepo, tx) => {
      const ratified = await txRepo.ratifyWithVersion(id, expectedVersion, actor.userId);

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'HERO_SLIDE_RATIFY',
        entity: 'hero_slides',
        entityId: id.toString(),
        oldData: { estado: existing.estado, version: existing.version },
        newData: {
          estado: ratified.estado,
          version: ratified.version,
          ratificadoPorId: actor.userId.toString(),
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return ratified;
    });
  }

  async reorder(
    items: Array<{ id: bigint; orden: number; version: number }>,
    actor: HeroSlideActor,
  ): Promise<HeroSlideWithMedia[]> {
    return this.heroSlideRepository.withTransaction(async (txRepo, tx) => {
      const updatedList = await txRepo.reorderInTx(items);

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'HERO_SLIDE_REORDER',
        entity: 'hero_slides',
        entityId: 'bulk',
        newData: {
          items: items.map((it) => ({
            id: it.id.toString(),
            orden: it.orden,
            version: it.version,
          })),
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return updatedList;
    });
  }

  async remove(
    id: bigint,
    expectedVersion: number | undefined,
    actor: HeroSlideActor,
  ): Promise<void> {
    const existing = await this.heroSlideRepository.findById(id);
    if (!existing) {
      throw new AppError('Slide del Hero no encontrado', 404);
    }

    await this.heroSlideRepository.withTransaction(async (txRepo, tx) => {
      await txRepo.softDeleteWithVersion(id, expectedVersion);

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'HERO_SLIDE_DELETE',
        entity: 'hero_slides',
        entityId: id.toString(),
        oldData: {
          medioId: existing.medioId.toString(),
          orden: existing.orden,
          version: existing.version,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
    });
  }
}
