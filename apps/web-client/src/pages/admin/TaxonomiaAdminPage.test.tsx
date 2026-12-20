import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as useAdminModule from '@/hooks/useAdmin';
import { AdminApiError } from '@/services/adminHttp';
import { useAuthStore } from '@/stores/authStore';
import { TaxonomiaAdminPage } from './TaxonomiaAdminPage';

vi.mock('@/hooks/useAdmin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useAdmin')>();
  return {
    ...actual,
    useAdminTaxonomiaArbol: vi.fn(),
    useCreateCampo: vi.fn(),
    useUpdateCampo: vi.fn(),
    useDeleteCampo: vi.fn(),
    useCreateSubcampo: vi.fn(),
    useUpdateSubcampo: vi.fn(),
    useDeleteSubcampo: vi.fn(),
    useCreateMicrocampo: vi.fn(),
    useUpdateMicrocampo: vi.fn(),
    useDeleteMicrocampo: vi.fn(),
    useRatificarNodo: vi.fn(),
    useTaxonomiaMedios: vi.fn(),
    useAssignTaxonomiaMedio: vi.fn(),
    useUpdateTaxonomiaMedio: vi.fn(),
    useReorderTaxonomiaGaleria: vi.fn(),
    useUnlinkTaxonomiaMedio: vi.fn(),
    useCreateHeroSlide: vi.fn(),
    useDeleteHeroSlide: vi.fn(),
    useAdminMediaList: vi.fn(),
    useUploadAdminMedia: vi.fn(),
    useAdminMediaTaxonomyCatalog: vi.fn(),
    useAdminMediaSentidoSearch: vi.fn(),
  };
});

describe('TaxonomiaAdminPage (Spec 012 v0.2.0 + Spec 017 T-029)', () => {
  const mockTreeData: useAdminModule.AdminTaxonomyNode[] = [
    {
      id: 'c-1',
      codigo: 'C1',
      slug: 'ya',
      namtrikTermino: 'Yá',
      espanolTermino: 'Naturaleza y Cosmos',
      posicion: 1,
      nivel: 'campo',
      estado: 'borrador',
      version: 2,
      portada: {
        vinculoId: 'v-c1',
        medioId: 'med-c1',
        uuid: 'uuid-c1',
        altText: 'Portada naturaleza',
        estado: 'ratificado',
        focalX: 50,
        focalY: 50,
        thumbUrl: '/api/admin/medios/med-c1/stream?v=thumb_320',
      },
      totalTerminos: 31,
      totalHijos: 1,
      hijos: [
        {
          id: 's-1',
          codigo: 'C1.S1',
          slug: 'nakchak',
          namtrikTermino: 'Nakchak',
          espanolTermino: 'Territorio y Hábitat',
          posicion: 1,
          nivel: 'subcampo',
          totalTerminos: 31,
          totalHijos: 1,
          hijos: [
            {
              id: 'm-1',
              codigo: 'C1.S1.M1',
              slug: 'wammera',
              namtrikTermino: 'Wammera',
              espanolTermino: 'Lengua y Memoria',
              posicion: 1,
              nivel: 'microcampo',
              totalTerminos: 7,
              totalHijos: 0,
            },
          ],
        },
      ],
    },
  ];

  const mockDeleteCampo = vi.fn();
  const mockUpdateCampo = vi.fn();
  const mockRatificarNodo = vi.fn();
  const mockRefetch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    useAuthStore.getState().setSession(
      {
        userId: 'u1',
        email: 'admin@namtrik.org',
        roles: ['super_admin'],
        permissions: [
          'dictionary:read',
          'dictionary:write',
          'dictionary:delete',
          'taxonomy:ratify',
        ],
      },
      'token-xyz',
    );

    vi.mocked(useAdminModule.useAdminTaxonomiaArbol).mockReturnValue({
      data: mockTreeData,
      isLoading: false,
      isError: false,
      refetch: mockRefetch,
    } as unknown as ReturnType<typeof useAdminModule.useAdminTaxonomiaArbol>);

    vi.mocked(useAdminModule.useDeleteCampo).mockReturnValue({
      mutateAsync: mockDeleteCampo,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useDeleteCampo>);

    vi.mocked(useAdminModule.useUpdateCampo).mockReturnValue({
      mutateAsync: mockUpdateCampo,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useUpdateCampo>);

    vi.mocked(useAdminModule.useRatificarNodo).mockReturnValue({
      mutateAsync: mockRatificarNodo,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useRatificarNodo>);

    vi.mocked(useAdminModule.useTaxonomiaMedios).mockReturnValue({
      data: { portada: null, galeria: [] },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useAdminModule.useTaxonomiaMedios>);

    vi.mocked(useAdminModule.useAssignTaxonomiaMedio).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useAssignTaxonomiaMedio>);

    vi.mocked(useAdminModule.useUpdateTaxonomiaMedio).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useUpdateTaxonomiaMedio>);

    vi.mocked(useAdminModule.useReorderTaxonomiaGaleria).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useReorderTaxonomiaGaleria>);

    vi.mocked(useAdminModule.useUnlinkTaxonomiaMedio).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useUnlinkTaxonomiaMedio>);

    vi.mocked(useAdminModule.useCreateHeroSlide).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useCreateHeroSlide>);

    vi.mocked(useAdminModule.useDeleteHeroSlide).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useDeleteHeroSlide>);

    vi.mocked(useAdminModule.useAdminMediaList).mockReturnValue({
      data: { items: [], total: 0, limit: 24, offset: 0 },
      isLoading: false,
    } as unknown as ReturnType<typeof useAdminModule.useAdminMediaList>);
  });

  afterEach(() => {
    cleanup();
  });

  it('renderiza el árbol taxonómico con conteo de términos e insignias de nivel', () => {
    render(<TaxonomiaAdminPage />);

    expect(
      screen.getByRole('heading', { name: /gestión de taxonomía y jerarquías/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('C1')).toBeInTheDocument();
    expect(screen.getByText('Yá')).toBeInTheDocument();
    expect(screen.getByText(/naturaleza y cosmos/i)).toBeInTheDocument();
    expect(screen.getByText(/31 términos/i)).toBeInTheDocument();
    expect(screen.getByText(/Nivel 1 · Campo/i)).toBeInTheDocument();
  });

  it('permite expandir el campo y visualizar subcampos y microcampos con sus semáforos', async () => {
    render(<TaxonomiaAdminPage />);

    const expandBtn = screen.getByRole('button', { name: /expandir nodo/i });
    await userEvent.click(expandBtn);

    expect(screen.getByText('C1.S1')).toBeInTheDocument();
    expect(screen.getByText(/Nivel 2 · Subcampo/i)).toBeInTheDocument();
    expect(screen.getByText('Nakchak')).toBeInTheDocument();

    const expandSubBtn = screen.getAllByRole('button', { name: /expandir nodo/i })[0];
    await userEvent.click(expandSubBtn);

    expect(screen.getByText('C1.S1.M1')).toBeInTheDocument();
    expect(screen.getByText(/Nivel 3 · Microcampo/i)).toBeInTheDocument();
    expect(screen.getByText('Wammera')).toBeInTheDocument();
  });

  it('muestra mensaje claro de bloqueo 409 cuando el backend rechaza la eliminación por dependencias activas', async () => {
    const error409 = new AdminApiError(
      409,
      'No es posible eliminar el campo "C1": contiene 1 subcampos activos.',
      'Conflict',
    );
    mockDeleteCampo.mockRejectedValueOnce(error409);

    render(<TaxonomiaAdminPage />);

    const deleteBtn = screen.getByRole('button', { name: /eliminar c1/i });
    await userEvent.click(deleteBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/¿eliminar nodo c1\?/i)).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /confirmar eliminación/i });
    await userEvent.click(confirmBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/no es posible eliminar el campo "c1": contiene 1 subcampos activos/i),
      ).toBeInTheDocument();
    });
  });

  it('abre el modal de creación y permite guardar un nuevo campo taxonómico', async () => {
    const mockCreateCampo = vi.fn().mockResolvedValueOnce({ success: true });
    vi.mocked(useAdminModule.useCreateCampo).mockReturnValue({
      mutateAsync: mockCreateCampo,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useCreateCampo>);

    render(<TaxonomiaAdminPage />);

    const newBtn = screen.getByRole('button', { name: /\+ nuevo campo \(nivel 1\)/i });
    await userEvent.click(newBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/crear CAMPO taxonómico/i)).toBeInTheDocument();

    const codigoInput = screen.getByPlaceholderText(/ej: c1, c1\.s1/i);
    const slugInput = screen.getByLabelText(/slug url/i);
    const namtrikInput = screen.getByLabelText(/término \(namtrik\)/i);
    const espanolInput = screen.getByLabelText(/término \(castellano\)/i);

    await userEvent.type(codigoInput, 'C2');
    await userEvent.type(slugInput, 'cultura');
    await userEvent.type(namtrikInput, 'Misak');
    await userEvent.type(espanolInput, 'Cultura Misak');

    const saveBtn = screen.getByRole('button', { name: /guardar nodo/i });
    await userEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockCreateCampo).toHaveBeenCalledWith(
        expect.objectContaining({
          codigo: 'C2',
          slug: 'cultura',
          namtrikTermino: 'Misak',
          espanolTermino: 'Cultura Misak',
        }),
      );
    });
  });

  it('bloquea guardar Campo o Subcampo cuando falta namtrikTermino', async () => {
    const mockCreateCampo = vi.fn();
    vi.mocked(useAdminModule.useCreateCampo).mockReturnValue({
      mutateAsync: mockCreateCampo,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useCreateCampo>);

    render(<TaxonomiaAdminPage />);

    await userEvent.click(screen.getByRole('button', { name: /\+ nuevo campo \(nivel 1\)/i }));
    await userEvent.type(screen.getByPlaceholderText(/ej: c1, c1\.s1/i), 'C9');
    await userEvent.type(screen.getByLabelText(/slug url/i), 'nuevo-campo');
    await userEvent.type(screen.getByLabelText(/término \(castellano\)/i), 'Nuevo Campo');

    await userEvent.click(screen.getByRole('button', { name: /guardar nodo/i }));

    expect(
      await screen.findByText(/el término en namtrik es obligatorio para campos y subcampos/i),
    ).toBeInTheDocument();
    expect(mockCreateCampo).not.toHaveBeenCalled();
  });

  it('oculta el campo libre de URL de imagen, integra TaxonomyMediaSection al editar, ratifica nodo y gestiona 409 OCC', async () => {
    mockRatificarNodo.mockResolvedValueOnce({ success: true });
    mockUpdateCampo.mockRejectedValueOnce(
      new AdminApiError(409, 'Conflicto de versión', 'VERSION_CONFLICT', {
        serverVersion: 7,
      }),
    );

    render(<TaxonomiaAdminPage />);

    // Miniatura de portada DAM + insignia de estado borrador en árbol
    expect(screen.getByAltText('Portada naturaleza')).toBeInTheDocument();
    expect(screen.getByText('borrador')).toBeInTheDocument();

    // Ratificar nodo desde el árbol
    const ratifyBtn = screen.getByRole('button', { name: /ratificar c1/i });
    await userEvent.click(ratifyBtn);

    await waitFor(() => {
      expect(mockRatificarNodo).toHaveBeenCalledWith({
        nivel: 'campo',
        id: 'c-1',
        version: 2,
      });
    });

    // Editar nodo: sin input URL de Imagen, con TaxonomyMediaSection y OCC 409
    await userEvent.click(screen.getByRole('button', { name: /editar c1/i }));

    expect(screen.queryByLabelText(/url de imagen/i)).toBeNull();
    expect(screen.getByText(/Portada y Galería Cultural del Nodo/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /guardar nodo/i }));

    await waitFor(() => {
      expect(mockUpdateCampo).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'c-1',
          version: 2,
        }),
      );
      expect(screen.getByText(/Conflicto de Edición Concurrente/i)).toBeInTheDocument();
    });
  });

  it('habilita micro-barra editorial full solo en descripciones taxonómicas y none en lemas (Spec 022)', async () => {
    render(<TaxonomiaAdminPage />);

    await userEvent.click(screen.getByRole('button', { name: /\+ nuevo campo \(nivel 1\)/i }));

    const terminoNamToolbar = document
      .getElementById('form-nodo-namtrik')
      ?.parentElement?.querySelector('[role="toolbar"]');
    expect(terminoNamToolbar?.querySelectorAll('[aria-label*="Insertar letra"]').length).toBe(2);
    expect(terminoNamToolbar?.querySelector('[aria-label*="negrita"]')).toBeNull();
    expect(terminoNamToolbar?.querySelector('[aria-label*="cursiva"]')).toBeNull();

    const descNamToolbar = document
      .getElementById('form-nodo-desc-namtrik')
      ?.parentElement?.querySelector('[role="toolbar"]');
    expect(descNamToolbar?.querySelectorAll('[aria-label*="Insertar letra"]').length).toBe(2);
    expect(descNamToolbar?.querySelector('[aria-label*="negrita"]')).toBeTruthy();
    expect(descNamToolbar?.querySelector('[aria-label*="cursiva"]')).toBeTruthy();
    expect(descNamToolbar?.textContent).toContain('Vista previa');

    const descEsToolbar = document
      .getElementById('form-nodo-desc-espanol')
      ?.parentElement?.querySelector('[role="toolbar"]');
    expect(descEsToolbar?.querySelector('[aria-label*="Insertar letra"]')).toBeNull();
    expect(descEsToolbar?.querySelector('[aria-label*="negrita"]')).toBeTruthy();
    expect(descEsToolbar?.querySelector('[aria-label*="cursiva"]')).toBeTruthy();
    expect(descEsToolbar?.textContent).toContain('Vista previa');
  });
});
