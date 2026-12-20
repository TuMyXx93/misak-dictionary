import { describe, expect, it } from 'vitest';
import {
  AssignTaxonomyMediaSchema,
  CreateCampoSchema,
  CreateMicrocampoSchema,
  CreateSubcampoSchema,
  UpdateCampoSchema,
  UpdateMicrocampoSchema,
  UpdateSubcampoSchema,
} from './AdminTaxonomiaDto.js';

describe('AdminTaxonomiaDto — Validación segura del campo imagen (Spec 017 R-003)', () => {
  it('rechaza esquemas peligrosos (javascript:, data:, vbscript:) y URLs externas en todos los niveles', () => {
    const payloadsInseguros = [
      'javascript:alert(1)',
      'DATA:image/svg+xml,<svg onload=alert(1)>',
      'vbscript:msgbox(1)',
      'https://evil.example.com/foto.png',
      'http://external.example.com/foto.png',
      '//cdn.external.com/foto.png',
      '/api/media/../secret',
    ];

    for (const imagen of payloadsInseguros) {
      expect(UpdateCampoSchema.safeParse({ imagen }).success).toBe(false);
      expect(UpdateSubcampoSchema.safeParse({ imagen }).success).toBe(false);
      expect(UpdateMicrocampoSchema.safeParse({ imagen }).success).toBe(false);
      expect(
        CreateCampoSchema.safeParse({
          codigo: 'C9',
          slug: 'campo-9',
          namtrikTermino: 'Pirɵ',
          espanolTermino: 'Tierra',
          imagen,
        }).success,
      ).toBe(false);
    }
  });

  it('acepta null, vacío y rutas internas válidas (/api/media/... o /brand/...)', () => {
    const validos = [
      null,
      '',
      '/api/media/11111111-2222-3333-4444-555555555555/stream',
      '/brand/equipo.svg',
    ];

    for (const imagen of validos) {
      expect(UpdateCampoSchema.safeParse({ imagen }).success).toBe(true);
      expect(
        CreateSubcampoSchema.safeParse({
          campoSemanticoId: '1',
          codigo: 'C1.S1',
          slug: 'sub-1',
          namtrikTermino: 'Ya',
          espanolTermino: 'Casa',
          imagen,
        }).success,
      ).toBe(true);
      expect(
        CreateMicrocampoSchema.safeParse({
          subcampoSemanticoId: '2',
          codigo: 'C1.S1.M1',
          slug: 'micro-1',
          espanolTermino: 'Fogón',
          imagen,
        }).success,
      ).toBe(true);
    }
  });

  it('AssignTaxonomyMediaSchema deja focalX y focalY como undefined cuando se omiten', () => {
    const parsed = AssignTaxonomyMediaSchema.parse({
      medioId: '42',
      rol: 'portada',
    });
    expect(parsed.focalX).toBeUndefined();
    expect(parsed.focalY).toBeUndefined();
    expect(parsed.caption).toBeUndefined();
  });
});
