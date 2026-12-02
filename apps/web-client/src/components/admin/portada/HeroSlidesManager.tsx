/**
 * HeroSlidesManager — Spec 017 (T-022)
 * Gestión ordenada de diapositivas del carrusel Hero:
 * - Selector desde catálogo DAM (`tipo: 'imagen'`) y carga directa mediante AdminMediaUploadModal.
 * - Reordenamiento dual accesible (Drag & Drop + botones ↑ / ↓ >= 48x48px).
 * - Edición de foco responsivo/scrim/vigencia, ratificación (`taxonomy:ratify`), eliminación y OCC 409.
 */

import { useState } from 'react';
import { AdminAccessNotice } from '@/components/admin/AdminAccessNotice';
import { AdminMediaUploadModal } from '@/components/admin/AdminMediaUploadModal';
import { ConflictoVersionDialog } from '@/components/admin/ConflictoVersionDialog';
import {
  AdminBadge,
  AdminButton,
  AdminDialog,
  AdminInput,
  AdminSurface,
} from '@/components/admin/ui';
import { LazyImage } from '@/components/ui/LazyImage';
import {
  type AdminHeroSlideItem,
  type AdminMediaItem,
  extractVersionConflict,
  type UpdateHeroSlideInput,
  useAdminHeroSlides,
  useAdminMediaList,
  useCreateHeroSlide,
  useDeleteHeroSlide,
  useRatifyHeroSlide,
  useReorderHeroSlides,
  useUpdateHeroSlide,
  type VersionConflictDetails,
} from '@/hooks/useAdmin';
import type { HomeHeroConfig } from '@/types/semanticField';
import { buildAdminMediaStreamUrl } from '@/utils/mediaUrl';
import { formatTaxonomyOriginLabel } from '@/utils/taxonomyOriginLabel';
import { HeroLivePreview } from './HeroLivePreview';
import { HeroSlideEditorDialog } from './HeroSlideEditorDialog';

export interface HeroSlidesManagerProps {
  canEdit: boolean;
  canRatify: boolean;
  config: HomeHeroConfig;
}

type PendingConflict =
  | {
      kind: 'edit';
      slide: AdminHeroSlideItem;
      payload: Omit<UpdateHeroSlideInput, 'id' | 'version'>;
      conflict: VersionConflictDetails;
    }
  | {
      kind: 'ratify';
      slide: AdminHeroSlideItem;
      conflict: VersionConflictDetails;
    }
  | {
      kind: 'delete';
      slide: AdminHeroSlideItem;
      conflict: VersionConflictDetails;
    }
  | {
      kind: 'reorder';
      conflict: VersionConflictDetails;
    };

function resolveSlideLabel(slide: AdminHeroSlideItem, index: number): string {
  return (
    slide.tituloCortoNamtrik ||
    slide.tituloCortoEspanol ||
    slide.medio?.descripcionEspanol ||
    slide.medio?.originalName ||
    slide.medio?.filename ||
    `Diapositiva #${index + 1}`
  );
}

function resolveVigenciaBadge(slide: AdminHeroSlideItem): {
  label: string;
  tone: 'success' | 'warning' | 'neutral';
} {
  const now = Date.now();
  const desde = slide.vigenteDesde ? new Date(slide.vigenteDesde).getTime() : null;
  const hasta = slide.vigenteHasta ? new Date(slide.vigenteHasta).getTime() : null;

  if (desde !== null && Number.isFinite(desde) && desde > now) {
    return { label: 'Programada', tone: 'warning' };
  }
  if (hasta !== null && Number.isFinite(hasta) && hasta <= now) {
    return { label: 'Expirada', tone: 'neutral' };
  }
  return { label: 'Vigente', tone: 'success' };
}

export function HeroSlidesManager({ canEdit, canRatify, config }: HeroSlidesManagerProps) {
  const { data: slides = [], isLoading, refetch } = useAdminHeroSlides(true);
  const createSlide = useCreateHeroSlide();
  const updateSlide = useUpdateHeroSlide();
  const ratifySlide = useRatifyHeroSlide();
  const reorderSlides = useReorderHeroSlides();
  const deleteSlide = useDeleteHeroSlide();

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerOrigin, setPickerOrigin] = useState<'all' | 'taxonomia'>('all');
  const [pickerSearch, setPickerSearch] = useState('');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [editingSlide, setEditingSlide] = useState<AdminHeroSlideItem | null>(null);
  const [deletingSlide, setDeletingSlide] = useState<AdminHeroSlideItem | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [editorError, setEditorError] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<PendingConflict | null>(null);

  const { data: mediaCatalog, isLoading: isLoadingCatalog } = useAdminMediaList(
    {
      tipo: 'imagen',
      origen: pickerOrigin === 'taxonomia' ? 'taxonomia' : undefined,
      query: pickerSearch.trim() || undefined,
      limit: 40,
    },
    { enabled: isPickerOpen },
  );

  const linkMediaToHero = async (medio: AdminMediaItem) => {
    setFeedback(null);
    try {
      await createSlide.mutateAsync({ medioId: medio.id });
      setIsPickerOpen(false);
      setFeedback({
        type: 'success',
        message: 'Imagen vinculada como nueva diapositiva del Hero en estado borrador.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No fue posible vincular la imagen al carrusel Hero.',
      });
    }
  };

  const applyReorder = async (nextSlides: AdminHeroSlideItem[]) => {
    if (!canEdit || nextSlides.length === 0) return;
    setFeedback(null);
    try {
      await reorderSlides.mutateAsync(
        nextSlides.map((item, idx) => ({
          id: item.id,
          orden: idx,
          version: item.version,
        })),
      );
      setFeedback({
        type: 'success',
        message: 'Orden del carrusel Hero actualizado.',
      });
    } catch (err) {
      const detected = extractVersionConflict(err);
      if (detected) {
        setPendingConflict({ kind: 'reorder', conflict: detected });
        return;
      }
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo guardar el nuevo orden.',
      });
    }
  };

  const handleMoveSlide = async (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= slides.length || fromIndex === toIndex) return;
    const next = [...slides];
    const [moved] = next.splice(fromIndex, 1);
    if (!moved) return;
    next.splice(toIndex, 0, moved);
    await applyReorder(next);
  };

  const handleSaveEdit = async (
    slide: AdminHeroSlideItem,
    payload: Omit<UpdateHeroSlideInput, 'id' | 'version'>,
    versionToUse = slide.version,
  ) => {
    setEditorError(null);
    setFeedback(null);
    try {
      await updateSlide.mutateAsync({
        id: slide.id,
        version: versionToUse,
        ...payload,
      });
      setEditingSlide(null);
      setPendingConflict(null);
      setFeedback({
        type: 'success',
        message: 'Diapositiva actualizada correctamente.',
      });
    } catch (err) {
      const detected = extractVersionConflict(err);
      if (detected) {
        setPendingConflict({ kind: 'edit', slide, payload, conflict: detected });
        return;
      }
      setEditorError(err instanceof Error ? err.message : 'No se pudo actualizar la diapositiva.');
    }
  };

  const handleRatify = async (slide: AdminHeroSlideItem, versionToUse = slide.version) => {
    setFeedback(null);
    try {
      await ratifySlide.mutateAsync({ id: slide.id, version: versionToUse });
      setPendingConflict(null);
      setFeedback({
        type: 'success',
        message: 'Diapositiva ratificada y lista para portada pública.',
      });
    } catch (err) {
      const detected = extractVersionConflict(err);
      if (detected) {
        setPendingConflict({ kind: 'ratify', slide, conflict: detected });
        return;
      }
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo ratificar la diapositiva.',
      });
    }
  };

  const handleDelete = async (slide: AdminHeroSlideItem, versionToUse = slide.version) => {
    setFeedback(null);
    try {
      await deleteSlide.mutateAsync({ id: slide.id, version: versionToUse });
      setDeletingSlide(null);
      setPendingConflict(null);
      setFeedback({
        type: 'success',
        message: 'Diapositiva eliminada del carrusel Hero.',
      });
    } catch (err) {
      const detected = extractVersionConflict(err);
      if (detected) {
        setPendingConflict({ kind: 'delete', slide, conflict: detected });
        return;
      }
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo eliminar la diapositiva.',
      });
    }
  };

  const catalogItems = mediaCatalog?.items ?? [];

  return (
    <div className="space-y-6">
      <AdminSurface className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--admin-text)]">Imágenes de portada</h2>
            <p className="text-xs text-[var(--admin-text-muted)]">
              Si no hay imágenes activas y ratificadas, la portada pública muestra el fondo
              institucional limpio de la bandera Misak.
            </p>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <AdminButton
                variant="secondary"
                size="lg"
                onClick={() => setIsPickerOpen(true)}
                disabled={createSlide.isPending}
              >
                Seleccionar imagen del catálogo
              </AdminButton>
              <AdminButton
                variant="primary"
                size="lg"
                onClick={() => setIsUploadOpen(true)}
                disabled={createSlide.isPending}
              >
                Subir imagen nueva
              </AdminButton>
            </div>
          )}
        </div>

        {!canEdit && (
          <AdminAccessNotice>
            {canRatify
              ? 'Tu perfil permite revisar y ratificar imágenes para su publicación. Para agregar, editar o reordenar fotografías, solicita apoyo a un Editor de Contenido o Gestor de Medios.'
              : 'Vista de solo lectura. Para agregar, editar o reordenar fotografías de portada, solicita apoyo a un Editor de Contenido o Gestor de Medios.'}
          </AdminAccessNotice>
        )}

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              feedback.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-700'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-[var(--admin-text-muted)]">Cargando imágenes de portada...</p>
        ) : slides.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--admin-border)] bg-[var(--admin-surface-muted)] p-6 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--admin-text)]">
              {canEdit
                ? 'Aún no hay imágenes de portada'
                : 'Aún no hay imágenes de portada registradas'}
            </p>
            <p className="text-xs text-[var(--admin-text-muted)]">
              {canEdit
                ? 'Mientras tanto, la portada pública muestra el fondo institucional de los cuatro colores Misak. Agrega una fotografía desde el catálogo o sube una nueva para enviarla a revisión cultural.'
                : 'Mientras tanto, la portada pública muestra el fondo institucional de los cuatro colores Misak. Cuando el equipo editorial cargue nuevas fotografías, aparecerán aquí para su consulta y revisión.'}
            </p>
          </div>
        ) : (
          <ol className="space-y-3" aria-label="Lista ordenada de imágenes de portada">
            {slides.map((slide, index) => {
              const title = resolveSlideLabel(slide, index);
              const vigencia = resolveVigenciaBadge(slide);
              return (
                <li
                  key={slide.id}
                  draggable={canEdit}
                  onDragStart={() => setDraggedIndex(index)}
                  onDragOver={(e) => {
                    if (canEdit) e.preventDefault();
                  }}
                  onDrop={() => {
                    if (!canEdit || draggedIndex === null) return;
                    const from = draggedIndex;
                    setDraggedIndex(null);
                    void handleMoveSlide(from, index);
                  }}
                  onDragEnd={() => setDraggedIndex(null)}
                  className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg border border-[var(--admin-border)] bg-black">
                      <LazyImage
                        src={buildAdminMediaStreamUrl(slide.medioId, { variant: 'thumb_320' })}
                        alt={slide.altTextOverride || slide.medio?.altText || title}
                        objectPosition={`${slide.focalX}% ${slide.focalY}%`}
                        className="h-full w-full"
                        imgClassName="h-full w-full object-cover"
                      />
                      <span className="absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        #{index + 1}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-[var(--admin-text)] truncate">
                          {title}
                        </span>
                        <AdminBadge tone={slide.estado === 'ratificado' ? 'success' : 'warning'}>
                          {slide.estado === 'ratificado' ? 'Ratificada' : 'Borrador'}
                        </AdminBadge>
                        <AdminBadge tone={slide.activo ? 'primary' : 'neutral'}>
                          {slide.activo ? 'Activa' : 'Oculta'}
                        </AdminBadge>
                        <AdminBadge tone={vigencia.tone}>{vigencia.label}</AdminBadge>
                        {(slide.origenTaxonomia?.length ?? 0) > 0 ? (
                          slide.origenTaxonomia?.map((origin) => (
                            <AdminBadge
                              key={`${origin.nivel}-${origin.nodoId}-${origin.rol}`}
                              tone="primary"
                            >
                              {formatTaxonomyOriginLabel(origin)}
                            </AdminBadge>
                          ))
                        ) : (
                          <AdminBadge tone="neutral">Directa</AdminBadge>
                        )}
                      </div>

                      <p className="text-xs text-[var(--admin-text-muted)]">
                        Oscurecimiento: <span className="font-medium">{slide.scrimIntensity}</span>{' '}
                        · Encuadre escritorio ({slide.focalX}%, {slide.focalY}%) · Encuadre móvil (
                        {slide.mobileFocalX}%, {slide.mobileFocalY}%)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          disabled={index === 0 || reorderSlides.isPending}
                          aria-label={`Subir diapositiva ${title} al puesto ${index}`}
                          onClick={() => void handleMoveSlide(index, index - 1)}
                          className="min-h-12 min-w-12 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-3 text-sm font-semibold text-[var(--admin-text)] disabled:opacity-40"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={index === slides.length - 1 || reorderSlides.isPending}
                          aria-label={`Bajar diapositiva ${title} al puesto ${index + 2}`}
                          onClick={() => void handleMoveSlide(index, index + 1)}
                          className="min-h-12 min-w-12 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-3 text-sm font-semibold text-[var(--admin-text)] disabled:opacity-40"
                        >
                          ↓
                        </button>
                        <AdminButton
                          variant="secondary"
                          size="lg"
                          onClick={() => {
                            setEditorError(null);
                            setEditingSlide(slide);
                          }}
                        >
                          Editar
                        </AdminButton>
                      </>
                    )}

                    {canRatify && slide.estado !== 'ratificado' && (
                      <AdminButton
                        variant="primary"
                        size="lg"
                        disabled={ratifySlide.isPending}
                        onClick={() => void handleRatify(slide)}
                      >
                        Ratificar
                      </AdminButton>
                    )}

                    {canEdit && (
                      <AdminButton
                        variant="danger"
                        size="lg"
                        disabled={deleteSlide.isPending}
                        onClick={() => setDeletingSlide(slide)}
                      >
                        Eliminar
                      </AdminButton>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </AdminSurface>

      <HeroLivePreview slides={slides} config={config} />

      <AdminDialog
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        title="Seleccionar imagen del catálogo DAM"
        titleId="hero-media-picker-title"
        describedById="hero-media-picker-desc"
        maxWidthClass="max-w-4xl"
        footer={
          <AdminButton variant="secondary" size="lg" onClick={() => setIsPickerOpen(false)}>
            Cerrar
          </AdminButton>
        }
      >
        <p id="hero-media-picker-desc" className="text-xs text-[var(--admin-text-muted)] mb-3">
          Elige una imagen del repositorio cultural o vinculada desde Taxonomía para añadirla al
          carrusel Hero sin duplicar archivos.
        </p>

        <fieldset
          className="mb-3 flex flex-wrap items-center gap-2 border-0 p-0 m-0"
          aria-label="Filtrar origen de imágenes"
        >
          <AdminButton
            type="button"
            variant={pickerOrigin === 'all' ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={pickerOrigin === 'all'}
            onClick={() => setPickerOrigin('all')}
          >
            Todas las imágenes
          </AdminButton>
          <AdminButton
            type="button"
            variant={pickerOrigin === 'taxonomia' ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={pickerOrigin === 'taxonomia'}
            onClick={() => setPickerOrigin('taxonomia')}
          >
            Desde Taxonomía
          </AdminButton>
        </fieldset>

        <div className="mb-4">
          <AdminInput
            type="search"
            aria-label="Buscar imágenes en el catálogo DAM"
            placeholder="Buscar por nombre, descripción o autor..."
            value={pickerSearch}
            onChange={(e) => setPickerSearch(e.target.value)}
          />
        </div>

        {isLoadingCatalog ? (
          <p className="text-sm text-[var(--admin-text-muted)]">Cargando imágenes del DAM...</p>
        ) : catalogItems.length === 0 ? (
          <p className="text-sm text-[var(--admin-text-muted)]">
            No se encontraron imágenes que coincidan con el filtro.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[55vh] overflow-y-auto pr-1">
            {catalogItems.map((media) => {
              const alreadyInHero =
                Boolean(media.heroSlideId) ||
                (media.usos?.heroSlides ?? 0) > 0 ||
                slides.some((slide) => slide.medioId === media.id);

              return (
                <div
                  key={media.id}
                  className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)] p-3 flex flex-col gap-2.5"
                >
                  <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
                    <LazyImage
                      src={buildAdminMediaStreamUrl(media.id, { variant: 'thumb_320' })}
                      alt={media.altText || media.descripcionEspanol || media.filename}
                      className="h-full w-full"
                      imgClassName="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-semibold text-[var(--admin-text)] truncate">
                      {media.descripcionEspanol || media.originalName || media.filename}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <AdminBadge tone={media.estado === 'ratificado' ? 'success' : 'warning'}>
                        {media.estado}
                      </AdminBadge>
                      {media.consentimientoVerificado && (
                        <AdminBadge tone="primary">Consentimiento OK</AdminBadge>
                      )}
                      {alreadyInHero && <AdminBadge tone="neutral">En el Hero</AdminBadge>}
                      {media.taxonomiaUsos?.map((origin) => (
                        <AdminBadge
                          key={`${origin.nivel}-${origin.nodoId}-${origin.rol}`}
                          tone="primary"
                        >
                          {formatTaxonomyOriginLabel(origin)}
                        </AdminBadge>
                      ))}
                    </div>
                  </div>
                  <AdminButton
                    variant={alreadyInHero ? 'secondary' : 'primary'}
                    size="lg"
                    disabled={alreadyInHero || createSlide.isPending}
                    onClick={() => void linkMediaToHero(media)}
                  >
                    {alreadyInHero ? 'Ya en el Hero' : 'Vincular al Hero'}
                  </AdminButton>
                </div>
              );
            })}
          </div>
        )}
      </AdminDialog>

      <AdminMediaUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSuccess={(nuevoMedio) => {
          setIsUploadOpen(false);
          if (nuevoMedio.tipo === 'imagen') {
            void linkMediaToHero(nuevoMedio);
          } else {
            setFeedback({
              type: 'error',
              message: 'Solo las imágenes pueden vincularse como diapositivas del carrusel Hero.',
            });
          }
        }}
      />

      <HeroSlideEditorDialog
        isOpen={Boolean(editingSlide)}
        slide={editingSlide}
        isSaving={updateSlide.isPending}
        errorMessage={editorError}
        onClose={() => {
          setEditingSlide(null);
          setEditorError(null);
        }}
        onSave={(payload) => {
          if (!editingSlide) return;
          return handleSaveEdit(editingSlide, payload);
        }}
      />

      <AdminDialog
        isOpen={Boolean(deletingSlide)}
        onClose={() => setDeletingSlide(null)}
        title="Eliminar diapositiva del Hero"
        titleId="hero-slide-delete-title"
        describedById="hero-slide-delete-desc"
        maxWidthClass="max-w-md"
        footer={
          <>
            <AdminButton variant="secondary" size="lg" onClick={() => setDeletingSlide(null)}>
              Cancelar
            </AdminButton>
            <AdminButton
              variant="danger"
              size="lg"
              disabled={deleteSlide.isPending}
              onClick={() => {
                if (!deletingSlide) return;
                void handleDelete(deletingSlide);
              }}
            >
              {deleteSlide.isPending ? 'Eliminando...' : 'Confirmar eliminación'}
            </AdminButton>
          </>
        }
      >
        <p id="hero-slide-delete-desc" className="text-sm text-[var(--admin-text-secondary)]">
          La diapositiva dejará de aparecer en el carrusel de portada, pero el archivo original
          permanecerá seguro en Medios Culturales.
        </p>
      </AdminDialog>

      <ConflictoVersionDialog
        isOpen={Boolean(pendingConflict)}
        entityLabel="esta diapositiva del Hero"
        serverVersion={pendingConflict?.conflict.serverVersion}
        serverData={pendingConflict?.conflict.serverData}
        onCancel={() => setPendingConflict(null)}
        onReloadServer={async () => {
          await refetch();
          setPendingConflict(null);
          setEditingSlide(null);
          setDeletingSlide(null);
        }}
        onOverwrite={() => {
          if (!pendingConflict) return;
          if (pendingConflict.kind === 'edit') {
            void handleSaveEdit(
              pendingConflict.slide,
              pendingConflict.payload,
              pendingConflict.conflict.serverVersion,
            );
          } else if (pendingConflict.kind === 'ratify') {
            void handleRatify(pendingConflict.slide, pendingConflict.conflict.serverVersion);
          } else if (pendingConflict.kind === 'delete') {
            void handleDelete(pendingConflict.slide, pendingConflict.conflict.serverVersion);
          } else {
            void refetch().then(() => setPendingConflict(null));
          }
        }}
      />
    </div>
  );
}
