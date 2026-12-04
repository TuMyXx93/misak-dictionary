/**
 * CLI: importación gobernada del léxico (data/lexicon/v1/lexico.yaml) (Spec 005 y Spec 019).
 *
 *   pnpm lexicon:import                                                     # dry-run (no escribe)
 *   pnpm lexicon:import -- --apply --approved-by "Nombre"                   # aplica protegiendo ratificados
 *   pnpm lexicon:import -- --apply --approved-by "Nombre" --force-ratified  # tras gate cultural explícito
 *
 * Códigos de salida: 0 correcto · 1 errores de validación · 2 uso incorrecto o URL pooler rechazada.
 */

import { resolve } from 'node:path';
import {
  ImportacionLexicoRechazada,
  type InformeImportacionLexico,
  LexiconImportUseCase,
} from '../src/application/lexicon/lexiconImport.js';
import {
  assertDirectDatabaseUrl,
  DirectDatabaseUrlRequiredError,
} from '../src/shared/config/directDatabaseGuard.js';
import { prisma } from '../src/shared/config/prisma.js';

interface Argumentos {
  aplicar: boolean;
  forzarRatificados: boolean;
  aprobadoPor: string | undefined;
  archivo: string;
}

function leerArgumentos(argv: string[]): Argumentos {
  const indiceAprobador = argv.indexOf('--approved-by');
  const indiceArchivo = argv.indexOf('--file');
  const archivoPorDefecto = resolve(import.meta.dirname, '../../../data/lexicon/v1/lexico.yaml');

  return {
    aplicar: argv.includes('--apply'),
    forzarRatificados: argv.includes('--force-ratified'),
    aprobadoPor: indiceAprobador === -1 ? undefined : argv[indiceAprobador + 1],
    archivo: indiceArchivo === -1 ? archivoPorDefecto : resolve(argv[indiceArchivo + 1] ?? ''),
  };
}

function imprimirInforme(informe: InformeImportacionLexico): void {
  const modo = informe.aplicado ? 'APLICADO' : 'DRY-RUN (sin cambios)';
  console.log(`\nLéxico Sentido + Formas — ${modo}`);
  console.log(`  huella SHA-256: ${informe.fuenteSha256}`);
  if (informe.batchId) console.log(`  lote: ${informe.batchId}`);
  console.log(
    `  descripciones de nodos: actualizar ${informe.resumenDescripciones.actualizar} · ` +
      `sin cambios ${informe.resumenDescripciones.sinCambios}`,
  );
  console.log(
    `  sentidos léxicos: crear ${informe.resumenSentidos.crear} · ` +
      `actualizar ${informe.resumenSentidos.actualizar} · ` +
      `sin cambios ${informe.resumenSentidos.sinCambios} · ` +
      `ratificados protegidos ${informe.resumenSentidos.protegidosRatificados}`,
  );
  console.log(`  duplicados exactos colapsados en fuente: ${informe.duplicadosColapsados}`);
  console.log(
    `  observaciones editoriales preservadas: ${informe.observacionesEditoriales.length}`,
  );
  console.log(`  palabras demo legadas a retirar: ${informe.palabrasDemoARetirar}`);

  if (informe.sentidosRatificadosProtegidos.length > 0) {
    console.log(
      `  ⚠ sentidosRatificadosProtegidos (${informe.sentidosRatificadosProtegidos.length}): ` +
        informe.sentidosRatificadosProtegidos.join(', '),
    );
  }
  if (informe.sentidosEditadosPorUsuario.length > 0) {
    console.log(
      `  ⚠ sentidosEditadosPorUsuario (${informe.sentidosEditadosPorUsuario.length}): ` +
        informe.sentidosEditadosPorUsuario
          .map((s) => `${s.codigo} (editor=${s.ultimoEditorId.toString()}, estado=${s.estado})`)
          .join(', '),
    );
  }
  if (informe.formasExcedentesConMedios.length > 0) {
    console.log(
      `  ⚠ formasExcedentesConMedios (${informe.formasExcedentesConMedios.length}, se reasignarán a orden=1): ` +
        informe.formasExcedentesConMedios
          .map(
            (f) =>
              `${f.codigo}[orden=${f.orden}, formaId=${f.formaId.toString()}, medios=${f.mediosCount}]`,
          )
          .join(', '),
    );
  }

  if (informe.resultado) {
    console.log(
      `  resultado: ${informe.resultado.descripcionesActualizadas} descripciones actualizadas · ` +
        `${informe.resultado.sentidosCreados} sentidos creados · ` +
        `${informe.resultado.sentidosActualizados} sentidos actualizados · ` +
        `${informe.resultado.sentidosRatificadosOmitidos} ratificados omitidos · ` +
        `${informe.resultado.formasPersistidas} formas namtrik persistidas · ` +
        `${informe.resultado.mediosFormaReasignados} medios reasignados a orden=1 · ` +
        `${informe.resultado.palabrasDemoRetiradas} palabras demo retiradas`,
    );
  }

  for (const error of informe.errores) {
    console.log(`  ERROR: ${error}`);
  }
}

async function main(): Promise<void> {
  const args = leerArgumentos(process.argv.slice(2));

  try {
    assertDirectDatabaseUrl(process.env.DATABASE_URL, 'lexicon:import');
    const useCase = new LexiconImportUseCase();
    const informe = await useCase.ejecutar({
      lexicoPath: args.archivo,
      aplicar: args.aplicar,
      aprobadoPor: args.aprobadoPor,
      forzarRatificados: args.forzarRatificados,
    });
    imprimirInforme(informe);
    if (informe.errores.length > 0) process.exitCode = 1;
  } catch (error) {
    if (error instanceof DirectDatabaseUrlRequiredError) {
      console.error(`\n✖ ${error.message}`);
      process.exitCode = 2;
      return;
    }
    if (error instanceof ImportacionLexicoRechazada) {
      imprimirInforme(error.informe);
      console.error(`\nRechazado: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  } finally {
    await prisma.$disconnect();
  }
}

await main();
