import { useReducedMotion } from 'framer-motion';
import { type RefObject, useCallback, useEffect, useState } from 'react';

export interface UseHeroRuntimeStateOptions {
  sectionRef: RefObject<HTMLElement | null>;
  slideCount: number;
  autoRotateEnabled?: boolean;
  pauseOnHoverOrFocus?: boolean;
}

export interface UseHeroRuntimeStateReturn {
  isIntersecting: boolean;
  isDocumentVisible: boolean;
  isViewportOrTabHidden: boolean;
  prefersReducedMotion: boolean;
  userPaused: boolean;
  isHoverOrFocusPaused: boolean;
  isSaveData: boolean;
  isImageRotationPaused: boolean;
  isHeadingRotationPaused: boolean;
  canPreloadNext: boolean;
  toggleUserPaused: () => void;
  setUserPaused: (paused: boolean) => void;
  setIsHoverOrFocusPaused: (paused: boolean) => void;
}

export function useHeroRuntimeState({
  sectionRef,
  slideCount,
  autoRotateEnabled = true,
  pauseOnHoverOrFocus = true,
}: UseHeroRuntimeStateOptions): UseHeroRuntimeStateReturn {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [isIntersecting, setIsIntersecting] = useState(true);
  const [isDocumentVisible, setIsDocumentVisible] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true,
  );
  const [userPaused, setUserPaused] = useState(false);
  const [isHoverOrFocusPaused, setIsHoverOrFocusPaused] = useState(false);

  const isSaveData =
    typeof navigator !== 'undefined' &&
    Boolean(
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
    );

  useEffect(() => {
    const element = sectionRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsIntersecting(entry.isIntersecting);
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [sectionRef]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setIsDocumentVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const toggleUserPaused = useCallback(() => {
    setUserPaused((prev) => !prev);
  }, []);

  const isViewportOrTabHidden = !isIntersecting || !isDocumentVisible;

  // userPaused solo pausa las imágenes del Hero; el titular rotativo continúa si no hay reduced-motion ni pestaña oculta.
  const isImageRotationPaused =
    slideCount <= 1 ||
    !autoRotateEnabled ||
    prefersReducedMotion ||
    isViewportOrTabHidden ||
    userPaused ||
    (pauseOnHoverOrFocus && isHoverOrFocusPaused) ||
    isSaveData;

  const isHeadingRotationPaused = prefersReducedMotion || isViewportOrTabHidden;

  const canPreloadNext =
    slideCount > 1 && !prefersReducedMotion && !userPaused && !isViewportOrTabHidden && !isSaveData;

  return {
    isIntersecting,
    isDocumentVisible,
    isViewportOrTabHidden,
    prefersReducedMotion,
    userPaused,
    isHoverOrFocusPaused,
    isSaveData,
    isImageRotationPaused,
    isHeadingRotationPaused,
    canPreloadNext,
    toggleUserPaused,
    setUserPaused,
    setIsHoverOrFocusPaused,
  };
}
