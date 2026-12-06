import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loginAsAdmin, readE2eState } from './helpers/testUtils.ts';

const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function setPublicAccessViaSettingsUi(
  page: import('@playwright/test').Page,
  enabled: boolean,
): Promise<void> {
  await page.goto('/admin/ajustes');
  const toggle = page.getByRole('switch', { name: /acceso público al diccionario/i });
  await toggle.waitFor({ state: 'visible' });

  const currentChecked = await toggle.getAttribute('aria-checked');
  if (currentChecked === String(enabled)) {
    return;
  }

  await toggle.click();
  if (!enabled) {
    const confirmBtn = page.getByRole('button', { name: /sí, restringir acceso público/i });
    await confirmBtn.waitFor({ state: 'visible' });
    await confirmBtn.click();
  }

  await expect(toggle).toHaveAttribute('aria-checked', String(enabled));
}

test.describe('Control de Acceso Público + Vista Previa Editorial (v0.7.1)', () => {
  test('bloquea a anónimos con pantalla WCAG 2.2 AA y 503, permite vista previa editorial y restaura acceso al reactivar', async ({
    page,
    browser,
    baseURL,
  }) => {
    const state = readE2eState();
    await loginAsAdmin(page);

    try {
      // 1. Apagar acceso público desde /admin/ajustes con confirmación modal
      await setPublicAccessViaSettingsUi(page, false);

      // 2. Visitante anónimo en contexto aislado
      const anonContext = await browser.newContext({ baseURL });
      const anonPage = await anonContext.newPage();
      const anonRefreshCalls: string[] = [];
      anonPage.on('request', (req) => {
        if (req.url().includes('/auth/refresh')) {
          anonRefreshCalls.push(req.url());
        }
      });

      try {
        await anonPage.goto('/');
        await anonPage
          .getByRole('heading', { level: 1, name: /diccionario en revisión y actualización/i })
          .waitFor({ state: 'visible' });

        // Meta noindex presente y 0 llamadas inútiles a /auth/refresh
        await expect(anonPage.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
        expect(anonRefreshCalls).toHaveLength(0);

        // Auditoría WCAG 2.2 AA sobre la pantalla institucional restringida
        const axeResults = await new AxeBuilder({ page: anonPage })
          .withTags(WCAG_22_AA_TAGS)
          .analyze();
        const severe = axeResults.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious',
        );
        expect(severe).toEqual([]);

        // /admin/login permanece completamente accesible
        await anonPage.getByRole('link', { name: /acceso para el equipo editorial/i }).click();
        await anonPage.waitForURL(/\/admin\/login/);
        await expect(anonPage.getByRole('button', { name: 'Ingresar' })).toBeVisible();

        // API pública devuelve 503 PUBLIC_ACCESS_RESTRICTED + Cache-Control: no-store + Retry-After: 3600
        const apiDictRes = await anonContext.request.get('/api/dictionary/semantic-fields');
        expect(apiDictRes.status()).toBe(503);
        expect(apiDictRes.headers()['cache-control']).toBe('no-store');
        expect(apiDictRes.headers()['retry-after']).toBe('3600');
        expect(await apiDictRes.json()).toMatchObject({
          code: 'PUBLIC_ACCESS_RESTRICTED',
        });

        const apiMediaRes = await anonContext.request.get(`/api/media/${state.mediaUuid}/stream`);
        expect(apiMediaRes.status()).toBe(503);
        expect(apiMediaRes.headers()['cache-control']).toBe('no-store');
        expect(apiMediaRes.headers()['retry-after']).toBe('3600');

        // /api/public/status y /health nunca quedan bloqueados
        const statusRes = await anonContext.request.get('/api/public/status');
        expect(statusRes.status()).toBe(200);
        expect(statusRes.headers()['cache-control']).toBe('no-store');
        expect(await statusRes.json()).toMatchObject({
          publicAccessEnabled: false,
          previewAllowed: false,
        });

        const healthRes = await anonContext.request.get('http://127.0.0.1:3100/health');
        expect(healthRes.status()).toBe(200);
      } finally {
        await anonContext.close();
      }

      // 3. Editor autenticado puede previsualizar el diccionario con banner editorial y cabeceras private, no-store
      const previewApiResponses: Array<{
        url: string;
        cacheControl: string | undefined;
        previewHeader: string | undefined;
      }> = [];
      page.on('response', (res) => {
        if (res.url().includes('/api/dictionary/home-slots')) {
          previewApiResponses.push({
            url: res.url(),
            cacheControl: res.headers()['cache-control'],
            previewHeader: res.headers()['x-misak-preview'],
          });
        }
      });

      await page.goto('/');
      // Recargar para validar cookie misak_at Path=/api sin depender solo de memoria
      previewApiResponses.length = 0;
      await page.reload();

      const previewBanner = page.getByRole('complementary', {
        name: /aviso de vista previa editorial/i,
      });
      await previewBanner.waitFor({ state: 'visible' });
      await expect(previewBanner).toContainText(
        'Acceso público restringido — Vista previa activa para el equipo editorial',
      );
      await expect(page.locator('#inicio h1')).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

      await expect.poll(() => previewApiResponses.length).toBeGreaterThan(0);
      const lastPreviewRes = previewApiResponses[previewApiResponses.length - 1];
      expect(lastPreviewRes?.cacheControl).toBe('private, no-store');
      expect(lastPreviewRes?.previewHeader).toBe('1');

      // Volver a /admin desde el enlace directo del banner
      await previewBanner.getByRole('link', { name: /volver al panel \/admin/i }).click();
      await page.waitForURL(/\/admin/);

      // 4. Reactivar acceso público y confirmar acceso normal para visitantes anónimos
      await setPublicAccessViaSettingsUi(page, true);

      const restoredContext = await browser.newContext({ baseURL });
      const restoredPage = await restoredContext.newPage();
      try {
        await restoredPage.goto('/');
        await restoredPage.locator('#inicio h1').waitFor({ state: 'visible' });
        await expect(
          restoredPage.getByRole('complementary', { name: /aviso de vista previa editorial/i }),
        ).toHaveCount(0);

        const restoredApiRes = await restoredContext.request.get('/api/dictionary/home-slots');
        expect(restoredApiRes.status()).toBe(200);
      } finally {
        await restoredContext.close();
      }
    } finally {
      // Restaurar siempre PUBLIC_ACCESS_ENABLED = true incluso ante fallos intermedios
      await setPublicAccessViaSettingsUi(page, true).catch(() => {});
    }
  });
});
