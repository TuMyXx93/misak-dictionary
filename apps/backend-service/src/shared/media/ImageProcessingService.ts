import { createHash } from 'node:crypto';
import sharp, { type Sharp } from 'sharp';
import { AppError } from '../errors/AppError.js';

export const MAX_IMAGE_INPUT_PIXELS = 40_000_000;

/**
 * Configura `sharp` / `libvips` para entornos con memoria acotada (512 MB RAM).
 * Deshabilita caché de operaciones y limita la concurrencia de hilos nativos.
 */
export function configureSharpLowMemory(): void {
  sharp.cache(false);
  sharp.concurrency(1);
}

configureSharpLowMemory();

export const IMAGE_VARIANT_PROFILES = [
  { perfil: 'thumb_320', width: 320, quality: 82 },
  { perfil: 'card_640', width: 640, quality: 82 },
  { perfil: 'medium_1024', width: 1024, quality: 82 },
  { perfil: 'hero_1600', width: 1600, quality: 82 },
] as const;

export type ImageVariantProfile = (typeof IMAGE_VARIANT_PROFILES)[number]['perfil'];

export interface ProcessedImageVariant {
  perfil: ImageVariantProfile;
  formato: 'webp';
  mimeType: 'image/webp';
  buffer: Buffer;
  anchoPx: number;
  altoPx: number;
  sizeBytes: number;
  hashSha256: string;
}

export interface ProcessedImageResult {
  original: {
    buffer: Buffer;
    mimeType: string;
    anchoPx: number;
    altoPx: number;
    sizeBytes: number;
    hashSha256: string;
  };
  variants: ProcessedImageVariant[];
}

export interface IImageProcessingService {
  processUploadedImage(inputBuffer: Buffer, inputMimeType?: string): Promise<ProcessedImageResult>;
}

const FORMAT_TO_MIME: Record<string, string> = {
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function computeSha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

function encodeNormalizedOriginal(pipeline: Sharp, format?: string): Sharp {
  if (format === 'jpeg' || format === 'jpg') {
    return pipeline.jpeg({ quality: 92 });
  }
  if (format === 'png') {
    return pipeline.png();
  }
  return pipeline.webp({ quality: 90 });
}

/**
 * Pipeline de procesamiento de imágenes basado en `sharp` (`ADR-0012`).
 * - Aplica `.rotate()` según EXIF y elimina todos los metadatos sensibles (EXIF/GPS/IPTC).
 * - Valida resolución máxima (40 MP) para prevenir zip-bombs/DoS.
 * - Genera 4 derivados responsivos en WebP (`thumb_320`, `card_640`, `medium_1024`, `hero_1600`).
 */
export class ImageProcessingService implements IImageProcessingService {
  async processUploadedImage(
    inputBuffer: Buffer,
    inputMimeType?: string,
  ): Promise<ProcessedImageResult> {
    try {
      const detector = sharp(inputBuffer, { limitInputPixels: MAX_IMAGE_INPUT_PIXELS });
      const metadata = await detector.metadata();

      const rawWidth = metadata.width ?? 0;
      const rawHeight = metadata.height ?? 0;
      if (rawWidth <= 0 || rawHeight <= 0 || rawWidth * rawHeight > MAX_IMAGE_INPUT_PIXELS) {
        throw new AppError(
          'La imagen excede el límite máximo permitido (40 MP) o tiene dimensiones inválidas.',
          400,
          undefined,
          'INVALID_IMAGE',
        );
      }

      // Al re-codificar sin llamar .withMetadata(), sharp elimina EXIF, GPS, IPTC y XMP.
      const normalizedPipeline = encodeNormalizedOriginal(
        sharp(inputBuffer, { limitInputPixels: MAX_IMAGE_INPUT_PIXELS }).rotate(),
        metadata.format,
      );
      const originalOut = await normalizedPipeline.toBuffer({ resolveWithObject: true });

      const resolvedFormat = originalOut.info.format ?? metadata.format ?? 'webp';
      const resolvedMime =
        FORMAT_TO_MIME[resolvedFormat] ??
        (inputMimeType?.startsWith('image/') ? inputMimeType : 'image/webp');

      const variants: ProcessedImageVariant[] = [];
      for (const spec of IMAGE_VARIANT_PROFILES) {
        const variantOut = await sharp(originalOut.data, {
          limitInputPixels: MAX_IMAGE_INPUT_PIXELS,
        })
          .resize({
            width: spec.width,
            withoutEnlargement: true,
          })
          .webp({ quality: spec.quality })
          .toBuffer({ resolveWithObject: true });

        variants.push({
          perfil: spec.perfil,
          formato: 'webp',
          mimeType: 'image/webp',
          buffer: variantOut.data,
          anchoPx: variantOut.info.width,
          altoPx: variantOut.info.height,
          sizeBytes: variantOut.info.size,
          hashSha256: computeSha256(variantOut.data),
        });
      }

      return {
        original: {
          buffer: originalOut.data,
          mimeType: resolvedMime,
          anchoPx: originalOut.info.width,
          altoPx: originalOut.info.height,
          sizeBytes: originalOut.info.size,
          hashSha256: computeSha256(originalOut.data),
        },
        variants,
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        'No se pudo procesar la imagen subida: formato corrupto o no soportado.',
        400,
        undefined,
        'INVALID_IMAGE',
      );
    }
  }
}
