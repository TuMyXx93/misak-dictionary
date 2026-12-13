import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PagesProxyEnv } from '../../../_shared/proxy.ts';
import { handleMediaStream, isAllowedR2RedirectUrl, onRequest } from './stream.ts';

function createBaseEnv(overrides: Partial<PagesProxyEnv> = {}): PagesProxyEnv {
  return {
    BACKEND_ORIGIN: 'https://misak-api.onrender.com',
    EDGE_PROXY_SECRET: 'edge-secret-test',
    ...overrides,
  };
}

function createMemoryEdgeCache() {
  const entries = new Map<string, Response>();
  const match = vi.fn(async (req: Request) => {
    const hit = entries.get(req.url);
    return hit ? hit.clone() : undefined;
  });
  const put = vi.fn(async (req: Request, res: Response) => {
    entries.set(req.url, res.clone());
  });
  return { entries, match, put };
}

describe('Cloudflare Pages Function /api/media/[uuid]/stream (Spec 020 T-012 / R-005)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('isAllowedR2RedirectUrl (anti-SSRF)', () => {
    it('acepta URLs HTTPS válidas de *.r2.cloudflarestorage.com y hosts en lista blanca explícita', () => {
      const r2Url = isAllowedR2RedirectUrl(
        'https://bucket-name.account-placeholder.r2.cloudflarestorage.com/obj.webp?X-Amz-Signature=1',
      );
      expect(r2Url?.hostname).toBe('bucket-name.account-placeholder.r2.cloudflarestorage.com');

      const customUrl = isAllowedR2RedirectUrl(
        'https://media.diccionariomisak.org/path/img.webp',
        'cdn.example.org, media.diccionariomisak.org',
      );
      expect(customUrl?.hostname).toBe('media.diccionariomisak.org');
    });

    it('rechaza http:, credenciales en URL, puertos personalizados y hosts arbitrarios (SSRF)', () => {
      expect(
        isAllowedR2RedirectUrl('http://bucket.r2.cloudflarestorage.com/object.webp'),
      ).toBeNull();
      expect(
        isAllowedR2RedirectUrl('https://user:pass@bucket.r2.cloudflarestorage.com/object.webp'),
      ).toBeNull();
      expect(
        isAllowedR2RedirectUrl('https://bucket.r2.cloudflarestorage.com:8443/object.webp'),
      ).toBeNull();
      expect(isAllowedR2RedirectUrl('https://169.254.169.254/latest/meta-data')).toBeNull();
      expect(
        isAllowedR2RedirectUrl('https://evil.r2.cloudflarestorage.com.attacker.tld/a.webp'),
      ).toBeNull();
      expect(isAllowedR2RedirectUrl('not-a-url')).toBeNull();
    });
  });

  it('soporta pass-through limpio ante respuestas directas 200/206/304/404 del backend (modo local / E2E)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('WEBP_LOCAL', {
          status: 200,
          headers: {
            'content-type': 'image/webp',
            'cache-control': 'public, max-age=31536000, immutable',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response('PARTIAL_AUDIO', {
          status: 206,
          headers: {
            'content-type': 'audio/mpeg',
            'content-range': 'bytes 0-12/100',
            'accept-ranges': 'bytes',
          },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 304, headers: { etag: '"v1"' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Not found' }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        }),
      );

    const res200 = await handleMediaStream(
      {
        request: new Request(
          'https://web.pages.dev/api/media/uuid-1/stream?v=thumb_320&h=abcd1234',
        ),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(res200.status).toBe(200);
    expect(await res200.text()).toBe('WEBP_LOCAL');

    const res206 = await handleMediaStream(
      {
        request: new Request('https://web.pages.dev/api/media/uuid-2/stream', {
          headers: { range: 'bytes=0-12' },
        }),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(res206.status).toBe(206);
    expect(res206.headers.get('content-range')).toBe('bytes 0-12/100');

    const res304 = await handleMediaStream(
      {
        request: new Request('https://web.pages.dev/api/media/uuid-3/stream'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(res304.status).toBe(304);

    const res404 = await handleMediaStream(
      {
        request: new Request('https://web.pages.dev/api/media/uuid-4/stream'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(res404.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('resuelve 302 hacia R2 en mismo origen reenviando solo Range/If-Range/If-None-Match y aplicando immutable con &h=', async () => {
    const r2PresignedUrl =
      'https://misak-media.r2.cloudflarestorage.com/media/imagen/u1/thumb_320.webp?X-Amz-Signature=sig';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location: r2PresignedUrl,
            etag: '"hash-from-backend"',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: {
            'content-type': 'image/webp',
            'content-length': '4',
          },
        }),
      );

    const response = await handleMediaStream(
      {
        request: new Request(
          'https://diccionariomisak.org/api/media/uuid-img/stream?v=thumb_320&h=abcd1234',
          {
            headers: {
              cookie: 'misak_refresh=secret',
              authorization: 'Bearer admin-jwt',
              'x-misak-injected': 'evil',
              range: 'bytes=0-3',
              'if-range': '"hash-from-backend"',
              'if-none-match': '"other"',
            },
          },
        ),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(response.headers.get('accept-ranges')).toBe('bytes');
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(response.headers.get('etag')).toBe('"hash-from-backend"');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [r2Target, r2Init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(r2Target).toBe(r2PresignedUrl);
    expect(r2Init.redirect).toBe('manual');
    const forwardedHeaders = new Headers(r2Init.headers);
    expect(forwardedHeaders.get('range')).toBe('bytes=0-3');
    expect(forwardedHeaders.get('if-range')).toBe('"hash-from-backend"');
    expect(forwardedHeaders.get('if-none-match')).toBe('"other"');
    expect(forwardedHeaders.get('cookie')).toBeNull();
    expect(forwardedHeaders.get('authorization')).toBeNull();
    expect(forwardedHeaders.get('x-misak-edge-secret')).toBeNull();
    expect(forwardedHeaders.get('x-misak-injected')).toBeNull();
  });

  it('bloquea redirección 302 hacia destino SSRF con 502 INVALID_MEDIA_REDIRECT sin llamar al host malicioso', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'https://127.0.0.1/admin-secrets' },
      }),
    );

    const response = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/uuid-ssrf/stream'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );

    expect(response.status).toBe(502);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe('INVALID_MEDIA_REDIRECT');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('usa caches.default únicamente en GET 200 image/* sin Range ni download=1 y devuelve hit en segunda lectura', async () => {
    const edgeCache = createMemoryEdgeCache();
    vi.stubGlobal('caches', { default: edgeCache });
    const waitUntil = vi.fn((promise: Promise<unknown>) => promise);

    const r2Url = 'https://misak-media.r2.cloudflarestorage.com/media/imagen/u2/card_640.webp';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 307,
          headers: { location: r2Url },
        }),
      )
      .mockResolvedValueOnce(
        new Response('WEBP_CACHED_BYTES', {
          status: 200,
          headers: { 'content-type': 'image/webp' },
        }),
      );

    const first = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/uuid-cache/stream?v=card_640'),
        env: createBaseEnv(),
        waitUntil,
      },
      fetchMock as unknown as typeof fetch,
    );

    expect(first.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe(
      'public, max-age=3600, stale-while-revalidate=86400',
    );
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await (waitUntil.mock.results[0]?.value as Promise<unknown>);
    expect(edgeCache.put).toHaveBeenCalledTimes(1);

    // Segunda petición: hit directo en caches.default sin ir a backend ni R2
    const second = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/uuid-cache/stream?v=card_640'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(second.status).toBe(200);
    expect(await second.text()).toBe('WEBP_CACHED_BYTES');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('nunca cachea en caches.default respuestas 206, 403, 404, audio/video ni ?download=1', async () => {
    const edgeCache = createMemoryEdgeCache();
    vi.stubGlobal('caches', { default: edgeCache });

    const r2Url = 'https://misak-media.r2.cloudflarestorage.com/media/audio/a1.mp3';
    const fetchMock = vi
      .fn()
      // 1) 206 Partial Content
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: r2Url } }))
      .mockResolvedValueOnce(
        new Response('PARTIAL', {
          status: 206,
          headers: { 'content-type': 'image/webp', 'content-range': 'bytes 0-6/20' },
        }),
      )
      // 2) audio/mpeg 200
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: r2Url } }))
      .mockResolvedValueOnce(
        new Response('AUDIO', { status: 200, headers: { 'content-type': 'audio/mpeg' } }),
      )
      // 3) ?download=1
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: r2Url },
        }),
      )
      .mockResolvedValueOnce(
        new Response('DL', { status: 200, headers: { 'content-type': 'image/webp' } }),
      )
      // 4) 403 / 404 pass-through
      .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }));

    const r206 = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/u1/stream', {
          headers: { range: 'bytes=0-6' },
        }),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(r206.status).toBe(206);

    const rAudio = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/u2/stream'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(rAudio.status).toBe(200);

    const rDownload = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/u3/stream?download=1'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(rDownload.headers.get('cache-control')).toBe('private, no-store');

    await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/u4/stream'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/u5/stream'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );

    expect(edgeCache.put).not.toHaveBeenCalled();
  });

  it('fuerza body=null en HEAD sobre R2 y delega export onRequest limpiamente', async () => {
    const r2Url = 'https://misak-media.r2.cloudflarestorage.com/media/imagen/u6/hero_1600.webp';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: r2Url } }))
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { 'content-type': 'image/webp', 'content-length': '12000' },
        }),
      );

    const resHead = await handleMediaStream(
      {
        request: new Request(
          'https://diccionariomisak.org/api/media/u6/stream?v=hero_1600&h=deadbeef',
          { method: 'HEAD' },
        ),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(resHead.status).toBe(200);
    expect(resHead.body).toBeNull();
    expect(resHead.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

    const missingEnvRes = await onRequest({
      request: new Request('https://diccionariomisak.org/api/media/u6/stream'),
      env: {},
    });
    expect(missingEnvRes.status).toBe(503);
  });

  it('bloquea con 415 INVALID_MEDIA_CONTENT_TYPE si R2 devuelve SVG y emite nosniff en MIME permitido (WebP)', async () => {
    const edgeCache = createMemoryEdgeCache();
    vi.stubGlobal('caches', { default: edgeCache });
    try {
      const svgUrl = 'https://misak-media.r2.cloudflarestorage.com/media/imagen/u7/vector.svg';
      const webpUrl = 'https://misak-media.r2.cloudflarestorage.com/media/imagen/u8/hero.webp';
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: svgUrl } }))
        .mockResolvedValueOnce(
          new Response('<svg></svg>', {
            status: 200,
            headers: { 'content-type': 'image/svg+xml' },
          }),
        )
        .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: webpUrl } }))
        .mockResolvedValueOnce(
          new Response('WEBP', { status: 200, headers: { 'content-type': 'image/webp' } }),
        );

      const resSvg = await handleMediaStream(
        {
          request: new Request('https://diccionariomisak.org/api/media/u7/stream'),
          env: createBaseEnv(),
        },
        fetchMock as unknown as typeof fetch,
      );
      expect(resSvg.status).toBe(415);
      expect(resSvg.headers.get('x-content-type-options')).toBe('nosniff');
      expect(resSvg.headers.get('cache-control')).toBe('no-store');
      expect(await resSvg.json()).toMatchObject({
        statusCode: 415,
        code: 'INVALID_MEDIA_CONTENT_TYPE',
      });
      expect(edgeCache.put).not.toHaveBeenCalled();

      const resWebp = await handleMediaStream(
        {
          request: new Request('https://diccionariomisak.org/api/media/u8/stream'),
          env: createBaseEnv(),
        },
        fetchMock as unknown as typeof fetch,
      );
      expect(resWebp.status).toBe(200);
      expect(resWebp.headers.get('x-content-type-options')).toBe('nosniff');
      expect(resWebp.headers.get('content-security-policy')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('no cachea 503 ni vista previa editorial (private, no-store / X-Misak-Preview: 1) en pass-through ni en 302 hacia R2', async () => {
    const edgeCache = createMemoryEdgeCache();
    vi.stubGlobal('caches', { default: edgeCache });

    const r2Url = 'https://misak-media.r2.cloudflarestorage.com/media/imagen/u9/thumb_320.webp';
    const fetchMock = vi
      .fn()
      // 1) 503 PUBLIC_ACCESS_RESTRICTED (pass-through)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ statusCode: 503, code: 'PUBLIC_ACCESS_RESTRICTED' }), {
          status: 503,
          headers: {
            'content-type': 'application/json',
            'cache-control': 'no-store',
            'retry-after': '3600',
          },
        }),
      )
      // 2) 200 pass-through vista previa editorial
      .mockResolvedValueOnce(
        new Response('WEBP_PREVIEW_LOCAL', {
          status: 200,
          headers: {
            'content-type': 'image/webp',
            'cache-control': 'private, no-store',
            'x-misak-preview': '1',
          },
        }),
      )
      // 3) 302 hacia R2 con X-Misak-Preview: 1 y Cache-Control: private, no-store
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location: r2Url,
            'cache-control': 'private, no-store',
            'x-misak-preview': '1',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response('WEBP_PREVIEW_R2', {
          status: 200,
          headers: {
            'content-type': 'image/webp',
            etag: '"r2-etag"',
          },
        }),
      );

    const res503 = await handleMediaStream(
      {
        request: new Request(
          'https://diccionariomisak.org/api/media/u9/stream?v=thumb_320&h=abcd1234',
        ),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(res503.status).toBe(503);
    expect(res503.headers.get('cache-control')).toBe('no-store');
    expect(res503.headers.get('retry-after')).toBe('3600');

    const resPreviewLocal = await handleMediaStream(
      {
        request: new Request(
          'https://diccionariomisak.org/api/media/u9/stream?v=thumb_320&h=abcd1234',
          { headers: { cookie: 'misak_at=valid-jwt' } },
        ),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(resPreviewLocal.status).toBe(200);
    expect(resPreviewLocal.headers.get('cache-control')).toBe('private, no-store');
    expect(resPreviewLocal.headers.get('x-misak-preview')).toBe('1');

    const resPreviewR2 = await handleMediaStream(
      {
        request: new Request(
          'https://diccionariomisak.org/api/media/u9/stream?v=thumb_320&h=abcd1234',
          { headers: { cookie: 'misak_at=valid-jwt' } },
        ),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(resPreviewR2.status).toBe(200);
    expect(resPreviewR2.headers.get('cache-control')).toBe('private, no-store');
    expect(resPreviewR2.headers.get('x-misak-preview')).toBe('1');
    expect(resPreviewR2.headers.get('etag')).toBeNull();
    expect(await resPreviewR2.text()).toBe('WEBP_PREVIEW_R2');

    expect(edgeCache.put).not.toHaveBeenCalled();
    expect(edgeCache.match).toHaveBeenCalledTimes(1); // Solo el 1er request sin credenciales
  });

  it('asegura nosniff en pass-through y bloquea 415 fail-closed sin caché ante MIME peligroso de R2 (Spec 023)', async () => {
    const edgeCache = createMemoryEdgeCache();
    vi.stubGlobal('caches', { default: edgeCache });

    const r2Url = 'https://misak-media.r2.cloudflarestorage.com/media/imagen/u-bad/payload';
    const fetchMock = vi
      .fn()
      // 1) Pass-through 200 sin cabecera nosniff
      .mockResolvedValueOnce(
        new Response('AUDIO_LOCAL', {
          status: 200,
          headers: { 'content-type': 'audio/mpeg' },
        }),
      )
      // 2) R2 devuelve text/html (o image/svg+xml) tras 302
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: r2Url } }))
      .mockResolvedValueOnce(
        new Response('<html><script>alert(1)</script></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      )
      // 3) R2 devuelve image/svg+xml en 206
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: r2Url } }))
      .mockResolvedValueOnce(
        new Response('<svg></svg>', {
          status: 206,
          headers: { 'content-type': 'image/svg+xml', 'content-range': 'bytes 0-10/11' },
        }),
      );

    const passRes = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/u-ok/stream'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(passRes.status).toBe(200);
    expect(passRes.headers.get('x-content-type-options')).toBe('nosniff');

    const htmlBlocked = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/u-bad/stream'),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(htmlBlocked.status).toBe(415);
    expect(htmlBlocked.headers.get('x-content-type-options')).toBe('nosniff');
    expect(htmlBlocked.headers.get('cache-control')).toBe('no-store');
    expect(((await htmlBlocked.json()) as { code: string }).code).toBe(
      'INVALID_MEDIA_CONTENT_TYPE',
    );

    const svgBlocked = await handleMediaStream(
      {
        request: new Request('https://diccionariomisak.org/api/media/u-bad/stream', {
          headers: { range: 'bytes=0-10' },
        }),
        env: createBaseEnv(),
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(svgBlocked.status).toBe(415);
    expect(svgBlocked.headers.get('x-content-type-options')).toBe('nosniff');
    expect(edgeCache.put).not.toHaveBeenCalled();
  });
});
