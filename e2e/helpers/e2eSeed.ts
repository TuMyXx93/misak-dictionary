import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveAndAssertLocalDatabaseUrl } from './localDbGuard.ts';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '../..');
const BACKEND_ROOT = resolve(REPO_ROOT, 'apps/backend-service');
const STATE_PATH = resolve(REPO_ROOT, 'e2e/.e2e-state.json');
const E2E_STORAGE_ROOT = resolve(BACKEND_ROOT, 'storage/media/e2e');
const E2E_USERNAME = 'e2e_playwright_admin';
const E2E_EMAIL = 'e2e-playwright@local.test';
const E2E_MEDIA_MARKER = 'e2e-playwright-media';

export interface E2eSeedState {
  adminUsername: string;
  adminEmail: string;
  adminPassword: string;
  mediaUuid: string;
  mediaId: string;
  variantUrls: Array<{
    perfil: 'thumb_320' | 'card_640' | 'medium_1024' | 'hero_1600';
    width: number;
    url: string;
    mimetype: 'image/webp';
  }>;
  fallbackUrl: string;
  storageDir: string;
}

const PROFILES = [
  { perfil: 'thumb_320' as const, width: 320, height: 180 },
  { perfil: 'card_640' as const, width: 640, height: 360 },
  { perfil: 'medium_1024' as const, width: 1024, height: 576 },
  { perfil: 'hero_1600' as const, width: 1600, height: 900 },
];

async function createPrismaContext() {
  const { databaseUrl } = resolveAndAssertLocalDatabaseUrl(REPO_ROOT);
  process.env.DATABASE_URL = databaseUrl;

  const backendRequire = createRequire(resolve(BACKEND_ROOT, 'package.json'));
  const { PrismaPg } = backendRequire('@prisma/adapter-pg') as {
    PrismaPg: new (opts: { connectionString: string }) => unknown;
  };
  const sharpFactory = backendRequire('sharp') as (input: unknown) => {
    resize: (
      w: number,
      h: number,
    ) => {
      webp: (opts: { quality: number }) => { toBuffer: () => Promise<Buffer> };
      jpeg: (opts: { quality: number }) => { toBuffer: () => Promise<Buffer> };
    };
  };

  const prismaModule = await import(
    pathToFileURL(resolve(BACKEND_ROOT, 'src/generated/prisma/client.ts')).href
  );
  const passwordModule = await import(
    pathToFileURL(resolve(BACKEND_ROOT, 'src/infrastructure/auth/PasswordService.ts')).href
  );
  const permissionsModule = await import(
    pathToFileURL(resolve(BACKEND_ROOT, 'src/shared/auth/permissions.ts')).href
  );

  const adapter = new PrismaPg({ connectionString: databaseUrl });
  const prisma = new prismaModule.PrismaClient({ adapter });

  return {
    prisma,
    sharpFactory,
    PasswordService: passwordModule.PasswordService,
    PERMISSION_CATALOG: permissionsModule.PERMISSION_CATALOG as Array<{
      resource: string;
      action: string;
      description: string;
    }>,
    ROLE_CATALOG: permissionsModule.ROLE_CATALOG as Array<{
      name: string;
      description: string;
      permissions: string[];
    }>,
  };
}

async function runSetup(): Promise<void> {
  const { prisma, sharpFactory, PasswordService, PERMISSION_CATALOG, ROLE_CATALOG } =
    await createPrismaContext();

  try {
    // 1. Asegurar catálogo mínimo de permisos/super_admin si la BD efímera viene recién migrada
    let superAdminRole = await prisma.role.findUnique({ where: { name: 'super_admin' } });
    if (!superAdminRole) {
      for (const perm of PERMISSION_CATALOG) {
        await prisma.permission.upsert({
          where: { resource_action: { resource: perm.resource, action: perm.action } },
          update: {},
          create: perm,
        });
      }
      const roleDef = ROLE_CATALOG.find((r) => r.name === 'super_admin');
      if (!roleDef) {
        throw new Error('super_admin no encontrado en ROLE_CATALOG');
      }
      superAdminRole = await prisma.role.create({
        data: { name: roleDef.name, description: roleDef.description },
      });
      for (const permName of roleDef.permissions) {
        const [resource, action] = permName.split(':');
        const perm = await prisma.permission.findUniqueOrThrow({
          where: { resource_action: { resource: resource ?? '', action: action ?? '' } },
        });
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: perm.id } },
          update: {},
          create: { roleId: superAdminRole.id, permissionId: perm.id },
        });
      }
    }

    // 2. Crear o actualizar usuario efímero exclusivo para Playwright E2E
    const adminPassword = `E2eMisak_${randomBytes(12).toString('base64url')}!1`;
    const passwordService = new PasswordService();
    const hashedPassword = await passwordService.hash(adminPassword);

    const user = await prisma.user.upsert({
      where: { username: E2E_USERNAME },
      update: {
        email: E2E_EMAIL,
        password: hashedPassword,
        isActive: true,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      create: {
        username: E2E_USERNAME,
        email: E2E_EMAIL,
        password: hashedPassword,
        fullName: 'E2E Playwright Admin',
        isActive: true,
        mustChangePassword: false,
      },
    });

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: superAdminRole.id } },
      update: {},
      create: { userId: user.id, roleId: superAdminRole.id },
    });

    // 3. Crear medio WebP efímero ratificado con 4 variantes reales en disco local
    await prisma.medioCultural.deleteMany({
      where: { descripcionEspanol: E2E_MEDIA_MARKER },
    });
    rmSync(E2E_STORAGE_ROOT, { recursive: true, force: true });

    const mediaUuid = randomUUID();
    const mediaStorageDir = resolve(E2E_STORAGE_ROOT, mediaUuid);
    mkdirSync(mediaStorageDir, { recursive: true });

    const baseCanvas = sharpFactory({
      create: {
        width: 1600,
        height: 900,
        channels: 3,
        background: { r: 0, g: 85, b: 170 },
      },
    });
    const originalBuffer = await baseCanvas.resize(640, 360).jpeg({ quality: 80 }).toBuffer();
    const originalKey = `e2e/${mediaUuid}/original.jpg`;
    writeFileSync(resolve(BACKEND_ROOT, 'storage/media', originalKey), originalBuffer);
    const originalHash = createHash('sha256').update(originalBuffer).digest('hex');

    const variantesData: Array<{
      perfil: string;
      formato: string;
      objectKey: string;
      mimeType: string;
      anchoPx: number;
      altoPx: number;
      sizeBytes: number;
      hashSha256: string;
    }> = [];
    const variantUrls: E2eSeedState['variantUrls'] = [];

    for (const profile of PROFILES) {
      const webpBuffer = await sharpFactory({
        create: {
          width: profile.width,
          height: profile.height,
          channels: 3,
          background: { r: 229, g: 45, b: 109 },
        },
      })
        .resize(profile.width, profile.height)
        .webp({ quality: 80 })
        .toBuffer();

      const objectKey = `e2e/${mediaUuid}/${profile.perfil}.webp`;
      writeFileSync(resolve(BACKEND_ROOT, 'storage/media', objectKey), webpBuffer);
      const hashSha256 = createHash('sha256').update(webpBuffer).digest('hex');

      variantesData.push({
        perfil: profile.perfil,
        formato: 'webp',
        objectKey,
        mimeType: 'image/webp',
        anchoPx: profile.width,
        altoPx: profile.height,
        sizeBytes: webpBuffer.length,
        hashSha256,
      });

      variantUrls.push({
        perfil: profile.perfil,
        width: profile.width,
        url: `/api/media/${mediaUuid}/stream?v=${profile.perfil}&h=${hashSha256.slice(0, 8)}`,
        mimetype: 'image/webp',
      });
    }

    const createdMedia = await prisma.medioCultural.create({
      data: {
        uuid: mediaUuid,
        tipo: 'imagen',
        proposito: 'ilustracion_cultural',
        filename: originalKey,
        originalName: 'e2e-fixture.jpg',
        mimetype: 'image/jpeg',
        sizeBytes: BigInt(originalBuffer.length),
        hashSha256: originalHash,
        anchoPx: 1600,
        altoPx: 900,
        estado: 'ratificado',
        hablanteAutor: 'Prueba E2E',
        descripcionEspanol: E2E_MEDIA_MARKER,
        licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
        altText: 'Ilustración de prueba E2E Playwright',
        consentimientoComunitario: true,
        consentimientoVerificado: true,
        subidoPorId: user.id,
        ratificadoPorId: user.id,
        ratificadoAt: new Date(),
        variantes: {
          create: variantesData,
        },
      },
    });

    const state: E2eSeedState = {
      adminUsername: E2E_USERNAME,
      adminEmail: E2E_EMAIL,
      adminPassword,
      mediaUuid,
      mediaId: createdMedia.id.toString(),
      variantUrls,
      fallbackUrl: `/api/media/${mediaUuid}/stream`,
      storageDir: mediaStorageDir,
    };

    writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), { mode: 0o600 });
  } finally {
    await prisma.$disconnect();
  }
}

async function runTeardown(): Promise<void> {
  const { prisma } = await createPrismaContext();

  try {
    await prisma.medioCultural.deleteMany({
      where: { descripcionEspanol: E2E_MEDIA_MARKER },
    });

    await prisma.systemSetting.upsert({
      where: { key: 'PUBLIC_ACCESS_ENABLED' },
      update: { value: true },
      create: { key: 'PUBLIC_ACCESS_ENABLED', value: true },
    });

    const e2eUser = await prisma.user.findUnique({ where: { username: E2E_USERNAME } });
    if (e2eUser) {
      await prisma.session.deleteMany({ where: { userId: e2eUser.id } });
      await prisma.auditLog.deleteMany({ where: { actorUserId: e2eUser.id } });
      await prisma.userRole.deleteMany({ where: { userId: e2eUser.id } });
      await prisma.user.delete({ where: { id: e2eUser.id } });
    }
  } finally {
    await prisma.$disconnect();
  }

  rmSync(E2E_STORAGE_ROOT, { recursive: true, force: true });
  if (existsSync(STATE_PATH)) {
    rmSync(STATE_PATH, { force: true });
  }
}

const mode = process.argv[2];
if (mode === '--setup') {
  await runSetup();
} else if (mode === '--teardown') {
  await runTeardown();
} else {
  const current = existsSync(STATE_PATH) ? readFileSync(STATE_PATH, 'utf-8') : '';
  throw new Error(`Uso inválido de e2eSeed.ts. Recibido "${mode ?? ''}" (${current.length} bytes)`);
}
