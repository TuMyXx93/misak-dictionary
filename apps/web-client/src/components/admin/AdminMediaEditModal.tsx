/**
 * AdminMediaEditModal — Spec 014 (R-004, R-010)
 *
 * Modal accesible para editar metadatos culturales, propósito y vinculación léxica/taxonómica
 * de un medio existente sin re-subir el archivo binario. Si el medio estaba `ratificado`,
 * advierte al editor que el guardado lo devolverá a estado `borrador` (R-010).
 */

import { type FormEvent, useEffect, useState } from 'react';
import { CampoNamtrik } from '@/components/admin/CampoNamtrik';
import { ConflictoVersionDialog } from '@/components/admin/ConflictoVersionDialog';
import {
  AdminButton,
  AdminDialog,
  AdminFieldLabel,
  AdminInput,
  AdminSelect,
} from '@/components/admin/ui';
import { LazyImage } from '@/components/ui/LazyImage';
import {
  type AdminMediaItem,
  extractVersionConflict,
  useUpdateAdminMediaMetadata,
  type VersionConflictDetails,
} from '@/hooks/useAdmin';
import { buildAdminMediaStreamUrl, buildAdminMediaStreamUrlByUuid } from '@/utils/mediaUrl';
import { MediaTaxonomyAndSentidoFields } from './MediaTaxonomyAndSentidoFields';
import { getPropositosByTipo, resolveSingleTaxonomyFk } from './mediaCatalogHelpers';

export interface AdminMediaEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  media: AdminMediaItem | null;
  onSuccess?: (updated: AdminMediaItem) => void;
}

export const AdminMediaEditModal = ({
  isOpen,
  onClose,
  media,
  onSuccess,
}: AdminMediaEditModalProps) => {
  const [proposito, setProposito] = useState('');
  const [hablanteAutor, setHablanteAutor] = useState('');
  const [varianteDialectal, setVarianteDialectal] = useState('');
  const [descripcionEspanol, setDescripcionEspanol] = useState('');
  const [descripcionNamtrik, setDescripcionNamtrik] = useState('');
  const [altText, setAltText] = useState('');
  const [consentimientoComunitario, setConsentimientoComunitario] = useState(false);
  const [licenciaComunitaria, setLicenciaComunitaria] = useState('');
  const [sentidoId, setSentidoId] = useState('');
  const [formaId, setFormaId] = useState('');
  const [campoSemanticoId, setCampoSemanticoId] = useState('');
  const [subcampoSemanticoId, setSubcampoSemanticoId] = useState('');
  const [microcampoId, setMicrocampoId] = useState('');
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [conflictState, setConflictState] = useState<{
    details: VersionConflictDetails;
    payload: Partial<AdminMediaItem>;
  } | null>(null);

  const updateMutation = useUpdateAdminMediaMetadata();

  useEffect(() => {
    if (isOpen && media) {
      setProposito(media.proposito);
      setHablanteAutor(media.hablanteAutor ?? '');
      setVarianteDialectal(media.varianteDialectal ?? '');
      setDescripcionEspanol(media.descripcionEspanol ?? '');
      setDescripcionNamtrik(media.descripcionNamtrik ?? '');
      setAltText(media.altText ?? '');
      setConsentimientoComunitario(
        Boolean(media.consentimientoComunitario || media.consentimientoVerificado),
      );
      setLicenciaComunitaria(
        media.licenciaComunitaria || 'Propiedad Intelectual Colectiva del Pueblo Misak',
      );
      setSentidoId(media.sentidoId ?? '');
      setFormaId(media.formaId ?? '');
      setCampoSemanticoId(media.campoSemanticoId ?? '');
      setSubcampoSemanticoId(media.subcampoSemanticoId ?? '');
      setMicrocampoId(media.microcampoId ?? '');
      setErrorLocal(null);
      setConflictState(null);
    }
  }, [isOpen, media]);

  if (!media) return null;

  const propositosDisponibles = getPropositosByTipo(media.tipo);
  const streamUrl = buildAdminMediaStreamUrl(media.id);
  const downloadUrl = buildAdminMediaStreamUrl(media.id, { download: true });
  const hasSentidoReassignmentWarning = Boolean(media.sentidoId && sentidoId !== media.sentidoId);

  const buildUpdatePayload = (versionToUse?: number): Partial<AdminMediaItem> => {
    const singleTaxFk = resolveSingleTaxonomyFk({
      campoSemanticoId,
      subcampoSemanticoId,
      microcampoId,
    });
    return {
      proposito,
      hablanteAutor: hablanteAutor.trim() || null,
      varianteDialectal: varianteDialectal.trim() || null,
      descripcionEspanol: descripcionEspanol.trim() || null,
      descripcionNamtrik: descripcionNamtrik.trim() || null,
      altText: altText.trim() || null,
      consentimientoComunitario,
      consentimientoVerificado: consentimientoComunitario,
      licenciaComunitaria: licenciaComunitaria.trim() || undefined,
      sentidoId: sentidoId || null,
      formaId: sentidoId && formaId ? formaId : null,
      campoSemanticoId: singleTaxFk.campoSemanticoId,
      subcampoSemanticoId: singleTaxFk.subcampoSemanticoId,
      microcampoId: singleTaxFk.microcampoId,
      version: versionToUse ?? media.version ?? 1,
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorLocal(null);

    if (media.tipo === 'imagen' && !altText.trim()) {
      setErrorLocal('El texto alternativo descriptivo (Alt Text) es obligatorio para imágenes.');
      return;
    }

    const payload = buildUpdatePayload();
    try {
      const res = await updateMutation.mutateAsync({
        id: media.id,
        data: payload,
      });
      onSuccess?.(res.data);
      onClose();
    } catch (err) {
      const conflict = extractVersionConflict(err);
      if (conflict) {
        setConflictState({ details: conflict, payload });
        return;
      }
      setErrorLocal(err instanceof Error ? err.message : 'Error al actualizar el medio cultural.');
    }
  };

  return (
    <AdminDialog
      isOpen={isOpen}
      onClose={onClose}
      title="Editar Metadatos del Medio"
      titleId="edit-media-title"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {media.estado === 'ratificado' && (
          <div
            role="note"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-medium text-amber-900 dark:text-amber-200"
          >
            Atención (R-010): Este medio cultural está <strong>ratificado</strong>. Al guardar
            cualquier modificación volverá a estado <strong>borrador</strong> y requerirá nueva
            ratificación (sin afectar el estado del sentido vinculado).
          </div>
        )}

        {errorLocal && (
          <div
            role="alert"
            className="p-3 text-sm rounded-xl bg-red-500/15 border border-red-600/35 text-red-800 dark:text-red-300 font-medium"
          >
            {errorLocal}
          </div>
        )}

        {/* Previsualización y descarga directa */}
        <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)]/60 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--admin-text)] truncate max-w-md">
              {media.originalName ?? media.filename}
            </span>
            <a
              href={downloadUrl}
              download={media.originalName ?? media.filename}
              className="text-xs font-semibold text-[#0055AA] hover:underline"
            >
              Descargar archivo original
            </a>
          </div>
          {media.tipo === 'audio' ? (
            <audio
              controls
              preload="metadata"
              src={streamUrl}
              aria-label={`Reproducción de ${media.originalName ?? media.filename}`}
              className="w-full"
            >
              <track kind="captions" srcLang="es" label="Subtítulos en español" />
            </audio>
          ) : media.tipo === 'imagen' ? (
            <LazyImage
              src={streamUrl}
              alt={media.descripcionEspanol ?? media.originalName ?? media.filename}
              fit="contain"
              priority
              className="max-h-44 mx-auto"
              imgClassName="max-h-44 rounded-lg"
            />
          ) : (
            <video
              controls
              preload="metadata"
              width={480}
              height={270}
              src={streamUrl}
              poster={
                media.posterUuid ? buildAdminMediaStreamUrlByUuid(media.posterUuid) : undefined
              }
              className="w-full max-h-52 rounded-lg bg-black"
            >
              <track kind="captions" srcLang="es" label="Subtítulos en español" />
            </video>
          )}
        </div>

        {/* Propósito */}
        <div>
          <AdminFieldLabel htmlFor="edit-media-proposito">Propósito Cultural</AdminFieldLabel>
          <AdminSelect
            id="edit-media-proposito"
            value={proposito}
            onChange={(e) => setProposito(e.target.value)}
          >
            {propositosDisponibles.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </AdminSelect>
        </div>

        {/* Vinculación léxica y taxonómica */}
        <MediaTaxonomyAndSentidoFields
          idPrefix="edit-media"
          isOpen={isOpen}
          sentidoId={sentidoId}
          onSentidoIdChange={setSentidoId}
          formaId={formaId}
          onFormaIdChange={setFormaId}
          campoSemanticoId={campoSemanticoId}
          onCampoSemanticoIdChange={setCampoSemanticoId}
          subcampoSemanticoId={subcampoSemanticoId}
          onSubcampoSemanticoIdChange={setSubcampoSemanticoId}
          microcampoId={microcampoId}
          onMicrocampoIdChange={setMicrocampoId}
          initialLinkedMedia={media}
          onApplySuggestedDescriptions={({
            descripcionNamtrik: sugNam,
            descripcionEspanol: sugEs,
          }) => {
            if (sugNam) setDescripcionNamtrik(sugNam);
            if (sugEs) setDescripcionEspanol(sugEs);
          }}
        />

        {hasSentidoReassignmentWarning && (
          <div
            role="note"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-medium text-amber-900 dark:text-amber-200"
          >
            Advertencia: Este medio ya estaba vinculado al sentido{' '}
            <strong>{media.sentido?.codigo ?? `#${media.sentidoId}`}</strong>. Al guardar, se{' '}
            {sentidoId ? 'reasignará a otro sentido léxico' : 'desvinculará del sentido actual'}.
          </div>
        )}

        {/* Hablante / Variante */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <AdminFieldLabel htmlFor="edit-media-hablante">
              Hablante / Autor / Fotógrafo
            </AdminFieldLabel>
            <AdminInput
              id="edit-media-hablante"
              type="text"
              value={hablanteAutor}
              onChange={(e) => setHablanteAutor(e.target.value)}
            />
          </div>

          <div>
            <AdminFieldLabel htmlFor="edit-media-variante">Variante Dialectal</AdminFieldLabel>
            <AdminInput
              id="edit-media-variante"
              type="text"
              value={varianteDialectal}
              onChange={(e) => setVarianteDialectal(e.target.value)}
            />
          </div>
        </div>

        <div>
          <AdminFieldLabel htmlFor="edit-media-alt-text">
            Texto alternativo descriptivo (Alt Text){' '}
            {media.tipo === 'imagen' && <span className="text-[#E52D6D]">*</span>}
          </AdminFieldLabel>
          <AdminInput
            id="edit-media-alt-text"
            type="text"
            required={media.tipo === 'imagen'}
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Descripción corta accesible..."
          />
        </div>

        <div>
          <AdminFieldLabel htmlFor="edit-media-desc-es">Descripción en Español</AdminFieldLabel>
          <CampoNamtrik
            id="edit-media-desc-es"
            language="spanish"
            formatting="full"
            multiline
            rows={2}
            value={descripcionEspanol}
            onChange={setDescripcionEspanol}
          />
        </div>

        <CampoNamtrik
          id="edit-media-desc-nam"
          label="Descripción / Glosa en Namtrik"
          multiline
          rows={2}
          formatting="full"
          value={descripcionNamtrik}
          onChange={setDescripcionNamtrik}
        />

        <div className="space-y-3">
          <div>
            <AdminFieldLabel htmlFor="edit-media-licencia">
              Licencia Comunitaria Misak
            </AdminFieldLabel>
            <AdminInput
              id="edit-media-licencia"
              type="text"
              value={licenciaComunitaria}
              onChange={(e) => setLicenciaComunitaria(e.target.value)}
            />
          </div>

          <label
            htmlFor="edit-media-consentimiento"
            className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)]/50 cursor-pointer"
          >
            <input
              id="edit-media-consentimiento"
              type="checkbox"
              checked={consentimientoComunitario}
              onChange={(e) => setConsentimientoComunitario(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#0055AA] shrink-0"
            />
            <span className="text-xs text-[var(--admin-text-secondary)]">
              Consentimiento comunitario y autorización de uso verificados.
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[var(--admin-border)]">
          <AdminButton
            type="button"
            variant="secondary"
            size="lg"
            onClick={onClose}
            disabled={updateMutation.isPending}
          >
            Cancelar
          </AdminButton>
          <AdminButton
            type="submit"
            variant="primary"
            size="lg"
            disabled={updateMutation.isPending}
          >
            {updateMutation.isPending ? 'Guardando...' : 'Guardar cambios'}
          </AdminButton>
        </div>
      </form>

      <ConflictoVersionDialog
        isOpen={Boolean(conflictState)}
        entityLabel="este medio cultural"
        serverVersion={conflictState?.details.serverVersion}
        serverData={conflictState?.details.serverData}
        onCancel={() => setConflictState(null)}
        onReloadServer={() => {
          setConflictState(null);
          onClose();
        }}
        onOverwrite={async () => {
          if (!conflictState) return;
          const nextVer = conflictState.details.serverVersion;
          const payload = conflictState.payload;
          setConflictState(null);
          try {
            const res = await updateMutation.mutateAsync({
              id: media.id,
              data: { ...payload, version: nextVer },
            });
            onSuccess?.(res.data);
            onClose();
          } catch (err: unknown) {
            setErrorLocal(
              err instanceof Error ? err.message : 'Error al sobrescribir el medio cultural.',
            );
          }
        }}
      />
    </AdminDialog>
  );
};
