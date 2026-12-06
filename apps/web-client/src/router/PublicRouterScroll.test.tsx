/**
 * PublicRouterScroll.test.tsx
 * Spec 015 (R-002, R-003, R-007, R-010) — Pruebas de integración con createMemoryRouter:
 * - Reinicio determinista de scroll hacia adelante (Campo -> Subcampo -> Microcampo).
 * - Restauración de scroll al navegar atrás en el historial.
 * - Prioridad de deep linking (#term-*) sobre ScrollRestoration y useRouteFocus.
 * - Persistencia del shell público (PublicHeader y DraggableSearchTrigger no se remontan).
 * - Recuperación de foco en <h1> cuando una vista resuelve tras estado isLoading.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioPlayerProvider } from '@/contexts/AudioPlayerContext';
import { GlobalSearchProvider } from '@/contexts/GlobalSearchContext';
import { routes } from '@/router/index';
import { fetchSemanticFieldBySlug } from '@/services/dictionaryApi';
import { apiClientMockOk } from '@/test/apiFixtures';

vi.mock('@/services/dictionaryApi', async () => {
  const { apiClientMockOk: mockOk } = await import('@/test/apiFixtures');
  const actual = await vi.importActual<typeof import('@/services/dictionaryApi')>(
    '@/services/dictionaryApi',
  );
  return {
    ...actual,
    fetchPublicStatus: vi.fn(mockOk.fetchPublicStatus),
    fetchSemanticFields: vi.fn(mockOk.fetchSemanticFields),
    fetchSemanticFieldsSummary: vi.fn(async () => {
      const fields = await mockOk.fetchSemanticFields();
      return fields.map((f, index) => ({
        id: f.id,
        codigo: f.codigo,
        slug: f.slug,
        namtrikTermino: f.namtrikTermino,
        espanolTermino: f.espanolTermino,
        namtrikDescripcion: f.namtrikDescripcion,
        espanolDescripcion: f.espanolDescripcion,
        imagen: f.imagen ?? null,
        posicion: index + 1,
        estado: 'ratificado',
        _count: { subcampos: f.subcampos?.length ?? 0 },
        portada: null,
      }));
    }),
    fetchSemanticFieldBySlug: vi.fn(mockOk.fetchSemanticFieldBySlug),
    fetchHomeSlots: vi.fn(mockOk.fetchHomeSlots),
    fetchSearch: vi.fn(mockOk.fetchSearch),
  };
});

const renderWithRealRouter = (initialEntries: string[]) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 60_000 },
    },
  });

  const memoryRouter = createMemoryRouter(routes, { initialEntries });

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AudioPlayerProvider>
        <GlobalSearchProvider>
          <RouterProvider router={memoryRouter} />
        </GlobalSearchProvider>
      </AudioPlayerProvider>
    </QueryClientProvider>,
  );

  return { ...utils, memoryRouter };
};

describe('Integración PublicRouter + ScrollRestoration (Spec 015)', () => {
  let currentScrollY = 0;
  let scrollToSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    currentScrollY = 0;

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get: () => currentScrollY,
    });

    scrollToSpy = vi.fn((arg1: ScrollToOptions | number, arg2?: number) => {
      if (typeof arg1 === 'number') {
        currentScrollY = arg2 ?? 0;
      } else if (arg1 && typeof arg1.top === 'number') {
        currentScrollY = arg1.top;
      }
    });
    window.scrollTo = scrollToSpy as unknown as typeof window.scrollTo;

    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(fetchSemanticFieldBySlug).mockImplementation(
      apiClientMockOk.fetchSemanticFieldBySlug,
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('reinicia el scroll al avanzar Campo -> Subcampo -> Microcampo y lo restaura al navegar atrás', async () => {
    const { memoryRouter } = renderWithRealRouter(['/campos/ya']);

    // Esperar a que cargue Campo "Ya"
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Ya' })).toBeInTheDocument();
    });

    // Simular scroll hacia abajo en CampoPage y navegar a Subcampo
    currentScrollY = 640;
    scrollToSpy.mockClear();

    const subcampoLink = screen.getByRole('link', { name: /Namui/i });
    fireEvent.click(subcampoLink);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Namui' })).toBeInTheDocument();
    });
    expect(scrollToSpy).toHaveBeenCalledWith(0, 0);
    expect(window.scrollY).toBe(0);

    // Simular scroll hacia abajo en SubfieldPage y navegar a Microcampo
    currentScrollY = 480;
    scrollToSpy.mockClear();

    const microcampoLink = screen.getByRole('link', { name: /Kawe/i });
    fireEvent.click(microcampoLink);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Kawe' })).toBeInTheDocument();
    });
    expect(scrollToSpy).toHaveBeenCalledWith(0, 0);
    expect(window.scrollY).toBe(0);

    // Navegar atrás al Subcampo -> restaura scroll guardado (480)
    scrollToSpy.mockClear();
    await act(async () => {
      await memoryRouter.navigate(-1);
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Namui' })).toBeInTheDocument();
      expect(scrollToSpy).toHaveBeenCalledWith(0, 480);
    });
  });

  it('mantiene intactas las instancias de PublicHeader y DraggableSearchTrigger entre rutas públicas', async () => {
    const { container } = renderWithRealRouter(['/campos']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: 'Campos semánticos' }),
      ).toBeInTheDocument();
    });

    const initialHeader = container.querySelector('header');
    expect(initialHeader).toBeInTheDocument();

    // En /campos el FAB flotante se oculta por el buscador inline; al entrar a /campos/ya aparece
    const yaCardLink = await waitFor(() => {
      const link = container.querySelector('a[href="/campos/ya"]');
      expect(link).toBeInTheDocument();
      return link as HTMLElement;
    });
    fireEvent.click(yaCardLink);
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Ya' })).toBeInTheDocument();
    });

    expect(container.querySelector('header')).toBe(initialHeader);
    const initialSearchFab = screen.getByRole('button', {
      name: /Abrir buscador del diccionario/i,
    });
    expect(initialSearchFab).toBeInTheDocument();

    // Navegar a Subcampo -> Microcampo conservando la misma instancia de Header y FAB
    fireEvent.click(screen.getByRole('link', { name: /Namui/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Namui' })).toBeInTheDocument();
    });

    expect(container.querySelector('header')).toBe(initialHeader);
    expect(screen.getByRole('button', { name: /Abrir buscador del diccionario/i })).toBe(
      initialSearchFab,
    );

    fireEvent.click(screen.getByRole('link', { name: /Kawe/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Kawe' })).toBeInTheDocument();
    });

    expect(container.querySelector('header')).toBe(initialHeader);
    expect(screen.getByRole('button', { name: /Abrir buscador del diccionario/i })).toBe(
      initialSearchFab,
    );
  });

  it('prioriza deep linking (#term-1) sobre ScrollRestoration y evita que useRouteFocus regrese al h1', async () => {
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    renderWithRealRouter(['/campos/ya/namui/kawe#term-1']);

    await waitFor(() => {
      const termEl = document.getElementById('term-1');
      expect(termEl).toBeInTheDocument();
      expect(termEl).toHaveAttribute('data-deep-linked', 'true');
    });

    const h1 = screen.getByRole('heading', { level: 1, name: 'Kawe' });
    expect(document.activeElement).not.toBe(h1);
    expect(scrollIntoViewMock).toHaveBeenCalled();
  });

  it('recupera el foco en <h1> cuando la página resuelve tras un estado isLoading', async () => {
    let resolveField:
      | ((value: Awaited<ReturnType<typeof fetchSemanticFieldBySlug>>) => void)
      | null = null;
    vi.mocked(fetchSemanticFieldBySlug).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveField = resolve;
        }),
    );

    renderWithRealRouter(['/campos/ya']);

    // Estado inicial de carga sin h1 y promesa pendiente capturada
    await waitFor(() => {
      expect(screen.getByText(/Cargando campo semántico/i)).toBeInTheDocument();
      expect(resolveField).not.toBeNull();
    });
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();

    // Resolver consulta asíncrona
    const fieldData = await apiClientMockOk.fetchSemanticFieldBySlug('ya');
    await act(async () => {
      resolveField?.(fieldData);
    });

    await waitFor(() => {
      const h1 = screen.getByRole('heading', { level: 1, name: 'Ya' });
      expect(h1).toBeInTheDocument();
      expect(document.activeElement).toBe(h1);
      expect(h1).toHaveClass('focus:outline-none', 'focus-visible:outline-none');
    });
  });

  it('mantiene focus:outline-none y focus-visible:outline-none en <h1> tras navegar hacia un subcampo (R-007 v0.1.1)', async () => {
    renderWithRealRouter(['/campos/ya']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Ya' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('link', { name: /Namui/i }));

    await waitFor(() => {
      const subH1 = screen.getByRole('heading', { level: 1, name: 'Namui' });
      expect(subH1).toHaveAttribute('tabindex', '-1');
      expect(subH1).toHaveClass('focus:outline-none', 'focus-visible:outline-none');
      expect(document.activeElement).toBe(subH1);
    });
  });
});
