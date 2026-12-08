import { motion, useReducedMotion } from 'framer-motion';
import { MisakBrandEmblem } from '@/components/ui/MisakBandStripe';
import { NamtrikInlineText } from '@/components/ui/NamtrikInlineText';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { TEXTS } from '@/constants/assets';

/**
 * CreditsSection - Sección de créditos institucionales y contacto (Spec 015 — Opción 2)
 *
 * Presidida por el Escudo del Resguardo de Guambia y articulada con
 * los cuatro colores oficiales Misak (#E52D6D, #0055AA, #FFFFFF, #000000).
 */
export const CreditsSection = () => {
  const prefersReducedMotion = useReducedMotion() ?? false;

  return (
    <section
      id="creditos"
      aria-labelledby="creditos-heading"
      className="relative scroll-mt-16 sm:scroll-mt-20 flex items-center justify-center bg-background px-4 sm:px-6 py-16 sm:py-24 overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 70% 50% at 50% 85%, rgba(0, 85, 170, 0.22) 0%, transparent 70%)',
        }}
      />

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: 'easeOut' }}
        viewport={{ once: true, amount: 0.2 }}
        className="relative z-10 text-center max-w-3xl mx-auto w-full p-6 sm:p-10 rounded-3xl border border-[#0055AA]/40 bg-background-dark/85 shadow-2xl"
      >
        <div className="flex justify-center mb-4">
          <MisakBrandEmblem
            emblem="escudo"
            alt="Escudo oficial del Resguardo de Guambia"
            size={76}
            className="w-16 h-16 sm:w-20 sm:h-20 drop-shadow-lg"
          />
        </div>

        <SectionHeading id="creditos-heading" className="mb-6">
          {TEXTS.CREDITS.TITLE}
        </SectionHeading>

        {/* Cabildo info */}
        <div className="max-w-2xl mx-auto mb-6 space-y-2">
          <p className="text-xl font-semibold text-white">
            <NamtrikInlineText text={TEXTS.CREDITS.ORGANIZATION} />
          </p>
          <p className="text-base sm:text-lg text-gray-200">
            <NamtrikInlineText text={TEXTS.CREDITS.AUTHORITIES.GOBERNADORA} />
          </p>
          <p className="text-base sm:text-lg text-gray-200">
            <NamtrikInlineText text={TEXTS.CREDITS.AUTHORITIES.VICEGOBERNADOR} />
          </p>
        </div>

        {/* Divider */}
        <div className="border-t border-white/15 w-1/3 mx-auto my-6" />

        {/* Contacto */}
        <SectionHeading as="h3" className="mb-4">
          {TEXTS.CREDITS.CONTACT_TITLE}
        </SectionHeading>
        <div className="flex flex-wrap justify-center gap-2.5 text-gray-200">
          {TEXTS.CREDITS.EMAILS.map((email) => (
            <a
              key={email}
              href={`mailto:${email}`}
              className="px-4 py-2.5 min-h-12 inline-flex items-center rounded-xl bg-black/70 border border-[#0055AA]/50 hover:border-[#E52D6D] text-sm text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D]"
            >
              {email}
            </a>
          ))}
        </div>
      </motion.div>

      {/* Sentinela inferior para activar Créditos de forma determinista en viewports altos */}
      <div
        id="home-end-sentinel"
        aria-hidden="true"
        className="absolute bottom-0 inset-x-0 h-px pointer-events-none"
      />
    </section>
  );
};
