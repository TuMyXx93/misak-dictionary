/**
 * Extrae el código HTTP de errores provenientes de `adminHttp`, `dictionaryApi` u otros clientes.
 */
export function extractHttpStatusCode(error: unknown): number | null {
  if (error && typeof error === 'object') {
    const record = error as { status?: unknown; statusCode?: unknown };
    if (typeof record.status === 'number' && Number.isFinite(record.status)) {
      return record.status;
    }
    if (typeof record.statusCode === 'number' && Number.isFinite(record.statusCode)) {
      return record.statusCode;
    }
  }

  if (error instanceof Error) {
    const match = /\bAPI\s+(\d{3}):/i.exec(error.message);
    if (match?.[1]) {
      return Number.parseInt(match[1], 10);
    }
  }

  return null;
}

export const COLD_START_STATUS_CODES = new Set([502, 503, 504]);

/**
 * Indica si el error corresponde a la restricción deliberada de acceso público (503 PUBLIC_ACCESS_RESTRICTED).
 */
export function isPublicAccessRestrictedError(error: unknown): boolean {
  if (error && typeof error === 'object') {
    const code = (error as { code?: unknown }).code;
    if (code === 'PUBLIC_ACCESS_RESTRICTED') {
      return true;
    }
  }
  return false;
}

/**
 * Indica si el error corresponde a un despertar en frío / puerta de enlace (`502`, `503` o `504`).
 */
export function isColdStartError(error: unknown): boolean {
  if (isPublicAccessRestrictedError(error)) {
    return false;
  }
  const status = extractHttpStatusCode(error);
  return status !== null && COLD_START_STATUS_CODES.has(status);
}

/**
 * Política global de reintentos de TanStack Query:
 * - Jamás reintenta errores 4xx del cliente (400, 401, 403, 404, 409, 422, 423, 429)
 *   para evitar cascadas contra túneles/NAT cuando existe un bloqueo RBAC o cuota 429.
 * - Jamás reintenta `503 PUBLIC_ACCESS_RESTRICTED` cuando el acceso público está apagado.
 * - Ante `502`/`503`/`504` (despertar en frío de Render/Neon) permite hasta 3 reintentos acotados.
 * - Permite máximo 1 reintento en errores transitorios de red, 408 u otros 5xx.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (isPublicAccessRestrictedError(error)) {
    return false;
  }

  const status = extractHttpStatusCode(error);
  if (status !== null && status >= 400 && status < 500 && status !== 408) {
    return false;
  }

  if (status !== null && COLD_START_STATUS_CODES.has(status)) {
    return failureCount < 3;
  }

  return failureCount < 1;
}

/**
 * Calcula backoff exponencial acotado para reintentos de TanStack Query (`2s -> 4s -> 8s` en cold start).
 */
export function getQueryRetryDelay(attemptIndex: number, error: unknown): number {
  const safeAttempt = Math.max(0, attemptIndex);
  if (isColdStartError(error)) {
    return Math.min(8_000, 2_000 * 2 ** safeAttempt);
  }
  return Math.min(4_000, 1_000 * 2 ** safeAttempt);
}
