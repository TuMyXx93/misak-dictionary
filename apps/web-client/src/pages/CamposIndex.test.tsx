/**
 * CamposIndex Tests
 * Spec 003: índice alimentado por API (mock del cliente)
 */

import { screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { type ApiSemanticFieldSummary, fetchSemanticFieldsSummary } from '@/services/dictionaryApi';
import { renderWithQueryClient } from '../test/renderWithQueryClient';
import { CamposIndex } from './CamposIndex';

vi.mock('@/services/dictionaryApi', async () => {
  const { apiClientMockOk } = await import('../test/apiFixtures');
  const actual = await vi.importActual<typeof import('@/services/dictionaryApi')>(
    '@/services/dictionaryApi',
  );
  return {
    ...actual,
    fetchSemanticFieldsSummary: vi.fn(async () => {
      const fields = await apiClientMockOk.fetchSemanticFields();
      return fields.map(
        (f, index): ApiSemanticFieldSummary => ({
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
          _count: {
            subcampos: f.subcampos.length,
            sentidosUbicacion: f.sentidos?.length ?? 0,
          },
          portada: null,
        }),
      );
    }),
    fetchSemanticFields: vi.fn(apiClientMockOk.fetchSemanticFields),
    fetchSemanticFieldBySlug: vi.fn(apiClientMockOk.fetchSemanticFieldBySlug),
    fetchSearch: vi.fn(apiClientMockOk.fetchSearch),
  };
});

const renderCamposIndex = () =>
  renderWithQueryClient(
    <MemoryRouter initialEntries={['/campos']}>
      <Routes>
        <Route path="/campos" element={<CamposIndex />} />
      </Routes>
    </MemoryRouter>,
  );

describe('CamposIndex', () => {
  it('renderiza el título principal con escala fluida text-fluid-h1 y color blanco (R-010, R-011)', async () => {
    renderCamposIndex();
    await waitFor(() => {
      const h1 = screen.getByRole('heading', { level: 1, name: 'Campos semánticos' });
      expect(h1).toBeInTheDocument();
      expect(h1).toHaveClass('text-fluid-h1', 'font-display', 'font-bold', 'text-white');
      expect(h1).not.toHaveClass('text-primary');
    });
  });

  it('renderiza la descripción con Misak en cursiva', async () => {
    const { container } = renderCamposIndex();
    await waitFor(() => {
      const descP = container.querySelector('p');
      expect(descP).toHaveTextContent(/Explora los campos semánticos del diccionario Misak/i);
      expect(descP?.querySelector('i[lang="gum"]')?.textContent).toBe('Misak');
    });
  });

  it('no renderiza la insignia editorial superior', async () => {
    renderCamposIndex();
    await waitFor(() => {
      expect(
        screen.queryByText('Sabiduría del Territorio · Wamtɵrmarɵpik'),
      ).not.toBeInTheDocument();
    });
  });

  it('renderiza los campos desde la API incluyendo C5 Tusrmera y C6 Namui nu pirɵ', async () => {
    renderCamposIndex();
    await waitFor(() => {
      expect(screen.getByText('Ya')).toBeInTheDocument();
      expect(screen.getByText('La Casa')).toBeInTheDocument();
      expect(screen.getByText('Kau ushamera')).toBeInTheDocument();
      expect(screen.getByText('Tusrmera')).toBeInTheDocument();
      expect(screen.getByText('Namui nu pirɵ')).toBeInTheDocument();
    });
  });

  it('marca como Próximamente los campos sin subcampos ni términos directos', async () => {
    renderCamposIndex();
    await waitFor(() => {
      expect(screen.getAllByText('Próximamente').length).toBe(2);
    });
  });

  it('habilita C5 Tusrmera con 0 subcampos y 143 términos directos (plural y singular)', async () => {
    vi.mocked(fetchSemanticFieldsSummary).mockResolvedValueOnce([
      {
        id: '5',
        codigo: 'C5',
        slug: 'tusrmera',
        namtrikTermino: 'Tusrmera',
        espanolTermino: 'Las plantas',
        namtrikDescripcion: null,
        espanolDescripcion: 'Árboles, frailejones y helechos del territorio Misak.',
        posicion: 5,
        _count: { subcampos: 0, sentidosUbicacion: 143 },
        portada: null,
      },
      {
        id: '99',
        codigo: 'C99',
        slug: 'campo-unitario',
        namtrikTermino: 'Campo unitario',
        espanolTermino: 'Prueba singular',
        namtrikDescripcion: null,
        espanolDescripcion: 'Campo con un único término directo.',
        posicion: 6,
        _count: { subcampos: 0, sentidosUbicacion: 1 },
        portada: null,
      },
    ]);

    const { container } = renderCamposIndex();
    await waitFor(() => {
      expect(screen.getByText('Tusrmera')).toBeInTheDocument();
      expect(screen.getByText('143 términos')).toBeInTheDocument();
      expect(screen.getByText('1 término')).toBeInTheDocument();
    });

    const tusrmeraLink = container.querySelector('a[href="/campos/tusrmera"]');
    expect(tusrmeraLink).toBeInTheDocument();
    expect(tusrmeraLink).toHaveAttribute('aria-disabled', 'false');
    expect(container.querySelector('[data-icon-key="flora"]')).toBeInTheDocument();
    expect(screen.queryByText('Próximamente')).toBeNull();
  });

  it('muestra estado de error con reintento cuando la API falla', async () => {
    vi.mocked(fetchSemanticFieldsSummary).mockRejectedValueOnce(new Error('API 500'));
    renderCamposIndex();
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /reintentar/i })).toBeInTheDocument();
    });
  });

  it('evita backdrop-blur-md en tarjetas y mantiene SemanticFieldIcon en modo estático (Spec 016 R-002)', async () => {
    const { container } = renderCamposIndex();
    await waitFor(() => {
      expect(screen.getByText('Ya')).toBeInTheDocument();
    });

    const cards = Array.from(container.querySelectorAll('a[href^="/campos/"]'));
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      expect(card.className).not.toContain('backdrop-blur-md');
    }

    const icons = Array.from(container.querySelectorAll('.misak-field-icon'));
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon).toHaveAttribute('data-animated', 'false');
    }
  });

  it('muestra portada fotográfica y excluye estrictamente SemanticFieldIcon cuando el campo tiene portada (Spec 017 R-015)', async () => {
    vi.mocked(fetchSemanticFieldsSummary).mockResolvedValueOnce([
      {
        id: '1',
        codigo: 'C1',
        slug: 'ya',
        namtrikTermino: 'Ya',
        espanolTermino: 'La Casa',
        namtrikDescripcion: null,
        espanolDescripcion: 'El hogar Misak',
        posicion: 1,
        _count: { subcampos: 2 },
        portada: {
          id: '50',
          uuid: 'portada-uuid-1',
          altText: 'Casa tradicional Misak en Guambía',
          anchoPx: 1200,
          altoPx: 800,
          focalX: 50,
          focalY: 45,
          fallbackUrl: '/api/media/portada-uuid-1/stream',
          variants: [
            {
              perfil: 'card_640',
              width: 640,
              url: '/api/media/portada-uuid-1/stream?v=card_640&h=abcd1234',
              mimetype: 'image/webp',
            },
          ],
          creditos: {
            autor: 'Colectivo Misak',
            variante: 'Guambía',
            licencia: 'CC-BY-NC-SA',
            descripcionNamtrik: null,
            descripcionEspanol: null,
          },
        },
      },
    ]);

    const { container } = renderCamposIndex();
    await waitFor(() => {
      expect(screen.getByText('Ya')).toBeInTheDocument();
    });

    const img = container.querySelector('img[alt="Casa tradicional Misak en Guambía"]');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('fetchpriority', 'high');
    expect(container.querySelector('.misak-field-icon')).toBeNull();

    // Tarjeta inicial LCP renderiza inmediatamente visible sin initial="hidden" (opacity: 0)
    const linkCard = container.querySelector('a[href="/campos/ya"]');
    expect(linkCard?.parentElement).not.toHaveStyle({ opacity: '0' });
  });
});
