import { describe, expect, it, vi } from 'vitest';
import { onRequest as apiOnRequest } from '../api/[[path]].ts';
import { onRequest as authOnRequest } from '../auth/[[path]].ts';
import { jsonErrorResponse, normalizeBackendOrigin, proxyToBackend } from './proxy.ts';

describe('Cloudflare Pages Functions proxy (Spec 018 T-016 / R-009)', () => {
  it('normalizeBackendOrigin elimina barras finales y rechaza protocolos inválidos', () => {
    expect(normalizeBackendOrigin('https://misak-api.onrender.com///')).toBe(
      'https://misak-api.onrender.com',
    );
    expect(normalizeBackendOrigin('http://localhost:3000/base/')).toBe(
      'http://localhost:3000/base',
    );
    expect(normalizeBackendOrigin('ftp://invalid.example')).toBeNull();
    expect(normalizeBackendOrigin('   ')).toBeNull();
  });

  it('retorna 503 JSON sin consultar origen si faltan BACKEND_ORIGIN o EDGE_PROXY_SECRET', async () => {
    const fetchSpy = vi.fn();
    const res = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/dictionary/home-hero'),
        env: { BACKEND_ORIGIN: '', EDGE_PROXY_SECRET: '' },
      },
      fetchSpy,
    );

    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({
      statusCode: 503,
      code: 'PROXY_MISCONFIGURED',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('limpia host, hop-by-hop y x-misak-* entrantes; preserva Origin/Range/Cookie y omite body en GET/HEAD', async () => {
    const fetchSpy = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const sentHeaders = new Headers(init?.headers);
      expect(sentHeaders.has('host')).toBe(false);
      expect(sentHeaders.has('connection')).toBe(false);
      expect(sentHeaders.has('keep-alive')).toBe(false);
      expect(sentHeaders.has('x-custom-hop')).toBe(false);
      expect(sentHeaders.get('origin')).toBe('https://misak.pages.dev');
      expect(sentHeaders.get('range')).toBe('bytes=0-99');
      expect(sentHeaders.get('cookie')).toBe('misak_at=abc');
      expect(sentHeaders.get('x-misak-edge-secret')).toBe('real-edge-secret-32-chars-minimum!!');
      expect(sentHeaders.get('x-misak-client-ip')).toBe('190.10.20.30');
      expect(sentHeaders.get('x-misak-extra')).toBeNull();
      expect(init?.redirect).toBe('manual');
      expect(init && 'body' in init).toBe(false);

      return new Response(null, {
        status: 302,
        headers: {
          location: 'https://bucket.r2.cloudflarestorage.com/object?X-Amz-Signature=1',
          'cache-control': 'private, max-age=240',
        },
      });
    });

    const req = new Request('https://misak.pages.dev/api/media/u1/stream?v=card_640', {
      method: 'GET',
      headers: {
        host: 'misak.pages.dev',
        connection: 'keep-alive, x-custom-hop',
        'keep-alive': 'timeout=5',
        'x-custom-hop': 'should-strip',
        origin: 'https://misak.pages.dev',
        range: 'bytes=0-99',
        cookie: 'misak_at=abc',
        'cf-connecting-ip': '190.10.20.30',
        'x-misak-edge-secret': 'spoofed-secret',
        'x-misak-client-ip': '1.2.3.4',
        'x-misak-extra': 'should-strip',
      },
    });

    const res = await proxyToBackend(
      {
        request: req,
        env: {
          BACKEND_ORIGIN: 'https://misak-api.onrender.com/',
          EDGE_PROXY_SECRET: 'real-edge-secret-32-chars-minimum!!',
        },
      },
      fetchSpy,
    );

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://misak-api.onrender.com/api/media/u1/stream?v=card_640',
      expect.any(Object),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toContain('r2.cloudflarestorage.com');
    expect(res.headers.get('cache-control')).toBe('private, max-age=240');
  });

  it('propaga múltiples cabeceras Set-Cookie usando getSetCookie() y append() en POST /auth/login', async () => {
    const upstreamHeaders = new Headers({
      'content-type': 'application/json',
    });
    upstreamHeaders.append('set-cookie', 'misak_rt=refresh-val; Path=/auth; HttpOnly; Secure');
    upstreamHeaders.append('set-cookie', 'misak_at=access-val; Path=/api; HttpOnly; Secure');

    const fetchSpy = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe('POST');
      expect(init?.body).toBeDefined();
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: upstreamHeaders,
      });
    });

    const req = new Request('https://misak.pages.dev/auth/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://misak.pages.dev',
      },
      body: JSON.stringify({ identifier: 'admin', password: 'secret' }),
    });

    const res = await proxyToBackend(
      {
        request: req,
        env: {
          BACKEND_ORIGIN: 'https://misak-api.onrender.com',
          EDGE_PROXY_SECRET: 'real-edge-secret-32-chars-minimum!!',
        },
      },
      fetchSpy,
    );

    expect(res.status).toBe(200);
    const setCookies = (res.headers as Headers & { getSetCookie: () => string[] }).getSetCookie();
    expect(setCookies).toHaveLength(2);
    expect(setCookies[0]).toContain('misak_rt=refresh-val');
    expect(setCookies[1]).toContain('misak_at=access-val');
  });

  it('retorna 502 JSON cuando falla la conexión hacia BACKEND_ORIGIN', async () => {
    const fetchSpy = vi.fn().mockRejectedValue(new TypeError('connect ECONNREFUSED'));
    const res = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/dictionary/words'),
        env: {
          BACKEND_ORIGIN: 'https://misak-api.onrender.com',
          EDGE_PROXY_SECRET: 'real-edge-secret-32-chars-minimum!!',
        },
      },
      fetchSpy,
      { maxRetries: 0 },
    );

    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({
      statusCode: 502,
      code: 'UPSTREAM_UNAVAILABLE',
    });
  });

  it('reintenta hasta 2 veces GET/HEAD ante 502/503 o fallo de red cancelando body descartado y usando AbortSignal.timeout (Spec 020 R-003)', async () => {
    const cancelSpy1 = vi.fn().mockResolvedValue(undefined);
    const cancelSpy2 = vi.fn().mockResolvedValue(undefined);
    const sleepSpy = vi.fn().mockResolvedValue(undefined);

    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        status: 502,
        statusText: 'Bad Gateway',
        headers: new Headers(),
        body: { cancel: cancelSpy1 },
      } as unknown as Response)
      .mockResolvedValueOnce({
        status: 503,
        statusText: 'Service Unavailable',
        headers: new Headers(),
        body: { cancel: cancelSpy2 },
      } as unknown as Response)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    const res = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/dictionary/home-slots', {
          method: 'GET',
        }),
        env: {
          BACKEND_ORIGIN: 'https://misak-api.onrender.com',
          EDGE_PROXY_SECRET: 'real-edge-secret-32-chars-minimum!!',
        },
      },
      fetchSpy,
      { timeoutMs: 28_000, maxRetries: 2, baseRetryDelayMs: 10, sleepFn: sleepSpy },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(cancelSpy1).toHaveBeenCalledTimes(1);
    expect(cancelSpy2).toHaveBeenCalledTimes(1);
    expect(sleepSpy).toHaveBeenCalledTimes(2);
    const sentInit = fetchSpy.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(sentInit?.signal).toBeInstanceOf(AbortSignal);
  });

  it('nunca reintenta peticiones mutadoras POST/PUT/PATCH/DELETE ante 503 o error de red (Spec 020 R-003)', async () => {
    const sleepSpy = vi.fn().mockResolvedValue(undefined);
    const fetchPostSpy = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ message: 'cold start' }), { status: 503 }));

    const postRes = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/admin/sentidos', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ lema: 'Misak' }),
        }),
        env: {
          BACKEND_ORIGIN: 'https://misak-api.onrender.com',
          EDGE_PROXY_SECRET: 'real-edge-secret-32-chars-minimum!!',
        },
      },
      fetchPostSpy,
      { maxRetries: 2, sleepFn: sleepSpy },
    );

    expect(postRes.status).toBe(503);
    expect(fetchPostSpy).toHaveBeenCalledTimes(1);
    expect(sleepSpy).not.toHaveBeenCalled();

    const fetchDeleteSpy = vi.fn().mockRejectedValue(new TypeError('network cut'));
    const delRes = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/admin/sentidos/1', { method: 'DELETE' }),
        env: {
          BACKEND_ORIGIN: 'https://misak-api.onrender.com',
          EDGE_PROXY_SECRET: 'real-edge-secret-32-chars-minimum!!',
        },
      },
      fetchDeleteSpy,
      { maxRetries: 2, sleepFn: sleepSpy },
    );

    expect(delRes.status).toBe(502);
    expect(fetchDeleteSpy).toHaveBeenCalledTimes(1);
  });

  it('handlers catch-all functions/api y functions/auth delegan en proxyToBackend', async () => {
    const apiRes = await apiOnRequest({
      request: new Request('https://misak.pages.dev/api/ping'),
      env: {},
    });
    const authRes = await authOnRequest({
      request: new Request('https://misak.pages.dev/auth/me'),
      env: {},
    });

    expect(apiRes.status).toBe(503);
    expect(authRes.status).toBe(503);
  });

  it('fuerza body=null en respuestas 204/304 y peticiones HEAD sin lanzar TypeError', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        status: 204,
        statusText: 'No Content',
        headers: new Headers(),
        body: new ReadableStream(),
      } as unknown as Response)
      .mockResolvedValueOnce({
        status: 304,
        statusText: 'Not Modified',
        headers: new Headers({ etag: '"v1"' }),
        body: new ReadableStream(),
      } as unknown as Response)
      .mockResolvedValueOnce({
        status: 200,
        statusText: 'OK',
        headers: new Headers({ 'content-length': '128' }),
        body: new ReadableStream(),
      } as unknown as Response);

    const env = {
      BACKEND_ORIGIN: 'https://misak-api.onrender.com',
      EDGE_PROXY_SECRET: 'real-edge-secret-32-chars-minimum!!',
    };

    const res204 = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/admin/papelera/medio/1', {
          method: 'DELETE',
        }),
        env,
      },
      fetchSpy,
    );
    expect(res204.status).toBe(204);
    expect(res204.body).toBeNull();

    const res304 = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/media/u1/stream', { method: 'GET' }),
        env,
      },
      fetchSpy,
    );
    expect(res304.status).toBe(304);
    expect(res304.body).toBeNull();
    expect(res304.headers.get('etag')).toBe('"v1"');

    const resHead = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/media/u1/stream', { method: 'HEAD' }),
        env,
      },
      fetchSpy,
    );
    expect(resHead.status).toBe(200);
    expect(resHead.body).toBeNull();
  });

  it('no reintenta GET cuando backend responde 503 con Retry-After >= 60 (PUBLIC_ACCESS_RESTRICTED)', async () => {
    const sleepSpy = vi.fn().mockResolvedValue(undefined);
    const fetchSpy = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ statusCode: 503, code: 'PUBLIC_ACCESS_RESTRICTED' }), {
        status: 503,
        headers: {
          'content-type': 'application/json',
          'cache-control': 'no-store',
          'retry-after': '3600',
        },
      }),
    );

    const res = await proxyToBackend(
      {
        request: new Request('https://misak.pages.dev/api/dictionary/home-slots'),
        env: {
          BACKEND_ORIGIN: 'https://misak-api.onrender.com',
          EDGE_PROXY_SECRET: 'real-edge-secret-32-chars-minimum!!',
        },
      },
      fetchSpy,
      { maxRetries: 2, sleepFn: sleepSpy },
    );

    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('retry-after')).toBe('3600');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(sleepSpy).not.toHaveBeenCalled();
  });

  it('jsonErrorResponse incluye siempre X-Content-Type-Options: nosniff y Cache-Control: no-store (Spec 023)', () => {
    const errRes = jsonErrorResponse(415, 'Unsupported Media Type', 'INVALID_MEDIA', 'Rechazado');
    expect(errRes.status).toBe(415);
    expect(errRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(errRes.headers.get('cache-control')).toBe('no-store');
  });
});
