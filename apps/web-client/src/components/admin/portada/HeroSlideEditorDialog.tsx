/**
 * HeroSlideEditorDialog — Spec 017 (T-022)
 * Modal nativo para editar textos, alt text, scrim, vigencia y punto focal
 * separado para escritorio (`focalX`, `focalY`) y móvil (`mobileFocalX`, `mobileFocalY`).
 */

import { type FormEvent, type MouseEvent, useEffect, useState } from 'react';
import {
  AdminButton,
  AdminDialog,
  AdminFieldLabel,
  AdminInput,
  AdminSelect,
  AdminTextarea,
} from '@/components/admin/ui';
import { LazyImage } from '@/components/ui/LazyImage';
import type { AdminHeroSlideItem, UpdateHeroSlideInput } from '@/hooks/useAdmin';
import type { HeroScrimIntensity } from '@/types/semanticField';
import { buildAdminMediaStreamUrl } from '@/utils/mediaUrl';

export interface HeroSlideEditorDialogProps {
  isOpen: boolean;
  slide: AdminHeroSlideItem | null;
  isSaving: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSave: (payload: Omit<UpdateHeroSlideInput, 'id' | 'version'>) => Promise<void> | void;
}

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalDateTimeInput(value: string): string | null {
  if (!value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function HeroSlideEditorDialog({
  isOpen,
  slide,
  isSaving,
  errorMessage,
  onClose,
  onSave,
}: HeroSlideEditorDialogProps) {
  const [tituloCortoNamtrik, setTituloCortoNamtrik] = useState('');
  const [tituloCortoEspanol, setTituloCortoEspanol] = useState('');
  const [altTextOverride, setAltTextOverride] = useState('');
  const [scrimIntensity, setScrimIntensity] = useState<HeroScrimIntensity>('medio');
  const [activo, setActivo] = useState(true);
  const [focalX, setFocalX] = useState(50);
  const [focalY, setFocalY] = useState(50);
  const [mobileFocalX, setMobileFocalX] = useState(50);
  const [mobileFocalY, setMobileFocalY] = useState(50);
  const [vigenteDesde, setVigenteDesde] = useState('');
  const [vigenteHasta, setVigenteHasta] = useState('');

  useEffect(() => {
    if (!slide) return;
    setTituloCortoNamtrik(slide.tituloCortoNamtrik ?? '');
    setTituloCortoEspanol(slide.tituloCortoEspanol ?? '');
    setAltTextOverride(slide.altTextOverride ?? '');
    setScrimIntensity(slide.scrimIntensity ?? 'medio');
    setActivo(slide.activo);
    setFocalX(slide.focalX ?? 50);
    setFocalY(slide.focalY ?? 50);
    setMobileFocalX(slide.mobileFocalX ?? 50);
    setMobileFocalY(slide.mobileFocalY ?? 50);
    setVigenteDesde(toLocalDateTimeInput(slide.vigenteDesde));
    setVigenteHasta(toLocalDateTimeInput(slide.vigenteHasta));
  }, [slide]);

  if (!isOpen || !slide) return null;

  const updateFocalFromClick = (
    event: MouseEvent<HTMLButtonElement>,
    target: 'desktop' | 'mobile',
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(
      0,
      Math.min(100, Math.round(((event.clientX - rect.left) / rect.width) * 100)),
    );
    const y = Math.max(
      0,
      Math.min(100, Math.round(((event.clientY - rect.top) / rect.height) * 100)),
    );
    if (target === 'desktop') {
      setFocalX(x);
      setFocalY(y);
    } else {
      setMobileFocalX(x);
      setMobileFocalY(y);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await onSave({
      tituloCortoNamtrik: tituloCortoNamtrik.trim() || null,
      tituloCortoEspanol: tituloCortoEspanol.trim() || null,
      altTextOverride: altTextOverride.trim() || null,
      scrimIntensity,
      activo,
      focalX,
      focalY,
      mobileFocalX,
      mobileFocalY,
      vigenteDesde: fromLocalDateTimeInput(vigenteDesde),
      vigenteHasta: fromLocalDateTimeInput(vigenteHasta),
    });
  };

  return (
    <AdminDialog
      isOpen={isOpen}
      onClose={onClose}
      title="Editar diapositiva del Hero"
      titleId="hero-slide-editor-title"
      describedById="hero-slide-editor-desc"
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <AdminButton variant="secondary" size="lg" onClick={onClose} disabled={isSaving}>
            Cancelar
          </AdminButton>
          <AdminButton
            variant="primary"
            size="lg"
            type="submit"
            form="hero-slide-editor-form"
            disabled={isSaving}
          >
            {isSaving ? 'Guardando...' : 'Guardar diapositiva'}
          </AdminButton>
        </>
      }
    >
      <p id="hero-slide-editor-desc" className="text-xs text-[var(--admin-text-muted)] mb-4">
        Ajusta la leyenda bilingüe, la intensidad del contraste sobre la fotografía y los puntos
        focales para escritorio y móvil.
      </p>

      {errorMessage && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {errorMessage}
        </div>
      )}

      <form id="hero-slide-editor-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <AdminFieldLabel htmlFor="hero-slide-title-namtrik">
              Título corto Namtrik
            </AdminFieldLabel>
            <AdminInput
              id="hero-slide-title-namtrik"
              lang="gum"
              maxLength={120}
              value={tituloCortoNamtrik}
              onChange={(e) => setTituloCortoNamtrik(e.target.value)}
              placeholder="Ej. Nupirau kɵtɵp..."
            />
          </div>

          <div>
            <AdminFieldLabel htmlFor="hero-slide-title-es">Título corto Español</AdminFieldLabel>
            <AdminInput
              id="hero-slide-title-es"
              maxLength={120}
              value={tituloCortoEspanol}
              onChange={(e) => setTituloCortoEspanol(e.target.value)}
              placeholder="Ej. Territorio ancestral de Silvia"
            />
          </div>
        </div>

        <div>
          <AdminFieldLabel htmlFor="hero-slide-alt">
            Texto alternativo personalizado (alt)
          </AdminFieldLabel>
          <AdminTextarea
            id="hero-slide-alt"
            rows={2}
            maxLength={300}
            value={altTextOverride}
            onChange={(e) => setAltTextOverride(e.target.value)}
            placeholder={
              slide.medio?.altText ||
              slide.medio?.descripcionEspanol ||
              'Descripción accesible para lectores de pantalla'
            }
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <AdminFieldLabel htmlFor="hero-slide-scrim">Intensidad del scrim</AdminFieldLabel>
            <AdminSelect
              id="hero-slide-scrim"
              value={scrimIntensity}
              onChange={(e) => setScrimIntensity(e.target.value as HeroScrimIntensity)}
            >
              <option value="suave">Suave (imagen luminosa)</option>
              <option value="medio">Medio (balanceado)</option>
              <option value="alto">Alto (máximo contraste)</option>
            </AdminSelect>
          </div>

          <div>
            <AdminFieldLabel htmlFor="hero-slide-desde">Vigente desde</AdminFieldLabel>
            <AdminInput
              id="hero-slide-desde"
              type="datetime-local"
              value={vigenteDesde}
              onChange={(e) => setVigenteDesde(e.target.value)}
            />
          </div>

          <div>
            <AdminFieldLabel htmlFor="hero-slide-hasta">Vigente hasta</AdminFieldLabel>
            <AdminInput
              id="hero-slide-hasta"
              type="datetime-local"
              value={vigenteHasta}
              onChange={(e) => setVigenteHasta(e.target.value)}
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 text-sm text-[var(--admin-text)] cursor-pointer select-none min-h-12">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--admin-border)] accent-[var(--admin-accent)]"
          />
          <span>Diapositiva activa para el carrusel público</span>
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-[var(--admin-border)]">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--admin-text)]">
              <span>Punto focal Desktop (16:9)</span>
              <span>
                {focalX}% × {focalY}%
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => updateFocalFromClick(e, 'desktop')}
              aria-label="Seleccionar punto focal para escritorio haciendo clic sobre la imagen"
              className="relative w-full aspect-video overflow-hidden rounded-lg border border-[var(--admin-border)] bg-black cursor-crosshair block"
            >
              <LazyImage
                src={buildAdminMediaStreamUrl(slide.medioId, { variant: 'thumb_320' })}
                alt="Selector focal escritorio"
                priority
                objectPosition={`${focalX}% ${focalY}%`}
                className="w-full h-full pointer-events-none"
                imgClassName="w-full h-full object-cover"
              />
              <span
                className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-misak-fucsia shadow pointer-events-none"
                style={{ left: `${focalX}%`, top: `${focalY}%` }}
                aria-hidden="true"
              />
            </button>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span>Horizontal ({focalX}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={focalX}
                  onChange={(e) => setFocalX(Number(e.target.value))}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>Vertical ({focalY}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={focalY}
                  onChange={(e) => setFocalY(Number(e.target.value))}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--admin-text)]">
              <span>Punto focal Móvil</span>
              <span>
                {mobileFocalX}% × {mobileFocalY}%
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => updateFocalFromClick(e, 'mobile')}
              aria-label="Seleccionar punto focal para móvil haciendo clic sobre la imagen"
              className="relative w-44 aspect-[9/16] mx-auto overflow-hidden rounded-lg border border-[var(--admin-border)] bg-black cursor-crosshair block"
            >
              <LazyImage
                src={buildAdminMediaStreamUrl(slide.medioId, { variant: 'thumb_320' })}
                alt="Selector focal móvil"
                priority
                objectPosition={`${mobileFocalX}% ${mobileFocalY}%`}
                className="w-full h-full pointer-events-none"
                imgClassName="w-full h-full object-cover"
              />
              <span
                className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-misak-azul shadow pointer-events-none"
                style={{ left: `${mobileFocalX}%`, top: `${mobileFocalY}%` }}
                aria-hidden="true"
              />
            </button>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span>Horizontal ({mobileFocalX}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={mobileFocalX}
                  onChange={(e) => setMobileFocalX(Number(e.target.value))}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>Vertical ({mobileFocalY}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={mobileFocalY}
                  onChange={(e) => setMobileFocalY(Number(e.target.value))}
                />
              </label>
            </div>
          </div>
        </div>
      </form>
    </AdminDialog>
  );
}
