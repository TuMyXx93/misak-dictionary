/**
 * CamposIndex Page — Spec 003: datos reales desde la API
 *
 * Vista índice mobile-first de los campos semánticos Misak con armonía
 * cuatricolor (#E52D6D · #0055AA · #FFFFFF · #000000).
 */

import { SearchBox } from '@components/features/semantic-fields/SearchBox';
import { SemanticFieldIcon } from '@components/features/semantic-fields/SemanticFieldIcon';
import { FieldLayout } from '@components/layouts/FieldLayout';
import { DataError, DataLoading } from '@components/ui/QueryBoundary';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { MisakBandStripe } from '@/components/ui/MisakBandStripe';
import { TaxonomyCoverImage } from '@/components/ui/TaxonomyCoverImage';
import { getSemanticFieldConfig } from '@/constants/semanticFields';
import { useSemanticFieldsSummary } from '@/hooks/useDictionary';
import { resolveBilingualTitle } from '@/types/semanticField';

const containerVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.08 },
  },
} as const;

const cardVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: 'tween' as const,
      ease: 'easeOut' as const,
      duration: 0.35,
    },
  },
};

export const CamposIndex = () => {
  const prefersReducedMotion = useReducedMotion();
  const { data: fields, isLoading, isError, error, refetch } = useSemanticFieldsSummary();

  return (
    <FieldLayout pageTitle="Campos semánticos">
      <div className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 80% 50% at 30% 0%, rgba(0, 85, 170, 0.26) 0%, rgba(229, 45, 109, 0.12) 45%, transparent 75%)',
          }}
        />
        <div className="container mx-auto px-4 py-8 sm:py-12 relative z-10">
          <div className="max-w-3xl mb-8">
            <motion.h1
              tabIndex={-1}
              className="text-fluid-h1 font-bold font-display tracking-tight text-balance mb-3 text-white focus:outline-none"
              initial={prefersReducedMotion ? false : { opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: 'easeOut' }}
            >
              Campos semánticos
            </motion.h1>
            <motion.p
              className="text-gray-300 leading-relaxed"
              initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.4,
                delay: prefersReducedMotion ? 0 : 0.08,
                ease: 'easeOut',
              }}
            >
              Explora los campos semánticos del diccionario Misak. Cada campo representa un ámbito
              del conocimiento ancestral de nuestra comunidad.
            </motion.p>
          </div>

          <SearchBox />

          {isLoading && <DataLoading label="Cargando campos semánticos…" />}
          {isError && <DataError error={error} onRetry={() => refetch()} />}

          {fields && (
            <motion.div
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
              variants={prefersReducedMotion ? {} : containerVariants}
              initial="hidden"
              animate="visible"
            >
              {fields.map((field, index) => {
                const config = getSemanticFieldConfig(field.slug);
                const directTermsCount = field._count.sentidosUbicacion ?? 0;
                const isAvailable = field._count.subcampos > 0 || directTermsCount > 0;
                const { title, subtitle } = resolveBilingualTitle(
                  field.namtrikTermino,
                  field.espanolTermino,
                );
                const descriptionText = field.espanolDescripcion ?? field.namtrikDescripcion ?? '';
                const hasPortada = Boolean(field.portada);
                const isBlueAccent = index % 2 === 1;

                return (
                  <motion.div
                    key={field.id}
                    variants={prefersReducedMotion ? {} : cardVariants}
                    className="h-full"
                  >
                    <Link
                      to={isAvailable ? `/campos/${field.slug}` : '#'}
                      onClick={(e) => {
                        if (!isAvailable) e.preventDefault();
                      }}
                      className={`group relative h-full flex flex-col justify-between overflow-hidden rounded-2xl border transition-colors duration-250 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#E52D6D] focus-visible:outline-offset-2 ${
                        isAvailable
                          ? 'bg-[#090d14]/92 border-[#0055AA]/40 hover:border-[#E52D6D]/80 hover:bg-[#07090d] shadow-lg cursor-pointer'
                          : 'bg-[#090d14]/60 border-white/10 cursor-not-allowed opacity-65'
                      }`}
                      aria-disabled={!isAvailable}
                    >
                      <MisakBandStripe className="h-1" />

                      {field.portada && (
                        <TaxonomyCoverImage
                          media={field.portada}
                          aspectClass="aspect-[16/9]"
                          priority={index < 2}
                        />
                      )}

                      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                        <div className="flex items-start gap-4">
                          {!hasPortada && (
                            <div
                              className={`w-14 h-14 sm:w-15 sm:h-15 aspect-square rounded-2xl flex items-center justify-center shrink-0 border transition-colors duration-200 ${
                                isBlueAccent
                                  ? 'bg-gradient-to-br from-[#0055AA]/35 via-[#0055AA]/15 to-black/50 border-[#0055AA]/60 text-secondary-light group-hover:bg-[#0055AA]/40 group-hover:border-[#3b9eff]/80'
                                  : 'bg-gradient-to-br from-[#E52D6D]/35 via-[#E52D6D]/15 to-black/50 border-[#E52D6D]/60 text-primary-light group-hover:bg-[#E52D6D]/40 group-hover:border-[#E52D6D]'
                              }`}
                            >
                              <SemanticFieldIcon
                                iconKey={config?.iconKey ?? 'house'}
                                animated={false}
                                className="w-[68%] h-[68%]"
                              />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <h2 className="text-xl font-bold font-display text-white group-hover:text-primary-light transition-colors break-words">
                              {title}
                            </h2>
                            {subtitle && (
                              <p className="text-sm text-secondary-light font-sans font-medium mt-0.5 break-words">
                                {subtitle}
                              </p>
                            )}
                            {descriptionText && (
                              <p className="text-sm text-gray-300 leading-relaxed line-clamp-3 mt-2.5">
                                {descriptionText}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                          {isAvailable ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-light group-hover:text-white transition-colors">
                              Explorar campo <span aria-hidden="true">→</span>
                            </span>
                          ) : (
                            <span className="inline-block text-xs px-3 py-1 rounded-full bg-[#0055AA]/20 text-secondary-light border border-[#0055AA]/40">
                              Próximamente
                            </span>
                          )}
                          <span className="text-xs text-gray-400">
                            {field._count.subcampos > 0
                              ? `${field._count.subcampos} subcampo${field._count.subcampos !== 1 ? 's' : ''}`
                              : directTermsCount > 0
                                ? `${directTermsCount} término${directTermsCount !== 1 ? 's' : ''}`
                                : '0 subcampos'}
                          </span>
                        </div>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </div>
      </div>
    </FieldLayout>
  );
};
