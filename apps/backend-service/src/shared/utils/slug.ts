/**
 * Slugs ASCII estables para rutas públicas.
 * Transliteración del alfabeto namtrik y confusables UTS #39:
 * ɵ/Ɵ/ө/Ө/ø/Ø → o, ə/Ə → e, ʊ → u, ɔ/Ɔ → o.
 * La migración 0006 aplica la misma regla (translate + unaccent) al backfill.
 */

const TRANSLITERACION: Readonly<Record<string, string>> = {
  ɵ: 'o',
  Ɵ: 'o',
  ə: 'e',
  Ə: 'e',
  ʊ: 'u',
  ɔ: 'o',
  Ɔ: 'o',
  '\u04e9': 'o',
  '\u04e8': 'o',
  '\u00f8': 'o',
  '\u00d8': 'o',
};

export function toSlug(texto: string): string {
  return texto
    .normalize('NFC')
    .replace(
      /[ɵƟəƏʊɔƆ\u04e9\u04e8\u00f8\u00d8]/g,
      (caracter) => TRANSLITERACION[caracter] ?? caracter,
    )
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
