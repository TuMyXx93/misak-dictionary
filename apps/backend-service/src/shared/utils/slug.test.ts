import { describe, expect, it } from 'vitest';
import { toSlug } from './slug.js';

describe('toSlug (Spec 019 R-002)', () => {
  it('translitera grafemas namtrik canónicos (ɵ/Ɵ → o) y acentos españoles', () => {
    expect(toSlug('Namui nu pirɵ')).toBe('namui-nu-piro');
    expect(toSlug('Ɵl-lanɵp')).toBe('ol-lanop');
    expect(toSlug('Kau ushamera')).toBe('kau-ushamera');
    expect(toSlug('Tusrmera')).toBe('tusrmera');
  });

  it('translitera confusables UTS #39 (ө/Ө cirílicas y ø/Ø latinas) y secuencias NFD', () => {
    expect(toSlug('Anak map ts\u04e9nai')).toBe('anak-map-tsonai');
    expect(toSlug('\u04e8l-lan\u00f8p \u00d8sr')).toBe('ol-lanop-osr');
    expect(toSlug('Ku\u0061\u0301tɵ')).toBe('kuato');
  });

  it('translitera vocales fonéticas ə/Ə/ʊ/ɔ/Ɔ y colapsa separadores', () => {
    expect(toSlug('  Pətrʊp,  kɔp!  ')).toBe('petrup-kop');
  });
});
