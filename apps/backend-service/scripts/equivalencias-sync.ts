/**
 * Script CLI: Sincronización de Equivalencias Bilingües (Spec 012 / Spec 019 R-009, R-014).
 * Puebla e hidrata equivalencias_bilingues desde el corpus y el YAML curado en lotes transaccionales.
 */

import { syncEquivalenciasBilingues } from '../src/application/lexicon/equivalenciasBilingues.js';
import {
  assertDirectDatabaseUrl,
  DirectDatabaseUrlRequiredError,
} from '../src/shared/config/directDatabaseGuard.js';
import { prisma } from '../src/shared/config/prisma.js';

async function main() {
  assertDirectDatabaseUrl(process.env.DATABASE_URL, 'equivalencias:sync');
  console.log('[equivalencias:sync] Iniciando sincronización de matriz bilingüe...');
  const result = await syncEquivalenciasBilingues(prisma);
  console.log(
    `[equivalencias:sync] Sincronización exitosa: ${result.totalSentidos} sentidos analizados, ` +
      `${result.totalEquivalencias} equivalencias en BD (${result.lotesProcesados} lote(s)).`,
  );
  if (result.curadasRechazadas.length > 0) {
    console.warn(
      `[equivalencias:sync] ⚠ ${result.curadasRechazadas.length} entrada(s) curadas omitidas por desajuste:`,
    );
    for (const r of result.curadasRechazadas) {
      console.warn(
        `  - ${r.codigo} (sentidoLema="${r.sentidoLema}", destino=[${r.lemasDestino.join(', ')}]): ${r.motivo}`,
      );
    }
  }
  await prisma.$disconnect();
}

main().catch(async (err) => {
  if (err instanceof DirectDatabaseUrlRequiredError) {
    console.error(`\n✖ ${err.message}`);
    await prisma.$disconnect();
    process.exit(2);
  }
  console.error('[equivalencias:sync] Error:', err);
  await prisma.$disconnect();
  process.exit(1);
});
