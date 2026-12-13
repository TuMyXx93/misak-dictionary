import { describe, expect, it } from 'vitest';
import {
  extraerLexicoDeHojas,
  parsearContenidoEspanol,
  parsearFormasNamtrik,
  resolverModoCientificoPorNodo,
} from './lexiconParser.js';
import { lexicoSchema } from './lexiconSchema.js';

describe('lexiconParser — modelo Sentido + Formas (Spec 005 y Spec 019)', () => {
  it('desglosa un sentido con múltiples formas, variantes normalizadas (V. 1 / V. 2) y neologismo', () => {
    const { formas } = parsearFormasNamtrik(
      'Miirap (v., neol., V.1) Kasrak kɵtrɵisrik (v., neol., V.2)',
    );

    expect(formas).toHaveLength(2);
    expect(formas[0]).toEqual({
      orden: 1,
      lema: 'Miirap',
      categoriaGramatical: 'v.',
      variante: 'V. 1',
      esNeologismo: true,
      rasgosGramaticales: [],
      etiquetaOriginal: 'v., neol., V.1',
    });
    expect(formas[1]).toEqual({
      orden: 2,
      lema: 'Kasrak kɵtrɵisrik',
      categoriaGramatical: 'v.',
      variante: 'V. 2',
      esNeologismo: true,
      rasgosGramaticales: [],
      etiquetaOriginal: 'v., neol., V.2',
    });
  });

  it('normaliza ortografía namtrik (o → ɵ y cirílico U+04E9 → ɵ) y detecta homónimos numerados (R-002)', () => {
    const { formas, cambiosOrtograficos } = parsearFormasNamtrik('Sruutra 1 (s.) Sruutra 2 (s.)');
    expect(formas[0]?.lema).toBe('Sruutra');
    expect(formas[0]?.acepcionHomonima).toBe(1);
    expect(formas[1]?.acepcionHomonima).toBe(2);

    const conVocalO = parsearFormasNamtrik(
      'Poiorop (v., V.1) Poiutsap (v., V.2) Poiisik (v., V.3)',
    );
    expect(conVocalO.formas.map((f) => f.lema)).toEqual(['Pɵiɵrɵp', 'Pɵiutsap', 'Pɵiisik']);
    expect(conVocalO.formas.map((f) => f.variante)).toEqual(['V. 1', 'V. 2', 'V. 3']);
    expect(conVocalO.cambiosOrtograficos + cambiosOrtograficos).toBeGreaterThan(0);

    // 4 KAU USHAMERA!A56 con ө cirílica U+04E9
    const cirilico = parsearFormasNamtrik('Anak map ts\u04e9nai (s.)');
    expect(cirilico.formas[0]?.lema).toBe('Anak map tsɵnai');
    expect(cirilico.formas[0]?.lema.includes('\u04e9')).toBe(false);
    expect(cirilico.cambiosOrtograficos).toBe(1);
  });

  it('sanea los 4 paréntesis desbalanceados y la etiqueta sin paréntesis de 6 NAMUI!A50 (R-002)', () => {
    // 1 YA!A536
    const a536 = parsearFormasNamtrik('Pacheetap (v., V.1) Pachaɵrɵp (v., V.2');
    expect(a536.formas).toHaveLength(2);
    expect(a536.formas[1]?.lema).toBe('Pachaɵrɵp');
    expect(a536.formas[1]?.categoriaGramatical).toBe('v.');
    expect(a536.formas[1]?.variante).toBe('V. 2');

    // 1 YA!A666
    const a666 = parsearFormasNamtrik('Pishimpachik (s., V.1 Kɵtrakshinap (s., V.2)');
    expect(a666.formas).toHaveLength(2);
    expect(a666.formas[0]?.lema).toBe('Pishimpachik');
    expect(a666.formas[0]?.variante).toBe('V. 1');
    expect(a666.formas[1]?.lema).toBe('Kɵtrakshinap');
    expect(a666.formas[1]?.variante).toBe('V. 2');

    // SALUDOS!A31
    const saludos31 = parsearFormasNamtrik('Chikɵmɵ ka kualmaku? (loc.interj.), sing.)');
    expect(saludos31.formas[0]?.lema).toBe('Chikɵmɵ ka kualmaku?');
    expect(saludos31.formas[0]?.categoriaGramatical).toBe('loc. interj.');
    expect(saludos31.formas[0]?.rasgosGramaticales).toEqual(['sing.']);

    // 4 KAU USHAMERA!A50
    const kau50 = parsearFormasNamtrik('Yem wasrɵ (s., V.1) Kuskunku (s., plaqui., V.2))');
    expect(kau50.formas).toHaveLength(2);
    expect(kau50.formas[1]?.rasgosGramaticales).toEqual(['plaqui.']);
    expect(kau50.formas[1]?.variante).toBe('V. 2');

    // 6 NAMUI NUPIRƟ!A50
    const namui50 = parsearFormasNamtrik('Lektɵpantrik s.');
    expect(namui50.formas[0]?.lema).toBe('Lektɵpantrik');
    expect(namui50.formas[0]?.categoriaGramatical).toBe('s.');
  });

  it('preserva plaq./plaqui./plan. sin colapsar a plac., evita recorte de s final y normaliza variantes tipográficas (R-003)', () => {
    const atuall = parsearFormasNamtrik('Atuall (s., plaq.)');
    expect(atuall.formas[0]?.categoriaGramatical).toBe('s.');
    expect(atuall.formas[0]?.rasgosGramaticales).toEqual(['plaq.']);

    const plan = parsearFormasNamtrik('Paltɵ (s., plan.)');
    expect(plan.formas[0]?.rasgosGramaticales).toEqual(['plan.']);

    const sinPuntos = parsearFormasNamtrik('Lema (s, plaq) Otra (v, gast, V2)');
    expect(sinPuntos.formas[0]?.categoriaGramatical).toBe('s.');
    expect(sinPuntos.formas[0]?.rasgosGramaticales).toEqual(['plaq.']);
    expect(sinPuntos.formas[1]?.categoriaGramatical).toBe('v., gast.');
    expect(sinPuntos.formas[1]?.variante).toBe('V. 2');

    const ns = parsearFormasNamtrik('Putir kau (ns.)');
    expect(ns.formas[0]?.categoriaGramatical).toBe('sn.');
    expect(ns.formas[0]?.etiquetaOriginal).toBe('ns.');

    const simb = parsearFormasNamtrik('Pishimisak (s., simb.)');
    expect(simb.formas[0]?.categoriaGramatical).toBe('s., símb.');

    const adjCal = parsearFormasNamtrik('Tap (adj.cal.)');
    expect(adjCal.formas[0]?.categoriaGramatical).toBe('cal.');

    const vpos = parsearFormasNamtrik('Israp (v.posic.pl.)');
    expect(vpos.formas[0]?.categoriaGramatical).toBe('v. pos.');
    expect(vpos.formas[0]?.rasgosGramaticales).toEqual(['pl.']);

    const pegados = parsearFormasNamtrik('A (s.V.1) B (sn.V.2) C (Adj., Var.1) D (v., edu.)');
    expect(pegados.formas[0]?.categoriaGramatical).toBe('s.');
    expect(pegados.formas[0]?.variante).toBe('V. 1');
    expect(pegados.formas[1]?.categoriaGramatical).toBe('sn.');
    expect(pegados.formas[1]?.variante).toBe('V. 2');
    expect(pegados.formas[2]?.categoriaGramatical).toBe('adj.');
    expect(pegados.formas[2]?.variante).toBe('V. 1');
    expect(pegados.formas[3]?.categoriaGramatical).toBe('v., educ.');
  });

  it('excluye mamíf. (0015) y carácter (1 YA!A575) preservando etiquetaOriginal y admite las 5 nuevas abreviaturas verificadas (R-003)', () => {
    const waara = parsearFormasNamtrik('Waara (s., mamíf.)');
    expect(waara.formas[0]?.categoriaGramatical).toBe('s.');
    expect(waara.formas[0]?.rasgosGramaticales).toEqual([]);
    expect(waara.formas[0]?.etiquetaOriginal).toBe('s., mamíf.');

    const kontso = parsearFormasNamtrik('Kɵntsɵ (s., carácter)');
    expect(kontso.formas[0]?.categoriaGramatical).toBe('s.');
    expect(kontso.formas[0]?.rasgosGramaticales).toEqual([]);
    expect(kontso.formas[0]?.etiquetaOriginal).toBe('s., carácter');

    expect(parsearFormasNamtrik('A (loc. adv.)').formas[0]?.categoriaGramatical).toBe('loc. adv.');
    expect(parsearFormasNamtrik('B (s., entom.)').formas[0]?.rasgosGramaticales).toEqual([
      'entom.',
    ]);
    expect(parsearFormasNamtrik('C (s., polit.)').formas[0]?.categoriaGramatical).toBe(
      's., polit.',
    );
    expect(parsearFormasNamtrik('D (s., gén.)').formas[0]?.categoriaGramatical).toBe('s., gén.');
    expect(parsearFormasNamtrik('Sruk kalus (s.c.)').formas[0]?.categoriaGramatical).toBe('s.c.');
  });

  it('separa nombres científicos con autoridades, paréntesis anidados y rangos únicos en modo biológico (R-004)', () => {
    expect(
      parsearContenidoEspanol('Zumbador ventriblanco (Chaetocercus mulsant).', 'biologico'),
    ).toEqual({
      espanolGlosa: 'Zumbador ventriblanco',
      nombreCientifico: 'Chaetocercus mulsant',
    });

    expect(
      parsearContenidoEspanol(
        'Uva cimarrona (Vitis tiliifolia Humb. & Bonpl. ex Schult.)',
        'biologico',
      ),
    ).toEqual({
      espanolGlosa: 'Uva cimarrona',
      nombreCientifico: 'Vitis tiliifolia Humb. & Bonpl. ex Schult.',
    });

    expect(
      parsearContenidoEspanol('Ajicillo (Persicaria punctata (Elliott) Small)', 'biologico'),
    ).toEqual({
      espanolGlosa: 'Ajicillo',
      nombreCientifico: 'Persicaria punctata (Elliott) Small',
    });

    expect(
      parsearContenidoEspanol('Coralito (Nertera granadensis (Mutis ex L.f.) Druce)', 'biologico'),
    ).toEqual({
      espanolGlosa: 'Coralito',
      nombreCientifico: 'Nertera granadensis (Mutis ex L.f.) Druce',
    });

    expect(parsearContenidoEspanol('Helecho (Filicopsida)', 'biologico')).toEqual({
      espanolGlosa: 'Helecho',
      nombreCientifico: 'Filicopsida',
    });

    expect(
      parsearContenidoEspanol(
        'Helecho arbóreo de páramo (Cyatheales): Madera de calidad empleada en pilares.',
        'biologico',
      ),
    ).toEqual({
      espanolGlosa: 'Helecho arbóreo de páramo',
      espanolExplicacion: 'Madera de calidad empleada en pilares.',
      nombreCientifico: 'Cyatheales',
    });

    expect(
      parsearContenidoEspanol(
        'Salvia: (Euphorbia peplus) es un género de plantas aromáticas.',
        'biologico',
      ),
    ).toEqual({
      espanolGlosa: 'Salvia',
      espanolExplicacion: 'es un género de plantas aromáticas.',
      nombreCientifico: 'Euphorbia peplus',
    });

    expect(parsearContenidoEspanol('Moscas parásitas ( Leschenaultia sp)', 'biologico')).toEqual({
      espanolGlosa: 'Moscas parásitas',
      nombreCientifico: 'Leschenaultia sp',
    });

    expect(parsearContenidoEspanol('Cebolla larga (Allium fistulosum L.)', 'biologico')).toEqual({
      espanolGlosa: 'Cebolla larga',
      nombreCientifico: 'Allium fistulosum L.',
    });

    expect(parsearContenidoEspanol('Cerdo (Sus scrofa domesticus)', 'biologico')).toEqual({
      espanolGlosa: 'Cerdo',
      nombreCientifico: 'Sus scrofa domesticus',
    });

    expect(parsearContenidoEspanol('Pavo (Meleagris gallopavo f. domestica)', 'biologico')).toEqual(
      {
        espanolGlosa: 'Pavo',
        nombreCientifico: 'Meleagris gallopavo f. domestica',
      },
    );

    // No debe extraer "Identificación taxonómica pendiente" ni prosa en español como nombre científico
    const pendiente = parsearContenidoEspanol(
      'Ciruelo (Identificación taxonómica pendiente)',
      'biologico',
    );
    expect(pendiente.nombreCientifico).toBeUndefined();

    const ecdisis = parsearContenidoEspanol(
      'Ecdisis: proceso mediante el cual las serpientes (venenosas o no) cambian de piel.',
      'biologico',
    );
    expect(ecdisis.nombreCientifico).toBeUndefined();
  });

  it('extrae nombres científicos contextuales sin alterar prosa en C6/C1.S3.M5/C1.S5 y bloquea falsos positivos en no biológicos (R-004)', () => {
    expect(resolverModoCientificoPorNodo('C5')).toBe('biologico');
    expect(resolverModoCientificoPorNodo('C4.S1')).toBe('biologico');
    expect(resolverModoCientificoPorNodo('C2.S4')).toBe('biologico');
    expect(resolverModoCientificoPorNodo('C6.S2')).toBe('contextual');
    expect(resolverModoCientificoPorNodo('C6.S8')).toBe('contextual');
    expect(resolverModoCientificoPorNodo('C1.S3.M5')).toBe('contextual');
    expect(resolverModoCientificoPorNodo('C1.S5')).toBe('contextual');
    expect(resolverModoCientificoPorNodo('C1.S1.M19.1')).toBe('ninguno');
    expect(resolverModoCientificoPorNodo('C6')).toBe('ninguno');

    // 6 NAMUI!R61 Piiksruk
    const piiksruk = parsearContenidoEspanol(
      'Piedra caliza: activa la coca (Erythroxylum coca) y se calienta con motilón (Hieronyma colombiana).',
      'contextual',
    );
    expect(piiksruk.nombreCientifico).toBe('Erythroxylum coca; Hieronyma colombiana');
    expect(piiksruk.espanolExplicacion).toContain('(Erythroxylum coca)');
    expect(piiksruk.espanolExplicacion).toContain('(Hieronyma colombiana)');

    // C1.S1.M19.1.E025 Sɵlɵnnɵp — modo 'ninguno', sin falso positivo
    const solonnop = parsearContenidoEspanol('Sonar (Limpiar los mocos)', 'ninguno');
    expect(solonnop.espanolGlosa).toBe('Sonar (Limpiar los mocos)');
    expect(solonnop.nombreCientifico).toBeUndefined();
  });

  it('procesa hojas completas C1..C6 y SALUDOS: colapsa duplicados, marca taxones pendientes y valida con Zod', () => {
    const { lexico } = extraerLexicoDeHojas(
      [
        {
          nombre: '1 YA',
          filas: [
            { numeroFila: 1, columnas: { A: 'Campo semántico 1 Ya' } },
            { numeroFila: 2, columnas: { A: 'Subcampo semántico 1' } },
            { numeroFila: 3, columnas: { A: 'Microcampo semántico 19' } },
            { numeroFila: 4, columnas: { A: '1. Salud' } },
            {
              numeroFila: 5,
              columnas: { A: 'Sɵlɵnnɵp (v.)', C: 'Sonar (Limpiar los mocos)' },
            },
          ],
        },
        {
          nombre: '3 TRATUL',
          filas: [
            { numeroFila: 1, columnas: { A: 'Campo semántico 3 Tratul (La huerta lejana)' } },
            {
              numeroFila: 2,
              columnas: {
                A: 'Ya pulu mamik lamɵtɵ ellmarmɵ, trausrɵmpe nɵtrɵ ellkuaik.',
                C: 'Espacio de trabajo ubicado a una distancia lejana de la vivienda.',
              },
            },
            {
              numeroFila: 4,
              columnas: {
                A: 'Wela (s.)',
                B: 'Tsin kusrup pirɵ kemalsrɵp tanikwan.',
                C: 'Túmulos agrícolas: eras de cultivo construidas con forma trapezoidal.',
              },
              resaltadoAmarillo: true,
            },
          ],
        },
        {
          nombre: '4 KAU USHAMERA',
          filas: [
            { numeroFila: 1, columnas: { A: 'Campo semántico 4 Kau ushamera' } },
            { numeroFila: 3, columnas: { A: 'Subcampo semántico 1 Illimera (las aves)' } },
            {
              numeroFila: 14,
              columnas: {
                A: 'Srutrap tsatsɵ (sn.)',
                B: 'Mekulap tsatsɵ, tsipyu.',
                C: 'Cometa verdiazul (Aglaiocercus kingii).',
              },
            },
            {
              numeroFila: 15,
              columnas: {
                A: 'Srutrap tsatsɵ (sn.)',
                B: 'Mekulap tsatsɵ, tsipyu.',
                C: 'Cometa verdiazul (Aglaiocercus kingii).',
              },
            },
          ],
        },
        {
          nombre: '5 TUSRMERA',
          filas: [
            { numeroFila: 1, columnas: { A: 'Campo semántico 5: Tusrmera (Las plantas)' } },
            {
              numeroFila: 2,
              columnas: { A: 'NAMTRIKMAI WAM (Palabra en namtrik)', B: 'B', C: 'C' },
            },
            {
              numeroFila: 3,
              columnas: {
                A: 'Mitsɵ (s.)',
                B: 'Wampikwan misrɵpik.',
                C: 'Ciruelo (Identificación taxonómica pendiente)',
              },
            },
            {
              numeroFila: 5,
              columnas: {
                A: 'Muin tusr (sn.)',
                B: 'Tarɵyu misrɵp tusr.',
                C: 'Frailejón (Espeletia)',
              },
            },
          ],
        },
        {
          nombre: '6 NAMUI NUPIRƟ',
          filas: [
            {
              numeroFila: 1,
              columnas: { A: 'Campo semántico 6: Namui nu pirɵ (Nuestro territorio)' },
            },
            { numeroFila: 55, columnas: { A: 'Subcampo semántico 2 Rocas y minerales' } },
            {
              numeroFila: 61,
              columnas: {
                A: 'Piiksruk (s.)',
                B: 'Kusrep Misakmera masɵ tsachip.',
                C: 'Piedra caliza: activa la coca (Erythroxylum coca) con leña de motilón (Hieronyma colombiana).',
              },
            },
            { numeroFila: 73, columnas: { A: 'Subcampo semántico 4 Pimera (las aguas)' } },
            {
              numeroFila: 74,
              columnas: {
                A: 'La dualidad masculina y femenina es un principio central de la cosmovisión Misak y se manifiesta en las aguas.',
              },
            },
          ],
        },
        {
          nombre: 'SALUDOS',
          filas: [
            {
              numeroFila: 1,
              columnas: { A: 'Microcampo semántico 21: Kuel Kuel Wamap Amɵnamelɵ' },
            },
            {
              numeroFila: 2,
              columnas: {
                A: 'Misak pirau, misak lincha wareiknukpe wamap amɵnamikwan.',
                D: 'En la lengua namtrik, los saludos difieren significativamente.',
              },
            },
            {
              numeroFila: 8,
              columnas: {
                A: 'Munásrɵ? (interj.)',
                B: 'Nepua isua asikmɵ yapsrɵ kutre atrupen wamik wam.',
                C: '¿Desde qué infinito vienes? expresión de saludo utilizada tradicionalmente.',
                D: 'Yúsrɵ',
                E: 'Lɵtik wam.',
                F: 'Llegué, aquí estoy: expresión de respuesta utilizada como réplica.',
              },
            },
          ],
        },
      ],
      { documento: 'Diccionario-25_11_2026.xlsm' },
    );

    const validado = lexicoSchema.parse(lexico);
    expect(validado.fuente.documento).toBe('Diccionario-25_11_2026.xlsm');
    expect(validado.fuente.duplicadosColapsados).toBe(1);
    expect(validado.descripcionesNodos).toHaveLength(3); // C3, C6.S4 (nota R74), C1.S1.M21

    const solonnop = validado.sentidos.find((s) => s.nodoCodigo === 'C1.S1.M19.1');
    expect(solonnop?.nombreCientifico).toBeUndefined();

    const mitso = validado.sentidos.find(
      (s) => s.nodoCodigo === 'C5' && s.formas[0]?.lema === 'Mitsɵ',
    );
    expect(mitso?.observacionEditorial).toBe('identificacion_taxonomica_pendiente');
    expect(mitso?.nombreCientifico).toBeUndefined();

    const frailejon = validado.sentidos.find(
      (s) => s.nodoCodigo === 'C5' && s.formas[0]?.lema === 'Muin tusr',
    );
    expect(frailejon?.nombreCientifico).toBe('Espeletia');

    const piiksruk = validado.sentidos.find((s) => s.nodoCodigo === 'C6.S2');
    expect(piiksruk?.nombreCientifico).toBe('Erythroxylum coca; Hieronyma colombiana');
    expect(piiksruk?.espanolExplicacion).toContain('(Erythroxylum coca)');

    const notaC6S4 = validado.descripcionesNodos.find((d) => d.nodoCodigo === 'C6.S4');
    expect(notaC6S4?.espanolDescripcion).toContain('dualidad masculina y femenina');
  });

  it('preserva marcado inline desde columnasFormateadas en campos descriptivos y limpia nombreCientifico y negrita en glosa (Spec 022)', () => {
    const parsedBio = parsearContenidoEspanol(
      '**Papa criolla** (_Solanum phureja_): alimento **ancestral** del _páramo_.',
      'biologico',
    );
    expect(parsedBio.nombreCientifico).toBe('Solanum phureja');
    expect(parsedBio.espanolGlosa).toBe('Papa criolla');
    expect(parsedBio.espanolExplicacion).toBe('alimento **ancestral** del _páramo_.');

    const parsedItalGlosa = parsearContenidoEspanol(
      '_Papa **andina**_ (Solanum tuberosum)',
      'biologico',
    );
    expect(parsedItalGlosa.espanolGlosa).toBe('_Papa andina_');
    expect(parsedItalGlosa.nombreCientifico).toBe('Solanum tuberosum');

    const { lexico } = extraerLexicoDeHojas([
      {
        nombre: '7 CULTURA',
        filas: [
          { numeroFila: 1, columnas: { A: 'Campo semántico 7 Cultura' } },
          {
            numeroFila: 2,
            columnas: {
              A: 'Párrafo largo descriptivo en Namtrik sobre las prácticas comunitarias.',
              C: 'Descripción en español con énfasis cultural.',
            },
            columnasFormateadas: {
              A: 'Párrafo largo descriptivo en **Namtrik** sobre las _prácticas_ comunitarias.',
              C: 'Descripción en español con **énfasis** cultural.',
            },
          },
          {
            numeroFila: 3,
            columnas: {
              A: 'Kɵmpɵp (s.)',
              B: 'Kɵmpɵp wan yau.',
              C: 'Árbol sagrado: uso **ceremonial**.',
            },
            columnasFormateadas: {
              A: '**Kɵmpɵp** (s.)',
              B: '**Kɵmpɵp** wan _yau_.',
              C: '**Árbol** sagrado: uso **ceremonial**.',
            },
          },
        ],
      },
      {
        nombre: '5 PLANTAS PRUEBA',
        filas: [
          { numeroFila: 1, columnas: { A: 'Campo semántico 5 Plantas' } },
          {
            numeroFila: 2,
            columnas: {
              A: 'Muin tusr (s.)',
              B: 'Muin tusr wan yau.',
              C: 'Frailejón (Espeletia grandiflora): planta medicinal y ritual.',
            },
            columnasFormateadas: {
              A: '**Muin tusr** (s.)',
              B: '**Muin tusr** wan _yau_.',
              C: '**Frailejón** (_Espeletia grandiflora_): planta **medicinal** y _ritual_.',
            },
          },
        ],
      },
      {
        nombre: 'SALUDOS',
        filas: [
          { numeroFila: 1, columnas: { A: 'Microcampo semántico 21: Saludos' } },
          {
            numeroFila: 8,
            columnas: {
              A: 'Munásrɵ? (interj.)',
              B: 'Pregunta ritual.',
              C: '¿Cómo estás?: saludo **de entrada**.',
              D: 'Yúsrɵ',
              E: 'Respuesta formal.',
              F: 'Bien, _gracias_.',
            },
            columnasFormateadas: {
              A: '**Munásrɵ?** (interj.)',
              B: 'Pregunta _ritual_.',
              C: '¿Cómo **estás**?: saludo **de entrada**.',
              D: '**Yúsrɵ**',
              E: 'Respuesta **formal**.',
              F: '**Bien**, _gracias_.',
            },
          },
        ],
      },
    ]);

    expect(lexico.descripcionesNodos[0]?.namtrikDescripcion).toContain('**Namtrik**');
    expect(lexico.descripcionesNodos[0]?.espanolDescripcion).toContain('**énfasis**');

    const sentidoC7 = lexico.sentidos.find((s) => s.nodoCodigo === 'C7');
    expect(sentidoC7?.formas[0]?.lema).toBe('Kɵmpɵp');
    expect(sentidoC7?.namtrikContexto).toBe('**Kɵmpɵp** wan _yau_.');
    expect(sentidoC7?.espanolGlosa).toBe('Árbol sagrado');
    expect(sentidoC7?.espanolExplicacion).toBe('uso **ceremonial**.');

    const sentidoC5 = lexico.sentidos.find((s) => s.nodoCodigo === 'C5');
    expect(sentidoC5?.formas[0]?.lema).toBe('Muin tusr');
    expect(sentidoC5?.espanolGlosa).toBe('Frailejón');
    expect(sentidoC5?.nombreCientifico).toBe('Espeletia grandiflora');
    expect(sentidoC5?.espanolExplicacion).toBe('planta **medicinal** y _ritual_.');

    const saludo = lexico.sentidos.find((s) => s.tipo === 'dialogico');
    expect(saludo?.formas[0]?.lema).toBe('Munásrɵ?');
    expect(saludo?.espanolGlosa).toBe('¿Cómo estás?');
    expect(saludo?.dialogo?.respuestaNamtrik).toBe('Yúsrɵ');
    expect(saludo?.dialogo?.respuestaNamtrikContexto).toBe('Respuesta **fɵrmal**.');
    expect(saludo?.dialogo?.respuestaEspanolGlosa).toBe('Bien, _gracias_');
  });
});
