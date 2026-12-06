/**
 * PublicRestrictedScreen
 * Pantalla institucional sobria, respetuosa y WCAG 2.2 AA mostrada cuando
 * PUBLIC_ACCESS_ENABLED === false y el visitante no cuenta con sesión editorial activa.
 * Mantiene accesible `/admin/login` e inyecta `<meta name="robots" content="noindex, nofollow">`.
 */

import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MisakBandStripe, MisakBrandEmblem } from '@/components/ui/MisakBandStripe';
import { MisakWordmark } from '@/components/ui/MisakWordmark';

export interface PublicRestrictedScreenProps {
  message?: string;
}

const DEFAULT_RESTRICTED_MESSAGE =
  'El diccionario se encuentra temporalmente en etapa de revisión y actualización por parte del equipo lingüístico. Estará disponible próximamente para toda la comunidad.';

export const PublicRestrictedScreen = ({ message }: PublicRestrictedScreenProps) => {
  useEffect(() => {
    let metaRobots = document.querySelector('meta[name="robots"]');
    let created = false;

    if (!metaRobots) {
      metaRobots = document.createElement('meta');
      metaRobots.setAttribute('name', 'robots');
      document.head.appendChild(metaRobots);
      created = true;
    }

    const previousContent = metaRobots.getAttribute('content');
    metaRobots.setAttribute('content', 'noindex, nofollow');

    return () => {
      if (created) {
        metaRobots?.remove();
      } else if (previousContent) {
        metaRobots?.setAttribute('content', previousContent);
      } else {
        metaRobots?.removeAttribute('content');
      }
    };
  }, []);

  const resolvedMessage = message?.trim() || DEFAULT_RESTRICTED_MESSAGE;

  return (
    <div className="misak-public-scope relative min-h-dvh bg-[#000000] text-white flex flex-col overflow-hidden">
      <MisakBandStripe className="h-1.5" />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 -left-24 w-96 h-96 rounded-full bg-[#0055AA]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-36 -right-24 w-96 h-96 rounded-full bg-[#E52D6D]/15 blur-3xl"
      />

      <header className="relative z-10 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-xs text-text-muted font-medium">
          <span className="w-2 h-2 rounded-full bg-[#E52D6D]" aria-hidden="true" />
          <span>Wamtɵrmarɵpik · Resguardo de Guambia</span>
        </span>

        <Link
          to="/admin/login"
          className="inline-flex items-center justify-center min-h-[48px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#0055AA] hover:bg-[#004488] border border-[#0055AA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          Acceso para el equipo editorial
        </Link>
      </header>

      <main
        id="main-content"
        className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-10 sm:px-6"
      >
        <section
          aria-labelledby="restricted-screen-title"
          className="w-full max-w-2xl rounded-2xl border border-[#0055AA]/45 bg-[#07090d]/95 shadow-2xl overflow-hidden text-center"
        >
          <MisakBandStripe className="h-1" />

          <div className="p-6 sm:p-10 space-y-6">
            <div className="flex flex-col items-center gap-3">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/15 shadow-lg">
                <MisakBrandEmblem
                  emblem="escudo"
                  alt="Escudo oficial del Resguardo Indígena de Guambia"
                  size={68}
                  priority
                />
              </div>
              <MisakWordmark variant="login" />
            </div>

            <div className="space-y-3">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-[#0055AA]/25 text-secondary-light border border-[#0055AA]/50">
                Revisión lingüística en curso
              </span>
              <h1
                id="restricted-screen-title"
                tabIndex={-1}
                className="text-2xl sm:text-3xl font-display font-bold text-white leading-tight focus:outline-none"
              >
                Diccionario en revisión y actualización
              </h1>
              <p className="text-sm sm:text-base text-text-muted leading-relaxed max-w-xl mx-auto">
                {resolvedMessage}
              </p>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/admin/login"
                className="inline-flex items-center justify-center min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07090d]"
              >
                Ingresar como equipo lingüístico
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 py-4 px-4 text-center text-xs text-text-disabled">
        <span>
          Propiedad Intelectual Colectiva del Pueblo Misak · Cabildo indígena del resguardo de
          Guambia
        </span>
      </footer>
    </div>
  );
};
