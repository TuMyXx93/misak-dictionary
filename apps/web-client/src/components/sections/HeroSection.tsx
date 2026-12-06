import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SemanticFieldsLayer } from '@/components/features/semantic-fields/SemanticFieldsLayer';
import { LazyImage } from '@/components/ui/LazyImage';
import { useHomeHero } from '@/hooks/useDictionary';
import { useHeroRuntimeState } from '@/hooks/useHeroRuntimeState';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useRotatingText } from '@/hooks/useRotatingText';
import type { HeroScrimIntensity, HomeHeroConfig, PublicHeroSlide } from '@/types/semanticField';
import { buildWebpSrcSet, resolveApiAssetUrl } from '@/utils/mediaUrl';
import { MISAK_BRAND_NAME } from '@/utils/namtrikText';

const HERO_TEXTS = [
  'Bienvenidos a',
  MISAK_BRAND_NAME,
  'Diccionario Misak',
  'Namtrik – Castellano',
] as const;

const DEFAULT_HERO_CONFIG: HomeHeroConfig = {
  autoRotateEnabled: true,
  intervalSeconds: 8,
  transitionDurationMs: 700,
  transitionStyle: 'crossfade',
  pauseOnHoverOrFocus: true,
  showIndicators: true,
  showCreditsChip: false,
};

const SCRIM_OVERLAY_CLASS: Record<HeroScrimIntensity, string> = {
  suave: 'from-background/95 via-black/20 to-black/50',
  medio: 'from-background via-black/35 to-black/65',
  alto: 'from-background via-black/55 to-black/80',
};

const HeroRotatingHeading = ({
  paused,
  prefersReducedMotion,
}: {
  paused: boolean;
  prefersReducedMotion: boolean;
}) => {
  const { displayText, isVisible } = useRotatingText({
    texts: Array.from(HERO_TEXTS),
    intervalMs: 4000,
    fadeDurationMs: 400,
    paused,
    reducedMotionIndex: 1,
  });

  return (
    <h1
      tabIndex={-1}
      className="text-fluid-hero font-bold text-white font-display tracking-tight leading-none focus:outline-none"
      style={{
        textShadow: '0 2px 10px rgba(0, 0, 0, 0.9), 0 4px 22px rgba(0, 0, 0, 0.78)',
        fontKerning: 'normal',
        fontSynthesis: 'none',
      }}
    >
      <span className="sr-only">Wamtɵrmarɵpik — Diccionario Misak Namtrik – Castellano</span>
      <motion.span
        aria-hidden="true"
        className="inline-block"
        initial={false}
        animate={{ opacity: isVisible ? 1 : 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.4 }}
      >
        {displayText}
      </motion.span>
    </h1>
  );
};

interface NetworkInformationLike {
  saveData?: boolean | undefined;
  effectiveType?: string | undefined;
}

/**
 * Omite precarga especulativa en modo ahorro de datos o conexiones muy lentas (`2g`/`slow-2g`).
 * Lectura defensiva compatible con Safari, Firefox y jsdom donde `navigator.connection` no existe.
 */
// biome-ignore lint/style/useComponentExportOnlyModules: utilidad testeable de ahorro de datos exportada junto a HeroSection
export function shouldSkipSpeculativePreload(
  nav: { connection?: NetworkInformationLike | undefined } | undefined = typeof navigator !==
  'undefined'
    ? (navigator as Navigator & { connection?: NetworkInformationLike })
    : undefined,
): boolean {
  const connection = nav?.connection;
  if (!connection) {
    return false;
  }
  if (connection.saveData === true) {
    return true;
  }
  return connection.effectiveType === 'slow-2g' || connection.effectiveType === '2g';
}

/**
 * Selecciona la variante WebP óptima según ancho de viewport para evitar forzar `hero_1600` en móvil.
 */
// biome-ignore lint/style/useComponentExportOnlyModules: utilidad testeable de selección adaptativa exportada junto a HeroSection
export function resolveBestPreloadUrl(slide: PublicHeroSlide, viewportWidth?: number): string {
  const effectiveWidth =
    viewportWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const preferredOrder =
    effectiveWidth <= 640
      ? (['medium_1024', 'card_640', 'hero_1600'] as const)
      : (['hero_1600', 'medium_1024', 'card_640'] as const);

  let preferred = slide.variants[slide.variants.length - 1];
  for (const profile of preferredOrder) {
    const match = slide.variants.find((v) => v.perfil === profile);
    if (match) {
      preferred = match;
      break;
    }
  }
  return resolveApiAssetUrl(preferred ? preferred.url : slide.fallbackUrl);
}

/**
 * HeroSection - Sección de landing principal administrable (Spec 017 R-010..R-013)
 *
 * - Sin imágenes ratificadas (o ante fallo): lienzo atmosférico limpio de 4 colores Misak (CLS = 0).
 * - Con 1 imagen: portada LCP prioritaria sin controles de carrusel.
 * - Con 2+ imágenes: controles minimalistas (Anterior, Pausar exclusivo de imágenes, Siguiente)
 *   visibles únicamente cuando slides.length > 1 y precarga diferida del siguiente slide.
 */
export const HeroSection = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const controlsRef = useRef<HTMLFieldSetElement>(null);
  const isPointerFocusRef = useRef(false);
  const { data: heroData } = useHomeHero();
  const isCompactPortrait = useMediaQuery('(max-width: 639px)');

  const config = heroData?.config ?? DEFAULT_HERO_CONFIG;
  const rawSlides = heroData?.slides ?? [];

  const [failedSlideIds, setFailedSlideIds] = useState<Set<string>>(() => new Set());
  const validSlides = useMemo(
    () => rawSlides.filter((slide) => !failedSlideIds.has(slide.slideId)),
    [rawSlides, failedSlideIds],
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = validSlides.length > 0 ? activeIndex % validSlides.length : 0;
  const activeSlide = validSlides[safeIndex] ?? null;

  const {
    isViewportOrTabHidden,
    prefersReducedMotion,
    isImageRotationPaused,
    isHeadingRotationPaused,
    isPausedForControl,
    pauseReason,
    canPreloadNext,
    toggleUserPaused,
    setIsHoverOrFocusPaused,
  } = useHeroRuntimeState({
    sectionRef,
    slideCount: validSlides.length,
    autoRotateEnabled: config.autoRotateEnabled,
    pauseOnHoverOrFocus: config.pauseOnHoverOrFocus,
  });

  const handleSlideError = useCallback((slideId: string) => {
    setFailedSlideIds((prev) => {
      if (prev.has(slideId)) return prev;
      const next = new Set(prev);
      next.add(slideId);
      return next;
    });
  }, []);

  const goToNext = useCallback(() => {
    if (validSlides.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % validSlides.length);
  }, [validSlides.length]);

  const goToPrevious = useCallback(() => {
    if (validSlides.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + validSlides.length) % validSlides.length);
  }, [validSlides.length]);

  // Auto-rotación determinista del carrusel exclusivamente cuando !isImageRotationPaused y >= 2 slides
  useEffect(() => {
    if (isImageRotationPaused || validSlides.length <= 1) {
      return;
    }

    const intervalMs = Math.max(5, Math.min(30, config.intervalSeconds)) * 1000;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % validSlides.length);
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [isImageRotationPaused, validSlides.length, config.intervalSeconds]);

  // Precarga diferida únicamente del slide inmediato n+1 ~1.5s antes del cambio
  useEffect(() => {
    if (!canPreloadNext || validSlides.length <= 1 || shouldSkipSpeculativePreload()) {
      return;
    }

    const nextSlide = validSlides[(safeIndex + 1) % validSlides.length];
    if (!nextSlide) return;

    const intervalMs = Math.max(5, Math.min(30, config.intervalSeconds)) * 1000;
    const delayMs = Math.max(250, intervalMs - 1500);

    const timer = window.setTimeout(() => {
      if (typeof Image === 'undefined' || shouldSkipSpeculativePreload()) return;
      const preloader = new Image();
      preloader.src = resolveBestPreloadUrl(nextSlide);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [canPreloadNext, validSlides, safeIndex, config.intervalSeconds]);

  // Pausar únicamente al interactuar por puntero fino o teclado sobre los controles del carrusel
  // (nunca sobre toda la sección ni ante foco programático de useRouteFocus o eventos táctiles).
  useEffect(() => {
    const controlsEl = controlsRef.current;
    if (!controlsEl || validSlides.length <= 1 || !config.pauseOnHoverOrFocus) {
      setIsHoverOrFocusPaused(false);
      return;
    }

    const supportsFineHover =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)').matches
        : false;

    const handlePointerDown = () => {
      isPointerFocusRef.current = true;
    };
    const handleKeyDown = () => {
      isPointerFocusRef.current = false;
    };
    const handlePointerEnter = (event: PointerEvent) => {
      if (supportsFineHover && event.pointerType === 'mouse') {
        setIsHoverOrFocusPaused(true);
      }
    };
    const handlePointerLeave = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        setIsHoverOrFocusPaused(false);
      }
    };
    const handleFocusIn = () => {
      if (!isPointerFocusRef.current) {
        setIsHoverOrFocusPaused(true);
      }
    };
    const handleFocusOut = (event: FocusEvent) => {
      if (!controlsEl.contains(event.relatedTarget as Node | null)) {
        isPointerFocusRef.current = false;
        setIsHoverOrFocusPaused(false);
      }
    };

    controlsEl.addEventListener('pointerdown', handlePointerDown);
    controlsEl.addEventListener('keydown', handleKeyDown);
    controlsEl.addEventListener('pointerenter', handlePointerEnter);
    controlsEl.addEventListener('pointerleave', handlePointerLeave);
    controlsEl.addEventListener('focusin', handleFocusIn);
    controlsEl.addEventListener('focusout', handleFocusOut);

    return () => {
      controlsEl.removeEventListener('pointerdown', handlePointerDown);
      controlsEl.removeEventListener('keydown', handleKeyDown);
      controlsEl.removeEventListener('pointerenter', handlePointerEnter);
      controlsEl.removeEventListener('pointerleave', handlePointerLeave);
      controlsEl.removeEventListener('focusin', handleFocusIn);
      controlsEl.removeEventListener('focusout', handleFocusOut);
    };
  }, [config.pauseOnHoverOrFocus, validSlides.length, setIsHoverOrFocusPaused]);

  const effectiveTransitionDuration =
    prefersReducedMotion || config.transitionStyle === 'none'
      ? 0
      : config.transitionDurationMs / 1000;

  const scrimClass = activeSlide
    ? SCRIM_OVERLAY_CLASS[activeSlide.scrimIntensity]
    : SCRIM_OVERLAY_CLASS.medio;
  const hasMultipleSlides = validSlides.length > 1;

  return (
    <section
      ref={sectionRef}
      id="inicio"
      data-hero-paused={isViewportOrTabHidden ? 'true' : 'false'}
      className="relative min-h-svh flex flex-col items-center justify-between overflow-hidden bg-black"
    >
      {/* Capa visual de fondo: slides ratificados (si existen) + lienzo atmosférico Misak */}
      <div className="absolute inset-0 z-0">
        {activeSlide && (
          <AnimatePresence initial={false} mode="sync">
            <motion.div
              key={activeSlide.slideId}
              className="absolute inset-0"
              initial={
                prefersReducedMotion || config.transitionStyle === 'none'
                  ? false
                  : {
                      opacity: 0,
                      ...(config.transitionStyle === 'subtle-zoom' ? { scale: 1.04 } : {}),
                    }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={
                prefersReducedMotion || config.transitionStyle === 'none'
                  ? { opacity: 0 }
                  : { opacity: 0 }
              }
              transition={{ duration: effectiveTransitionDuration, ease: 'easeOut' }}
            >
              <LazyImage
                priority={safeIndex === 0}
                fetchPriority={safeIndex === 0 ? 'high' : 'low'}
                src={resolveApiAssetUrl(activeSlide.fallbackUrl)}
                webpSrcSet={buildWebpSrcSet(activeSlide.uuid, activeSlide.variants)}
                sizes="100vw"
                alt={activeSlide.altText}
                width={activeSlide.anchoPx ?? 1920}
                height={activeSlide.altoPx ?? 1080}
                objectPosition={
                  isCompactPortrait
                    ? `${activeSlide.mobileFocalX}% ${activeSlide.mobileFocalY}%`
                    : `${activeSlide.focalX}% ${activeSlide.focalY}%`
                }
                fallback={<div aria-hidden="true" className="h-full w-full bg-black" />}
                onErrorFallback={() => handleSlideError(activeSlide.slideId)}
                className="h-full w-full"
                imgClassName="h-full w-full object-cover"
              />
            </motion.div>
          </AnimatePresence>
        )}

        {/* Velo atmosférico Azul Misak (#0055AA — lagunas Piurek y horizonte andino) */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 55% at 50% 8%, rgba(0, 85, 170, 0.44) 0%, rgba(0, 85, 170, 0.14) 52%, transparent 80%)',
          }}
        />
        {/* Acento cálido sutil Magenta Misak (#E52D6D) */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 18% 82%, rgba(229, 45, 109, 0.22) 0%, transparent 45%)',
          }}
        />
        {/* Gradient scrim parametrizable hacia el lienzo negro Nupirau (#000000) */}
        <div className={`absolute inset-0 bg-gradient-to-t ${scrimClass}`} />
      </div>

      {/* Contenido principal en 3 zonas verticales aisladas */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-between min-h-svh w-full px-3 sm:px-8 pt-[clamp(0.75rem,4.5svh,4.5rem)] pb-[clamp(0.5rem,2.5svh,2rem)] text-center">
        <div className="shrink-0 max-w-4xl mx-auto flex flex-col items-center justify-center min-h-[clamp(2.5rem,9svh,5.25rem)]">
          <HeroRotatingHeading
            paused={isHeadingRotationPaused}
            prefersReducedMotion={prefersReducedMotion}
          />
        </div>

        {/* Capa interactiva de Campos Semánticos */}
        <SemanticFieldsLayer />

        {/* Zona inferior minimalista: controles de carrusel solo si > 1 imagen + créditos opcionales + scroll cue */}
        <div className="relative z-20 shrink-0 flex flex-col items-center gap-[clamp(0.45rem,1.6svh,1rem)]">
          {hasMultipleSlides && (
            <fieldset
              ref={controlsRef}
              aria-label="Controles de imágenes del Hero"
              className="inline-flex flex-wrap items-center justify-center gap-0.5 sm:gap-1 border-0 p-0 m-0 bg-transparent"
            >
              <button
                type="button"
                onClick={goToPrevious}
                aria-label="Imagen anterior del hero"
                className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full bg-transparent border-0 text-white/75 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white focus-visible:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 transition-colors cursor-pointer [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.88))]"
              >
                <svg
                  className="w-[18px] h-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <button
                type="button"
                onClick={toggleUserPaused}
                aria-pressed={isPausedForControl}
                aria-label={
                  pauseReason === 'reduced-motion'
                    ? 'Auto-rotación pausada por preferencia de movimiento reducido'
                    : isPausedForControl
                      ? 'Reanudar presentación de imágenes del hero'
                      : 'Pausar presentación de imágenes del hero'
                }
                className={`inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full bg-transparent border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 transition-colors cursor-pointer [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.88))] ${
                  isPausedForControl
                    ? 'text-[#FF6CA3]'
                    : 'text-white/75 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white focus-visible:text-white'
                }`}
              >
                {isPausedForControl ? (
                  <svg
                    className="w-[17px] h-[17px]"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                ) : (
                  <svg
                    className="w-[17px] h-[17px]"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M7 5h3.25v14H7V5zm6.75 0H17v14h-3.25V5z" />
                  </svg>
                )}
              </button>

              {config.showIndicators && (
                <div className="flex items-center">
                  {validSlides.map((slide, idx) => {
                    const isCurrent = idx === safeIndex;
                    return (
                      <button
                        key={slide.slideId}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-current={isCurrent ? 'true' : undefined}
                        aria-label={`Mostrar imagen ${idx + 1} de ${validSlides.length}`}
                        className="group inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-transparent border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 cursor-pointer [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.88))]"
                      >
                        <span
                          aria-hidden="true"
                          className={`block rounded-full transition-all ${
                            isCurrent
                              ? 'w-4 h-1.5 bg-[#FF5E99]'
                              : 'w-1.5 h-1.5 bg-white/70 [@media(hover:hover)_and_(pointer:fine)]:group-hover:bg-white group-focus-visible:bg-white'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={goToNext}
                aria-label="Siguiente imagen del hero"
                className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full bg-transparent border-0 text-white/75 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white focus-visible:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 transition-colors cursor-pointer [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.88))]"
              >
                <svg
                  className="w-[18px] h-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </fieldset>
          )}

          {config.showCreditsChip && activeSlide?.creditos.autor && (
            <p className="text-[11px] text-white/85 bg-black/45 px-3 py-1 rounded-full border border-white/10">
              Foto: {activeSlide.creditos.autor} · Pueblo Misak
            </p>
          )}

          <div className="flex justify-center misak-scroll-cue">
            <svg
              className="w-[clamp(1.15rem,2.8svh,1.5rem)] h-[clamp(1.15rem,2.8svh,1.5rem)] text-white opacity-80"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
};
