import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAndAssertLocalDatabaseUrl } from './helpers/localDbGuard.ts';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(CURRENT_DIR, '..');
const BACKEND_ROOT = resolve(REPO_ROOT, 'apps/backend-service');

export default async function globalTeardown(): Promise<void> {
  const { databaseUrl } = resolveAndAssertLocalDatabaseUrl(REPO_ROOT);

  execFileSync('./node_modules/.bin/tsx', ['../../e2e/helpers/e2eSeed.ts', '--teardown'], {
    cwd: BACKEND_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
    },
  });
}
