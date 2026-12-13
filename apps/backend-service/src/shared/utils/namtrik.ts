/**
 * Ortografía namtrik (decisión del equipo lingüístico, 2026-10-15 y Spec 019 R-002):
 * la vocal "o" no existe en namtrik; su grafía canónica es "ɵ" (U+0275) / "Ɵ" (U+019F).
 * Se aplica normalización Unicode NFC y se normalizan a ɵ/Ɵ las variantes ASCII,
 * fonéticas (o, ə, ɔ) y confusables UTS #39 (ө cirílica U+04E9, Ө U+04E8, ø U+00F8, Ø U+00D8).
 * Solo se aplica a campos namtrik, nunca al español.
 */

const NORMALIZACION: Readonly<Record<string, string>> = {
  o: 'ɵ',
  O: 'Ɵ',
  ə: 'ɵ',
  Ə: 'Ɵ',
  ɔ: 'ɵ',
  Ɔ: 'Ɵ',
  '\u04e9': 'ɵ', // ө cirílica (UTS #39 confusable, ej. 4 KAU USHAMERA!A56)
  '\u04e8': 'Ɵ', // Ө cirílica
  '\u00f8': 'ɵ', // ø latina con barra
  '\u00d8': 'Ɵ', // Ø latina con barra
};

export interface ResultadoNormalizacion {
  valor: string;
  cambios: number;
}

export function normalizarNamtrik(texto: string): ResultadoNormalizacion {
  const nfc = texto.normalize('NFC');
  let cambios = 0;
  const valor = nfc.replace(/[oOəƏɔƆ\u04e9\u04e8\u00f8\u00d8]/g, (caracter) => {
    cambios += 1;
    return NORMALIZACION[caracter] ?? caracter;
  });
  return { valor, cambios };
}

const INLINE_BOLD_RE = /\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*/g;
const INLINE_ITALIC_RE =
  /(?<![\p{L}\p{M}\p{N}_])_([^\s_](?:[^_\n]*?[^\s_])?)_(?![\p{L}\p{M}\p{N}_])/gu;

/**
 * Normaliza una cadena Namtrik o Castellano en memoria de forma equivalente a
 * `public.immutable_normalize_namtrik_es` en PostgreSQL.
 */
export function normalizeNamtrikEsQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[ɵƟθΘϴøØ∅əɔ]/g, 'o')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Elimina marcado editorial inline (`**negrita**`, `_cursiva_`, `**_ambos_**`)
 * preservando underscores técnicos/identificadores (`snake_case`) y operadores (`2 * 3`).
 */
export function stripInlineFormatting(text: string): string {
  if (!text || (!text.includes('**') && !text.includes('_'))) {
    return text;
  }
  let current = text;
  for (let pass = 0; pass < 4; pass++) {
    const next = current.replace(INLINE_BOLD_RE, '$1').replace(INLINE_ITALIC_RE, '$1');
    if (next === current) break;
    current = next;
  }
  return current;
}
