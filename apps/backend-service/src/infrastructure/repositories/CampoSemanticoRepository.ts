/**
 * CampoSemanticoRepository
 * Spec 003 — Integración vertical · Spec 004 — taxonomía v1 · Spec 005 — Sentido + Formas
 * Repositorio de la jerarquía pública: campo → subcampos → microcampos (árbol) → sentidos y formas.
 */

import type { PrismaClient } from '../../generated/prisma/client.js';
import { prisma as defaultPrisma } from '../../shared/config/prisma.js';
import {
  buildPublicVisualMedia,
  type PublicVisualMedia,
  type VisualMediaSourceRecord,
  type VisualVariantProfile,
} from '../../shared/media/publicVisualMedia.js';
import { SystemSettingsService } from '../../shared/settings/SystemSettingsService.js';
import { arbolarMicrocampos } from '../../shared/utils/arbolMicrocampos.js';

const VALID_VISUAL_PROFILES = new Set<string>([
  'thumb_320',
  'card_640',
  'medium_1024',
  'hero_1600',
]);

export interface MedioVarianteRawRow {
  perfil: string;
  formato?: string | undefined;
  anchoPx: number;
  hashSha256: string;
  objectKey?: string | undefined;
}

export interface PublicMedioVariante {
  perfil: VisualVariantProfile;
  anchoPx: number;
  hashPrefix: string;
  url: string;
}

export interface MedioCulturalRow {
  id: bigint;
  uuid: string;
  tipo: string;
  proposito: string;
  mimetype: string;
  estado: string;
  duracionSegundos: number | null;
  anchoPx: number | null;
  altoPx: number | null;
  hablanteAutor: string | null;
  varianteDialectal: string | null;
  descripcionEspanol: string | null;
  descripcionNamtrik: string | null;
  licenciaComunitaria: string;
  posterUuid?: string | null;
  metadata?: unknown;
  variantes?: MedioVarianteRawRow[] | undefined;
}

export function mapearMedioPublico(m: MedioCulturalRow) {
  const variantes: PublicMedioVariante[] =
    m.tipo === 'imagen' && Array.isArray(m.variantes)
      ? [...m.variantes]
          .filter(
            (v) =>
              (v.formato === undefined || v.formato === 'webp') &&
              VALID_VISUAL_PROFILES.has(v.perfil),
          )
          .sort((a, b) => a.anchoPx - b.anchoPx)
          .map((v) => {
            const hashPrefix =
              typeof v.hashSha256 === 'string' ? v.hashSha256.trim().slice(0, 8).toLowerCase() : '';
            const perfil = v.perfil as VisualVariantProfile;
            return {
              perfil,
              anchoPx: v.anchoPx,
              hashPrefix,
              url: hashPrefix
                ? `/api/media/${m.uuid}/stream?v=${perfil}&h=${hashPrefix}`
                : `/api/media/${m.uuid}/stream?v=${perfil}`,
            };
          })
      : [];

  return {
    id: m.id,
    uuid: m.uuid,
    tipo: m.tipo,
    proposito: m.proposito,
    mimetype: m.mimetype,
    estado: m.estado,
    duracionSegundos: m.duracionSegundos,
    anchoPx: m.anchoPx,
    altoPx: m.altoPx,
    hablanteAutor: m.hablanteAutor,
    varianteDialectal: m.varianteDialectal,
    descripcionEspanol: m.descripcionEspanol,
    descripcionNamtrik: m.descripcionNamtrik,
    licenciaComunitaria: m.licenciaComunitaria,
    posterUuid: m.posterUuid ?? null,
    metadata: m.metadata ?? null,
    streamUrl: `/api/media/${m.uuid}/stream`,
    ...(variantes.length > 0 ? { variantes } : {}),
  };
}

export interface FormaNamtrikRow {
  id: bigint;
  orden: number;
  lema: string;
  acepcionHomonima: number | null;
  categoriaGramatical: string | null;
  variante: string | null;
  esNeologismo: boolean;
  rasgosGramaticales: string[];
  etiquetaOriginal: string | null;
  medios?: MedioCulturalRow[];
}

export interface SentidoUbicacionRow {
  posicion: number;
  sentido: {
    id: bigint;
    codigo: string;
    tipo: string;
    estado: string;
    namtrikContexto: string | null;
    espanolGlosa: string;
    espanolExplicacion: string | null;
    nombreCientifico: string | null;
    respuestaNamtrik: string | null;
    respuestaNamtrikContexto: string | null;
    respuestaEspanolGlosa: string | null;
    respuestaEspanolExplicacion: string | null;
    formas: FormaNamtrikRow[];
    medios?: MedioCulturalRow[];
  };
}

export function mapearSentidoUbicacion(ubicacion: SentidoUbicacionRow) {
  const { sentido, posicion } = ubicacion;
  const lemas = sentido.formas.map((f) => f.lema).join(', ');
  return {
    id: sentido.id,
    codigo: sentido.codigo,
    posicion,
    tipo: sentido.tipo,
    estado: sentido.estado,
    namtrikTermino: lemas,
    espanolTermino: sentido.espanolGlosa,
    namtrikContexto: sentido.namtrikContexto,
    espanolGlosa: sentido.espanolGlosa,
    espanolExplicacion: sentido.espanolExplicacion,
    nombreCientifico: sentido.nombreCientifico,
    namtrikDescripcion: sentido.namtrikContexto,
    espanolDescripcion: sentido.espanolExplicacion,
    medios: (sentido.medios ?? []).map(mapearMedioPublico),
    formas: sentido.formas.map((f) => ({
      id: f.id,
      orden: f.orden,
      lema: f.lema,
      acepcionHomonima: f.acepcionHomonima,
      categoriaGramatical: f.categoriaGramatical,
      variante: f.variante,
      esNeologismo: f.esNeologismo,
      rasgosGramaticales: f.rasgosGramaticales,
      etiquetaOriginal: f.etiquetaOriginal,
      medios: (f.medios ?? []).map(mapearMedioPublico),
    })),
    dialogo:
      sentido.tipo === 'dialogico'
        ? {
            respuestaNamtrik: sentido.respuestaNamtrik,
            respuestaNamtrikContexto: sentido.respuestaNamtrikContexto,
            respuestaEspanolGlosa: sentido.respuestaEspanolGlosa,
            respuestaEspanolExplicacion: sentido.respuestaEspanolExplicacion,
          }
        : null,
  };
}

/** Construye el include de la jerarquía semántica según la bandera PUBLIC_ONLY_RATIFIED (R-026) */
export function buildHierarchyInclude(onlyRatified: boolean) {
  const sentidoWhere = onlyRatified
    ? { deletedAt: null, estado: 'ratificado' }
    : { deletedAt: null };
  const taxonomyNodeWhere = onlyRatified
    ? { deletedAt: null, estado: 'ratificado' }
    : { deletedAt: null };

  // Opción A (Gobierno de Medios Públicos): aunque PUBLIC_ONLY_RATIFIED sea false durante pruebas,
  // los medios culturales en endpoints públicos SIEMPRE se filtran a estado 'ratificado' porque
  // /api/media/:uuid/stream exige sesión autenticada para borradores (403 en visitantes públicos).
  const medioWhere = { deletedAt: null, estado: 'ratificado' };

  const mediosInclude = {
    where: medioWhere,
    orderBy: { createdAt: 'asc' as const },
    include: {
      variantes: {
        where: { formato: 'webp' },
        orderBy: { anchoPx: 'asc' as const },
        select: {
          perfil: true,
          formato: true,
          anchoPx: true,
          hashSha256: true,
        },
      },
    },
  };

  const taxonomiaMediosInclude = {
    where: {
      deletedAt: null,
      medio: {
        deletedAt: null,
        estado: 'ratificado',
        tipo: 'imagen',
      },
    },
    orderBy: [{ orden: 'asc' as const }, { id: 'asc' as const }],
    include: {
      medio: {
        include: {
          variantes: {
            orderBy: { anchoPx: 'asc' as const },
          },
        },
      },
    },
  };

  const sentidosUbicacion = {
    where: { sentido: sentidoWhere },
    orderBy: { posicion: 'asc' as const },
    include: {
      sentido: {
        include: {
          formas: {
            orderBy: { orden: 'asc' as const },
            include: {
              medios: mediosInclude,
            },
          },
          medios: mediosInclude,
        },
      },
    },
  };

  const microcampos = {
    where: taxonomyNodeWhere,
    orderBy: [{ posicion: 'asc' as const }, { codigo: 'asc' as const }],
    include: {
      palabrasM1: {
        where: { palabra: { deletedAt: null } },
        include: { palabra: true },
      },
      sentidosUbicacion,
      medios: mediosInclude,
      taxonomiaMedios: taxonomiaMediosInclude,
    },
  };

  return {
    medios: mediosInclude,
    taxonomiaMedios: taxonomiaMediosInclude,
    sentidosUbicacion,
    subcampos: {
      where: taxonomyNodeWhere,
      orderBy: { posicion: 'asc' as const },
      include: {
        medios: mediosInclude,
        taxonomiaMedios: taxonomiaMediosInclude,
        sentidosUbicacion,
        microcampos,
      },
    },
  };
}

export interface TaxonomiaMedioLinkRow {
  rol: string;
  orden: number;
  focalX: number;
  focalY: number;
  caption?: string | null;
  medio: VisualMediaSourceRecord;
}

function projectTaxonomiaVisuals(links?: readonly TaxonomiaMedioLinkRow[]): {
  portada: PublicVisualMedia | null;
  galeria: PublicVisualMedia[];
} {
  if (!links || links.length === 0) {
    return { portada: null, galeria: [] };
  }
  const portadaRow = links.find((link) => link.rol === 'portada');
  const galeriaRows = links.filter((link) => link.rol === 'galeria');
  return {
    portada: portadaRow
      ? buildPublicVisualMedia(
          portadaRow.medio,
          portadaRow.focalX,
          portadaRow.focalY,
          portadaRow.caption,
        )
      : null,
    galeria: galeriaRows.map((row) =>
      buildPublicVisualMedia(row.medio, row.focalX, row.focalY, row.caption),
    ),
  };
}

type MicrocampoConSentidos = Parameters<typeof arbolarMicrocampos>[0][number] & {
  sentidosUbicacion?: SentidoUbicacionRow[];
  medios?: MedioCulturalRow[];
  taxonomiaMedios?: TaxonomiaMedioLinkRow[];
  ultimoEditorId?: bigint | null;
  ultimoEditorAt?: Date | null;
  ratificadoPorId?: bigint | null;
  ratificadoAt?: Date | null;
  deletedAt?: Date | null;
};

type CampoConJerarquiaPlana = {
  sentidosUbicacion?: SentidoUbicacionRow[];
  medios?: MedioCulturalRow[];
  taxonomiaMedios?: TaxonomiaMedioLinkRow[];
  ultimoEditorId?: bigint | null;
  ultimoEditorAt?: Date | null;
  ratificadoPorId?: bigint | null;
  ratificadoAt?: Date | null;
  deletedAt?: Date | null;
  subcampos: Array<{
    sentidosUbicacion?: SentidoUbicacionRow[];
    medios?: MedioCulturalRow[];
    taxonomiaMedios?: TaxonomiaMedioLinkRow[];
    ultimoEditorId?: bigint | null;
    ultimoEditorAt?: Date | null;
    ratificadoPorId?: bigint | null;
    ratificadoAt?: Date | null;
    deletedAt?: Date | null;
    microcampos: MicrocampoConSentidos[];
  }>;
};

/** Convierte microcampos planos en árbol (`subniveles`), proyecta `portada`/`galeria` y limpia campos internos/duplicados. */
function conArbol<T extends CampoConJerarquiaPlana>(campo: T) {
  const {
    sentidosUbicacion: campoSentidosUbicacion,
    medios: campoMedios,
    taxonomiaMedios: campoTaxMedios,
    subcampos: rawSubcampos,
    ultimoEditorId: _cUeId,
    ultimoEditorAt: _cUeAt,
    ratificadoPorId: _cRatId,
    ratificadoAt: _cRatAt,
    deletedAt: _cDel,
    ...campoRest
  } = campo;
  const campoVisuals = projectTaxonomiaVisuals(campoTaxMedios);

  return {
    ...campoRest,
    medios: (campoMedios ?? []).map(mapearMedioPublico),
    portada: campoVisuals.portada,
    galeria: campoVisuals.galeria,
    sentidos: (campoSentidosUbicacion ?? []).map(mapearSentidoUbicacion),
    subcampos: rawSubcampos.map((subcampo) => {
      const {
        sentidosUbicacion: subSentidosUbicacion,
        medios: subMedios,
        taxonomiaMedios: subTaxMedios,
        microcampos: rawMicros,
        ultimoEditorId: _sUeId,
        ultimoEditorAt: _sUeAt,
        ratificadoPorId: _sRatId,
        ratificadoAt: _sRatAt,
        deletedAt: _sDel,
        ...subRest
      } = subcampo;
      const subVisuals = projectTaxonomiaVisuals(subTaxMedios);

      return {
        ...subRest,
        medios: (subMedios ?? []).map(mapearMedioPublico),
        portada: subVisuals.portada,
        galeria: subVisuals.galeria,
        sentidos: (subSentidosUbicacion ?? []).map(mapearSentidoUbicacion),
        microcampos: arbolarMicrocampos(
          rawMicros.map((m) => {
            const {
              sentidosUbicacion: microSentidosUbicacion,
              medios: microMedios,
              taxonomiaMedios: microTaxMedios,
              ultimoEditorId: _mUeId,
              ultimoEditorAt: _mUeAt,
              ratificadoPorId: _mRatId,
              ratificadoAt: _mRatAt,
              deletedAt: _mDel,
              ...microRest
            } = m;
            const microVisuals = projectTaxonomiaVisuals(microTaxMedios);
            return {
              ...microRest,
              medios: (microMedios ?? []).map(mapearMedioPublico),
              portada: microVisuals.portada,
              galeria: microVisuals.galeria,
              sentidos: (microSentidosUbicacion ?? []).map(mapearSentidoUbicacion),
            };
          }),
        ),
      };
    }),
  };
}

export type CampoSemanticoSummaryItem = {
  id: bigint;
  codigo: string;
  slug: string;
  namtrikTermino: string;
  espanolTermino: string;
  namtrikDescripcion: string | null;
  espanolDescripcion: string | null;
  imagen: string | null;
  posicion: number;
  estado: string;
  _count: {
    subcampos: number;
    sentidosUbicacion: number;
  };
  portada: PublicVisualMedia | null;
};

export type HomeSlotPublicItem = {
  id: bigint;
  clave: string;
  etiqueta: string;
  posicion: number;
  campo: {
    id: bigint;
    codigo: string;
    slug: string;
    namtrikTermino: string;
    espanolTermino: string;
    espanolDescripcion: string | null;
  };
};

export class CampoSemanticoRepository {
  private readonly settingsService: SystemSettingsService;

  constructor(
    private readonly prisma: PrismaClient = defaultPrisma,
    settingsService?: SystemSettingsService,
  ) {
    this.settingsService = settingsService ?? new SystemSettingsService(prisma);
  }

  /**
   * Obtener todos los campos semánticos con subcampos, microcampos (árbol) y sentidos
   */
  async findAllWithHierarchy() {
    const onlyRatified = await this.settingsService.getPublicOnlyRatified();
    const campos = await this.prisma.campoSemantico.findMany({
      where: {
        deletedAt: null,
        ...(onlyRatified ? { estado: 'ratificado' } : {}),
      },
      include: buildHierarchyInclude(onlyRatified),
      orderBy: { posicion: 'asc' },
    });
    return campos.map(conArbol);
  }

  /**
   * Obtener un campo semántico por ID con jerarquía completa
   */
  async findByIdWithHierarchy(id: bigint) {
    const onlyRatified = await this.settingsService.getPublicOnlyRatified();
    const campo = await this.prisma.campoSemantico.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(onlyRatified ? { estado: 'ratificado' } : {}),
      },
      include: buildHierarchyInclude(onlyRatified),
    });
    return campo ? conArbol(campo) : null;
  }

  /**
   * Resolver campo por slug persistido (ASCII, estable; spec 004 R-013).
   */
  async findBySlugWithHierarchy(slug: string) {
    const onlyRatified = await this.settingsService.getPublicOnlyRatified();
    const campo = await this.prisma.campoSemantico.findFirst({
      where: {
        slug,
        deletedAt: null,
        ...(onlyRatified ? { estado: 'ratificado' } : {}),
      },
      include: buildHierarchyInclude(onlyRatified),
    });
    return campo ? conArbol(campo) : null;
  }

  /**
   * Obtener campos semánticos simples (sin jerarquía)
   */
  async findAll() {
    return this.prisma.campoSemantico.findMany({
      where: { deletedAt: null },
      orderBy: { posicion: 'asc' },
    });
  }

  /**
   * Spec 017 (T-024): Vista ligera (?view=summary) para el catálogo de campos (/campos),
   * con portada ratificada desde `taxonomia_medios` y sin cargar el árbol de sentidos.
   */
  async findSummary(): Promise<CampoSemanticoSummaryItem[]> {
    const onlyRatified = await this.settingsService.getPublicOnlyRatified();
    const campos = await this.prisma.campoSemantico.findMany({
      where: {
        deletedAt: null,
        ...(onlyRatified ? { estado: 'ratificado' } : {}),
      },
      orderBy: { posicion: 'asc' },
      select: {
        id: true,
        codigo: true,
        slug: true,
        namtrikTermino: true,
        espanolTermino: true,
        namtrikDescripcion: true,
        espanolDescripcion: true,
        imagen: true,
        posicion: true,
        estado: true,
        _count: {
          select: {
            subcampos: {
              where: {
                deletedAt: null,
                ...(onlyRatified ? { estado: 'ratificado' } : {}),
              },
            },
            sentidosUbicacion: {
              where: {
                sentido: {
                  deletedAt: null,
                  ...(onlyRatified ? { estado: 'ratificado' } : {}),
                },
              },
            },
          },
        },
        taxonomiaMedios: {
          where: {
            deletedAt: null,
            rol: 'portada',
            medio: {
              deletedAt: null,
              estado: 'ratificado',
              tipo: 'imagen',
            },
          },
          orderBy: [{ orden: 'asc' }, { id: 'asc' }],
          take: 1,
          include: {
            medio: {
              include: {
                variantes: { orderBy: { anchoPx: 'asc' } },
              },
            },
          },
        },
      },
    });

    return campos.map(({ taxonomiaMedios, ...rest }) => {
      const cover = taxonomiaMedios[0];
      return {
        ...rest,
        portada: cover
          ? buildPublicVisualMedia(cover.medio, cover.focalX, cover.focalY, cover.caption)
          : null,
      };
    });
  }

  /**
   * Spec 004 R-013 / Spec 019 R-011: Obtener los botones activos del home persistidos
   * (home_slots), ordenados por posición, filtrando exclusivamente slots con campo activo
   * vinculado (`campo !== null`) que respete `PUBLIC_ONLY_RATIFIED`.
   */
  async findHomeSlots(): Promise<HomeSlotPublicItem[]> {
    const onlyRatified = await this.settingsService.getPublicOnlyRatified();
    const slots = await this.prisma.homeSlot.findMany({
      orderBy: { posicion: 'asc' },
      include: {
        campo: {
          select: {
            id: true,
            codigo: true,
            slug: true,
            namtrikTermino: true,
            espanolTermino: true,
            espanolDescripcion: true,
            estado: true,
            deletedAt: true,
          },
        },
      },
    });

    return slots
      .map((slot) => ({
        id: slot.id,
        clave: slot.clave,
        etiqueta: slot.etiqueta,
        posicion: slot.posicion,
        campo:
          slot.campo &&
          !slot.campo.deletedAt &&
          (!onlyRatified || slot.campo.estado === 'ratificado')
            ? {
                id: slot.campo.id,
                codigo: slot.campo.codigo,
                slug: slot.campo.slug,
                namtrikTermino: slot.campo.namtrikTermino,
                espanolTermino: slot.campo.espanolTermino,
                espanolDescripcion: slot.campo.espanolDescripcion,
              }
            : null,
      }))
      .filter((slot): slot is HomeSlotPublicItem => slot.campo !== null);
  }
}
