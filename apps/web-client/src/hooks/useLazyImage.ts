import { useEffect, useRef, useState } from 'react';

/**
 * Hook para lazy loading de imágenes usando Intersection Observer,
 * con modo `eager` inmediato para candidatos LCP (`priority={true}`).
 *
 * @param src - URL de la imagen a cargar
 * @param placeholder - URL de placeholder opcional
 * @param eager - Omite IntersectionObserver y entrega la URL desde el primer render
 * @returns Estado de carga y ref para el elemento
 */
export const useLazyImage = (src: string, placeholder?: string, eager = false) => {
  const [imageSrc, setImageSrc] = useState(eager ? src : placeholder || '');
  const [isLoaded, setIsLoaded] = useState(eager);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (eager) {
      setImageSrc(src);
      setIsLoaded(true);
      return;
    }

    let observer: IntersectionObserver | undefined;
    const imgElement = imgRef.current;

    if (imgElement && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              // Cuando la imagen entra en el viewport, cargarla
              setImageSrc(src);
              setIsLoaded(true);
              observer?.unobserve(entry.target);
            }
          });
        },
        {
          // Empezar a cargar cuando esté a 100px del viewport
          rootMargin: '100px',
        },
      );

      observer.observe(imgElement);
    }

    return () => {
      if (observer && imgElement) {
        observer.unobserve(imgElement);
      }
      observer?.disconnect();
    };
  }, [src, eager]);

  return { imageSrc, isLoaded, imgRef };
};
