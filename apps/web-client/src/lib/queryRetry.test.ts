import { describe, expect, it } from 'vitest';
import { AdminApiError } from '@/services/adminHttp';
import { DictionaryApiError } from '@/services/dictionaryApi';
import {
  extractHttpStatusCode,
  getQueryRetryDelay,
  isColdStartError,
  isPublicAccessRestrictedError,
  shouldRetryQuery,
} from './queryRetry';

describe('queryRetry', () => {
  it('extrae status HTTP desde AdminApiError, DictionaryApiError y mensajes legacy API XXX', () => {
    expect(
      extractHttpStatusCode(
        new AdminApiError(429, 'Rate limited', 'Too Many Requests', undefined, 'RATE_LIMITED'),
      ),
    ).toBe(429);
    expect(extractHttpStatusCode(new DictionaryApiError('Prohibido', 403))).toBe(403);
    expect(extractHttpStatusCode(new Error('API 404: Not Found'))).toBe(404);
    expect(extractHttpStatusCode(new Error('Network offline'))).toBeNull();
  });

  it('no reintenta errores 4xx (401, 403, 404, 409, 429)', () => {
    for (const status of [400, 401, 403, 404, 409, 422, 423, 429]) {
      expect(shouldRetryQuery(0, new AdminApiError(status, 'Client error'))).toBe(false);
      expect(shouldRetryQuery(0, new DictionaryApiError('Client error', status))).toBe(false);
    }
  });

  it('permite hasta 3 reintentos con backoff acotado ante cold starts 502/503/504 (R-012)', () => {
    for (const status of [502, 503, 504]) {
      const error = new DictionaryApiError('Cold start', status);
      expect(isColdStartError(error)).toBe(true);
      expect(shouldRetryQuery(0, error)).toBe(true);
      expect(shouldRetryQuery(1, error)).toBe(true);
      expect(shouldRetryQuery(2, error)).toBe(true);
      expect(shouldRetryQuery(3, error)).toBe(false);

      expect(getQueryRetryDelay(0, error)).toBe(2000);
      expect(getQueryRetryDelay(1, error)).toBe(4000);
      expect(getQueryRetryDelay(2, error)).toBe(8000);
      expect(getQueryRetryDelay(5, error)).toBe(8000);
    }
  });

  it('permite 1 reintento ante errores 408, 500 o fallos de red y detiene al segundo', () => {
    const err408 = new AdminApiError(408, 'Timeout');
    expect(isColdStartError(err408)).toBe(false);
    expect(shouldRetryQuery(0, err408)).toBe(true);
    expect(shouldRetryQuery(1, err408)).toBe(false);
    expect(getQueryRetryDelay(0, err408)).toBe(1000);

    const errNet = new TypeError('Failed to fetch');
    expect(shouldRetryQuery(0, errNet)).toBe(true);
    expect(shouldRetryQuery(1, errNet)).toBe(false);
  });

  it('no reintenta 503 PUBLIC_ACCESS_RESTRICTED ni lo trata como cold start', () => {
    const restricted = new DictionaryApiError(
      'Diccionario en revisión',
      503,
      'PUBLIC_ACCESS_RESTRICTED',
      3600,
    );
    expect(isPublicAccessRestrictedError(restricted)).toBe(true);
    expect(isColdStartError(restricted)).toBe(false);
    expect(shouldRetryQuery(0, restricted)).toBe(false);
  });
});
