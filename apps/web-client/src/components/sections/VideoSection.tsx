import { motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import { LazyImage } from '@/components/ui/LazyImage';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { VIDEOS } from '@/constants/assets';

/**
 * VideoSection - Sección con video de recorrido territorial (Spec 015 — Opción 2)
 *
 * Enmarcada con el Azul Misak (#0055AA). Implementa fachada ligera accesible
 * para diferir la carga de recursos de terceros (YouTube) hasta la interacción del usuario.
 */
export const VideoSection = () => {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [isPlayerLoaded, setIsPlayerLoaded] = useState(false);

  const posterUrl = `https://i.ytimg.com/vi/${VIDEOS.RECORRIDO.ID}/hqdefault.jpg`;
  const videoUrl = `https://www.youtube-nocookie.com/embed/${VIDEOS.RECORRIDO.ID}?autoplay=1&controls=1&rel=0&start=${VIDEOS.RECORRIDO.START_TIME}`;

  return (
    <section
      id="recorrido"
      aria-labelledby="recorrido-heading"
      className="relative scroll-mt-16 sm:scroll-mt-20 flex items-center justify-center bg-background px-4 sm:px-6 py-16 sm:py-24 overflow-hidden"
    >
      {/* Resplandor sutil Azul Misak (#0055AA) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 70% 50% at 50% 50%, rgba(0, 85, 170, 0.22) 0%, transparent 72%)',
        }}
      />

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: 'easeOut' }}
        viewport={{ once: true, amount: 0.2 }}
        className="relative z-10 w-full max-w-4xl space-y-5"
      >
        <SectionHeading id="recorrido-heading">Recorrido del territorio Misak</SectionHeading>

        <div className="p-1.5 sm:p-2 rounded-2xl bg-gradient-to-br from-[#E52D6D]/50 via-[#0055AA]/65 to-white/15 shadow-2xl">
          <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
            {!isPlayerLoaded ? (
              <button
                type="button"
                onClick={() => setIsPlayerLoaded(true)}
                aria-label="Reproducir video: Recorrido del territorio Misak"
                className="group relative w-full h-full flex items-center justify-center bg-black cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D] focus-visible:ring-inset"
              >
                <LazyImage
                  src={posterUrl}
                  alt=""
                  width={1280}
                  height={720}
                  className="absolute inset-0 h-full w-full"
                  imgClassName="h-full w-full object-cover opacity-80 group-hover:opacity-95 transition-opacity duration-200"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/35"
                />
                <span className="relative z-10 inline-flex flex-col items-center gap-3">
                  <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#E52D6D]/90 group-hover:bg-[#E52D6D] border-2 border-white/85 flex items-center justify-center shadow-2xl transition-transform duration-200 motion-safe:group-hover:scale-105">
                    <svg
                      aria-hidden="true"
                      className="w-7 h-7 sm:w-8 sm:h-8 text-white translate-x-0.5"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                  <span className="px-4 py-1.5 rounded-full bg-black/80 border border-white/20 text-xs sm:text-sm font-semibold text-white tracking-wide shadow-lg">
                    Reproducir recorrido
                  </span>
                </span>
              </button>
            ) : (
              <iframe
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full rounded-lg shadow-2xl"
                src={videoUrl}
                title="Recorrido del territorio Misak"
              />
            )}
          </div>
        </div>
      </motion.div>
    </section>
  );
};
