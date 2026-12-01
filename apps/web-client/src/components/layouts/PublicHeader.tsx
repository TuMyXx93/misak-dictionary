/**
 * PublicHeader & MobileNavDrawer
 *
 * Navegación pública mobile-first (320px -> desktop) del Diccionario Misak.
 * - Incluye la cinta oficial de 4 franjas (#E52D6D, #0055AA, #FFFFFF, #000000) y el Escudo Misak.
 * - Header condicional inteligente: oculto con `inert` en el Hero de la Home, visible en scroll y en /campos/*.
 * - Píldora activa compartida (layoutId) animada en GPU sin saltos de ancho ni CLS horizontal.
 * - Drawer móvil con altura 100svh, bloqueo inert del contenido de fondo, Escape, light-dismiss y tap targets >= 48px.
 */

import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import { MisakBandStripe, MisakBrandEmblem } from '@/components/ui/MisakBandStripe';
import { MisakWordmark } from '@/components/ui/MisakWordmark';
import type { HomeSectionId } from '@/hooks/useHomeNavigation';
import { cn } from '@/utils/cn';

export interface PublicHeaderProps {
  /** ID del elemento contenedor principal para aplicar atributo inert al abrir el menú móvil */
  mainTargetId?: string;
  /** En el Home la barra puede flotar fija sobre el contenido */
  variant?: 'overlay' | 'sticky';
  /** Si es false, oculta suavemente el header hacia arriba con inert */
  isVisible?: boolean;
  /** Sección activa actualmente (p. ej. 'inicio', 'recorrido', 'simbolos', 'creditos') */
  activeSection?: string;
  /** Callback coordinado con useHomeNavigation para scroll programático y sincronización de URL */
  onNavigateSection?: (sectionId: HomeSectionId) => void;
}

const PRIMARY_CAMPOS_NAV = {
  label: 'Campos semánticos',
  shortLabel: 'Campos',
  to: '/campos',
  sectionId: 'campos',
} as const;

const PUBLIC_NAV_LINKS = [
  { label: 'Inicio', to: '/', sectionId: 'inicio' },
  PRIMARY_CAMPOS_NAV,
  { label: 'Recorrido', to: '/#recorrido', sectionId: 'recorrido' },
  { label: 'Símbolos', to: '/#simbolos', sectionId: 'simbolos' },
  { label: 'Créditos', to: '/#creditos', sectionId: 'creditos' },
] as const;

export const PublicHeader = ({
  mainTargetId = 'main-content',
  variant = 'sticky',
  isVisible = true,
  activeSection,
  onNavigateSection,
}: PublicHeaderProps) => {
  const inRouter = useInRouterContext();
  if (!inRouter) return null;

  return (
    <PublicHeaderInner
      mainTargetId={mainTargetId}
      variant={variant}
      isVisible={isVisible}
      activeSection={activeSection}
      onNavigateSection={onNavigateSection}
    />
  );
};

interface PublicHeaderInnerProps {
  mainTargetId: string;
  variant: 'overlay' | 'sticky';
  isVisible: boolean;
  activeSection?: string;
  onNavigateSection?: (sectionId: HomeSectionId) => void;
}

const PublicHeaderInner = ({
  mainTargetId,
  variant,
  isVisible,
  activeSection,
  onNavigateSection,
}: PublicHeaderInnerProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerId = useId();
  const navGroupId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const isHidden = !isVisible && !drawerOpen;

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  // Desenfocar cualquier control dentro del header al ocultarse para evitar foco fantasma (WCAG 2.4.11)
  useEffect(() => {
    if (!isHidden) return;
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLElement &&
      headerRef.current &&
      headerRef.current.contains(activeEl)
    ) {
      activeEl.blur();
    }
  }, [isHidden]);

  // Cerrar el drawer al cambiar de ruta o hash
  // biome-ignore lint/correctness/useExhaustiveDependencies: el efecto debe reaccionar al cambio de ruta/hash para cerrar el drawer móvil
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.hash]);

  // Aplicar inert al contenedor principal y manejar tecla Escape cuando el drawer móvil está abierto
  useEffect(() => {
    const mainEl = document.getElementById(mainTargetId);
    if (drawerOpen) {
      if (mainEl) {
        mainEl.inert = true;
      }
      sheetRef.current?.focus();
    } else if (mainEl) {
      mainEl.inert = false;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      if (mainEl) {
        mainEl.inert = false;
      }
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [drawerOpen, mainTargetId]);

  const isOverlay = variant === 'overlay';

  // Manejador suave de clics únicamente para secciones de ancla dentro de la misma página (Home)
  const handleLinkClick = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    setDrawerOpen(false);
    const isHomeAnchor = to === '/' || to.startsWith('/#');
    if (location.pathname === '/' && isHomeAnchor) {
      const targetId = (to.includes('#') ? to.split('#')[1] : 'inicio') as HomeSectionId;
      e.preventDefault();

      if (onNavigateSection) {
        onNavigateSection(targetId);
        return;
      }

      const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';
      if (targetId === 'inicio' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior });
      } else {
        const targetEl = document.getElementById(targetId);
        if (targetEl && typeof targetEl.scrollIntoView === 'function') {
          targetEl.scrollIntoView({ behavior, block: 'start' });
        }
      }
      navigate(to, { replace: true, preventScrollReset: true });
    }
  };

  // Resolución determinista de enlace activo
  const checkIsActive = (to: string, sectionId: string): boolean => {
    if (to === '/campos') {
      return location.pathname.startsWith('/campos');
    }
    if (location.pathname === '/') {
      const hashSection = location.hash.replace('#', '');
      const normalizedHash = hashSection === 'territorio-metafora' ? 'recorrido' : hashSection;
      const currentActive = activeSection || normalizedHash || 'inicio';
      return currentActive === sectionId;
    }
    return false;
  };

  return (
    <>
      <header
        ref={headerRef}
        inert={isHidden}
        className={cn(
          'w-full z-40 border-b border-[#0055AA]/35 backdrop-blur-md transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-opacity motion-reduce:duration-150',
          isOverlay ? 'fixed top-0 inset-x-0 bg-black/75' : 'sticky top-0 bg-black/88',
          isHidden && 'opacity-0 -translate-y-full motion-reduce:translate-y-0 pointer-events-none',
        )}
      >
        {/* Cinta superior en el orden canónico de la bandera Misak */}
        <MisakBandStripe className="h-[3px]" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Marca Wamtɵrmarɵpik + Escudo Misak */}
          <Link
            to="/"
            onClick={handleLinkClick('/')}
            className="inline-flex items-center gap-2.5 min-w-0 min-h-12 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D] rounded-xl px-1.5 py-1"
          >
            <MisakBrandEmblem
              emblem="escudo"
              alt="Escudo del Pueblo Misak"
              size={34}
              className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-md transition-transform group-hover:scale-105"
            />
            <div className="flex flex-col min-w-0 text-left">
              <MisakWordmark
                variant="header"
                className="truncate group-hover:text-[#E52D6D] transition-colors"
              />
              <span className="text-[10px] sm:text-[11px] text-secondary-light font-medium tracking-wider truncate">
                Namtrik · Castellano
              </span>
            </div>
          </Link>

          {/* Navegación Desktop con píldora compartida en GPU y métricas fijas (CLS = 0) */}
          <LayoutGroup id={navGroupId}>
            <nav
              aria-label="Navegación principal del diccionario"
              className="hidden md:flex items-center gap-1 lg:gap-2"
            >
              {PUBLIC_NAV_LINKS.map((item) => {
                const isActive = checkIsActive(item.to, item.sectionId);

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={handleLinkClick(item.to)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'relative px-3.5 py-2 rounded-xl text-xs lg:text-sm font-semibold border border-transparent min-h-12 inline-flex items-center transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D]',
                      isActive ? 'text-white' : 'text-text-muted hover:text-white hover:bg-white/8',
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="public-nav-active-pill"
                        data-active-pill="true"
                        aria-hidden="true"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }
                        }
                        className="absolute inset-0 rounded-xl bg-[#0055AA]/30 border border-[#0055AA]/70 shadow-xs pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </LayoutGroup>

          {/* Acciones Derecha (Móvil — Tap targets >= 48px) */}
          <div className="flex items-center gap-2">
            <Link
              to={PRIMARY_CAMPOS_NAV.to}
              onClick={handleLinkClick(PRIMARY_CAMPOS_NAV.to)}
              aria-current={
                checkIsActive(PRIMARY_CAMPOS_NAV.to, PRIMARY_CAMPOS_NAV.sectionId)
                  ? 'page'
                  : undefined
              }
              className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2 min-h-12 rounded-xl text-xs font-semibold bg-[#0055AA] text-white border border-[#0055AA] shadow-xs"
            >
              <span>{PRIMARY_CAMPOS_NAV.shortLabel}</span>
            </Link>

            {/* Botón Hamburguesa Móvil (48x48px mínimo) */}
            <button
              ref={triggerRef}
              type="button"
              aria-label={drawerOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
              onClick={() => setDrawerOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center w-12 h-12 min-w-12 min-h-12 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D]"
            >
              <svg
                aria-hidden="true"
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                {drawerOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer (100svh + light-dismiss + inert) */}
      {drawerOpen && (
        <div id={drawerId} className="fixed inset-0 z-50 md:hidden flex justify-end">
          {/* Backdrop */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Cerrar menú lateral"
            onClick={closeDrawer}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs cursor-default"
          />

          {/* Sheet con 100svh para evitar saltos por barra de direcciones móvil */}
          <nav
            ref={sheetRef}
            tabIndex={-1}
            aria-label="Menú móvil del diccionario"
            className="relative z-10 w-[min(20rem,84dvw)] h-svh bg-[#05070b] border-l border-[#0055AA]/45 text-white flex flex-col justify-between overflow-y-auto shadow-2xl outline-none"
          >
            <div>
              <MisakBandStripe className="h-1.5" />
              <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MisakBrandEmblem emblem="escudo" alt="Escudo Misak" size={36} />
                  <div className="min-w-0">
                    <MisakWordmark variant="drawer" className="truncate" />
                    <p className="text-[11px] text-secondary-light truncate">
                      Resguardo de Guambia
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Cerrar menú"
                  className="w-12 h-12 min-w-12 min-h-12 rounded-xl inline-flex items-center justify-center text-text-muted hover:text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D]"
                >
                  <svg
                    aria-hidden="true"
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <ul className="p-3 space-y-1.5">
                {PUBLIC_NAV_LINKS.map((item) => {
                  const isActive = checkIsActive(item.to, item.sectionId);

                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        onClick={handleLinkClick(item.to)}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          'flex items-center justify-between px-4 py-3 min-h-12 rounded-xl text-sm font-semibold border transition-colors',
                          isActive
                            ? 'bg-[#0055AA]/30 text-white border-[#0055AA]'
                            : 'text-text-muted border-transparent hover:text-white hover:bg-white/8',
                        )}
                      >
                        <span>{item.label}</span>
                        <span className="text-[#E52D6D]" aria-hidden="true">
                          →
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="p-4 border-t border-white/10 bg-black/50">
              <p className="text-[11px] text-center text-text-disabled">
                Propiedad Intelectual Colectiva del Pueblo Misak
              </p>
            </div>
          </nav>
        </div>
      )}
    </>
  );
};
