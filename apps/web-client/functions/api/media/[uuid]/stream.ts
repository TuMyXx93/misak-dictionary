import {
  DEFAULT_PROXY_TIMEOUT_MS,
  jsonErrorResponse,
  type PagesFunction,
  type PagesFunctionContext,
  type PagesProxyEnv,
  type ProxyFetchOptions,
  proxyToBackend,
} from '../../../_shared/proxy.ts';

const R2_SUFFIX = '.r2.cloudflarestorage.com';
const IMMUTABLE_HASH_PATTERN = /^[a-f0-9]{8,64}$/i;
const R2_FORWARDED_HEADER_NAMES = ['range', 'if-range', 'if-none-match'] as const;
const R2_PASSTHROUGH_RESPONSE_HEADERS = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'etag',
  'last-modified',
  'content-disposition',
] as const;
const NULL_BODY_STATUS_CODES = new Set([204, 205, 304]);
const ALLOWED_MEDIA_CONTENT_TYPES = new Set([
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'image/webp',
  'image/jpeg',
  'image/png',
  'video/mp4',
  'video/webm',
  'video/ogg',
]);

function normalizeContentType(rawContentType: string | null): string {
  return (rawContentType ?? '').trim().toLowerCase().split(';')[0]?.trim() ?? '';
}

function ensureNosniffHeader(response: Response, method: string): Response {
  if (response.headers.get('x-content-type-options')?.toLowerCase() === 'nosniff') {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set('x-content-type-options', 'nosniff');
  const shouldHaveNullBody = method === 'HEAD' || NULL_BODY_STATUS_CODES.has(response.status);
  return new Response(shouldHaveNullBody ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

type EdgeCache = {
  match: (request: Request) => Promise<Response | undefined>;
  put: (request: Request, response: Response) => Promise<void>;
};

function getEdgeCache(): EdgeCache | null {
  const candidate = (globalThis as { caches?: { default?: EdgeCache } }).caches?.default;
  if (!candidate || typeof candidate.match !== 'function' || typeof candidate.put !== 'function') {
    return null;
  }
  return candidate;
}

function parseExtraAllowedHosts(rawCsv: string | undefined): Set<string> {
  const hosts = new Set<string>();
  if (!rawCsv) {
    return hosts;
  }
  for (const part of rawCsv.split(',')) {
    const normalized = part.trim().toLowerCase();
    if (!normalized || /[\s/:]/.test(normalized)) {
      continue;
    }
    hosts.add(normalized);
  }
  return hosts;
}

/**
 * Valida estrictamente la cabecera `Location` recibida desde el backend para prevenir SSRF:
 * solo acepta `https:`, sin credenciales embebidas ni puerto personalizado, y host `.r2.cloudflarestorage.com`
 * o incluido en la lista blanca explícita `MEDIA_ALLOWED_REDIRECT_HOSTS`.
 */
export function isAllowedR2RedirectUrl(
  rawLocation: string,
  extraAllowedHostsCsv?: string,
): URL | null {
  const trimmed = rawLocation.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (
    parsed.protocol !== 'https:' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.port !== ''
  ) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host.endsWith(R2_SUFFIX) && host.length > R2_SUFFIX.length) {
    return parsed;
  }

  const extraHosts = parseExtraAllowedHosts(extraAllowedHostsCsv);
  if (extraHosts.has(host)) {
    return parsed;
  }

  return null;
}

function buildCanonicalCacheKey(url: URL): Request {
  return new Request(url.toString(), { method: 'GET' });
}

function isCacheableImageResponse(
  method: string,
  status: number,
  hasRangeHeader: boolean,
  isDownload: boolean,
  headers: Headers,
): boolean {
  if (method !== 'GET' || status !== 200 || hasRangeHeader || isDownload) {
    return false;
  }
  if (headers.get('x-misak-preview') === '1') {
    return false;
  }
  const contentType = (headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.startsWith('image/')) {
    return false;
  }
  const cacheControl = (headers.get('cache-control') ?? '').toLowerCase();
  return !cacheControl.includes('private') && !cacheControl.includes('no-store');
}

function hasIncomingPreviewCredentials(request: Request): boolean {
  if (request.headers.get('authorization')) {
    return true;
  }
  const cookieHeader = request.headers.get('cookie') ?? '';
  return /(?:^|;\s*)misak_at=/.test(cookieHeader);
}

async function storeInEdgeCache(
  context: PagesFunctionContext<PagesProxyEnv>,
  edgeCache: EdgeCache,
  cacheKey: Request,
  responseToStore: Response,
): Promise<void> {
  const putPromise = edgeCache.put(cacheKey, responseToStore).catch(() => {});
  if (typeof context.waitUntil === 'function') {
    context.waitUntil(putPromise);
    return;
  }
  await putPromise;
}

/**
 * Entrega multimedia en el mismo origen `/api/media/:uuid/stream` con costo $0 USD:
 * - Pass-through limpio ante `200`/`206`/`304`/`404` directos del backend (modo local / E2E).
 * - Resolución server-side de redirecciones `302`/`307` hacia R2 validando anti-SSRF, reenviando solo
 *   `range`/`if-range`/`if-none-match` (nunca `cookie`, `authorization` ni `x-misak-*`) y streameando sin RAM buffer.
 * - Almacenamiento en `caches.default` únicamente para `GET` + `200` + `image/*` sin `Range` ni `download=1`
 *   (nota: en `*.pages.dev` `caches.default` actúa como no-op y se activa automáticamente con dominio propio).
 */
export async function handleMediaStream(
  context: PagesFunctionContext<PagesProxyEnv>,
  fetchImpl: typeof fetch = fetch,
  options: ProxyFetchOptions = {},
): Promise<Response> {
  const { request } = context;
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return proxyToBackend(context, fetchImpl, options);
  }

  const incomingUrl = new URL(request.url);
  const downloadParam = incomingUrl.searchParams.get('download');
  const isDownload = downloadParam === '1' || downloadParam === 'true';
  const hashParam = incomingUrl.searchParams.get('h') ?? '';
  const hasValidImmutableHash = IMMUTABLE_HASH_PATTERN.test(hashParam);
  const hasRangeHeader = Boolean(request.headers.get('range'));
  const hasPreviewCredentials = hasIncomingPreviewCredentials(request);
  const edgeCache = getEdgeCache();
  const cacheKey = buildCanonicalCacheKey(incomingUrl);

  if (edgeCache && method === 'GET' && !hasRangeHeader && !isDownload && !hasPreviewCredentials) {
    const cachedHit = await edgeCache.match(cacheKey).catch(() => undefined);
    if (cachedHit) {
      return cachedHit;
    }
  }

  const backendResponse = await proxyToBackend(context, fetchImpl, options);

  // Modo pass-through local/directo (200, 206, 304, 404, 403, 5xx)
  if (backendResponse.status !== 302 && backendResponse.status !== 307) {
    if (backendResponse.status === 503) {
      const headers = new Headers(backendResponse.headers);
      if (!headers.get('cache-control')?.toLowerCase().includes('no-store')) {
        headers.set('cache-control', 'no-store');
      }
      headers.set('x-content-type-options', 'nosniff');
      return new Response(method === 'HEAD' ? null : backendResponse.body, {
        status: backendResponse.status,
        statusText: backendResponse.statusText,
        headers,
      });
    }

    const safeResponse = ensureNosniffHeader(backendResponse, method);
    if (
      edgeCache &&
      isCacheableImageResponse(
        method,
        safeResponse.status,
        hasRangeHeader,
        isDownload,
        safeResponse.headers,
      )
    ) {
      await storeInEdgeCache(context, edgeCache, cacheKey, safeResponse.clone());
    }
    return safeResponse;
  }

  const backendCacheControl = (backendResponse.headers.get('cache-control') ?? '').toLowerCase();
  const isBackendPreview = backendResponse.headers.get('x-misak-preview') === '1';
  const isBackendNoStore = backendCacheControl.includes('no-store');
  const isRestrictedPreview = isBackendPreview || isBackendNoStore;

  const location = backendResponse.headers.get('location') ?? '';
  await backendResponse.body?.cancel?.().catch(() => {});

  const allowedUrl = isAllowedR2RedirectUrl(location, context.env.MEDIA_ALLOWED_REDIRECT_HOSTS);
  if (!allowedUrl) {
    return jsonErrorResponse(
      502,
      'Bad Gateway',
      'INVALID_MEDIA_REDIRECT',
      'Destino de almacenamiento multimedia no permitido.',
    );
  }

  const r2Headers = new Headers();
  for (const headerName of R2_FORWARDED_HEADER_NAMES) {
    const headerValue = request.headers.get(headerName);
    if (headerValue) {
      r2Headers.set(headerName, headerValue);
    }
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_PROXY_TIMEOUT_MS;
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined;

  let r2Response: Response;
  try {
    r2Response = await fetchImpl(allowedUrl.toString(), {
      method,
      headers: r2Headers,
      redirect: 'manual',
      ...(signal ? { signal } : {}),
    });
  } catch {
    return jsonErrorResponse(
      502,
      'Bad Gateway',
      'MEDIA_STORAGE_UNAVAILABLE',
      'No se pudo obtener el recurso multimedia desde el almacenamiento.',
    );
  }

  if (r2Response.status >= 300 && r2Response.status < 400 && r2Response.status !== 304) {
    await r2Response.body?.cancel?.().catch(() => {});
    return jsonErrorResponse(
      502,
      'Bad Gateway',
      'INVALID_MEDIA_REDIRECT',
      'El almacenamiento devolvió una redirección inesperada.',
    );
  }

  const outHeaders = new Headers();
  for (const headerName of R2_PASSTHROUGH_RESPONSE_HEADERS) {
    const value = r2Response.headers.get(headerName);
    if (value) {
      outHeaders.set(headerName, value);
    }
  }

  if (!outHeaders.has('etag')) {
    const backendEtag = backendResponse.headers.get('etag');
    if (backendEtag) {
      outHeaders.set('etag', backendEtag);
    }
  }
  if (!outHeaders.has('last-modified')) {
    const backendLastModified = backendResponse.headers.get('last-modified');
    if (backendLastModified) {
      outHeaders.set('last-modified', backendLastModified);
    }
  }

  outHeaders.set('x-content-type-options', 'nosniff');
  if (r2Response.status === 200 || r2Response.status === 206) {
    const normalizedType = normalizeContentType(outHeaders.get('content-type'));
    if (!ALLOWED_MEDIA_CONTENT_TYPES.has(normalizedType)) {
      await r2Response.body?.cancel?.().catch(() => {});
      return jsonErrorResponse(
        415,
        'Unsupported Media Type',
        'INVALID_MEDIA_CONTENT_TYPE',
        'Tipo de contenido multimedia no permitido.',
      );
    }
  }
  outHeaders.set('cross-origin-resource-policy', 'cross-origin');
  outHeaders.set('vary', 'Accept');

  if (
    (r2Response.status === 200 || r2Response.status === 206) &&
    !outHeaders.has('accept-ranges')
  ) {
    outHeaders.set('accept-ranges', 'bytes');
  }

  const resolvedCacheControl =
    r2Response.status >= 400 || isDownload || isRestrictedPreview
      ? 'private, no-store'
      : hasValidImmutableHash
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600, stale-while-revalidate=86400';
  outHeaders.set('cache-control', resolvedCacheControl);

  if (isBackendPreview) {
    outHeaders.set('x-misak-preview', '1');
    outHeaders.set('vary', 'Cookie, Authorization');
    outHeaders.delete('etag');
  }

  const shouldHaveNullBody = method === 'HEAD' || NULL_BODY_STATUS_CODES.has(r2Response.status);
  const finalResponse = new Response(shouldHaveNullBody ? null : r2Response.body, {
    status: r2Response.status,
    statusText: r2Response.statusText,
    headers: outHeaders,
  });

  if (
    edgeCache &&
    !isRestrictedPreview &&
    isCacheableImageResponse(method, r2Response.status, hasRangeHeader, isDownload, outHeaders)
  ) {
    await storeInEdgeCache(context, edgeCache, cacheKey, finalResponse.clone());
  }

  return finalResponse;
}

export const onRequest: PagesFunction<PagesProxyEnv> = (context) => handleMediaStream(context);
