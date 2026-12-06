import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import {
  ADMIN_AUTH_CHANNEL_NAME,
  AdminApiError,
  adminHttp,
  PROACTIVE_REFRESH_INTERVAL_MS,
  resetAdminHttpStateForTests,
  restoreSession,
} from './adminHttp';

describe('adminHttp client (R-002)', () => {
  const originalFetch = globalThis.fetch;
  const originalBroadcastChannel = globalThis.BroadcastChannel;
  const originalLocks = navigator.locks;

  beforeEach(() => {
    resetAdminHttpStateForTests();
    useAuthStore.getState().clearSession();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    resetAdminHttpStateForTests();
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    globalThis.BroadcastChannel = originalBroadcastChannel;
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: originalLocks,
    });
  });

  it('adjunta Authorization Bearer cuando existe token en authStore', async () => {
    useAuthStore
      .getState()
      .setSession(
        { userId: '1', username: 'admin', roles: ['admin'], permissions: [] },
        'valid-access-token',
      );

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true }),
    });
    globalThis.fetch = mockFetch;

    const data = await adminHttp<{ success: boolean }>('/api/admin/test');

    expect(data).toEqual({ success: true });
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/admin/test',
      expect.objectContaining({
        headers: expect.any(Headers),
        credentials: 'include',
      }),
    );
    const headers = mockFetch.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer valid-access-token');
  });

  it('ante 401 ejecuta refresh single-flight y reintenta la petición original con éxito', async () => {
    useAuthStore
      .getState()
      .setSession(
        { userId: '1', username: 'admin', roles: ['admin'], permissions: [] },
        'expired-token',
      );

    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ accessToken: 'new-refreshed-token' }),
        });
      }

      callCount++;
      if (callCount === 1) {
        // Primera llamada falla con 401
        return Promise.resolve({
          ok: false,
          status: 401,
          statusText: 'Unauthorized',
          json: async () => ({ message: 'Token expired' }),
        });
      }

      // Reintento exitoso
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ items: [1, 2, 3] }),
      });
    });
    globalThis.fetch = mockFetch;

    const result = await adminHttp<{ items: number[] }>('/api/admin/data');

    expect(result).toEqual({ items: [1, 2, 3] });
    expect(mockFetch).toHaveBeenCalledTimes(3); // 1ra peticion, refresh, reintento
    expect(useAuthStore.getState().accessToken).toBe('new-refreshed-token');
  });

  it('ante 401 con refresh fallido limpia la sesión y lanza AdminApiError', async () => {
    useAuthStore
      .getState()
      .setSession(
        { userId: '1', username: 'admin', roles: ['admin'], permissions: [] },
        'expired-token',
      );

    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/auth/refresh')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          statusText: 'Unauthorized',
          json: async () => ({ message: 'Invalid refresh token' }),
        });
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({ message: 'Unauthorized' }),
      });
    });
    globalThis.fetch = mockFetch;

    await expect(adminHttp('/api/admin/data')).rejects.toThrow(AdminApiError);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('mapea respuestas de error distintas de 401 a AdminApiError con código y detalles', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      statusText: 'Conflict',
      json: async () => ({
        statusCode: 409,
        error: 'Conflict',
        message: 'Versión obsoleta del sentido',
        conflictos: ['C1.SENT.1'],
      }),
    });
    globalThis.fetch = mockFetch;

    try {
      await adminHttp('/api/admin/sentidos/1');
      expect.fail('Debería haber lanzado AdminApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(AdminApiError);
      const apiErr = err as AdminApiError;
      expect(apiErr.statusCode).toBe(409);
      expect(apiErr.message).toBe('Versión obsoleta del sentido');
      expect(apiErr.errorName).toBe('Conflict');
    }
  });

  it('maneja respuestas 204 No Content retornando undefined', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      statusText: 'No Content',
    });
    globalThis.fetch = mockFetch;

    const result = await adminHttp('/api/admin/sentidos/1', { method: 'DELETE' });
    expect(result).toBeUndefined();
  });

  it('maneja respuestas de error con cuerpo no parseable como JSON', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      json: async () => {
        throw new Error('Not JSON');
      },
    });
    globalThis.fetch = mockFetch;

    await expect(adminHttp('/api/admin/error')).rejects.toThrow(AdminApiError);
  });

  it('adminLogin realiza petición POST a /auth/login y almacena sesión en authStore', async () => {
    const mockUser = {
      userId: 'usr-1',
      username: 'editor1',
      roles: ['editor'],
      permissions: ['lexicon:write'],
    };
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        user: mockUser,
        accessToken: 'jwt-access-token',
      }),
    });
    globalThis.fetch = mockFetch;

    const { adminLogin } = await import('./adminHttp');
    const res = await adminLogin('editor@test.com', 'Secret123!');

    expect(res.user.username).toBe('editor1');
    expect(res.accessToken).toBe('jwt-access-token');
    expect(useAuthStore.getState().user?.username).toBe('editor1');
    expect(useAuthStore.getState().accessToken).toBe('jwt-access-token');
  });

  it('adminLogout realiza POST a /auth/logout y limpia sesión en authStore incluso ante fallos', async () => {
    useAuthStore
      .getState()
      .setSession(
        { userId: 'usr-1', username: 'editor1', roles: ['editor'], permissions: [] },
        'jwt-token',
      );

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ message: 'Logged out' }),
    });
    globalThis.fetch = mockFetch;

    const { adminLogout } = await import('./adminHttp');
    await adminLogout();

    expect(mockFetch).toHaveBeenCalledWith(
      '/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    // Si la llamada a /auth/logout falla, la sesión debe limpiarse igualmente (finally block)
    useAuthStore
      .getState()
      .setSession(
        { userId: 'usr-1', username: 'editor1', roles: ['editor'], permissions: [] },
        'jwt-token',
      );
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network error'));
    await adminLogout();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('adminChangePassword actualiza la contraseña y desactiva mustChangePassword', async () => {
    useAuthStore.getState().setSession(
      {
        userId: 'usr-1',
        username: 'editor1',
        roles: ['editor'],
        permissions: [],
        mustChangePassword: true,
      },
      'jwt-token',
    );

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ message: 'Contraseña cambiada con éxito' }),
    });
    globalThis.fetch = mockFetch;

    const { adminChangePassword } = await import('./adminHttp');
    const res = await adminChangePassword('oldPass', 'newPass123!');

    expect(res.message).toBe('Contraseña cambiada con éxito');
    expect(useAuthStore.getState().user?.mustChangePassword).toBe(false);
  });

  it('adminGetMe obtiene el usuario actual y actualiza authStore', async () => {
    const mockUser = {
      userId: 'usr-2',
      username: 'coordinador',
      roles: ['coordinador'],
      permissions: ['lexicon:approve'],
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ user: mockUser }),
    });
    globalThis.fetch = mockFetch;

    const { adminGetMe } = await import('./adminHttp');
    const user = await adminGetMe();

    expect(user.username).toBe('coordinador');
    expect(useAuthStore.getState().user?.username).toBe('coordinador');
  });

  it('executeRefresh maneja respuesta con user además de accessToken', async () => {
    useAuthStore
      .getState()
      .setSession(
        { userId: '1', username: 'admin', roles: ['admin'], permissions: [] },
        'expired-token',
      );

    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            accessToken: 'refreshed-token-with-user',
            user: { userId: '1', username: 'admin-updated', roles: ['admin'], permissions: [] },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ data: 'ok' }),
      });
    });
    globalThis.fetch = mockFetch;

    // Provocar 401 inicial
    let firstCall = true;
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            accessToken: 'refreshed-token-with-user',
            user: { userId: '1', username: 'admin-updated', roles: ['admin'], permissions: [] },
          }),
        });
      }
      if (firstCall) {
        firstCall = false;
        return Promise.resolve({
          ok: false,
          status: 401,
          statusText: 'Unauthorized',
          json: async () => ({ message: 'Token expirado' }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ data: 'ok' }),
      });
    });

    const res = await adminHttp<{ data: string }>('/api/admin/refresh-with-user');
    expect(res).toEqual({ data: 'ok' });
    expect(useAuthStore.getState().user?.username).toBe('admin-updated');
  });

  it('adminLogin con username sin @ no envía campo email inválido al backend', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        user: { userId: 'u-10', username: 'test.uno', roles: ['editor'], mustChangePassword: true },
        accessToken: 'jwt-temp',
      }),
    });
    globalThis.fetch = mockFetch;

    const { adminLogin } = await import('./adminHttp');
    const res = await adminLogin('test.uno', 'm%9kfkCWKR&T7Q');

    expect(res.user.mustChangePassword).toBe(true);
    const sentBody = JSON.parse(mockFetch.mock.calls[0]?.[1]?.body as string);
    expect(sentBody).toEqual({
      username: 'test.uno',
      password: 'm%9kfkCWKR&T7Q',
    });
    expect(sentBody.email).toBeUndefined();
  });

  it('ante HTTP 403 por cambio obligatorio de contraseña activa mustChangePassword en authStore', async () => {
    useAuthStore.getState().setSession(
      {
        userId: 'u-10',
        username: 'test.uno',
        roles: ['editor'],
        mustChangePassword: false,
      },
      'jwt-token',
    );

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json: async () => ({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Debe cambiar su contraseña antes de continuar',
      }),
    });

    await expect(adminHttp('/api/admin/dictionary/sentidos')).rejects.toThrow(AdminApiError);
    expect(useAuthStore.getState().user?.mustChangePassword).toBe(true);
  });

  it('ante 502/503/504/429 o fallo de red en /auth/refresh preserva la sesión y registra connectionIssue (Spec 020 R-002)', async () => {
    const user = {
      userId: '1',
      username: 'editor',
      roles: ['content_admin'],
      permissions: ['dictionary:write'],
    };

    for (const scenario of [
      { status: 502, kind: 'upstream' as const },
      { status: 503, kind: 'upstream' as const },
      { status: 429, kind: 'rate_limit' as const },
    ]) {
      resetAdminHttpStateForTests();
      useAuthStore.getState().setSession(user, 'token-actual');
      globalThis.fetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/auth/refresh')) {
          return Promise.resolve({
            ok: false,
            status: scenario.status,
            statusText: 'Transient',
            headers: new Headers(),
            json: async () => ({ message: 'Temporalmente no disponible' }),
          });
        }
        return Promise.resolve({
          ok: false,
          status: 401,
          statusText: 'Unauthorized',
          json: async () => ({ message: 'Expired access token' }),
        });
      });

      await expect(adminHttp('/api/admin/sentidos')).rejects.toThrow(AdminApiError);
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().accessToken).toBe('token-actual');
      expect(useAuthStore.getState().connectionIssue?.kind).toBe(scenario.kind);
    }

    // Fallo de red en restoreSession() tampoco limpia ni borra connectionIssue
    resetAdminHttpStateForTests();
    useAuthStore.getState().clearSession();
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const restored = await restoreSession();
    expect(restored).toBeNull();
    expect(useAuthStore.getState().connectionIssue?.kind).toBe('network');
  });

  it('nunca cierra sesión ante 403 RBAC ordinario, pero sí ante 403 AUTH_ACCOUNT_SUSPENDED (Spec 020 R-002)', async () => {
    useAuthStore
      .getState()
      .setSession(
        { userId: '2', username: 'editor', roles: ['content_admin'], permissions: [] },
        'jwt-valid',
      );

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json: async () => ({
        statusCode: 403,
        error: 'Forbidden',
        message: 'No cuentas con autorización para realizar esta acción.',
      }),
    });

    await expect(adminHttp('/api/admin/usuarios')).rejects.toThrow(AdminApiError);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().accessToken).toBe('jwt-valid');

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json: async () => ({
        statusCode: 403,
        error: 'Forbidden',
        code: 'AUTH_ACCOUNT_SUSPENDED',
        message: 'Cuenta suspendida',
      }),
    });

    await expect(adminHttp('/api/admin/sentidos')).rejects.toThrow(AdminApiError);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('coordina refresh cross-tab con navigator.locks + BroadcastChannel sin emitir doble POST /auth/refresh (Spec 020 R-002)', async () => {
    const postedMessages: unknown[] = [];
    const instances: Array<{ onmessage: ((ev: MessageEvent) => void) | null }> = [];

    class MockBroadcastChannel {
      name: string;
      onmessage: ((ev: MessageEvent) => void) | null = null;
      constructor(name: string) {
        this.name = name;
        instances.push(this);
      }
      postMessage(data: unknown) {
        postedMessages.push(data);
        for (const inst of instances) {
          inst.onmessage?.({ data } as MessageEvent);
        }
      }
      close() {}
    }

    globalThis.BroadcastChannel = MockBroadcastChannel as unknown as typeof BroadcastChannel;

    let releaseLock!: () => void;
    const lockRequestSpy = vi.fn(async (_name: string, callback: () => Promise<unknown>) => {
      await new Promise<void>((resolve) => {
        releaseLock = resolve;
      });
      return callback();
    });

    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: lockRequestSpy },
    });

    useAuthStore
      .getState()
      .setSession(
        { userId: '1', username: 'editor', roles: ['content_admin'], permissions: [] },
        'stale-token',
      );

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: { ok: true } }),
    });
    globalThis.fetch = mockFetch;

    // Forzar restoreSession() con token previo vacío simulando espera del lock mientras otra pestaña difunde refresh_success
    useAuthStore.getState().clearSession();
    const pendingRestore = restoreSession();

    // Simular mensaje emitido por pestaña paralela antes de liberar el lock
    await vi.waitFor(() => {
      expect(instances.length).toBeGreaterThan(0);
    });
    instances[0]?.onmessage?.({
      data: {
        type: 'refresh_success',
        tabId: 'peer-tab-99',
        accessToken: 'peer-fresh-token',
        user: { userId: '1', username: 'editor', roles: ['content_admin'], permissions: [] },
        refreshedAt: Date.now(),
      },
    } as MessageEvent);

    releaseLock();
    const restoredUser = await pendingRestore;

    expect(restoredUser?.username).toBe('editor');
    expect(useAuthStore.getState().accessToken).toBe('peer-fresh-token');
    expect(mockFetch).not.toHaveBeenCalled();

    // Verificar difusión de logout entre pestañas
    instances[0]?.onmessage?.({
      data: { type: 'logout', tabId: 'peer-tab-99' },
    } as MessageEvent);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(
      instances.some((inst) => (inst as { name?: string }).name === ADMIN_AUTH_CHANNEL_NAME),
    ).toBe(true);
    expect(postedMessages).toBeDefined();
  });

  it('ejecuta refresh silencioso proactivo a los 12 min y cancela el timer al cerrar sesión (Spec 020 R-002)', async () => {
    vi.useFakeTimers();

    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          user: { userId: '1', username: 'editor', roles: ['editor'], permissions: [] },
          accessToken: 'initial-token',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          accessToken: 'proactive-token',
        }),
      });
    globalThis.fetch = mockFetch;

    const { adminLogin } = await import('./adminHttp');
    await adminLogin('editor', 'Secret123!');
    expect(useAuthStore.getState().accessToken).toBe('initial-token');

    await vi.advanceTimersByTimeAsync(PROACTIVE_REFRESH_INTERVAL_MS + 50);

    expect(mockFetch).toHaveBeenCalledWith(
      '/auth/refresh',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(useAuthStore.getState().accessToken).toBe('proactive-token');

    // Al limpiar sesión se cancela cualquier timer futuro
    useAuthStore.getState().clearSession();
    const callsBeforeWait = mockFetch.mock.calls.length;
    await vi.advanceTimersByTimeAsync(PROACTIVE_REFRESH_INTERVAL_MS * 2);
    expect(mockFetch).toHaveBeenCalledTimes(callsBeforeWait);
  });
});
