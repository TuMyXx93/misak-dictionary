import { useCallback, useEffect, useRef, useState } from 'react';

export type LazyImageStatus = 'idle' | 'loading' | 'loaded' | 'error';

/**
 * Hook simplificado de estado de carga de imágenes (Spec 020 R-007):
 * - Expone `src` inmediatamente para no ocultar el recurso al preload scanner del navegador.
 * - Delega el diferimiento en `loading="lazy"` nativo (excepto `eager = true`).
 * - Mantiene estado real `loading`/`loaded`/`error` ligado a `onLoad`/`onError`.
 */
export const useLazyImage = (src: string, placeholder?: string, _eager = false) => {
  const [status, setStatus] = useState<LazyImageStatus>(() => (src ? 'loading' : 'idle'));
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setStatus(src ? 'loading' : 'idle');
  }, [src]);

  const imageSrc = src || placeholder || '';
  const shouldLoad = Boolean(src);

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
