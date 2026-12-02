import { useCallback, useEffect, useRef, useState } from 'react';

export type LazyImageStatus = 'idle' | 'loading' | 'loaded' | 'error';

/**
 * Hook para lazy loading de imágenes usando Intersection Observer,
 * ligando el estado `loaded`/`error` a eventos reales de carga (`onLoad`/`onError`)
 * y soportando modo `eager` inmediato para candidatos LCP (`priority={true}`).
 */
export const useLazyImage = (src: string, placeholder?: string, eager = false) => {
  const [shouldLoad, setShouldLoad] = useState(Boolean(eager));
  const [status, setStatus] = useState<LazyImageStatus>(() => (eager && src ? 'loading' : 'idle'));
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!src) {
      setStatus('idle');
      return;
    }

    if (eager) {
      setShouldLoad(true);
      setStatus('loading');
      return;
    }

    setStatus(shouldLoad ? 'loading' : 'idle');
  }, [src, eager, shouldLoad]);

  useEffect(() => {
    if (eager || shouldLoad) {
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      setStatus(src ? 'loading' : 'idle');
      return;
    }

    const imgElement = imgRef.current;
    if (!imgElement) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShouldLoad(true);
            setStatus(src ? 'loading' : 'idle');
            observer.unobserve(entry.target);
            break;
          }
        }
      },
      {
        rootMargin: '100px',
      },
    );

    observer.observe(imgElement);

    return () => {
      observer.unobserve(imgElement);
      observer.disconnect();
    };
  }, [src, eager, shouldLoad]);

  const imageSrc = shouldLoad ? src : placeholder || '';

  useEffect(() => {
    const imgElement = imgRef.current;
    if (shouldLoad && imageSrc && imgElement?.complete && imgElement.naturalWidth > 0) {
      setStatus('loaded');
    }
  }, [shouldLoad, imageSrc]);

  const handleLoad = useCallback(() => {
    setStatus('loaded');
  }, []);

  const handleError = useCallback(() => {
    setStatus('error');
  }, []);

  return {
    imageSrc,
    shouldLoad,
    status,
    isLoaded: status === 'loaded',
    isError: status === 'error',
    imgRef,
    handleLoad,
    handleError,
  };
};
