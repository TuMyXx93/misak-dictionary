import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'postgres']);

function readDatabaseUrlFromBackendEnv(repoRoot: string): string | undefined {
  const envPath = resolve(repoRoot, 'apps/backend-service/.env');
  if (!existsSync(envPath)) {
    return undefined;
  }

  const lines = readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!trimmed.startsWith('DATABASE_URL=')) continue;
    const rawValue = trimmed.slice('DATABASE_URL='.length).trim();
    if (
      (rawValue.startsWith('"') && rawValue.endsWith('"')) ||
      (rawValue.startsWith("'") && rawValue.endsWith("'"))
    ) {
      return rawValue.slice(1, -1).trim();
    }
    return rawValue;
  }
  return undefined;
}

/**
 * Guarda fail-closed obligatoria para E2E (Spec 020 T-017 / R-008):
 * Aborta inmediatamente si existe NEON_DIRECT_DATABASE_URL o si DATABASE_URL
 * apunta a neon.tech o a cualquier host que no sea PostgreSQL local.
 */
export function resolveAndAssertLocalDatabaseUrl(repoRoot: string = process.cwd()): {
  databaseUrl: string;
  host: string;
} {
  if (process.env.NEON_DIRECT_DATABASE_URL && process.env.NEON_DIRECT_DATABASE_URL.trim() !== '') {
    throw new Error(
      'ABORTED (fail-closed): NEON_DIRECT_DATABASE_URL no está permitida en pruebas E2E.',
    );
  }

  const databaseUrl =
    process.env.DATABASE_URL?.trim() || readDatabaseUrlFromBackendEnv(repoRoot)?.trim();

  if (!databaseUrl) {
    throw new Error(
      'ABORTED (fail-closed): DATABASE_URL local no está configurada ni presente en apps/backend-service/.env.',
    );
  }

  if (/neon\.tech/i.test(databaseUrl)) {
    throw new Error(
      'ABORTED (fail-closed): DATABASE_URL apunta a neon.tech. Las pruebas E2E solo pueden usar PostgreSQL local.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error('ABORTED (fail-closed): DATABASE_URL no es una URI válida.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_LOCAL_HOSTS.has(host)) {
    throw new Error(
      `ABORTED (fail-closed): Host "${host}" rechazado. Las pruebas E2E solo permiten PostgreSQL local (${Array.from(ALLOWED_LOCAL_HOSTS).join(', ')}).`,
    );
  }

  return { databaseUrl, host };
}
