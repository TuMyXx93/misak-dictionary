import { describe, expect, it } from 'vitest';
import { applyInlineFormat } from './inlineFormatEditor';

describe('applyInlineFormat (Spec 022 R-003)', () => {
  it('envuelve y alterna negrita y cursiva con selección manteniendo forma canónica **_texto_**', () => {
    const step1 = applyInlineFormat('Hola palabra mundo', 5, 12, 'bold');
    expect(step1).toEqual({
      nextValue: 'Hola **palabra** mundo',
      nextSelectionStart: 7,
      nextSelectionEnd: 14,
    });

    const step2 = applyInlineFormat(
      step1.nextValue,
      step1.nextSelectionStart,
      step1.nextSelectionEnd,
      'italic',
    );
    expect(step2).toEqual({
      nextValue: 'Hola **_palabra_** mundo',
      nextSelectionStart: 8,
      nextSelectionEnd: 15,
    });

    const step3 = applyInlineFormat(
      step2.nextValue,
      step2.nextSelectionStart,
      step2.nextSelectionEnd,
      'bold',
    );
    expect(step3).toEqual({
      nextValue: 'Hola _palabra_ mundo',
      nextSelectionStart: 6,
      nextSelectionEnd: 13,
    });

    const step4 = applyInlineFormat(
      step3.nextValue,
      step3.nextSelectionStart,
      step3.nextSelectionEnd,
      'italic',
    );
    expect(step4).toEqual({
      nextValue: 'Hola palabra mundo',
      nextSelectionStart: 5,
      nextSelectionEnd: 12,
    });
  });

  it('recorta espacios periféricos de selección por doble toque móvil antes de envolver', () => {
    const res = applyInlineFormat('El pɵshik ancestral', 3, 10, 'bold');
    expect(res).toEqual({
      nextValue: 'El **pɵshik** ancestral',
      nextSelectionStart: 5,
      nextSelectionEnd: 11,
    });
  });

  it('alterna formato cuando los marcadores forman parte de la selección', () => {
    expect(applyInlineFormat('**pɵshik**', 0, 10, 'bold')).toEqual({
      nextValue: 'pɵshik',
      nextSelectionStart: 0,
      nextSelectionEnd: 6,
    });

    expect(applyInlineFormat('_pɵshik_', 0, 8, 'bold')).toEqual({
      nextValue: '**_pɵshik_**',
      nextSelectionStart: 0,
      nextSelectionEnd: 12,
    });

    expect(applyInlineFormat('_**pɵshik**_', 0, 12, 'italic')).toEqual({
      nextValue: '**pɵshik**',
      nextSelectionStart: 0,
      nextSelectionEnd: 10,
    });
  });

  it('sin selección inserta delimitadores centrados y los retira si el par está vacío', () => {
    const insertedBold = applyInlineFormat('Texto ', 6, 6, 'bold');
    expect(insertedBold).toEqual({
      nextValue: 'Texto ****',
      nextSelectionStart: 8,
      nextSelectionEnd: 8,
    });

    const removedBold = applyInlineFormat(
      insertedBold.nextValue,
      insertedBold.nextSelectionStart,
      insertedBold.nextSelectionEnd,
      'bold',
    );
    expect(removedBold).toEqual({
      nextValue: 'Texto ',
      nextSelectionStart: 6,
      nextSelectionEnd: 6,
    });

    const insertedItalic = applyInlineFormat('Texto ', 6, 6, 'italic');
    expect(insertedItalic).toEqual({
      nextValue: 'Texto __',
      nextSelectionStart: 7,
      nextSelectionEnd: 7,
    });

    const removedItalic = applyInlineFormat(
      insertedItalic.nextValue,
      insertedItalic.nextSelectionStart,
      insertedItalic.nextSelectionEnd,
      'italic',
    );
    expect(removedItalic).toEqual({
      nextValue: 'Texto ',
      nextSelectionStart: 6,
      nextSelectionEnd: 6,
    });
  });

  it('evita corromper selecciones que abarcan múltiples tramos **_..._**', () => {
    const multi = '**_a_** y **_b_**';
    expect(applyInlineFormat(multi, 0, multi.length, 'bold')).toEqual({
      nextValue: '****_a_** y **_b_****',
      nextSelectionStart: 2,
      nextSelectionEnd: 19,
    });
  });
});
