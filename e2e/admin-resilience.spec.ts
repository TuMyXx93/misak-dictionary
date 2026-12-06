import { expect, test } from '@playwright/test';
import { enableSlow3G, loginAsAdmin } from './helpers/testUtils.ts';

test.describe('Admin Session Resilience & Cross-Tab Concurrency (Spec 020 T-018 / R-008)', () => {
  test('mantiene sesión y preserva formulario sin guardar ante 502 y corte abort en /auth/refresh bajo Slow 3G', async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto('/admin/sentidos/nuevo');

    await page.locator('#sentido-codigo').fill('E2E.TEMP.001');
    await page.locator('#sentido-nodo').fill('C1.S1.M1');
    await page.locator('#sentido-lema').fill('Mɵrɵk e2e borrador');
    await page.locator('#sentido-glosa').fill('Cambio sin guardar en prueba');

    await enableSlow3G(page);

    let sentidos401Count = 0;
    await page.route('**/api/admin/dictionary/sentidos*', async (route) => {
      if (route.request().method() === 'POST' && sentidos401Count === 0) {
        sentidos401Count += 1;
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 401, message: 'Token expirado simulado E2E' }),
        });
        return;
      }
      await route.continue();
    });

    let authMe401Count = 0;
    await page.route('**/auth/me', async (route) => {
      if (authMe401Count < 2) {
        authMe401Count += 1;
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 401,
            message: 'Token expirado simulado E2E (/auth/me)',
          }),
        });
        return;
      }
      await route.continue();
    });

    let refreshFailStep = 0;
    await page.route('**/auth/refresh', async (route) => {
      refreshFailStep += 1;
      if (refreshFailStep === 1) {
        await route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 502, message: 'Bad Gateway simulado E2E' }),
        });
        return;
      }
      if (refreshFailStep === 2) {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    // 1) Fallo 502 en /auth/refresh tras 401 transitorio
    await page.getByRole('button', { name: 'Crear sentido' }).click();

    const banner = page.locator('output', { hasText: /Conexión temporalmente inestable/i });
    await banner.waitFor({ state: 'visible' });
    expect(sentidos401Count).toBe(1);
    await expect(page).toHaveURL(/\/admin\/sentidos\/nuevo/);
    await expect(page.locator('#sentido-lema')).toHaveValue('Mɵrɵk e2e borrador');
    await expect(page.locator('#sentido-glosa')).toHaveValue('Cambio sin guardar en prueba');

    // 2) Segundo intento con corte de red abort('failed') vía "Reintentar" (/auth/me -> 401 -> /auth/refresh abort)
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect.poll(() => refreshFailStep).toBe(2);
    expect(authMe401Count).toBe(1);
    await expect(banner).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/sentidos\/nuevo/);
    await expect(page.locator('#sentido-lema')).toHaveValue('Mɵrɵk e2e borrador');
    await expect(page.locator('#sentido-glosa')).toHaveValue('Cambio sin guardar en prueba');

    // 3) Restaurar /auth/refresh y reconectar con botón "Reintentar" (segundo 401 en /auth/me -> refresh 200 OK)
    await page.unroute('**/auth/refresh');
    await page.unroute('**/api/admin/dictionary/sentidos*');
    const recoveryRefresh = page.waitForResponse(
      (res) => res.url().includes('/auth/refresh') && res.status() === 200,
    );
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await recoveryRefresh;
    await page.unroute('**/auth/me');

    await expect(banner).toBeHidden();
    await expect(page).toHaveURL(/\/admin\/sentidos\/nuevo/);
    await expect(page.locator('#sentido-lema')).toHaveValue('Mɵrɵk e2e borrador');
    await expect(page.locator('#sentido-glosa')).toHaveValue('Cambio sin guardar en prueba');
  });

  test('concurrencia bi-pestaña en mismo BrowserContext renueva con 200 OK sin 401 ni reuse_detected', async ({
    page,
    context,
  }) => {
    await loginAsAdmin(page);

    const page2 = await context.newPage();
    const refreshStatuses: number[] = [];

    context.on('response', (response) => {
      if (response.url().includes('/auth/refresh')) {
        refreshStatuses.push(response.status());
      }
    });

    await Promise.all([page.reload(), page2.goto('/admin/sentidos')]);

    await page.locator('#admin-main').waitFor({ state: 'visible' });
    await page2.locator('#admin-main').waitFor({ state: 'visible' });

    expect(page.url()).toMatch(/\/admin(?!\/login)/);
    expect(page2.url()).toMatch(/\/admin(?!\/login)/);
    expect(refreshStatuses.length).toBeGreaterThanOrEqual(1);
    expect(refreshStatuses).toContain(200);
    expect(refreshStatuses.filter((status) => status === 401)).toHaveLength(0);

    await page2.close();
  });
});
