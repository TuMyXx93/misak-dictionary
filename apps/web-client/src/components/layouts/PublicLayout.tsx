/**
 * @module PublicLayout
 * @description Shell persistente del portal público (Home + Campos semánticos).
 * Monta una sola vez PublicHeader, live region fuera de <main>, indicador de carga
 * de ruta, foco accesible (useRouteFocus), deep linking (useDeepLinkAnchor) y buscador global.
 */

import { useDeepLinkAnchor } from '@hooks/useDeepLinkAnchor';
import { useRouteFocus } from '@hooks/useRouteFocus';
import { cn } from '@utils/cn';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigation } from 'react-router-dom';
import { DraggableSearchTrigger } from '@/components/features/semantic-fields/DraggableSearchTrigger';
import { GlobalSearchModal } from '@/components/features/semantic-fields/GlobalSearchModal';
import { PublicShellProvider } from '@/contexts/PublicShellContext';
import { usePublicStatus } from '@/hooks/useDictionary';
import { useHomeNavigation } from '@/hooks/useHomeNavigation';
import { PublicHeader } from './PublicHeader';
import { PublicRestrictedScreen } from './PublicRestrictedScreen';

interface HomeHeaderProps {
  mainTargetId?: string;
}

/**
 * HomeHeader aísla el estado de scroll-spy de useHomeNavigation para no re-renderizar
 * las secciones de la portada al cambiar la sección activa.
 */
export const HomeHeader = ({ mainTargetId = 'main-content' }: HomeHeaderProps) => {
  const { activeSection, isHeaderVisible, scrollToSection } = useHomeNavigation();

  return (
    <PublicHeader
      mainTargetId={mainTargetId}
      variant="overlay"
      isVisible={isHeaderVisible}
      activeSection={activeSection}
      onNavigateSection={scrollToSection}
    />
  );
};

export const PublicLayout = () => {
  const location = useLocation();
  const navigation = useNavigation();
  const [pageTitle, setPageTitleState] = useState('Wamtɵrmarɵpik');
  const statusQuery = usePublicStatus();

  const setPageTitle = useCallback((title: string) => {
    setPageTitleState(title);
  }, []);

  const contextValue = useMemo(
    () => ({
      hasPublicShell: true,
      setPageTitle,
    }),
    [setPageTitle],
  );

  const isRestrictedMode = statusQuery.data?.publicAccessEnabled === false;
  const isPreviewAllowed = Boolean(statusQuery.data?.previewAllowed);
  const isPreviewActive = isRestrictedMode && isPreviewAllowed;
  const isBlockedForPublic = isRestrictedMode && !isPreviewAllowed;

  useEffect(() => {
    if (!isPreviewActive) return;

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
  }, [isPreviewActive]);

  useRouteFocus(pageTitle);
  useDeepLinkAnchor();

  const isHomeRoute = location.pathname === '/';
  const isRouteLoading = navigation.state === 'loading';

  if (statusQuery.isPending) {
    return (
      <div
        aria-busy="true"
        className="misak-public-scope min-h-dvh bg-background text-white flex flex-col"
      />
    );
  }

  if (isBlockedForPublic) {
    return <PublicRestrictedScreen message={statusQuery.data?.message} />;
  }

  const liveAnnouncement =
    pageTitle === 'Wamtɵrmarɵpik'
      ? 'Wamtɵrmarɵpik – Diccionario'
      : `${pageTitle} — Wamtɵrmarɵpik – Diccionario`;

  return (
    <PublicShellProvider value={contextValue}>
      <div className="misak-public-scope min-h-dvh bg-background text-white flex flex-col">
        {/* Skip link para navegación por teclado */}
        <a
          href="#main-content"
          className={cn(
            'sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50',
            'focus:px-4 focus:py-2 focus:rounded-xl focus:bg-primary focus:text-white',
            'focus:font-semibold focus:shadow-lg',
          )}
        >
          Saltar a contenido principal
        </a>

        {/* Live region fuera de <main> para no quedar bloqueada por inert del cajón móvil */}
        <output aria-live="polite" aria-atomic="true" className="sr-only">
          {liveAnnouncement}
        </output>

        {isPreviewActive && (
          <aside
            aria-label="Aviso de vista previa editorial"
            className="relative z-50 border-b border-amber-400/50 bg-amber-950/95 text-amber-100 px-4 py-2 text-xs sm:text-sm"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#E52D6D] shrink-0" aria-hidden="true" />
                <span>
                  Acceso público restringido — Vista previa activa para el equipo editorial
                </span>
              </p>
              <Link
                to="/admin"
                className="inline-flex items-center justify-center min-h-[44px] px-3 py-1.5 rounded-lg bg-[#0055AA] hover:bg-[#004488] text-white font-semibold text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Volver al panel /admin
              </Link>
            </div>
          </aside>
        )}

        {isRouteLoading && (
          <div
            aria-hidden="true"
            className="fixed top-0 inset-x-0 z-50 h-[3px] bg-gradient-to-r from-[#E52D6D] via-[#0055AA] to-[#E52D6D] animate-pulse pointer-events-none"
          />
        )}

        {isHomeRoute ? (
          <HomeHeader mainTargetId="main-content" />
        ) : (
          <PublicHeader mainTargetId="main-content" variant="sticky" />
        )}

        <main id="main-content" className="flex-1 bg-background text-white">
          <Outlet />
        </main>

        <DraggableSearchTrigger />
        <GlobalSearchModal />
      </div>
    </PublicShellProvider>
  );
};
