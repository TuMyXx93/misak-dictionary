/**
 * Guarda fail-closed contra URLs con pooler de Neon (`-pooler.`) en scripts CLI
 * que abren transacciones interactivas o advisory locks (Spec 019 R-014).
 */

export class DirectDatabaseUrlRequiredError extends Error {
  constructor(
    readonly scriptName: string,
    readonly hostDetectado: string,
  ) {
    super(
      `[${scriptName}] Conexión rechazada: el host "${hostDetectado}" usa endpoint pooler de Neon (-pooler.). ` +
        'Los scripts de migración e importación requieren una conexión directa sin PgBouncer ' +
        '(exporta DATABASE_URL="$NEON_DIRECT_DATABASE_URL").',
    );
    this.name = 'DirectDatabaseUrlRequiredError';
  }
}

export function extraerHostDatabaseUrl(databaseUrl: string): string | null {
  try {
    const parsed = new URL(databaseUrl);
    return parsed.hostname || null;
  } catch {
    const match = /@([^/:?]+)/.exec(databaseUrl);
    return match?.[1] ?? null;
  }
}

export function esNeonPoolerUrl(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return false;
  const host = extraerHostDatabaseUrl(databaseUrl);
  if (host) {
    return host.toLowerCase().includes('-pooler.');
  }
  return databaseUrl.toLowerCase().includes('-pooler.');
}

/**
 * Valida antes de abrir cualquier transacción que la URL efectiva no apunte a un pooler de Neon.
 */
export function assertDirectDatabaseUrl(
  databaseUrl: string | undefined = process.env['DATABASE_URL'],
  scriptName = 'cli',
): void {
  if (!databaseUrl) {
    return;
  }
  if (esNeonPoolerUrl(databaseUrl)) {
    const host = extraerHostDatabaseUrl(databaseUrl) ?? '<desconocido>';
    throw new DirectDatabaseUrlRequiredError(scriptName, host);
  }
}
