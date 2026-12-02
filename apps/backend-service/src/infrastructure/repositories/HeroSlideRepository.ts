import type { Prisma } from '../../generated/prisma/client.js';
import { prisma as defaultPrisma } from '../../shared/config/prisma.js';
import { AppError } from '../../shared/errors/AppError.js';
import {
  extractTaxonomyOrigins,
  type TaxonomyOriginSummary,
} from '../../shared/utils/taxonomyOrigin.js';

export type PrismaClientOrTx = typeof defaultPrisma | Prisma.TransactionClient;

const HERO_SLIDE_INCLUDE = {
  medio: {
    include: {
      variantes: {
        orderBy: { anchoPx: 'asc' as const },
      },
    },
  },
} as const;

const HERO_SLIDE_ADMIN_INCLUDE = {
  medio: {
    include: {
      variantes: {
        orderBy: { anchoPx: 'asc' as const },
      },
      taxonomiaMedios: {
        where: { deletedAt: null },
        select: {
          rol: true,
          campoSemantico: { select: { id: true, namtrikTermino: true, espanolTermino: true } },
          subcampoSemantico: { select: { id: true, namtrikTermino: true, espanolTermino: true } },
          microcampo: { select: { id: true, namtrikTermino: true, espanolTermino: true } },
        },
      },
    },
  },
} as const;

export type HeroSlideWithMedia = Prisma.HeroSlideGetPayload<{
  include: typeof HERO_SLIDE_INCLUDE;
}> & {
  origenTaxonomia?: TaxonomyOriginSummary[] | undefined;
};

type RawAdminHeroSlideWithMedia = Prisma.HeroSlideGetPayload<{
  include: typeof HERO_SLIDE_ADMIN_INCLUDE;
}>;

function attachOrigenTaxonomia(slide: RawAdminHeroSlideWithMedia): HeroSlideWithMedia {
  const { taxonomiaMedios, ...medioRest } = slide.medio;
  return {
    ...slide,
    medio: medioRest,
    origenTaxonomia: extractTaxonomyOrigins(taxonomiaMedios),
  };
}

export interface CreateHeroSlideRecordInput {
  medioId: bigint;
  orden: number;
  activo: boolean;
  tituloCortoNamtrik?: string | null | undefined;
  tituloCortoEspanol?: string | null | undefined;
  altTextOverride?: string | null | undefined;
  scrimIntensity: string;
  focalX: number;
  focalY: number;
  mobileFocalX: number;
  mobileFocalY: number;
  vigenteDesde?: Date | null | undefined;
  vigenteHasta?: Date | null | undefined;
  creadoPorId?: bigint | null | undefined;
}

export interface UpdateHeroSlideRecordInput {
  orden?: number | undefined;
  activo?: boolean | undefined;
  tituloCortoNamtrik?: string | null | undefined;
  tituloCortoEspanol?: string | null | undefined;
  altTextOverride?: string | null | undefined;
  scrimIntensity?: string | undefined;
  focalX?: number | undefined;
  focalY?: number | undefined;
  mobileFocalX?: number | undefined;
  mobileFocalY?: number | undefined;
  vigenteDesde?: Date | null | undefined;
  vigenteHasta?: Date | null | undefined;
  estado?: string | undefined;
  ultimoEditorId?: bigint | null | undefined;
  ultimoEditorAt?: Date | null | undefined;
  ratificadoPorId?: bigint | null | undefined;
  ratificadoAt?: Date | null | undefined;
}

function serializeSlideConflict(slide: HeroSlideWithMedia): Record<string, unknown> {
  return {
    id: slide.id.toString(),
    uuid: slide.uuid,
    medioId: slide.medioId.toString(),
    orden: slide.orden,
    activo: slide.activo,
    estado: slide.estado,
    version: slide.version,
    tituloCortoNamtrik: slide.tituloCortoNamtrik,
    tituloCortoEspanol: slide.tituloCortoEspanol,
    altTextOverride: slide.altTextOverride,
    scrimIntensity: slide.scrimIntensity,
    focalX: slide.focalX,
    focalY: slide.focalY,
    mobileFocalX: slide.mobileFocalX,
    mobileFocalY: slide.mobileFocalY,
    vigenteDesde: slide.vigenteDesde?.toISOString() ?? null,
    vigenteHasta: slide.vigenteHasta?.toISOString() ?? null,
    updatedAt: slide.updatedAt.toISOString(),
  };
}

export class HeroSlideRepository {
  constructor(private readonly db: PrismaClientOrTx = defaultPrisma) {}

  async withTransaction<T>(
    callback: (txRepo: HeroSlideRepository, txClient: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if ('$transaction' in this.db && typeof this.db.$transaction === 'function') {
      return this.db.$transaction(async (tx) => callback(new HeroSlideRepository(tx), tx));
    }
    return callback(this, this.db as Prisma.TransactionClient);
  }

  async findPublicActiveSlides(now: Date = new Date()): Promise<HeroSlideWithMedia[]> {
    return this.db.heroSlide.findMany({
      where: {
        deletedAt: null,
        activo: true,
        estado: 'ratificado',
        medio: {
          deletedAt: null,
          estado: 'ratificado',
          tipo: 'imagen',
        },
        AND: [
          { OR: [{ vigenteDesde: null }, { vigenteDesde: { lte: now } }] },
          { OR: [{ vigenteHasta: null }, { vigenteHasta: { gt: now } }] },
        ],
      },
      include: HERO_SLIDE_INCLUDE,
      orderBy: [{ orden: 'asc' }, { id: 'asc' }],
    });
  }

  async findAllAdmin(): Promise<HeroSlideWithMedia[]> {
    const slides = await this.db.heroSlide.findMany({
      where: { deletedAt: null },
      include: HERO_SLIDE_ADMIN_INCLUDE,
      orderBy: [{ orden: 'asc' }, { id: 'asc' }],
    });
    return slides.map(attachOrigenTaxonomia);
  }

  async findById(id: bigint): Promise<HeroSlideWithMedia | null> {
    const slide = await this.db.heroSlide.findFirst({
      where: { id, deletedAt: null },
      include: HERO_SLIDE_ADMIN_INCLUDE,
    });
    return slide ? attachOrigenTaxonomia(slide) : null;
  }

  async findActiveByMedioId(medioId: bigint): Promise<HeroSlideWithMedia | null> {
    const slide = await this.db.heroSlide.findFirst({
      where: { medioId, deletedAt: null },
      include: HERO_SLIDE_ADMIN_INCLUDE,
    });
    return slide ? attachOrigenTaxonomia(slide) : null;
  }

  async getNextOrden(): Promise<number> {
    const agg = await this.db.heroSlide.aggregate({
      where: { deletedAt: null },
      _max: { orden: true },
    });
    return (agg._max.orden ?? -1) + 1;
  }

  async create(input: CreateHeroSlideRecordInput): Promise<HeroSlideWithMedia> {
    const created = await this.db.heroSlide.create({
      data: {
        medioId: input.medioId,
        orden: input.orden,
        activo: input.activo,
        tituloCortoNamtrik: input.tituloCortoNamtrik ?? null,
        tituloCortoEspanol: input.tituloCortoEspanol ?? null,
        altTextOverride: input.altTextOverride ?? null,
        scrimIntensity: input.scrimIntensity,
        focalX: input.focalX,
        focalY: input.focalY,
        mobileFocalX: input.mobileFocalX,
        mobileFocalY: input.mobileFocalY,
        vigenteDesde: input.vigenteDesde ?? null,
        vigenteHasta: input.vigenteHasta ?? null,
        estado: 'borrador',
        version: 1,
        creadoPorId: input.creadoPorId ?? null,
        ultimoEditorId: input.creadoPorId ?? null,
        ultimoEditorAt: input.creadoPorId ? new Date() : null,
      },
      include: HERO_SLIDE_ADMIN_INCLUDE,
    });
    return attachOrigenTaxonomia(created);
  }

  async updateWithVersion(
    id: bigint,
    expectedVersion: number,
    input: UpdateHeroSlideRecordInput,
  ): Promise<HeroSlideWithMedia> {
    const res = await this.db.heroSlide.updateMany({
      where: { id, version: expectedVersion, deletedAt: null },
      data: {
        ...(input.orden !== undefined ? { orden: input.orden } : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
        ...(input.tituloCortoNamtrik !== undefined
          ? { tituloCortoNamtrik: input.tituloCortoNamtrik }
          : {}),
        ...(input.tituloCortoEspanol !== undefined
          ? { tituloCortoEspanol: input.tituloCortoEspanol }
          : {}),
        ...(input.altTextOverride !== undefined ? { altTextOverride: input.altTextOverride } : {}),
        ...(input.scrimIntensity !== undefined ? { scrimIntensity: input.scrimIntensity } : {}),
        ...(input.focalX !== undefined ? { focalX: input.focalX } : {}),
        ...(input.focalY !== undefined ? { focalY: input.focalY } : {}),
        ...(input.mobileFocalX !== undefined ? { mobileFocalX: input.mobileFocalX } : {}),
        ...(input.mobileFocalY !== undefined ? { mobileFocalY: input.mobileFocalY } : {}),
        ...(input.vigenteDesde !== undefined ? { vigenteDesde: input.vigenteDesde } : {}),
        ...(input.vigenteHasta !== undefined ? { vigenteHasta: input.vigenteHasta } : {}),
        ...(input.estado !== undefined ? { estado: input.estado } : {}),
        ...(input.ultimoEditorId !== undefined ? { ultimoEditorId: input.ultimoEditorId } : {}),
        ...(input.ultimoEditorAt !== undefined ? { ultimoEditorAt: input.ultimoEditorAt } : {}),
        ...(input.ratificadoPorId !== undefined ? { ratificadoPorId: input.ratificadoPorId } : {}),
        ...(input.ratificadoAt !== undefined ? { ratificadoAt: input.ratificadoAt } : {}),
        version: { increment: 1 },
      },
    });

    if (res.count === 0) {
      const current = await this.findById(id);
      if (!current) {
        throw new AppError('Slide del Hero no encontrado', 404);
      }
      throw new AppError(
        'El slide del Hero fue modificado por otro editor. Recarga antes de guardar.',
        409,
        true,
        'VERSION_CONFLICT',
        {
          serverVersion: current.version,
          serverData: serializeSlideConflict(current),
        },
      );
    }

    const updated = await this.findById(id);
    if (!updated) {
      throw new AppError('Slide del Hero no encontrado', 404);
    }
    return updated;
  }

  async ratifyWithVersion(
    id: bigint,
    expectedVersion: number,
    ratificadoPorId: bigint,
  ): Promise<HeroSlideWithMedia> {
    const res = await this.db.heroSlide.updateMany({
      where: { id, version: expectedVersion, deletedAt: null },
      data: {
        estado: 'ratificado',
        ratificadoPorId,
        ratificadoAt: new Date(),
        version: { increment: 1 },
      },
    });

    if (res.count === 0) {
      const current = await this.findById(id);
      if (!current) {
        throw new AppError('Slide del Hero no encontrado', 404);
      }
      throw new AppError(
        'El slide del Hero cambió de versión antes de ratificar.',
        409,
        true,
        'VERSION_CONFLICT',
        {
          serverVersion: current.version,
          serverData: serializeSlideConflict(current),
        },
      );
    }

    const ratified = await this.findById(id);
    if (!ratified) {
      throw new AppError('Slide del Hero no encontrado', 404);
    }
    return ratified;
  }

  async softDeleteWithVersion(id: bigint, expectedVersion?: number): Promise<void> {
    const res = await this.db.heroSlide.updateMany({
      where: {
        id,
        deletedAt: null,
        ...(expectedVersion !== undefined ? { version: expectedVersion } : {}),
      },
      data: {
        deletedAt: new Date(),
        version: { increment: 1 },
      },
    });

    if (res.count === 0) {
      const current = await this.findById(id);
      if (!current) {
        throw new AppError('Slide del Hero no encontrado', 404);
      }
      throw new AppError(
        'El slide del Hero fue modificado antes de eliminarlo.',
        409,
        true,
        'VERSION_CONFLICT',
        {
          serverVersion: current.version,
          serverData: serializeSlideConflict(current),
        },
      );
    }
  }

  async reorderInTx(
    items: Array<{ id: bigint; orden: number; version: number }>,
  ): Promise<HeroSlideWithMedia[]> {
    for (const item of items) {
      const res = await this.db.heroSlide.updateMany({
        where: { id: item.id, version: item.version, deletedAt: null },
        data: {
          orden: item.orden,
          version: { increment: 1 },
        },
      });
      if (res.count === 0) {
        const current = await this.findById(item.id);
        if (!current) {
          throw new AppError(`Slide del Hero ${item.id.toString()} no encontrado`, 404);
        }
        throw new AppError(
          'El orden o versión de los slides del Hero cambió concurrentemente.',
          409,
          true,
          'VERSION_CONFLICT',
          {
            serverVersion: current.version,
            serverData: serializeSlideConflict(current),
          },
        );
      }
    }

    return this.findAllAdmin();
  }
}
