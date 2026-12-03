import { useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';

interface UseRotatingTextOptions {
  texts: string[];
  intervalMs?: number;
  fadeDurationMs?: number;
  paused?: boolean;
  reducedMotionIndex?: number;
}

interface UseRotatingTextReturn {
  displayText: string;
  isVisible: boolean;
}

export const useRotatingText = (options: UseRotatingTextOptions): UseRotatingTextReturn => {
  const {
    texts,
    intervalMs = 4000,
    fadeDurationMs = 400,
    paused = false,
    reducedMotionIndex = 0,
  } = options;
  const prefersReducedMotion = useReducedMotion() ?? false;

  const resolvedReducedIndex =
    reducedMotionIndex >= 0 && reducedMotionIndex < texts.length ? reducedMotionIndex : 0;

  const [index, setIndex] = useState(() => (prefersReducedMotion ? resolvedReducedIndex : 0));
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (prefersReducedMotion || texts.length <= 1) {
      setIndex(resolvedReducedIndex);
      setIsVisible(true);
      return;
    }

    if (paused) {
      setIsVisible(true);
      return;
    }

    setIsVisible(true);
    let swapTimeout: ReturnType<typeof setTimeout> | null = null;

    const interval = setInterval(() => {
      setIsVisible(false);
      if (swapTimeout !== null) {
        clearTimeout(swapTimeout);
      }
      swapTimeout = setTimeout(() => {
        setIndex((prev) => (prev + 1) % texts.length);
        setIsVisible(true);
        swapTimeout = null;
      }, fadeDurationMs);
    }, intervalMs);

    return () => {
      clearInterval(interval);
      if (swapTimeout !== null) {
        clearTimeout(swapTimeout);
      }
    };
  }, [
    prefersReducedMotion,
    paused,
    intervalMs,
    fadeDurationMs,
    texts.length,
    resolvedReducedIndex,
  ]);

  const effectiveIndex = prefersReducedMotion ? resolvedReducedIndex : index;

  return {
    displayText: texts[effectiveIndex] ?? texts[0] ?? '',
    isVisible,
  };
};
