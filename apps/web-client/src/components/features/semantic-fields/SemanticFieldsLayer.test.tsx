import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveStagePosition, SEMANTIC_FIELDS } from '@/constants/semanticFields';
import { fetchHomeSlots } from '@/services/dictionaryApi';
import { renderWithQueryClient } from '../../../test/renderWithQueryClient';
import { SemanticFieldsLayer } from './SemanticFieldsLayer';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/services/dictionaryApi', async () => {
  const { apiClientMockOk } = await import('../../../test/apiFixtures');
  const actual = await vi.importActual<typeof import('@/services/dictionaryApi')>(
    '@/services/dictionaryApi',
  );
  return {
    ...actual,
    fetchHomeSlots: vi.fn(apiClientMockOk.fetchHomeSlots),
  };
});

describe('SemanticFieldsLayer', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  it('renderiza exactamente los 6 botones activos de campos semánticos', async () => {
    renderWithQueryClient(
      <MemoryRouter>
        <SemanticFieldsLayer />
      </MemoryRouter>,
    );
    await waitFor(() => {
      const buttons = screen.getAllByRole('button');
      expect(buttons).toHaveLength(6);
    });
  });

  it('el orden DOM coincide con el orden normativo de SEMANTIC_FIELDS (C1..C6)', async () => {
    renderWithQueryClient(
      <MemoryRouter>
        <SemanticFieldsLayer />
      </MemoryRouter>,
    );
    const buttons = await screen.findAllByRole('button');
    const labels = buttons.map((btn) => btn.getAttribute('aria-label'));
    expect(labels[0]).toBe(
      `Explorar campo ${SEMANTIC_FIELDS[0].name}: ${SEMANTIC_FIELDS[0].nameSpanish}`,
    );
    expect(labels[4]).toBe(
      `Explorar campo ${SEMANTIC_FIELDS[4].name}: ${SEMANTIC_FIELDS[4].nameSpanish}`,
    );
    expect(labels[5]).toBe(
      `Explorar campo ${SEMANTIC_FIELDS[5].name}: ${SEMANTIC_FIELDS[5].nameSpanish}`,
    );
  });

  it('abre y cierra el modal con teclado y devuelve el foco al botón disparador si un slot futuro llega sin campo asignado', async () => {
    vi.mocked(fetchHomeSlots).mockResolvedValueOnce([
      {
        id: '99',
        clave: 'futuro-campo',
        etiqueta: 'Campo futuro',
        posicion: 1,
        campo: null,
      },
    ]);

    const user = userEvent.setup();
    renderWithQueryClient(
      <MemoryRouter>
        <SemanticFieldsLayer />
      </MemoryRouter>,
    );
    const futureButton = await screen.findByLabelText(/^Explorar campo Campo futuro:/);
    act(() => {
      futureButton.focus();
    });
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const closeButton = screen.getByText('Cerrar');
    await user.click(closeButton);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(futureButton).toHaveFocus();
  });

  it('navega a /campos/ya, /campos/tusrmera y /campos/namui-nu-piro cuando tienen slug activo', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(
      <MemoryRouter>
        <SemanticFieldsLayer />
      </MemoryRouter>,
    );
    const yaButton = await screen.findByLabelText(/^Explorar campo Ya: La casa$/);
    await user.click(yaButton);
    expect(mockNavigate).toHaveBeenCalledWith('/campos/ya');

    const floraButton = await screen.findByLabelText(/^Explorar campo Tusrmera: Las plantas$/);
    await user.click(floraButton);
    expect(mockNavigate).toHaveBeenCalledWith('/campos/tusrmera');

    const territoryButton = await screen.findByLabelText(
      /^Explorar campo Namui nu pirɵ: Nuestro territorio$/,
    );
    await user.click(territoryButton);
    expect(mockNavigate).toHaveBeenCalledWith('/campos/namui-nu-piro');
  });

  it('preserva trazo SVG continuo sin filtros GPU, muestra solo Namtrik visible y retira deriva infinita (Spec 021 R-007)', async () => {
    const { container } = renderWithQueryClient(
      <MemoryRouter>
        <SemanticFieldsLayer />
      </MemoryRouter>,
    );
    const buttons = await screen.findAllByRole('button');
    expect(buttons).toHaveLength(6);
    for (const btn of buttons) {
      expect(btn.className).toContain('absolute');
      expect(btn.className).toContain('min-h-[48px]');
      expect(btn.className).toContain('min-w-[48px]');
      expect(btn.className).not.toContain('misak-field-node-drift');
    }

    // Solo texto Namtrik visible (sin subtítulo en castellano), manteniendo aria-label bilingüe
    expect(screen.getByText('Ya')).toHaveAttribute('lang', 'gum');
    expect(screen.getByText('Namui nu pirɵ')).toHaveAttribute('lang', 'gum');
    expect(screen.queryByText('La casa')).toBeNull();
    expect(screen.queryByText('Nuestro territorio')).toBeNull();

    const spiralSvg = screen.getByTestId('misak-spiral-svg');
    expect(spiralSvg).toHaveAttribute('aria-hidden', 'true');
    const pathEl = spiralSvg.querySelector('path');
    expect(pathEl).toHaveAttribute('fill', 'none');
    expect(pathEl).toHaveAttribute('vector-effect', 'non-scaling-stroke');
    expect(spiralSvg.style.filter).toBe('');

    const stage = container.querySelector('[data-constellation-profile]');
    expect(stage).toBeInTheDocument();
    expect(stage).toHaveAttribute('data-spiral-mode');
    expect(stage?.className).toContain('flex-1');
  });

  it('escala dinámicamente la espiral a N > 6 campos sin colisiones en los 3 perfiles', () => {
    const profiles = ['standard', 'portrait-compact', 'landscape-compact'] as const;
    for (const profile of profiles) {
      const positions = Array.from({ length: 8 }, (_, idx) =>
        resolveStagePosition(idx, 8, { x: 50, y: 50 }, profile),
      );
      expect(positions).toHaveLength(8);
      for (const pos of positions) {
        expect(pos.x).toBeGreaterThanOrEqual(5);
        expect(pos.x).toBeLessThanOrEqual(95);
        expect(pos.y).toBeGreaterThanOrEqual(5);
        expect(pos.y).toBeLessThanOrEqual(95);
      }
      const uniqueCoords = new Set(positions.map((p) => `${p.x},${p.y}`));
      expect(uniqueCoords.size).toBe(8);
    }
  });
});
