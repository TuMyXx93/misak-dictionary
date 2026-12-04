/**
 * CLI: extracción determinista del corpus léxico desde un archivo .xlsm/.xlsx
 * hacia el artefacto canónico versionado `data/lexicon/v1/lexico.yaml`.
 *
 *   pnpm --filter @misak/backend-service lexicon:extract -- \
 *     --input <ruta.xlsm> \
 *     [--output data/lexicon/v1/lexico.yaml] \
 *     [--preserve-codes-from data/lexicon/v1/lexico.yaml] \
 *     [--preserve-missing] \
 *     [--exclude-codes C3.E009,C4.S6.E005]
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import {
  type ReporteReconciliacionCodigos,
  reconciliarCodigosYPreservarAusentes,
} from '../src/application/lexicon/lexiconCodePreserver.js';
import { extraerLexicoDeHojas } from '../src/application/lexicon/lexiconParser.js';
import { lexicoSchema } from '../src/application/lexicon/lexiconSchema.js';
import {
  leerEntradasZip,
  parsearHojasDesdeZip,
} from '../src/application/lexicon/ooxmlWorkbookReader.js';

function obtenerArgumento(argv: string[], flag: string): string | undefined {
  const idx = argv.indexOf(flag);
  if (idx === -1) return undefined;
  return argv[idx + 1];
}

function main(): void {
  const argv = process.argv.slice(2);
  const inputArg = obtenerArgumento(argv, '--input');
  const outputArg = obtenerArgumento(argv, '--output');
  const preserveFromArg = obtenerArgumento(argv, '--preserve-codes-from');
  const preserveMissing = argv.includes('--preserve-missing');
  const excludeCodesArg = obtenerArgumento(argv, '--exclude-codes');

  const rutaInput = inputArg
    ? resolve(inputArg)
    : resolve(
        import.meta.dirname,
        '../../../data/lexicon/sources/diccionario-campo-namtrik-castellano.xlsm',
      );

  const rutaOutput = outputArg
    ? resolve(outputArg)
    : resolve(import.meta.dirname, '../../../data/lexicon/v1/lexico.yaml');

  const buffer = readFileSync(rutaInput);
  const entradasZip = leerEntradasZip(buffer);
  const hojas = parsearHojasDesdeZip(entradasZip);

  const extraido = extraerLexicoDeHojas(hojas, {
    documento: basename(rutaInput),
  });

  let lexicoFinal = extraido.lexico;
  let reporteReconciliacion: ReporteReconciliacionCodigos | undefined;

  if (preserveFromArg) {
    const rutaPrevio = resolve(preserveFromArg);
    const contenidoPrevio = readFileSync(rutaPrevio, 'utf8');
    const previoValidado = lexicoSchema.parse(parse(contenidoPrevio));
    const codigosRetirados = new Set(
      (excludeCodesArg ?? '')
        .split(',')
        .map((c) => c.trim())
        .filter((c) => c.length > 0),
    );

    const reconciliado = reconciliarCodigosYPreservarAusentes(lexicoFinal, previoValidado, {
      preservarAusentes: preserveMissing,
      codigosRetirados,
    });
    lexicoFinal = reconciliado.lexico;
    reporteReconciliacion = reconciliado.reporte;
  }

  const validado = lexicoSchema.parse(lexicoFinal);

  mkdirSync(dirname(rutaOutput), { recursive: true });
  const yamlContenido =
    '# Léxico del diccionario Misak — versión 1\n' +
    `# Fuente: ${validado.fuente.documento} (equipo lingüístico).\n` +
    '# Modelo Sentido + Formas (Spec 005 / Spec 019): cada sentido agrupa 1..N formas namtrik y su ubicación multinivel.\n' +
    stringify(validado, { lineWidth: 110 });

  writeFileSync(rutaOutput, yamlContenido, 'utf8');

  const totalFormas = validado.sentidos.reduce((acc, s) => acc + s.formas.length, 0);
  const totalDialogicos = validado.sentidos.filter((s) => s.tipo === 'dialogico').length;
  const totalConContextoNamtrik = validado.sentidos.filter((s) => s.namtrikContexto).length;
  const totalConCientifico = validado.sentidos.filter((s) => s.nombreCientifico).length;
  const totalConObservacion = validado.sentidos.filter((s) => s.observacionEditorial).length;

  console.log('\nExtracción léxica completada:');
  console.log(`  archivo generado: ${rutaOutput}`);
  console.log(`  hojas procesadas: ${hojas.length}`);
  console.log(`  descripciones de nodos taxonómicos: ${validado.descripcionesNodos.length}`);
  console.log(
    `  sentidos léxicos totales: ${validado.sentidos.length} (estándar: ${validado.sentidos.length - totalDialogicos} · dialógicos: ${totalDialogicos})`,
  );
  console.log(`  formas namtrik totales: ${totalFormas}`);
  console.log(`  sentidos con contexto en namtrik (Col B): ${totalConContextoNamtrik}`);
  console.log(`  sentidos con nombre científico: ${totalConCientifico}`);
  console.log(
    `  duplicados exactos consecutivos colapsados: ${validado.fuente.duplicadosColapsados}`,
  );
  console.log(
    `  entradas con observación editorial (amarillo/comentario/pendiente): ${totalConObservacion}`,
  );
  console.log(`  ajustes ortográficos a vocal ɵ: ${extraido.cambiosOrtograficos}`);
  if (reporteReconciliacion) {
    console.log(
      `  reconciliación códigos: preservados=${reporteReconciliacion.codigosPreservados} · nuevos=${reporteReconciliacion.codigosNuevos} · ausentes preservados=${reporteReconciliacion.sentidosAusentesPreservados} · retirados omitidos=${reporteReconciliacion.sentidosRetiradosOmitidos}`,
    );
  }
}

main();
