/**
 * Entidad de dominio: MedioCultural
 * Spec 007 — Medios Escalonados (Audio, Imagen, Video y Taxonomía)
 * Representa un archivo multimedia (audio, imagen o video) vinculado a sentidos, formas o nodos taxonómicos
 */

export type TipoMedio = 'audio' | 'imagen' | 'video' | 'documento' | 'modelo_3d';

export type PropositoMedio =
  | 'pronunciacion_lema'
  | 'contexto_oracion'
  | 'pregunta_dialogo'
  | 'respuesta_dialogo'
  | 'ilustracion_cultural'
  | 'fotografia_territorio'
  | 'registro_practica_cultural'
  | 'relato_oral_video'
  | 'demostracion_uso'
  | 'recorrido_territorial'
  | 'documento_etnolinguistico';

export type EstadoMedio = 'borrador' | 'ratificado';

export interface MedioSentidoFormaSummary {
  id: bigint;
  orden?: number;
  lema: string;
  variante?: string | null;
}

export interface MedioTaxonomyNodeSummary {
  id: bigint;
  codigo: string;
  namtrikTermino?: string | null;
  espanolTermino: string;
}

export interface MedioSentidoUbicacionSummary {
  campo?: MedioTaxonomyNodeSummary | null;
  subcampo?: MedioTaxonomyNodeSummary | null;
  microcampo?: MedioTaxonomyNodeSummary | null;
}

export interface MedioSentidoSummary {
  id: bigint;
  codigo: string;
  tipo?: string;
  estado?: string;
  espanolGlosa: string;
  nombreCientifico?: string | null;
  namtrikContexto?: string | null;
  respuestaNamtrik?: string | null;
  formas?: MedioSentidoFormaSummary[];
  ubicaciones?: MedioSentidoUbicacionSummary[];
}

export interface MedioFormaSummary {
  id: bigint;
  sentidoId?: bigint;
  lema: string;
  variante?: string | null;
  categoriaGramatical?: string;
}

export interface MedioCultural {
  id: bigint;
  uuid: string;
  sentidoId: bigint | null;
  formaId: bigint | null;
  campoSemanticoId: bigint | null;
  subcampoSemanticoId: bigint | null;
  microcampoId: bigint | null;
  tipo: TipoMedio;
  proposito: PropositoMedio;
  filename: string;
  originalName: string;
  mimetype: string;
  sizeBytes: bigint;
  hashSha256: string;
  duracionSegundos: number | null;
  anchoPx: number | null;
  altoPx: number | null;
  posterUuid: string | null;
  metadata: Record<string, unknown> | null;
  estado: EstadoMedio;
  hablanteAutor: string | null;
  varianteDialectal: string | null;
  descripcionEspanol: string | null;
  descripcionNamtrik: string | null;
  licenciaComunitaria: string;
  altText: string | null;
  consentimientoComunitario: boolean;
  consentimientoVerificado: boolean;
  version: number;
  subidoPorId: bigint | null;
  ultimoEditorId: bigint | null;
  ultimoEditorAt: Date | null;
  ratificadoPorId: bigint | null;
  ratificadoAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  sentido?: MedioSentidoSummary | null;
  forma?: MedioFormaSummary | null;
  campoSemantico?: MedioTaxonomyNodeSummary | null;
  subcampoSemantico?: MedioTaxonomyNodeSummary | null;
  microcampo?: MedioTaxonomyNodeSummary | null;
  variantes?: MedioVarianteInfo[] | undefined;
  usos?: MedioUsosSummary | undefined;
  taxonomiaUsos?: MedioTaxonomiaUsoSummary[] | undefined;
  heroSlideId?: string | null | undefined;
}

export interface MedioTaxonomiaUsoSummary {
  nivel: 'campo' | 'subcampo' | 'microcampo';
  nodoId: string;
  nombreNamtrik: string | null;
  nombreEspanol: string;
  rol: 'portada' | 'galeria';
}

export interface MedioVarianteInfo {
  id: bigint;
  medioId: bigint;
  perfil: string;
  formato: string;
  objectKey: string;
  mimeType: string;
  anchoPx: number;
  altoPx: number;
  sizeBytes: number;
  hashSha256: string;
  createdAt: Date;
}

export interface MedioStreamVariantRecord {
  perfil: string;
  formato: string;
  objectKey: string;
  mimeType: string;
  anchoPx: number;
  altoPx: number;
  sizeBytes: number;
  hashSha256: string;
}

export interface MedioStreamRecord {
  id: bigint;
  uuid: string;
  tipo: TipoMedio;
  estado: EstadoMedio;
  filename: string;
  originalName: string;
  mimetype: string;
  sizeBytes: bigint;
  hashSha256: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  variantes?: MedioStreamVariantRecord[] | undefined;
}

export interface MedioUsosSummary {
  heroSlides: number;
  taxonomiaPortadas: number;
  taxonomiaGalerias: number;
}

export interface CreateMedioVariantePayload {
  perfil: string;
  formato: string;
  objectKey: string;
  mimeType: string;
  anchoPx: number;
  altoPx: number;
  sizeBytes: number;
  hashSha256: string;
}

export interface CreateMedioCulturalPayload {
  uuid: string;
  sentidoId?: bigint | null | undefined;
  formaId?: bigint | null | undefined;
  campoSemanticoId?: bigint | null | undefined;
  subcampoSemanticoId?: bigint | null | undefined;
  microcampoId?: bigint | null | undefined;
  tipo: TipoMedio;
  proposito: PropositoMedio;
  filename: string;
  originalName: string;
  mimetype: string;
  sizeBytes: bigint;
  hashSha256: string;
  duracionSegundos?: number | null | undefined;
  anchoPx?: number | null | undefined;
  altoPx?: number | null | undefined;
  posterUuid?: string | null | undefined;
  metadata?: Record<string, unknown> | null | undefined;
  estado?: EstadoMedio | undefined;
  hablanteAutor?: string | null | undefined;
  varianteDialectal?: string | null | undefined;
  descripcionEspanol?: string | null | undefined;
  descripcionNamtrik?: string | null | undefined;
  licenciaComunitaria?: string | undefined;
  altText?: string | null | undefined;
  consentimientoComunitario?: boolean | undefined;
  consentimientoVerificado?: boolean | undefined;
  subidoPorId?: bigint | null | undefined;
  variantes?: CreateMedioVariantePayload[] | undefined;
}

export interface UpdateMedioCulturalMetadataPayload {
  sentidoId?: bigint | null | undefined;
  formaId?: bigint | null | undefined;
  campoSemanticoId?: bigint | null | undefined;
  subcampoSemanticoId?: bigint | null | undefined;
  microcampoId?: bigint | null | undefined;
  proposito?: PropositoMedio | undefined;
  duracionSegundos?: number | null | undefined;
  anchoPx?: number | null | undefined;
  altoPx?: number | null | undefined;
  posterUuid?: string | null | undefined;
  metadata?: Record<string, unknown> | null | undefined;
  hablanteAutor?: string | null | undefined;
  varianteDialectal?: string | null | undefined;
  descripcionEspanol?: string | null | undefined;
  descripcionNamtrik?: string | null | undefined;
  licenciaComunitaria?: string | undefined;
  altText?: string | null | undefined;
  consentimientoComunitario?: boolean | undefined;
  consentimientoVerificado?: boolean | undefined;
  estado?: EstadoMedio | undefined;
  ultimoEditorId?: bigint | null | undefined;
  ultimoEditorAt?: Date | null | undefined;
  ratificadoPorId?: bigint | null | undefined;
  ratificadoAt?: Date | null | undefined;
}

const TIPOS_MEDIO_VALIDOS: readonly TipoMedio[] = [
  'audio',
  'imagen',
  'video',
  'documento',
  'modelo_3d',
] as const;

const PROPOSITOS_MEDIO_VALIDOS: readonly PropositoMedio[] = [
  'pronunciacion_lema',
  'contexto_oracion',
  'pregunta_dialogo',
  'respuesta_dialogo',
  'ilustracion_cultural',
  'fotografia_territorio',
  'registro_practica_cultural',
  'relato_oral_video',
  'demostracion_uso',
  'recorrido_territorial',
  'documento_etnolinguistico',
] as const;

export const MIMETYPES_AUDIO_PERMITIDOS = [
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
] as const;

export const MIMETYPES_IMAGEN_PERMITIDOS = ['image/webp', 'image/jpeg', 'image/png'] as const;

export const MIMETYPES_VIDEO_PERMITIDOS = ['video/mp4', 'video/webm', 'video/ogg'] as const;

export const MAX_SIZE_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_SIZE_IMAGEN_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_SIZE_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
export const DEFAULT_MAX_VIDEO_UPLOAD_MB = 100;
export const MAX_SIZE_DOCUMENTO_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_SIZE_MODELO_3D_BYTES = 50 * 1024 * 1024; // 50 MB

export function resolveMaxVideoUploadBytes(
  maxVideoUploadMb: number = DEFAULT_MAX_VIDEO_UPLOAD_MB,
): number {
  const normalizedMb = Number.isFinite(maxVideoUploadMb)
    ? Math.trunc(maxVideoUploadMb)
    : DEFAULT_MAX_VIDEO_UPLOAD_MB;
  const clampedMb = Math.min(Math.max(normalizedMb, 1), DEFAULT_MAX_VIDEO_UPLOAD_MB);
  return clampedMb * 1024 * 1024;
}

export function isTipoMedioValido(tipo: string): tipo is TipoMedio {
  return TIPOS_MEDIO_VALIDOS.includes(tipo as TipoMedio);
}

export function isPropositoValido(proposito: string): proposito is PropositoMedio {
  return PROPOSITOS_MEDIO_VALIDOS.includes(proposito as PropositoMedio);
}
