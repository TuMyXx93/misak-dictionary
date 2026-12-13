export interface PagesProxyEnv {
  BACKEND_ORIGIN?: string | undefined;
  EDGE_PROXY_SECRET?: string | undefined;
  MEDIA_ALLOWED_REDIRECT_HOSTS?: string | undefined;
}

export interface PagesFunctionContext<Env = PagesProxyEnv> {
  request: Request;
  env: Env;
  waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
}

export interface ProxyFetchOptions {
  timeoutMs?: number | undefined;
  maxRetries?: number | undefined;
  baseRetryDelayMs?: number | undefined;
  randomFn?: (() => number) | undefined;
  sleepFn?: ((ms: number) => Promise<void>) | undefined;
}

export const DEFAULT_PROXY_TIMEOUT_MS = 28_000;
const DEFAULT_PROXY_MAX_RETRIES = 2;
const DEFAULT_PROXY_RETRY_DELAY_MS = 250;
const RETRYABLE_UPSTREAM_STATUS = new Set([502, 503]);

export type PagesFunction<Env = PagesProxyEnv> = (
  context: PagesFunctionContext<Env>,
) => Response | Promise<Response>;

const NULL_BODY_STATUS_CODES = new Set([204, 205, 304]);

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

export function jsonErrorResponse(
  status: number,
  error: string,
  code: string,
  message: string,
): Response {
  return new Response(
    JSON.stringify({
      statusCode: status,
      error,
      code,
      message,
    }),
    {
      status,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    },
  );
}

function parseConnectionHeaderTokens(connectionValue: string | null): Set<string> {
  const tokens = new Set<string>();
  if (!connectionValue) return tokens;

  for (const part of connectionValue.split(',')) {
    const token = part.trim().toLowerCase();
    if (token) {
      tokens.add(token);
    }
  }
  return tokens;
}

export function normalizeBackendOrigin(rawOrigin: string | undefined): string | null {
  const trimmed = rawOrigin?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return null;
  }
}

function extractClientIpFromIncomingRequest(headers: Headers): string | null {
  const cfIp = headers.get('cf-connecting-ip')?.trim();
  if (cfIp) {
    return cfIp;
  }

  const forwardedFor = headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  return null;
}

function extractSetCookies(headers: Headers): string[] {
  const withGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof withGetSetCookie.getSetCookie === 'function') {
    return withGetSetCookie.getSetCookie();
  }

  const singleCookie = headers.get('set-cookie');
  return singleCookie ? [singleCookie] : [];
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

function hasLongRetryAfterHeader(response: Response): boolean {
  const retryAfter = response.headers.get('retry-after')?.trim();
  if (!retryAfter) return false;
  const seconds = Number.parseInt(retryAfter, 10);
  return Number.isFinite(seconds) && seconds >= 60;
}

/**
 * Reenvía `/api/*` y `/auth/*` desde Cloudflare Pages Functions hacia `BACKEND_ORIGIN`.
 * Sanea `host`, cabeceras *hop-by-hop* RFC 9110 y `x-misak-*` entrantes, inyecta secreto de borde e IP real,
 * evita buffering y seguimiento de redirecciones (`302` hacia R2) y propaga múltiples `Set-Cookie`.
 * Aplica AbortSignal.timeout + reintentos breves con jitter solo en `GET`/`HEAD` ante cold start (Spec 020 R-003).
 */
export async function proxyToBackend(
  context: PagesFunctionContext<PagesProxyEnv>,
  fetchImpl: typeof fetch = fetch,
  options: ProxyFetchOptions = {},
): Promise<Response> {
  const backendBase = normalizeBackendOrigin(context.env.BACKEND_ORIGIN);
  const edgeSecret = context.env.EDGE_PROXY_SECRET?.trim();

  if (!backendBase || !edgeSecret) {
    return jsonErrorResponse(
      503,
      'Service Unavailable',
      'PROXY_MISCONFIGURED',
      'Proxy de borde no configurado correctamente.',
    );
  }

  const incomingRequest = context.request;
  const incomingUrl = new URL(incomingRequest.url);
  const targetUrl = `${backendBase}${incomingUrl.pathname}${incomingUrl.search}`;

  const incomingConnectionTokens = parseConnectionHeaderTokens(
    incomingRequest.headers.get('connection'),
  );
  const upstreamHeaders = new Headers();

  incomingRequest.headers.forEach((value, rawKey) => {
    const key = rawKey.toLowerCase();
    if (
      key === 'host' ||
      HOP_BY_HOP_HEADERS.has(key) ||
      incomingConnectionTokens.has(key) ||
      key.startsWith('x-misak-')
    ) {
      return;
    }
    upstreamHeaders.append(rawKey, value);
  });

  upstreamHeaders.set('x-misak-edge-secret', edgeSecret);
  const clientIp = extractClientIpFromIncomingRequest(incomingRequest.headers);
  if (clientIp) {
    upstreamHeaders.set('x-misak-client-ip', clientIp);
  }

  const method = incomingRequest.method.toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD';
  const shouldIncludeBody = method !== 'GET' && method !== 'HEAD' && incomingRequest.body !== null;

  const timeoutMs = options.timeoutMs ?? DEFAULT_PROXY_TIMEOUT_MS;
  const maxRetries = isIdempotent
    ? Math.max(0, options.maxRetries ?? DEFAULT_PROXY_MAX_RETRIES)
    : 0;
  const baseRetryDelayMs = options.baseRetryDelayMs ?? DEFAULT_PROXY_RETRY_DELAY_MS;
  const randomFn = options.randomFn ?? Math.random;
  const sleepFn = options.sleepFn ?? defaultSleep;

  let upstreamResponse: Response | null = null;
  let lastFailedResponse: Response | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const attemptSignal =
      isIdempotent &&
      typeof AbortSignal !== 'undefined' &&
      typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined;

    const fetchOptions = {
      method,
      headers: upstreamHeaders,
      redirect: 'manual',
      ...(attemptSignal ? { signal: attemptSignal } : {}),
      ...(shouldIncludeBody ? { body: incomingRequest.body, duplex: 'half' } : {}),
    } as RequestInit;

    try {
      const candidate = await fetchImpl(targetUrl, fetchOptions);
      if (
        isIdempotent &&
        RETRYABLE_UPSTREAM_STATUS.has(candidate.status) &&
        !hasLongRetryAfterHeader(candidate) &&
        attempt < maxRetries
      ) {
        await candidate.body?.cancel?.().catch(() => {});
        lastFailedResponse = candidate;
        const jitterMs = Math.floor(Math.max(0, randomFn()) * 100);
        await sleepFn(baseRetryDelayMs * (attempt + 1) + jitterMs);
        continue;
      }
      upstreamResponse = candidate;
      break;
    } catch {
      if (isIdempotent && attempt < maxRetries) {
        const jitterMs = Math.floor(Math.max(0, randomFn()) * 100);
        await sleepFn(baseRetryDelayMs * (attempt + 1) + jitterMs);
        continue;
      }
      if (lastFailedResponse) {
        upstreamResponse = lastFailedResponse;
        break;
      }
      return jsonErrorResponse(
        502,
        'Bad Gateway',
        'UPSTREAM_UNAVAILABLE',
        'El servicio de datos está iniciando o no se encuentra disponible temporalmente.',
      );
    }
  }

  if (!upstreamResponse) {
    return jsonErrorResponse(
      502,
      'Bad Gateway',
      'UPSTREAM_UNAVAILABLE',
      'El servicio de datos está iniciando o no se encuentra disponible temporalmente.',
    );
  }

  const responseConnectionTokens = parseConnectionHeaderTokens(
    upstreamResponse.headers.get('connection'),
  );
  const outHeaders = new Headers();

  upstreamResponse.headers.forEach((value, rawKey) => {
    const key = rawKey.toLowerCase();
    if (key === 'set-cookie' || HOP_BY_HOP_HEADERS.has(key) || responseConnectionTokens.has(key)) {
      return;
    }
    outHeaders.append(rawKey, value);
  });

  for (const cookie of extractSetCookies(upstreamResponse.headers)) {
    outHeaders.append('set-cookie', cookie);
  }

  const responseBody =
    method === 'HEAD' || NULL_BODY_STATUS_CODES.has(upstreamResponse.status)
      ? null
      : upstreamResponse.body;

  return new Response(responseBody, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: outHeaders,
  });
}
