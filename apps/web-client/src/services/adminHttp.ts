/**
 * adminHttp
 * Spec 006 (R-002) & Spec 020 (R-002) — Cliente HTTP para el panel administrativo con:
 * - Coordinación cross-tab (navigator.locks + BroadcastChannel 'misak_admin_auth')
 * - Refresh silencioso proactivo (~12 min) antes de que caduque JWT_EXPIRES_IN=15m
 * - Resiliencia no destructiva ante errores de red / 429 / 500 / 502 / 503 / 504 y 403 RBAC ordinarios
 * - Cierre de sesión únicamente ante 401 definitivo o 403 AUTH_ACCOUNT_SUSPENDED
 */

import { type AdminUser, type ConnectionIssueKind, useAuthStore } from '@/stores/authStore';

export class AdminApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly errorName?: string,
    public readonly details?: unknown,
    public readonly code?: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

export const ADMIN_REFRESH_LOCK_NAME = 'misak_admin_refresh';
export const ADMIN_AUTH_CHANNEL_NAME = 'misak_admin_auth';
export const PROACTIVE_REFRESH_INTERVAL_MS = 12 * 60 * 1000;
const DEFAULT_ACCESS_TTL_SECONDS = 900;
const CROSS_TAB_FRESH_MS = 10_000;
const TRANSIENT_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

const API_BASE = import.meta.env.VITE_API_URL ?? '';
const TAB_ID = `tab-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;

type RefreshOutcome =
  | { outcome: 'ok'; accessToken: string }
  | { outcome: 'unauthorized'; message: string }
  | { outcome: 'suspended'; message: string }
  | {
      outcome: 'transient';
      statusCode: number;
      message: string;
      retryAfterSeconds?: number | undefined;
    };

type AuthBroadcastMessage =
  | {
      type: 'refresh_success';
      tabId: string;
      accessToken: string;
      user?: AdminUser | undefined;
      expiresIn?: number | undefined;
      refreshedAt: number;
    }
  | {
      type: 'logout';
      tabId: string;
    };

let refreshPromise: Promise<RefreshOutcome> | null = null;
let restorePromise: Promise<AdminUser | null> | null = null;
let proactiveRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let lastRefreshedAt = 0;
let authBroadcastChannel: BroadcastChannel | null = null;

function isTransientStatusCode(statusCode: number): boolean {
  return statusCode === 0 || TRANSIENT_STATUS_CODES.has(statusCode);
}

function classifyConnectionIssueKind(statusCode: number): ConnectionIssueKind {
  if (statusCode === 0) return 'network';
  if (statusCode === 429) return 'rate_limit';
  return 'upstream';
}

function recordTransientConnectionIssue(
  statusCode: number,
  message: string,
  retryAfterSeconds?: number,
): void {
  useAuthStore.getState().setConnectionIssue({
    kind: classifyConnectionIssueKind(statusCode),
    statusCode,
    message,
    occurredAt: Date.now(),
    retryAfterSeconds,
  });
}

function clearProactiveRefreshTimer(): void {
  if (proactiveRefreshTimer !== null) {
    clearTimeout(proactiveRefreshTimer);
    proactiveRefreshTimer = null;
  }
}

function computeProactiveDelayMs(expiresInSeconds?: number): number {
  if (
    typeof expiresInSeconds === 'number' &&
    Number.isFinite(expiresInSeconds) &&
    expiresInSeconds > 0
  ) {
    return Math.max(30_000, Math.floor(expiresInSeconds * 0.8 * 1000));
  }
  return PROACTIVE_REFRESH_INTERVAL_MS;
}

function scheduleProactiveRefresh(expiresInSeconds = DEFAULT_ACCESS_TTL_SECONDS): void {
  clearProactiveRefreshTimer();
  const state = useAuthStore.getState();
  if (!state.isAuthenticated || !state.accessToken) {
    return;
  }

  proactiveRefreshTimer = setTimeout(() => {
    proactiveRefreshTimer = null;
    const latest = useAuthStore.getState();
    if (latest.isAuthenticated && latest.accessToken) {
      void runCoordinatedRefresh();
    }
  }, computeProactiveDelayMs(expiresInSeconds));
}

function getOrCreateAuthChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel !== 'function') {
    return null;
  }
  if (!authBroadcastChannel) {
    authBroadcastChannel = new BroadcastChannel(ADMIN_AUTH_CHANNEL_NAME);
    authBroadcastChannel.onmessage = (event: MessageEvent<AuthBroadcastMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.tabId === TAB_ID) {
        return;
      }

      if (msg.type === 'refresh_success' && msg.accessToken) {
        lastRefreshedAt = msg.refreshedAt ?? Date.now();
        if (msg.user) {
          useAuthStore.getState().setSession(msg.user, msg.accessToken);
        } else {
          useAuthStore.getState().setAccessToken(msg.accessToken);
        }
        useAuthStore.getState().clearConnectionIssue();
        scheduleProactiveRefresh(msg.expiresIn);
      } else if (msg.type === 'logout') {
        clearProactiveRefreshTimer();
        lastRefreshedAt = 0;
        useAuthStore.getState().clearSession();
      }
    };
  }
  return authBroadcastChannel;
}

function postAuthBroadcast(message: AuthBroadcastMessage): void {
  try {
    getOrCreateAuthChannel()?.postMessage(message);
  } catch {
    // Canal cerrado o no soportado en entorno de pruebas
  }
}

// Mantener temporizador sincronizado con setSession / clearSession
if (typeof useAuthStore.subscribe === 'function') {
  useAuthStore.subscribe((state, prevState) => {
    if (!state.isAuthenticated || !state.accessToken) {
      clearProactiveRefreshTimer();
      return;
    }
    if (state.accessToken !== prevState.accessToken && proactiveRefreshTimer === null) {
      scheduleProactiveRefresh(DEFAULT_ACCESS_TTL_SECONDS);
    }
  });
}

async function withRefreshLock(fn: () => Promise<RefreshOutcome>): Promise<RefreshOutcome> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (locks && typeof locks.request === 'function') {
    return locks.request(ADMIN_REFRESH_LOCK_NAME, fn);
  }
  return fn();
}

async function performRefreshFetch(): Promise<RefreshOutcome> {
  const tokenBeforeLock = useAuthStore.getState().accessToken;
  const refreshedAtBeforeLock = lastRefreshedAt;

  return withRefreshLock(async () => {
    const storeNow = useAuthStore.getState();
    const tokenChangedByPeer =
      storeNow.accessToken &&
      storeNow.accessToken !== tokenBeforeLock &&
      lastRefreshedAt > refreshedAtBeforeLock;
    const peerJustRefreshedWhenEmpty =
      !tokenBeforeLock &&
      Boolean(storeNow.accessToken) &&
      lastRefreshedAt > 0 &&
      Date.now() - lastRefreshedAt < CROSS_TAB_FRESH_MS;

    if (tokenChangedByPeer || peerJustRefreshedWhenEmpty) {
      if (storeNow.accessToken) {
        return { outcome: 'ok', accessToken: storeNow.accessToken };
      }
    }

    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Client': 'web-admin',
        },
      });

      if (response.ok) {
        const data = (await response.json()) as {
          accessToken?: string;
          expiresIn?: number;
          user?: AdminUser;
          data?: {
            tokens?: {
              accessToken?: string;
              expiresIn?: number;
            };
            user?: AdminUser;
          };
        };

        const accessToken = data.data?.tokens?.accessToken ?? data.accessToken;
        const expiresIn = data.data?.tokens?.expiresIn ?? data.expiresIn;
        const user = data.data?.user ?? data.user;

        if (!accessToken) {
          useAuthStore.getState().clearSession();
          return { outcome: 'unauthorized', message: 'Respuesta de sesión incompleta' };
        }

        lastRefreshedAt = Date.now();
        if (user) {
          useAuthStore.getState().setSession(user, accessToken);
        } else {
          useAuthStore.getState().setAccessToken(accessToken);
        }
        useAuthStore.getState().clearConnectionIssue();
        scheduleProactiveRefresh(expiresIn);
        postAuthBroadcast({
          type: 'refresh_success',
          tabId: TAB_ID,
          accessToken,
          user,
          expiresIn,
          refreshedAt: lastRefreshedAt,
        });
        return { outcome: 'ok', accessToken };
      }

      let errorMessage = `HTTP ${response.status}: ${response.statusText || 'Error'}`;
      let errorCode: string | undefined;
      let retryAfterSeconds: number | undefined;
      try {
        const errorJson = (await response.json()) as {
          message?: string;
          code?: string;
          retryAfterSeconds?: number;
        };
        if (errorJson.message) errorMessage = errorJson.message;
        errorCode = errorJson.code;
        if (errorJson.retryAfterSeconds !== undefined) {
          retryAfterSeconds = Number(errorJson.retryAfterSeconds);
        }
      } catch {
        // Ignorar cuerpos no JSON
      }

      const retryHeader = response.headers?.get?.('retry-after');
      if (retryHeader && !retryAfterSeconds) {
        const parsed = Number.parseInt(retryHeader, 10);
        if (!Number.isNaN(parsed)) {
          retryAfterSeconds = parsed;
        }
      }

      if (response.status === 401) {
        useAuthStore.getState().clearSession();
        return { outcome: 'unauthorized', message: errorMessage };
      }

      if (response.status === 403 && errorCode === 'AUTH_ACCOUNT_SUSPENDED') {
        useAuthStore.getState().clearSession();
        return { outcome: 'suspended', message: errorMessage };
      }

      if (isTransientStatusCode(response.status)) {
        const friendly =
          response.status === 429
            ? 'Demasiadas solicitudes al servidor. Reintentando en breve sin perder tus cambios.'
            : 'El servidor está iniciando o temporalmente no disponible. Tus cambios siguen protegidos.';
        recordTransientConnectionIssue(response.status, friendly, retryAfterSeconds);
        return {
          outcome: 'transient',
          statusCode: response.status,
          message: friendly,
          retryAfterSeconds,
        };
      }

      return {
        outcome: 'transient',
        statusCode: response.status,
        message: errorMessage,
        retryAfterSeconds,
      };
    } catch {
      const msg =
        'Sin conexión con el servidor. Tus cambios locales siguen protegidos mientras reconectamos.';
      recordTransientConnectionIssue(0, msg);
      return { outcome: 'transient', statusCode: 0, message: msg };
    }
  });
}

async function runCoordinatedRefresh(): Promise<RefreshOutcome> {
  if (!refreshPromise) {
    getOrCreateAuthChannel();
    refreshPromise = performRefreshFetch().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export function broadcastAdminLogout(): void {
  clearProactiveRefreshTimer();
  lastRefreshedAt = 0;
  postAuthBroadcast({ type: 'logout', tabId: TAB_ID });
}

export function resetAdminHttpStateForTests(): void {
  clearProactiveRefreshTimer();
  refreshPromise = null;
  restorePromise = null;
  lastRefreshedAt = 0;
  if (authBroadcastChannel) {
    authBroadcastChannel.close();
    authBroadcastChannel = null;
  }
}

/**
 * Spec 008 (R-001) & Spec 020 (R-002): Restaura la sesión administrativa en recarga de página (F5)
 * usando coordinación single-flight y cross-tab sin expulsar ante fallos transitorios.
 */
export async function restoreSession(): Promise<AdminUser | null> {
  if (restorePromise) {
    return restorePromise;
  }

  restorePromise = (async () => {
    try {
      getOrCreateAuthChannel();
      const currentToken = useAuthStore.getState().accessToken;
      const currentUser = useAuthStore.getState().user;

      if (currentToken && currentUser) {
        return currentUser;
      }

      const refreshResult = await runCoordinatedRefresh();
      if (refreshResult.outcome !== 'ok') {
        return null;
      }

      const storeUser = useAuthStore.getState().user;
      if (storeUser) {
        return storeUser;
      }

      const me = await adminGetMe();
      return me;
    } catch (err) {
      if (err instanceof AdminApiError && isTransientStatusCode(err.statusCode)) {
        recordTransientConnectionIssue(err.statusCode, err.message, err.retryAfterSeconds);
        return null;
      }
      useAuthStore.getState().clearSession();
      return null;
    } finally {
      restorePromise = null;
    }
  })();

  return restorePromise;
}

/**
 * Intenta restablecer la conectividad administrativa manualmente o ante eventos `online` / `visibilitychange`.
 */
export async function reconnectAdminSession(): Promise<boolean> {
  const { isAuthenticated } = useAuthStore.getState();
  try {
    if (isAuthenticated) {
      await adminGetMe();
      useAuthStore.getState().clearConnectionIssue();
      return true;
    }
    const restored = await restoreSession();
    return Boolean(restored);
  } catch {
    return false;
  }
}

export async function adminHttp<T>(
  path: string,
  options: RequestInit = {},
  isRetry = false,
): Promise<T> {
  getOrCreateAuthChannel();
  const token = useAuthStore.getState().accessToken;

  const headers = new Headers(options.headers ?? {});
  if (
    !headers.has('Content-Type') &&
    options.body !== undefined &&
    !(options.body instanceof FormData)
  ) {
    headers.set('Content-Type', 'application/json');
  }

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include', // Necesario para transportar cookies httpOnly de refresh
    });
  } catch {
    const networkMsg = 'No hay conexión con el servidor. Verifique su conexión a internet.';
    if (useAuthStore.getState().isAuthenticated) {
      recordTransientConnectionIssue(0, networkMsg);
    }
    throw new AdminApiError(0, networkMsg, 'NetworkError', undefined, 'NETWORK_ERROR');
  }

  if (
    response.status === 401 &&
    !isRetry &&
    !path.includes('/auth/login') &&
    !path.includes('/auth/refresh')
  ) {
    const refreshResult = await runCoordinatedRefresh();

    if (refreshResult.outcome === 'ok') {
      return adminHttp<T>(path, options, true);
    }

    if (refreshResult.outcome === 'transient') {
      throw new AdminApiError(
        refreshResult.statusCode,
        refreshResult.message,
        'ServiceUnavailable',
        undefined,
        'TRANSIENT_REFRESH_FAILURE',
        refreshResult.retryAfterSeconds,
      );
    }

    throw new AdminApiError(401, 'Sesión expirada', 'Unauthorized');
  }

  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    let errorName = response.statusText;
    let errorCode: string | undefined;
    let retryAfterSeconds: number | undefined;
    let details: unknown;

    try {
      const errorJson = (await response.json()) as {
        message?: string;
        error?: string;
        code?: string;
        retryAfterSeconds?: number;
        [key: string]: unknown;
      };
      if (errorJson.message) errorMessage = errorJson.message;
      if (errorJson.error) errorName = errorJson.error;
      errorCode = errorJson.code;
      if (errorJson.retryAfterSeconds !== undefined) {
        retryAfterSeconds = Number(errorJson.retryAfterSeconds);
      }
      details = errorJson;
    } catch {
      // Ignorar si el cuerpo no es JSON
    }

    const retryHeader = response.headers?.get?.('retry-after');
    if (retryHeader && !retryAfterSeconds) {
      const parsed = Number.parseInt(retryHeader, 10);
      if (!Number.isNaN(parsed)) {
        retryAfterSeconds = parsed;
      }
    }

    if (response.status === 401 && !path.includes('/auth/login')) {
      useAuthStore.getState().clearSession();
    } else if (response.status === 403 && errorCode === 'AUTH_ACCOUNT_SUSPENDED') {
      useAuthStore.getState().clearSession();
    } else if (
      response.status === 403 &&
      (errorCode === 'PASSWORD_CHANGE_REQUIRED' ||
        errorMessage.toLowerCase().includes('cambiar su contraseña'))
    ) {
      useAuthStore.getState().updateUser({ mustChangePassword: true });
    } else if (isTransientStatusCode(response.status) && useAuthStore.getState().isAuthenticated) {
      recordTransientConnectionIssue(response.status, errorMessage, retryAfterSeconds);
    }

    throw new AdminApiError(
      response.status,
      errorMessage,
      errorName,
      details,
      errorCode,
      retryAfterSeconds,
    );
  }

  if (useAuthStore.getState().connectionIssue !== null) {
    useAuthStore.getState().clearConnectionIssue();
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  return response.json() as Promise<T>;
}

export async function adminLogin(
  identifier: string,
  password: string,
): Promise<{ user: AdminUser; accessToken: string }> {
  const trimmedIdentifier = identifier.trim();
  const loginPayload: Record<string, string> = {
    username: trimmedIdentifier,
    password,
  };
  if (trimmedIdentifier.includes('@')) {
    loginPayload.email = trimmedIdentifier;
  }

  const res = await adminHttp<{
    user?: AdminUser;
    accessToken?: string;
    expiresIn?: number;
    data?: {
      user: AdminUser;
      tokens: {
        accessToken: string;
        expiresIn?: number;
      };
    };
  }>('/auth/login', {
    method: 'POST',
    headers: {
      'X-Client': 'web-admin',
    },
    body: JSON.stringify(loginPayload),
  });

  const user = res.data?.user ?? res.user;
  const accessToken = res.data?.tokens?.accessToken ?? res.accessToken;
  const expiresIn = res.data?.tokens?.expiresIn ?? res.expiresIn;

  if (!user || !accessToken) {
    throw new AdminApiError(500, 'Respuesta de autenticación incompleta');
  }

  lastRefreshedAt = Date.now();
  useAuthStore.getState().setSession(user, accessToken);
  scheduleProactiveRefresh(expiresIn);
  return { user, accessToken };
}

export async function adminLogout(): Promise<void> {
  try {
    await adminHttp('/auth/logout', {
      method: 'POST',
      headers: {
        'X-Client': 'web-admin',
      },
    });
  } catch {
    // Permitir cierre de sesión local incluso si el backend es inalcanzable
  } finally {
    broadcastAdminLogout();
    useAuthStore.getState().clearSession();
  }
}

export async function adminChangePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ message: string }> {
  const res = await adminHttp<{ message: string }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  useAuthStore.getState().updateUser({ mustChangePassword: false });
  return res;
}

export async function adminGetMe(): Promise<AdminUser> {
  const res = await adminHttp<{ user?: AdminUser; data?: AdminUser }>('/auth/me', {
    method: 'GET',
  });
  const resolvedUser = res.data ?? res.user;
  if (!resolvedUser) {
    throw new AdminApiError(500, 'Respuesta de perfil de usuario incompleta');
  }
  useAuthStore.getState().setUser(resolvedUser);
  return resolvedUser;
}
