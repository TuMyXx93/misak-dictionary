import { describe, expect, it } from 'vitest';
import {
  assertDirectDatabaseUrl,
  DirectDatabaseUrlRequiredError,
  esNeonPoolerUrl,
} from './directDatabaseGuard.js';

describe('directDatabaseGuard (Spec 019 R-014)', () => {
  it('detecta y rechaza fail-closed URLs de Neon con endpoint -pooler.', () => {
    const poolerUrl =
      'postgresql://user:pass@ep-cool-forest-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';
    expect(esNeonPoolerUrl(poolerUrl)).toBe(true);
    expect(() => assertDirectDatabaseUrl(poolerUrl, 'lexicon:import')).toThrow(
      DirectDatabaseUrlRequiredError,
    );
    expect(() => assertDirectDatabaseUrl(poolerUrl, 'lexicon:import')).toThrow(
      'NEON_DIRECT_DATABASE_URL',
    );
  });

  it('permite URLs directas de Neon (sin -pooler.) y PostgreSQL local', () => {
    const directNeon =
      'postgresql://user:pass@ep-cool-forest-123456.us-east-2.aws.neon.tech/neondb?sslmode=require';
    const localPg = 'postgresql://misak:secret@localhost:5434/misak_dictionary';

    expect(esNeonPoolerUrl(directNeon)).toBe(false);
    expect(esNeonPoolerUrl(localPg)).toBe(false);
    expect(() => assertDirectDatabaseUrl(directNeon, 'taxonomy:import')).not.toThrow();
    expect(() => assertDirectDatabaseUrl(localPg, 'taxonomy:import')).not.toThrow();
    expect(() => assertDirectDatabaseUrl(undefined, 'taxonomy:import')).not.toThrow();
  });
});
