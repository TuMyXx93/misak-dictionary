/**
 * AdminPortadaPage — Spec 017 (T-022)
 * Consola curatorial de Portada (`/admin/portada`) con 3 pestañas accesibles WAI-ARIA:
 * 1. Diapositivas Hero + Vista Previa en vivo
 * 2. Configuración del Carrusel (`HOME_HERO_CONFIG`)
 * 3. Slots de Portada (`home_slots`)
 */

import { type KeyboardEvent, useRef, useState } from 'react';
import { HeroConfigForm } from '@/components/admin/portada/HeroConfigForm';
import { HeroSlidesManager } from '@/components/admin/portada/HeroSlidesManager';
import { HomeSlotsManager } from '@/components/admin/portada/HomeSlotsManager';
import { AdminPageHeader } from '@/components/admin/ui';
import { useAdminHomeHeroConfig } from '@/hooks/useAdmin';
import { userHasPermission } from '@/shared/adminRoutes';
import { PERMISSIONS } from '@/shared/permissions';
import { useAuthStore } from '@/stores/authStore';
import type { HomeHeroConfig } from '@/types/semanticField';

type PortadaTabId = 'slides' | 'config' | 'slots';

const FALLBACK_HERO_CONFIG: HomeHeroConfig = {
  autoRotateEnabled: true,
  intervalSeconds: 8,
  transitionDurationMs: 700,
  transitionStyle: 'crossfade',
  pauseOnHoverOrFocus: true,
  showIndicators: true,
  showCreditsChip: false,
};

export function AdminPortadaPage() {
  const user = useAuthStore((state) => state.user);

  const canEditSlides = userHasPermission(user, PERMISSIONS.MEDIOS_ESCRIBIR);
  const canRatifySlides = userHasPermission(user, PERMISSIONS.TAXONOMIA_RATIFICAR);
  const canManageSettings = userHasPermission(user, PERMISSIONS.AJUSTES_GESTIONAR);

  const visibleTabs: ReadonlyArray<{ id: PortadaTabId; label: string }> = [
    { id: 'slides', label: 'Imágenes de portada' },
    ...(canManageSettings ? [{ id: 'config' as const, label: 'Presentación y ritmo' }] : []),
    { id: 'slots', label: 'Campos destacados' },
  ];

  const defaultTab: PortadaTabId =
    !canEditSlides && !canRatifySlides && canManageSettings ? 'config' : 'slides';

  const [activeTab, setActiveTab] = useState<PortadaTabId>(defaultTab);
  const tabRefs = useRef<Partial<Record<PortadaTabId, HTMLButtonElement | null>>>({});

  const safeActiveTab: PortadaTabId = visibleTabs.some((t) => t.id === activeTab)
    ? activeTab
    : (visibleTabs[0]?.id ?? 'slides');

  const { data: heroConfigData } = useAdminHomeHeroConfig(canManageSettings);
  const previewConfig = heroConfigData?.config ?? FALLBACK_HERO_CONFIG;

  const headerDescription = (() => {
    if (canManageSettings && canEditSlides) {
      return 'Gestiona las fotografías principales de la portada, su ritmo de presentación y los 7 campos destacados del mapa cultural.';
    }
    if (canManageSettings) {
      return 'Administra el ritmo de presentación y los 7 campos destacados de la portada pública, y consulta las fotografías vigentes.';
    }
    if (canEditSlides) {
      return 'Gestiona las fotografías principales de la portada pública y consulta los 7 campos destacados vigentes.';
    }
    if (canRatifySlides) {
      return 'Revisa y ratifica las fotografías principales pendientes de publicación y consulta los 7 campos destacados de la portada.';
    }
    return 'Consulta las fotografías principales y los 7 campos destacados de la portada pública.';
  })();

  const focusTabAt = (index: number) => {
    const nextTab = visibleTabs[index];
    if (!nextTab) return;
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusTabAt((currentIndex + 1) % visibleTabs.length);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusTabAt((currentIndex - 1 + visibleTabs.length) % visibleTabs.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTabAt(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTabAt(visibleTabs.length - 1);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Portada pública" description={headerDescription} />

      <div
        role="tablist"
        aria-label="Secciones de gestión de portada"
        className="flex flex-wrap gap-2 border-b border-[var(--admin-border)] pb-3"
      >
        {visibleTabs.map((tab, index) => {
          const isSelected = safeActiveTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`portada-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`portada-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`min-h-12 px-4 rounded-xl text-sm font-medium border transition-colors ${
                isSelected
                  ? 'border-[var(--admin-accent)] bg-[var(--admin-accent-soft)] text-[var(--admin-text)]'
                  : 'border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-text-secondary)] hover:text-[var(--admin-text)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        id={`portada-panel-${safeActiveTab}`}
        role="tabpanel"
        aria-labelledby={`portada-tab-${safeActiveTab}`}
      >
        {safeActiveTab === 'slides' && (
          <HeroSlidesManager
            canEdit={canEditSlides}
            canRatify={canRatifySlides}
            config={previewConfig}
          />
        )}
        {safeActiveTab === 'config' && canManageSettings && (
          <HeroConfigForm canManageSettings={canManageSettings} />
        )}
        {safeActiveTab === 'slots' && <HomeSlotsManager canManageSettings={canManageSettings} />}
      </div>
    </div>
  );
}
