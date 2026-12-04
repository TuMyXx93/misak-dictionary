import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminApiError } from '@/services/adminHttp';
import { PERMISSIONS } from '@/shared/permissions';
import { renderWithQueryClient } from '@/test/renderWithQueryClient';
import { AdminPortadaPage } from './AdminPortadaPage';

const superAdminMockUser = {
  id: '1',
  username: 'superadmin',
  roles: ['super_admin'],
  permissions: [
    PERMISSIONS.MEDIOS_ESCRIBIR,
    PERMISSIONS.TAXONOMIA_RATIFICAR,
    PERMISSIONS.AJUSTES_GESTIONAR,
  ],
};

let currentMockUser: {
  id: string;
  username: string;
  roles: string[];
  permissions: string[];
} = superAdminMockUser;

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
const mockRatifySlideMutate = vi.fn();
const mockDeleteSlideMutate = vi.fn();
const mockUpdateConfigMutate = vi.fn();
const mockUpdateSlotMutate = vi.fn();
const mockUseAdminMediaList = vi.fn();

let currentMockSlides: Array<Record<string, unknown>> = mockSlides;

vi.mock('@/stores/authStore', () => ({
  useAuthStore: (selector?: (state: { user: typeof currentMockUser }) => unknown) =>
    selector ? selector({ user: currentMockUser }) : { user: currentMockUser },
}));

vi.mock('@/hooks/useAdmin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useAdmin')>();
  return {
    ...actual,
    useAdminHeroSlides: () => ({
      data: currentMockSlides,
      isLoading: false,
      refetch: vi.fn().mockResolvedValue({ data: currentMockSlides }),
    }),
    useAdminMediaList: (...args: unknown[]) => mockUseAdminMediaList(...args),
    useCreateHeroSlide: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useUpdateHeroSlide: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useRatifyHeroSlide: () => ({ mutateAsync: mockRatifySlideMutate, isPending: false }),
    useDeleteHeroSlide: () => ({ mutateAsync: mockDeleteSlideMutate, isPending: false }),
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
    currentMockUser = superAdminMockUser;
    currentMockSlides = mockSlides;
    mockUseAdminMediaList.mockReturnValue({
      data: { items: [] },
      isLoading: false,
    });
    mockReorderMutate.mockResolvedValue(mockSlides);
    mockRatifySlideMutate.mockResolvedValue({ ...mockSlides[0], estado: 'ratificado', version: 2 });
    mockDeleteSlideMutate.mockResolvedValue(undefined);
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

    const slidesTab = screen.getByRole('tab', { name: 'Imágenes de portada' });
    const configTab = screen.getByRole('tab', { name: 'Presentación y ritmo' });
    const slotsTab = screen.getByRole('tab', { name: 'Campos destacados' });

    expect(slidesTab).toHaveAttribute('aria-selected', 'true');
    slidesTab.focus();

    fireEvent.keyDown(slidesTab, { key: 'ArrowRight' });
    expect(configTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Presentación y ritmo de transición')).toBeInTheDocument();

    fireEvent.keyDown(configTab, { key: 'End' });
    expect(slotsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Campos destacados de la portada (1)')).toBeInTheDocument();
    expect(screen.queryByText(/los 7 campos/i)).toBeNull();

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
    fireEvent.click(screen.getByRole('tab', { name: 'Presentación y ritmo' }));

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

  it('permite editar la etiqueta de un campo destacado en Portada y guardarlo', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Campos destacados' }));

    const labelInput = screen.getByLabelText('Etiqueta visible');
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

  it('para Editor de Contenido oculta Presentación y ritmo, muestra Campos destacados en consulta limpia y no filtra permisos técnicos', () => {
    currentMockUser = {
      id: '2',
      username: 'test.uno',
      roles: ['content_admin'],
      permissions: [PERMISSIONS.DICCIONARIO_ESCRIBIR, PERMISSIONS.MEDIOS_ESCRIBIR],
    };

    renderPage();

    expect(screen.queryByRole('tab', { name: 'Presentación y ritmo' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Imágenes de portada' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Campos destacados' }));

    expect(screen.getByText(/Vista de solo lectura/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    expect(screen.queryByText(/settings:manage/i)).toBeNull();
    expect(screen.getAllByText('Ya').length).toBeGreaterThanOrEqual(1);
  });

  it('para Administrador abre directamente Presentación y ritmo y no muestra aviso de ratificación ni media:write en Imágenes', () => {
    currentMockUser = {
      id: '3',
      username: 'test.dos',
      roles: ['admin'],
      permissions: [
        PERMISSIONS.DICCIONARIO_ESCRIBIR,
        PERMISSIONS.MEDIOS_LEER,
        PERMISSIONS.AJUSTES_GESTIONAR,
      ],
    };
    currentMockSlides = [];

    renderPage();

    expect(screen.getByRole('tab', { name: 'Presentación y ritmo' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Imágenes de portada' }));
    expect(screen.queryByText(/media:write/i)).toBeNull();
    expect(screen.getByText(/Vista de solo lectura/i)).toBeInTheDocument();
    expect(screen.queryByText(/hasta que vincules/i)).toBeNull();
  });

  it('para Revisor Cultural muestra aviso de revisión sin jerga técnica ni estado vacío contradictorio', () => {
    currentMockUser = {
      id: '4',
      username: 'test.tres',
      roles: ['cultural_reviewer'],
      permissions: [PERMISSIONS.TAXONOMIA_RATIFICAR, PERMISSIONS.MEDIOS_LEER],
    };
    currentMockSlides = [];

    renderPage();

    expect(screen.queryByRole('tab', { name: 'Presentación y ritmo' })).toBeNull();
    expect(
      screen.getByText(/Tu perfil permite revisar y ratificar imágenes para su publicación/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/media:write/i)).toBeNull();
    expect(screen.queryByText(/hasta que vincules/i)).toBeNull();
  });

  it('muestra badges de origen taxonómico, permite filtrar Desde Taxonomía y bloquea duplicados en el selector (R-023)', () => {
    currentMockSlides = [
      {
        ...mockSlides[0],
        origenTaxonomia: [
          {
            nivel: 'campo',
            nodoId: '1',
            nombreNamtrik: 'Yá',
            nombreEspanol: 'La casa',
            rol: 'portada',
          },
        ],
      },
      {
        ...mockSlides[1],
        origenTaxonomia: [],
      },
    ];

    mockUseAdminMediaList.mockReturnValue({
      data: {
        items: [
          {
            id: '100',
            uuid: 'u-100',
            tipo: 'imagen',
            proposito: 'ilustracion_cultural',
            filename: 'ya.webp',
            mimetype: 'image/webp',
            sizeBytes: '1024',
            hashSha256: 'abc',
            estado: 'ratificado',
            licenciaComunitaria: 'Misak',
            consentimientoVerificado: true,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z',
            usos: { heroSlides: 1, taxonomiaPortadas: 1, taxonomiaGalerias: 0 },
            taxonomiaUsos: [
              {
                nivel: 'campo',
                nodoId: '1',
                nombreNamtrik: 'Yá',
                nombreEspanol: 'La casa',
                rol: 'portada',
              },
            ],
          },
        ],
      },
      isLoading: false,
    });

    renderPage();

    expect(screen.getByText('Campo: Yá · portada')).toBeInTheDocument();
    expect(screen.getByText('Directa')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar imagen del catálogo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Desde Taxonomía' }));

    expect(mockUseAdminMediaList).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'imagen',
        origen: 'taxonomia',
      }),
      expect.objectContaining({ enabled: true }),
    );
    expect(screen.getByRole('button', { name: 'Ya en el Hero' })).toBeDisabled();
  });

  it('permite ratificar y eliminar slides desde AdminPortadaPage y editar todos los toggles de HeroConfigForm', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Ratificar' }));
    await waitFor(() => {
      expect(mockRatifySlideMutate).toHaveBeenCalledWith({ id: '10', version: 1 });
    });

    const deleteButtons = screen.getAllByRole('button', { name: 'Eliminar' });
    fireEvent.click(deleteButtons[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar eliminación' }));
    await waitFor(() => {
      expect(mockDeleteSlideMutate).toHaveBeenCalledWith({ id: '10', version: 1 });
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Presentación y ritmo' }));
    fireEvent.change(screen.getByLabelText(/Duración de transición/i), {
      target: { value: '900' },
    });
    fireEvent.change(screen.getByLabelText(/Estilo de transición/i), {
      target: { value: 'subtle-zoom' },
    });
    fireEvent.click(screen.getByLabelText(/Activar rotación automática/i));
    fireEvent.click(screen.getByLabelText(/Mostrar etiqueta discreta/i));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar configuración' }));

    await waitFor(() => {
      expect(mockUpdateConfigMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          transitionDurationMs: 900,
          transitionStyle: 'subtle-zoom',
          autoRotateEnabled: false,
          showCreditsChip: true,
        }),
      );
    });
  });

  it('para Gestor Multimedia (media_admin) habilita gestión de slides, oculta Presentación y ritmo y bloquea edición de Campos destacados', () => {
    currentMockUser = {
      id: '5',
      username: 'media.admin',
      roles: ['media_admin'],
      permissions: [
        PERMISSIONS.MEDIOS_LEER,
        PERMISSIONS.MEDIOS_ESCRIBIR,
        PERMISSIONS.MEDIOS_BORRAR,
      ],
    };

    renderPage();

    expect(screen.getByRole('tab', { name: 'Imágenes de portada' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('tab', { name: 'Presentación y ritmo' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Seleccionar imagen del catálogo' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ratificar' })).toBeNull();
    expect(screen.queryByText(/media:write|settings:manage|taxonomy:ratify/i)).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Campos destacados' }));
    expect(screen.getByText(/Vista de solo lectura/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
  });

  it('para Analista (analytics_viewer) muestra solo lectura limpia sin Presentación y ritmo ni claves internas', () => {
    currentMockUser = {
      id: '6',
      username: 'analytics.viewer',
      roles: ['analytics_viewer'],
      permissions: [
        PERMISSIONS.AUDITORIA_LEER,
        PERMISSIONS.DICCIONARIO_LEER,
        PERMISSIONS.MEDIOS_LEER,
      ],
    };
    currentMockSlides = [];

    renderPage();

    expect(screen.queryByRole('tab', { name: 'Presentación y ritmo' })).toBeNull();
    expect(screen.getByText(/Vista de solo lectura/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Seleccionar imagen del catálogo' })).toBeNull();
    expect(screen.queryByText(/media:write|settings:manage|taxonomy:ratify/i)).toBeNull();
  });
});
