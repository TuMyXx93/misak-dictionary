/**
 * Parser determinista del corpus léxico Misak (Spec 005 y Spec 019 R-001..R-004).
 *
 * Funciones puras para:
 *  1. Desglosar la Columna A en 1..N FormasNamtrik (lema con ɵ normalizado NFC/UTS #39,
 *     homónimo, categoría canónica, variante V. 1..V. n, neologismo y rasgos morfosintácticos).
 *  2. Desglosar la Columna C en glosa principal, explicación cultural y nombre científico
 *     con separación gobernada por dominio biológico, modo contextual no destructivo en
 *     nodos culturales permitidos (C6/C1.S3.M5/C1.S5) y desactivación en no biológicos.
 *  3. Procesar las hojas del archivo .xlsm (C1..C6+ y SALUDOS) asociando cada sentido y
 *     descripción a su código de nodo taxonómico.
 */

import { normalizarNamtrik, stripInlineFormatting } from '../../shared/utils/namtrik.js';
import type {
  DescripcionNodoArchivo,
  DialogoSaludoArchivo,
  FormaNamtrikArchivo,
  LexicoArchivo,
  SentidoLexicoArchivo,
} from './lexiconSchema.js';

export type ModoCientifico = 'biologico' | 'contextual' | 'ninguno';

/**
 * Rasgos morfosintácticos/origen preservados sin colapsar préstamos
 * (`plac.`, `plaq.`, `plaqui.`, `plan.` permanecen diferenciados — Spec 019 R-003).
 */
const RASGOS_CONOCIDOS = new Set([
  'sing.',
  'pl.',
  'f.',
  'm.',
  'plac.',
  'plaq.',
  'plaqui.',
  'plan.',
  'Zool.',
  'entom.',
]);

const MAPA_RASGOS_EQUIVALENTES: Readonly<Record<string, string>> = {
  sing: 'sing.',
  'sing.': 'sing.',
  pl: 'pl.',
  'pl.': 'pl.',
  f: 'f.',
  'f.': 'f.',
  m: 'm.',
  'm.': 'm.',
  plac: 'plac.',
  'plac.': 'plac.',
  plaq: 'plaq.',
  'plaq.': 'plaq.',
  plaqui: 'plaqui.',
  'plaqui.': 'plaqui.',
  plan: 'plan.',
  'plan.': 'plan.',
  zool: 'Zool.',
  'zool.': 'Zool.',
  'Zool.': 'Zool.',
  entom: 'entom.',
  'entom.': 'entom.',
};

/**
 * Tokens que NO deben incorporarse a `categoriaGramatical` ni `rasgosGramaticales`
 * (se preservan íntegros en `etiquetaOriginal` — Spec 019 R-003 puntos 3 y 5).
 */
const TOKENS_EXCLUIDOS = new Set(['mamíf.', 'mamif.', 'mamíf', 'mamif', 'carácter', 'caracter']);

/**
 * Normalización de variantes tipográficas hacia el catálogo oficial (`0015` + 5 verificadas de `0019`).
 */
const MAPA_CATEGORIAS_CANONICAS: Readonly<Record<string, string>> = {
  s: 's.',
  's.': 's.',
  v: 'v.',
  'v.': 'v.',
  sn: 'sn.',
  'sn.': 'sn.',
  ns: 'sn.',
  'ns.': 'sn.',
  sv: 'sv.',
  'sv.': 'sv.',
  's.c': 's.c.',
  's.c.': 's.c.',
  adj: 'adj.',
  'adj.': 'adj.',
  'adj.cal': 'cal.',
  'adj.cal.': 'cal.',
  'adj. cal.': 'cal.',
  cal: 'cal.',
  'cal.': 'cal.',
  simb: 'símb.',
  'simb.': 'símb.',
  símb: 'símb.',
  'símb.': 'símb.',
  edu: 'educ.',
  'edu.': 'educ.',
  educ: 'educ.',
  'educ.': 'educ.',
  gast: 'gast.',
  'gast.': 'gast.',
  ren: 'ren.',
  'ren.': 'ren.',
  bot: 'bot.',
  'bot.': 'bot.',
  amb: 'amb.',
  'amb.': 'amb.',
  polit: 'polit.',
  'polit.': 'polit.',
  gén: 'gén.',
  'gén.': 'gén.',
  gen: 'gén.',
  'gen.': 'gén.',
  vb: 'VB.',
  'vb.': 'VB.',
  interj: 'interj.',
  'interj.': 'interj.',
  'loc.interj': 'loc. interj.',
  'loc.interj.': 'loc. interj.',
  'loc. interj.': 'loc. interj.',
  'loc.nom': 'loc. nom.',
  'loc.nom.': 'loc. nom.',
  'loc. nom.': 'loc. nom.',
  'loc.verb': 'loc. verb.',
  'loc.verb.': 'loc. verb.',
  'loc. verb.': 'loc. verb.',
  'loc.adv': 'loc. adv.',
  'loc.adv.': 'loc. adv.',
  'loc. adv.': 'loc. adv.',
  'loc.adv.l': 'loc. adv. l.',
  'loc.adv.l.': 'loc. adv. l.',
  'loc. adv. l.': 'loc. adv. l.',
  'loc. conjunt. temp.': 'loc. conjunt. temp.',
  'v.pos': 'v. pos.',
  'v.pos.': 'v. pos.',
  'v.posic': 'v. pos.',
  'v.posic.': 'v. pos.',
  'v. pos.': 'v. pos.',
  'v. posic.': 'v. pos.',
  'o.s.adv. tiem': 'O.S.Adv. Tiem.',
  'o.s.adv. tiem.': 'O.S.Adv. Tiem.',
  'o.e.a.': 'O.E.A.',
  'o. s. e. a. p. i.': 'O. S. E. A. P. I.',
  'orac. condic.': 'orac. condic.',
  'cuant. nom.': 'cuant. nom.',
  loc: 'loc.',
  'loc.': 'loc.',
};

const REGEX_TAXONOMIA_PENDIENTE =
  /(?:identificaci[oó]n|clasificaci[oó]n)\s+taxon[oó]mica\s+pendiente/i;

const REGEX_STOPWORDS_ESPANOL_TAXON =
  /\b(?:de|del|la|las|el|los|en|con|por|para|que|no|son|como|un|una|al|se|su|o|y|principales|secundarias|venenosas|pelos|limpiar|mocos|tradicional|planta|arbol|árbol|agua|tierra|frio|frío|caliente|negra|blanca|roja|amarilla|fertil|fértil|col|georgia|southern|swallowtail|caterpillar|música|musica|casa|persona)\b/i;

const STOPWORDS_GENERO_UNICO = new Set([
  'chilka',
  'planta',
  'árbol',
  'arbol',
  'ave',
  'aves',
  'pez',
  'larva',
  'flor',
  'fruto',
  'hoja',
  'raíz',
  'raiz',
  'semilla',
  'agua',
  'tierra',
  'fuego',
  'viento',
  'papa',
  'maíz',
  'maiz',
  'yuca',
  'mora',
  'coca',
  'ruda',
  'salvia',
  'sábila',
  'sabila',
  'repollo',
  'ciruelo',
  'roble',
  'helecho',
  'musgo',
  'pasto',
  'sauce',
  'sauco',
]);

interface EtiquetaParseada {
  categoriaGramatical?: string | undefined;
  variante?: string | undefined;
  esNeologismo: boolean;
  rasgosGramaticales: string[];
  etiquetaOriginal: string;
}

/**
 * Analiza el contenido entre paréntesis de una forma namtrik, p. ej.:
 * "adj., V.1", "v., neol., V.2", "loc. nom., m., plac., V.2", "sn.V.2", "v.posic.pl.",
 * "s., plaq.", "s., carácter", "s., mamíf.", "ns."
 */
function parsearEtiquetaParentesis(cruda: string): EtiquetaParseada {
  const etiquetaOriginal = cruda
    .trim()
    .replace(/^[()]+|[()]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  let trabajo = etiquetaOriginal;

  // 1) Detectar marca de neologismo (neol. / neol)
  let esNeologismo = false;
  trabajo = trabajo.replace(/\bneol\.?\b\s*,?/gi, () => {
    esNeologismo = true;
    return '';
  });

  // 2) Detectar variante (V.1, V.2, V.3, V2, Var.1, V. 1, s.V.1, sn.V.2)
  //    Preserva el punto final del token precedente (ej. "s.V.1" → "s.,")
  let variante: string | undefined;
  trabajo = trabajo.replace(
    /(^|[\s,.])(?:Var\.?|V\.?)\s*(\d+)\.?/gi,
    (_match, sep: string, num: string) => {
      variante = `V. ${num}`;
      return sep === '.' ? '.,' : ',';
    },
  );

  // 3) Separar sufijos pegados conocidos ("v.posic.pl.", "v.gast", "s.adj.", "s.m.sing.plac.")
  trabajo = trabajo
    .replace(/\b(v\.pos(?:ic)?\.)\s*(pl\.|sing\.)/gi, '$1, $2')
    .replace(/\b(v\.)(gast\.?)\b/gi, '$1, $2')
    .replace(/\b(s\.)(adj\.)/gi, '$1, $2')
    .replace(/\bs\.m\.sing\.plac\.?/gi, 's., m., sing., plac.');

  // 4) Dividir por coma (sin amputar letras `s` finales) y clasificar cada fragmento
  const fragmentos = trabajo
    .split(',')
    .map((f) =>
      f
        .replace(/^[\s,]+|[\s,]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((f) => f.length > 0 && f !== '.');

  const rasgosGramaticales: string[] = [];
  const partesCategoria: string[] = [];

  for (const frag of fragmentos) {
    const claveMinuscula = frag.toLowerCase();
    if (TOKENS_EXCLUIDOS.has(claveMinuscula)) {
      continue;
    }

    const rasgoNormalizado =
      MAPA_RASGOS_EQUIVALENTES[frag] ?? MAPA_RASGOS_EQUIVALENTES[claveMinuscula];
    if (rasgoNormalizado && RASGOS_CONOCIDOS.has(rasgoNormalizado)) {
      if (!rasgosGramaticales.includes(rasgoNormalizado)) {
        rasgosGramaticales.push(rasgoNormalizado);
      }
      continue;
    }

    const categoriaNormalizada = MAPA_CATEGORIAS_CANONICAS[claveMinuscula] ?? frag;
    if (!partesCategoria.includes(categoriaNormalizada)) {
      partesCategoria.push(categoriaNormalizada);
    }
  }

  const categoriaUnida = partesCategoria.join(', ').trim();
  const categoriaGramatical = categoriaUnida.length > 0 ? categoriaUnida : undefined;

  return {
    categoriaGramatical,
    variante,
    esNeologismo,
    rasgosGramaticales,
    etiquetaOriginal,
  };
}

/**
 * Sanea anomalías tipográficas conocidas de paréntesis en la Columna A del `.xlsm`
 * (`1 YA!A536`, `1 YA!A666`, `SALUDOS!A31`, `4 KAU USHAMERA!A50`, `6 NAMUI NUPIRƟ!A50`).
 */
function sanearCeldaFormasA(celdaA: string): string {
  let limpia = celdaA
    .replace(/\u00a0/g, ' ')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Paréntesis interno roto: "(loc.interj.), sing.)" → "(loc.interj., sing.)"
  limpia = limpia.replace(/\(loc\.interj\.\),\s*sing\.\)/gi, '(loc.interj., sing.)');

  // Paréntesis faltante antes de la siguiente forma (ej. "Pishimpachik (s., V.1 Kɵtrakshinap (s., V.2)")
  limpia = limpia.replace(
    /\(([^()]*?\b(?:Var\.?|V\.?)\s*\d+\.?)\s+(?=[A-ZƟÁÉÍÓÚÑ][^()]*\()/g,
    '($1) ',
  );

  // Colapsar paréntesis repetidos (ej. "Kuskunku (s., plaqui., V.2))")
  limpia = limpia.replace(/\)+/g, ')').replace(/\(+/g, '(').trim();

  // Cerrar paréntesis final sin cierre (ej. "Pacheetap (v., V.1) Pachaɵrɵp (v., V.2")
  if (limpia.lastIndexOf('(') > limpia.lastIndexOf(')')) {
    limpia = `${limpia})`;
  }

  // Etiqueta gramatical sin paréntesis al final de lema único (ej. "Lektɵpantrik s.")
  if (!limpia.includes('(') && !limpia.includes(')')) {
    const matchSinParen = /^(.+?)\s+(s\.)$/.exec(limpia);
    if (matchSinParen?.[1] && matchSinParen[2]) {
      limpia = `${matchSinParen[1].trim()} (${matchSinParen[2]})`;
    }
  }

  return limpia;
}

/**
 * Desglosa la celda de Columna A en 1..N FormasNamtrik ordenadas y normalizadas con ɵ (NFC + UTS #39).
 */
export function parsearFormasNamtrik(celdaA: string): {
  formas: FormaNamtrikArchivo[];
  cambiosOrtograficos: number;
} {
  const limpia = sanearCeldaFormasA(celdaA);
  const regexPar = /([^()]+?)\s*\(([^()]+)\)/g;
  const coincidencias = [...limpia.matchAll(regexPar)];

  let cambiosOrtograficos = 0;
  const formas: FormaNamtrikArchivo[] = [];

  if (coincidencias.length === 0) {
    const { valor, cambios } = normalizarNamtrik(limpia.replace(/\.$/, '').trim());
    cambiosOrtograficos += cambios;
    return {
      formas: [
        {
          orden: 1,
          lema: valor,
          esNeologismo: false,
          rasgosGramaticales: [],
        },
      ],
      cambiosOrtograficos,
    };
  }

  for (const [idx, match] of coincidencias.entries()) {
    const lemaCrudo = (match[1] ?? '').replace(/^[\s.,;]+|[\s.,;]+$/g, '').trim();
    const etiquetaCruda = match[2] ?? '';

    // Detectar homónimo numerado al final del lema (ej. "Sruutra 1", "Lallip 1.")
    let textoLema = lemaCrudo;
    let acepcionHomonima: number | undefined;
    const matchHomonimo = /^(.+?)\s+(\d+)$/.exec(lemaCrudo);
    if (matchHomonimo?.[1] && matchHomonimo[2]) {
      textoLema = matchHomonimo[1].trim();
      acepcionHomonima = Number(matchHomonimo[2]);
    }

    const { valor: lemaNormalizado, cambios } = normalizarNamtrik(textoLema);
    cambiosOrtograficos += cambios;

    const infoEtiqueta = parsearEtiquetaParentesis(etiquetaCruda);

    const forma: FormaNamtrikArchivo = {
      orden: idx + 1,
      lema: lemaNormalizado,
      esNeologismo: infoEtiqueta.esNeologismo,
      rasgosGramaticales: infoEtiqueta.rasgosGramaticales,
    };

    if (acepcionHomonima !== undefined) {
      forma.acepcionHomonima = acepcionHomonima;
    }
    if (infoEtiqueta.categoriaGramatical) {
      forma.categoriaGramatical = infoEtiqueta.categoriaGramatical;
    }
    if (infoEtiqueta.variante) {
      forma.variante = infoEtiqueta.variante;
    }
    if (infoEtiqueta.etiquetaOriginal) {
      forma.etiquetaOriginal = infoEtiqueta.etiquetaOriginal;
    }

    formas.push(forma);
  }

  return { formas, cambiosOrtograficos };
}

export interface ContenidoEspanolParseado {
  espanolGlosa: string;
  espanolExplicacion?: string | undefined;
  nombreCientifico?: string | undefined;
}

interface BloqueParentesis {
  start: number;
  end: number;
  inner: string;
}

/**
 * Encuentra bloques `(...)` de primer nivel soportando paréntesis anidados (autoridades botánicas).
 */
function extraerBloquesParentesisBalanceados(texto: string): BloqueParentesis[] {
  const bloques: BloqueParentesis[] = [];
  let profundidad = 0;
  let inicio = -1;

  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (ch === '(') {
      if (profundidad === 0) {
        inicio = i;
      }
      profundidad += 1;
    } else if (ch === ')' && profundidad > 0) {
      profundidad -= 1;
      if (profundidad === 0 && inicio !== -1) {
        bloques.push({
          start: inicio,
          end: i + 1,
          inner: texto.slice(inicio + 1, i),
        });
        inicio = -1;
      }
    }
  }

  return bloques;
}

function limpiarCandidatoCientifico(crudo: string): string {
  return crudo
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.$/, (m, offset: number, full: string) => {
      // Conservar punto de abreviaturas taxonómicas o de autoridad (sp., spp., L., Aubl., Poir., Schult., etc.)
      const previo = full.slice(0, offset);
      if (/(?:\bsp|\bspp|\bvar|\bf|\bL|\bl|[A-Z][a-z]{1,6})$/.test(previo)) {
        return m;
      }
      return '';
    })
    .trim();
}

function esTaxonBiologicoValido(crudo: string, estrictoContextual: boolean): boolean {
  const limpio = crudo
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (limpio.length < 3) {
    return false;
  }
  if (REGEX_TAXONOMIA_PENDIENTE.test(limpio)) {
    return false;
  }

  // Modo contextual no destructivo (C6, C1.S3.M5, C1.S5): exige binomial latino estricto
  if (estrictoContextual) {
    if (REGEX_STOPWORDS_ESPANOL_TAXON.test(limpio)) {
      return false;
    }
    return /^(?:[A-Z][a-z]+aceae\s+)?[A-Z][a-z]{2,}\s+[a-z]{3,}(?:\s+[a-z]{2,})?\.?$/.test(limpio);
  }

  // Modo biológico primario (C2.S3..S5, C4, C5)
  // 1) "familia Orchidaceae"
  if (/^familia\s+[A-Z][a-z]{3,}$/i.test(limpio)) {
    return true;
  }

  // 2) "Smilax spinosa, familia Smilacaceae" o "Strigidae; Bubo virginianus"
  if (
    /^[A-Z][a-z]{2,}\s+[a-z]{2,},\s*familia\s+[A-Z][a-z]{3,}$/i.test(limpio) ||
    /^[A-Z][a-z]{3,};\s*[A-Z][a-z]{2,}\s+[a-z]{2,}\.?$/.test(limpio)
  ) {
    return true;
  }

  if (REGEX_STOPWORDS_ESPANOL_TAXON.test(limpio)) {
    return false;
  }

  // 3) Binomial / trinomial / subespecie / variedad / autoridad botánica o zoológica
  //    Soporta autoridades anidadas `(Elliott) Small`, `(Mutis ex L.f.) Druce`,
  //    `Humb. & Bonpl. ex Schult.`, `var. everta`, `sp.`, `spp.`, epítetos con guion (`ensifera-ensifera`)
  //    y casos reales con minúscula inicial o tilde en `.xlsm` (`othoprocta curvirostris`, `Nasuella olivácea`).
  const regexBinomialAmpliado =
    /^(?:[A-Z][a-z]+(?:aceae|ptera|dae)\s+)?[A-Za-z][a-z]{2,}(?:-[a-z]{3,}|\s+(?:[A-Za-z][a-záéíóú]{2,}|sp\.?|spp\.?))(?:\s+(?:var\.\s*[A-Za-z][a-z]{2,}\.?|f\.\s*[a-z]{2,}|[a-z]{2,}|[A-Z][A-Za-záéíóú-]*\.?|l\.|benth|&|ex|\([^()]+\)))*\.?$/;
  if (regexBinomialAmpliado.test(limpio)) {
    return true;
  }

  // 4) Taxón de rango único (orden, clase, familia, división o género único en hojas biológicas)
  if (
    /^[A-ZÁÉÍÓÚ][a-záéíóú]+(?:aceae|idae|ales|opsida|phyta|ptera|poda|oidea|dae|tes|eae|áceas|pteros)\.?$/i.test(
      limpio,
    )
  ) {
    return true;
  }

  if (/^[A-Z][a-z]{2,}\.?$/.test(limpio)) {
    const base = limpio.replace(/\.$/, '').toLowerCase();
    return !STOPWORDS_GENERO_UNICO.has(base);
  }

  return false;
}

const REGEX_BOLD_EN_GLOSA = /\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*/g;

function limpiarNegritaEnGlosa(texto: string): string {
  if (!texto.includes('**')) {
    return texto;
  }
  return texto.replace(REGEX_BOLD_EN_GLOSA, '$1').trim();
}

/**
 * Desglosa la Columna C en glosa principal, explicación cultural y nombre científico opcional.
 * El segundo parámetro acepta `ModoCientifico` o `boolean` por compatibilidad retroactiva.
 */
export function parsearContenidoEspanol(
  celdaC: string,
  modoCientifico: ModoCientifico | boolean = 'biologico',
): ContenidoEspanolParseado {
  const modo: ModoCientifico =
    typeof modoCientifico === 'boolean'
      ? modoCientifico
        ? 'biologico'
        : 'ninguno'
      : modoCientifico;

  let texto = celdaC
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n?/g, '\n')
    .trim();
  let nombreCientifico: string | undefined;

  if (modo === 'contextual') {
    const bloques = extraerBloquesParentesisBalanceados(texto);
    const taxones: string[] = [];
    for (const bloque of bloques) {
      const candidato = stripInlineFormatting(bloque.inner);
      if (esTaxonBiologicoValido(candidato, true)) {
        const limpio = limpiarCandidatoCientifico(candidato);
        if (limpio && !taxones.includes(limpio)) {
          taxones.push(limpio);
        }
      }
    }
    if (taxones.length > 0) {
      nombreCientifico = taxones.join('; ');
    }
  } else if (modo === 'biologico') {
    const bloques = extraerBloquesParentesisBalanceados(texto);
    const bloqueValido = bloques.find((b) =>
      esTaxonBiologicoValido(stripInlineFormatting(b.inner), false),
    );

    if (bloqueValido) {
      const prefijo = texto.slice(0, bloqueValido.start);
      const sufijo = texto.slice(bloqueValido.end);
      const taxoLimpio = limpiarCandidatoCientifico(stripInlineFormatting(bloqueValido.inner));

      const prefijoPlano = stripInlineFormatting(prefijo);
      const sufijoPlano = stripInlineFormatting(sufijo);
      const esAlFinal = /^\.?\s*:?\s*$/.test(sufijoPlano);
      const prefijoSinSalto = !prefijo.includes('\n');
      const colonEnPrefijo = prefijoPlano.indexOf(':');
      const esJustoTrasGlosa =
        bloqueValido.start > 0 &&
        prefijoPlano.length <= 90 &&
        prefijoSinSalto &&
        (colonEnPrefijo === -1 || /^[^:]+:\s*$/.test(prefijoPlano));

      if (esAlFinal && esJustoTrasGlosa) {
        nombreCientifico = taxoLimpio;
        texto = prefijo.replace(/[:,.\s]+$/, '').trim();
      } else if (esJustoTrasGlosa) {
        const glosa = prefijo.replace(/[:,.\s]+$/, '').trim();
        const explicacion = sufijo.replace(/^[\s.:,]+/, '').trim();
        nombreCientifico = taxoLimpio;
        if (explicacion.length > 0) {
          return {
            espanolGlosa: limpiarNegritaEnGlosa(glosa),
            espanolExplicacion: explicacion,
            nombreCientifico,
          };
        }
        texto = glosa;
      } else {
        // Taxón embebido en prosa explicativa: extracción no destructiva
        nombreCientifico = taxoLimpio;
      }
    }
  }

  // 2) Caso de acepciones numeradas al inicio: "1. Glosa: definición... 2. Segunda acepción..."
  const matchAcepcionNumerada = /^1\.?\s+([^:\n]{2,80}):\s*([\s\S]+)$/.exec(texto);
  if (matchAcepcionNumerada?.[1] && matchAcepcionNumerada[2]) {
    return {
      espanolGlosa: limpiarNegritaEnGlosa(matchAcepcionNumerada[1].trim()),
      espanolExplicacion: texto,
      nombreCientifico,
    };
  }

  // 3) Caso estándar "Glosa principal: explicación extensa"
  const indiceDosPuntos = texto.indexOf(':');
  if (indiceDosPuntos > 0) {
    const posibleGlosa = texto.slice(0, indiceDosPuntos).trim();
    const posibleExplicacion = texto.slice(indiceDosPuntos + 1).trim();
    if (
      stripInlineFormatting(posibleGlosa).length <= 90 &&
      !posibleGlosa.includes('\n') &&
      posibleExplicacion.length > 0
    ) {
      return {
        espanolGlosa: limpiarNegritaEnGlosa(posibleGlosa),
        espanolExplicacion: posibleExplicacion,
        nombreCientifico,
      };
    }
  }

  // 4) Caso de múltiples líneas donde la primera línea es la glosa corta y las siguientes son nota
  if (texto.includes('\n')) {
    const lineas = texto
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const primera = lineas[0] ?? texto;
    if (
      lineas.length > 1 &&
      stripInlineFormatting(primera).length <= 90 &&
      !primera.startsWith('1')
    ) {
      return {
        espanolGlosa: limpiarNegritaEnGlosa(primera.replace(/\.$/, '').trim()),
        espanolExplicacion: lineas.slice(1).join('\n'),
        nombreCientifico,
      };
    }
  }

  // 5) Glosa directa sin dos puntos o texto único
  const glosaLimpia =
    stripInlineFormatting(texto).length <= 75 && !texto.includes('\n')
      ? texto.replace(/\.$/, '').trim()
      : texto;

  return {
    espanolGlosa: limpiarNegritaEnGlosa(glosaLimpia),
    nombreCientifico,
  };
}

/**
 * Determina el modo de extracción de `nombreCientifico` según el nodo taxonómico (Spec 019 R-004).
 *  - Dominios biológicos primarios (`C2.S3..C2.S5`, `C4*`, `C5*`) → `'biologico'`.
 *  - Nodos culturales verificados con citas botánicas (`C6.S2`, `C6.S8`, `C1.S3.M5`, `C1.S5`) → `'contextual'`.
 *  - Resto de subcampos no biológicos (incl. `C1.S1.M19.1` `Sɵlɵnnɵp`) → `'ninguno'`.
 */
export function resolverModoCientificoPorNodo(nodoCodigo: string): ModoCientifico {
  if (
    nodoCodigo === 'C2.S3' ||
    nodoCodigo === 'C2.S4' ||
    nodoCodigo === 'C2.S5' ||
    nodoCodigo === 'C4' ||
    nodoCodigo.startsWith('C4.') ||
    nodoCodigo === 'C5' ||
    nodoCodigo.startsWith('C5.')
  ) {
    return 'biologico';
  }

  if (
    nodoCodigo === 'C6.S2' ||
    nodoCodigo === 'C6.S8' ||
    nodoCodigo === 'C1.S3.M5' ||
    nodoCodigo === 'C1.S5'
  ) {
    return 'contextual';
  }

  return 'ninguno';
}

export interface FilaHojaCruda {
  numeroFila: number;
  columnas: Record<string, string>;
  columnasFormateadas?: Record<string, string> | undefined;
  resaltadoAmarillo?: boolean | undefined;
  comentarioExcel?: string | undefined;
}

export interface HojaCruda {
  nombre: string;
  filas: FilaHojaCruda[];
}

export interface OpcionesExtraccionHojas {
  documento?: string | undefined;
}

/**
 * Extrae el objeto LexicoArchivo completo a partir de las hojas del `.xlsm` (C1..C6+ y SALUDOS).
 */
export function extraerLexicoDeHojas(
  hojas: HojaCruda[],
  opciones: OpcionesExtraccionHojas = {},
): {
  lexico: LexicoArchivo;
  cambiosOrtograficos: number;
} {
  const descripcionesMap = new Map<string, DescripcionNodoArchivo>();
  const sentidos: SentidoLexicoArchivo[] = [];
  const contadoresPorNodo = new Map<string, number>();
  let duplicadosColapsados = 0;
  let cambiosOrtograficos = 0;

  const registrarDescripcion = (
    nodoCodigo: string,
    namtrikDesc?: string,
    espanolDesc?: string,
  ): void => {
    const existente = descripcionesMap.get(nodoCodigo) ?? { nodoCodigo };
    if (namtrikDesc?.trim()) {
      const { valor, cambios } = normalizarNamtrik(namtrikDesc.trim());
      cambiosOrtograficos += cambios;
      existente.namtrikDescripcion = existente.namtrikDescripcion
        ? `${existente.namtrikDescripcion}\n\n${valor}`
        : valor;
    }
    if (espanolDesc?.trim()) {
      const limpio = espanolDesc.trim();
      existente.espanolDescripcion = existente.espanolDescripcion
        ? `${existente.espanolDescripcion}\n\n${limpio}`
        : limpio;
    }
    descripcionesMap.set(nodoCodigo, existente);
  };

  for (const hoja of hojas) {
    const nombreHoja = hoja.nombre.trim().toUpperCase();
    const esSaludos = nombreHoja === 'SALUDOS';

    let campoNum = 1;
    let subcampoNum: number | null = null;
    let microcampoNum: number | null = null;
    let subnivelNum: number | null = null;

    if (esSaludos) {
      campoNum = 1;
      subcampoNum = 1;
      microcampoNum = 21;
    } else {
      const matchNumHoja = /^(\d+)\b/.exec(nombreHoja);
      if (matchNumHoja?.[1]) {
        campoNum = Number(matchNumHoja[1]);
      }
    }

    const obtenerNodoActual = (): string => {
      let codigo = `C${campoNum}`;
      if (subcampoNum !== null) {
        codigo += `.S${subcampoNum}`;
        if (microcampoNum !== null) {
          codigo += `.M${microcampoNum}`;
          if (subnivelNum !== null) {
            codigo += `.${subnivelNum}`;
          }
        }
      }
      return codigo;
    };

    let firmaFilaAnterior = '';
    let nodoFilaAnterior = '';

    for (const fila of hoja.filas) {
      const colA = (fila.columnas['A'] ?? '').trim();
      const colB = (fila.columnas['B'] ?? '').trim();
      const colC = (fila.columnas['C'] ?? '').trim();
      const colD = (fila.columnas['D'] ?? '').trim();
      const colE = (fila.columnas['E'] ?? '').trim();
      const colF = (fila.columnas['F'] ?? '').trim();
      const colFmt = (ref: string): string =>
        (fila.columnasFormateadas?.[ref] ?? fila.columnas[ref] ?? '').trim();

      if (!colA && !colB && !colC && !colD) {
        continue;
      }

      // 1) Detectar encabezados estructurales de Campo, Subcampo, Microcampo y Subnivel
      const matchCampo = /^Campo\s+sem[aá]ntico\s+(\d+)/i.exec(colA);
      if (matchCampo?.[1] && !colB && !colC) {
        campoNum = Number(matchCampo[1]);
        subcampoNum = null;
        microcampoNum = null;
        subnivelNum = null;
        continue;
      }

      const matchSubcampo = /^Subcampo\s+sem[aá]ntico\s+(\d+)/i.exec(colA);
      if (matchSubcampo?.[1] && !colB && !colC) {
        subcampoNum = Number(matchSubcampo[1]);
        microcampoNum = null;
        subnivelNum = null;
        continue;
      }

      const matchMicrocampo = /^Micro\s*campo\s+sem[aá]ntico\s+(\d+)/i.exec(colA);
      if (matchMicrocampo?.[1] && !colB && !colC && !colD) {
        microcampoNum = Number(matchMicrocampo[1]);
        subnivelNum = null;
        continue;
      }

      const matchSubnivel = /^([1-9])\.\s+[A-ZÁÉÍÓÚÑ]/i.exec(colA);
      if (matchSubnivel?.[1] && !colB && !colC && microcampoNum === 19) {
        subnivelNum = Number(matchSubnivel[1]);
        continue;
      }

      // 2) Ignorar cabeceras de tabla ("NAMTRIKMAI WAM", "Pregunta de saludo", "Misak ya", "Chitɵ marɵp putraiknuk")
      if (
        colA.startsWith('NAMTRIKMAI') ||
        colA.startsWith('Pregunta de saludo') ||
        (colA === 'Misak ya' && colC === 'Casa Misak') ||
        (colA === 'Chitɵ marɵp putraiknuk' && colC === 'Descripción')
      ) {
        continue;
      }

      const nodoActual = obtenerNodoActual();

      // 3) Detectar filas de descripción o nota lingüística del nodo taxonómico
      if (esSaludos && fila.numeroFila === 2 && colD && !colB && !colC) {
        registrarDescripcion(nodoActual, colFmt('A'), colFmt('D'));
        continue;
      }

      if (!colB && !colC && !colD && colA.length > 40) {
        // Notas lingüísticas/culturales en español de una sola celda (ej. 1 YA R256/365/565/616, 6 NAMUI R74)
        registrarDescripcion(nodoActual, undefined, colFmt('A'));
        continue;
      }

      if (!colB && colA && colC && !colA.includes('(') && colA.length > 35) {
        // Párrafos descriptivos bilingües de Campo/Subcampo/Microcampo
        registrarDescripcion(nodoActual, colFmt('A'), colFmt('C'));
        continue;
      }

      // 4) Colapsar filas consecutivas 100 % idénticas dentro del mismo nodo (ej. Srutrap tsatsɵ x5)
      const firmaActual = `${colA}||${colB}||${colC}||${colD}||${colE}||${colF}`;
      if (firmaActual === firmaFilaAnterior && nodoActual === nodoFilaAnterior) {
        duplicadosColapsados += 1;
        continue;
      }
      firmaFilaAnterior = firmaActual;
      nodoFilaAnterior = nodoActual;

      // 5) Construir SentidoLexicoArchivo
      const posicion = (contadoresPorNodo.get(nodoActual) ?? 0) + 1;
      contadoresPorNodo.set(nodoActual, posicion);

      const prefijoTipo = esSaludos ? 'D' : 'E';
      const codigoSentido = `${nodoActual}.${prefijoTipo}${String(posicion).padStart(3, '0')}`;

      const { formas, cambiosOrtograficos: cambiosFormas } = parsearFormasNamtrik(colA);
      cambiosOrtograficos += cambiosFormas;

      const observaciones: string[] = [];
      if (fila.resaltadoAmarillo) {
        observaciones.push('resaltado_amarillo');
      }
      if (fila.comentarioExcel) {
        observaciones.push(`comentario_excel: ${fila.comentarioExcel}`);
      }
      if (REGEX_TAXONOMIA_PENDIENTE.test(colC)) {
        observaciones.push('identificacion_taxonomica_pendiente');
      }

      if (esSaludos) {
        const preguntaEsp = parsearContenidoEspanol(colFmt('C'), 'ninguno');
        const respuestaEsp = parsearContenidoEspanol(colFmt('F') || colFmt('E') || '-', 'ninguno');
        const { valor: respNamtrik, cambios: cResp } = normalizarNamtrik(colD || colE || '-');
        cambiosOrtograficos += cResp;

        const dialogo: DialogoSaludoArchivo = {
          respuestaNamtrik: respNamtrik,
          respuestaEspanolGlosa: respuestaEsp.espanolGlosa,
        };

        if (colD && colE) {
          const { valor: ctxResp, cambios: cCtxResp } = normalizarNamtrik(colFmt('E'));
          cambiosOrtograficos += cCtxResp;
          dialogo.respuestaNamtrikContexto = ctxResp;
        }
        if (respuestaEsp.espanolExplicacion) {
          dialogo.respuestaEspanolExplicacion = respuestaEsp.espanolExplicacion;
        }

        const sentidoSaludo: SentidoLexicoArchivo = {
          codigo: codigoSentido,
          nodoCodigo: nodoActual,
          posicion,
          tipo: 'dialogico',
          formas,
          espanolGlosa: preguntaEsp.espanolGlosa,
          dialogo,
        };

        if (colB) {
          const { valor: ctxPreg, cambios: cCtxPreg } = normalizarNamtrik(colFmt('B'));
          cambiosOrtograficos += cCtxPreg;
          sentidoSaludo.namtrikContexto = ctxPreg;
        }
        if (preguntaEsp.espanolExplicacion) {
          sentidoSaludo.espanolExplicacion = preguntaEsp.espanolExplicacion;
        }
        if (observaciones.length > 0) {
          sentidoSaludo.observacionEditorial = observaciones.join(' | ');
        }

        sentidos.push(sentidoSaludo);
        continue;
      }

      // Entrada estándar (Modelo 1: Sentido + Formas)
      const modoCientifico = resolverModoCientificoPorNodo(nodoActual);
      const contenidoEsp = parsearContenidoEspanol(colFmt('C'), modoCientifico);
      const sentido: SentidoLexicoArchivo = {
        codigo: codigoSentido,
        nodoCodigo: nodoActual,
        posicion,
        tipo: 'estandar',
        formas,
        espanolGlosa: contenidoEsp.espanolGlosa,
      };

      if (colB) {
        const { valor: ctxNamtrik, cambios: cCtx } = normalizarNamtrik(colFmt('B'));
        cambiosOrtograficos += cCtx;
        sentido.namtrikContexto = ctxNamtrik;
      }
      if (contenidoEsp.espanolExplicacion) {
        sentido.espanolExplicacion = contenidoEsp.espanolExplicacion;
      }
      if (contenidoEsp.nombreCientifico) {
        sentido.nombreCientifico = contenidoEsp.nombreCientifico;
      }
      if (observaciones.length > 0) {
        sentido.observacionEditorial = observaciones.join(' | ');
      }

      sentidos.push(sentido);
    }
  }

  return {
    lexico: {
      version: 1,
      fuente: {
        documento: opciones.documento ?? 'diccionario-campo-namtrik-castellano.xlsm',
        revisor: 'Equipo lingüístico Misak',
        duplicadosColapsados,
        nota: 'Corpus léxico v1 extraído deterministamente con modelo Sentido + Formas (Spec 005 / Spec 019).',
      },
      descripcionesNodos: [...descripcionesMap.values()],
      sentidos,
    },
    cambiosOrtograficos,
  };
}
