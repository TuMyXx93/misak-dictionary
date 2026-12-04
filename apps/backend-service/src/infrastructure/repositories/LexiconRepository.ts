/**
 * LexiconRepository
 * Lectura del estado actual de nodos taxonómicos y sentidos léxicos, y aplicación
 * transaccional no destructiva de un plan de importación léxica (Spec 005 y Spec 019 R-006, R-007).
 *
 * Garantías de integridad:
 *  - Reconciliación in-place de `FormaNamtrik` por `orden` (preserva `forma.id` y `medios_culturales.forma_id`).
 *  - Si un sentido reduce su número de formas, reasigna atómicamente los `medios_culturales.forma_id`
 *    de formas excedentes hacia la forma principal (`orden = 1`) antes de eliminar excedentes.
 *  - Nunca sobrescribe `nombreCientifico` poblado con `null`.
 *  - Protege sentidos en `estado = 'ratificado'` salvo `forzarRatificados = true`.
 */

import type {
  AccionDescripcionNodo,
  AccionSentido,
  NodoTaxonomicoRef,
  SentidoExistenteSnapshot,
} from '../../application/lexicon/lexiconPlan.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { prisma as defaultPrisma } from '../../shared/config/prisma.js';

type Cliente = Prisma.TransactionClient;

export const DEFAULT_LEXICON_IMPORT_TX_TIMEOUT_MS = 600_000;
export const DEFAULT_LEXICON_IMPORT_TX_MAX_WAIT_MS = 20_000;

export function resolveLexiconImportTxTimeoutMs(): number {
  const raw = process.env['LEXICON_IMPORT_TX_TIMEOUT_MS'];
  if (!raw) return DEFAULT_LEXICON_IMPORT_TX_TIMEOUT_MS;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_LEXICON_IMPORT_TX_TIMEOUT_MS;
}

interface FormaSnapshot {
  lema: string;
  acepcionHomonima: number | null;
  categoriaGramatical: string | null;
  variante: string | null;
  esNeologismo: boolean;
  rasgosGramaticales: string[];
  etiquetaOriginal: string | null;
}

function formaCambio(existente: FormaSnapshot, candidato: FormaSnapshot): boolean {
  if (
    existente.lema !== candidato.lema ||
    (existente.acepcionHomonima ?? null) !== (candidato.acepcionHomonima ?? null) ||
    (existente.categoriaGramatical ?? null) !== (candidato.categoriaGramatical ?? null) ||
    (existente.variante ?? null) !== (candidato.variante ?? null) ||
    Boolean(existente.esNeologismo) !== Boolean(candidato.esNeologismo) ||
    (existente.etiquetaOriginal ?? null) !== (candidato.etiquetaOriginal ?? null)
  ) {
    return true;
  }
  const actualRasgos = existente.rasgosGramaticales ?? [];
  const nuevosRasgos = candidato.rasgosGramaticales ?? [];
  if (actualRasgos.length !== nuevosRasgos.length) return true;
  return actualRasgos.some((rasgo, idx) => rasgo !== nuevosRasgos[idx]);
}

interface UbicacionSnapshot {
  posicion: number;
  campoSemanticoId: bigint | null;
  subcampoSemanticoId: bigint | null;
  microcampoId: bigint | null;
}

function ubicacionCambio(existente: UbicacionSnapshot, candidato: UbicacionSnapshot): boolean {
  return (
    existente.posicion !== candidato.posicion ||
    (existente.campoSemanticoId ?? null) !== (candidato.campoSemanticoId ?? null) ||
    (existente.subcampoSemanticoId ?? null) !== (candidato.subcampoSemanticoId ?? null) ||
    (existente.microcampoId ?? null) !== (candidato.microcampoId ?? null)
  );
}

export interface SolicitudAplicacionLexico {
  batchId: string;
  aprobadoPor: string;
  fuenteSha256: string;
  duplicadosColapsados: number;
  forzarRatificados?: boolean | undefined;
  descripciones: AccionDescripcionNodo[];
  sentidos: AccionSentido[];
}

export interface ResultadoAplicacionLexico {
  descripcionesActualizadas: number;
  sentidosCreados: number;
  sentidosActualizados: number;
  sentidosRatificadosOmitidos: number;
  formasPersistidas: number;
  mediosFormaReasignados: number;
  palabrasDemoRetiradas: number;
}

export class LexiconRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async cargarNodosActivos(cliente: Cliente = this.db): Promise<Map<string, NodoTaxonomicoRef>> {
    const [campos, subcampos, microcampos] = await Promise.all([
      cliente.campoSemantico.findMany({ where: { deletedAt: null } }),
      cliente.subcampoSemantico.findMany({ where: { deletedAt: null } }),
      cliente.microcampo.findMany({ where: { deletedAt: null } }),
    ]);

    const mapa = new Map<string, NodoTaxonomicoRef>();

    for (const c of campos) {
      mapa.set(c.codigo, {
        id: c.id,
        nivel: 'campo',
        codigo: c.codigo,
        namtrikDescripcion: c.namtrikDescripcion,
        espanolDescripcion: c.espanolDescripcion,
      });
    }
    for (const s of subcampos) {
      mapa.set(s.codigo, {
        id: s.id,
        nivel: 'subcampo',
        codigo: s.codigo,
        namtrikDescripcion: s.namtrikDescripcion,
        espanolDescripcion: s.espanolDescripcion,
      });
    }
    for (const m of microcampos) {
      mapa.set(m.codigo, {
        id: m.id,
        nivel: 'microcampo',
        codigo: m.codigo,
        namtrikDescripcion: m.namtrikDescripcion,
        espanolDescripcion: m.espanolDescripcion,
      });
    }

    return mapa;
  }

  async cargarSentidosActivos(
    cliente: Cliente = this.db,
  ): Promise<Map<string, SentidoExistenteSnapshot>> {
    const sentidos = await cliente.sentidoLexico.findMany({
      where: { deletedAt: null },
      include: {
        formas: {
          orderBy: { orden: 'asc' },
          include: { _count: { select: { medios: true } } },
        },
        ubicaciones: {
          include: {
            campo: { select: { codigo: true } },
            subcampo: { select: { codigo: true } },
            microcampo: { select: { codigo: true } },
          },
        },
      },
    });

    const mapa = new Map<string, SentidoExistenteSnapshot>();

    for (const s of sentidos) {
      const ub = s.ubicaciones[0];
      const nodoCodigo = ub?.campo?.codigo ?? ub?.subcampo?.codigo ?? ub?.microcampo?.codigo ?? '';
      const posicion = ub?.posicion ?? 0;

      mapa.set(s.codigo, {
        id: s.id,
        codigo: s.codigo,
        nodoCodigo,
        posicion,
        tipo: s.tipo,
        namtrikContexto: s.namtrikContexto,
        espanolGlosa: s.espanolGlosa,
        espanolExplicacion: s.espanolExplicacion,
        nombreCientifico: s.nombreCientifico,
        respuestaNamtrik: s.respuestaNamtrik,
        respuestaNamtrikContexto: s.respuestaNamtrikContexto,
        respuestaEspanolGlosa: s.respuestaEspanolGlosa,
        respuestaEspanolExplicacion: s.respuestaEspanolExplicacion,
        observacionEditorial: s.observacionEditorial,
        estado: s.estado,
        ultimoEditorId: s.ultimoEditorId,
        formas: s.formas.map((f) => {
          const item: SentidoExistenteSnapshot['formas'][number] = {
            orden: f.orden,
            lema: f.lema,
            esNeologismo: f.esNeologismo,
            rasgosGramaticales: f.rasgosGramaticales,
          };
          if (f.acepcionHomonima !== null) item.acepcionHomonima = f.acepcionHomonima;
          if (f.categoriaGramatical !== null) item.categoriaGramatical = f.categoriaGramatical;
          if (f.variante !== null) item.variante = f.variante;
          if (f.etiquetaOriginal !== null) item.etiquetaOriginal = f.etiquetaOriginal;
          return item;
        }),
        formasExistentes: s.formas.map((f) => ({
          id: f.id,
          orden: f.orden,
          mediosCount: f._count.medios,
        })),
      });
    }

    return mapa;
  }

  async contarPalabrasDemoActivas(cliente: Cliente = this.db): Promise<number> {
    const [m1, m2] = await Promise.all([
      cliente.palabraModelo1.count({ where: { deletedAt: null } }),
      cliente.palabraModelo2.count({ where: { deletedAt: null } }),
    ]);
    return m1 + m2;
  }

  async aplicarEnTransaccion(
    solicitud: SolicitudAplicacionLexico,
  ): Promise<ResultadoAplicacionLexico> {
    return this.db.$transaction(
      async (tx) => {
        const ahora = new Date();
        const forzarRatificados = solicitud.forzarRatificados ?? false;
        let descripcionesActualizadas = 0;
        let sentidosCreados = 0;
        let sentidosActualizados = 0;
        let sentidosRatificadosOmitidos = solicitud.sentidos.filter(
          (acc) => acc.tipo === 'protegido_ratificado',
        ).length;
        let formasPersistidas = 0;
        let mediosFormaReasignados = 0;

        // 1) Retirar lógicamente palabras demo legadas que siguieran activas
        const [retM1, retM2] = await Promise.all([
          tx.palabraModelo1.updateMany({
            where: { deletedAt: null },
            data: { deletedAt: ahora },
          }),
          tx.palabraModelo2.updateMany({
            where: { deletedAt: null },
            data: { deletedAt: ahora },
          }),
        ]);
        const palabrasDemoRetiradas = retM1.count + retM2.count;

        // 2) Actualizar descripciones bilingües de nodos taxonómicos
        for (const accDesc of solicitud.descripciones) {
          if (accDesc.tipo !== 'actualizar') continue;
          const data: { namtrikDescripcion?: string; espanolDescripcion?: string } = {};
          if (accDesc.descripcion.namtrikDescripcion !== undefined) {
            data.namtrikDescripcion = accDesc.descripcion.namtrikDescripcion;
          }
          if (accDesc.descripcion.espanolDescripcion !== undefined) {
            data.espanolDescripcion = accDesc.descripcion.espanolDescripcion;
          }

          if (accDesc.nivel === 'campo') {
            await tx.campoSemantico.update({ where: { id: accDesc.nodoId }, data });
          } else if (accDesc.nivel === 'subcampo') {
            await tx.subcampoSemantico.update({ where: { id: accDesc.nodoId }, data });
          } else {
            await tx.microcampo.update({ where: { id: accDesc.nodoId }, data });
          }
          descripcionesActualizadas += 1;
        }

        // 3) Crear en lote los sentidos nuevos y actualizar los modificados in-place
        const accionesCrear = solicitud.sentidos.filter((acc) => acc.tipo === 'crear');
        const accionesActualizar = solicitud.sentidos.filter((acc) => acc.tipo === 'actualizar');

        if (accionesCrear.length > 0) {
          const creados = await tx.sentidoLexico.createManyAndReturn({
            data: accionesCrear.map((acc) => {
              const s = acc.sentido;
              return {
                codigo: s.codigo,
                tipo: s.tipo,
                namtrikContexto: s.namtrikContexto ?? null,
                espanolGlosa: s.espanolGlosa,
                espanolExplicacion: s.espanolExplicacion ?? null,
                nombreCientifico: s.nombreCientifico ?? null,
                respuestaNamtrik: s.dialogo?.respuestaNamtrik ?? null,
                respuestaNamtrikContexto: s.dialogo?.respuestaNamtrikContexto ?? null,
                respuestaEspanolGlosa: s.dialogo?.respuestaEspanolGlosa ?? null,
                respuestaEspanolExplicacion: s.dialogo?.respuestaEspanolExplicacion ?? null,
                observacionEditorial: s.observacionEditorial ?? null,
              };
            }),
            select: { id: true, codigo: true },
          });

          const idPorCodigo = new Map<string, bigint>(creados.map((c) => [c.codigo, c.id]));
          const formasBatch: Prisma.FormaNamtrikCreateManyInput[] = [];
          const ubicacionesBatch: Prisma.SentidoUbicacionCreateManyInput[] = [];

          for (const acc of accionesCrear) {
            const sentidoId = idPorCodigo.get(acc.sentido.codigo);
            if (sentidoId === undefined) continue;

            for (const f of acc.sentido.formas) {
              formasBatch.push({
                sentidoId,
                orden: f.orden,
                lema: f.lema,
                acepcionHomonima: f.acepcionHomonima ?? null,
                categoriaGramatical: f.categoriaGramatical ?? null,
                variante: f.variante ?? null,
                esNeologismo: f.esNeologismo,
                rasgosGramaticales: f.rasgosGramaticales,
                etiquetaOriginal: f.etiquetaOriginal ?? null,
              });
            }

            ubicacionesBatch.push({
              sentidoId,
              posicion: acc.sentido.posicion,
              campoSemanticoId: acc.nivelNodo === 'campo' ? acc.nodoId : null,
              subcampoSemanticoId: acc.nivelNodo === 'subcampo' ? acc.nodoId : null,
              microcampoId: acc.nivelNodo === 'microcampo' ? acc.nodoId : null,
            });
          }

          await tx.formaNamtrik.createMany({ data: formasBatch });
          await tx.sentidoUbicacion.createMany({ data: ubicacionesBatch });

          sentidosCreados += creados.length;
          formasPersistidas += formasBatch.length;
        }

        // Precarga bulk para eliminar N+1 de SELECTs en transacciones sobre WAN
        const idsActualizar = accionesActualizar
          .map((acc) => acc.sentidoExistenteId)
          .filter((id): id is bigint => id !== undefined);

        const estadoPorSentido = new Map<bigint, string>();
        const formasPorSentido = new Map<
          bigint,
          Array<{
            id: bigint;
            sentidoId: bigint;
            orden: number;
            lema: string;
            acepcionHomonima: number | null;
            categoriaGramatical: string | null;
            variante: string | null;
            esNeologismo: boolean;
            rasgosGramaticales: string[];
            etiquetaOriginal: string | null;
          }>
        >();
        const ubicacionesPorSentido = new Map<
          bigint,
          Array<{
            id: bigint;
            sentidoId: bigint;
            posicion: number;
            campoSemanticoId: bigint | null;
            subcampoSemanticoId: bigint | null;
            microcampoId: bigint | null;
          }>
        >();

        if (idsActualizar.length > 0) {
          const [estadosActuales, todasFormasActuales, todasUbicacionesActuales] =
            await Promise.all([
              forzarRatificados
                ? Promise.resolve([] as Array<{ id: bigint; estado: string }>)
                : tx.sentidoLexico.findMany({
                    where: { id: { in: idsActualizar } },
                    select: { id: true, estado: true },
                  }),
              tx.formaNamtrik.findMany({
                where: { sentidoId: { in: idsActualizar } },
                orderBy: [{ sentidoId: 'asc' }, { orden: 'asc' }],
              }),
              tx.sentidoUbicacion.findMany({
                where: { sentidoId: { in: idsActualizar } },
                orderBy: [{ sentidoId: 'asc' }, { id: 'asc' }],
              }),
            ]);

          for (const row of estadosActuales) {
            estadoPorSentido.set(row.id, row.estado);
          }
          for (const forma of todasFormasActuales) {
            const lista = formasPorSentido.get(forma.sentidoId) ?? [];
            lista.push(forma);
            formasPorSentido.set(forma.sentidoId, lista);
          }
          for (const ub of todasUbicacionesActuales) {
            const lista = ubicacionesPorSentido.get(ub.sentidoId) ?? [];
            lista.push(ub);
            ubicacionesPorSentido.set(ub.sentidoId, lista);
          }
        }

        for (const acc of accionesActualizar) {
          if (acc.sentidoExistenteId === undefined) continue;
          const sentidoId = acc.sentidoExistenteId;
          const s = acc.sentido;

          // Defensa en profundidad (Spec 019 R-007): nunca mutar un sentido ratificado sin --force-ratified
          if (!forzarRatificados && estadoPorSentido.get(sentidoId) === 'ratificado') {
            sentidosRatificadosOmitidos += 1;
            continue;
          }

          // Reconciliación in-place de FormaNamtrik por `orden` (Spec 019 R-006):
          // preserva `forma.id`, evita UPDATEs no-op y reasigna medios de formas excedentes a orden = 1.
          const formasActuales = formasPorSentido.get(sentidoId) ?? [];
          const porOrden = new Map(formasActuales.map((f) => [f.orden, f]));
          const idPorOrdenFinal = new Map<number, bigint>();

          for (const f of s.formas) {
            const existente = porOrden.get(f.orden);
            const datosForma = {
              lema: f.lema,
              acepcionHomonima: f.acepcionHomonima ?? null,
              categoriaGramatical: f.categoriaGramatical ?? null,
              variante: f.variante ?? null,
              esNeologismo: f.esNeologismo,
              rasgosGramaticales: f.rasgosGramaticales,
              etiquetaOriginal: f.etiquetaOriginal ?? null,
            };

            if (existente) {
              if (formaCambio(existente, datosForma)) {
                await tx.formaNamtrik.update({
                  where: { id: existente.id },
                  data: datosForma,
                });
              }
              idPorOrdenFinal.set(f.orden, existente.id);
            } else {
              const creada = await tx.formaNamtrik.create({
                data: {
                  sentidoId,
                  orden: f.orden,
                  ...datosForma,
                },
                select: { id: true },
              });
              idPorOrdenFinal.set(f.orden, creada.id);
            }
          }

          const ordenesNuevos = new Set(s.formas.map((f) => f.orden));
          const excedentes = formasActuales.filter((f) => !ordenesNuevos.has(f.orden));
          if (excedentes.length > 0) {
            const idsExcedentes = excedentes.map((f) => f.id);
            const ordenMinimo = Math.min(...s.formas.map((f) => f.orden));
            const formaPrincipalId =
              idPorOrdenFinal.get(1) ?? idPorOrdenFinal.get(ordenMinimo) ?? null;

            if (formaPrincipalId !== null) {
              const reasignados = await tx.medioCultural.updateMany({
                where: { formaId: { in: idsExcedentes } },
                data: { formaId: formaPrincipalId },
              });
              mediosFormaReasignados += reasignados.count;
            }

            await tx.formaNamtrik.deleteMany({
              where: { id: { in: idsExcedentes } },
            });
          }

          // Reconciliación in-place de SentidoUbicacion (omite UPDATE cuando no hubo cambios)
          const ubicacionData = {
            posicion: s.posicion,
            campoSemanticoId: acc.nivelNodo === 'campo' ? acc.nodoId : null,
            subcampoSemanticoId: acc.nivelNodo === 'subcampo' ? acc.nodoId : null,
            microcampoId: acc.nivelNodo === 'microcampo' ? acc.nodoId : null,
          };
          const ubicacionesActuales = ubicacionesPorSentido.get(sentidoId) ?? [];
          if (ubicacionesActuales[0]) {
            if (ubicacionCambio(ubicacionesActuales[0], ubicacionData)) {
              await tx.sentidoUbicacion.update({
                where: { id: ubicacionesActuales[0].id },
                data: ubicacionData,
              });
            }
            if (ubicacionesActuales.length > 1) {
              await tx.sentidoUbicacion.deleteMany({
                where: { id: { in: ubicacionesActuales.slice(1).map((u) => u.id) } },
              });
            }
          } else {
            await tx.sentidoUbicacion.create({
              data: { sentidoId, ...ubicacionData },
            });
          }

          // Spec 019 R-007: no sobrescribir `nombreCientifico` poblado con `null`
          const datosSentido: Prisma.SentidoLexicoUpdateInput = {
            codigo: s.codigo,
            tipo: s.tipo,
            namtrikContexto: s.namtrikContexto ?? null,
            espanolGlosa: s.espanolGlosa,
            espanolExplicacion: s.espanolExplicacion ?? null,
            ...(s.nombreCientifico !== undefined ? { nombreCientifico: s.nombreCientifico } : {}),
            respuestaNamtrik: s.dialogo?.respuestaNamtrik ?? null,
            respuestaNamtrikContexto: s.dialogo?.respuestaNamtrikContexto ?? null,
            respuestaEspanolGlosa: s.dialogo?.respuestaEspanolGlosa ?? null,
            respuestaEspanolExplicacion: s.dialogo?.respuestaEspanolExplicacion ?? null,
            observacionEditorial: s.observacionEditorial ?? null,
            version: { increment: 1 },
          };

          await tx.sentidoLexico.update({
            where: { id: sentidoId },
            data: datosSentido,
          });
          sentidosActualizados += 1;
          formasPersistidas += s.formas.length;
        }

        // 4) Registrar en audit_log
        await tx.auditLog.create({
          data: {
            actorUsername: solicitud.aprobadoPor,
            action: 'LEXICON_IMPORT',
            entity: 'lexicon',
            entityId: solicitud.batchId,
            newData: {
              fuenteSha256: solicitud.fuenteSha256,
              descripcionesActualizadas,
              sentidosCreados,
              sentidosActualizados,
              sentidosRatificadosOmitidos,
              formasPersistidas,
              mediosFormaReasignados,
              palabrasDemoRetiradas,
              duplicadosColapsados: solicitud.duplicadosColapsados,
              forzarRatificados,
            },
          },
        });

        return {
          descripcionesActualizadas,
          sentidosCreados,
          sentidosActualizados,
          sentidosRatificadosOmitidos,
          formasPersistidas,
          mediosFormaReasignados,
          palabrasDemoRetiradas,
        };
      },
      {
        timeout: resolveLexiconImportTxTimeoutMs(),
        maxWait: DEFAULT_LEXICON_IMPORT_TX_MAX_WAIT_MS,
      },
    );
  }
}
