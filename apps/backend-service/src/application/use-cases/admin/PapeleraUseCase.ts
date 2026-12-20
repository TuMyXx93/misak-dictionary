/**
 * Papelera de la taxonomía: listar y restaurar nodos borrados lógicamente.
 * La restauración reactiva solo el nodo; sus hijos conservan su estado.
 * Si el código o el nombre ya están ocupados por un registro activo, se
 * devuelve 409 y no se modifica nada.
 */

import { Prisma } from '../../../generated/prisma/client.js';
import { AuditService } from '../../../shared/audit/AuditService.js';
import { prisma } from '../../../shared/config/prisma.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { createStorageService } from '../../../shared/storage/storage.factory.js';
import type { IStorageService } from '../../../shared/storage/storage.service.js';
import {
  type RatifiedMediaMetaCache,
  ratifiedMediaMetaCache,
} from '../media/RatifiedMediaMetaCache.js';

export const NIVELES_PAPELERA = ['campo', 'subcampo', 'microcampo', 'sentido', 'medio'] as const;
export type NivelPapelera = (typeof NIVELES_PAPELERA)[number];

const RETENCION_PAPELERA_DIAS = 30;

export interface ElementoPapelera {
  nivel: NivelPapelera;
  id: string;
  codigo: string;
  namtrik: string | null;
  espanol: string;
  eliminadoAt: Date;
}

export interface ActorAuditoria {
  userId: bigint;
  username: string;
}

const auditService = new AuditService();
const DEFAULT_STORAGE_DELETE_RETRY_DELAY_MS = 250;

export interface PapeleraUseCaseOptions {
  storageService?: IStorageService | undefined;
  retryDelayMs?: number | undefined;
  metaCache?: RatifiedMediaMetaCache | undefined;
}

function isPapeleraOptions(value: unknown): value is PapeleraUseCaseOptions {
  return (
    typeof value === 'object' &&
    value !== null &&
    ('storageService' in value || 'retryDelayMs' in value || 'metaCache' in value)
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export interface ListPapeleraOptions {
  soloMedios?: boolean;
  incluirDiccionario?: boolean;
  incluirMedios?: boolean;
}

function buildMediaCascadeWhere(nivel: Exclude<NivelPapelera, 'medio'>, id: bigint) {
  if (nivel === 'campo') {
    return {
      OR: [
        { campoSemanticoId: id },
        { subcampoSemantico: { campoSemanticoId: id } },
        { microcampo: { subcampoSemantico: { campoSemanticoId: id } } },
      ],
    };
  }
  if (nivel === 'subcampo') {
    return {
      OR: [{ subcampoSemanticoId: id }, { microcampo: { subcampoSemanticoId: id } }],
    };
  }
  if (nivel === 'microcampo') {
    return { microcampoId: id };
  }
  return {
    OR: [{ sentidoId: id }, { forma: { sentidoId: id } }],
  };
}

export class PapeleraUseCase {
  private readonly injectedStorageService?: IStorageService | undefined;
  private readonly retryDelayMs: number;
  private readonly metaCache: RatifiedMediaMetaCache;
  private lazyStorageService?: IStorageService | undefined;

  constructor(
    dbOrOptions?: typeof prisma | PapeleraUseCaseOptions,
    maybeOptions?: PapeleraUseCaseOptions,
  ) {
    const resolvedOptions = isPapeleraOptions(dbOrOptions) ? dbOrOptions : maybeOptions;
    this.injectedStorageService = resolvedOptions?.storageService;
    this.retryDelayMs = resolvedOptions?.retryDelayMs ?? DEFAULT_STORAGE_DELETE_RETRY_DELAY_MS;
    this.metaCache = resolvedOptions?.metaCache ?? ratifiedMediaMetaCache;
  }

  private getStorageService(): IStorageService {
    if (this.injectedStorageService) {
      return this.injectedStorageService;
    }
    this.lazyStorageService ??= createStorageService();
    return this.lazyStorageService;
  }

  private async deleteStorageObjectsWithRetry(
    nivel: NivelPapelera,
    id: bigint,
    objectKeys: string[],
  ): Promise<void> {
    const storage = this.getStorageService();
    let pendingKeys = objectKeys;
    let lastError: unknown;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0 && this.retryDelayMs > 0) {
        await sleep(this.retryDelayMs);
      }
      try {
        const result = await storage.deleteObjects(pendingKeys);
        if (result.failed.length === 0) {
          return;
        }
        if (attempt === 0) {
          pendingKeys = result.failed
            .map((item) => item.objectKey)
            .filter((k) => k.trim().length > 0);
          if (pendingKeys.length === 0) {
            for (const failedItem of result.failed) {
              console.error(
                JSON.stringify({
                  event: 'PAPELERA_PURGE_STORAGE_DELETE_FAILED',
                  nivel,
                  id: id.toString(),
                  objectKey: failedItem.objectKey,
                  error: failedItem.reason,
                }),
              );
            }
            return;
          }
          continue;
        }

        for (const failedItem of result.failed) {
          console.error(
            JSON.stringify({
              event: 'PAPELERA_PURGE_STORAGE_DELETE_FAILED',
              nivel,
              id: id.toString(),
              objectKey: failedItem.objectKey,
              error: failedItem.reason,
            }),
          );
        }
        return;
      } catch (storageErr: unknown) {
        lastError = storageErr;
      }
    }

    if (lastError !== undefined) {
      console.error(
        JSON.stringify({
          event: 'PAPELERA_PURGE_STORAGE_DELETE_FAILED',
          nivel,
          id: id.toString(),
          error: lastError instanceof Error ? lastError.message : String(lastError),
        }),
      );
    }
  }

  async listar(options?: ListPapeleraOptions): Promise<ElementoPapelera[]> {
    const incluirDiccionario = options?.incluirDiccionario ?? !options?.soloMedios;
    const incluirMedios = options?.incluirMedios ?? true;
    const [campos, subcampos, microcampos, sentidos, medios] = await Promise.all([
      !incluirDiccionario
        ? Promise.resolve([])
        : prisma.campoSemantico.findMany({
            where: { deletedAt: { not: null } },
            orderBy: { deletedAt: 'desc' },
            take: 200,
          }),
      !incluirDiccionario
        ? Promise.resolve([])
        : prisma.subcampoSemantico.findMany({
            where: { deletedAt: { not: null } },
            orderBy: { deletedAt: 'desc' },
            take: 200,
          }),
      !incluirDiccionario
        ? Promise.resolve([])
        : prisma.microcampo.findMany({
            where: { deletedAt: { not: null } },
            orderBy: { deletedAt: 'desc' },
            take: 200,
          }),
      !incluirDiccionario
        ? Promise.resolve([])
        : prisma.sentidoLexico.findMany({
            where: { deletedAt: { not: null } },
            include: { formas: { orderBy: { orden: 'asc' }, take: 1 } },
            orderBy: { deletedAt: 'desc' },
            take: 200,
          }),
      incluirMedios && prisma.medioCultural?.findMany
        ? prisma.medioCultural.findMany({
            where: { deletedAt: { not: null } },
            orderBy: { deletedAt: 'desc' },
            take: 200,
          })
        : Promise.resolve([]),
    ]);

    const elementos: ElementoPapelera[] = [
      ...campos.map((c) => ({
        nivel: 'campo' as const,
        id: c.id.toString(),
        codigo: c.codigo,
        namtrik: c.namtrikTermino,
        espanol: c.espanolTermino,
        eliminadoAt: c.deletedAt as Date,
      })),
      ...subcampos.map((s) => ({
        nivel: 'subcampo' as const,
        id: s.id.toString(),
        codigo: s.codigo,
        namtrik: s.namtrikTermino,
        espanol: s.espanolTermino,
        eliminadoAt: s.deletedAt as Date,
      })),
      ...microcampos.map((m) => ({
        nivel: 'microcampo' as const,
        id: m.id.toString(),
        codigo: m.codigo,
        namtrik: m.namtrikTermino,
        espanol: m.espanolTermino,
        eliminadoAt: m.deletedAt as Date,
      })),
      ...(sentidos ?? []).map((s) => ({
        nivel: 'sentido' as const,
        id: s.id.toString(),
        codigo: s.codigo,
        namtrik: s.formas[0]?.lema ?? null,
        espanol: s.espanolGlosa,
        eliminadoAt: s.deletedAt as Date,
      })),
      ...(medios ?? []).map((m) => ({
        nivel: 'medio' as const,
        id: m.id.toString(),
        codigo: `MED-${m.id.toString()}`,
        namtrik: m.descripcionNamtrik ?? m.hablanteAutor ?? null,
        espanol: m.descripcionEspanol || m.originalName || m.uuid,
        eliminadoAt: m.deletedAt as Date,
      })),
    ];

    return elementos.sort((a, b) => b.eliminadoAt.getTime() - a.eliminadoAt.getTime());
  }

  async restaurar(nivel: NivelPapelera, id: bigint, actor: ActorAuditoria): Promise<void> {
    const antes = await this.buscarEliminado(nivel, id);

    try {
      await this.reactivar(nivel, id);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(
          'No se puede restaurar: el código, el slug o el nombre ya están en uso por un registro activo',
          409,
        );
      }
      throw error;
    }

    if (nivel === 'medio' && 'uuid' in antes && typeof antes.uuid === 'string') {
      this.metaCache.invalidate(antes.uuid);
    }

    await auditService.record({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      action: 'restore',
      entity: nivel,
      entityId: id.toString(),
      oldData: { deletedAt: antes.deletedAt?.toISOString() ?? null },
      newData: { deletedAt: null },
    });
  }

  async purgar(
    nivel: NivelPapelera,
    id: bigint,
    confirmCodigo: string,
    actor: { userId: bigint; username: string; roles: string[] },
  ): Promise<void> {
    if (!actor.roles.includes('super_admin')) {
      throw new AppError(
        'Solo el rol super_admin tiene autorización para purgar elementos de la papelera',
        403,
      );
    }

    const elemento = await this.buscarEliminado(nivel, id);
    const codigoElemento = 'codigo' in elemento ? elemento.codigo : `MED-${elemento.id.toString()}`;

    if (codigoElemento !== confirmCodigo) {
      throw new AppError('El código de confirmación no coincide con el elemento a purgar', 400);
    }

    const ahora = new Date();
    const eliminadoAt = new Date(elemento.deletedAt ?? ahora);
    const diasTranscurridos = Math.floor(
      (ahora.getTime() - eliminadoAt.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (diasTranscurridos < RETENCION_PAPELERA_DIAS) {
      throw new AppError(
        'No se puede purgar: se requiere una retención mínima de 30 días en papelera',
        409,
      );
    }

    // Verificar dependencias activas (R-017)
    if (nivel === 'campo') {
      const subcamposActivos = await prisma.subcampoSemantico.count({
        where: { campoSemanticoId: id, deletedAt: null },
      });
      if (subcamposActivos > 0) {
        throw new AppError('No se puede purgar: el campo tiene subcampos activos', 409);
      }
      const sentidosActivos = await prisma.sentidoUbicacion.count({
        where: { campoSemanticoId: id, sentido: { deletedAt: null } },
      });
      if (sentidosActivos > 0) {
        throw new AppError('No se puede purgar: el campo tiene sentidos activos asociados', 409);
      }
    } else if (nivel === 'subcampo') {
      const microcamposActivos = await prisma.microcampo.count({
        where: { subcampoSemanticoId: id, deletedAt: null },
      });
      if (microcamposActivos > 0) {
        throw new AppError('No se puede purgar: el subcampo tiene microcampos activos', 409);
      }
      const sentidosActivos = await prisma.sentidoUbicacion.count({
        where: { subcampoSemanticoId: id, sentido: { deletedAt: null } },
      });
      if (sentidosActivos > 0) {
        throw new AppError('No se puede purgar: el subcampo tiene sentidos activos asociados', 409);
      }
    } else if (nivel === 'microcampo') {
      const subnivelesActivos = await prisma.microcampo.count({
        where: { padreId: id, deletedAt: null },
      });
      if (subnivelesActivos > 0) {
        throw new AppError('No se puede purgar: el microcampo tiene subniveles activos', 409);
      }
      const sentidosActivos = await prisma.sentidoUbicacion.count({
        where: { microcampoId: id, sentido: { deletedAt: null } },
      });
      if (sentidosActivos > 0) {
        throw new AppError(
          'No se puede purgar: el microcampo tiene sentidos activos asociados',
          409,
        );
      }
    }

    // Evitar purgar padres que aún tengan medios culturales activos (deletedAt: null)
    if (nivel !== 'medio' && typeof prisma.medioCultural?.count === 'function') {
      const mediosActivos = await prisma.medioCultural.count({
        where: {
          deletedAt: null,
          ...buildMediaCascadeWhere(nivel, id),
        },
      });
      if (mediosActivos > 0) {
        throw new AppError(
          `No se puede purgar: el ${nivel} tiene ${mediosActivos} medio(s) cultural(es) activo(s) asociados`,
          409,
        );
      }
    }

    const archivosAPurgar: string[] = [];
    const uuidsAInvalidar: string[] = [];

    await prisma.$transaction(async (tx) => {
      let cascadedMedia: Array<{
        id: bigint;
        uuid: string;
        filename: string;
        variantes?: Array<{ objectKey: string }>;
      }> = [];
      if (nivel !== 'medio' && typeof tx.medioCultural?.findMany === 'function') {
        cascadedMedia = await tx.medioCultural.findMany({
          where: {
            deletedAt: { not: null },
            ...buildMediaCascadeWhere(nivel, id),
          },
          select: {
            id: true,
            uuid: true,
            filename: true,
            variantes: { select: { objectKey: true } },
          },
        });
        for (const medio of cascadedMedia) {
          if (medio.uuid) {
            uuidsAInvalidar.push(medio.uuid);
          }
          if (medio.filename) {
            archivosAPurgar.push(medio.filename);
          }
          for (const variante of medio.variantes ?? []) {
            if (variante.objectKey) {
              archivosAPurgar.push(variante.objectKey);
            }
          }
        }
      } else if (nivel === 'medio') {
        if ('uuid' in elemento && typeof elemento.uuid === 'string' && elemento.uuid) {
          uuidsAInvalidar.push(elemento.uuid);
        }
        if ('filename' in elemento && typeof elemento.filename === 'string' && elemento.filename) {
          archivosAPurgar.push(elemento.filename);
        }
        if (typeof tx.medioVariante?.findMany === 'function') {
          const variantes = await tx.medioVariante.findMany({
            where: { medioId: id },
            select: { objectKey: true },
          });
          for (const variante of variantes) {
            if (variante.objectKey) {
              archivosAPurgar.push(variante.objectKey);
            }
          }
        }
      }

      // Snapshot previo para auditoría
      const snapshot: Record<string, unknown> = { ...elemento };
      for (const [k, v] of Object.entries(snapshot)) {
        if (typeof v === 'bigint') snapshot[k] = v.toString();
        else if (v instanceof Date) snapshot[k] = v.toISOString();
      }
      if (cascadedMedia.length > 0) {
        snapshot['cascadedMediaCount'] = cascadedMedia.length;
        snapshot['cascadedMediaIds'] = cascadedMedia.map((m) => m.id.toString());
      }

      if (nivel === 'campo') {
        await tx.campoSemantico.delete({ where: { id } });
      } else if (nivel === 'subcampo') {
        await tx.subcampoSemantico.delete({ where: { id } });
      } else if (nivel === 'microcampo') {
        await tx.microcampo.delete({ where: { id } });
      } else if (nivel === 'sentido') {
        await tx.sentidoLexico.delete({ where: { id } });
      } else {
        await tx.medioCultural.delete({ where: { id } });
      }

      await auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'purge',
        entity: nivel,
        entityId: id.toString(),
        oldData: snapshot,
        newData: null,
      });
    });

    if (uuidsAInvalidar.length > 0) {
      this.metaCache.invalidateMany(uuidsAInvalidar);
    }

    if (archivosAPurgar.length > 0) {
      await this.deleteStorageObjectsWithRetry(nivel, id, archivosAPurgar);
    }
  }

  async buscarEliminado(nivel: NivelPapelera, id: bigint) {
    const nodo =
      nivel === 'campo'
        ? await prisma.campoSemantico.findUnique({ where: { id } })
        : nivel === 'subcampo'
          ? await prisma.subcampoSemantico.findUnique({ where: { id } })
          : nivel === 'microcampo'
            ? await prisma.microcampo.findUnique({ where: { id } })
            : nivel === 'sentido'
              ? await prisma.sentidoLexico.findUnique({ where: { id } })
              : await prisma.medioCultural.findUnique({ where: { id } });

    if (!nodo || nodo.deletedAt === null) {
      throw new AppError('El elemento no está en la papelera', 404);
    }
    return nodo;
  }

  private async reactivar(nivel: NivelPapelera, id: bigint): Promise<void> {
    const data = { deletedAt: null };
    if (nivel === 'campo') {
      await prisma.campoSemantico.update({ where: { id }, data });
    } else if (nivel === 'subcampo') {
      await prisma.subcampoSemantico.update({ where: { id }, data });
    } else if (nivel === 'microcampo') {
      await prisma.microcampo.update({ where: { id }, data });
    } else if (nivel === 'sentido') {
      await prisma.sentidoLexico.update({ where: { id }, data });
    } else {
      await prisma.medioCultural.update({ where: { id }, data });
    }
  }
}
