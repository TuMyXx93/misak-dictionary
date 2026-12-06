import { describe, expect, it } from 'vitest';
import { hashToken } from './hashToken.js';

describe('hashToken', () => {
  it('genera un digest SHA-256 hex determinista de 64 caracteres sin exponer el token', () => {
    const hashA = hashToken('refresh-token-alpha');
    const hashB = hashToken('refresh-token-alpha');
    const hashOther = hashToken('refresh-token-beta');

    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashOther);
    expect(hashA).not.toContain('refresh-token-alpha');
  });
});
