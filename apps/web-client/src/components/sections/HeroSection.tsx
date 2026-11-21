import { motion, useReducedMotion } from 'framer-motion';
import { SemanticFieldButton } from '@/components/features/semantic-fields/SemanticFieldButton';
import { SemanticFieldsLayer } from '@/components/features/semantic-fields/SemanticFieldsLayer';
import { LazyImage } from '@/components/ui/LazyImage';
import { IMAGES } from '@/constants/assets';
import { GLOBAL_CATALOG_BUTTON_CONFIG } from '@/constants/semanticFields';
import { useRotatingText } from '@/hooks/useRotatingText';
import { MISAK_BRAND_NAME } from '@/utils/namtrikText';

const HERO_TEXTS = [
  'Bienvenidos a',
  MISAK_BRAND_NAME,
  'Diccionario Misak',
  'Namtrik – Castellano',
] as const;

const HeroRotatingHeading = () => {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const { displayText, isVisible } = useRotatingText({
    texts: Array.from(HERO_TEXTS),
    intervalMs: 4000,
    fadeDurationMs: 400,
  });

  return (
    <h1
      tabIndex={-1}
      className="text-fluid-hero font-bold text-white font-display tracking-tight leading-none focus:outline-none"
      style={{
        textShadow: '0 4px 18px rgba(0, 0, 0, 0.82)',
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

/**
 * HeroSection - Sección de landing principal (Spec 015 — Opción 2)
 *
 * Integra orgánicamente los 4 colores oficiales de la bandera Misak
 * (#E52D6D, #0055AA, #FFFFFF, #000000), imagen LCP prioritaria vía LazyImage (priority=true)
 * y capa interactiva mobile-first de campos semánticos.
 */
export const HeroSection = () => {
  return (
    <section
      id="inicio"
      className="relative min-h-svh flex flex-col items-center justify-between overflow-hidden bg-black"
    >
      {/* Imagen LCP de fondo optimizada (sin loading="lazy" + fetchPriority="high") */}
      <div className="absolute inset-0 z-0">
        <LazyImage
          priority
          src={IMAGES.HERO}
          alt="Territorio Misak"
          width={1920}
          height={1080}
          className="h-full w-full"
          imgClassName="h-full w-full object-cover"
        />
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
        {/* Gradient overlay hacia el lienzo negro Nupirau (#000000) */}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-black/30 to-black/55" />
      </div>

      {/* Contenido principal en 3 zonas verticales aisladas (Título superior · Constelación central · CTA inferior) */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-between min-h-svh w-full px-3 sm:px-8 pt-[clamp(0.75rem,4.5svh,4.5rem)] pb-[clamp(0.5rem,2.5svh,2rem)] text-center">
        <div className="shrink-0 max-w-4xl mx-auto flex flex-col items-center justify-center min-h-[clamp(2.5rem,9svh,5.25rem)]">
          <HeroRotatingHeading />
        </div>

        {/* Capa interactiva de Campos Semánticos (estadio intermedio acotado sin colisión) */}
        <SemanticFieldsLayer />

        {/* 8.º Botón estandarizado "Campos Semánticos" + indicador de scroll */}
        <div className="relative z-20 shrink-0 flex flex-col items-center gap-[clamp(0.35rem,1.4svh,0.875rem)]">
          <SemanticFieldButton
            variant="global-catalog"
            field={GLOBAL_CATALOG_BUTTON_CONFIG}
            layoutMode="spatial"
            to="/campos"
          />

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
