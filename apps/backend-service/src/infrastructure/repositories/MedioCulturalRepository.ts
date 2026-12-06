import type {
  CreateMedioCulturalPayload,
  MedioCultural,
  MedioStreamRecord,
  MedioUsosSummary,
  UpdateMedioCulturalMetadataPayload,
} from '../../domain/entities/MedioCultural.js';
import type {
  IMedioCulturalRepository,
  ListMediosFilter,
  ListMediosResult,
} from '../../domain/interfaces/IMedioCulturalRepository.js';
import { Prisma } from '../../generated/prisma/client.js';
import { prisma as defaultPrisma } from '../../shared/config/prisma.js';
import { AppError } from '../../shared/errors/AppError.js';
import {
  extractTaxonomyOrigins,
  type TaxonomyMediaOriginRaw,
} from '../../shared/utils/taxonomyOrigin.js';

type PrismaClientOrTx = typeof defaultPrisma | Prisma.TransactionClient;

const TAXONOMY_SUMMARY_SELECT = {
  id: true,
  codigo: true,
  namtrikTermino: true,
  espanolTermino: true,
} as const;

const MEDIO_RELATION_INCLUDE = {
  sentido: {
    select: {
      id: true,
      codigo: true,
      tipo: true,
      estado: true,
      espanolGlosa: true,
      nombreCientifico: true,
      namtrikContexto: true,
      respuestaNamtrik: true,
      formas: {
        select: {
          id: true,
          orden: true,
          lema: true,
          variante: true,
        },
        orderBy: { orden: 'asc' as const },
      },
      ubicaciones: {
        select: {
          campo: { select: TAXONOMY_SUMMARY_SELECT },
          subcampo: { select: TAXONOMY_SUMMARY_SELECT },
          microcampo: { select: TAXONOMY_SUMMARY_SELECT },
        },
      },
    },
  },
  forma: {
    select: {
      id: true,
      sentidoId: true,
      lema: true,
      variante: true,
      categoriaGramatical: true,
    },
  },
  campoSemantico: { select: TAXONOMY_SUMMARY_SELECT },
  subcampoSemantico: { select: TAXONOMY_SUMMARY_SELECT },
  microcampo: { select: TAXONOMY_SUMMARY_SELECT },
  variantes: {
    orderBy: { anchoPx: 'asc' as const },
  },
  heroSlides: {
    where: { deletedAt: null },
    select: { id: true },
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
} as const;

function serializeConflictSnapshot(record: MedioCultural): Record<string, unknown> {
  return {
    id: record.id.toString(),
    uuid: record.uuid,
    version: record.version,
    estado: record.estado,
    proposito: record.proposito,
    hablanteAutor: record.hablanteAutor,
    varianteDialectal: record.varianteDialectal,
    descripcionEspanol: record.descripcionEspanol,
    descripcionNamtrik: record.descripcionNamtrik,
    licenciaComunitaria: record.licenciaComunitaria,
    altText: record.altText,
    consentimientoComunitario: record.consentimientoComunitario,
    consentimientoVerificado: record.consentimientoVerificado,
    posterUuid: record.posterUuid,
    sentidoId: record.sentidoId?.toString() ?? null,
    formaId: record.formaId?.toString() ?? null,
    campoSemanticoId: record.campoSemanticoId?.toString() ?? null,
    subcampoSemanticoId: record.subcampoSemanticoId?.toString() ?? null,
    microcampoId: record.microcampoId?.toString() ?? null,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function mapPrismaRecord(raw: unknown): MedioCultural {
  const record = raw as Record<string, unknown>;
  const { heroSlides, taxonomiaMedios, ...rest } = record;
  const hasUsos = Array.isArray(heroSlides) || Array.isArray(taxonomiaMedios);

  if (!hasUsos) {
    return rest as unknown as MedioCultural;
  }

  const rawHeroSlides = Array.isArray(heroSlides) ? (heroSlides as Array<{ id: bigint }>) : [];
  const rawTaxonomiaMedios = Array.isArray(taxonomiaMedios)
    ? (taxonomiaMedios as TaxonomyMediaOriginRaw[])
    : [];

  const usos: MedioUsosSummary = {
    heroSlides: rawHeroSlides.length,
    taxonomiaPortadas: rawTaxonomiaMedios.filter((item) => item.rol === 'portada').length,
    taxonomiaGalerias: rawTaxonomiaMedios.filter((item) => item.rol === 'galeria').length,
  };

  return {
    ...rest,
    usos,
    taxonomiaUsos: extractTaxonomyOrigins(rawTaxonomiaMedios),
    heroSlideId: rawHeroSlides[0]?.id?.toString() ?? null,
  } as unknown as MedioCultural;
}

function buildUpdateData(
  payload: UpdateMedioCulturalMetadataPayload,
): Prisma.MedioCulturalUncheckedUpdateInput {
  return {
    ...(payload.sentidoId !== undefined ? { sentidoId: payload.sentidoId } : {}),
    ...(payload.formaId !== undefined ? { formaId: payload.formaId } : {}),
    ...(payload.campoSemanticoId !== undefined
      ? { campoSemanticoId: payload.campoSemanticoId }
      : {}),
    ...(payload.subcampoSemanticoId !== undefined
      ? { subcampoSemanticoId: payload.subcampoSemanticoId }
      : {}),
    ...(payload.microcampoId !== undefined ? { microcampoId: payload.microcampoId } : {}),
    ...(payload.proposito !== undefined ? { proposito: payload.proposito } : {}),
    ...(payload.duracionSegundos !== undefined
      ? { duracionSegundos: payload.duracionSegundos }
      : {}),
    ...(payload.anchoPx !== undefined ? { anchoPx: payload.anchoPx } : {}),
    ...(payload.altoPx !== undefined ? { altoPx: payload.altoPx } : {}),
    ...(payload.posterUuid !== undefined ? { posterUuid: payload.posterUuid } : {}),
    ...(payload.metadata !== undefined
      ? {
          metadata:
            payload.metadata === null
              ? Prisma.JsonNull
              : (payload.metadata as Prisma.InputJsonValue),
        }
      : {}),
    ...(payload.hablanteAutor !== undefined ? { hablanteAutor: payload.hablanteAutor } : {}),
    ...(payload.varianteDialectal !== undefined
      ? { varianteDialectal: payload.varianteDialectal }
      : {}),
    ...(payload.descripcionEspanol !== undefined
      ? { descripcionEspanol: payload.descripcionEspanol }
      : {}),
    ...(payload.descripcionNamtrik !== undefined
      ? { descripcionNamtrik: payload.descripcionNamtrik }
      : {}),
    ...(payload.licenciaComunitaria !== undefined
      ? { licenciaComunitaria: payload.licenciaComunitaria }
      : {}),
    ...(payload.altText !== undefined ? { altText: payload.altText } : {}),
    ...(payload.consentimientoComunitario !== undefined
      ? { consentimientoComunitario: payload.consentimientoComunitario }
      : {}),
    ...(payload.consentimientoVerificado !== undefined
      ? { consentimientoVerificado: payload.consentimientoVerificado }
      : {}),
    ...(payload.estado !== undefined ? { estado: payload.estado } : {}),
    ...(payload.ultimoEditorId !== undefined ? { ultimoEditorId: payload.ultimoEditorId } : {}),
    ...(payload.ultimoEditorAt !== undefined ? { ultimoEditorAt: payload.ultimoEditorAt } : {}),
    ...(payload.ratificadoPorId !== undefined ? { ratificadoPorId: payload.ratificadoPorId } : {}),
    ...(payload.ratificadoAt !== undefined ? { ratificadoAt: payload.ratificadoAt } : {}),
    version: { increment: 1 },
  };
}

export class PrismaMedioCulturalRepository implements IMedioCulturalRepository {
  constructor(private readonly db: PrismaClientOrTx = defaultPrisma) {}

  async withTransaction<T>(
    callback: (txRepo: IMedioCulturalRepository, txClient: unknown) => Promise<T>,
  ): Promise<T> {
    if ('$transaction' in this.db && typeof this.db.$transaction === 'function') {
      return this.db.$transaction(async (tx) => {
        const txRepo = new PrismaMedioCulturalRepository(tx);
        return callback(txRepo, tx);
      });
    }
    return callback(this, this.db);
  }

  async findById(id: bigint): Promise<MedioCultural | null> {
    const record = await this.db.medioCultural.findFirst({
      where: { id, deletedAt: null },
      include: MEDIO_RELATION_INCLUDE,
    });
    return record ? mapPrismaRecord(record) : null;
  }

  async findByUuid(uuid: string): Promise<MedioCultural | null> {
    const record = await this.db.medioCultural.findFirst({
      where: { uuid, deletedAt: null },
      include: MEDIO_RELATION_INCLUDE,
    });
    return record ? mapPrismaRecord(record) : null;
  }

  /**
   * Consulta ligera para streaming HTTP: evita los joins editoriales/taxonómicos de MEDIO_RELATION_INCLUDE
   * trayendo únicamente los campos requeridos para autorizar y servir el objeto o su variante WebP.
   */
  async findByUuidForStream(uuid: string): Promise<MedioStreamRecord | null> {
    const record = await this.db.medioCultural.findFirst({
      where: { uuid, deletedAt: null },
      select: {
        id: true,
        uuid: true,
        tipo: true,
        estado: true,
        filename: true,
        originalName: true,
        mimetype: true,
        sizeBytes: true,
        hashSha256: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        variantes: {
          orderBy: { anchoPx: 'asc' },
          select: {
            perfil: true,
            formato: true,
            objectKey: true,
            mimeType: true,
            anchoPx: true,
            altoPx: true,
            sizeBytes: true,
            hashSha256: true,
          },
        },
      },
    });
    return record ? (record as unknown as MedioStreamRecord) : null;
  }

  async findByHash(hashSha256: string): Promise<MedioCultural | null> {
    const record = await this.db.medioCultural.findFirst({
      where: { hashSha256, deletedAt: null },
    });
    return record ? mapPrismaRecord(record) : null;
  }

  async findBySentidoId(sentidoId: bigint, soloRatificados = false): Promise<MedioCultural[]> {
    const records = await this.db.medioCultural.findMany({
      where: {
        OR: [{ sentidoId }, { forma: { sentidoId } }],
        deletedAt: null,
        ...(soloRatificados ? { estado: 'ratificado' } : {}),
      },
      include: MEDIO_RELATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return records.map(mapPrismaRecord);
  }

  async findByFormaId(formaId: bigint, soloRatificados = false): Promise<MedioCultural[]> {
    const records = await this.db.medioCultural.findMany({
      where: {
        formaId,
        deletedAt: null,
        ...(soloRatificados ? { estado: 'ratificado' } : {}),
      },
      include: MEDIO_RELATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return records.map(mapPrismaRecord);
  }

  async findSentidoIdByFormaId(formaId: bigint): Promise<bigint | null> {
    const forma = await this.db.formaNamtrik.findUnique({
      where: { id: formaId },
      select: { sentidoId: true },
    });
    return forma?.sentidoId ?? null;
  }

  async create(payload: CreateMedioCulturalPayload): Promise<MedioCultural> {
    const created = await this.db.medioCultural.create({
      data: {
        uuid: payload.uuid,
        sentidoId: payload.sentidoId ?? null,
        formaId: payload.formaId ?? null,
        campoSemanticoId: payload.campoSemanticoId ?? null,
        subcampoSemanticoId: payload.subcampoSemanticoId ?? null,
        microcampoId: payload.microcampoId ?? null,
        tipo: payload.tipo,
        proposito: payload.proposito,
        filename: payload.filename,
        originalName: payload.originalName,
        mimetype: payload.mimetype,
        sizeBytes: payload.sizeBytes,
        hashSha256: payload.hashSha256,
        duracionSegundos: payload.duracionSegundos ?? null,
        anchoPx: payload.anchoPx ?? null,
        altoPx: payload.altoPx ?? null,
        posterUuid: payload.posterUuid ?? null,
        ...(payload.metadata !== undefined
          ? {
              metadata:
                payload.metadata === null
                  ? Prisma.JsonNull
                  : (payload.metadata as Prisma.InputJsonValue),
            }
          : {}),
        estado: payload.estado ?? 'borrador',
        hablanteAutor: payload.hablanteAutor ?? null,
        varianteDialectal: payload.varianteDialectal ?? null,
        descripcionEspanol: payload.descripcionEspanol ?? null,
        descripcionNamtrik: payload.descripcionNamtrik ?? null,
        licenciaComunitaria:
          payload.licenciaComunitaria ?? 'Propiedad Intelectual Colectiva del Pueblo Misak',
        altText: payload.altText ?? null,
        consentimientoComunitario: payload.consentimientoComunitario ?? false,
        consentimientoVerificado: payload.consentimientoVerificado ?? false,
        subidoPorId: payload.subidoPorId ?? null,
        ...(payload.variantes && payload.variantes.length > 0
          ? {
              variantes: {
                create: payload.variantes.map((variant) => ({
                  perfil: variant.perfil,
                  formato: variant.formato,
                  objectKey: variant.objectKey,
                  mimeType: variant.mimeType,
                  anchoPx: variant.anchoPx,
                  altoPx: variant.altoPx,
                  sizeBytes: variant.sizeBytes,
                  hashSha256: variant.hashSha256,
                })),
              },
            }
          : {}),
      },
      include: MEDIO_RELATION_INCLUDE,
    });

    return mapPrismaRecord(created);
  }

  async updateMetadata(
    id: bigint,
    payload: UpdateMedioCulturalMetadataPayload,
    expectedVersion?: number,
  ): Promise<MedioCultural> {
    const data = buildUpdateData(payload);

    if (expectedVersion !== undefined) {
      const updatedCount = await this.db.medioCultural.updateMany({
        where: { id, version: expectedVersion, deletedAt: null },
        data,
      });

      if (updatedCount.count === 0) {
        const current = await this.findById(id);
        if (!current) {
          throw new AppError('Medio cultural no encontrado', 404);
        }
        throw new AppError(
          'El medio cultural fue modificado por otro editor. Recarga los datos antes de guardar.',
          409,
          true,
          'VERSION_CONFLICT',
          {
            serverVersion: current.version,
            serverData: serializeConflictSnapshot(current),
          },
        );
      }

      const fresh = await this.findById(id);
      if (!fresh) {
        throw new AppError('Medio cultural no encontrado', 404);
      }
      return fresh;
    }

    const updated = await this.db.medioCultural.update({
      where: { id },
      data,
      include: MEDIO_RELATION_INCLUDE,
    });

    return mapPrismaRecord(updated);
  }

  async ratify(
    id: bigint,
    ratificadoPorId: bigint,
    expectedVersion?: number,
  ): Promise<MedioCultural> {
    const ratifyData = {
      estado: 'ratificado',
      ratificadoPorId,
      ratificadoAt: new Date(),
      version: { increment: 1 },
    };

    if (expectedVersion !== undefined) {
      const updatedCount = await this.db.medioCultural.updateMany({
        where: { id, version: expectedVersion, deletedAt: null },
        data: ratifyData,
      });

      if (updatedCount.count === 0) {
        const current = await this.findById(id);
        if (!current) {
          throw new AppError('Medio cultural no encontrado', 404);
        }
        throw new AppError(
          'El medio cultural cambió de versión antes de ratificar. Recarga antes de continuar.',
          409,
          true,
          'VERSION_CONFLICT',
          {
            serverVersion: current.version,
            serverData: serializeConflictSnapshot(current),
          },
        );
      }

      const fresh = await this.findById(id);
      if (!fresh) {
        throw new AppError('Medio cultural no encontrado', 404);
      }
      return fresh;
    }

    const ratified = await this.db.medioCultural.update({
      where: { id },
      data: ratifyData,
      include: MEDIO_RELATION_INCLUDE,
    });

    return mapPrismaRecord(ratified);
  }

  async softDelete(id: bigint): Promise<void> {
    await this.db.medioCultural.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async list(filter: ListMediosFilter): Promise<ListMediosResult> {
    const andConditions: Record<string, unknown>[] = [];

    if (filter.sentidoId) {
      andConditions.push({
        OR: [{ sentidoId: filter.sentidoId }, { forma: { sentidoId: filter.sentidoId } }],
      });
    }

    if (filter.query) {
      const raw = filter.query.trim();
      const unaccented = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const withTheta = unaccented.replace(/o/gi, 'ɵ');
      const withO = unaccented.replace(/[ɵø∅ɨ]/gi, 'o');
      const variants = Array.from(new Set([raw, unaccented, withTheta, withO])).filter(Boolean);
      if (variants.length > 0) {
        andConditions.push({
          OR: variants.flatMap((q) => [
            { originalName: { contains: q, mode: 'insensitive' as const } },
            { hablanteAutor: { contains: q, mode: 'insensitive' as const } },
            { varianteDialectal: { contains: q, mode: 'insensitive' as const } },
            { descripcionEspanol: { contains: q, mode: 'insensitive' as const } },
            { descripcionNamtrik: { contains: q, mode: 'insensitive' as const } },
            { altText: { contains: q, mode: 'insensitive' as const } },
            { sentido: { codigo: { contains: q, mode: 'insensitive' as const } } },
            { sentido: { espanolGlosa: { contains: q, mode: 'insensitive' as const } } },
            { sentido: { nombreCientifico: { contains: q, mode: 'insensitive' as const } } },
            {
              sentido: {
                formas: { some: { lema: { contains: q, mode: 'insensitive' as const } } },
              },
            },
            { forma: { lema: { contains: q, mode: 'insensitive' as const } } },
            { campoSemantico: { espanolTermino: { contains: q, mode: 'insensitive' as const } } },
            {
              subcampoSemantico: { espanolTermino: { contains: q, mode: 'insensitive' as const } },
            },
            { microcampo: { espanolTermino: { contains: q, mode: 'insensitive' as const } } },
          ]),
        });
      }
    }

    const where = {
      deletedAt: null,
      ...(filter.tipo ? { tipo: filter.tipo } : {}),
      ...(filter.estado ? { estado: filter.estado } : {}),
      ...(filter.origen === 'taxonomia'
        ? { taxonomiaMedios: { some: { deletedAt: null } } }
        : filter.origen === 'directo'
          ? { taxonomiaMedios: { none: { deletedAt: null } } }
          : {}),
      ...(filter.formaId ? { formaId: filter.formaId } : {}),
      ...(filter.campoSemanticoId ? { campoSemanticoId: filter.campoSemanticoId } : {}),
      ...(filter.subcampoSemanticoId ? { subcampoSemanticoId: filter.subcampoSemanticoId } : {}),
      ...(filter.microcampoId ? { microcampoId: filter.microcampoId } : {}),
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    };

    const [items, total] = await Promise.all([
      this.db.medioCultural.findMany({
        where,
        include: MEDIO_RELATION_INCLUDE,
        take: filter.limit ?? 20,
        skip: filter.offset ?? 0,
        orderBy: { createdAt: 'desc' },
      }),
      this.db.medioCultural.count({ where }),
    ]);

    return {
      items: items.map(mapPrismaRecord),
      total,
    };
  }
}
