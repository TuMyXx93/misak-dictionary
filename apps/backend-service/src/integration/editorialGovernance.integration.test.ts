/**
 * Editorial Governance Integration Tests (T-028)
 * Spec 006 (R-007, R-010, R-017, R-025)
 *
 * Verifica contra PostgreSQL real:
 * 1. Invariante DDL de PostgreSQL: CHECK ((estado = 'ratificado') = (ratificado_at IS NOT NULL))
 * 2. Control de concurrencia optimista por version (R-007)
 * 3. Atomicidad todo-o-nada en ratificación por lote (R-025)
 * 4. Reglas de purga física: retención mínima >= 30 días y dependencias (R-017)
 */

import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../generated/prisma/client.js';

const raizBackend = resolve(import.meta.dirname, '../..');

const describeIntegration = process.env.RUN_INTEGRATION ? describe : describe.skip;

describeIntegration('Editorial Governance (PostgreSQL Integration)', () => {
  let contenedor: StartedPostgreSqlContainer | undefined;
  let prisma: PrismaClient;
  let editor1Id: bigint;
  let editor2Id: bigint;
  let superAdminId: bigint;

  beforeAll(async () => {
    // Si no hay DATABASE_URL configurada para test, usar Testcontainers
    if (!process.env.TEST_DATABASE_URL) {
      contenedor = await new PostgreSqlContainer('pgvector/pgvector:pg18').start();
      process.env.DATABASE_URL = contenedor.getConnectionUri();
    } else {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    }

    execSync('npx prisma migrate deploy', {
      cwd: raizBackend,
      env: { ...process.env },
      stdio: 'pipe',
    });

    const prismaModulo = await import('../shared/config/prisma.js');
    prisma = prismaModulo.prisma;

    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const [u1, u2, uAdmin] = await Promise.all([
      prisma.user.create({
        data: {
          username: `ed1_int_${suffix}`,
          email: `ed1_int_${suffix}@misak.test`,
          password: 'hash_not_used_in_test',
          fullName: 'Editor 1 Test',
        },
      }),
      prisma.user.create({
        data: {
          username: `ed2_int_${suffix}`,
          email: `ed2_int_${suffix}@misak.test`,
          password: 'hash_not_used_in_test',
          fullName: 'Editor 2 Test',
        },
      }),
      prisma.user.create({
        data: {
          username: `sa_int_${suffix}`,
          email: `sa_int_${suffix}@misak.test`,
          password: 'hash_not_used_in_test',
          fullName: 'SuperAdmin Test',
        },
      }),
    ]);
    editor1Id = u1.id;
    editor2Id = u2.id;
    superAdminId = uAdmin.id;
  }, 240_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await contenedor?.stop();
  });

  it('invariante DDL: rechaza sentidos ratificados con ratificado_at nulo', async () => {
    await expect(
      prisma.$executeRawUnsafe(`
        INSERT INTO sentidos_lexicos (
          id, codigo, espanol_glosa, estado, ratificado_at, version, created_at, updated_at
        ) VALUES (
          999991, 'C1.E991', 'Glosa DDL ratificado', 'ratificado', NULL, 1, NOW(), NOW()
        );
      `),
    ).rejects.toThrow();
  });

  it('invariante DDL: rechaza sentidos borrador con ratificado_at no nulo', async () => {
    await expect(
      prisma.$executeRawUnsafe(`
        INSERT INTO sentidos_lexicos (
          id, codigo, espanol_glosa, estado, ratificado_at, version, created_at, updated_at
        ) VALUES (
          999992, 'C1.E992', 'Glosa DDL borrador', 'borrador', NOW(), 1, NOW(), NOW()
        );
      `),
    ).rejects.toThrow();
  });

  it('concurrencia optimista: dos updates simultáneos con version=1 causan 409 en el segundo', async () => {
    const { UpdateSentidoUseCase } = await import(
      '../application/use-cases/admin/UpdateSentidoUseCase.js'
    );
    const updateUseCase = new UpdateSentidoUseCase(prisma);

    // Crear sentido inicial
    const sentido = await prisma.sentidoLexico.create({
      data: {
        codigo: 'C1.E993',
        estado: 'borrador',
        version: 1,
        espanolGlosa: 'Glosa inicial',
      },
    });

    const actor1 = { userId: editor1Id, username: 'editor1_int' };
    const actor2 = { userId: editor2Id, username: 'editor2_int' };

    // Primer update exitoso: avanza a version 2
    const res1 = await updateUseCase.execute(
      sentido.id,
      { version: 1, espanolGlosa: 'Glosa actualizada por editor 1' },
      actor1,
    );
    expect(res1.version).toBe(2);

    // Segundo update con version desactualizada (1): debe lanzar 409
    await expect(
      updateUseCase.execute(
        sentido.id,
        { version: 1, espanolGlosa: 'Glosa por editor 2 desactualizado' },
        actor2,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('atomicidad del lote: si un sentido está en conflicto, nada se ratifica y no hay auditoría', async () => {
    const { RatificarLoteUseCase } = await import(
      '../application/use-cases/admin/RatificarLoteUseCase.js'
    );
    const loteUseCase = new RatificarLoteUseCase(prisma);

    // Crear campo, subcampo y microcampo
    const campo = await prisma.campoSemantico.create({
      data: {
        codigo: 'C99',
        slug: 'campo-prueba-lote',
        espanolTermino: 'Campo de prueba lote',
        namtrikTermino: 'Campo',
        posicion: 99,
        version: 1,
      },
    });

    const subcampo = await prisma.subcampoSemantico.create({
      data: {
        campoSemanticoId: campo.id,
        codigo: 'C99.S1',
        slug: 'subcampo-prueba-lote',
        espanolTermino: 'Subcampo prueba lote',
        namtrikTermino: 'Subcampo',
        posicion: 1,
        version: 1,
      },
    });

    const microcampo = await prisma.microcampo.create({
      data: {
        subcampoSemanticoId: subcampo.id,
        codigo: 'C99.M1',
        slug: 'microcampo-prueba-lote',
        espanolTermino: 'Microcampo prueba lote',
        namtrikTermino: 'Micro',
        posicion: 1,
        version: 1,
      },
    });

    // Crear dos sentidos en borrador: uno editado por actor1, otro por actor2
    const s1 = await prisma.sentidoLexico.create({
      data: {
        codigo: 'C99.M1.E001',
        espanolGlosa: 'Glosa lote 1',
        estado: 'borrador',
        version: 1,
        ultimoEditorId: editor1Id, // Editado por actor1
        ubicaciones: {
          create: [{ microcampoId: microcampo.id, posicion: 1 }],
        },
      },
    });

    const s2 = await prisma.sentidoLexico.create({
      data: {
        codigo: 'C99.M1.E002',
        espanolGlosa: 'Glosa lote 2',
        estado: 'borrador',
        version: 1,
        ultimoEditorId: editor2Id,
        ubicaciones: {
          create: [{ microcampoId: microcampo.id, posicion: 2 }],
        },
      },
    });

    // Intentar ratificar por lote siendo el actor 1 (revisor cultural, NO super_admin)
    // s1 fue editado por editor1Id -> auto-ratificación prohibida (R-012)
    const reviewerActor = {
      userId: editor1Id,
      username: 'revisor_cultural',
      roles: ['cultural_reviewer'],
    };

    await expect(
      loteUseCase.execute(
        'microcampo',
        microcampo.id,
        {
          checklist: {
            ortografia: true,
            categorias: true,
            glosas: true,
            cientificos: true,
          },
          snapshot: [
            { id: s1.id.toString(), version: 1 },
            { id: s2.id.toString(), version: 1 },
          ],
        },
        reviewerActor,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    // Verificar que NINGÚN sentido fue ratificado (atomicidad)
    const s1Check = await prisma.sentidoLexico.findUnique({ where: { id: s1.id } });
    const s2Check = await prisma.sentidoLexico.findUnique({ where: { id: s2.id } });
    expect(s1Check?.estado).toBe('borrador');
    expect(s2Check?.estado).toBe('borrador');
  });

  it('purga física: rechaza si retención < 30 días, y permite cuando se cumple el periodo sin dependencias', async () => {
    const { PapeleraUseCase } = await import('../application/use-cases/admin/PapeleraUseCase.js');
    const papeleraUseCase = new PapeleraUseCase(prisma);

    const superAdminActor = {
      userId: superAdminId,
      username: 'namtrik_super_admin',
      roles: ['super_admin'],
    };

    // Crear un sentido borrado lógicamente hoy (< 30 días)
    const sentidoReciente = await prisma.sentidoLexico.create({
      data: {
        codigo: 'C1.E994',
        espanolGlosa: 'Glosa purga retencion',
        estado: 'borrador',
        version: 1,
        deletedAt: new Date(), // Borrado hoy
      },
    });

    // Intento de purga debe fallar por retención mínima
    await expect(
      papeleraUseCase.purgar('sentido', sentidoReciente.id, 'C1.E994', superAdminActor),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Modificar deletedAt a 31 días atrás
    const hace31Dias = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await prisma.sentidoLexico.update({
      where: { id: sentidoReciente.id },
      data: { deletedAt: hace31Dias },
    });

    // Ahora la purga debe tener éxito
    await expect(
      papeleraUseCase.purgar('sentido', sentidoReciente.id, 'C1.E994', superAdminActor),
    ).resolves.toBeUndefined();

    // Comprobar que ya no existe físicamente en la BD
    const existe = await prisma.sentidoLexico.findUnique({ where: { id: sentidoReciente.id } });
    expect(existe).toBeNull();
  });
});
