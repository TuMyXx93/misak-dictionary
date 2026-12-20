/**
 * TaxonomyMediaSection
 * Spec 017 (R-015, R-016, T-029) — Gestión de portada y galería cultural por nodo taxonómico.
 *
 * Permite:
 * - Visualizar y cambiar la imagen de portada de Campo, Subcampo, Microcampo o Subnivel desde el DAM o subiendo una nueva imagen.
 * - Ajustar el punto focal (`focalX`, `focalY`) con control de versión optimista (OCC 409).
 * - Gestionar una galería ordenada (`↑` / `↓` con tap targets >= 48px), promover una imagen a portada o desvincularla.
 */

import { useEffect, useState } from 'react';
import { AdminMediaUploadModal } from '@/components/admin/AdminMediaUploadModal';
import { ConflictoVersionDialog } from '@/components/admin/ConflictoVersionDialog';
import { AdminButton, AdminFieldLabel, AdminInput } from '@/components/admin/ui';
import { LazyImage } from '@/components/ui/LazyImage';
import {
  type AdminMediaItem,
  type AdminTaxonomyNode,
  extractVersionConflict,
  type TaxonomyMediaLinkItem,
  useAdminMediaList,
  useAssignTaxonomiaMedio,
  useCreateHeroSlide,
  useDeleteHeroSlide,
  useReorderTaxonomiaGaleria,
  useTaxonomiaMedios,
  useUnlinkTaxonomiaMedio,
  useUpdateTaxonomiaMedio,
  type VersionConflictDetails,
} from '@/hooks/useAdmin';
import { buildAdminMediaStreamUrl, resolveApiAssetUrl } from '@/utils/mediaUrl';

export interface TaxonomyMediaSectionProps {
  nivel: AdminTaxonomyNode['nivel'];
  nodoId: string;
  nodoLabel: string;
  nodeVersion?: number;
  canWrite: boolean;
  canUploadMedia?: boolean;
  canReadMedia?: boolean;
  canManageHero?: boolean;
}

interface PendingConflictState {
  details: VersionConflictDetails;
  retryWithVersion: (nextVersion: number) => Promise<void>;
}

const resolveMediaLabel = (link: TaxonomyMediaLinkItem): string =>
  link.caption?.trim() ||
  link.medio.altText?.trim() ||
  link.medio.descripcionEspanol?.trim() ||
  `medio ${link.medioId}`;

export function TaxonomyMediaSection({
  nivel,
  nodoId,
  nodoLabel,
  nodeVersion,
  canWrite,
  canUploadMedia,
  canReadMedia,
  canManageHero,
}: TaxonomyMediaSectionProps) {
  const allowManageHero = Boolean(canManageHero);
  const allowUploadMedia = Boolean(canUploadMedia);
  const allowReadMedia = Boolean(canReadMedia);
  const {
    data: mediosData,
    isLoading,
    isError,
    error,
    refetch,
  } = useTaxonomiaMedios(nivel, nodoId, Boolean(nodoId));

  const assignMutation = useAssignTaxonomiaMedio();
  const updateMutation = useUpdateTaxonomiaMedio();
  const reorderMutation = useReorderTaxonomiaGaleria();
  const unlinkMutation = useUnlinkTaxonomiaMedio();
  const createHeroMutation = useCreateHeroSlide();
  const deleteHeroMutation = useDeleteHeroSlide();

  const portada = mediosData?.portada ?? null;
  const galeria = mediosData?.galeria ?? [];

  const [focalX, setFocalX] = useState<number>(portada?.focalX ?? 50);
  const [focalY, setFocalY] = useState<number>(portada?.focalY ?? 50);
  const [pickerMode, setPickerMode] = useState<'portada' | 'galeria' | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [uploadTargetRol, setUploadTargetRol] = useState<'portada' | 'galeria' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [conflictState, setConflictState] = useState<PendingConflictState | null>(null);

  useEffect(() => {
    if (portada) {
      setFocalX(portada.focalX);
      setFocalY(portada.focalY);
    } else {
      setFocalX(50);
      setFocalY(50);
    }
  }, [portada]);

  const { data: damCatalog, isLoading: isDamLoading } = useAdminMediaList(
    {
      tipo: 'imagen',
      query: pickerSearch.trim() || undefined,
      limit: 24,
    },
    { enabled: allowReadMedia && pickerMode !== null },
  );

  const isMutating =
    assignMutation.isPending ||
    updateMutation.isPending ||
    reorderMutation.isPending ||
    unlinkMutation.isPending ||
    createHeroMutation.isPending ||
    deleteHeroMutation.isPending;

  const runWithConflictHandling = async (
    action: () => Promise<unknown>,
    retryWithVersion?: (nextVersion: number) => Promise<void>,
  ) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await action();
      return true;
    } catch (err: unknown) {
      const conflict = extractVersionConflict(err);
      if (conflict && retryWithVersion) {
        setConflictState({ details: conflict, retryWithVersion });
        return false;
      }
      setActionError(
        err instanceof Error ? err.message : 'No se pudo actualizar los medios del nodo.',
      );
      return false;
    }
  };

  const handleAssignFromDam = async (medio: AdminMediaItem, rol: 'portada' | 'galeria') => {
    const ok = await runWithConflictHandling(() =>
      assignMutation.mutateAsync({
        nivel,
        id: nodoId,
        medioId: medio.id,
        rol,
        focalX: 50,
        focalY: 50,
        nodeVersion,
      }),
    );
    if (ok) {
      setPickerMode(null);
      setActionSuccess(
        rol === 'portada'
          ? `Portada actualizada para ${nodoLabel}.`
          : `Imagen agregada a la galería de ${nodoLabel}.`,
      );
    }
  };

  const handleUploadComplete = async (nuevoMedio: AdminMediaItem) => {
    const targetRol = uploadTargetRol ?? 'portada';
    setUploadTargetRol(null);
    if (nuevoMedio.tipo !== 'imagen') {
      setActionError('Solo se pueden vincular imágenes como portada o galería de taxonomía.');
      return;
    }
    const ok = await runWithConflictHandling(() =>
      assignMutation.mutateAsync({
        nivel,
        id: nodoId,
        medioId: nuevoMedio.id,
        rol: targetRol,
        focalX: 50,
        focalY: 50,
        nodeVersion,
      }),
    );
    if (ok) {
      setActionSuccess(
        targetRol === 'portada'
          ? 'Nueva imagen subida y asignada como portada.'
          : 'Nueva imagen subida y agregada a la galería.',
      );
    }
  };

  const handleSaveFocalPoint = async () => {
    if (!portada) return;
    const ok = await runWithConflictHandling(
      () =>
        updateMutation.mutateAsync({
          nivel,
          id: nodoId,
          vinculoId: portada.id,
          focalX,
          focalY,
          version: portada.version,
        }),
      async (nextVersion) => {
        await updateMutation.mutateAsync({
          nivel,
          id: nodoId,
          vinculoId: portada.id,
          focalX,
          focalY,
          version: nextVersion,
        });
        setActionSuccess('Punto focal de portada sobrescrito y guardado.');
      },
    );
    if (ok) {
      setActionSuccess('Punto focal de portada guardado.');
    }
  };

  const handleMoveGalleryItem = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= galeria.length) return;

    const reordered = [...galeria];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(targetIndex, 0, moved);

    const payload = reordered.map((item, pos) => ({
      id: item.id,
      orden: pos,
      version: item.version,
    }));

    const ok = await runWithConflictHandling(() =>
      reorderMutation.mutateAsync({
        nivel,
        id: nodoId,
        items: payload,
      }),
    );
    if (ok) {
      setActionSuccess('Orden de la galería actualizado.');
    }
  };

  const handlePromoteToPortada = async (item: TaxonomyMediaLinkItem) => {
    const ok = await runWithConflictHandling(
      () =>
        updateMutation.mutateAsync({
          nivel,
          id: nodoId,
          vinculoId: item.id,
          rol: 'portada',
          version: item.version,
        }),
      async (nextVersion) => {
        await updateMutation.mutateAsync({
          nivel,
          id: nodoId,
          vinculoId: item.id,
          rol: 'portada',
          version: nextVersion,
        });
        setActionSuccess('Imagen promovida a portada del nodo.');
      },
    );
    if (ok) {
      setActionSuccess('Imagen promovida a portada del nodo.');
    }
  };

  const handleUnlink = async (item: TaxonomyMediaLinkItem, label: string) => {
    const ok = await runWithConflictHandling(
      () =>
        unlinkMutation.mutateAsync({
          nivel,
          id: nodoId,
          vinculoId: item.id,
          version: item.version,
        }),
      async (nextVersion) => {
        await unlinkMutation.mutateAsync({
          nivel,
          id: nodoId,
          vinculoId: item.id,
          version: nextVersion,
        });
        setActionSuccess(`Vínculo de ${label} retirado.`);
      },
    );
    if (ok) {
      setActionSuccess(`Vínculo de ${label} retirado.`);
    }
  };

  const handleShowInHero = async (
    item: TaxonomyMediaLinkItem,
    focalOverride?: { focalX: number; focalY: number },
  ) => {
    const ok = await runWithConflictHandling(() =>
      createHeroMutation.mutateAsync({
        medioId: item.medioId,
        focalX: focalOverride?.focalX ?? item.focalX,
        focalY: focalOverride?.focalY ?? item.focalY,
      }),
    );
    if (ok) {
      setActionSuccess(
        'Imagen enviada al carrusel Hero en estado borrador para su revisión cultural.',
      );
    }
  };

  const handleRemoveFromHero = async (item: TaxonomyMediaLinkItem) => {
    if (!item.heroSlide) return;
    const heroId = item.heroSlide.id;
    const heroVersion = item.heroSlide.version;
    const ok = await runWithConflictHandling(
      () => deleteHeroMutation.mutateAsync({ id: heroId, version: heroVersion }),
      async (nextVersion) => {
        await deleteHeroMutation.mutateAsync({ id: heroId, version: nextVersion });
        setActionSuccess(
          `Imagen retirada del carrusel Hero. Su vínculo con ${nodoLabel} permanece intacto.`,
        );
      },
    );
    if (ok) {
      setActionSuccess(
        `Imagen retirada del carrusel Hero. Su vínculo con ${nodoLabel} permanece intacto.`,
      );
    }
  };

  const renderHeroStatusBadge = (item: TaxonomyMediaLinkItem) => {
    if (!item.heroSlide) return null;
    const isPublished = item.heroSlide.estado === 'ratificado' && item.heroSlide.activo;
    return (
      <span
        className={`px-2 py-0.5 text-[10px] font-bold rounded-md uppercase border ${
          isPublished
            ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30'
            : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
        }`}
      >
        {isPublished
          ? 'En Hero · Ratificada'
          : item.heroSlide.estado === 'ratificado'
            ? 'En Hero · Oculta'
            : 'En Hero · En revisión'}
      </span>
    );
  };

  const renderHeroActionButton = (
    item: TaxonomyMediaLinkItem,
    label: string,
    focalOverride?: { focalX: number; focalY: number },
  ) => {
    if (!allowManageHero) return null;
    return item.heroSlide ? (
      <AdminButton
        type="button"
        variant="secondary"
        size="sm"
        disabled={isMutating}
        onClick={() => void handleRemoveFromHero(item)}
        aria-label={`Quitar "${label}" del carrusel Hero`}
      >
        Quitar del Hero
      </AdminButton>
    ) : (
      <AdminButton
        type="button"
        variant="secondary"
        size="sm"
        disabled={isMutating}
        onClick={() => void handleShowInHero(item, focalOverride)}
        aria-label={`Mostrar "${label}" en el carrusel Hero`}
      >
        Mostrar en Hero
      </AdminButton>
    );
  };

  const uploadModalProps =
    nivel === 'campo'
      ? { campoSemanticoId: nodoId }
      : nivel === 'subcampo'
        ? { subcampoSemanticoId: nodoId }
        : { microcampoId: nodoId };

  return (
    <section
      aria-labelledby="taxonomy-media-section-heading"
      className="mt-5 pt-5 border-t border-[var(--admin-border)] space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            id="taxonomy-media-section-heading"
            className="text-sm font-bold text-[var(--admin-text)]"
          >
            Portada y Galería Cultural del Nodo ({nodoLabel})
          </h3>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Administra imágenes verificadas en el DAM para las vistas públicas del campo semántico.
          </p>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3 text-xs rounded-xl bg-red-500/15 border border-red-500/35 text-red-800 dark:text-red-300"
        >
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <output className="block p-3 text-xs rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-800 dark:text-emerald-300">
          {actionSuccess}
        </output>
      )}

      {isLoading && (
        <output className="block text-xs text-[var(--admin-text-secondary)]">
          Cargando portada y galería del nodo...
        </output>
      )}

      {isError && (
        <div
          role="alert"
          className="p-3 text-xs rounded-xl bg-red-500/15 border border-red-500/35 text-red-800 dark:text-red-300"
        >
          Error al cargar medios del nodo:{' '}
          {error instanceof Error ? error.message : 'Error desconocido'}
        </div>
      )}

      {!isLoading && !isError && (
        <>
          {/* Bloque de Portada */}
          <div className="p-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)]/40 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--admin-text-secondary)]">
                Imagen de Portada
              </span>
              {canWrite && (
                <div className="flex flex-wrap items-center gap-2">
                  {allowReadMedia && (
                    <AdminButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setPickerMode(pickerMode === 'portada' ? null : 'portada')}
                      disabled={isMutating}
                    >
                      {portada ? 'Cambiar desde DAM' : 'Seleccionar del DAM'}
                    </AdminButton>
                  )}
                  {allowUploadMedia && (
                    <AdminButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setUploadTargetRol('portada')}
                      disabled={isMutating}
                    >
                      Subir nueva imagen
                    </AdminButton>
                  )}
                  {portada && (
                    <AdminButton
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => handleUnlink(portada, 'portada')}
                      disabled={isMutating}
                    >
                      Quitar portada
                    </AdminButton>
                  )}
                </div>
              )}
            </div>

            {portada ? (
              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-4 items-start">
                <div className="w-full sm:w-40 aspect-[4/3] rounded-xl overflow-hidden border border-[var(--admin-border)] bg-[var(--admin-surface)]">
                  <LazyImage
                    src={resolveApiAssetUrl(portada.medio.thumbUrl)}
                    alt={portada.medio.altText || `Portada de ${nodoLabel}`}
                    priority
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover"
                    objectPosition={`${focalX}% ${focalY}%`}
                    fit="cover"
                  />
                </div>

                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--admin-text)] truncate">
                      {resolveMediaLabel(portada)}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-md uppercase border ${
                        portada.medio.estado === 'ratificado'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {portada.medio.estado}
                    </span>
                    {renderHeroStatusBadge(portada)}
                    <span className="text-[11px] font-mono text-[var(--admin-text-muted)]">
                      v{portada.version}
                    </span>
                  </div>

                  {allowManageHero && (
                    <div className="flex flex-wrap items-center gap-2">
                      {renderHeroActionButton(portada, resolveMediaLabel(portada), {
                        focalX,
                        focalY,
                      })}
                    </div>
                  )}

                  {canWrite && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <AdminFieldLabel htmlFor="taxonomy-portada-focal-x">
                          Punto focal horizontal ({focalX}%)
                        </AdminFieldLabel>
                        <input
                          id="taxonomy-portada-focal-x"
                          type="range"
                          min={0}
                          max={100}
                          value={focalX}
                          onChange={(e) => setFocalX(Number(e.target.value))}
                          className="w-full accent-[#0055AA]"
                        />
                      </div>
                      <div>
                        <AdminFieldLabel htmlFor="taxonomy-portada-focal-y">
                          Punto focal vertical ({focalY}%)
                        </AdminFieldLabel>
                        <input
                          id="taxonomy-portada-focal-y"
                          type="range"
                          min={0}
                          max={100}
                          value={focalY}
                          onChange={(e) => setFocalY(Number(e.target.value))}
                          className="w-full accent-[#0055AA]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <AdminButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={
                            isMutating || (focalX === portada.focalX && focalY === portada.focalY)
                          }
                          onClick={handleSaveFocalPoint}
                        >
                          Guardar punto focal
                        </AdminButton>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--admin-text-muted)]">
                Este nodo aún no tiene imagen de portada asignada. Se mostrará su ícono o marcador
                tipográfico predeterminado.
              </p>
            )}
          </div>

          {/* Bloque de Galería */}
          <div className="p-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)]/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--admin-text-secondary)]">
                Galería del Nodo ({galeria.length})
              </span>
              {canWrite && (allowReadMedia || allowUploadMedia) && (
                <div className="flex flex-wrap items-center gap-2">
                  {allowReadMedia && (
                    <AdminButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setPickerMode(pickerMode === 'galeria' ? null : 'galeria')}
                      disabled={isMutating}
                    >
                      + Añadir desde DAM
                    </AdminButton>
                  )}
                  {allowUploadMedia && (
                    <AdminButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setUploadTargetRol('galeria')}
                      disabled={isMutating}
                    >
                      + Subir imagen a galería
                    </AdminButton>
                  )}
                </div>
              )}
            </div>

            {galeria.length === 0 ? (
              <p className="text-xs text-[var(--admin-text-muted)]">
                No hay imágenes secundarias en la galería de este nodo.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {galeria.map((item, idx) => {
                  const label = resolveMediaLabel(item);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 border border-[var(--admin-border)] bg-[var(--admin-surface-muted)]">
                          <LazyImage
                            src={resolveApiAssetUrl(item.medio.thumbUrl)}
                            alt={item.medio.altText || label}
                            priority
                            className="w-full h-full"
                            imgClassName="w-full h-full object-cover"
                            fit="cover"
                          />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-semibold text-[var(--admin-text)] truncate">
                            {idx + 1}. {label}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--admin-text-muted)]">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-bold rounded uppercase border ${
                                item.medio.estado === 'ratificado'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {item.medio.estado}
                            </span>
                            {renderHeroStatusBadge(item)}
                            <span className="font-mono">v{item.version}</span>
                          </div>
                        </div>
                      </div>

                      {(canWrite || allowManageHero) && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {canWrite && (
                            <>
                              <AdminButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="min-w-[48px] min-h-[48px] px-3"
                                disabled={idx === 0 || isMutating}
                                onClick={() => handleMoveGalleryItem(idx, -1)}
                                aria-label={`Subir "${label}" en la galería`}
                              >
                                ↑
                              </AdminButton>
                              <AdminButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="min-w-[48px] min-h-[48px] px-3"
                                disabled={idx === galeria.length - 1 || isMutating}
                                onClick={() => handleMoveGalleryItem(idx, 1)}
                                aria-label={`Bajar "${label}" en la galería`}
                              >
                                ↓
                              </AdminButton>
                              <AdminButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={isMutating}
                                onClick={() => handlePromoteToPortada(item)}
                                aria-label={`Usar "${label}" como portada`}
                              >
                                Usar como portada
                              </AdminButton>
                            </>
                          )}
                          {renderHeroActionButton(item, label)}
                          {canWrite && (
                            <AdminButton
                              type="button"
                              variant="danger"
                              size="sm"
                              disabled={isMutating}
                              onClick={() => handleUnlink(item, 'galería')}
                              aria-label={`Desvincular "${label}" de la galería`}
                            >
                              Desvincular
                            </AdminButton>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Selector inline desde el DAM */}
          {pickerMode && canWrite && (
            <div className="p-4 rounded-xl border border-[#0055AA]/35 bg-[#0055AA]/5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--admin-text)]">
                  Seleccionar imagen del DAM para {pickerMode === 'portada' ? 'Portada' : 'Galería'}
                </h4>
                <AdminButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPickerMode(null)}
                >
                  Cerrar selector
                </AdminButton>
              </div>

              <div>
                <AdminFieldLabel htmlFor="taxonomy-dam-picker-search">
                  Buscar en el banco multimedia
                </AdminFieldLabel>
                <AdminInput
                  id="taxonomy-dam-picker-search"
                  type="search"
                  placeholder="Buscar por nombre, texto alternativo o descripción..."
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                />
              </div>

              {isDamLoading ? (
                <output className="block text-xs text-[var(--admin-text-secondary)]">
                  Buscando imágenes disponibles...
                </output>
              ) : (damCatalog?.items ?? []).length === 0 ? (
                <p className="text-xs text-[var(--admin-text-muted)]">
                  No se encontraron imágenes que coincidan con la búsqueda.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {(damCatalog?.items ?? []).map((medio) => {
                    const label =
                      medio.altText?.trim() ||
                      medio.originalName ||
                      medio.descripcionEspanol?.trim() ||
                      medio.filename;
                    return (
                      <div
                        key={medio.id}
                        className="flex items-center justify-between gap-2.5 p-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-[var(--admin-border)] bg-[var(--admin-surface-muted)]">
                            <LazyImage
                              src={buildAdminMediaStreamUrl(medio.id, { variant: 'thumb_320' })}
                              alt={label}
                              priority
                              className="w-full h-full"
                              imgClassName="w-full h-full object-cover"
                              fit="cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--admin-text)] truncate">
                              {label}
                            </p>
                            <p className="text-[11px] text-[var(--admin-text-muted)] uppercase">
                              {medio.estado}
                            </p>
                          </div>
                        </div>
                        <AdminButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isMutating}
                          onClick={() => handleAssignFromDam(medio, pickerMode)}
                          aria-label={`Seleccionar "${label}" para ${pickerMode}`}
                        >
                          Elegir
                        </AdminButton>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {uploadTargetRol && (
        <AdminMediaUploadModal
          isOpen
          onClose={() => setUploadTargetRol(null)}
          {...uploadModalProps}
          onSuccess={handleUploadComplete}
        />
      )}

      <ConflictoVersionDialog
        isOpen={Boolean(conflictState)}
        entityLabel="los medios de este nodo"
        serverVersion={conflictState?.details.serverVersion}
        serverData={conflictState?.details.serverData}
        onCancel={() => setConflictState(null)}
        onReloadServer={() => {
          setConflictState(null);
          void refetch();
        }}
        onOverwrite={async () => {
          if (!conflictState) return;
          const nextVer = conflictState.details.serverVersion;
          const retry = conflictState.retryWithVersion;
          setConflictState(null);
          try {
            await retry(nextVer);
          } catch (err: unknown) {
            setActionError(
              err instanceof Error ? err.message : 'Error al sobrescribir los medios del nodo.',
            );
          }
        }}
      />
    </section>
  );
}
