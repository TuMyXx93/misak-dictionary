/**
 * @module useRouteFocus
 * @description Hook that moves focus to the main heading (h1) when route changes.
 *              Supports async loading transitions via a bounded MutationObserver and
 *              skips when any location.hash (deep-link or home section anchor) is active.
 * @see PublicLayout
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const HEADING_WAIT_MS = 3000;

const shouldPreserveUserFocus = (h1: HTMLHeadingElement): boolean => {
  if (document.querySelector('dialog[open]')) {
    return true;
  }
  const active = document.activeElement;
  if (!active || active === document.body || active === document.documentElement || active === h1) {
    return false;
  }
  const mainEl = document.getElementById('main-content');
  if (
    mainEl?.contains(active) &&
    active.matches('input, textarea, select, [contenteditable="true"]')
  ) {
    return true;
  }
  return false;
};

/**
 * Moves focus to the h1 element when the route pathname changes,
 * unless a URL hash (#term-*, #subnivel-*, or section anchor) is active so that
 * viewport scroll anchoring is never overridden back to the page top.
 */
export const useRouteFocus = (pageTitle?: string): void => {
  const location = useLocation();
  const lastPathnameRef = useRef<string | null>(null);
  const focusedPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    const normalizedTitle = pageTitle?.trim();
    document.title =
      normalizedTitle && normalizedTitle !== 'Wamtɵrmarɵpik'
        ? `${normalizedTitle} — Wamtɵrmarɵpik – Diccionario`
        : 'Wamtɵrmarɵpik – Diccionario';
  }, [pageTitle]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: pageTitle re-evalúa el foco tras hidratación asíncrona de consultas
  useEffect(() => {
    if (lastPathnameRef.current !== location.pathname) {
      lastPathnameRef.current = location.pathname;
      focusedPathnameRef.current = null;
    }

    // Si hay cualquier hash en la URL (#term-*, #subnivel-* o anclas de sección), respetar el anclaje
    if (location.hash) {
      return;
    }

    if (focusedPathnameRef.current === location.pathname) {
      return;
    }

    const focusHeading = (h1: HTMLHeadingElement): boolean => {
      if (shouldPreserveUserFocus(h1)) {
        return false;
      }
      if (!h1.hasAttribute('tabindex')) {
        h1.setAttribute('tabindex', '-1');
      }
      h1.focus({ preventScroll: true });
      focusedPathnameRef.current = location.pathname;
      return true;
    };

    const findHeading = (): HTMLHeadingElement | null => {
      const scope = document.getElementById('main-content') ?? document;
      return scope.querySelector('h1');
    };

    const initialHeading = findHeading();
    if (initialHeading) {
      const timer = window.setTimeout(() => {
        const currentHeading = findHeading();
        if (currentHeading) {
          focusHeading(currentHeading);
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }

    if (typeof MutationObserver === 'undefined') {
      return;
    }

    let observer: MutationObserver | null = null;
    let maxWaitTimer: number | null = null;

    const cleanupObserver = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (maxWaitTimer !== null) {
        window.clearTimeout(maxWaitTimer);
        maxWaitTimer = null;
      }
    };

    const observeRoot = document.getElementById('main-content') ?? document.body;
    observer = new MutationObserver(() => {
      const heading = findHeading();
      if (heading) {
        focusHeading(heading);
        cleanupObserver();
      }
    });
    observer.observe(observeRoot, { childList: true, subtree: true });

    maxWaitTimer = window.setTimeout(cleanupObserver, HEADING_WAIT_MS);

    return () => {
      cleanupObserver();
    };
  }, [location.pathname, location.hash, pageTitle]);
};
