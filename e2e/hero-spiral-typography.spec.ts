import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

interface RectBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const VIEWPORTS = [
  { name: 'desktop-1440x900', width: 1440, height: 900, expectIconOnly: false },
  { name: 'desktop-1280x720', width: 1280, height: 720, expectIconOnly: false },
  { name: 'desktop-1024x768', width: 1024, height: 768, expectIconOnly: false },
  { name: 'tablet-768x1024', width: 768, height: 1024, expectIconOnly: false },
  { name: 'mobile-portrait-390x844', width: 390, height: 844, expectIconOnly: false },
  { name: 'mobile-portrait-375x667', width: 375, height: 667, expectIconOnly: false },
  { name: 'mobile-landscape-667x375', width: 667, height: 375, expectIconOnly: true },
  { name: 'mobile-landscape-800x360', width: 800, height: 360, expectIconOnly: true },
] as const;

const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

function rectsOverlap(a: RectBox, b: RectBox): boolean {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

test.describe('Spec 021 — Tipografía Andika, Cursivas, Espiral Cosmovisión Misak y Escudo', () => {
  for (const vp of VIEWPORTS) {
    test(`espiral sin colisiones, sin recortes y tap targets >= 48px en ${vp.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      const stage = page.locator('#inicio [data-spiral-mode]');
      await stage.waitFor({ state: 'visible' });

      const nodes = page.locator('#inicio button[aria-label^="Explorar campo "]');
      await expect(nodes).toHaveCount(6);

      if (vp.expectIconOnly) {
        await expect(stage).toHaveAttribute('data-spiral-mode', 'icon-only');
      } else {
        await expect(stage).not.toHaveAttribute('data-spiral-mode', 'icon-only');
      }

      const stageBox = await stage.boundingBox();
      expect(stageBox).not.toBeNull();
      const pathD =
        (await stage.locator('[data-testid="misak-spiral-svg"] path').getAttribute('d')) ?? '';
      const pathVertices: Array<{ x: number; y: number }> = [];
      for (const m of pathD.matchAll(/([ML])\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)) {
        pathVertices.push({ x: Number.parseFloat(m[2]), y: Number.parseFloat(m[3]) });
      }
      expect(pathVertices.length).toBeGreaterThanOrEqual(30);

      const headingBox = await page.locator('#inicio h1').boundingBox();
      expect(headingBox).not.toBeNull();

      const searchTrigger = page.getByRole('button', { name: /Abrir buscador global/i });
      const searchBox = (await searchTrigger.isVisible())
        ? await searchTrigger.boundingBox()
        : null;

      const nodeBoxes: RectBox[] = [];
      for (let i = 0; i < 6; i += 1) {
        const node = nodes.nth(i);
        const box = await node.boundingBox();
        expect(box, `Nodo ${i} sin boundingBox en ${vp.name}`).not.toBeNull();
        if (!box) continue;

        expect(box.width, `Nodo ${i} width < 48px en ${vp.name}`).toBeGreaterThanOrEqual(48);
        expect(box.height, `Nodo ${i} height < 48px en ${vp.name}`).toBeGreaterThanOrEqual(48);
        expect(box.x, `Nodo ${i} recortado izquierda en ${vp.name}`).toBeGreaterThanOrEqual(0);
        expect(box.y, `Nodo ${i} recortado arriba en ${vp.name}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `Nodo ${i} recortado derecha en ${vp.name}`).toBeLessThanOrEqual(
          vp.width + 1,
        );
        expect(box.y + box.height, `Nodo ${i} recortado abajo en ${vp.name}`).toBeLessThanOrEqual(
          vp.height + 1,
        );

        if (headingBox) {
          expect(rectsOverlap(box, headingBox), `Nodo ${i} solapa con <h1> en ${vp.name}`).toBe(
            false,
          );
        }

        if (searchBox) {
          expect(
            rectsOverlap(box, searchBox),
            `Nodo ${i} solapa con buscador flotante en ${vp.name}`,
          ).toBe(false);
        }

        const labelText = (await node.innerText()).trim();
        if (vp.expectIconOnly) {
          expect(labelText).toBe('');
        } else {
          expect(
            labelText.length,
            `Etiqueta Namtrik vacía en nodo ${i} (${vp.name})`,
          ).toBeGreaterThan(0);
        }

        // Verificar que la curva SVG pasa exactamente por el centro visual del ícono de cada nodo
        const iconBox = vp.expectIconOnly ? box : await node.locator('div').first().boundingBox();
        if (stageBox && iconBox) {
          const renderedCenterX = iconBox.x + iconBox.width / 2 - stageBox.x;
          const renderedCenterY = iconBox.y + iconBox.height / 2 - stageBox.y;
          const minDeviation = Math.min(
            ...pathVertices.map((v) => Math.hypot(renderedCenterX - v.x, renderedCenterY - v.y)),
          );
          expect(minDeviation, `Desvío SVG en nodo ${i} (${vp.name})`).toBeLessThanOrEqual(2.5);
          if (i === 0) {
            expect(
              Math.hypot(renderedCenterX - pathVertices[0].x, renderedCenterY - pathVertices[0].y),
              `Inicio SVG distinto de Ya en ${vp.name}`,
            ).toBeLessThanOrEqual(2.5);
          }
          if (i === 5) {
            const lastV = pathVertices[pathVertices.length - 1];
            expect(
              Math.hypot(renderedCenterX - lastV.x, renderedCenterY - lastV.y),
              `Cierre SVG distinto de Namui nu pirɵ en ${vp.name}`,
            ).toBeLessThanOrEqual(2.5);
          }
        }

        nodeBoxes.push(box);
      }

      for (let i = 0; i < nodeBoxes.length; i += 1) {
        for (let j = i + 1; j < nodeBoxes.length; j += 1) {
          expect(
            rectsOverlap(nodeBoxes[i], nodeBoxes[j]),
            `Colisión entre nodos ${i} y ${j} en ${vp.name}`,
          ).toBe(false);
        }
      }
    });
  }

  test('sentido horario de la espiral, trazo SVG ligero, título "Wamtɵrmarɵpik – Diccionario", fuente Andika, carrusel de 3 controles y Escudo íntegro', async ({
    page,
  }) => {
    // Interceptar slides de portada para validar carrusel sin puntos paginadores y anuncio SR
    await page.route('**/api/dictionary/home-hero', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          config: {
            autoRotateEnabled: false,
            intervalSeconds: 8,
            transitionDurationMs: 400,
            transitionStyle: 'crossfade',
            pauseOnHoverOrFocus: true,
            showIndicators: true,
            showCreditsChip: false,
          },
          slides: [
            {
              id: 'e2e-slide-1',
              slideId: '1',
              orden: 0,
              uuid: '11111111-1111-4111-8111-111111111111',
              altText: 'Paisaje Misak 1',
              anchoPx: 1600,
              altoPx: 900,
              focalX: 50,
              focalY: 50,
              mobileFocalX: 50,
              mobileFocalY: 50,
              scrimIntensity: 'medio',
              tituloCortoNamtrik: null,
              tituloCortoEspanol: null,
              fallbackUrl: '/brand/bandera-misak.webp',
              variants: [],
              creditos: {
                autor: 'Archivo Misak',
                variante: null,
                licencia: null,
                descripcionNamtrik: null,
                descripcionEspanol: null,
              },
            },
            {
              id: 'e2e-slide-2',
              slideId: '2',
              orden: 1,
              uuid: '22222222-2222-4222-8222-222222222222',
              altText: 'Paisaje Misak 2',
              anchoPx: 1600,
              altoPx: 900,
              focalX: 50,
              focalY: 50,
              mobileFocalX: 50,
              mobileFocalY: 50,
              scrimIntensity: 'medio',
              tituloCortoNamtrik: null,
              tituloCortoEspanol: null,
              fallbackUrl: '/brand/escudo-misak.webp',
              variants: [],
              creditos: {
                autor: 'Archivo Misak',
                variante: null,
                licencia: null,
                descripcionNamtrik: null,
                descripcionEspanol: null,
              },
            },
          ],
        }),
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page).toHaveTitle('Wamtɵrmarɵpik – Diccionario');

    const spiralSvg = page.getByTestId('misak-spiral-svg');
    await expect(spiralSvg).toBeVisible();
    const pathEl = spiralSvg.locator('path');
    await expect(pathEl).toHaveAttribute('fill', 'none');
    await expect(pathEl).toHaveAttribute('vector-effect', 'non-scaling-stroke');

    // Sin texto castellano visible en nodos del Hero y sentido horario desde Ya
    const stageText = await page.locator('#inicio [data-spiral-mode]').innerText();
    expect(stageText).toContain('Ya');
    expect(stageText).toContain('Namui nu pirɵ');
    expect(stageText).not.toContain('La casa');
    expect(stageText).not.toContain('Nuestro territorio');

    const nodes = page.locator('#inicio button[aria-label^="Explorar campo "]');
    const yaBox = await nodes.nth(0).boundingBox();
    const yaTulBox = await nodes.nth(1).boundingBox();
    const traTulBox = await nodes.nth(2).boundingBox();
    const kauBox = await nodes.nth(3).boundingBox();
    const tusBox = await nodes.nth(4).boundingBox();
    const namuiBox = await nodes.nth(5).boundingBox();

    expect(yaBox && yaTulBox && traTulBox && kauBox && tusBox && namuiBox).toBeTruthy();
    if (yaBox && yaTulBox && traTulBox && kauBox && tusBox && namuiBox) {
      expect(yaTulBox.y).toBeGreaterThan(yaBox.y);
      expect(traTulBox.x).toBeLessThan(yaBox.x);
      expect(kauBox.x).toBeLessThan(yaBox.x);
      expect(kauBox.y).toBeLessThan(yaBox.y);
      expect(tusBox.x).toBeGreaterThan(yaBox.x);
      expect(tusBox.y).toBeLessThan(yaBox.y);
      expect(namuiBox.x).toBeGreaterThan(yaBox.x);
    }

    // Exactamente 3 botones de carrusel (sin puntos paginadores) y anuncio SR
    const carouselControls = page.getByRole('group', { name: /Controles de imágenes del Hero/i });
    await expect(carouselControls.locator('button')).toHaveCount(3);
    await expect(page.getByRole('button', { name: /Mostrar imagen/i })).toHaveCount(0);
    await page.getByRole('button', { name: 'Siguiente imagen del hero' }).click();
    await expect(carouselControls.locator('output[aria-live="polite"]')).toHaveText(
      'Imagen 2 de 2',
    );

    // Fuente Andika cargada en document.fonts
    const loadedFonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replace(/['"]/g, ''));
    });
    expect(loadedFonts).toContain('Andika');

    // Asegurar que las tarjetas de #simbolos hayan completado su transición whileInView antes de axe-core
    await page.locator('#simbolos').scrollIntoViewIfNeeded();
    await expect(page.locator('#simbolos article').last()).toHaveCSS('opacity', '1');

    // Verificar Escudo oficial visible con naturalWidth > 0 al desplazarse a Créditos
    await page.locator('#creditos').scrollIntoViewIfNeeded();
    const escudoImg = page.locator('img[src*="escudo-misak"]').first();
    await escudoImg.waitFor({ state: 'visible' });
    const escudoLoaded = await escudoImg.evaluate(
      (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
    );
    expect(escudoLoaded).toBe(true);

    // Auditoría WCAG 2.2 AA en portada desktop
    const axeHome = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
    const severeHome = axeHome.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeHome).toEqual([]);
  });

  test('jerarquía Namtrik > Castellano en móvil 375px, cursivas <i lang="gum"> / <i lang="la">, abreviaturas en cursiva y WCAG 2.2 AA', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/campos/tusrmera');

    const firstRow = page.locator('[id^="term-"]').first();
    await firstRow.waitFor({ state: 'visible' });

    // Verificar jerarquía tipográfica Namtrik > Castellano y uso de Andika
    const hierarchy = await firstRow.evaluate((row) => {
      const lema = row.querySelector('span[lang="gum"]') as HTMLElement | null;
      const gloss = row.querySelector(':scope > div > div:nth-child(2) > p') as HTMLElement | null;
      if (!lema || !gloss) return null;
      const lemaStyle = getComputedStyle(lema);
      const glossStyle = getComputedStyle(gloss);
      return {
        lemaSize: Number.parseFloat(lemaStyle.fontSize),
        glossSize: Number.parseFloat(glossStyle.fontSize),
        lemaFont: lemaStyle.fontFamily,
      };
    });

    expect(hierarchy).not.toBeNull();
    if (hierarchy) {
      expect(hierarchy.lemaSize).toBeGreaterThan(hierarchy.glossSize);
      expect(hierarchy.lemaFont).toContain('Andika');
    }

    // Verificar abreviaturas en cursiva real y nombres científicos <i lang="la">
    const abbrStyle = await page
      .locator('[id^="term-"] button[aria-label*=": "]')
      .first()
      .evaluate((el) => getComputedStyle(el).fontStyle);
    expect(abbrStyle).toBe('italic');

    const latinCount = await page.locator('i[lang="la"]').count();
    expect(latinCount).toBeGreaterThan(0);

    // Verificar región viva sin "Misak Dictionary"
    const liveAnnouncement = await page.locator('output[aria-live="polite"]').first().innerText();
    expect(liveAnnouncement).toContain('Wamtɵrmarɵpik – Diccionario');
    expect(liveAnnouncement).not.toContain('Misak Dictionary');

    // Verificar cursivas culturales reales <i lang="gum"> en /campos/ya
    await page.goto('/campos/ya');
    await page.locator('main h1').waitFor({ state: 'visible' });
    const gumInlineCount = await page.locator('p i[lang="gum"]').count();
    expect(gumInlineCount).toBeGreaterThan(0);

    await page.goto('/campos/tusrmera');
    await page.locator('[id^="term-"]').first().waitFor({ state: 'visible' });

    // Auditoría WCAG 2.2 AA en /campos/tusrmera móvil
    const axeField = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
    const severeField = axeField.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeField).toEqual([]);
  });
});
