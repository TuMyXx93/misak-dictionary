import { defineConfig, devices } from '@playwright/test';
import { resolveAndAssertLocalDatabaseUrl } from './e2e/helpers/localDbGuard.ts';

// Garantizar comunicación directa con servidores locales 127.0.0.1/localhost cuando exista proxy HTTP saliente
for (const key of ['NO_PROXY', 'no_proxy'] as const) {
  const existing = process.env[key]?.trim();
  const bypassHosts = '127.0.0.1,localhost,::1';
  process.env[key] = existing ? `${existing},${bypassHosts}` : bypassHosts;
}

// Guarda fail-closed obligatoria: aborta si existe conexión hacia Neon o BD remota
const { databaseUrl: localDatabaseUrl } = resolveAndAssertLocalDatabaseUrl(process.cwd());

const E2E_BACKEND_PORT = '3100';
const E2E_WEB_PORT = '4173';
const E2E_WEB_ORIGIN = `http://127.0.0.1:${E2E_WEB_PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: E2E_WEB_ORIGIN,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--no-proxy-server'],
        },
      },
    },
  ],
  webServer: [
    {
      command: 'node dist/server.js',
      cwd: 'apps/backend-service',
      url: `http://127.0.0.1:${E2E_BACKEND_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        DATABASE_URL: localDatabaseUrl,
        PORT: E2E_BACKEND_PORT,
        HOST: '127.0.0.1',
        CORS_ORIGIN: `${E2E_WEB_ORIGIN},http://localhost:${E2E_WEB_PORT},http://localhost:5173`,
        EDGE_PROXY_ENFORCE: 'false',
        STORAGE_DRIVER: 'local',
        MEDIA_DELIVERY_MODE: 'proxy',
        AUTH_RATE_LIMIT_MAX: '50',
        COOKIE_SAME_SITE: 'lax',
      },
    },
    {
      command: `./node_modules/.bin/vite preview --host 127.0.0.1 --port ${E2E_WEB_PORT} --strictPort`,
      cwd: 'apps/web-client',
      url: E2E_WEB_ORIGIN,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        VITE_PROXY_TARGET: `http://127.0.0.1:${E2E_BACKEND_PORT}`,
      },
    },
  ],
});
