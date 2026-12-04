import type { Readable } from 'node:stream';

/**
 * Normaliza un objectKey relativo a formato POSIX sin barras iniciales ni traversal.
 */
export function normalizeObjectKey(rawKey: string): string {
  const posix = rawKey.replaceAll('\\', '/').replace(/^\/+/, '');
  const segments = posix.split('/').filter((segment) => segment.length > 0);
  if (segments.length === 0) {
    throw new Error('Object key vacío.');
  }
  for (const segment of segments) {
    if (segment === '.' || segment === '..') {
      throw new Error(`Object key inválido: contiene "${segment}".`);
    }
    if (segment.includes('\0')) {
      throw new Error('Object key inválido: contiene carácter nulo.');
    }
  }
  return segments.join('/');
}

export interface PutObjectInput {
  /** Clave POSIX relativa dentro del bucket/directorio raíz (ej. media/imagen/2026/12/uuid/original.jpg). */
  objectKey: string;
  /** Contenido binario del archivo o Variante. */
  buffer: Buffer;
  /** MIME type detectado del objeto. */
  mimeType: string;
  /** Cabecera Cache-Control opcional para backends cloud. */
  cacheControl?: string | undefined;
}

export interface PutObjectResult {
  objectKey: string;
  sizeBytes: number;
  hashSha256: string;
  mimeType: string;
}

export interface HeadObjectResult {
  objectKey: string;
  sizeBytes: number;
  etag: string;
  lastModified: Date;
  mimeType?: string | undefined;
}

export interface DeleteObjectsResult {
  deleted: string[];
  failed: Array<{ objectKey: string; reason: string }>;
}

export interface StreamFileOptions {
  /** Rango HTTP Range: primer byte inclusive (RFC 9110). */
  start?: number | undefined;
  /** Rango HTTP Range: último byte inclusive (RFC 9110). */
  end?: number | undefined;
  /** Rango sufijo bytes=-N (últimos N bytes, RFC 9110). */
  suffixLength?: number | undefined;
  /** Marca cuando el parser de cabecera Range detectó sintaxis inválida. */
  invalidRange?: boolean | undefined;
  /** En peticiones HEAD se devuelven metadatos sin abrir flujo de lectura. */
  headOnly?: boolean | undefined;
}

export interface StreamFileResult {
  stream: Readable;
  totalBytes: number;
  start: number;
  end: number;
  contentLength: number;
  isPartial: boolean;
  lastModified?: Date | undefined;
}

export interface PresignReadUrlOptions {
  /** Vigencia de la URL prefirmada en segundos. */
  expiresInSeconds: number;
  /** Sobrescribe Content-Type en la respuesta firmada. */
  responseContentType?: string | undefined;
  /** Sobrescribe Cache-Control en la respuesta firmada. */
  responseCacheControl?: string | undefined;
  /** Sobrescribe Content-Disposition (ej. attachment; filename="...") para descargas. */
  responseContentDisposition?: string | undefined;
}

/**
 * Puerto abstracto de almacenamiento de medios agnóstico al backend (local o S3/R2).
 * Opera exclusivamente sobre `objectKey` en formato POSIX sin exponer rutas de filesystem.
 */
export interface IStorageService {
  putObject(input: PutObjectInput): Promise<PutObjectResult>;
  getObjectStream(objectKey: string, options?: StreamFileOptions): Promise<StreamFileResult>;
  deleteObjects(objectKeys: string[]): Promise<DeleteObjectsResult>;
  headObject(objectKey: string): Promise<HeadObjectResult | null>;
  getPresignedReadUrl?(objectKey: string, options: PresignReadUrlOptions): Promise<string>;
}
