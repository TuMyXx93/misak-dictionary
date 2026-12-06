import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './helpers/testUtils.ts';

const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function assertZeroCriticalOrSeriousViolations(
  page: import('@playwright/test').Page,
  routeLabel: string,
): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  if (severe.length > 0) {
    console.error(
      `[Axe WCAG 2.2 AA] Violations in ${routeLabel}:`,
      JSON.stringify(severe, null, 2),
    );
  }
  expect(severe, `Violaciones critical/serious WCAG 2.2 AA en ${routeLabel}`).toEqual([]);
}

test.describe('WCAG 2.2 AA Accessibility Audit with axe-core (Spec 020 T-018 / R-008)', () => {
  test('0 violaciones críticas o serias en /, constelación 6 nodos, /campos, /campos/tusrmera, diálogo de búsqueda "ɵ" y /admin', async ({
    page,
  }) => {
    // 1. Portada y constelación de 6 nodos
    await page.goto('/');
    await page.locator('#inicio h1').waitFor({ state: 'visible' });
    const constellationNodes = page.locator('#inicio button[aria-label^="Explorar campo "]');
    await expect(constellationNodes).toHaveCount(6);
    await assertZeroCriticalOrSeriousViolations(page, '/ (incl. constelación 6 nodos)');

    // 2. Diálogo global <dialog> con grafema Namtrik 'ɵ'
    await page.keyboard.press('Control+k');
    const searchInput = page.locator('#global-dictionary-search');
    await searchInput.waitFor({ state: 'visible' });
    await searchInput.fill('ɵ');
    await page.locator('[role="listbox"] [role="option"]').first().waitFor({ state: 'visible' });
    await assertZeroCriticalOrSeriousViolations(page, '<dialog> búsqueda global ("ɵ")');
    await page.keyboard.press('Escape');
    await expect(searchInput).toBeHidden();

    // 3. Catálogo /campos
    await page.goto('/campos');
    await page.getByRole('heading', { level: 1, name: 'Campos semánticos' }).waitFor();
    await page.getByText('Tusrmera').waitFor();
    await assertZeroCriticalOrSeriousViolations(page, '/campos');

    // 4. Campo /campos/tusrmera
    await page.goto('/campos/tusrmera');
    await page.locator('[id^="term-"]').first().waitFor({ state: 'visible' });
    await assertZeroCriticalOrSeriousViolations(page, '/campos/tusrmera');

    // 5. Vista autenticada /admin
    await loginAsAdmin(page);
    await assertZeroCriticalOrSeriousViolations(page, '/admin');
  });
});
