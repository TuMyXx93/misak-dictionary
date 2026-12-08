import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioPlayerProvider } from '@/contexts/AudioPlayerContext';
import { GlobalSearchProvider } from '@/contexts/GlobalSearchContext';
import { PublicLayout } from './PublicLayout';

const mockFetch = vi.fn();

describe('PublicLayout — Gate de Acceso Público y Vista Previa Editorial (v0.7.1)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockReset();
    document.querySelector('meta[name="robots"]')?.remove();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.querySelector('meta[name="robots"]')?.remove();
  });

  function renderPublicShell(initialPath = '/') {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const memoryRouter = createMemoryRouter(
      [
        {
          element: <PublicLayout />,
          children: [
            {
              path: '/',
              element: <div>Contenido Público del Diccionario</div>,
            },
          ],
        },
        {
          path: '/admin/login',
          element: <div>Login Editorial</div>,
        },
        {
          path: '/admin',
          element: <div>Panel Admin</div>,
        },
      ],
      { initialEntries: [initialPath] },
    );

    return render(
      <QueryClientProvider client={queryClient}>
        <AudioPlayerProvider>
          <GlobalSearchProvider>
            <RouterProvider router={memoryRouter} />
          </GlobalSearchProvider>
        </AudioPlayerProvider>
      </QueryClientProvider>,
    );
  }

  it('muestra pantalla institucional con meta noindex, enlace a /admin/login y sin peticiones a /auth/refresh cuando está restringido al público', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          publicAccessEnabled: false,
          previewAllowed: false,
          message:
            'El diccionario se encuentra temporalmente en etapa de revisión y actualización por parte del equipo lingüístico.',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    renderPublicShell('/');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: /diccionario en revisión y actualización/i,
        }),
      ).toBeInTheDocument();
    });

    expect(screen.queryByText('Contenido Público del Diccionario')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /acceso para el equipo editorial/i })).toHaveAttribute(
      'href',
      '/admin/login',
    );
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(String(mockFetch.mock.calls[0]?.[0])).toContain('/api/public/status');
    expect(mockFetch.mock.calls.some((call) => String(call[0]).includes('/auth/refresh'))).toBe(
      false,
    );
  });

  it('permite navegar el diccionario con banner editorial y enlace a /admin cuando previewAllowed=true', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          publicAccessEnabled: false,
          previewAllowed: true,
          message: 'El diccionario se encuentra temporalmente en etapa de revisión.',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    renderPublicShell('/');

    await waitFor(() => {
      expect(screen.getByText('Contenido Público del Diccionario')).toBeInTheDocument();
    });

    const banner = screen.getByRole('complementary', {
      name: /aviso de vista previa editorial/i,
    });
    expect(banner).toHaveTextContent(
      'Acceso público restringido — Vista previa activa para el equipo editorial',
    );
    expect(screen.getByRole('link', { name: /volver al panel \/admin/i })).toHaveAttribute(
      'href',
      '/admin',
    );
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
  });

  it('renderiza normalmente el portal sin banner ni pantalla restringida cuando publicAccessEnabled=true', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          publicAccessEnabled: true,
          previewAllowed: false,
          message: 'El diccionario público está disponible.',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    renderPublicShell('/');

    await waitFor(() => {
      expect(screen.getByText('Contenido Público del Diccionario')).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('complementary', { name: /aviso de vista previa editorial/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /diccionario en revisión y actualización/i }),
    ).not.toBeInTheDocument();
    expect(document.title).toBe('Wamtɵrmarɵpik – Diccionario');
    expect(screen.getByRole('status')).toHaveTextContent('Wamtɵrmarɵpik – Diccionario');
    expect(screen.getByRole('status').textContent).not.toContain('Wamtɵrmarɵpik — Wamtɵrmarɵpik');
    expect(screen.getByRole('status').textContent).not.toContain('Misak Dictionary');
  });
});
