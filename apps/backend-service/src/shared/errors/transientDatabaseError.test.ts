import { describe, expect, it } from 'vitest';
import {
  isTransientDatabaseError,
  TRANSIENT_DATABASE_ERROR_BODY,
} from './transientDatabaseError.js';

describe('transientDatabaseError', () => {
  it('detecta códigos transitorios de Prisma, PostgreSQL y red', () => {
    const initErr = new Error('Cannot initialize');
    initErr.name = 'PrismaClientInitializationError';

    expect(isTransientDatabaseError(initErr)).toBe(true);
    expect(isTransientDatabaseError({ code: 'P1001' })).toBe(true);
    expect(isTransientDatabaseError({ code: 'P1017' })).toBe(true);
    expect(isTransientDatabaseError({ code: 'P2024' })).toBe(true);
    expect(isTransientDatabaseError({ code: '57P01' })).toBe(true);
    expect(isTransientDatabaseError({ code: '08006' })).toBe(true);
    expect(isTransientDatabaseError({ code: 'ECONNRESET' })).toBe(true);
  });

  it('detecta errores anidados en cause o driverAdapterError y mensajes de socket cerrado', () => {
    const wrapped = {
      message: 'Driver error',
      driverAdapterError: {
        cause: new Error('Connection terminated unexpectedly'),
      },
    };
    const deep = {
      cause: {
        cause: {
          code: 'ETIMEDOUT',
        },
      },
    };

    expect(isTransientDatabaseError(wrapped)).toBe(true);
    expect(isTransientDatabaseError(deep)).toBe(true);
    expect(TRANSIENT_DATABASE_ERROR_BODY.statusCode).toBe(503);
    expect(TRANSIENT_DATABASE_ERROR_BODY.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('retorna false para errores de dominio o entradas no estructuradas', () => {
    expect(isTransientDatabaseError(new Error('Invalid credentials'))).toBe(false);
    expect(isTransientDatabaseError(new Error('Session revoked due to token reuse'))).toBe(false);
    expect(isTransientDatabaseError({ code: 'P2002', message: 'Unique constraint' })).toBe(false);
    expect(isTransientDatabaseError(null)).toBe(false);
    expect(isTransientDatabaseError('oops')).toBe(false);
  });
});
