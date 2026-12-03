import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export type HomeSectionId = 'inicio' | 'recorrido' | 'simbolos' | 'creditos';

const HOME_SECTION_IDS: readonly HomeSectionId[] = ['inicio', 'recorrido', 'simbolos', 'creditos'];

const OBSERVED_SECTIONS: ReadonlyArray<{ domId: string; navId: HomeSectionId }> = [
  { domId: 'inicio', navId: 'inicio' },
  { domId: 'recorrido', navId: 'recorrido' },
  { domId: 'territorio-metafora', navId: 'recorrido' },
  { domId: 'simbolos', navId: 'simbolos' },
  { domId: 'creditos', navId: 'creditos' },
];

const SCROLL_INTERRUPT_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

const PROGRAMMATIC_SCROLL_TIMEOUT_MS = 800;

const parseHomeHash = (hash: string): HomeSectionId | null => {
  const raw = hash.replace('#', '');
  if (raw === 'territorio-metafora') {
    return 'recorrido';
  }
  return HOME_SECTION_IDS.includes(raw as HomeSectionId) ? (raw as HomeSectionId) : null;
};

const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

interface UseHomeNavigationOptions {
  /** Umbral de intersección de visibilidad del Hero (por defecto 0.25) */
  threshold?: number;
}

export interface UseHomeNavigationReturn {
  /** ID de la sección actualmente visible en el viewport */
  activeSection: HomeSectionId;
  /** Indica si el header debe mostrarse (oculto en el Hero/inicio, visible en las demás secciones) */
  isHeaderVisible: boolean;
  /** Función para desplazarse suavemente a una sección específica */
  scrollToSection: (sectionId: HomeSectionId) => void;
}

export function useHomeNavigation(options: UseHomeNavigationOptions = {}): UseHomeNavigationReturn {
  const { threshold = 0.25 } = options;
  const location = useLocation();
  const navigate = useNavigate();

  const initialSection = parseHomeHash(location.hash) ?? 'inicio';
  const hasNonHeroInitialHash = initialSection !== 'inicio';

  const [activeSection, setActiveSection] = useState<HomeSectionId>(initialSection);
  const [isHeaderVisible, setIsHeaderVisible] = useState<boolean>(hasNonHeroInitialHash);

  const heroVisibleRef = useRef<boolean>(!hasNonHeroInitialHash);
  const atBottomRef = useRef<boolean>(false);
  const hasHeroElementRef = useRef<boolean>(false);
  const intersectingBandRef = useRef<Map<string, boolean>>(new Map());
  const lockedTargetRef = useRef<HomeSectionId | null>(null);
  const lockCleanupRef = useRef<(() => void) | null>(null);
  const lastNavigatedHashRef = useRef<string | null>(null);

  const recomputeFromObservers = useCallback(() => {
    if (lockedTargetRef.current !== null) {
      return;
    }

    if (hasHeroElementRef.current && heroVisibleRef.current) {
      setActiveSection('inicio');
      setIsHeaderVisible(false);
      return;
    }

    if (atBottomRef.current) {
      setActiveSection('creditos');
      setIsHeaderVisible(true);
      return;
    }

    let resolvedSection: HomeSectionId | null = null;
    for (const { domId, navId } of OBSERVED_SECTIONS) {
      if (navId === 'inicio') continue;
      if (intersectingBandRef.current.get(domId)) {
        resolvedSection = navId;
      }
    }

    if (resolvedSection) {
      setActiveSection(resolvedSection);
      setIsHeaderVisible(true);
    } else if (!hasHeroElementRef.current) {
      // Sin Hero en DOM (p. ej. test aislado), conservar estado previo hasta detectar intersección
      return;
    } else {
      setActiveSection((prev) => (prev === 'inicio' ? 'recorrido' : prev));
      setIsHeaderVisible(true);
    }
  }, []);

  const releaseScrollLock = useCallback(() => {
    if (lockCleanupRef.current) {
      lockCleanupRef.current();
      lockCleanupRef.current = null;
    }
    lockedTargetRef.current = null;
  }, []);

  const engageScrollLock = useCallback(
    (sectionId: HomeSectionId, targetUrl: string, syncUrlOnFinish: boolean) => {
      releaseScrollLock();
      lockedTargetRef.current = sectionId;

      if (prefersReducedMotion()) {
        lockedTargetRef.current = null;
        if (syncUrlOnFinish) {
          lastNavigatedHashRef.current = sectionId === 'inicio' ? '' : `#${sectionId}`;
          navigate(targetUrl, { replace: true, preventScrollReset: true });
        }
        return;
      }

      let finished = false;
      let fallbackTimer: number | null = null;

      const cleanupListeners = () => {
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        window.removeEventListener('scrollend', onScrollEnd);
        window.removeEventListener('wheel', onManualInterrupt);
        window.removeEventListener('touchstart', onManualInterrupt);
        window.removeEventListener('keydown', onManualKeyInterrupt);
      };

      const finish = (shouldSyncUrl: boolean) => {
        if (finished) return;
        finished = true;
        cleanupListeners();
        lockCleanupRef.current = null;
        lockedTargetRef.current = null;

        if (shouldSyncUrl && syncUrlOnFinish) {
          lastNavigatedHashRef.current = sectionId === 'inicio' ? '' : `#${sectionId}`;
          navigate(targetUrl, { replace: true, preventScrollReset: true });
        } else {
          recomputeFromObservers();
        }
      };

      const onScrollEnd = () => finish(true);
      const onManualInterrupt = () => finish(false);
      const onManualKeyInterrupt = (event: KeyboardEvent) => {
        if (SCROLL_INTERRUPT_KEYS.has(event.key)) {
          finish(false);
        }
      };

      window.addEventListener('scrollend', onScrollEnd, { once: true });
      window.addEventListener('wheel', onManualInterrupt, { passive: true });
      window.addEventListener('touchstart', onManualInterrupt, { passive: true });
      window.addEventListener('keydown', onManualKeyInterrupt, { passive: true });
      fallbackTimer = window.setTimeout(() => finish(true), PROGRAMMATIC_SCROLL_TIMEOUT_MS);

      lockCleanupRef.current = cleanupListeners;
    },
    [navigate, recomputeFromObservers, releaseScrollLock],
  );

  const scrollToSection = useCallback(
    (sectionId: HomeSectionId) => {
      const targetUrl = sectionId === 'inicio' ? '/' : `/#${sectionId}`;
      const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';

      setActiveSection(sectionId);
      setIsHeaderVisible(sectionId !== 'inicio');

      engageScrollLock(sectionId, targetUrl, true);

      if (sectionId === 'inicio') {
        if (typeof window.scrollTo === 'function') {
          window.scrollTo({ top: 0, behavior });
        }
        const heroEl = document.getElementById('inicio');
        if (heroEl && typeof heroEl.scrollIntoView === 'function') {
          heroEl.scrollIntoView({ behavior, block: 'start' });
        }
        return;
      }

      const el = document.getElementById(sectionId);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior, block: 'start' });
      }
    },
    [engageScrollLock],
  );

  // 1. Manejo del scroll inicial o al cambiar location.hash externamente
  useEffect(() => {
    if (lastNavigatedHashRef.current !== null && location.hash === lastNavigatedHashRef.current) {
      lastNavigatedHashRef.current = null;
      return;
    }
    lastNavigatedHashRef.current = null;

    const hashSection = parseHomeHash(location.hash);
    if (hashSection && hashSection !== 'inicio') {
      const domTargetId =
        location.hash.replace('#', '') === 'territorio-metafora'
          ? 'territorio-metafora'
          : hashSection;
      heroVisibleRef.current = false;
      setActiveSection(hashSection);
      setIsHeaderVisible(true);

      const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
      engageScrollLock(hashSection, `/#${hashSection}`, false);

      const timer = window.setTimeout(() => {
        const el = document.getElementById(domTargetId);
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior, block: 'start' });
        }
      }, 100);

      return () => {
        window.clearTimeout(timer);
      };
    }

    if (!location.hash) {
      heroVisibleRef.current = true;
      atBottomRef.current = false;
      setActiveSection('inicio');
      setIsHeaderVisible(false);
    }
  }, [location.hash, engageScrollLock]);

  // 2. Observadores desacoplados para Hero, franja central y sentinela inferior
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      return;
    }

    const heroEl = document.getElementById('inicio');
    hasHeroElementRef.current = Boolean(heroEl);

    let heroObserver: IntersectionObserver | null = null;
    if (heroEl) {
      heroObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            heroVisibleRef.current = entry.isIntersecting;
          }
          recomputeFromObservers();
        },
        { threshold },
      );
      heroObserver.observe(heroEl);
    }

    const bandObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id;
          intersectingBandRef.current.set(id, entry.isIntersecting);
          if (!hasHeroElementRef.current && entry.isIntersecting && id !== 'inicio') {
            heroVisibleRef.current = false;
          }
        }
        recomputeFromObservers();
      },
      {
        rootMargin: '-38% 0px -54% 0px',
        threshold: 0,
      },
    );

    for (const { domId } of OBSERVED_SECTIONS) {
      if (domId === 'inicio') continue;
      const el = document.getElementById(domId);
      if (el) {
        bandObserver.observe(el);
      }
    }

    const sentinelEl = document.getElementById('home-end-sentinel');
    let sentinelObserver: IntersectionObserver | null = null;
    if (sentinelEl) {
      sentinelObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            atBottomRef.current = entry.isIntersecting;
          }
          recomputeFromObservers();
        },
        {
          rootMargin: '0px 0px 8px 0px',
          threshold: 0,
        },
      );
      sentinelObserver.observe(sentinelEl);
    }

    return () => {
      heroObserver?.disconnect();
      bandObserver.disconnect();
      sentinelObserver?.disconnect();
      releaseScrollLock();
    };
  }, [threshold, recomputeFromObservers, releaseScrollLock]);

  return {
    activeSection,
    isHeaderVisible,
    scrollToSection,
  };
}
