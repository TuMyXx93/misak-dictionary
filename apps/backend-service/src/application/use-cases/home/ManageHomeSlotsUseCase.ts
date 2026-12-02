import { AuditService } from '../../../shared/audit/AuditService.js';
import { prisma as defaultPrisma } from '../../../shared/config/prisma.js';
import { AppError } from '../../../shared/errors/AppError.js';

export interface HomeSlotActor {
  userId: bigint;
  username: string;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

export interface UpdateHomeSlotInput {
  etiqueta?: string | undefined;
  posicion?: number | undefined;
  campoSemanticoId?: bigint | null | undefined;
  version: number;
}

export class ManageHomeSlotsUseCase {
  constructor(
    private readonly prisma = defaultPrisma,
    private readonly auditService: AuditService = new AuditService(),
  ) {}

  async list() {
    const [slots, campos] = await Promise.all([
      this.prisma.homeSlot.findMany({
        orderBy: [{ posicion: 'asc' }, { id: 'asc' }],
        include: {
          campo: {
            select: {
              id: true,
              codigo: true,
              slug: true,
              namtrikTermino: true,
              espanolTermino: true,
              estado: true,
            },
          },
        },
      }),
      this.prisma.campoSemantico.findMany({
        where: { deletedAt: null },
        orderBy: [{ posicion: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          codigo: true,
          slug: true,
          namtrikTermino: true,
          espanolTermino: true,
          estado: true,
        },
      }),
    ]);

    return { slots, campos };
  }

  async update(id: bigint, input: UpdateHomeSlotInput, actor: HomeSlotActor) {
    if (input.campoSemanticoId !== undefined && input.campoSemanticoId !== null) {
      const campo = await this.prisma.campoSemantico.findFirst({
        where: { id: input.campoSemanticoId, deletedAt: null },
        select: { id: true },
      });
      if (!campo) {
        throw new AppError('El campo semántico seleccionado no existe o fue eliminado.', 404);
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.homeSlot.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError('Slot del Home no encontrado', 404);
      }

      const res = await tx.homeSlot.updateMany({
        where: { id, version: input.version },
        data: {
          ...(input.etiqueta !== undefined ? { etiqueta: input.etiqueta.trim() } : {}),
          ...(input.posicion !== undefined ? { posicion: input.posicion } : {}),
          ...(input.campoSemanticoId !== undefined
            ? { campoSemanticoId: input.campoSemanticoId }
            : {}),
          version: { increment: 1 },
        },
      });

      if (res.count === 0) {
        const fresh = await tx.homeSlot.findUnique({ where: { id } });
        throw new AppError(
          'El slot del Home fue modificado por otro administrador. Recarga antes de guardar.',
          409,
          true,
          'VERSION_CONFLICT',
          {
            serverVersion: fresh?.version ?? existing.version,
            serverData: fresh
              ? {
                  id: fresh.id.toString(),
                  clave: fresh.clave,
                  etiqueta: fresh.etiqueta,
                  posicion: fresh.posicion,
                  campoSemanticoId: fresh.campoSemanticoId?.toString() ?? null,
                  version: fresh.version,
                  updatedAt: fresh.updatedAt.toISOString(),
                }
              : {},
          },
        );
      }

      const updated = await tx.homeSlot.findUnique({
        where: { id },
        include: {
          campo: {
            select: {
              id: true,
              codigo: true,
              slug: true,
              namtrikTermino: true,
              espanolTermino: true,
              estado: true,
            },
          },
        },
      });

      if (!updated) {
        throw new AppError('Slot del Home no encontrado', 404);
      }

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'HOME_SLOT_UPDATE',
        entity: 'home_slots',
        entityId: id.toString(),
        oldData: {
          clave: existing.clave,
          etiqueta: existing.etiqueta,
          posicion: existing.posicion,
          campoSemanticoId: existing.campoSemanticoId?.toString() ?? null,
          version: existing.version,
        },
        newData: {
          clave: updated.clave,
          etiqueta: updated.etiqueta,
          posicion: updated.posicion,
          campoSemanticoId: updated.campoSemanticoId?.toString() ?? null,
          version: updated.version,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return updated;
    });
  }
}
