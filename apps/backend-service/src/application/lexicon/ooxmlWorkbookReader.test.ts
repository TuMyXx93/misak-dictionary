import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  consolidarFusionesVerticales,
  extraerComentariosDeHoja,
  LIMITES_ZIP_DEFECTO,
  leerEntradasZip,
  limpiarTextoCelda,
  parsearHojasDesdeZip,
  parsearSharedStringsDetallado,
} from './ooxmlWorkbookReader.js';

/**
 * Construye un contenedor ZIP (método DEFLATE) válido en memoria para pruebas unitarias
 * sin depender de archivos binarios externos.
 */
function construirZipPrueba(archivos: Record<string, Buffer | string>): Buffer {
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let offset = 0;

  for (const [nombre, contenido] of Object.entries(archivos)) {
    const nombreBuf = Buffer.from(nombre, 'utf8');
    const rawBuf = Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido, 'utf8');
    const compBuf = deflateRawSync(rawBuf);

    const local = Buffer.alloc(30 + nombreBuf.length);
    local.writeUInt32LE(0x04034b50, 0); // local header signature
    local.writeUInt16LE(20, 4); // version
    local.writeUInt16LE(8, 8); // DEFLATE
    local.writeUInt32LE(compBuf.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nombreBuf.length, 26);
    nombreBuf.copy(local, 30);

    locales.push(local, compBuf);

    const central = Buffer.alloc(46 + nombreBuf.length);
    central.writeUInt32LE(0x02014b50, 0); // central dir signature
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10); // DEFLATE
    central.writeUInt32LE(compBuf.length, 20);
    central.writeUInt32LE(rawBuf.length, 24);
    central.writeUInt16LE(nombreBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nombreBuf.copy(central, 46);

    centrales.push(central);
    offset += local.length + compBuf.length;
  }

  const cdSize = centrales.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(centrales.length, 8);
  eocd.writeUInt16LE(centrales.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...locales, ...centrales, eocd]);
}

describe('ooxmlWorkbookReader (Spec 019 R-001, R-002)', () => {
  it('limpia NBSP (U+00A0), normaliza saltos de línea y colapsa espacios dobles/extremos', () => {
    expect(limpiarTextoCelda('  Carex\u00a0bonplandii   Kunth \r\n  Segunda\t\tlínea  ')).toBe(
      'Carex bonplandii Kunth\nSegunda línea',
    );
  });

  it('lee solo .xml y .rels ignorando vbaProject.bin, resuelve hojas vía workbook.xml.rels y consolida comentarios + <mergeCells>', () => {
    const zip = construirZipPrueba({
      'xl/vbaProject.bin': Buffer.from([0xde, 0xad, 0xbe, 0xef]),
      'xl/sharedStrings.xml': `<?xml version="1.0"?>
        <sst>
          <si><t>Ɵl-lanɵp (v.)</t></si>
          <si><t>Fermentar</t></si>
          <si><t>Pura kuatrɵp (sv.)</t></si>
          <si><t>Desgranar</t></si>
          <si><t>Takal (s.)</t></si>
          <si><t>kausrɵ,\u00a0pishiyu  misrɵp</t></si>
          <si><t>Repollo: (clasificación taxonómica pendiente). Árbol para tambores.</t></si>
          <si><t>Lallip 1. (v.) Lutrɵp 2. (v.)</t></si>
          <si><t>Lallip 1.: escarbar</t></si>
          <si><t>Cosechar 1.: tubérculos</t></si>
          <si><t>Lutrɵp 2.: recolectar</t></si>
          <si><t>Cosechar 2.: frutos</t></si>
        </sst>`,
      'xl/workbook.xml': `<?xml version="1.0"?>
        <workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
          <sheets>
            <sheet name="1 YA" sheetId="1" r:id="rIdCustom1"/>
            <sheet name="5 TUSRMERA" sheetId="5" r:id="rIdCustom5"/>
            <sheet name="2 YATUL " sheetId="2" r:id="rIdCustom2"/>
          </sheets>
        </workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0"?>
        <Relationships>
          <Relationship Id="rIdCustom1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet9.xml"/>
          <Relationship Id="rIdCustom5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet12.xml"/>
          <Relationship Id="rIdCustom2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet15.xml"/>
        </Relationships>`,
      'xl/worksheets/_rels/sheet9.xml.rels': `<?xml version="1.0"?>
        <Relationships>
          <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="../comments1.xml"/>
          <Relationship Id="rId2" Type="http://schemas.microsoft.com/office/2017/10/relationships/threadedComment" Target="../threadedComments/threadedComment1.xml"/>
        </Relationships>`,
      'xl/threadedComments/threadedComment1.xml': `<?xml version="1.0"?>
        <ThreadedComments>
          <threadedComment ref="A174" id="{8CEAD851-F16B-484B-AADB-42153F920E2E}">
            <text>Explicar el uso del guion</text>
          </threadedComment>
        </ThreadedComments>`,
      'xl/comments1.xml': `<?xml version="1.0"?>
        <comments>
          <commentList>
            <comment ref="A165" xr:uid="{8CEAD851-F16B-484B-AADB-42153F920E2E}">
              <text><r><t>[Comentario encadenado]\n\nComentario:\n    Explicar el uso del guion</t></r></text>
            </comment>
          </commentList>
        </comments>`,
      'xl/worksheets/sheet9.xml': `<?xml version="1.0"?>
        <worksheet><sheetData>
          <row r="165"><c r="A165" t="s"><v>2</v></c><c r="C165" t="s"><v>3</v></c></row>
          <row r="174"><c r="A174" t="s"><v>0</v></c><c r="C174" t="s"><v>1</v></c></row>
        </sheetData></worksheet>`,
      'xl/worksheets/sheet12.xml': `<?xml version="1.0"?>
        <worksheet>
          <sheetData>
            <row r="140"><c r="A140" t="s"><v>4</v></c><c r="B140" t="s"><v>5</v></c></row>
            <row r="141"><c r="C141" t="s"><v>6</v></c></row>
          </sheetData>
          <mergeCells count="2">
            <mergeCell ref="A140:A141"/>
            <mergeCell ref="B140:B141"/>
          </mergeCells>
        </worksheet>`,
      'xl/worksheets/sheet15.xml': `<?xml version="1.0"?>
        <worksheet>
          <sheetData>
            <row r="32"><c r="A32" t="s"><v>7</v></c><c r="B32" t="s"><v>8</v></c><c r="C32" t="s"><v>9</v></c></row>
            <row r="33"><c r="B33" t="s"><v>10</v></c><c r="C33" t="s"><v>11</v></c></row>
          </sheetData>
          <mergeCells count="1">
            <mergeCell ref="A32:A33"/>
          </mergeCells>
        </worksheet>`,
    });

    const entradas = leerEntradasZip(zip);
    expect(entradas.has('xl/vbaProject.bin')).toBe(false);
    expect(entradas.has('xl/_rels/workbook.xml.rels')).toBe(true);

    const hojas = parsearHojasDesdeZip(entradas);
    expect(hojas.map((h) => h.nombre)).toEqual(['1 YA', '5 TUSRMERA', '2 YATUL ']);

    // Comentario encadenado solo en A174, no en el espejo legado desfasado A165
    const fila165 = hojas[0]?.filas.find((f) => f.numeroFila === 165);
    const fila174 = hojas[0]?.filas.find((f) => f.numeroFila === 174);
    expect(fila165?.comentarioExcel).toBeUndefined();
    expect(fila174?.comentarioExcel).toBe('Explicar el uso del guion');

    // Fusión vertical Takal (5 TUSRMERA!A140:A141) sin fila huérfana y con limpieza de NBSP
    expect(hojas[1]?.filas).toHaveLength(1);
    expect(hojas[1]?.filas[0]).toEqual({
      numeroFila: 140,
      columnas: {
        A: 'Takal (s.)',
        B: 'kausrɵ, pishiyu misrɵp',
        C: 'Repollo: (clasificación taxonómica pendiente). Árbol para tambores.',
      },
    });

    // Fusión vertical Cosechar (2 YATUL !A32:A33)
    expect(hojas[2]?.filas).toHaveLength(1);
    expect(hojas[2]?.filas[0]?.columnas['B']).toBe('Lallip 1.: escarbar\nLutrɵp 2.: recolectar');
    expect(hojas[2]?.filas[0]?.columnas['C']).toBe('Cosechar 1.: tubérculos\nCosechar 2.: frutos');
  });

  it('conserva comentarios legados legítimos que no son espejos de threadedComments', () => {
    const mapa = extraerComentariosDeHoja(
      undefined,
      `<comments><commentList><comment ref="A10"><text><t>Nota lingüística legada</t></text></comment></commentList></comments>`,
    );
    expect(mapa.get(10)).toBe('Nota lingüística legada');
  });

  it('consolida filas de continuación de SALUDOS preservando notas en Col B y Col C', () => {
    const filas = consolidarFusionesVerticales(
      [
        {
          numeroFila: 19,
          columnas: {
            A: 'Kaptɵ pusra (orac. condic.)',
            C: 'Vengo con manos vacías.',
            D: 'Chi isumɵta.',
          },
        },
        {
          numeroFila: 20,
          columnas: { C: 'Saludo usado cuando se llega sin presente.' },
        },
      ],
      [{ colInicio: 'A', filaInicio: 19, colFin: 'A', filaFin: 20 }],
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]?.columnas['C']).toBe(
      'Vengo con manos vacías.\nSaludo usado cuando se llega sin presente.',
    );
  });

  it('parsearSharedStringsDetallado emite **negrita**, _cursiva_ y **_ambos_** respetando val="0"/false, fusión de runs y bordes (Spec 022)', () => {
    const sharedStringsXml = `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="7" uniqueCount="7">
      <si><t>Texto plano</t></si>
      <si><r><rPr><b/></rPr><t>Negrita</t></r><r><t> normal</t></r></si>
      <si><r><rPr><i/></rPr><t>pɵ</t></r><r><rPr><i/></rPr><t>shik</t></r></si>
      <si><r><rPr><b/><i/></rPr><t>Mixto</t></r></si>
      <si><r><rPr><b val="0"/><i val="false"/></rPr><t>Desactivado</t></r></si>
      <si><r><rPr><i/></rPr><t>(Verbena officinalis)</t></r><r><rPr><b/></rPr><t>, </t></r><r><rPr><i/></rPr><t>nakchak.</t></r></si>
      <si><r><rPr><i/></rPr><t>Solanum sp.</t></r></si>
    </sst>`;

    const entradas = parsearSharedStringsDetallado(sharedStringsXml);
    expect(entradas[0]).toEqual({ plain: 'Texto plano', formatted: 'Texto plano' });
    expect(entradas[1]).toEqual({ plain: 'Negrita normal', formatted: '**Negrita** normal' });
    expect(entradas[2]).toEqual({ plain: 'pɵshik', formatted: '_pɵshik_' });
    expect(entradas[3]).toEqual({ plain: 'Mixto', formatted: '**_Mixto_**' });
    expect(entradas[4]).toEqual({ plain: 'Desactivado', formatted: 'Desactivado' });
    expect(entradas[5]).toEqual({
      plain: '(Verbena officinalis), nakchak.',
      formatted: '(_Verbena officinalis_), _nakchak_.',
    });
    expect(entradas[6]).toEqual({ plain: 'Solanum sp.', formatted: '_Solanum sp._' });
  });

  it('ignora estilos de celda completa de styles.xml, captura solo runs inline y consolida columnasFormateadas en fusiones verticales (Spec 022)', () => {
    const zip = construirZipPrueba({
      'xl/workbook.xml': `<workbook><sheets><sheet name="7 PRUEBA" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/styles.xml': `<styleSheet>
        <fonts count="2"><font><sz val="11"/></font><font><b/><i/><sz val="11"/></font></fonts>
        <fills count="1"><fill><patternFill patternType="none"/></fill></fills>
        <cellXfs count="2"><xf fontId="0" fillId="0"/><xf fontId="1" fillId="0"/></cellXfs>
      </styleSheet>`,
      'xl/sharedStrings.xml': `<sst>
        <si><t>Encabezado con estilo de celda</t></si>
        <si><r><t>Planta </t></r><r><rPr><i/></rPr><t>(Espeletia)</t></r></si>
        <si><r><rPr><b/></rPr><t>Uso ritual.</t></r></si>
      </sst>`,
      'xl/worksheets/sheet1.xml': `<worksheet>
        <sheetData>
          <row r="1"><c r="A1" s="1" t="s"><v>0</v></c></row>
          <row r="2"><c r="A2" t="inlineStr"><is><t>Muin</t></is></c><c r="C2" t="s"><v>1</v></c></row>
          <row r="3"><c r="C3" t="s"><v>2</v></c></row>
        </sheetData>
        <mergeCells count="1"><mergeCell ref="A2:A3"/></mergeCells>
      </worksheet>`,
    });

    const hojas = parsearHojasDesdeZip(leerEntradasZip(zip));
    expect(hojas[0]?.filas).toHaveLength(2);
    // Estilo de celda s="1" sin runs inline no genera columnasFormateadas
    expect(hojas[0]?.filas[0]?.columnasFormateadas).toBeUndefined();
    // Fusión vertical combina columnasFormateadas de ancla + continuación
    expect(hojas[0]?.filas[1]?.columnas['C']).toBe('Planta (Espeletia)\nUso ritual.');
    expect(hojas[0]?.filas[1]?.columnasFormateadas?.['C']).toBe(
      'Planta (_Espeletia_)\n**Uso ritual**.',
    );
  });
});

describe('ooxmlWorkbookReader — guardas anti-ZIP bomb y parser ZIP endurecido (Spec 023 R-004)', () => {
  it('mantiene minBytesForRatioCheck por defecto en 1 MiB para evitar falsos positivos en XML pequeños repetitivos', () => {
    expect(LIMITES_ZIP_DEFECTO.minBytesForRatioCheck).toBe(1024 * 1024);
    expect(LIMITES_ZIP_DEFECTO.maxCompressionRatio).toBe(100);
    expect(LIMITES_ZIP_DEFECTO.maxEntryUncompressedBytes).toBe(25 * 1024 * 1024);
    expect(LIMITES_ZIP_DEFECTO.maxTotalUncompressedBytes).toBe(64 * 1024 * 1024);

    // 40 KiB muy compresibles (< 1 MiB) pasan sin disparar falso positivo de ratio
    const payloadPequeno = `<xml>${'A'.repeat(40_000)}</xml>`;
    const zip = construirZipPrueba({ 'xl/sharedStrings.xml': payloadPequeno });
    const entradas = leerEntradasZip(zip);
    expect(entradas.get('xl/sharedStrings.xml')).toBe(payloadPequeno);
  });

  it('rechaza entradas que superan maxEntryUncompressedBytes (declarado o inflado real spoofed)', () => {
    const payload = `<sst>${'X'.repeat(2048)}</sst>`;
    const zip = construirZipPrueba({ 'xl/sharedStrings.xml': payload });

    // Caso 1: tamaño declarado excede el límite configurado
    expect(() => leerEntradasZip(zip, { maxEntryUncompressedBytes: 512 })).toThrow(
      /excede tamaño máximo por entrada/i,
    );

    // Caso 2: atacante altera tamDescomprimidoDeclarado en directorio central (spoof a 10 bytes)
    const zipSpoof = Buffer.from(zip);
    const cdOffset = zipSpoof.readUInt32LE(zipSpoof.length - 6);
    zipSpoof.writeUInt32LE(10, cdOffset + 24);
    expect(() => leerEntradasZip(zipSpoof, { maxEntryUncompressedBytes: 512 })).toThrow(
      /ZIP bomb o flujo Deflate inválido/i,
    );
  });

  it('rechaza paquetes cuya suma descomprimida excede maxTotalUncompressedBytes', () => {
    const zip = construirZipPrueba({
      'xl/a.xml': `<a/>${'B'.repeat(400)}`,
      'xl/b.xml': `<b/>${'C'.repeat(400)}`,
    });
    expect(() => leerEntradasZip(zip, { maxTotalUncompressedBytes: 600 })).toThrow(
      /tamaño total descomprimido excedido/i,
    );
  });

  it('rechaza entradas >= minBytesForRatioCheck cuyo ratio de compresión supera maxCompressionRatio', () => {
    const zip = construirZipPrueba({
      'xl/bomb.xml': 'Z'.repeat(8192),
    });
    expect(() =>
      leerEntradasZip(zip, {
        minBytesForRatioCheck: 1024,
        maxCompressionRatio: 20,
      }),
    ).toThrow(/ratio de compresión/i);
  });

  it('rechaza exceso de maxTotalEntries y maxXmlEntries', () => {
    const zip = construirZipPrueba({
      'xl/1.xml': '<a/>',
      'xl/2.xml': '<b/>',
      'xl/3.xml': '<c/>',
    });
    expect(() => leerEntradasZip(zip, { maxTotalEntries: 2 })).toThrow(
      /límite máximo de entradas/i,
    );
    expect(() => leerEntradasZip(zip, { maxXmlEntries: 2 })).toThrow(
      /límite de entradas XML\/RELS/i,
    );
  });

  it('bloquea path traversal en rutas XML/RELS mientras ignora binarios no XML como vbaProject.bin', () => {
    const zipTraversal = construirZipPrueba({
      '../evil.xml': '<evil/>',
    });
    expect(() => leerEntradasZip(zipTraversal)).toThrow(/Entrada ZIP insegura/i);

    const zipBackslash = construirZipPrueba({
      'xl\\evil.xml': '<evil/>',
    });
    expect(() => leerEntradasZip(zipBackslash)).toThrow(/Entrada ZIP insegura/i);

    const zipConVba = construirZipPrueba({
      'xl/vbaProject.bin': 'A'.repeat(10_000),
      'xl/ok.xml': '<ok/>',
    });
    const entradas = leerEntradasZip(zipConVba, { maxEntryUncompressedBytes: 1024 });
    expect(entradas.has('xl/vbaProject.bin')).toBe(false);
    expect(entradas.get('xl/ok.xml')).toBe('<ok/>');
  });

  it('rechaza método de compresión no soportado y cabecera local corrupta', () => {
    const zipBase = construirZipPrueba({ 'xl/ok.xml': '<ok/>' });
    const cdOffset = zipBase.readUInt32LE(zipBase.length - 6);

    const zipMetodoInvalido = Buffer.from(zipBase);
    zipMetodoInvalido.writeUInt16LE(99, cdOffset + 10);
    expect(() => leerEntradasZip(zipMetodoInvalido)).toThrow(
      /Método de compresión ZIP no soportado/i,
    );

    const zipFirmaLocalInvalida = Buffer.from(zipBase);
    zipFirmaLocalInvalida.writeUInt32LE(0xdeadbeef, 0);
    expect(() => leerEntradasZip(zipFirmaLocalInvalida)).toThrow(
      /Firma de cabecera local ZIP inválida/i,
    );

    const zipOffsetFuera = Buffer.from(zipBase);
    zipOffsetFuera.writeUInt32LE(zipOffsetFuera.length + 50, cdOffset + 42);
    expect(() => leerEntradasZip(zipOffsetFuera)).toThrow(/Cabecera local ZIP fuera de límites/i);
  });
});
