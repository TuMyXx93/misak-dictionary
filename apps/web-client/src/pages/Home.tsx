import { useEffect } from 'react';
import { MainLayout } from '@/components/layouts/MainLayout';
import { HomeHeader } from '@/components/layouts/PublicLayout';
import { CreditsSection } from '@/components/sections/CreditsSection';
import { GallerySection } from '@/components/sections/GallerySection';
import { HeroSection } from '@/components/sections/HeroSection';
import { InfoSection } from '@/components/sections/InfoSection';
import { VideoSection } from '@/components/sections/VideoSection';
import { usePublicShell } from '@/contexts/PublicShellContext';

/**
 * Home - Página principal del Diccionario Misak (Spec 015 — Opción 2)
 *
 * Capítulos narrativos sobre scroll de documento raíz con integración orgánica de los
 * 4 colores oficiales de la identidad Misak (#E52D6D, #0055AA, #FFFFFF, #000000):
 * 1. HeroSection (#inicio) - Portada territorial, título y campos semánticos
 * 2. VideoSection (#recorrido) - Memoria audiovisual y recorrido del territorio
 * 3. InfoSection (#territorio-metafora) - El Territorio como Metáfora
 * 4. GallerySection (#simbolos) - Símbolos oficiales (Bandera, Escudo y Equipo Lingüístico)
 * 5. CreditsSection (#creditos) - Autoridades del Cabildo de Guambia y contacto
 */
export const Home = () => {
  const { hasPublicShell, setPageTitle } = usePublicShell();

  useEffect(() => {
    if (hasPublicShell) {
      setPageTitle('Wamtɵrmarɵpik');
    }
  }, [hasPublicShell, setPageTitle]);

  return (
    <MainLayout>
      {!hasPublicShell && <HomeHeader mainTargetId="home-sections" />}
      <div id="home-sections">
        <HeroSection />
        <VideoSection />
        <InfoSection />
        <GallerySection />
        <CreditsSection />
      </div>
    </MainLayout>
  );
};
