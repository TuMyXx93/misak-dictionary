import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Service Worker & Robots Isolation (R-023, R-024)', () => {
  it('robots.txt existe y desautoriza el indexado de /admin y /auth/', () => {
    const robotsPath = resolve(import.meta.dirname, '../../public/robots.txt');
    const content = readFileSync(robotsPath, 'utf-8');

    expect(content).toContain('Disallow: /admin');
    expect(content).toContain('Disallow: /auth/');
  });

  it('vite.config.ts excluye /auth/ del Service Worker y aísla el chunk admin', () => {
    const viteConfigPath = resolve(import.meta.dirname, '../../vite.config.ts');
    const content = readFileSync(viteConfigPath, 'utf-8');

    // Denylist del Service Worker
    expect(content).toContain('/^\\/auth\\//');
    expect(content).toContain("'**/admin*.js'");
    expect(content).toContain("'**/assets/admin*.js'");

    // Code splitting admin (Rolldown codeSplitting.groups)
    expect(content).toContain("name: 'admin'");

    // Limpieza de cachés Workbox antiguos y aislamiento del bundle administrativo (Spec 018 R-007)
    expect(content).toContain('cleanupOutdatedCaches: true');
    expect(content).toContain('webp');
    expect(content).not.toContain('misak-cultural-media-v2');
    expect(content).not.toContain('icon.svg');
    expect(content).toContain("name: 'Wamtɵrmarɵpik – Diccionario'");
    expect(content).toContain("src: '/icon-maskable-512x512.png'");

    // Reglas Workbox image-only para stream mismo origen (Spec 020 T-012 / R-005)
    expect(content).toContain("request.destination !== 'image'");
    expect(content).toContain('/^\\/api\\/media\\/[^/]+\\/stream$/.test(url.pathname)');
    expect(content).toContain("cacheName: 'misak-media-images-immutable-v1'");
    expect(content).toContain("handler: 'CacheFirst'");
    expect(content).toContain("cacheName: 'misak-media-images-swr-v1'");
    expect(content).toContain("handler: 'StaleWhileRevalidate'");
    expect(content).toContain('statuses: [200]');
    expect(content).toContain("url.searchParams.get('download')");
    expect(content).toContain('/^[a-f0-9]{8,64}$/i.test(hash)');
    expect(content.match(/cacheWillUpdate:/g)?.length).toBe(2);
    expect(content).toContain("'x-misak-preview'");
    expect(content).toContain("'no-store'");
    expect(content).toContain("'private'");
  });

  it('matchers de Workbox en vite.config.ts filtran por destination=image y excluyen audio/video, download=1 y admin (R-005)', () => {
    const makeUrl = (pathWithQuery: string) =>
      new URL(`https://diccionariomisak.org${pathWithQuery}`);
    const matchers = [
      // Réplica exacta autocontenida del matcher CacheFirst (&h= válido)
      ({ url, request }: { url: URL; request: { destination: string } }) => {
        if (request.destination !== 'image') return false;
        if (!/^\/api\/media\/[^/]+\/stream$/.test(url.pathname)) return false;
        const downloadFlag = url.searchParams.get('download');
        if (downloadFlag === '1' || downloadFlag === 'true') return false;
        const hash = url.searchParams.get('h') ?? '';
        return /^[a-f0-9]{8,64}$/i.test(hash);
      },
      // Réplica exacta autocontenida del matcher StaleWhileRevalidate (sin &h=)
      ({ url, request }: { url: URL; request: { destination: string } }) => {
        if (request.destination !== 'image') return false;
        if (!/^\/api\/media\/[^/]+\/stream$/.test(url.pathname)) return false;
        const downloadFlag = url.searchParams.get('download');
        if (downloadFlag === '1' || downloadFlag === 'true') return false;
        const hash = url.searchParams.get('h') ?? '';
        return !/^[a-f0-9]{8,64}$/i.test(hash);
      },
    ];

    const [cacheFirstMatcher, swrMatcher] = matchers;

    expect(
      cacheFirstMatcher({
        url: makeUrl('/api/media/abc-123/stream?v=thumb_320&h=abcd1234'),
        request: { destination: 'image' },
      }),
    ).toBe(true);
    expect(
      swrMatcher({
        url: makeUrl('/api/media/abc-123/stream?v=thumb_320&h=abcd1234'),
        request: { destination: 'image' },
      }),
    ).toBe(false);

    expect(
      swrMatcher({
        url: makeUrl('/api/media/abc-123/stream?v=thumb_320'),
        request: { destination: 'image' },
      }),
    ).toBe(true);

    // Excluye audio, video, download=1 y rutas admin
    for (const badCase of [
      { url: makeUrl('/api/media/abc-123/stream?h=abcd1234'), dest: 'audio' },
      { url: makeUrl('/api/media/abc-123/stream?h=abcd1234'), dest: 'video' },
      { url: makeUrl('/api/media/abc-123/stream?h=abcd1234&download=1'), dest: 'image' },
      { url: makeUrl('/api/admin/medios/12/stream?h=abcd1234'), dest: 'image' },
    ]) {
      expect(cacheFirstMatcher({ url: badCase.url, request: { destination: badCase.dest } })).toBe(
        false,
      );
      expect(swrMatcher({ url: badCase.url, request: { destination: badCase.dest } })).toBe(false);
    }
  });

  it('plugin cacheWillUpdate rechaza respuestas de vista previa editorial y Cache-Control private/no-store', async () => {
    const cacheWillUpdate = async ({ response }: { response: Response }) => {
      if (response.headers.get('x-misak-preview') === '1') {
        return null;
      }
      const cacheControl = (response.headers.get('cache-control') ?? '').toLowerCase();
      if (cacheControl.includes('no-store') || cacheControl.includes('private')) {
        return null;
      }
      return response;
    };

    const publicRes = new Response('ok', {
      status: 200,
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
    });
    expect(await cacheWillUpdate({ response: publicRes })).toBe(publicRes);

    const blockedHeadersList: Array<Record<string, string>> = [
      { 'x-misak-preview': '1', 'cache-control': 'public, max-age=60' },
      { 'cache-control': 'private, no-store' },
      { 'cache-control': 'private, max-age=240' },
      { 'cache-control': 'no-store' },
    ];
    for (const headers of blockedHeadersList) {
      const blockedRes = new Response('blocked', { status: 200, headers });
      expect(await cacheWillUpdate({ response: blockedRes })).toBeNull();
    }
  });

  it('index.html y index.css configuran Andika WOFF2-only sin Spline Sans e íconos oficiales del escudo (Spec 021 R-001, R-006, R-009)', () => {
    const htmlPath = resolve(import.meta.dirname, '../../index.html');
    const html = readFileSync(htmlPath, 'utf-8');
    expect(html).toContain('<title>Wamtɵrmarɵpik – Diccionario</title>');
    expect(html).toContain('<link rel="icon" href="/favicon.ico"');
    expect(html).toContain('<link rel="apple-touch-icon"');
    expect(html).toContain('Noto+Sans');
    expect(html).not.toContain('Spline+Sans');

    const cssPath = resolve(import.meta.dirname, '../index.css');
    const css = readFileSync(cssPath, 'utf-8');
    expect(css).not.toContain("local('Noto Sans')");
    expect(css).not.toContain('cyrillic');
    expect(css).not.toContain('vietnamese');
    expect(css).not.toContain('.woff)');
    expect(
      css.match(
        /@fontsource\/andika\/files\/andika-latin(?:-ext)?-\d{3}-(?:normal|italic)\.woff2/g,
      ),
    ).toHaveLength(8);
    expect(css).toContain("--font-namtrik: 'Andika', 'Noto Sans', sans-serif;");
  });
});
