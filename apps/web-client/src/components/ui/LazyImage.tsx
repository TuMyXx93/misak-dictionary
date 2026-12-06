import type { CSSProperties, ReactNode } from 'react';
import { type LazyImageStatus, useLazyImage } from '@/hooks/useLazyImage';
import { cn } from '@/utils/cn';

/**
 * LazyImage - Componente canónico de imagen (Constitución C3.3 · Spec 020 R-007)
 *
 * Expone `src` y `srcSet` inmediatamente al preload scanner del navegador,
 * delega la carga diferida en `loading="lazy"` nativo (sin doble IntersectionObserver ni
 * `animate-pulse` continuo), soporta `priority` para LCP (`fetchPriority="high"`)
 * y mantiene `CLS = 0` + fallback determinista ligado a `onLoad`/`onError` reales.
 */

interface LazyImageProps {
  /** URL de la imagen a cargar */
  src: string;
  /** Texto alternativo para la imagen */
  alt: string;
  /** Clases CSS adicionales para el contenedor */
  className?: string;
  /** Clases CSS adicionales aplicadas directamente sobre el elemento <img> */
  imgClassName?: string;
  /** Modo de ajuste visual de la imagen ('cover' para tarjetas/portadas, 'contain' para visores completos sin recorte) */
  fit?: 'cover' | 'contain';
  /** Prioriza descarga LCP (fetchPriority="high", sin lazy loading ni skeleton) */
  priority?: boolean;
  /** Punto focal CSS object-position (ej. "50% 35%") */
  objectPosition?: string;
  /** Elemento alternativo cuando la carga falla tras onError */
  fallback?: ReactNode;
  /** Callback ejecutado cuando la imagen termina de cargar */
  onLoadComplete?: () => void;
  /** Callback ejecutado cuando la imagen falla al cargar */
  onErrorFallback?: () => void;
  /** Ancho intrínseco opcional para preservar aspect ratio previo a la carga */
  width?: number;
  /** Alto intrínseco opcional para preservar aspect ratio previo a la carga */
  height?: number;
  /** URL de placeholder opcional */
  placeholder?: string;
  /** srcset para responsive images */
  srcSet?: string;
  /** Tamaños para diferentes viewports */
  sizes?: string;
  /** URL de la imagen WebP (se usará con <picture> si se provee) */
  webpSrc?: string;
  /** srcset para la imagen WebP */
  webpSrcSet?: string;
  /** Props adicionales para img / motion.img */
  [key: string]: unknown;
}

export const LazyImage = ({
  src,
  alt,
  className = '',
  imgClassName = '',
  fit = 'cover',
  priority = false,
  objectPosition,
  fallback,
  onLoadComplete,
  onErrorFallback,
  width,
  height,
  placeholder,
  srcSet,
  sizes,
  webpSrc,
  webpSrcSet,
  ...props
}: LazyImageProps) => {
  const hookResult = useLazyImage(src, placeholder, priority) as {
    imageSrc: string;
    isLoaded: boolean;
    imgRef: React.RefObject<HTMLImageElement | null>;
    shouldLoad?: boolean;
    status?: LazyImageStatus;
    handleLoad?: () => void;
    handleError?: () => void;
  };

  const { imageSrc, isLoaded, imgRef, handleLoad, handleError } = hookResult;
  const status: LazyImageStatus = hookResult.status ?? (isLoaded ? 'loaded' : 'loading');

  const usePicture = !!(webpSrc || webpSrcSet);
  const isContain = fit === 'contain';
  const showImageImmediately = priority || isLoaded;

  const restImgProps = props as React.ImgHTMLAttributes<HTMLImageElement>;
  const { style: propStyle, ...otherImgProps } = restImgProps;
  const mergedStyle: CSSProperties | undefined = objectPosition
    ? { ...(propStyle ?? {}), objectPosition }
    : propStyle;

  const wrapperClasses = isContain
    ? cn(
        'relative flex items-center justify-center max-w-full max-h-full min-w-0 min-h-0',
        className,
      )
    : cn('relative overflow-hidden', className);

  const imageClasses = isContain
    ? cn(
        'block max-w-full max-h-full w-auto h-auto object-contain transition-opacity duration-500',
        showImageImmediately ? 'opacity-100' : 'opacity-0',
        imgClassName,
      )
    : cn(
        'w-full h-full object-cover transition-opacity duration-500',
        showImageImmediately ? 'opacity-100' : 'opacity-0',
        imgClassName,
      );

  const onImgLoad: React.ReactEventHandler<HTMLImageElement> = (event) => {
    handleLoad?.();
    onLoadComplete?.();
    otherImgProps.onLoad?.(event);
  };

  const onImgError: React.ReactEventHandler<HTMLImageElement> = (event) => {
    handleError?.();
    onErrorFallback?.();
    otherImgProps.onError?.(event);
  };

  if (status === 'error') {
    if (fallback !== undefined) {
      return <>{fallback}</>;
    }
    return alt ? (
      <div
        className={cn(
          wrapperClasses,
          'flex items-center justify-center bg-slate-900/60 text-slate-400 border border-white/10',
        )}
        role="img"
        aria-label={alt}
      >
        <svg
          className="w-6 h-6 opacity-60"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16l5-5 4 4 3-3 6 6" />
        </svg>
      </div>
    ) : (
      <div
        className={cn(
          wrapperClasses,
          'flex items-center justify-center bg-slate-900/60 text-slate-400 border border-white/10',
        )}
        aria-hidden="true"
      >
        <svg
          className="w-6 h-6 opacity-60"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16l5-5 4 4 3-3 6 6" />
        </svg>
      </div>
    );
  }

  if (priority) {
    const priorityImgProps = {
      ...otherImgProps,
      loading: undefined,
    };

    return (
      <div className={wrapperClasses}>
        {usePicture ? (
          <picture
            className={
              isContain
                ? 'flex items-center justify-center max-w-full max-h-full min-w-0 min-h-0'
                : 'block w-full h-full'
            }
          >
            <source type="image/webp" srcSet={webpSrcSet || webpSrc} sizes={sizes} />
            <img
              ref={imgRef}
              src={src}
              srcSet={srcSet}
              sizes={sizes}
              alt={alt}
              width={width}
              height={height}
              fetchPriority="high"
              decoding="async"
              {...priorityImgProps}
              onLoad={onImgLoad}
              onError={onImgError}
              style={mergedStyle}
              className={cn(
                isContain
                  ? 'block max-w-full max-h-full w-auto h-auto object-contain'
                  : 'w-full h-full object-cover',
                imgClassName,
              )}
            />
          </picture>
        ) : (
          <img
            ref={imgRef}
            src={src}
            srcSet={srcSet}
            sizes={sizes}
            alt={alt}
            width={width}
            height={height}
            fetchPriority="high"
            decoding="async"
            {...priorityImgProps}
            onLoad={onImgLoad}
            onError={onImgError}
            style={mergedStyle}
            className={cn(
              isContain
                ? 'block max-w-full max-h-full w-auto h-auto object-contain'
                : 'w-full h-full object-cover',
              imgClassName,
            )}
          />
        )}
      </div>
    );
  }

  const effectiveWebpSrcSet = webpSrcSet || webpSrc;
  const effectiveSrcSet = srcSet;

  return (
    <div className={wrapperClasses}>
      {/* Fondo estático anti-CLS sin animación continua mientras carga la imagen */}
      {!isLoaded && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-lg bg-slate-900/45"
        />
      )}

      {/* Picture con <source> expuesto de inmediato al preload scanner o <img> nativo */}
      {usePicture ? (
        <picture
          className={
            isContain
              ? 'flex items-center justify-center max-w-full max-h-full min-w-0 min-h-0'
              : 'block w-full h-full'
          }
        >
          <source type="image/webp" srcSet={effectiveWebpSrcSet} sizes={sizes} />
          <img
            ref={imgRef}
            src={imageSrc || undefined}
            srcSet={effectiveSrcSet}
            sizes={sizes}
            alt={alt}
            width={width}
            height={height}
            loading="lazy"
            decoding="async"
            className={imageClasses}
            {...otherImgProps}
            onLoad={onImgLoad}
            onError={onImgError}
            style={mergedStyle}
          />
        </picture>
      ) : (
        <img
          ref={imgRef}
          src={imageSrc || undefined}
          srcSet={effectiveSrcSet}
          sizes={sizes}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          className={imageClasses}
          {...otherImgProps}
          onLoad={onImgLoad}
          onError={onImgError}
          style={mergedStyle}
        />
      )}
    </div>
  );
};
