import { useReducedMotion } from 'framer-motion';
import { type RefObject, useCallback, useEffect, useState } from 'react';

export interface UseHeroRuntimeStateOptions {
  sectionRef: RefObject<HTMLElement | null>;
  slideCount: number;
  autoRotateEnabled?: boolean;
  pauseOnHoverOrFocus?: boolean;
}

export type HeroPauseReason = 'user' | 'reduced-motion' | 'save-data' | 'auto-disabled' | null;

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
  isPausedForControl: boolean;
  pauseReason: HeroPauseReason;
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
  const [saveDataResumed, setSaveDataResumed] = useState(false);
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
      { threshold: 0.05 },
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

  useEffect(() => {
    if (slideCount <= 1 || !pauseOnHoverOrFocus) {
      setIsHoverOrFocusPaused(false);
    }
  }, [slideCount, pauseOnHoverOrFocus]);

  const effectiveSaveDataPause = isSaveData && !saveDataResumed;

  const pauseReason: HeroPauseReason = prefersReducedMotion
    ? 'reduced-motion'
    : !autoRotateEnabled
      ? 'auto-disabled'
      : userPaused
        ? 'user'
        : effectiveSaveDataPause
          ? 'save-data'
          : null;

  const toggleUserPaused = useCallback(() => {
    if (prefersReducedMotion) return;
    if (effectiveSaveDataPause) {
      setSaveDataResumed(true);
      setUserPaused(false);
      return;
    }
    setUserPaused((prev) => !prev);
  }, [prefersReducedMotion, effectiveSaveDataPause]);

  const isViewportOrTabHidden = !isIntersecting || !isDocumentVisible;

  // userPaused solo pausa las imágenes del Hero; el titular rotativo continúa si no hay reduced-motion ni pestaña oculta.
  const isImageRotationPaused =
    slideCount <= 1 ||
    !autoRotateEnabled ||
    prefersReducedMotion ||
    isViewportOrTabHidden ||
    userPaused ||
    (pauseOnHoverOrFocus && isHoverOrFocusPaused) ||
    effectiveSaveDataPause;

  const isHeadingRotationPaused = prefersReducedMotion || isViewportOrTabHidden;
  const isPausedForControl = pauseReason !== null;

  const canPreloadNext =
    slideCount > 1 &&
    !prefersReducedMotion &&
    autoRotateEnabled &&
    !userPaused &&
    !isViewportOrTabHidden &&
    !effectiveSaveDataPause;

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
    isPausedForControl,
    pauseReason,
    canPreloadNext,
    toggleUserPaused,
    setUserPaused,
    setIsHoverOrFocusPaused,
  };
}
