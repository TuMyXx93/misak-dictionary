import { expect, test } from '@playwright/test';
import {
  enableSlow3G,
  installClsObserver,
  readAndResetCls,
  readE2eState,
} from './helpers/testUtils.ts';

test.describe('Media Performance WebP & CLS < 0.1 under Slow 3G (Spec 020 T-018 / R-008)', () => {
  test('carga WebP mismo origen 200 OK sin descargas duplicadas y mantiene CLS < 0.1 en /, /campos y /campos/tusrmera', async ({
    page,
  }) => {
    const state = readE2eState();
    const heroVariants = state.variantUrls;

    // Inyectar el slide ratificado efímero creado en PG local para que / solicite WebP reales mismo origen
    await page.route('**/api/dictionary/home-hero*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'cache-control': 'public, max-age=60, stale-while-revalidate=300',
        },
        body: JSON.stringify({
          config: {
            autoRotateEnabled: false,
            intervalSeconds: 8,
            transitionDurationMs: 700,
            transitionStyle: 'fade',
            pauseOnHoverOrFocus: true,
            showIndicators: true,
            showCreditsChip: true,
          },
          slides: [
            {
              id: state.mediaId,
              slideId: 'e2e-slide-1',
              orden: 0,
              uuid: state.mediaUuid,
              altText: 'Paisaje de prueba E2E Misak',
              anchoPx: 1600,
              altoPx: 900,
              focalX: 50,
              focalY: 50,
              mobileFocalX: 50,
              mobileFocalY: 50,
              scrimIntensity: 'medio',
              tituloCortoNamtrik: null,
              tituloCortoEspanol: null,
              fallbackUrl: state.fallbackUrl,
              variants: heroVariants,
              creditos: {
                autor: 'Prueba E2E',
                variante: null,
                licencia: 'Propiedad Intelectual Colectiva del Pueblo Misak',
                descripcionNamtrik: null,
                descripcionEspanol: null,
              },
            },
          ],
        }),
      });
    });

    await installClsObserver(page);
    await enableSlow3G(page);

    const mediaResponses: Array<{ url: string; status: number; contentType: string }> = [];
    page.on('response', (response) => {
      const url = response.url();
      if (url.includes(`/api/media/${state.mediaUuid}/stream`)) {
        mediaResponses.push({
          url,
          status: response.status(),
          contentType: response.headers()['content-type'] ?? '',
        });
      }
    });

    const homeStart = Date.now();
    await page.goto('/');
    const heroImg = page.locator('#inicio img[alt="Paisaje de prueba E2E Misak"]');
    await heroImg.waitFor({ state: 'visible' });
    await page.waitForFunction(() => {
      const img = document.querySelector<HTMLImageElement>(
        '#inicio img[alt="Paisaje de prueba E2E Misak"]',
      );
      return Boolean(img?.complete && img.naturalWidth > 0);
    });
    const homeLoadMs = Date.now() - homeStart;

    const homeCls = await readAndResetCls(page);
    console.info(`[E2E Slow 3G] / loaded in ${homeLoadMs}ms, CLS=${homeCls.toFixed(4)}`);

    expect(mediaResponses.length).toBe(1);
    expect(mediaResponses[0]?.status).toBe(200);
    expect(mediaResponses[0]?.contentType).toContain('image/webp');
    expect(mediaResponses[0]?.url).toMatch(/\/api\/media\/[^/]+\/stream\?v=[^&]+&h=[a-f0-9]{8}/);
    expect(homeCls).toBeLessThan(0.1);

    // /campos
    await page.goto('/campos');
    await page.getByRole('heading', { level: 1, name: 'Campos semánticos' }).waitFor();
    await page.getByText('Tusrmera').waitFor();
    const camposCls = await readAndResetCls(page);
    console.info(`[E2E Slow 3G] /campos CLS=${camposCls.toFixed(4)}`);
    expect(camposCls).toBeLessThan(0.1);

    // /campos/tusrmera (renderizado inmediato sin stagger)
    const tusrmeraStart = Date.now();
    await page.goto('/campos/tusrmera');
    await page.locator('[id^="term-"]').first().waitFor({ state: 'visible' });
    const tusrmeraMs = Date.now() - tusrmeraStart;
    const tusrmeraCount = await page.locator('[id^="term-"]').count();
    const tusrmeraCls = await readAndResetCls(page);
    console.info(
      `[E2E Slow 3G] /campos/tusrmera rendered ${tusrmeraCount} terms in ${tusrmeraMs}ms, CLS=${tusrmeraCls.toFixed(4)}`,
    );

    expect(tusrmeraCount).toBeGreaterThan(0);
    expect(tusrmeraCls).toBeLessThan(0.1);
  });
});

async function assertLightboxNotClippedByContentVisibility(
  page: import('@playwright/test').Page,
  viewport: { width: number; height: number },
): Promise<void> {
  const state = readE2eState();
  await page.setViewportSize(viewport);

  await page.route('**/api/dictionary/semantic-fields/slug/tusrmera*', async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as {
      sentidos?: Array<{ id: string; medios?: unknown[] }>;
    };
    if (Array.isArray(json.sentidos) && json.sentidos.length > 0 && json.sentidos[0]) {
      json.sentidos[0].medios = [
        {
          uuid: state.mediaUuid,
          tipo: 'imagen',
          proposito: 'ilustracion_cultural',
          mimetype: 'image/jpeg',
          streamUrl: state.fallbackUrl,
          anchoPx: 1600,
          altoPx: 900,
          hablanteAutor: 'Prueba E2E',
          descripcionEspanol: 'Ilustración E2E dentro de TermList',
          descripcionNamtrik: 'Muin tusr',
          licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
          variantes: state.variantUrls.map((v) => ({
            perfil: v.perfil,
            anchoPx: v.width,
            hashPrefix: new URL(`http://local${v.url}`).searchParams.get('h') ?? '',
            url: v.url,
          })),
        },
      ];
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(json),
    });
  });

  await page.goto('/campos/tusrmera');
  const firstRowItem = page.locator('.misak-term-row-item').first();
  await firstRowItem.waitFor({ state: 'visible' });

  // Confirmar que content-visibility: auto sigue activo en las filas de TermList
  const contentVisibility = await firstRowItem.evaluate(
    (el) => window.getComputedStyle(el).contentVisibility,
  );
  expect(contentVisibility).toBe('auto');

  const rowBox = await firstRowItem.boundingBox();
  expect(rowBox).not.toBeNull();

  const thumbBtn = firstRowItem.locator('button[aria-label^="Abrir ilustración cultural"]').first();
  await thumbBtn.waitFor({ state: 'visible' });
  await thumbBtn.click();

  const dialog = page.locator('dialog.misak-lightbox-backdrop');
  await dialog.waitFor({ state: 'visible' });

  // Confirmar que el portal está en document.body y fuera de .misak-term-row-item
  const portalCheck = await dialog.evaluate((el) => ({
    parentIsBody: el.parentElement === document.body,
    insideRowItem: Boolean(el.closest('.misak-term-row-item')),
    isOpen: (el as HTMLDialogElement).open,
  }));
  expect(portalCheck.parentIsBody).toBe(true);
  expect(portalCheck.insideRowItem).toBe(false);
  expect(portalCheck.isOpen).toBe(true);

  const dialogBox = await dialog.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox?.width ?? 0).toBeGreaterThanOrEqual(viewport.width - 2);
  expect(dialogBox?.height ?? 0).toBeGreaterThanOrEqual(viewport.height - 2);
  expect(dialogBox?.height ?? 0).toBeGreaterThan(rowBox?.height ?? 0);

  await page.waitForFunction(() => {
    const img = document.querySelector<HTMLImageElement>('dialog.misak-lightbox-backdrop img');
    return Boolean(img?.complete && img.naturalWidth > 0);
  });

  const closeBtn = dialog.getByRole('button', { name: 'Cerrar visor de imagen cultural' });
  await expect(closeBtn).toBeVisible();
  const closeBox = await closeBtn.boundingBox();
  expect(closeBox).not.toBeNull();
  expect(closeBox?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect(closeBox?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect((closeBox?.x ?? 0) + (closeBox?.width ?? 0)).toBeLessThanOrEqual(viewport.width + 1);
  expect((closeBox?.y ?? 0) + (closeBox?.height ?? 0)).toBeLessThanOrEqual(viewport.height + 1);

  await closeBtn.click();
  await expect(dialog).toBeHidden();

  const scrollRestored = await page.evaluate(() => {
    const overflow = document.body.style.overflow;
    window.scrollTo({ top: 350, behavior: 'instant' });
    return {
      overflow,
      scrollY: window.scrollY,
    };
  });
  expect(scrollRestored.overflow).not.toBe('hidden');
  expect(scrollRestored.scrollY).toBeGreaterThan(100);
}

test.describe('CulturalMediaLightbox Portal Top-Layer en TermList (v0.7.1)', () => {
  test('abre a pantalla completa sin recorte de content-visibility y restaura scroll en Desktop (1280x800)', async ({
    page,
  }) => {
    await assertLightboxNotClippedByContentVisibility(page, { width: 1280, height: 800 });
  });

  test('abre a pantalla completa sin recorte de content-visibility y restaura scroll en Móvil (375x667)', async ({
    page,
  }) => {
    await assertLightboxNotClippedByContentVisibility(page, { width: 375, height: 667 });
  });
});

function buildSilentWavBuffer(durationSec = 1): Buffer {
  const sampleRate = 8000;
  const numSamples = sampleRate * durationSec;
  const buf = Buffer.alloc(44 + numSamples);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples, 40);
  buf.fill(128, 44);
  return buf;
}

test.describe('Reproducción de Audio en Móvil dentro de TermRow (P1)', () => {
  test('reproduce audio HTTP 206 Partial Content al tocar AudioPlayButton en viewport 375x667', async ({
    page,
  }) => {
    const wavBuffer = buildSilentWavBuffer(1);
    const audioUuid = 'e2e-audio-mobile';
    const streamStatuses: number[] = [];

    await page.setViewportSize({ width: 375, height: 667 });

    await page.route('**/api/dictionary/semantic-fields/slug/tusrmera*', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as {
        sentidos?: Array<{ id: string; medios?: unknown[] }>;
      };
      if (Array.isArray(json.sentidos) && json.sentidos[0]) {
        json.sentidos[0].medios = [
          {
            uuid: audioUuid,
            tipo: 'audio',
            proposito: 'pronunciacion_lema',
            mimetype: 'audio/wav',
            streamUrl: `/api/media/${audioUuid}/stream`,
            duracionSegundos: 1,
            hablanteAutor: 'Hablante E2E',
            varianteDialectal: 'Guambía',
            descripcionEspanol: 'Audio E2E móvil',
            licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
          },
        ];
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(json),
      });
    });

    await page.route(`**/api/media/${audioUuid}/stream*`, async (route) => {
      const request = route.request();
      const rangeHeader = await request.headerValue('range');
      if (rangeHeader) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
        const start = match ? Number(match[1]) : 0;
        const end = match?.[2]
          ? Math.min(Number(match[2]), wavBuffer.length - 1)
          : wavBuffer.length - 1;
        const slice = wavBuffer.subarray(start, end + 1);
        await route.fulfill({
          status: 206,
          contentType: 'audio/wav',
          headers: {
            'accept-ranges': 'bytes',
            'content-range': `bytes ${start}-${end}/${wavBuffer.length}`,
            'content-length': String(slice.length),
            'cache-control': 'public, max-age=3600',
          },
          body: slice,
        });
        return;
      }

      await route.fulfill({
        status: 206,
        contentType: 'audio/wav',
        headers: {
          'accept-ranges': 'bytes',
          'content-range': `bytes 0-${wavBuffer.length - 1}/${wavBuffer.length}`,
          'content-length': String(wavBuffer.length),
          'cache-control': 'public, max-age=3600',
        },
        body: wavBuffer,
      });
    });

    page.on('response', (response) => {
      if (response.url().includes(`/api/media/${audioUuid}/stream`)) {
        streamStatuses.push(response.status());
      }
    });

    await page.goto('/campos/tusrmera');
    const firstRowItem = page.locator('.misak-term-row-item').first();
    await firstRowItem.waitFor({ state: 'visible' });

    const audioBtn = firstRowItem.locator('button[aria-label*="pronunciación"]').first();
    await audioBtn.waitFor({ state: 'visible' });
    await audioBtn.click();

    await expect(audioBtn).toHaveAttribute('aria-pressed', 'true');
    expect(streamStatuses.some((status) => status === 206)).toBe(true);
  });
});
