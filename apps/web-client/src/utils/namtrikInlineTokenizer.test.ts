import { describe, expect, it } from 'vitest';
import { tokenizeNamtrikInline } from './namtrikInlineTokenizer';

describe('tokenizeNamtrikInline (Spec 021 R-003)', () => {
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
      { text: 'Texto ', kind: 'plain', isNamtrik: false },
      { text: '<img src=x onerror=alert(1)>', kind: 'italic', isNamtrik: false },
      { text: ' seguro', kind: 'plain', isNamtrik: false },
    ]);
  });

  it('preserva entradas con marcado HTML potencialmente malicioso como texto plano sin ejecutar HTML', () => {
    const malicious = 'Misak <img src=x onerror=alert(1)>';
    const segments = tokenizeNamtrikInline(malicious);
    expect(segments).toEqual([
      { text: 'Misak', kind: 'namtrik', isNamtrik: true },
      { text: ' <img src=x onerror=alert(1)>', kind: 'plain', isNamtrik: false },
    ]);
  });

  it('devuelve arreglo vacío ante cadena vacía', () => {
    expect(tokenizeNamtrikInline('')).toEqual([]);
  });
});
