/**
 * CulturalMediaLightbox — Spec 007 + Expansión Multimodal + Top-Layer Portal (v0.7.1)
 *
 * Visor modal accesible para recursos culturales (R-011):
 * - Elemento nativo `<dialog>` portaleado a `document.body` (`createPortal`) y abierto vía `showModal()`
 *   en el top-layer nativo del navegador para escapar cualquier contención CSS (`content-visibility: auto`).
 * - Prevención de scroll subyacente vía `overscroll-behavior: contain` en `dialog:modal` y `dialog::backdrop`
 *   sin mutar `document.body.style.overflow`.
 * - Cierre mediante tecla Escape / gesto Atrás nativo, light-dismiss en backdrop o botón accesible (>= 48px).
 * - Renderizado multimodal extensible (LazyImage, CulturalVideoPlayer, Audio y adaptadores futuros).
 * - Exhibición obligatoria de créditos culturales, autoría y licencia colectiva Misak.
 */

import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CulturalVideoPlayer } from '@/components/media/CulturalVideoPlayer';
import { MisakBandStripe } from '@/components/ui/MisakBandStripe';
import type { CulturalMediaType } from '@/types/semanticField';
import { stripInlineFormatting } from '@/utils/namtrikInlineTokenizer';
import { AudioPlayButton } from './AudioPlayButton';
import { LazyImage } from './LazyImage';
import { NamtrikInlineText } from './NamtrikInlineText';

export interface CulturalMediaItem {
  uuid?: string;
  tipo?: CulturalMediaType;
  src: string;
  webpSrcSet?: string | undefined;
  sizes?: string | undefined;
  alt: string;
  mimetype?: string;
  posterUrl?: string | null;
  duracionSegundos?: number | null;
  descripcionEspanol?: string | null;
  descripcionNamtrik?: string | null;
  autor?: string | null;
  variante?: string | null;
  licencia?: string | null;
  anchoPx?: number | null;
  altoPx?: number | null;
  metadata?: Record<string, unknown> | null;
}

export interface CulturalMediaLightboxProps {
  isOpen: boolean;
  onClose: () => void;
  media: CulturalMediaItem | null;
  items?: CulturalMediaItem[];
  initialIndex?: number;
  triggerRef?: RefObject<HTMLElement | null>;
}

export const CulturalMediaLightbox = ({
  isOpen,
  onClose,
  media,
  items,
  initialIndex = 0,
  triggerRef,
}: CulturalMediaLightboxProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const closedOnceRef = useRef(false);
  const usedNativeModalRef = useRef(false);
  const startedInsidePanelRef = useRef(false);

  const normalizedItems: CulturalMediaItem[] =
    items && items.length > 0 ? items : media ? [media] : [];
  const totalItems = normalizedItems.length;
  const hasGalleryNav = totalItems > 1;

  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  useEffect(() => {
    if (isOpen) {
      const clamped = totalItems > 0 ? Math.max(0, Math.min(initialIndex, totalItems - 1)) : 0;
      setCurrentIndex(clamped);
    }
  }, [isOpen, initialIndex, totalItems]);

  const safeClose = useCallback(() => {
    if (closedOnceRef.current) return;
    closedOnceRef.current = true;
    onClose();
  }, [onClose]);

  const goPrevious = useCallback(() => {
    if (totalItems <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + totalItems) % totalItems);
  }, [totalItems]);

  const goNext = useCallback(() => {
    if (totalItems <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % totalItems);
  }, [totalItems]);

  const activeMedia =
    totalItems > 0 ? (normalizedItems[currentIndex % totalItems] ?? media) : media;
  const hasActiveMedia = Boolean(activeMedia);

  // Efecto A: ciclo de vida del <dialog> en el top-layer y restauración de foco sin reabrir al navegar galería
  useLayoutEffect(() => {
    if (!isOpen || !hasActiveMedia) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    // Guardar el elemento previamente enfocado para restaurar el foco al cerrar (R-011)
    previouslyFocusedElementRef.current = document.activeElement as HTMLElement | null;
    closedOnceRef.current = false;
    startedInsidePanelRef.current = false;
    usedNativeModalRef.current = false;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) {
        try {
          dialog.showModal();
          usedNativeModalRef.current = true;
        } catch {
          dialog.setAttribute('open', '');
        }
      } else {
        usedNativeModalRef.current = true;
      }
    } else {
      dialog.setAttribute('open', '');
    }

    if (!dialog.open) {
      dialog.setAttribute('open', '');
    }

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 50);

    return () => {
      window.clearTimeout(focusTimer);
      closedOnceRef.current = true;

      if (typeof dialog.close === 'function') {
        if (dialog.open) {
          try {
            dialog.close();
          } catch {
            dialog.removeAttribute('open');
          }
        }
      } else {
        dialog.removeAttribute('open');
      }

      // Restaurar foco al disparador exacto o al elemento previo
      if (triggerRef?.current) {
        triggerRef.current.focus();
      } else if (previouslyFocusedElementRef.current) {
        previouslyFocusedElementRef.current.focus();
      }
    };
  }, [isOpen, hasActiveMedia, triggerRef]);

  // Efecto B: manejo de teclado (Escape, navegación de galería y trap fallback) independiente de la apertura
  useEffect(() => {
    if (!isOpen || !hasActiveMedia) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        safeClose();
        return;
      }

      if (e.key === 'ArrowLeft' && totalItems > 1) {
        e.preventDefault();
        goPrevious();
        return;
      }

      if (e.key === 'ArrowRight' && totalItems > 1) {
        e.preventDefault();
        goNext();
        return;
      }

      // Trampa de foco fallback solo cuando no opera showModal() nativo
      if (!usedNativeModalRef.current && e.key === 'Tab' && dialogRef.current) {
        const focusableElements = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, video, audio, [tabindex]:not([tabindex="-1"])',
        );
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement && lastElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else if (document.activeElement === lastElement && firstElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, hasActiveMedia, safeClose, totalItems, goPrevious, goNext]);

  if (!isOpen || !activeMedia) {
    return null;
  }

  const resolvedTipo = activeMedia.tipo ?? 'imagen';
  const cleanAlt = stripInlineFormatting(activeMedia.alt);
  const licenciaText = activeMedia.licencia ?? 'Propiedad Intelectual Colectiva del Pueblo Misak';

  const ariaLabelText =
    resolvedTipo === 'imagen'
      ? cleanAlt
        ? `Ilustración cultural: ${cleanAlt}`
        : 'Visor de ilustración cultural'
      : resolvedTipo === 'video'
        ? `Video cultural: ${cleanAlt}`
        : `Recurso cultural: ${cleanAlt}`;

  const closeAriaLabel =
    resolvedTipo === 'imagen'
      ? 'Cerrar visor de imagen cultural'
      : 'Cerrar visor multimedia cultural';

  const captionsUrl =
    typeof activeMedia.metadata?.captionsUrl === 'string' ? activeMedia.metadata.captionsUrl : null;
  const hasDescriptions = Boolean(activeMedia.descripcionNamtrik || activeMedia.descripcionEspanol);

  const dialogNode = (
    // biome-ignore lint/a11y/useKeyWithClickEvents: <dialog> cierra por teclado mediante onCancel nativo y el listener Escape; onClick atiende únicamente light-dismiss de backdrop
    <dialog
      ref={dialogRef}
      aria-label={ariaLabelText}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="misak-lightbox-backdrop fixed inset-0 z-50 m-0 h-full max-h-none w-full max-w-none border-0 bg-transparent p-0 text-white"
      onClose={safeClose}
      onCancel={(e) => {
        e.preventDefault();
        safeClose();
      }}
      onPointerDown={(e) => {
        startedInsidePanelRef.current = Boolean(panelRef.current?.contains(e.target as Node));
      }}
      onClick={(e) => {
        const startedInside = startedInsidePanelRef.current;
        startedInsidePanelRef.current = false;
        if (e.target === e.currentTarget && !startedInside) {
          safeClose();
        }
      }}
    >
      <div
        ref={panelRef}
        data-has-descriptions={hasDescriptions ? 'true' : 'false'}
        className="misak-lightbox-panel relative max-w-4xl w-full flex flex-col bg-background-dark/95 border border-[#0055AA]/50 rounded-2xl shadow-2xl overflow-hidden"
      >
        <MisakBandStripe className="h-1 shrink-0" />

        {/* Barra superior fija con contador multi-ítem y botón accesible de cierre (tap target >= 48px) */}
        <div className="misak-lightbox-header shrink-0 flex items-center justify-between gap-2 border-b border-white/10 bg-black/90">
          <div className="min-w-0 pr-2 flex items-center gap-2">
            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#0055AA]/30 text-secondary-light border border-[#0055AA]/50 shrink-0">
              {resolvedTipo === 'imagen'
                ? 'Imagen'
                : resolvedTipo === 'video'
                  ? 'Video'
                  : resolvedTipo === 'audio'
                    ? 'Audio'
                    : String(resolvedTipo)}
            </span>
            {hasGalleryNav && (
              <span
                aria-live="polite"
                className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-white shrink-0"
              >
                {(currentIndex % totalItems) + 1} / {totalItems}
              </span>
            )}
            <h2 className="text-xs sm:text-sm font-semibold text-white leading-snug break-words">
              {cleanAlt}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasGalleryNav && (
              <>
                <button
                  type="button"
                  onClick={goPrevious}
                  aria-label="Elemento anterior"
                  className="min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-xl text-white/90 hover:text-white hover:bg-white/10 transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary cursor-pointer"
                >
                  <svg
                    aria-hidden="true"
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Elemento siguiente"
                  className="min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-xl text-white/90 hover:text-white hover:bg-white/10 transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary cursor-pointer"
                >
                  <svg
                    aria-hidden="true"
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </>
            )}

            <button
              ref={closeButtonRef}
              type="button"
              // biome-ignore lint/a11y/noAutofocus: enfoque inicial recomendado dentro de <dialog> nativo al abrir
              autoFocus
              onClick={safeClose}
              aria-label={closeAriaLabel}
              className="min-w-[48px] min-h-[48px] shrink-0 inline-flex items-center justify-center rounded-xl text-text-muted hover:text-white hover:bg-white/10 transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <svg
                aria-hidden="true"
                className="w-6 h-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Contenedor elástico multimodal sin recortes ni scroll interno */}
        <div className="misak-lightbox-stage relative flex-1 min-h-0 flex items-center justify-center bg-black/70 overflow-hidden">
          {resolvedTipo === 'imagen' ? (
            <LazyImage
              key={activeMedia.uuid ?? activeMedia.src}
              src={activeMedia.src}
              webpSrcSet={activeMedia.webpSrcSet}
              sizes={
                activeMedia.sizes ??
                (activeMedia.webpSrcSet ? '(max-width: 768px) 92vw, 896px' : undefined)
              }
              priority
              alt={cleanAlt}
              width={activeMedia.anchoPx ?? undefined}
              height={activeMedia.altoPx ?? undefined}
              fit="contain"
              className="max-w-full max-h-full"
              imgClassName="misak-lightbox-img rounded-lg shadow-lg"
            />
          ) : resolvedTipo === 'video' ? (
            <div className="misak-lightbox-video mx-auto">
              <CulturalVideoPlayer
                src={activeMedia.src}
                title={cleanAlt}
                posterUrl={activeMedia.posterUrl}
                mimetype={activeMedia.mimetype}
                width={activeMedia.anchoPx}
                height={activeMedia.altoPx}
                captionsUrl={captionsUrl}
              />
            </div>
          ) : resolvedTipo === 'audio' ? (
            <div className="w-full max-w-md p-5 rounded-2xl border border-[#E52D6D]/40 bg-black/80 flex flex-col items-center gap-3 text-center">
              <AudioPlayButton
                trackId={activeMedia.uuid ?? activeMedia.src}
                audioUrl={activeMedia.src}
                lema={cleanAlt}
                showLabel
              />
              {activeMedia.duracionSegundos ? (
                <span className="text-xs text-gray-300">
                  Duración: {Math.round(activeMedia.duracionSegundos)} s
                </span>
              ) : null}
            </div>
          ) : (
            <div className="w-full max-w-lg p-5 rounded-2xl border border-[#0055AA]/40 bg-black/80 text-center space-y-4">
              <p className="text-base font-display font-bold text-white">{cleanAlt}</p>
              <a
                href={activeMedia.src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#0055AA] hover:bg-[#004488] text-white text-sm font-semibold transition-colors"
              >
                Abrir recurso cultural ↗
              </a>
            </div>
          )}
        </div>

        {/* Ficha fija de metadatos culturales y créditos comunitarios (R-011) */}
        <div className="misak-lightbox-footer shrink-0 bg-black/90 border-t border-white/10 text-xs sm:text-sm text-text-muted">
          {activeMedia.descripcionNamtrik && (
            <p lang="gum" className="font-namtrik font-normal text-white">
              «<NamtrikInlineText text={activeMedia.descripcionNamtrik} language="namtrik" />»
            </p>
          )}
          {activeMedia.descripcionEspanol && (
            <p className="text-text-muted/95">
              <NamtrikInlineText text={activeMedia.descripcionEspanol} />
            </p>
          )}

          <div
            className={`misak-lightbox-footer-meta flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${
              hasDescriptions ? 'pt-2 border-t border-white/10' : ''
            }`}
          >
            {activeMedia.autor && (
              <span className="inline-flex items-center gap-1 text-primary-light">
                <span className="font-semibold text-text-muted">Autor/Hablante:</span>
                <span>{activeMedia.autor}</span>
              </span>
            )}
            {activeMedia.variante && (
              <span className="inline-flex items-center gap-1">
                <span className="font-semibold text-text-muted">Variante:</span>
                <span className="px-1.5 py-0.5 rounded bg-[#0055AA]/20 text-secondary-light border border-[#0055AA]/40">
                  {activeMedia.variante}
                </span>
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-amber-200/90">
              <span className="font-semibold text-text-muted">Licencia:</span>
              <span>{licenciaText}</span>
            </span>
          </div>
        </div>
      </div>
    </dialog>
  );

  return typeof document !== 'undefined' ? createPortal(dialogNode, document.body) : dialogNode;
};
