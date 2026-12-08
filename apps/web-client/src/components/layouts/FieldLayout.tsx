/**
 * @module FieldLayout
 * @description Wrapper de páginas de campos semánticos. Cuando se ejecuta bajo
 *              PublicLayout delega cabecera, foco, deep-linking y buscador global
 *              al shell persistente; en renderizado standalone provee el contenedor completo.
 */

import { useDeepLinkAnchor } from '@hooks/useDeepLinkAnchor';
import { useRouteFocus } from '@hooks/useRouteFocus';
import { cn } from '@utils/cn';
import { useEffect } from 'react';
import { DraggableSearchTrigger } from '@/components/features/semantic-fields/DraggableSearchTrigger';
import { GlobalSearchModal } from '@/components/features/semantic-fields/GlobalSearchModal';
import { usePublicShell } from '@/contexts/PublicShellContext';
import { PublicHeader } from './PublicHeader';

interface FieldLayoutProps {
  /** Page title used for live region announcement */
  pageTitle: string;
  /** Child components to render in the main content area */
  children: React.ReactNode;
}

const StandaloneFieldLayout = ({ pageTitle, children }: FieldLayoutProps) => {
  useRouteFocus(pageTitle);
  useDeepLinkAnchor();

  return (
    <div className="misak-public-scope min-h-dvh bg-background text-white flex flex-col">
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

      <output aria-live="polite" aria-atomic="true" className="sr-only">
        {pageTitle} — Wamtɵrmarɵpik – Diccionario
      </output>

      <PublicHeader mainTargetId="main-content" variant="sticky" />

      <main id="main-content" className="flex-1 bg-background text-white">
        {children}
      </main>

      <DraggableSearchTrigger />
      <GlobalSearchModal />
    </div>
  );
};

export const FieldLayout = ({ pageTitle, children }: FieldLayoutProps) => {
  const { hasPublicShell, setPageTitle } = usePublicShell();

  useEffect(() => {
    if (hasPublicShell) {
      setPageTitle(pageTitle);
    }
  }, [hasPublicShell, pageTitle, setPageTitle]);

  if (hasPublicShell) {
    return <>{children}</>;
  }

  return <StandaloneFieldLayout pageTitle={pageTitle}>{children}</StandaloneFieldLayout>;
};
