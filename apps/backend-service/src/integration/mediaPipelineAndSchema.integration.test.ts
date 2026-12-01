/**
 * Media Pipeline & DAM Schema Integration Tests (Spec 017 Fase 1 — T-015)
 *
 * Verifica contra PostgreSQL real + sharp real + LocalStorageAdapter:
 * 1. Semilla HOME_HERO_CONFIG en system_settings con version >= 1
 * 2. Restricciones DDL de taxonomia_medios (CHECK num_nonnulls=1 e índices únicos parciales de portada)
 * 3. Pipeline completo UploadMediaUseCase (EXIF/GPS strip + 4 variantes WebP + AuditLog en TX)
 *    -> UpdateMediaMetadataUseCase (OCC 409 VERSION_CONFLICT, no-op no revierte, R-010 en diff real)
 *    -> RatifyMediaUseCase (bloqueo ultimoEditorId, altText requerido)
 *    -> GetMediaStreamUseCase (?v=card_640&h=<hash8> WebP inmutable)
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path, { resolve } from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { AuditService } from '../shared/audit/AuditService.js';
import type { ImageProcessingService } from '../shared/media/ImageProcessingService.js';
import type { LocalStorageAdapter } from '../shared/storage/local-storage.service.js';

const raizBackend = resolve(import.meta.dirname, '../..');
const describeIntegration = process.env.RUN_INTEGRATION ? describe : describe.skip;

describeIntegration('Media Pipeline & DAM Schema (PostgreSQL Integration)', () => {
  let contenedor: StartedPostgreSqlContainer | undefined;
  let prisma: PrismaClient;
  let tempStorageDir: string;
  let storage: LocalStorageAdapter;
  let imageProcessor: ImageProcessingService;
  let auditService: AuditService;

  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  let userAId: bigint;
  let userBId: bigint;
  let campoId: bigint;
  const createdMediaIds: bigint[] = [];
  const createdTaxonomyMediaIds: bigint[] = [];

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      contenedor = await new PostgreSqlContainer('pgvector/pgvector:pg18').start();
      process.env.DATABASE_URL = contenedor.getConnectionUri();
      execSync('npx prisma migrate deploy', {
        cwd: raizBackend,
        env: { ...process.env },
        stdio: 'pipe',
      });
    } else {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    }

    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'misak-dam-int-'));

    const [prismaMod, storageMod, imgMod, auditMod] = await Promise.all([
      import('../shared/config/prisma.js'),
      import('../shared/storage/local-storage.service.js'),
      import('../shared/media/ImageProcessingService.js'),
      import('../shared/audit/AuditService.js'),
    ]);

    prisma = prismaMod.prisma;
    storage = new storageMod.LocalStorageAdapter(tempStorageDir);
    imageProcessor = new imgMod.ImageProcessingService();
    auditService = new auditMod.AuditService();

    const userA = await prisma.user.create({
      data: {
        username: `dam_int_a_${suffix}`,
        email: `dam_int_a_${suffix}@misak.test`,
        password: 'hash_not_used_in_test',
        fullName: 'Editor DAM Test A',
      },
    });
    const userB = await prisma.user.create({
      data: {
        username: `dam_int_b_${suffix}`,
        email: `dam_int_b_${suffix}@misak.test`,
        password: 'hash_not_used_in_test',
        fullName: 'Reviewer DAM Test B',
      },
    });
    const campo = await prisma.campoSemantico.create({
      data: {
        codigo: `C99INT${suffix}`,
        slug: `c99-int-${suffix}`,
        namtrikTermino: 'IntTest',
        espanolTermino: 'Prueba Integracion DAM',
      },
    });

    userAId = userA.id;
    userBId = userB.id;
    campoId = campo.id;
  }, 240_000);

  afterAll(async () => {
    try {
      if (prisma) {
        if (createdTaxonomyMediaIds.length > 0) {
          await prisma.taxonomiaMedio.deleteMany({
            where: { id: { in: createdTaxonomyMediaIds } },
          });
        }
        if (campoId) {
          await prisma.taxonomiaMedio.deleteMany({ where: { campoSemanticoId: campoId } });
        }
        if (createdMediaIds.length > 0) {
          const mediaIdStrings = createdMediaIds.map((id) => id.toString());
          await prisma.auditLog.deleteMany({
            where: { entity: 'medios_culturales', entityId: { in: mediaIdStrings } },
          });
          await prisma.medioVariante.deleteMany({
            where: { medioId: { in: createdMediaIds } },
          });
          await prisma.medioCultural.deleteMany({
            where: { id: { in: createdMediaIds } },
          });
        }
        if (campoId) {
          await prisma.campoSemantico.deleteMany({ where: { id: campoId } });
        }
        if (userAId || userBId) {
          await prisma.user.deleteMany({
            where: { id: { in: [userAId, userBId].filter(Boolean) } },
          });
        }
      }
    } finally {
      await prisma?.$disconnect();
      if (tempStorageDir) {
        await fs.rm(tempStorageDir, { recursive: true, force: true });
      }
      await contenedor?.stop();
    }
  });

  it('verifica semilla HOME_HERO_CONFIG en system_settings', async () => {
    const setting = await prisma.systemSetting.findUnique({
      where: { key: 'HOME_HERO_CONFIG' },
    });
    expect(setting).not.toBeNull();
    expect(setting?.version).toBeGreaterThanOrEqual(1);
    expect(setting?.value).toMatchObject({
      autoRotateEnabled: expect.any(Boolean),
      intervalSeconds: expect.any(Number),
      transitionDurationMs: expect.any(Number),
      transitionStyle: expect.stringMatching(/crossfade|subtle-zoom|none/),
    });
  });

  it('garantiza CHECK num_nonnulls=1 e índices únicos parciales de portada en taxonomia_medios', async () => {
    const dummyMedia1 = await prisma.medioCultural.create({
      data: {
        tipo: 'imagen',
        proposito: 'fotografia_territorio',
        filename: `media/imagen/test-${suffix}/m1.jpg`,
        originalName: 'm1.jpg',
        mimetype: 'image/jpeg',
        sizeBytes: 100n,
        hashSha256: `int1_${suffix}`.padEnd(64, '0'),
        estado: 'ratificado',
        ratificadoAt: new Date(),
        altText: 'Img 1',
      },
    });
    const dummyMedia2 = await prisma.medioCultural.create({
      data: {
        tipo: 'imagen',
        proposito: 'fotografia_territorio',
        filename: `media/imagen/test-${suffix}/m2.jpg`,
        originalName: 'm2.jpg',
        mimetype: 'image/jpeg',
        sizeBytes: 100n,
        hashSha256: `int2_${suffix}`.padEnd(64, '0'),
        estado: 'ratificado',
        ratificadoAt: new Date(),
        altText: 'Img 2',
      },
    });
    createdMediaIds.push(dummyMedia1.id, dummyMedia2.id);

    // 0 nodos debe fallar CHECK num_nonnulls = 1
    await expect(
      prisma.taxonomiaMedio.create({
        data: { medioId: dummyMedia1.id, rol: 'portada' },
      }),
    ).rejects.toThrow();

    // 1 portada activa en campoId funciona
    const portada1 = await prisma.taxonomiaMedio.create({
      data: {
        medioId: dummyMedia1.id,
        campoSemanticoId: campoId,
        rol: 'portada',
        creadoPorId: userAId,
      },
    });
    createdTaxonomyMediaIds.push(portada1.id);

    // Segunda portada activa simultánea en el mismo campo debe violar uq_taxonomia_medios_campo_portada
    await expect(
      prisma.taxonomiaMedio.create({
        data: {
          medioId: dummyMedia2.id,
          campoSemanticoId: campoId,
          rol: 'portada',
          creadoPorId: userAId,
        },
      }),
    ).rejects.toThrow();

    // Múltiple galería sí está permitida
    const galeria2 = await prisma.taxonomiaMedio.create({
      data: {
        medioId: dummyMedia2.id,
        campoSemanticoId: campoId,
        rol: 'galeria',
        orden: 1,
        creadoPorId: userAId,
      },
    });
    createdTaxonomyMediaIds.push(galeria2.id);

    // Al marcar portada1 como soft-deleted, se puede registrar otra portada activa para el campo
    await prisma.taxonomiaMedio.update({
      where: { id: portada1.id },
      data: { deletedAt: new Date() },
    });

    const dummyMedia3 = await prisma.medioCultural.create({
      data: {
        tipo: 'imagen',
        proposito: 'fotografia_territorio',
        filename: `media/imagen/test-${suffix}/m3.jpg`,
        originalName: 'm3.jpg',
        mimetype: 'image/jpeg',
        sizeBytes: 100n,
        hashSha256: `int3_${suffix}`.padEnd(64, '0'),
        estado: 'ratificado',
        ratificadoAt: new Date(),
        altText: 'Img 3',
      },
    });
    createdMediaIds.push(dummyMedia3.id);

    const portadaNueva = await prisma.taxonomiaMedio.create({
      data: {
        medioId: dummyMedia3.id,
        campoSemanticoId: campoId,
        rol: 'portada',
        creadoPorId: userAId,
      },
    });
    createdTaxonomyMediaIds.push(portadaNueva.id);
    expect(portadaNueva.rol).toBe('portada');
  });

  it('ejecuta flujo completo upload sharp -> update OCC/R-010 -> ratify -> stream ?v=card_640', async () => {
    const [repoMod, uploadMod, updateMod, ratifyMod, streamMod] = await Promise.all([
      import('../infrastructure/repositories/MedioCulturalRepository.js'),
      import('../application/use-cases/media/UploadMediaUseCase.js'),
      import('../application/use-cases/media/UpdateMediaMetadataUseCase.js'),
      import('../application/use-cases/media/RatifyMediaUseCase.js'),
      import('../application/use-cases/media/GetMediaStreamUseCase.js'),
    ]);

    const repo = new repoMod.PrismaMedioCulturalRepository(prisma);
    const uploadUseCase = new uploadMod.UploadMediaUseCase(
      repo,
      storage,
      imageProcessor,
      auditService,
    );
    const updateUseCase = new updateMod.UpdateMediaMetadataUseCase(repo, auditService);
    const ratifyUseCase = new ratifyMod.RatifyMediaUseCase(repo, auditService);
    const streamUseCase = new streamMod.GetMediaStreamUseCase(repo, storage);

    const inputJpeg = await sharp({
      create: {
        width: 1200,
        height: 900,
        channels: 3,
        background: { r: 0, g: 85, b: 170 },
      },
    })
      .jpeg({ quality: 88 })
      .withExif({
        IFD0: { Make: 'MisakIntTest' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '2/1 31/1 0/1' },
      })
      .toBuffer();

    const uploaded = await uploadUseCase.execute({
      fileBuffer: inputJpeg,
      originalFilename: 'valle-silvia.jpg',
      declaredMimetype: 'image/jpeg',
      tipo: 'imagen',
      proposito: 'fotografia_territorio',
      userId: userAId,
      actorUsername: `dam_int_a_${suffix}`,
      ipAddress: '127.0.0.1',
      userAgent: 'Vitest-Integration',
    });
    createdMediaIds.push(uploaded.id);

    expect(uploaded.version).toBe(1);
    expect(uploaded.estado).toBe('borrador');
    expect(uploaded.anchoPx).toBe(1200);
    expect(uploaded.altoPx).toBe(900);
    expect(uploaded.variantes).toHaveLength(4);

    // Verificar EXIF/GPS eliminado en el binario persistido
    const storedStream = await storage.getObjectStream(uploaded.filename);
    const diskChunks: Buffer[] = [];
    for await (const c of storedStream.stream) {
      diskChunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    }
    const diskMeta = await sharp(Buffer.concat(diskChunks)).metadata();
    expect(diskMeta.exif).toBeUndefined();

    // Conflicto optimista 409 en update con versión obsoleta
    await expect(
      updateUseCase.execute({
        id: uploaded.id,
        payload: { altText: 'Stale write' },
        expectedVersion: 99,
        actorUserId: userAId,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
      details: { serverVersion: 1 },
    });

    // Update válido agregando altText -> versión 2, ultimoEditorId = userAId
    const updatedV2 = await updateUseCase.execute({
      id: uploaded.id,
      payload: { altText: 'Territorio sagrado Misak' },
      expectedVersion: 1,
      actorUserId: userAId,
      actorUsername: `dam_int_a_${suffix}`,
    });
    expect(updatedV2.version).toBe(2);
    expect(updatedV2.ultimoEditorId).toBe(userAId);

    // Separación de funciones bloquea a userA
    await expect(
      ratifyUseCase.execute({
        id: uploaded.id,
        expectedVersion: 2,
        actorUserId: userAId,
        actorRoles: ['cultural_reviewer'],
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'SELF_RATIFICATION_FORBIDDEN' });

    // User B ratifica con version=2 -> version=3, estado='ratificado'
    const ratifiedV3 = await ratifyUseCase.execute({
      id: uploaded.id,
      expectedVersion: 2,
      actorUserId: userBId,
      actorUsername: `dam_int_b_${suffix}`,
    });
    expect(ratifiedV3.estado).toBe('ratificado');
    expect(ratifiedV3.version).toBe(3);

    // No-op con mismo altText NO revierte a borrador
    const noopV4 = await updateUseCase.execute({
      id: uploaded.id,
      payload: { altText: 'Territorio sagrado Misak' },
      expectedVersion: 3,
      actorUserId: userBId,
    });
    expect(noopV4.estado).toBe('ratificado');
    expect(noopV4.version).toBe(4);

    // Cambio real SÍ activa R-010 -> borrador, ultimoEditorId = userBId
    const revertedV5 = await updateUseCase.execute({
      id: uploaded.id,
      payload: { altText: 'Paisaje de Guambía actualizado' },
      expectedVersion: 4,
      actorUserId: userBId,
    });
    expect(revertedV5.estado).toBe('borrador');
    expect(revertedV5.version).toBe(5);
    expect(revertedV5.ultimoEditorId).toBe(userBId);

    // User A ahora sí puede ratificar la edición de User B
    const reratifiedV6 = await ratifyUseCase.execute({
      id: uploaded.id,
      expectedVersion: 5,
      actorUserId: userAId,
    });
    expect(reratifiedV6.estado).toBe('ratificado');
    expect(reratifiedV6.version).toBe(6);

    const cardVariant = reratifiedV6.variantes?.find((v) => v.perfil === 'card_640');
    expect(cardVariant).toBeDefined();

    const streamed = await streamUseCase.execute({
      uuid: reratifiedV6.uuid,
      variant: 'card_640',
      cacheHash: cardVariant?.hashSha256.slice(0, 8),
    });
    expect(streamed.contentType).toBe('image/webp');
    expect(streamed.isImmutableCache).toBe(true);

    const outChunks: Buffer[] = [];
    for await (const c of streamed.streamResult.stream) {
      outChunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    }
    const streamedMeta = await sharp(Buffer.concat(outChunks)).metadata();
    expect(streamedMeta.format).toBe('webp');
    expect(streamedMeta.width).toBe(640);
  });
});
