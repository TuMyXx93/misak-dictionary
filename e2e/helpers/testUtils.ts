import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import type { E2eSeedState } from './e2eSeed.ts';

const STATE_PATH = resolve(process.cwd(), 'e2e/.e2e-state.json');

export function readE2eState(): E2eSeedState {
  if (!existsSync(STATE_PATH)) {
    throw new Error('Falta e2e/.e2e-state.json: global-setup de Playwright no se ejecutó.');
  }
  return JSON.parse(readFileSync(STATE_PATH, 'utf-8')) as E2eSeedState;
}

/**
 * Emula red Slow 3G vía CDP (`400 ms` latencia, `500 kbps` subida/bajada) en Chromium.
 */
export async function enableSlow3G(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 400,
    downloadThroughput: Math.floor((500 * 1024) / 8),
    uploadThroughput: Math.floor((500 * 1024) / 8),
    connectionType: 'cellular3g',
  });
}

export async function loginAsAdmin(page: Page): Promise<void> {
  const state = readE2eState();
  await page.goto('/admin/login');
  await page.locator('#identifier').fill(state.adminUsername);
  await page.locator('#password').fill(state.adminPassword);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL(/\/admin(?!\/login)/);
  await page.locator('#admin-main').waitFor({ state: 'visible' });
}

export async function installClsObserver(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const win = window as Window & { __misakCls?: number };
    win.__misakCls = 0;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const layoutEntry = entry as PerformanceEntry & {
          value?: number;
          hadRecentInput?: boolean;
        };
        if (!layoutEntry.hadRecentInput) {
          win.__misakCls = (win.__misakCls ?? 0) + (layoutEntry.value ?? 0);
        }
      }
    });
    observer.observe({ type: 'layout-shift', buffered: true });
  });
}

export async function readAndResetCls(page: Page): Promise<number> {
  return page.evaluate(() => {
    const win = window as Window & { __misakCls?: number };
    const value = Number(win.__misakCls ?? 0);
    win.__misakCls = 0;
    return value;
  });
}
