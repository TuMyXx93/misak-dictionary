export interface PagesProxyEnv {
  BACKEND_ORIGIN?: string | undefined;
  EDGE_PROXY_SECRET?: string | undefined;
}

export interface PagesFunctionContext<Env = PagesProxyEnv> {
  request: Request;
  env: Env;
}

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

function jsonErrorResponse(status: number, error: string, code: string, message: string): Response {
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

/**
 * Reenvía `/api/*` y `/auth/*` desde Cloudflare Pages Functions hacia `BACKEND_ORIGIN`.
 * Sanea `host`, cabeceras *hop-by-hop* RFC 9110 y `x-misak-*` entrantes, inyecta secreto de borde e IP real,
 * evita buffering y seguimiento de redirecciones (`302` hacia R2) y propaga múltiples `Set-Cookie`.
 */
export async function proxyToBackend(
  context: PagesFunctionContext<PagesProxyEnv>,
  fetchImpl: typeof fetch = fetch,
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
  const shouldIncludeBody = method !== 'GET' && method !== 'HEAD' && incomingRequest.body !== null;

  const fetchOptions = {
    method,
    headers: upstreamHeaders,
    redirect: 'manual',
    ...(shouldIncludeBody ? { body: incomingRequest.body, duplex: 'half' } : {}),
  } as RequestInit;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetchImpl(targetUrl, fetchOptions);
  } catch {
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
