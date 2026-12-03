import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { IMAGE_VARIANT_PROFILES, ImageProcessingService } from './ImageProcessingService.js';

describe('ImageProcessingService (real sharp pipeline)', () => {
  const service = new ImageProcessingService();

  it('elimina metadatos EXIF/GPS, aplica auto-rotate real y genera 4 variantes WebP responsivas', async () => {
    const inputJpeg = await sharp({
      create: {
        width: 1800,
        height: 1200,
        channels: 3,
        background: { r: 24, g: 96, b: 168 },
      },
    })
      .jpeg({ quality: 90 })
      .withExif({
        IFD0: {
          Make: 'MisakCamera',
          Model: 'Guambia-X1',
        },
        IFD3: {
          GPSLatitudeRef: 'N',
          GPSLatitude: '2/1 30/1 0/1',
          GPSLongitudeRef: 'W',
          GPSLongitude: '76/1 22/1 0/1',
        },
      })
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const inputMeta = await sharp(inputJpeg).metadata();
    expect(inputMeta.exif).toBeDefined();
    expect(inputMeta.orientation).toBe(6);

    const processed = await service.processUploadedImage(inputJpeg, 'image/jpeg');

    // Orientation 6 rota 1800x1200 -> 1200x1800 y elimina EXIF/GPS/IPTC
    expect(processed.original.mimeType).toBe('image/jpeg');
    expect(processed.original.anchoPx).toBe(1200);
    expect(processed.original.altoPx).toBe(1800);
    expect(processed.original.hashSha256).toMatch(/^[a-f0-9]{64}$/);

    const outputMeta = await sharp(processed.original.buffer).metadata();
    expect(outputMeta.exif).toBeUndefined();
    expect(outputMeta.width).toBe(1200);
    expect(outputMeta.height).toBe(1800);

    expect(processed.variants).toHaveLength(IMAGE_VARIANT_PROFILES.length);

    const byProfile = new Map(processed.variants.map((v) => [v.perfil, v]));
    expect(byProfile.get('thumb_320')).toMatchObject({
      formato: 'webp',
      mimeType: 'image/webp',
      anchoPx: 320,
    });
    expect(byProfile.get('card_640')).toMatchObject({
      formato: 'webp',
      mimeType: 'image/webp',
      anchoPx: 640,
    });
    expect(byProfile.get('medium_1024')).toMatchObject({
      formato: 'webp',
      mimeType: 'image/webp',
      anchoPx: 1024,
    });
    // withoutEnlargement: true evita escalar 1200w hacia arriba en hero_1600
    expect(byProfile.get('hero_1600')).toMatchObject({
      formato: 'webp',
      mimeType: 'image/webp',
      anchoPx: 1200,
    });

    for (const variant of processed.variants) {
      const vMeta = await sharp(variant.buffer).metadata();
      expect(vMeta.format).toBe('webp');
      expect(vMeta.exif).toBeUndefined();
      expect(variant.hashSha256).toMatch(/^[a-f0-9]{64}$/);
      expect(variant.sizeBytes).toBe(variant.buffer.byteLength);
    }
  });

  it('respeta withoutEnlargement: true en PNG pequeños menores a 640px', async () => {
    const smallPng = await sharp({
      create: {
        width: 500,
        height: 300,
        channels: 4,
        background: { r: 229, g: 45, b: 109, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const processed = await service.processUploadedImage(smallPng, 'image/png');
    expect(processed.original.mimeType).toBe('image/png');
    expect(processed.original.anchoPx).toBe(500);
    expect(processed.original.altoPx).toBe(300);

    const byProfile = new Map(processed.variants.map((v) => [v.perfil, v]));
    expect(byProfile.get('thumb_320')?.anchoPx).toBe(320);
    expect(byProfile.get('card_640')?.anchoPx).toBe(500);
    expect(byProfile.get('medium_1024')?.anchoPx).toBe(500);
    expect(byProfile.get('hero_1600')?.anchoPx).toBe(500);
  });

  it('mantiene deshabilitada la caché de sharp y concurrencia = 1 para acotar memoria en 512 MB RAM', () => {
    const cacheInfo = sharp.cache() as {
      memory?: { max?: number };
      files?: { max?: number };
      items?: { max?: number };
    };
    expect(cacheInfo.memory?.max).toBe(0);
    expect(cacheInfo.files?.max).toBe(0);
    expect(cacheInfo.items?.max).toBe(0);
    expect(sharp.concurrency()).toBe(1);
  });

  it('rechaza con AppError 400 INVALID_IMAGE cuando el binario está corrupto', async () => {
    const corrupt = Buffer.from('NOT_A_REAL_IMAGE_BINARY_DATA');

    await expect(service.processUploadedImage(corrupt, 'image/jpeg')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_IMAGE',
    });
  });
});
