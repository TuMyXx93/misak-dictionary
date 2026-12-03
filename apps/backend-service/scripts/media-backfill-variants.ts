/**
 * CLI: genera variantes responsivas WebP (thumb_320, card_640, medium_1024, hero_1600)
 * para imágenes existentes en `medios_culturales` que aún no tengan derivados en `medios_variantes`.
 *
 * Uso:
 *   pnpm --filter @misak/backend-service media:backfill-variants
 *   pnpm --filter @misak/backend-service media:backfill-variants -- --apply
 *   pnpm --filter @misak/backend-service media:backfill-variants -- --apply --limit 50
 */

import { prisma } from '../src/shared/config/prisma.js';
import {
  IMAGE_VARIANT_PROFILES,
  ImageProcessingService,
} from '../src/shared/media/ImageProcessingService.js';
import { createStorageService } from '../src/shared/storage/storage.factory.js';
import { normalizeObjectKey } from '../src/shared/storage/storage.service.js';

interface CliArgs {
  apply: boolean;
  limit: number | undefined;
  uuid: string | undefined;
}

function parseArgs(argv: string[]): CliArgs {
  const limitIdx = argv.indexOf('--limit');
  const uuidIdx = argv.indexOf('--uuid');
  const rawLimit = limitIdx !== -1 ? Number.parseInt(argv[limitIdx + 1] ?? '', 10) : undefined;

  return {
    apply: argv.includes('--apply'),
    limit: rawLimit && Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined,
    uuid: uuidIdx !== -1 ? argv[uuidIdx + 1] : undefined,
  };
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function resolveVariantPrefix(filename: string, uuid: string, createdAt: Date): string {
  const normalized = normalizeObjectKey(filename);
  const slashIdx = normalized.lastIndexOf('/');
  if (normalized.startsWith('media/') && slashIdx > 0) {
    return normalized.slice(0, slashIdx);
  }
  const year = String(createdAt.getUTCFullYear());
  const month = String(createdAt.getUTCMonth() + 1).padStart(2, '0');
  return `media/imagen/${year}/${month}/${uuid}`;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const storage = createStorageService();
  const imageProcessor = new ImageProcessingService();

  const images = await prisma.medioCultural.findMany({
    where: {
      tipo: 'imagen',
      deletedAt: null,
      ...(args.uuid ? { uuid: args.uuid } : {}),
    },
    include: {
      variantes: {
        select: { perfil: true, formato: true },
      },
    },
    orderBy: { id: 'asc' },
    ...(args.limit ? { take: args.limit } : {}),
  });

  const requiredProfiles = new Set(IMAGE_VARIANT_PROFILES.map((p) => p.perfil));
  let processed = 0;
  let skippedComplete = 0;
  let missingBinary = 0;
  let errors = 0;

  for (const medio of images) {
    const existingProfiles = new Set(
      medio.variantes.filter((v) => v.formato === 'webp').map((v) => v.perfil),
    );
    const missingProfiles = [...requiredProfiles].filter((p) => !existingProfiles.has(p));

    if (missingProfiles.length === 0) {
      skippedComplete++;
      continue;
    }

    try {
      const objectKey = normalizeObjectKey(medio.filename);
      const head = await storage.headObject(objectKey);
      if (!head) {
        missingBinary++;
        console.warn(`[WARN] Binario faltante en storage para ${medio.uuid} (${objectKey})`);
        continue;
      }

      const streamRes = await storage.getObjectStream(objectKey);
      const rawBuffer = await streamToBuffer(streamRes.stream);
      const result = await imageProcessor.processUploadedImage(rawBuffer, medio.mimetype);
      const targetVariants = result.variants.filter((v) => missingProfiles.includes(v.perfil));
      const prefix = resolveVariantPrefix(objectKey, medio.uuid, medio.createdAt);

      if (!args.apply) {
        processed++;
        console.log(
          `[DRY-RUN] ${medio.uuid} (${result.original.anchoPx}x${result.original.altoPx}) -> faltan ${targetVariants.length} variantes en ${prefix}`,
        );
        continue;
      }

      const uploadedVariants: Array<{
        perfil: string;
        formato: string;
        objectKey: string;
        mimeType: string;
        anchoPx: number;
        altoPx: number;
        sizeBytes: number;
        hashSha256: string;
      }> = [];

      for (const variant of targetVariants) {
        const variantKey = `${prefix}/${variant.perfil}.webp`;
        await storage.putObject({
          objectKey: variantKey,
          buffer: variant.buffer,
          mimeType: variant.mimeType,
          cacheControl: 'public, max-age=31536000, immutable',
        });
        uploadedVariants.push({
          perfil: variant.perfil,
          formato: variant.formato,
          objectKey: variantKey,
          mimeType: variant.mimeType,
          anchoPx: variant.anchoPx,
          altoPx: variant.altoPx,
          sizeBytes: variant.sizeBytes,
          hashSha256: variant.hashSha256,
        });
      }

      await prisma.$transaction(async (tx) => {
        for (const variant of uploadedVariants) {
          await tx.medioVariante.upsert({
            where: {
              medioId_perfil_formato: {
                medioId: medio.id,
                perfil: variant.perfil,
                formato: variant.formato,
              },
            },
            create: {
              medioId: medio.id,
              perfil: variant.perfil,
              formato: variant.formato,
              objectKey: variant.objectKey,
              mimeType: variant.mimeType,
              anchoPx: variant.anchoPx,
              altoPx: variant.altoPx,
              sizeBytes: variant.sizeBytes,
              hashSha256: variant.hashSha256,
            },
            update: {
              objectKey: variant.objectKey,
              mimeType: variant.mimeType,
              anchoPx: variant.anchoPx,
              altoPx: variant.altoPx,
              sizeBytes: variant.sizeBytes,
              hashSha256: variant.hashSha256,
            },
          });
        }

        if (medio.anchoPx === null || medio.altoPx === null) {
          await tx.medioCultural.update({
            where: { id: medio.id },
            data: {
              anchoPx: result.original.anchoPx,
              altoPx: result.original.altoPx,
            },
          });
        }
      });

      processed++;
      console.log(`[APPLIED] ${medio.uuid}: +${uploadedVariants.length} variantes (${prefix})`);
    } catch (error) {
      errors++;
      console.error(
        `[ERROR] ${medio.uuid}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  console.log(
    JSON.stringify({
      mode: args.apply ? 'apply' : 'dry-run',
      scanned: images.length,
      processed,
      skippedComplete,
      missingBinary,
      errors,
    }),
  );

  if (errors > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error('[FATAL] Error en backfill de variantes:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
