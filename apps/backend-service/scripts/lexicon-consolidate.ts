/**
 * CLI: consolidación idempotente de sentidos léxicos duplicados (Spec 019 R-008, R-014).
 *
 *   pnpm --filter @misak/backend-service lexicon:consolidate                                    # dry-run
 *   pnpm --filter @misak/backend-service lexicon:consolidate -- --apply --approved-by "Nombre"  # aplica
 *
 * Códigos de salida: 0 correcto · 2 uso incorrecto o URL pooler rechazada.
 */

import {
  type InformeConsolidacion,
  LexiconConsolidationUseCase,
} from '../src/application/lexicon/lexiconConsolidation.js';
import {
  assertDirectDatabaseUrl,
  DirectDatabaseUrlRequiredError,
} from '../src/shared/config/directDatabaseGuard.js';
import { prisma } from '../src/shared/config/prisma.js';
import { readCliFlagValue } from '../src/shared/utils/cliFlags.js';

function leerArgumentos(argv: string[]): { aplicar: boolean; aprobadoPor: string | undefined } {
  return {
    aplicar: argv.includes('--apply'),
    aprobadoPor: readCliFlagValue(argv, '--approved-by'),
  };
}

function imprimirInforme(informe: InformeConsolidacion): void {
  const modo = informe.aplicado ? 'APLICADO' : 'DRY-RUN (sin cambios)';
  console.log(`\nConsolidación de duplicados léxicos — ${modo}`);
  for (const par of informe.pares) {
    console.log(
      `  [${par.estado}] ${par.origenCodigo} → ${par.destinoCodigo}: ` +
        `medios=${par.mediosATransferir} (formaId remapeados=${par.mediosConFormaARemapear.length}) · ` +
        `equivalencias=${par.equivalenciasATransferir} (duplicadas a retirar=${par.equivalenciasDuplicadasAEliminar}) · ` +
        `ratificación=${par.ratificacionATransferir ? 'sí' : 'no'}`,
    );
  }
  const r = informe.resumen;
  console.log(
    `  resumen: pendientes=${r.pendientes} · consolidados=${r.consolidados} · ya_consolidados=${r.yaConsolidados} · ` +
      `medios=${r.mediosTransferidos} (forma_id=${r.mediosFormaRemapeados}) · ` +
      `equivalencias=${r.equivalenciasTransferidas} (dup=${r.equivalenciasDuplicadasEliminadas}) · ` +
      `ratificaciones=${r.ratificacionesTransferidas}`,
  );
}

async function main(): Promise<void> {
  try {
    const args = leerArgumentos(process.argv.slice(2));
    assertDirectDatabaseUrl(process.env.DATABASE_URL, 'lexicon:consolidate');
    const useCase = new LexiconConsolidationUseCase(prisma);
    const informe = await useCase.ejecutar({
      aplicar: args.aplicar,
      aprobadoPor: args.aprobadoPor,
    });
    imprimirInforme(informe);
  } catch (error) {
    if (error instanceof DirectDatabaseUrlRequiredError) {
      console.error(`\n✖ ${error.message}`);
      process.exitCode = 2;
      return;
    }
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  } finally {
    await prisma.$disconnect();
  }
}

await main();
