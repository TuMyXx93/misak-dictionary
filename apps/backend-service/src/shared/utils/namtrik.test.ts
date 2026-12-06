import { describe, expect, it } from 'vitest';
import { normalizarNamtrik, normalizeNamtrikEsQuery } from './namtrik.js';

describe('normalizarNamtrik (Spec 019 R-002)', () => {
  it('normaliza vocales ASCII y fonéticas (o/O/ə/Ə/ɔ/Ɔ) hacia ɵ/Ɵ contando cambios', () => {
    const res = normalizarNamtrik('Poiorop O ə Ə ɔ Ɔ');
    expect(res).toEqual({
      valor: 'Pɵiɵrɵp Ɵ ɵ Ɵ ɵ Ɵ',
      cambios: 8,
    });
  });

  it('mapea confusables UTS #39 (ө cirílica U+04E9, Ө U+04E8, ø U+00F8, Ø U+00D8) hacia ɵ/Ɵ', () => {
    // Caso real detectado en 4 KAU USHAMERA!A56: "Anak map tsөnai"
    const cirilico = normalizarNamtrik('Anak map ts\u04e9nai');
    expect(cirilico.valor).toBe('Anak map tsɵnai');
    expect(cirilico.valor.includes('\u04e9')).toBe(false);
    expect(cirilico.cambios).toBe(1);

    const otros = normalizarNamtrik('\u04e8l-lan\u00f8p \u00d8srɵp');
    expect(otros.valor).toBe('Ɵl-lanɵp Ɵsrɵp');
    expect(otros.cambios).toBe(3);
  });

  it('aplica normalización Unicode NFC para secuencias descompuestas NFD', () => {
    const nfd = 'Ku\u0061\u0301tɵ'; // a + combining acute accent
    const res = normalizarNamtrik(nfd);
    expect(res.valor).toBe('Kuátɵ');
    expect(res.valor).toBe(res.valor.normalize('NFC'));
    expect(res.cambios).toBe(0);
  });

  it('no modifica textos namtrik ya canónicos', () => {
    const res = normalizarNamtrik('Namui nu pirɵ');
    expect(res).toEqual({
      valor: 'Namui nu pirɵ',
      cambios: 0,
    });
  });
});

describe('normalizeNamtrikEsQuery', () => {
  it('recorta espacios, pasa a minúsculas, remueve tildes/diacríticos y normaliza variantes de ɵ a "o"', () => {
    expect(normalizeNamtrikEsQuery('  Ú  ')).toBe('u');
    expect(normalizeNamtrikEsQuery('Kɵnchapik')).toBe('konchapik');
    expect(normalizeNamtrikEsQuery('ɵƟθΘϴøØ∅əɔ')).toBe('oooooooooo');
    expect(normalizeNamtrikEsQuery('Corazón Munásrɵ?')).toBe('corazon munasro?');
  });
});
