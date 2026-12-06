/**
 * Caso de uso: consolidación idempotente de sentidos léxicos duplicados (Spec 019 R-008).
 *
 * Modela los pares declarativos (`C3.E009 → C3.E005` y `C4.S6.E005 → C4.S6.E012`) con soporte
 * `--dry-run` (por defecto) y `--apply --approved-by`:
 *  - Si el sentido origen ya está ausente o con `deleted_at IS NOT NULL`, concluye como `ya_consolidado` (`no-op`).
 *  - Transfiere atómicamente todo `MedioCultural` reasignando obligatoriamente `forma_id` (cuando no es nulo)
 *    hacia la `FormaNamtrik` equivalente del sentido sobreviviente (por lema normalizado, con fallback a `orden = 1`).
 *  - Transfiere `EquivalenciaBilingue` resolviendo colisiones `uq_equivalencias_sentido_termino_tipo` (CITEXT).
 *  - Promueve `estado = 'ratificado'`, `ratificadoPorId` y `ratificadoAt` al sobreviviente si el origen estaba ratificado.
 *  - Marca `deletedAt = now()` en el sentido retirado y registra `LEXICON_DEDUPLICATE` en `audit_log`.
 */

import type { PrismaClient } from '../../generated/prisma/client.js';
import { prisma as defaultPrisma } from '../../shared/config/prisma.js';
import { normalizarNamtrik } from '../../shared/utils/namtrik.js';

export interface ParConsolidacion {
  origenCodigo: string;
  destinoCodigo: string;
  motivo: string;
}

export const PARES_CONSOLIDACION_SPEC_019: readonly ParConsolidacion[] = [
  {
    origenCodigo: 'C3.E009',
    destinoCodigo: 'C3.E005',
    motivo: 'Consolidación Tra patrɵp / Trapatrɵp en C3 (Spec 019 R-008)',
  },
  {
    origenCodigo: 'C4.S6.E005',
    destinoCodigo: 'C4.S6.E012',
    motivo: 'Consolidación Tɵnkɵrɵ / Patrɵp kushi en C4.S6 (Spec 019 R-008)',
  },
];

export interface OpcionesConsolidacion {
  aplicar: boolean;
  aprobadoPor?: string | undefined;
  pares?: readonly ParConsolidacion[] | undefined;
}

export interface RemapeoFormaMedio {
  medioId: bigint;
  formaOrigenId: bigint;
  formaDestinoId: bigint | null;
  criterio: 'lema_equivalente' | 'fallback_orden_1' | 'sin_formas_destino';
}

export interface InformeParConsolidacion {
  origenCodigo: string;
  destinoCodigo: string;
  motivo: string;
  estado: 'pendiente' | 'ya_consolidado' | 'consolidado';
  mediosATransferir: number;
  mediosConFormaARemapear: RemapeoFormaMedio[];
  equivalenciasATransferir: number;
  equivalenciasDuplicadasAEliminar: number;
  ratificacionATransferir: boolean;
}

export interface InformeConsolidacion {
  aplicado: boolean;
  pares: InformeParConsolidacion[];
  resumen: {
    pendientes: number;
    yaConsolidados: number;
    consolidados: number;
    mediosTransferidos: number;
    mediosFormaRemapeados: number;
    equivalenciasTransferidas: number;
    equivalenciasDuplicadasEliminadas: number;
    ratificacionesTransferidas: number;
  };
}

function normalizarClaveLema(lema: string): string {
  return normalizarNamtrik(lema)
    .valor.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ɵ]+/g, '');
}

export class LexiconConsolidationUseCase {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async ejecutar(opciones: OpcionesConsolidacion): Promise<InformeConsolidacion> {
    if (opciones.aplicar && (opciones.aprobadoPor ?? '').trim() === '') {
      throw new Error('Aplicar requiere --approved-by <nombre del aprobador>');
    }

    const pares = opciones.pares ?? PARES_CONSOLIDACION_SPEC_019;
    const aprobadoPor = (opciones.aprobadoPor ?? '').trim();
    const informes: InformeParConsolidacion[] = [];

    for (const par of pares) {
      const informePar = await this.procesarPar(par, opciones.aplicar, aprobadoPor);
      informes.push(informePar);
    }

    const activos = informes.filter((p) => p.estado !== 'ya_consolidado');
    return {
      aplicado: opciones.aplicar,
      pares: informes,
      resumen: {
        pendientes: informes.filter((p) => p.estado === 'pendiente').length,
        yaConsolidados: informes.filter((p) => p.estado === 'ya_consolidado').length,
        consolidados: informes.filter((p) => p.estado === 'consolidado').length,
        mediosTransferidos: activos.reduce((acc, p) => acc + p.mediosATransferir, 0),
        mediosFormaRemapeados: activos.reduce(
          (acc, p) => acc + p.mediosConFormaARemapear.length,
          0,
        ),
        equivalenciasTransferidas: activos.reduce((acc, p) => acc + p.equivalenciasATransferir, 0),
        equivalenciasDuplicadasEliminadas: activos.reduce(
          (acc, p) => acc + p.equivalenciasDuplicadasAEliminar,
          0,
        ),
        ratificacionesTransferidas: activos.filter((p) => p.ratificacionATransferir).length,
      },
    };
  }

  private async evaluarPar(
    reader: Pick<PrismaClient, 'sentidoLexico'>,
    par: ParConsolidacion,
  ): Promise<
    | { estado: 'ya_consolidado'; informe: InformeParConsolidacion }
    | {
        estado: 'pendiente';
        informe: InformeParConsolidacion;
        origen: {
          id: bigint;
          codigo: string;
          ratificadoPorId: bigint | null;
          ratificadoAt: Date | null;
          medios: Array<{ id: bigint; formaId: bigint | null }>;
        };
        destino: { id: bigint; codigo: string };
        remapeosForma: RemapeoFormaMedio[];
        eqIdsDuplicadas: bigint[];
        eqIdsATransferir: bigint[];
        ratificacionATransferir: boolean;
      }
  > {
    const origen = await reader.sentidoLexico.findFirst({
      where: { codigo: par.origenCodigo, deletedAt: null },
      include: {
        formas: { orderBy: { orden: 'asc' } },
        medios: { select: { id: true, formaId: true } },
        equivalencias: { select: { id: true, terminoEs: true, tipoRelacion: true } },
      },
    });

    if (!origen) {
      return {
        estado: 'ya_consolidado',
        informe: {
          origenCodigo: par.origenCodigo,
          destinoCodigo: par.destinoCodigo,
          motivo: par.motivo,
          estado: 'ya_consolidado',
          mediosATransferir: 0,
          mediosConFormaARemapear: [],
          equivalenciasATransferir: 0,
          equivalenciasDuplicadasAEliminar: 0,
          ratificacionATransferir: false,
        },
      };
    }

    const destino = await reader.sentidoLexico.findFirst({
      where: { codigo: par.destinoCodigo, deletedAt: null },
      include: {
        formas: { orderBy: { orden: 'asc' } },
        equivalencias: { select: { id: true, terminoEs: true, tipoRelacion: true } },
      },
    });

    if (!destino) {
      throw new Error(
        `No se puede consolidar ${par.origenCodigo}: el sentido destino ${par.destinoCodigo} no existe activo`,
      );
    }

    // Mapeo de formas del origen → forma equivalente del sobreviviente (lema normalizado, fallback orden = 1)
    const formaOrigenPorId = new Map(origen.formas.map((f) => [f.id, f]));
    const formaDestinoPorClave = new Map<string, bigint>();
    for (const fDest of destino.formas) {
      const clave = normalizarClaveLema(fDest.lema);
      if (!formaDestinoPorClave.has(clave)) {
        formaDestinoPorClave.set(clave, fDest.id);
      }
    }
    const formaDestinoPrincipalId =
      destino.formas.find((f) => f.orden === 1)?.id ?? destino.formas[0]?.id ?? null;

    const remapeosForma: RemapeoFormaMedio[] = [];
    for (const medio of origen.medios) {
      if (medio.formaId === null) continue;
      const formaOrigen = formaOrigenPorId.get(medio.formaId);
      const claveOrigen = formaOrigen ? normalizarClaveLema(formaOrigen.lema) : '';
      const equivalenteId = claveOrigen ? formaDestinoPorClave.get(claveOrigen) : undefined;

      if (equivalenteId !== undefined) {
        remapeosForma.push({
          medioId: medio.id,
          formaOrigenId: medio.formaId,
          formaDestinoId: equivalenteId,
          criterio: 'lema_equivalente',
        });
      } else if (formaDestinoPrincipalId !== null) {
        remapeosForma.push({
          medioId: medio.id,
          formaOrigenId: medio.formaId,
          formaDestinoId: formaDestinoPrincipalId,
          criterio: 'fallback_orden_1',
        });
      } else {
        remapeosForma.push({
          medioId: medio.id,
          formaOrigenId: medio.formaId,
          formaDestinoId: null,
          criterio: 'sin_formas_destino',
        });
      }
    }

    // Clasificar equivalencias bilingües (CITEXT case-insensitive sobre terminoEs)
    const clavesDestino = new Set(
      destino.equivalencias.map((eq) => `${eq.terminoEs.toLowerCase()}::${eq.tipoRelacion}`),
    );
    const eqIdsDuplicadas: bigint[] = [];
    const eqIdsATransferir: bigint[] = [];
    for (const eq of origen.equivalencias) {
      const clave = `${eq.terminoEs.toLowerCase()}::${eq.tipoRelacion}`;
      if (clavesDestino.has(clave)) {
        eqIdsDuplicadas.push(eq.id);
      } else {
        eqIdsATransferir.push(eq.id);
      }
    }

    const ratificacionATransferir =
      origen.estado === 'ratificado' && destino.estado !== 'ratificado';

    return {
      estado: 'pendiente',
      informe: {
        origenCodigo: par.origenCodigo,
        destinoCodigo: par.destinoCodigo,
        motivo: par.motivo,
        estado: 'pendiente',
        mediosATransferir: origen.medios.length,
        mediosConFormaARemapear: remapeosForma,
        equivalenciasATransferir: eqIdsATransferir.length,
        equivalenciasDuplicadasAEliminar: eqIdsDuplicadas.length,
        ratificacionATransferir,
      },
      origen,
      destino,
      remapeosForma,
      eqIdsDuplicadas,
      eqIdsATransferir,
      ratificacionATransferir,
    };
  }

  private async procesarPar(
    par: ParConsolidacion,
    aplicar: boolean,
    aprobadoPor: string,
  ): Promise<InformeParConsolidacion> {
    if (!aplicar) {
      const evaluacion = await this.evaluarPar(this.db, par);
      return evaluacion.informe;
    }

    return this.db.$transaction(
      async (tx) => {
        // Lecturas dentro de $transaction para prevenir condiciones TOCTOU
        const evaluacion = await this.evaluarPar(tx, par);
        if (evaluacion.estado === 'ya_consolidado') {
          return evaluacion.informe;
        }

        const {
          origen,
          destino,
          remapeosForma,
          eqIdsDuplicadas,
          eqIdsATransferir,
          ratificacionATransferir,
        } = evaluacion;
        const remapeoPorMedioId = new Map(remapeosForma.map((r) => [r.medioId, r.formaDestinoId]));
        const ahora = new Date();

        // 1) Reasignar cada MedioCultural al destino, remapeando obligatoriamente formaId no nulo
        for (const medio of origen.medios) {
          const nuevaFormaId =
            medio.formaId === null ? null : (remapeoPorMedioId.get(medio.id) ?? null);
          await tx.medioCultural.update({
            where: { id: medio.id },
            data: {
              sentidoId: destino.id,
              formaId: nuevaFormaId,
              version: { increment: 1 },
            },
          });
        }

        // 2) Deduplicar y transferir EquivalenciaBilingue sin violar uq_equivalencias_sentido_termino_tipo
        if (eqIdsDuplicadas.length > 0) {
          await tx.equivalenciaBilingue.deleteMany({
            where: { id: { in: eqIdsDuplicadas } },
          });
        }
        if (eqIdsATransferir.length > 0) {
          await tx.equivalenciaBilingue.updateMany({
            where: { id: { in: eqIdsATransferir } },
            data: { sentidoId: destino.id },
          });
        }

        // 3) Promover ratificación al sobreviviente si correspondía
        if (ratificacionATransferir) {
          await tx.sentidoLexico.update({
            where: { id: destino.id },
            data: {
              estado: 'ratificado',
              ratificadoPorId: origen.ratificadoPorId,
              ratificadoAt: origen.ratificadoAt ?? ahora,
              version: { increment: 1 },
            },
          });
        }

        // 4) Soft-delete del sentido retirado
        await tx.sentidoLexico.update({
          where: { id: origen.id },
          data: {
            deletedAt: ahora,
            version: { increment: 1 },
          },
        });

        // 5) Auditoría estructurada
        await tx.auditLog.create({
          data: {
            actorUsername: aprobadoPor,
            action: 'LEXICON_DEDUPLICATE',
            entity: 'sentido_lexico',
            entityId: `${origen.codigo}->${destino.codigo}`,
            newData: {
              motivo: par.motivo,
              origenId: origen.id.toString(),
              origenCodigo: origen.codigo,
              destinoId: destino.id.toString(),
              destinoCodigo: destino.codigo,
              mediosTransferidos: origen.medios.length,
              mediosFormaRemapeados: remapeosForma.map((r) => ({
                medioId: r.medioId.toString(),
                formaOrigenId: r.formaOrigenId.toString(),
                formaDestinoId: r.formaDestinoId?.toString() ?? null,
                criterio: r.criterio,
              })),
              equivalenciasTransferidas: eqIdsATransferir.length,
              equivalenciasDuplicadasEliminadas: eqIdsDuplicadas.length,
              ratificacionTransferida: ratificacionATransferir,
            },
          },
        });

        return {
          ...evaluacion.informe,
          estado: 'consolidado',
        };
      },
      { timeout: 30_000 },
    );
  }
}
