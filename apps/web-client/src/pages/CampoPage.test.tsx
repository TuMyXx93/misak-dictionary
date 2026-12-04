/**
 * CampoPage Tests
 * Spec 003: página alimentada por API (mock del cliente)
 */

import { screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { fetchSemanticFieldBySlug } from '@/services/dictionaryApi';
import { renderWithQueryClient } from '../test/renderWithQueryClient';
import { CampoPage } from './CampoPage';

vi.mock('@/services/dictionaryApi', async () => {
  const { apiClientMockOk } = await import('../test/apiFixtures');
  const actual = await vi.importActual<typeof import('@/services/dictionaryApi')>(
    '@/services/dictionaryApi',
  );
  // Se mockean solo los fetches (como vi.fn para poder sobreescribirlos por test);
  // las funciones puras (toSemanticField) son reales
  return {
    ...actual,
    fetchSemanticFields: vi.fn(apiClientMockOk.fetchSemanticFields),
    fetchSemanticFieldBySlug: vi.fn(apiClientMockOk.fetchSemanticFieldBySlug),
    fetchSearch: vi.fn(apiClientMockOk.fetchSearch),
  };
});

const renderCampoPage = (initialPath = '/campos/ya') =>
  renderWithQueryClient(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/campos/:fieldSlug" element={<CampoPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('CampoPage', () => {
  it('renderiza el campo desde la API', async () => {
    renderCampoPage();
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Ya' })).toBeInTheDocument();
      expect(screen.getByText('La Casa')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Subcampos/i })).toBeInTheDocument();
    });
  });

  it('muestra los subcampos del campo', async () => {
    renderCampoPage();
    await waitFor(() => {
      expect(screen.getAllByText('Namui').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Ya Namɵ').length).toBeGreaterThan(0);
    });
  });

  it('muestra error con reintento cuando la API falla', async () => {
    vi.mocked(fetchSemanticFieldBySlug).mockRejectedValueOnce(new Error('API 500'));
    renderCampoPage();
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /reintentar/i })).toBeInTheDocument();
    });
  });

  it('muestra términos directos del campo cuando existen (Spec 005 C3 Tra tul)', async () => {
    vi.mocked(fetchSemanticFieldBySlug).mockResolvedValueOnce({
      id: '3',
      codigo: 'C3',
      namtrikTermino: 'Tra tul',
      espanolTermino: 'La huerta',
      namtrikDescripcion: 'Descripción de la huerta',
      espanolDescripcion: 'Descripción de la huerta tradicional',
      slug: 'tra-tul',
      sentidos: [
        {
          id: '100',
          codigo: 'C3.SENT.1',
          posicion: 1,
          tipo: 'estandar',
          namtrikTermino: 'Pishik',
          espanolTermino: 'Cebolla',
          espanolGlosa: 'Cebolla',
          formas: [
            {
              orden: 1,
              lema: 'Pishik',
              categoriaGramatical: 'sust.',
              esNeologismo: false,
              rasgosGramaticales: [],
            },
          ],
        },
      ],
      subcampos: [
        {
          id: '30',
          codigo: 'C3.S1',
          namtrikTermino: 'Tusryu kuantrɵmera',
          espanolTermino: 'Cosas de la huerta',
          namtrikDescripcion: null,
          espanolDescripcion: 'Herramientas',
          slug: 'tusryu-kuantro-mera',
          microcampos: [],
        },
      ],
    });

    renderCampoPage('/campos/tra-tul');
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Tra tul' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Términos del campo/i })).toBeInTheDocument();
      expect(screen.getByText('Pishik')).toBeInTheDocument();
      expect(screen.getByText('Cebolla')).toBeInTheDocument();
      expect(screen.getAllByText('Tusryu kuantrɵmera').length).toBeGreaterThan(0);
    });
  });

  it('renderiza C5 Tusrmera con 0 subcampos y términos directos usando el icono flora (Spec 019)', async () => {
    vi.mocked(fetchSemanticFieldBySlug).mockResolvedValueOnce({
      id: '5',
      codigo: 'C5',
      namtrikTermino: 'Tusrmera',
      espanolTermino: 'Las plantas',
      namtrikDescripcion: null,
      espanolDescripcion: 'Flora silvestre y plantas del páramo.',
      slug: 'tusrmera',
      sentidos: [
        {
          id: '501',
          codigo: 'C5.E001',
          posicion: 1,
          tipo: 'estandar',
          namtrikTermino: 'Muin tusr',
          espanolTermino: 'Frailejón',
          espanolGlosa: 'Frailejón',
          nombreCientifico: 'Espeletia',
          formas: [
            {
              orden: 1,
              lema: 'Muin tusr',
              categoriaGramatical: 's.',
              esNeologismo: false,
              rasgosGramaticales: [],
            },
          ],
        },
        {
          id: '502',
          codigo: 'C5.E002',
          posicion: 2,
          tipo: 'estandar',
          namtrikTermino: 'Pinpur',
          espanolTermino: 'Helecho arbóreo',
          espanolGlosa: 'Helecho arbóreo',
          formas: [
            {
              orden: 1,
              lema: 'Pinpur',
              categoriaGramatical: 's.',
              esNeologismo: false,
              rasgosGramaticales: [],
            },
          ],
        },
      ],
      subcampos: [],
    });

    const { container } = renderCampoPage('/campos/tusrmera');
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Tusrmera' })).toBeInTheDocument();
      expect(screen.getByText('Campo disponible')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /Subcampos/i })).toBeNull();
      expect(
        screen.getByRole('heading', { name: /Términos del campo \(2\)/i }),
      ).toBeInTheDocument();
      expect(screen.getByText('Muin tusr')).toBeInTheDocument();
      expect(screen.getByText('Pinpur')).toBeInTheDocument();
      expect(container.querySelector('[data-icon-key="flora"]')).toBeInTheDocument();
    });
  });

  it('renderiza C6 Namui nu pirɵ con icono territory y sus subcampos (Spec 019)', async () => {
    const { container } = renderCampoPage('/campos/namui-nu-piro');
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Namui nu pirɵ' })).toBeInTheDocument();
      expect(screen.getByText('Campo disponible')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Subcampos/i })).toBeInTheDocument();
      expect(container.querySelector('[data-icon-key="territory"]')).toBeInTheDocument();
    });
  });

  it('muestra no encontrado para slug inexistente', async () => {
    vi.mocked(fetchSemanticFieldBySlug).mockResolvedValueOnce(null as never);
    renderCampoPage('/campos/no-existe');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Campo no encontrado/i })).toBeInTheDocument();
    });
  });
});
