import { describe, expect, it } from 'vitest';
import { readCliFlagValue } from './cliFlags.js';

describe('readCliFlagValue', () => {
  it('retorna undefined cuando la bandera no está presente', () => {
    expect(readCliFlagValue(['--apply'], '--approved-by')).toBeUndefined();
  });

  it('extrae el valor en formato "--flag valor" y "--flag=valor"', () => {
    expect(
      readCliFlagValue(['--apply', '--approved-by', 'Equipo Lingüístico'], '--approved-by'),
    ).toBe('Equipo Lingüístico');
    expect(readCliFlagValue(['--approved-by=Autora', '--apply'], '--approved-by')).toBe('Autora');
  });

  it('lanza error si la bandera aparece al final sin valor o con valor vacío', () => {
    expect(() => readCliFlagValue(['--apply', '--approved-by'], '--approved-by')).toThrow(
      'La bandera --approved-by requiere un valor explícito',
    );
    expect(() => readCliFlagValue(['--approved-by', '   '], '--approved-by')).toThrow(
      'La bandera --approved-by requiere un valor explícito',
    );
    expect(() => readCliFlagValue(['--approved-by='], '--approved-by')).toThrow(
      'La bandera --approved-by requiere un valor explícito',
    );
  });

  it('lanza error si la bandera es seguida inmediatamente por otra bandera "--*"', () => {
    expect(() => readCliFlagValue(['--approved-by', '--apply'], '--approved-by')).toThrow(
      'La bandera --approved-by requiere un valor explícito',
    );
  });
});
