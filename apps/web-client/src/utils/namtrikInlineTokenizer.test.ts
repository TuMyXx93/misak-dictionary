import { describe, expect, it } from 'vitest';
import {
  escapeRegExp,
  stripInlineFormatting,
  tokenizeNamtrikInline,
} from './namtrikInlineTokenizer';

describe('tokenizeNamtrikInline (Spec 021 R-003 + Spec 022 R-001)', () => {
  it('marca términos Misak, namtrik, nakchak, Pishau y vocablos con ɵ/Ɵ respetando puntuación', () => {
    const input =
      'Para el pueblo Misak, el namtrik nombra el nakchak, Pishau y pɵshik; además de wallikatɵ.';
    const segments = tokenizeNamtrikInline(input);
    const highlighted = segments.filter((s) => s.isNamtrik).map((s) => s.text);

    expect(highlighted).toEqual(['Misak', 'namtrik', 'nakchak', 'Pishau', 'pɵshik', 'wallikatɵ']);
    expect(segments.map((s) => s.text).join('')).toBe(input);
  });

  it('captura automáticamente palabras complejas o mayúsculas que portan ɵ o Ɵ', () => {
    const input = 'El fondo es Kɵtrak, el cerro es Kausrɵ, Namui nu pirɵ y Ɵl-leik.';
    const highlighted = tokenizeNamtrikInline(input)
      .filter((s) => s.isNamtrik)
      .map((s) => s.text);

    expect(highlighted).toEqual(['Kɵtrak', 'Kausrɵ', 'pirɵ', 'Ɵl-leik']);
  });

  it('excluye explícitamente Guambía, préstamos andinos y tokens aislados ambiguos', () => {
    const input =
      'En Guambía el pico, piso, misa, jigra, chumbe, anaco, tulpa, taita, pura y pi no se mezclan con kuchi.';
    const highlighted = tokenizeNamtrikInline(input)
      .filter((s) => s.isNamtrik)
      .map((s) => s.text);

    expect(highlighted).toEqual(['kuchi']);
    expect(highlighted).not.toContain('Guambía');
    expect(highlighted).not.toContain('jigra');
    expect(highlighted).not.toContain('chumbe');
    expect(highlighted).not.toContain('anaco');
    expect(highlighted).not.toContain('tulpa');
    expect(highlighted).not.toContain('taita');
    expect(highlighted).not.toContain('pi');
    expect(highlighted).not.toContain('pura');
  });

  it('captura voces Namtrik sin ɵ del corpus y locuciones exactas sin capturar palabras aisladas ambiguas', () => {
    const input =
      'El verbo tiene pillmap y kinap; Ñimpe y Máma, Táta Karupik, Tata urek, unkua, tur pusrkuap, kash pura y pulɵ pura, además de Kiship pi kuk.';
    const highlighted = tokenizeNamtrikInline(input)
      .filter((s) => s.isNamtrik)
      .map((s) => s.text);

    expect(highlighted).toEqual([
      'pillmap',
      'kinap',
      'Ñimpe',
      'Máma',
      'Táta',
      'Karupik',
      'Tata urek',
      'unkua',
      'tur pusrkuap',
      'kash pura',
      'pulɵ pura',
      'Kiship pi kuk',
    ]);
  });

  it('soporta marcado editorial ligero _término_ distinguiendo Namtrik vs cursiva neutra y respeta snake_case', () => {
    const input =
      'El nuevo vocablo _pishau_, la especie _Verbena officinalis_ y _Trichoplusia ni_ conviven con snake_case_id y __.';
    const segments = tokenizeNamtrikInline(input);

    expect(segments.filter((s) => s.kind === 'namtrik').map((s) => s.text)).toEqual(['pishau']);
    expect(segments.filter((s) => s.kind === 'italic').map((s) => s.text)).toEqual([
      'Verbena officinalis',
      'Trichoplusia ni',
    ]);
    expect(segments.map((s) => s.text).join('')).not.toContain('_pishau_');
    expect(segments.some((s) => s.kind === 'plain' && s.text.includes('snake_case_id'))).toBe(true);

    const maliciousEditorial = 'Texto _<img src=x onerror=alert(1)>_ seguro';
    const maliciousSegs = tokenizeNamtrikInline(maliciousEditorial);
    expect(maliciousSegs).toEqual([
      { text: 'Texto ', kind: 'plain', isNamtrik: false, bold: false, italic: false },
      {
        text: '<img src=x onerror=alert(1)>',
        kind: 'italic',
        isNamtrik: false,
        bold: false,
        italic: true,
      },
      { text: ' seguro', kind: 'plain', isNamtrik: false, bold: false, italic: false },
    ]);
  });

  it('soporta **negrita**, **_negrita+cursiva_**, _**negrita+cursiva**_ y anidamiento _..._ dentro de **...**', () => {
    const segments = tokenizeNamtrikInline(
      'En **Guambía**, **_Verbena officinalis_**, _**uso ritual**_ y **planta _medicinal_ local**.',
    );

    expect(segments).toEqual([
      { text: 'En ', kind: 'plain', isNamtrik: false, bold: false, italic: false },
      { text: 'Guambía', kind: 'plain', isNamtrik: false, bold: true, italic: false },
      { text: ', ', kind: 'plain', isNamtrik: false, bold: false, italic: false },
      {
        text: 'Verbena officinalis',
        kind: 'italic',
        isNamtrik: false,
        bold: true,
        italic: true,
      },
      { text: ', ', kind: 'plain', isNamtrik: false, bold: false, italic: false },
      { text: 'uso ritual', kind: 'italic', isNamtrik: false, bold: true, italic: true },
      { text: ' y ', kind: 'plain', isNamtrik: false, bold: false, italic: false },
      { text: 'planta ', kind: 'plain', isNamtrik: false, bold: true, italic: false },
      { text: 'medicinal', kind: 'italic', isNamtrik: false, bold: true, italic: true },
      { text: ' local', kind: 'plain', isNamtrik: false, bold: true, italic: false },
      { text: '.', kind: 'plain', isNamtrik: false, bold: false, italic: false },
    ]);
  });

  it('en modo spanish detecta voces Namtrik dentro de negrita (**El pueblo Misak** y **uso de pɵshik**)', () => {
    expect(tokenizeNamtrikInline('**El pueblo Misak**')).toEqual([
      { text: 'El pueblo ', kind: 'plain', isNamtrik: false, bold: true, italic: false },
      { text: 'Misak', kind: 'namtrik', isNamtrik: true, bold: true, italic: true },
    ]);

    expect(tokenizeNamtrikInline('**uso de pɵshik**')).toEqual([
      { text: 'uso de ', kind: 'plain', isNamtrik: false, bold: true, italic: false },
      { text: 'pɵshik', kind: 'namtrik', isNamtrik: true, bold: true, italic: true },
    ]);
  });

  it('en modo namtrik evalúa únicamente marcado explícito sin disparar detección automática', () => {
    const segments = tokenizeNamtrikInline(
      'Nɵ **pɵshik** _kausrɵ_ **_nakchak_** y Misak',
      'namtrik',
    );

    expect(segments).toEqual([
      { text: 'Nɵ ', kind: 'plain', isNamtrik: false, bold: false, italic: false },
      { text: 'pɵshik', kind: 'plain', isNamtrik: false, bold: true, italic: false },
      { text: ' ', kind: 'plain', isNamtrik: false, bold: false, italic: false },
      { text: 'kausrɵ', kind: 'italic', isNamtrik: false, bold: false, italic: true },
      { text: ' ', kind: 'plain', isNamtrik: false, bold: false, italic: false },
      { text: 'nakchak', kind: 'italic', isNamtrik: false, bold: true, italic: true },
      { text: ' y Misak', kind: 'plain', isNamtrik: false, bold: false, italic: false },
    ]);
  });

  it('preserva operadores aislados, delimitadores vacíos o sin cerrar y entradas maliciosas como texto plano', () => {
    expect(tokenizeNamtrikInline('2 * 3 = 6; **sin cierre; ****; _____')).toEqual([
      {
        text: '2 * 3 = 6; **sin cierre; ****; _____',
        kind: 'plain',
        isNamtrik: false,
        bold: false,
        italic: false,
      },
    ]);

    const malicious = 'Misak <img src=x onerror=alert(1)>';
    const segments = tokenizeNamtrikInline(malicious);
    expect(segments).toEqual([
      { text: 'Misak', kind: 'namtrik', isNamtrik: true, bold: false, italic: true },
      {
        text: ' <img src=x onerror=alert(1)>',
        kind: 'plain',
        isNamtrik: false,
        bold: false,
        italic: false,
      },
    ]);
  });

  it('stripInlineFormatting retira delimitadores válidos preservando snake_case y operadores', () => {
    expect(
      stripInlineFormatting(
        'Texto **en negrita**, _cursiva_, **_combinado_**, _**inverso**_, snake_case y 2 * 3.',
      ),
    ).toBe('Texto en negrita, cursiva, combinado, inverso, snake_case y 2 * 3.');
    expect(stripInlineFormatting('')).toBe('');
  });

  it('escapeRegExp escapa metacaracteres de expresión regular', () => {
    expect(escapeRegExp('Allium (L.) [var.] *?+')).toBe('Allium \\(L\\.\\) \\[var\\.\\] \\*\\?\\+');
  });

  it('devuelve arreglo vacío ante cadena vacía', () => {
    expect(tokenizeNamtrikInline('')).toEqual([]);
  });
});
