import type { ReactNode } from 'react';
import { DraggableSearchTrigger } from '@/components/features/semantic-fields/DraggableSearchTrigger';
import { GlobalSearchModal } from '@/components/features/semantic-fields/GlobalSearchModal';
import { usePublicShell } from '@/contexts/PublicShellContext';

/**
 * MainLayout - Layout público sobre el flujo de documento raíz (Opción 2, Spec 015)
 *
 * Delega al shell persistente cuando se monta dentro de PublicLayout y provee
 * contenedor standalone sin scroll-snap ni scroller anidado para 404 o pruebas aisladas.
 */

interface MainLayoutProps {
  children: ReactNode;
}

export const MainLayout = ({ children }: MainLayoutProps) => {
  const { hasPublicShell } = usePublicShell();

  if (hasPublicShell) {
    return <>{children}</>;
  }

  return (
    <div id="home-scroll-container" className="misak-public-scope min-h-dvh bg-black text-white">
      {children}
      <DraggableSearchTrigger />
      <GlobalSearchModal />
    </div>
  );
};
