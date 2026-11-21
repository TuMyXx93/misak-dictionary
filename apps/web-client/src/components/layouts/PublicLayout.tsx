/**
 * @module PublicLayout
 * @description Shell persistente del portal público (Home + Campos semánticos).
 * Monta una sola vez PublicHeader, live region fuera de <main>, indicador de carga
 * de ruta, foco accesible (useRouteFocus), deep linking (useDeepLinkAnchor) y buscador global.
 */

import { useDeepLinkAnchor } from '@hooks/useDeepLinkAnchor';
import { useRouteFocus } from '@hooks/useRouteFocus';
import { cn } from '@utils/cn';
import { useCallback, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigation } from 'react-router-dom';
import { DraggableSearchTrigger } from '@/components/features/semantic-fields/DraggableSearchTrigger';
import { GlobalSearchModal } from '@/components/features/semantic-fields/GlobalSearchModal';
import { PublicShellProvider } from '@/contexts/PublicShellContext';
import { useHomeNavigation } from '@/hooks/useHomeNavigation';
import { PublicHeader } from './PublicHeader';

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

  useRouteFocus(pageTitle);
  useDeepLinkAnchor();

  const isHomeRoute = location.pathname === '/';
  const isRouteLoading = navigation.state === 'loading';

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
          {pageTitle} — Misak Dictionary
        </output>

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
