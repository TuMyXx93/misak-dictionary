import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as useAdminModule from '@/hooks/useAdmin';
import { AdminApiError } from '@/services/adminHttp';
import { TaxonomyMediaSection } from './TaxonomyMediaSection';

vi.mock('@/hooks/useAdmin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useAdmin')>();
  return {
    ...actual,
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

describe('TaxonomyMediaSection (Spec 017 T-029)', () => {
  const mockRefetch = vi.fn();
  const mockAssignMutate = vi.fn();
  const mockUpdateMutate = vi.fn();
  const mockReorderMutate = vi.fn();
  const mockUnlinkMutate = vi.fn();
  const mockCreateHeroMutate = vi.fn();
  const mockDeleteHeroMutate = vi.fn();

  const mockCollection: useAdminModule.TaxonomyMediaCollection = {
    portada: {
      id: 'v-portada-1',
      uuid: 'uuid-v-1',
      medioId: 'm-1',
      rol: 'portada',
      orden: 0,
      focalX: 50,
      focalY: 40,
      caption: 'Portada territorio',
      version: 2,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
      medio: {
        id: 'm-1',
        uuid: 'uuid-m-1',
        tipo: 'imagen',
        estado: 'ratificado',
        altText: 'Paisaje de Guambía',
        descripcionEspanol: 'Territorio sagrado',
        descripcionNamtrik: 'Pirɵ',
        hablanteAutor: 'Cabildo',
        licenciaComunitaria: 'Propiedad Colectiva Misak',
        anchoPx: 1200,
        altoPx: 800,
        adminStreamUrl: '/api/admin/medios/m-1/stream',
        thumbUrl: '/api/admin/medios/m-1/stream?v=thumb_320',
      },
    },
    galeria: [
      {
        id: 'v-gal-1',
        uuid: 'uuid-v-2',
        medioId: 'm-2',
        rol: 'galeria',
        orden: 0,
        focalX: 50,
        focalY: 50,
        caption: 'Río Piendamó',
        version: 1,
        createdAt: '2026-12-01T10:05:00Z',
        updatedAt: '2026-12-01T10:05:00Z',
        medio: {
          id: 'm-2',
          uuid: 'uuid-m-2',
          tipo: 'imagen',
          estado: 'ratificado',
          altText: 'Río Piendamó',
          descripcionEspanol: 'Agua clara',
          descripcionNamtrik: 'Pi',
          hablanteAutor: 'Mama Rosa',
          licenciaComunitaria: 'Propiedad Colectiva Misak',
          anchoPx: 1000,
          altoPx: 750,
          adminStreamUrl: '/api/admin/medios/m-2/stream',
          thumbUrl: '/api/admin/medios/m-2/stream?v=thumb_320',
        },
      },
      {
        id: 'v-gal-2',
        uuid: 'uuid-v-3',
        medioId: 'm-3',
        rol: 'galeria',
        orden: 1,
        focalX: 50,
        focalY: 50,
        caption: 'Laguna Ñimbe',
        version: 3,
        createdAt: '2026-12-01T10:10:00Z',
        updatedAt: '2026-12-01T10:10:00Z',
        medio: {
          id: 'm-3',
          uuid: 'uuid-m-3',
          tipo: 'imagen',
          estado: 'borrador',
          altText: 'Laguna sagrada',
          descripcionEspanol: 'Laguna ceremonial',
          descripcionNamtrik: 'Ñimbe',
          hablanteAutor: 'Taita Julio',
          licenciaComunitaria: 'Propiedad Colectiva Misak',
          anchoPx: 1000,
          altoPx: 750,
          adminStreamUrl: '/api/admin/medios/m-3/stream',
          thumbUrl: '/api/admin/medios/m-3/stream?v=thumb_320',
        },
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAdminModule.useTaxonomiaMedios).mockReturnValue({
      data: mockCollection,
      isLoading: false,
      isError: false,
      error: null,
      refetch: mockRefetch,
    } as unknown as ReturnType<typeof useAdminModule.useTaxonomiaMedios>);

    vi.mocked(useAdminModule.useAssignTaxonomiaMedio).mockReturnValue({
      mutateAsync: mockAssignMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useAssignTaxonomiaMedio>);

    vi.mocked(useAdminModule.useUpdateTaxonomiaMedio).mockReturnValue({
      mutateAsync: mockUpdateMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useUpdateTaxonomiaMedio>);

    vi.mocked(useAdminModule.useReorderTaxonomiaGaleria).mockReturnValue({
      mutateAsync: mockReorderMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useReorderTaxonomiaGaleria>);

    vi.mocked(useAdminModule.useUnlinkTaxonomiaMedio).mockReturnValue({
      mutateAsync: mockUnlinkMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useUnlinkTaxonomiaMedio>);

    vi.mocked(useAdminModule.useCreateHeroSlide).mockReturnValue({
      mutateAsync: mockCreateHeroMutate,
      isPending: false,
    } as unknown as ReturnType<typeof useAdminModule.useCreateHeroSlide>);

    vi.mocked(useAdminModule.useDeleteHeroSlide).mockReturnValue({
      mutateAsync: mockDeleteHeroMutate,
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

  it('renderiza la portada actual y permite actualizar su punto focal con OCC', async () => {
    mockUpdateMutate.mockResolvedValueOnce(mockCollection);

    render(
      <TaxonomyMediaSection
        nivel="campo"
        nodoId="c-1"
        nodoLabel="C1 — Naturaleza"
        nodeVersion={2}
        canWrite
      />,
    );

    expect(screen.getByText(/Portada y Galería Cultural del Nodo/i)).toBeInTheDocument();
    expect(screen.getByText('Portada territorio')).toBeInTheDocument();

    const focalXSlider = screen.getByLabelText(/Punto focal horizontal/i);
    fireEvent.change(focalXSlider, { target: { value: '72' } });

    const saveFocalBtn = screen.getByRole('button', { name: /guardar punto focal/i });
    await userEvent.click(saveFocalBtn);

    await waitFor(() => {
      expect(mockUpdateMutate).toHaveBeenCalledWith({
        nivel: 'campo',
        id: 'c-1',
        vinculoId: 'v-portada-1',
        focalX: 72,
        focalY: 40,
        version: 2,
      });
    });
  });

  it('permite reordenar elementos de la galería con botones accesibles y desvincular', async () => {
    mockReorderMutate.mockResolvedValueOnce(mockCollection);
    mockUnlinkMutate.mockResolvedValueOnce(mockCollection);

    render(
      <TaxonomyMediaSection
        nivel="subcampo"
        nodoId="s-1"
        nodoLabel="C1.S1 — Agua"
        nodeVersion={1}
        canWrite
      />,
    );

    const moveDownBtn = screen.getByRole('button', {
      name: /Bajar "Río Piendamó" en la galería/i,
    });
    expect(moveDownBtn.className).toContain('min-h-[48px]');
    await userEvent.click(moveDownBtn);

    await waitFor(() => {
      expect(mockReorderMutate).toHaveBeenCalledWith({
        nivel: 'subcampo',
        id: 's-1',
        items: [
          { id: 'v-gal-2', orden: 0, version: 3 },
          { id: 'v-gal-1', orden: 1, version: 1 },
        ],
      });
    });

    const unlinkBtn = screen.getByRole('button', {
      name: /Desvincular "Río Piendamó" de la galería/i,
    });
    await userEvent.click(unlinkBtn);

    await waitFor(() => {
      expect(mockUnlinkMutate).toHaveBeenCalledWith({
        nivel: 'subcampo',
        id: 's-1',
        vinculoId: 'v-gal-1',
        version: 1,
      });
    });
  });

  it('abre ConflictoVersionDialog cuando actualizar punto focal devuelve 409', async () => {
    mockUpdateMutate.mockRejectedValueOnce(
      new AdminApiError(409, 'Version conflict', 'VERSION_CONFLICT', {
        serverVersion: 5,
      }),
    );

    render(
      <TaxonomyMediaSection
        nivel="campo"
        nodoId="c-1"
        nodoLabel="C1 — Naturaleza"
        nodeVersion={2}
        canWrite
      />,
    );

    const focalXSlider = screen.getByLabelText(/Punto focal horizontal/i);
    fireEvent.change(focalXSlider, { target: { value: '30' } });

    await userEvent.click(screen.getByRole('button', { name: /guardar punto focal/i }));

    await waitFor(() => {
      expect(screen.getByText(/Conflicto de Edición Concurrente/i)).toBeInTheDocument();
    });
  });

  it('permite enviar una imagen taxonómica al Hero y quitarla conservando el vínculo taxonómico (R-023)', async () => {
    mockCreateHeroMutate.mockResolvedValueOnce({ id: 'hero-1' });
    mockDeleteHeroMutate.mockResolvedValueOnce(undefined);

    const collectionWithHero: useAdminModule.TaxonomyMediaCollection = {
      ...mockCollection,
      galeria: [
        {
          ...mockCollection.galeria[0],
          heroSlide: {
            id: 'hero-88',
            activo: true,
            estado: 'ratificado',
            orden: 0,
            version: 2,
          },
        },
        mockCollection.galeria[1],
      ],
    };

    vi.mocked(useAdminModule.useTaxonomiaMedios).mockReturnValue({
      data: collectionWithHero,
      isLoading: false,
      isError: false,
      error: null,
      refetch: mockRefetch,
    } as unknown as ReturnType<typeof useAdminModule.useTaxonomiaMedios>);

    render(
      <TaxonomyMediaSection
        nivel="campo"
        nodoId="c-1"
        nodoLabel="C1 — Naturaleza"
        nodeVersion={2}
        canWrite
        canManageHero
      />,
    );

    expect(screen.getByText('En Hero · Ratificada')).toBeInTheDocument();

    const showPortadaBtn = screen.getByRole('button', {
      name: /Mostrar "Portada territorio" en el carrusel Hero/i,
    });
    await userEvent.click(showPortadaBtn);
    await waitFor(() => {
      expect(mockCreateHeroMutate).toHaveBeenCalledWith({
        medioId: 'm-1',
        focalX: 50,
        focalY: 40,
      });
    });

    const removeGalBtn = screen.getByRole('button', {
      name: /Quitar "Río Piendamó" del carrusel Hero/i,
    });
    await userEvent.click(removeGalBtn);
    await waitFor(() => {
      expect(mockDeleteHeroMutate).toHaveBeenCalledWith({
        id: 'hero-88',
        version: 2,
      });
    });
  });

  it('oculta acciones de curación Hero cuando canManageHero es false aunque canWrite sea true', () => {
    render(
      <TaxonomyMediaSection
        nivel="campo"
        nodoId="c-1"
        nodoLabel="C1 — Naturaleza"
        nodeVersion={2}
        canWrite
        canManageHero={false}
      />,
    );

    expect(screen.queryByRole('button', { name: /Mostrar .* en el carrusel Hero/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Quitar .* del carrusel Hero/i })).toBeNull();
  });

  it('separa permisos media:write / media:read y no hace fallback de Hero a canWrite', () => {
    render(
      <TaxonomyMediaSection
        nivel="campo"
        nodoId="c-1"
        nodoLabel="C1 — Naturaleza"
        nodeVersion={2}
        canWrite
        canUploadMedia={false}
        canReadMedia={false}
      />,
    );

    expect(screen.queryByRole('button', { name: /Subir nueva imagen/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /\+ Subir imagen a galería/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Cambiar desde DAM/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /\+ Añadir desde DAM/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mostrar .* en el carrusel Hero/i })).toBeNull();
    expect(useAdminModule.useAdminMediaList).toHaveBeenCalledWith(expect.any(Object), {
      enabled: false,
    });
  });
});
