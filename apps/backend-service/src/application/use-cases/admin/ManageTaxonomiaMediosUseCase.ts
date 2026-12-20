/**
 * ManageTaxonomiaMediosUseCase
 * Spec 017 (T-025, R-008, R-009, R-017) — Gestión de portada única y galería
 * fotográfica ordenada para nodos taxonómicos (`campo`, `subcampo`, `microcampo`)
 * sobre `taxonomia_medios`, con reemplazo transaccional de portada, OCC y auditoría.
 */

import type { Prisma, PrismaClient } from '../../../generated/prisma/client.js';
import { AuditService } from '../../../shared/audit/AuditService.js';
import { prisma as defaultPrisma } from '../../../shared/config/prisma.js';
import { AppError } from '../../../shared/errors/AppError.js';

export type TaxonomyNivelInput = 'campo' | 'subcampo' | 'microcampo' | 'subnivel';
export type NormalizedTaxonomyNivel = 'campo' | 'subcampo' | 'microcampo';

export interface TaxonomiaMediaActor {
  userId: bigint;
  username: string;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

export interface AssignTaxonomiaMediaInput {
  medioId: bigint;
  rol: 'portada' | 'galeria';
  focalX?: number | undefined;
  focalY?: number | undefined;
  caption?: string | null | undefined;
  orden?: number | undefined;
  nodeVersion?: number | undefined;
}

export interface UpdateTaxonomiaMediaInput {
  rol?: 'portada' | 'galeria' | undefined;
  focalX?: number | undefined;
  focalY?: number | undefined;
  caption?: string | null | undefined;
  version: number;
}

const TAXONOMIA_MEDIA_INCLUDE = {
  medio: {
    include: {
      variantes: {
        orderBy: { anchoPx: 'asc' as const },
      },
      heroSlides: {
        where: { deletedAt: null },
        select: {
          id: true,
          activo: true,
          estado: true,
          orden: true,
          version: true,
        },
        orderBy: { orden: 'asc' as const },
        take: 1,
      },
    },
  },
} as const;

export type TaxonomiaMedioWithMedia = Prisma.TaxonomiaMedioGetPayload<{
  include: typeof TAXONOMIA_MEDIA_INCLUDE;
}>;

export interface SerializedTaxonomyHeroSlideRef {
  id: string;
  activo: boolean;
  estado: string;
  orden: number;
  version: number;
}

export interface SerializedTaxonomyMediaLink {
  id: string;
  uuid: string;
  medioId: string;
  rol: 'portada' | 'galeria';
  orden: number;
  focalX: number;
  focalY: number;
  caption: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  heroSlide: SerializedTaxonomyHeroSlideRef | null;
  medio: {
    id: string;
    uuid: string;
    tipo: string;
    estado: string;
    altText: string | null;
    descripcionEspanol: string | null;
    descripcionNamtrik: string | null;
    hablanteAutor: string | null;
    licenciaComunitaria: string;
    anchoPx: number | null;
    altoPx: number | null;
    adminStreamUrl: string;
    thumbUrl: string;
  };
}

export interface TaxonomyMediaCollectionResult {
  portada: SerializedTaxonomyMediaLink | null;
  galeria: SerializedTaxonomyMediaLink[];
}

function normalizeNivel(nivel: TaxonomyNivelInput): NormalizedTaxonomyNivel {
  return nivel === 'subnivel' ? 'microcampo' : nivel;
}

function nodeWhere(nivel: NormalizedTaxonomyNivel, nodoId: bigint) {
  if (nivel === 'campo') return { campoSemanticoId: nodoId };
  if (nivel === 'subcampo') return { subcampoSemanticoId: nodoId };
  return { microcampoId: nodoId };
}

function serializeLink(link: TaxonomiaMedioWithMedia): SerializedTaxonomyMediaLink {
  const activeHero = link.medio.heroSlides?.[0];
  return {
    id: link.id.toString(),
    uuid: link.uuid,
    medioId: link.medioId.toString(),
    rol: link.rol === 'portada' ? 'portada' : 'galeria',
    orden: link.orden,
    focalX: link.focalX,
    focalY: link.focalY,
    caption: link.caption ?? null,
    version: link.version,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
    heroSlide: activeHero
      ? {
          id: activeHero.id.toString(),
          activo: activeHero.activo,
          estado: activeHero.estado,
          orden: activeHero.orden,
          version: activeHero.version,
        }
      : null,
    medio: {
      id: link.medio.id.toString(),
      uuid: link.medio.uuid,
      tipo: link.medio.tipo,
      estado: link.medio.estado,
      altText: link.medio.altText ?? null,
      descripcionEspanol: link.medio.descripcionEspanol ?? null,
      descripcionNamtrik: link.medio.descripcionNamtrik ?? null,
      hablanteAutor: link.medio.hablanteAutor ?? null,
      licenciaComunitaria: link.medio.licenciaComunitaria,
      anchoPx: link.medio.anchoPx ?? null,
      altoPx: link.medio.altoPx ?? null,
      adminStreamUrl: `/api/admin/medios/${link.medio.id.toString()}/stream`,
      thumbUrl: `/api/admin/medios/${link.medio.id.toString()}/stream?v=thumb_320`,
    },
  };
}

export class ManageTaxonomiaMediosUseCase {
  constructor(
    private readonly prisma: PrismaClient = defaultPrisma,
    private readonly auditService: AuditService = new AuditService(),
  ) {}

  private async ensureNodeExists(
    tx: Prisma.TransactionClient | PrismaClient,
    nivel: NormalizedTaxonomyNivel,
    nodoId: bigint,
  ): Promise<{ id: bigint; version: number; updatedAt: Date }> {
    const node =
      nivel === 'campo'
        ? await tx.campoSemantico.findFirst({
            where: { id: nodoId, deletedAt: null },
            select: { id: true, version: true, updatedAt: true },
          })
        : nivel === 'subcampo'
          ? await tx.subcampoSemantico.findFirst({
              where: { id: nodoId, deletedAt: null },
              select: { id: true, version: true, updatedAt: true },
            })
          : await tx.microcampo.findFirst({
              where: { id: nodoId, deletedAt: null },
              select: { id: true, version: true, updatedAt: true },
            });

    if (!node) {
      throw new AppError(`Nodo de taxonomía (${nivel} #${nodoId.toString()}) no encontrado.`, 404);
    }
    return node;
  }

  private async loadCollection(
    tx: Prisma.TransactionClient | PrismaClient,
    nivel: NormalizedTaxonomyNivel,
    nodoId: bigint,
  ): Promise<TaxonomyMediaCollectionResult> {
    const links = await tx.taxonomiaMedio.findMany({
      where: {
        ...nodeWhere(nivel, nodoId),
        deletedAt: null,
        medio: { deletedAt: null },
      },
      orderBy: [{ orden: 'asc' }, { id: 'asc' }],
      include: TAXONOMIA_MEDIA_INCLUDE,
    });

    const portadaRow = links.find((row) => row.rol === 'portada');
    const galeriaRows = links.filter((row) => row.rol === 'galeria');

    return {
      portada: portadaRow ? serializeLink(portadaRow) : null,
      galeria: galeriaRows.map(serializeLink),
    };
  }

  async list(
    nivelInput: TaxonomyNivelInput,
    nodoId: bigint,
  ): Promise<TaxonomyMediaCollectionResult> {
    const nivel = normalizeNivel(nivelInput);
    await this.ensureNodeExists(this.prisma, nivel, nodoId);
    return this.loadCollection(this.prisma, nivel, nodoId);
  }

  async assign(
    nivelInput: TaxonomyNivelInput,
    nodoId: bigint,
    input: AssignTaxonomiaMediaInput,
    actor: TaxonomiaMediaActor,
  ): Promise<TaxonomyMediaCollectionResult> {
    const nivel = normalizeNivel(nivelInput);

    const medio = await this.prisma.medioCultural.findFirst({
      where: { id: input.medioId, deletedAt: null },
      select: { id: true, uuid: true, tipo: true, estado: true },
    });
    if (!medio) {
      throw new AppError('El medio cultural seleccionado no existe.', 404);
    }
    if (medio.tipo !== 'imagen') {
      throw new AppError(
        'Solo se pueden asignar imágenes culturales como portada o galería taxonómica.',
        400,
        true,
        'INVALID_MEDIA_TYPE',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const node = await this.ensureNodeExists(tx, nivel, nodoId);
      if (input.nodeVersion !== undefined && node.version !== input.nodeVersion) {
        throw new AppError(
          'El nodo taxonómico fue modificado por otro editor antes de vincular el medio.',
          409,
          true,
          'VERSION_CONFLICT',
          {
            serverVersion: node.version,
            serverData: {
              version: node.version,
              updatedAt: node.updatedAt.toISOString(),
            },
          },
        );
      }

      const fkWhere = nodeWhere(nivel, nodoId);
      const ahora = new Date();

      const existingSameMedio = await tx.taxonomiaMedio.findFirst({
        where: {
          ...fkWhere,
          medioId: input.medioId,
          deletedAt: null,
        },
      });

      if (input.rol === 'portada') {
        // Desvincular portada anterior distinta en la misma transacción para respetar índice único parcial
        await tx.taxonomiaMedio.updateMany({
          where: {
            ...fkWhere,
            rol: 'portada',
            deletedAt: null,
            ...(existingSameMedio ? { id: { not: existingSameMedio.id } } : {}),
          },
          data: {
            deletedAt: ahora,
            version: { increment: 1 },
          },
        });
      }

      let targetLinkId: bigint;
      if (existingSameMedio) {
        const updated = await tx.taxonomiaMedio.update({
          where: { id: existingSameMedio.id },
          data: {
            rol: input.rol,
            ...(input.focalX !== undefined ? { focalX: input.focalX } : {}),
            ...(input.focalY !== undefined ? { focalY: input.focalY } : {}),
            ...(input.caption !== undefined ? { caption: input.caption?.trim() || null } : {}),
            ...(input.orden !== undefined ? { orden: input.orden } : {}),
            version: { increment: 1 },
          },
        });
        targetLinkId = updated.id;
      } else {
        let nextOrden = input.orden;
        if (nextOrden === undefined) {
          const maxRow = await tx.taxonomiaMedio.findFirst({
            where: { ...fkWhere, rol: input.rol, deletedAt: null },
            orderBy: { orden: 'desc' },
            select: { orden: true },
          });
          nextOrden = (maxRow?.orden ?? -1) + 1;
        }

        const created = await tx.taxonomiaMedio.create({
          data: {
            medioId: input.medioId,
            ...fkWhere,
            rol: input.rol,
            orden: nextOrden,
            focalX: input.focalX ?? 50,
            focalY: input.focalY ?? 50,
            caption: input.caption?.trim() || null,
            creadoPorId: actor.userId,
          },
        });
        targetLinkId = created.id;
      }

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'TAXONOMIA_MEDIA_ASSIGN',
        entity: 'taxonomia_medios',
        entityId: targetLinkId.toString(),
        newData: {
          nivel,
          nodoId: nodoId.toString(),
          medioId: input.medioId.toString(),
          medioUuid: medio.uuid,
          rol: input.rol,
          focalX: input.focalX,
          focalY: input.focalY,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return this.loadCollection(tx, nivel, nodoId);
    });
  }

  async updateLink(
    nivelInput: TaxonomyNivelInput,
    nodoId: bigint,
    vinculoId: bigint,
    input: UpdateTaxonomiaMediaInput,
    actor: TaxonomiaMediaActor,
  ): Promise<TaxonomyMediaCollectionResult> {
    const nivel = normalizeNivel(nivelInput);
    const fkWhere = nodeWhere(nivel, nodoId);

    return this.prisma.$transaction(async (tx) => {
      await this.ensureNodeExists(tx, nivel, nodoId);

      const existing = await tx.taxonomiaMedio.findFirst({
        where: { id: vinculoId, ...fkWhere, deletedAt: null },
      });
      if (!existing) {
        throw new AppError('Vínculo multimedia taxonómico no encontrado.', 404);
      }

      if (input.rol === 'portada' && existing.rol !== 'portada') {
        await tx.taxonomiaMedio.updateMany({
          where: {
            ...fkWhere,
            rol: 'portada',
            deletedAt: null,
            id: { not: vinculoId },
          },
          data: {
            deletedAt: new Date(),
            version: { increment: 1 },
          },
        });
      }

      const res = await tx.taxonomiaMedio.updateMany({
        where: {
          id: vinculoId,
          ...fkWhere,
          version: input.version,
          deletedAt: null,
        },
        data: {
          ...(input.rol !== undefined ? { rol: input.rol } : {}),
          ...(input.focalX !== undefined ? { focalX: input.focalX } : {}),
          ...(input.focalY !== undefined ? { focalY: input.focalY } : {}),
          ...(input.caption !== undefined ? { caption: input.caption?.trim() || null } : {}),
          version: { increment: 1 },
        },
      });

      if (res.count === 0) {
        const fresh = await tx.taxonomiaMedio.findUnique({ where: { id: vinculoId } });
        throw new AppError(
          'El vínculo multimedia fue modificado por otro usuario.',
          409,
          true,
          'VERSION_CONFLICT',
          {
            serverVersion: fresh?.version ?? input.version + 1,
            serverData: fresh
              ? {
                  id: fresh.id.toString(),
                  version: fresh.version,
                  updatedAt: fresh.updatedAt.toISOString(),
                }
              : undefined,
          },
        );
      }

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'TAXONOMIA_MEDIA_UPDATE',
        entity: 'taxonomia_medios',
        entityId: vinculoId.toString(),
        oldData: {
          rol: existing.rol,
          focalX: existing.focalX,
          focalY: existing.focalY,
          version: existing.version,
        },
        newData: {
          rol: input.rol ?? existing.rol,
          focalX: input.focalX ?? existing.focalX,
          focalY: input.focalY ?? existing.focalY,
          version: existing.version + 1,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return this.loadCollection(tx, nivel, nodoId);
    });
  }

  async reorderGaleria(
    nivelInput: TaxonomyNivelInput,
    nodoId: bigint,
    items: Array<{ id: bigint; orden: number; version: number }>,
    actor: TaxonomiaMediaActor,
  ): Promise<TaxonomyMediaCollectionResult> {
    const nivel = normalizeNivel(nivelInput);
    const fkWhere = nodeWhere(nivel, nodoId);

    return this.prisma.$transaction(async (tx) => {
      await this.ensureNodeExists(tx, nivel, nodoId);

      for (const item of items) {
        const res = await tx.taxonomiaMedio.updateMany({
          where: {
            id: item.id,
            ...fkWhere,
            rol: 'galeria',
            version: item.version,
            deletedAt: null,
          },
          data: {
            orden: item.orden,
            version: { increment: 1 },
          },
        });

        if (res.count === 0) {
          const fresh = await tx.taxonomiaMedio.findUnique({ where: { id: item.id } });
          if (!fresh || fresh.deletedAt !== null) {
            throw new AppError(`Elemento de galería #${item.id.toString()} no encontrado.`, 404);
          }
          throw new AppError(
            'Uno o más elementos de la galería cambiaron de versión antes de reordenar.',
            409,
            true,
            'VERSION_CONFLICT',
            {
              serverVersion: fresh.version,
              serverData: {
                id: fresh.id.toString(),
                version: fresh.version,
                updatedAt: fresh.updatedAt.toISOString(),
              },
            },
          );
        }
      }

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'TAXONOMIA_MEDIA_REORDER',
        entity: 'taxonomia_medios',
        entityId: `${nivel}:${nodoId.toString()}`,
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

      return this.loadCollection(tx, nivel, nodoId);
    });
  }

  async unlink(
    nivelInput: TaxonomyNivelInput,
    nodoId: bigint,
    vinculoId: bigint,
    expectedVersion: number | undefined,
    actor: TaxonomiaMediaActor,
  ): Promise<TaxonomyMediaCollectionResult> {
    const nivel = normalizeNivel(nivelInput);
    const fkWhere = nodeWhere(nivel, nodoId);

    return this.prisma.$transaction(async (tx) => {
      await this.ensureNodeExists(tx, nivel, nodoId);

      const existing = await tx.taxonomiaMedio.findFirst({
        where: { id: vinculoId, ...fkWhere, deletedAt: null },
      });
      if (!existing) {
        throw new AppError('Vínculo multimedia taxonómico no encontrado.', 404);
      }

      const ahora = new Date();
      if (expectedVersion !== undefined) {
        const res = await tx.taxonomiaMedio.updateMany({
          where: {
            id: vinculoId,
            ...fkWhere,
            version: expectedVersion,
            deletedAt: null,
          },
          data: {
            deletedAt: ahora,
            version: { increment: 1 },
          },
        });
        if (res.count === 0) {
          const fresh = await tx.taxonomiaMedio.findUnique({ where: { id: vinculoId } });
          throw new AppError(
            'El vínculo multimedia fue modificado por otro usuario antes de desvincular.',
            409,
            true,
            'VERSION_CONFLICT',
            {
              serverVersion: fresh?.version ?? existing.version,
              serverData: fresh
                ? {
                    id: fresh.id.toString(),
                    version: fresh.version,
                    updatedAt: fresh.updatedAt.toISOString(),
                  }
                : undefined,
            },
          );
        }
      } else {
        await tx.taxonomiaMedio.update({
          where: { id: vinculoId },
          data: {
            deletedAt: ahora,
            version: { increment: 1 },
          },
        });
      }

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'TAXONOMIA_MEDIA_UNLINK',
        entity: 'taxonomia_medios',
        entityId: vinculoId.toString(),
        oldData: {
          nivel,
          nodoId: nodoId.toString(),
          medioId: existing.medioId.toString(),
          rol: existing.rol,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return this.loadCollection(tx, nivel, nodoId);
    });
  }
}
