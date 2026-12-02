import { describe, expect, it } from 'vitest';
import { formatTaxonomyOriginLabel } from './taxonomyOriginLabel';

describe('formatTaxonomyOriginLabel', () => {
  it('formatea orígenes de campo, subcampo y microcampo priorizando namtrik o fallback español', () => {
    expect(
      formatTaxonomyOriginLabel({
        nivel: 'campo',
        nodoId: '1',
        nombreNamtrik: 'Yá',
        nombreEspanol: 'La casa',
        rol: 'portada',
      }),
    ).toBe('Campo: Yá · portada');

    expect(
      formatTaxonomyOriginLabel({
        nivel: 'subcampo',
        nodoId: '2',
        nombreNamtrik: null,
        nombreEspanol: 'Agua y páramo',
        rol: 'galeria',
      }),
    ).toBe('Subcampo: Agua y páramo · galería');

    expect(
      formatTaxonomyOriginLabel({
        nivel: 'microcampo',
        nodoId: '3',
        nombreNamtrik: 'Piurek',
        nombreEspanol: 'Lagunas',
        rol: 'portada',
      }),
    ).toBe('Microcampo: Piurek · portada');
  });
});
