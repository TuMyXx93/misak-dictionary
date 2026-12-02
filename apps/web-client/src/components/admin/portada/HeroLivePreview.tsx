/**
 * HeroLivePreview — Spec 017 (T-022)
 * Vista previa en vivo multi-viewport (Desktop 16:9, Móvil vertical, Móvil horizontal)
 * para evaluar encuadre focal, legibilidad del scrim y contraste del H1 sobre el Hero.
 */

import { useState } from 'react';
import { LazyImage } from '@/components/ui/LazyImage';
import type { AdminHeroSlideItem } from '@/hooks/useAdmin';
import type { HeroScrimIntensity, HomeHeroConfig } from '@/types/semanticField';
import { buildAdminMediaStreamUrl } from '@/utils/mediaUrl';

type PreviewViewport = 'desktop' | 'mobile-portrait' | 'mobile-landscape';

const SCRIM_PREVIEW_GRADIENT: Record<HeroScrimIntensity, string> = {
  suave:
    'linear-gradient(180deg, rgba(16,16,18,0.28) 0%, rgba(16,16,18,0.28) 52%, rgba(16,16,18,0.52) 100%)',
  medio:
    'linear-gradient(180deg, rgba(16,16,18,0.42) 0%, rgba(16,16,18,0.44) 50%, rgba(16,16,18,0.72) 100%)',
  alto: 'linear-gradient(180deg, rgba(16,16,18,0.58) 0%, rgba(16,16,18,0.6) 50%, rgba(16,16,18,0.85) 100%)',
};

export interface HeroLivePreviewProps {
  slides: AdminHeroSlideItem[];
  config: HomeHeroConfig;
}

export function HeroLivePreview({ slides, config }: HeroLivePreviewProps) {
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const visibleSlides = slides.filter((slide) => slide.activo);
  const safeIndex =
    visibleSlides.length > 0 ? Math.min(selectedIndex, visibleSlides.length - 1) : 0;
  const currentSlide = visibleSlides[safeIndex];
  const isMobile = viewport === 'mobile-portrait' || viewport === 'mobile-landscape';

  const containerClass =
    viewport === 'mobile-portrait'
      ? 'w-[260px] h-[440px] mx-auto'
      : viewport === 'mobile-landscape'
        ? 'w-full max-w-[460px] aspect-[16/9] mx-auto'
        : 'w-full aspect-video';

  return (
    <section
      aria-label="Vista previa multi-viewport del Hero"
      className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--admin-text)]">
            Vista Previa del Hero
          </h3>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Verifica contraste del título y punto focal en escritorio y móvil antes de publicar.
          </p>
        </div>

        <fieldset
          className="flex flex-wrap items-center gap-2 border-0 p-0 m-0"
          aria-label="Selector de pantalla"
        >
          {(
            [
              { id: 'desktop', label: 'Desktop 16:9' },
              { id: 'mobile-portrait', label: 'Móvil vertical' },
              { id: 'mobile-landscape', label: 'Móvil horizontal' },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={viewport === option.id}
              onClick={() => setViewport(option.id)}
              className={`min-h-12 px-3 rounded-lg border text-xs font-medium transition-colors ${
                viewport === option.id
                  ? 'border-[var(--admin-accent)] bg-[var(--admin-accent-soft)] text-[var(--admin-text)]'
                  : 'border-[var(--admin-border)] bg-[var(--admin-surface-muted)] text-[var(--admin-text-secondary)] hover:text-[var(--admin-text)]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </fieldset>
      </div>

      <div
        className={`relative overflow-hidden rounded-xl border border-[var(--admin-border)] bg-misak-negro ${containerClass}`}
      >
        {currentSlide ? (
          <>
            <LazyImage
              src={buildAdminMediaStreamUrl(currentSlide.medioId, { variant: 'hero_1600' })}
              alt={
                currentSlide.altTextOverride ||
                currentSlide.medio?.altText ||
                currentSlide.medio?.descripcionEspanol ||
                'Vista previa de diapositiva del Hero'
              }
              priority
              fetchPriority="high"
              objectPosition={
                isMobile
                  ? `${currentSlide.mobileFocalX}% ${currentSlide.mobileFocalY}%`
                  : `${currentSlide.focalX}% ${currentSlide.focalY}%`
              }
              className="absolute inset-0 w-full h-full"
              imgClassName="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  SCRIM_PREVIEW_GRADIENT[currentSlide.scrimIntensity ?? 'medio'] ??
                  SCRIM_PREVIEW_GRADIENT.medio,
              }}
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <div className="absolute inset-0 bg-gradient-to-br from-[#0F2A78] via-[#101012] to-[#3B0F26]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(230,23,128,0.22),transparent_60%)]" />
          </div>
        )}

        <div className="relative z-10 h-full flex flex-col items-center justify-center text-center px-4 text-white">
          <span className="text-[11px] uppercase tracking-[0.22em] font-semibold text-white/85">
            Diccionario Vivo Namtrik
          </span>
          <p lang="gum" className="mt-1 text-2xl sm:text-4xl font-bold tracking-tight drop-shadow">
            Wamtɵrmarɵpik
          </p>
          {currentSlide && (currentSlide.tituloCortoNamtrik || currentSlide.tituloCortoEspanol) && (
            <p className="mt-2 max-w-md text-xs sm:text-sm text-white/90 bg-black/35 px-3 py-1 rounded-full">
              {currentSlide.tituloCortoNamtrik || currentSlide.tituloCortoEspanol}
            </p>
          )}
        </div>

        {currentSlide && config.showCreditsChip && currentSlide.medio?.hablanteAutor && (
          <div className="absolute bottom-3 left-3 z-10 rounded-full bg-black/55 px-2.5 py-1 text-[11px] text-white">
            Foto: {currentSlide.medio.hablanteAutor}
          </div>
        )}
      </div>

      {visibleSlides.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-xs text-[var(--admin-text-muted)]">
            Diapositiva activa {safeIndex + 1} de {visibleSlides.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedIndex((prev) => (prev - 1 + visibleSlides.length) % visibleSlides.length)
              }
              className="min-h-12 px-3 rounded-lg border border-[var(--admin-border)] text-xs font-medium text-[var(--admin-text)] hover:bg-[var(--admin-surface-muted)]"
            >
              Slide anterior
            </button>
            <button
              type="button"
              onClick={() => setSelectedIndex((prev) => (prev + 1) % visibleSlides.length)}
              className="min-h-12 px-3 rounded-lg border border-[var(--admin-border)] text-xs font-medium text-[var(--admin-text)] hover:bg-[var(--admin-surface-muted)]"
            >
              Siguiente slide
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
