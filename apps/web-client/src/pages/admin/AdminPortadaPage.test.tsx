import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminApiError } from '@/services/adminHttp';
import { PERMISSIONS } from '@/shared/permissions';
import { renderWithQueryClient } from '@/test/renderWithQueryClient';
import { AdminPortadaPage } from './AdminPortadaPage';

const mockUser = {
  id: '1',
  username: 'superadmin',
  roles: ['super_admin'],
  permissions: [
    PERMISSIONS.MEDIOS_ESCRIBIR,
    PERMISSIONS.TAXONOMIA_RATIFICAR,
    PERMISSIONS.AJUSTES_GESTIONAR,
  ],
};

const mockSlides = [
  {
    id: '10',
    uuid: 'slide-10',
    medioId: '100',
    orden: 0,
    activo: true,
    tituloCortoNamtrik: 'Nupirau',
    tituloCortoEspanol: 'Territorio',
    altTextOverride: 'Territorio Misak',
    scrimIntensity: 'medio' as const,
    focalX: 50,
    focalY: 50,
    mobileFocalX: 50,
    mobileFocalY: 50,
    vigenteDesde: null,
    vigenteHasta: null,
    estado: 'borrador',
    version: 1,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    medio: null,
  },
  {
    id: '11',
    uuid: 'slide-11',
    medioId: '101',
    orden: 1,
    activo: true,
    tituloCortoNamtrik: 'Piurek',
    tituloCortoEspanol: 'Laguna',
    altTextOverride: 'Laguna sagrada',
    scrimIntensity: 'alto' as const,
    focalX: 40,
    focalY: 60,
    mobileFocalX: 45,
    mobileFocalY: 55,
    vigenteDesde: null,
    vigenteHasta: null,
    estado: 'ratificado',
    version: 2,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    medio: null,
  },
];

const mockConfigResponse = {
  config: {
    autoRotateEnabled: true,
    intervalSeconds: 8,
    transitionDurationMs: 700,
    transitionStyle: 'crossfade' as const,
    pauseOnHoverOrFocus: true,
    showIndicators: true,
    showCreditsChip: false,
  },
  version: 2,
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const mockSlotsResponse = {
  slots: [
    {
      id: '1',
      clave: 'ya',
      etiqueta: 'Ya',
      posicion: 1,
      campoSemanticoId: '10',
      version: 1,
      updatedAt: '2026-12-01T10:00:00.000Z',
      campo: {
        id: '10',
        codigo: 'C1',
        slug: 'ya',
        namtrikTermino: 'Ya',
        espanolTermino: 'La casa',
        estado: 'ratificado',
      },
    },
  ],
  campos: [
    {
      id: '10',
      codigo: 'C1',
      slug: 'ya',
      namtrikTermino: 'Ya',
      espanolTermino: 'La casa',
      estado: 'ratificado',
    },
  ],
};

const mockReorderMutate = vi.fn();
const mockUpdateConfigMutate = vi.fn();
const mockUpdateSlotMutate = vi.fn();

vi.mock('@/stores/authStore', () => ({
  useAuthStore: (selector?: (state: { user: typeof mockUser }) => unknown) =>
    selector ? selector({ user: mockUser }) : { user: mockUser },
}));

vi.mock('@/hooks/useAdmin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useAdmin')>();
  return {
    ...actual,
    useAdminHeroSlides: () => ({
      data: mockSlides,
      isLoading: false,
      refetch: vi.fn().mockResolvedValue({ data: mockSlides }),
    }),
    useAdminMediaList: () => ({
      data: { items: [] },
      isLoading: false,
    }),
    useCreateHeroSlide: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useUpdateHeroSlide: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useRatifyHeroSlide: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDeleteHeroSlide: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useReorderHeroSlides: () => ({
      mutateAsync: mockReorderMutate,
      isPending: false,
    }),
    useAdminHomeHeroConfig: () => ({
      data: mockConfigResponse,
      isLoading: false,
      refetch: vi.fn().mockResolvedValue({ data: mockConfigResponse }),
    }),
    useUpdateAdminHomeHeroConfig: () => ({
      mutateAsync: mockUpdateConfigMutate,
      isPending: false,
    }),
    useAdminHomeSlots: () => ({
      data: mockSlotsResponse,
      isLoading: false,
      refetch: vi.fn().mockResolvedValue({ data: mockSlotsResponse }),
    }),
    useUpdateAdminHomeSlot: () => ({
      mutateAsync: mockUpdateSlotMutate,
      isPending: false,
    }),
  };
});

describe('AdminPortadaPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReorderMutate.mockResolvedValue(mockSlides);
    mockUpdateConfigMutate.mockResolvedValue({ ...mockConfigResponse, version: 3 });
    mockUpdateSlotMutate.mockResolvedValue({ ...mockSlotsResponse.slots[0], version: 2 });
  });

  const renderPage = () =>
    renderWithQueryClient(
      <MemoryRouter>
        <AdminPortadaPage />
      </MemoryRouter>,
    );

  it('navega entre las 3 pestañas WAI-ARIA con teclado (ArrowRight/Left/Home/End)', () => {
    renderPage();

    const slidesTab = screen.getByRole('tab', { name: 'Diapositivas Hero' });
    const configTab = screen.getByRole('tab', { name: 'Configuración del Carrusel' });
    const slotsTab = screen.getByRole('tab', { name: 'Slots de Portada' });

    expect(slidesTab).toHaveAttribute('aria-selected', 'true');
    slidesTab.focus();

    fireEvent.keyDown(slidesTab, { key: 'ArrowRight' });
    expect(configTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Comportamiento y Transiciones del Carrusel')).toBeInTheDocument();

    fireEvent.keyDown(configTab, { key: 'End' });
    expect(slotsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Los 7 Campos Curatoriales de Portada')).toBeInTheDocument();

    fireEvent.keyDown(slotsTab, { key: 'Home' });
    expect(slidesTab).toHaveAttribute('aria-selected', 'true');
  });

  it('permite reordenar diapositivas mediante botones accesibles ↓', async () => {
    renderPage();

    const moveDownBtn = screen.getByRole('button', {
      name: /Bajar diapositiva Nupirau al puesto 2/i,
    });
    fireEvent.click(moveDownBtn);

    await waitFor(() => {
      expect(mockReorderMutate).toHaveBeenCalledWith([
        { id: '11', orden: 0, version: 2 },
        { id: '10', orden: 1, version: 1 },
      ]);
    });
  });

  it('muestra ConflictoVersionDialog ante 409 VERSION_CONFLICT al guardar configuración del Hero', async () => {
    mockUpdateConfigMutate.mockRejectedValueOnce(
      new AdminApiError(
        409,
        'Conflicto de versión',
        'Conflict',
        { serverVersion: 5, serverData: { version: 5, updatedAt: '2026-12-01T12:00:00.000Z' } },
        'VERSION_CONFLICT',
      ),
    );

    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Configuración del Carrusel' }));

    fireEvent.change(screen.getByLabelText(/Intervalo de rotación/i), {
      target: { value: '12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar configuración' }));

    await waitFor(() => {
      expect(
        screen.getByText(/Conflicto de Edición Concurrente \(Versión 5\)/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/guardado la configuración del Hero/i)).toBeInTheDocument();
  });

  it('permite editar la etiqueta de un slot en Portada y guardarlo', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Slots de Portada' }));

    const labelInput = screen.getByLabelText('Etiqueta del slot');
    fireEvent.change(labelInput, { target: { value: 'Ya (Casa)' } });

    const saveBtn = screen.getByRole('button', { name: 'Guardar' });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockUpdateSlotMutate).toHaveBeenCalledWith({
        id: '1',
        etiqueta: 'Ya (Casa)',
        posicion: 1,
        campoSemanticoId: '10',
        version: 1,
      });
    });
  });
});
