/**
 * Clasificación unificada de errores transitorios de conexión/pool PostgreSQL / Prisma.
 */

const TRANSIENT_PRISMA_CODES = new Set(['P1001', 'P1002', 'P1017', 'P2024']);
const TRANSIENT_PG_CODES = new Set([
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08001',
  '08003',
  '08006',
  '08P01',
]);
const TRANSIENT_NODE_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ECONNREFUSED',
  'ENETUNREACH',
  'EAI_AGAIN',
]);
const TRANSIENT_MESSAGE_PATTERNS = [
  'connection terminated unexpectedly',
  'connection terminated due to connection timeout',
  'terminating connection due to administrator command',
  'server closed the connection unexpectedly',
  "can't reach database server",
  'timed out fetching a new connection from the connection pool',
  'remaining connection slots are reserved',
];

export const TRANSIENT_DATABASE_ERROR_BODY = {
  statusCode: 503,
  error: 'Service Unavailable',
  code: 'SERVICE_UNAVAILABLE',
  message:
    'No es posible conectar con la base de datos del sistema. Intente de nuevo en unos segundos.',
} as const;

function matchesTransientErrorNode(node: unknown): boolean {
  if (!node || typeof node !== 'object') {
    return false;
  }

  const record = node as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
  };

  if (record.name === 'PrismaClientInitializationError') {
    return true;
  }

  if (typeof record.code === 'string') {
    if (
      TRANSIENT_PRISMA_CODES.has(record.code) ||
      TRANSIENT_PG_CODES.has(record.code) ||
      TRANSIENT_NODE_CODES.has(record.code)
    ) {
      return true;
    }
  }

  if (typeof record.message === 'string') {
    const normalized = record.message.toLowerCase();
    if (TRANSIENT_MESSAGE_PATTERNS.some((pattern) => normalized.includes(pattern))) {
      return true;
    }
  }

  return false;
}

export function isTransientDatabaseError(error: unknown): boolean {
  const queue: Array<{ value: unknown; depth: number }> = [{ value: error, depth: 0 }];
  const visited = new Set<unknown>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || !current.value || typeof current.value !== 'object') {
      continue;
    }
    if (visited.has(current.value)) {
      continue;
    }
    visited.add(current.value);

    if (matchesTransientErrorNode(current.value)) {
      return true;
    }

    if (current.depth >= 3) {
      continue;
    }

    const nested = current.value as {
      cause?: unknown;
      originalError?: unknown;
      driverAdapterError?: { cause?: unknown };
    };

    if (nested.cause) {
      queue.push({ value: nested.cause, depth: current.depth + 1 });
    }
    if (nested.originalError) {
      queue.push({ value: nested.originalError, depth: current.depth + 1 });
    }
    if (nested.driverAdapterError?.cause) {
      queue.push({ value: nested.driverAdapterError.cause, depth: current.depth + 1 });
    }
  }

  return false;
}
