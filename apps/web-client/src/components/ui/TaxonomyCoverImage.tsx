/**
 * TaxonomyCoverImage — Spec 017 (T-027)
 * Fotografía protagonista responsiva para nodos taxonómicos con `aspect-ratio` fijo (CLS = 0),
 * srcSet WebP, punto focal configurado y velo sutil hacia el fondo oscuro Misak.
 */

import { LazyImage } from '@/components/ui/LazyImage';
import type { PublicVisualMedia } from '@/types/semanticField';
import { cn } from '@/utils/cn';
import { buildWebpSrcSet, resolveApiAssetUrl } from '@/utils/mediaUrl';
import { stripInlineFormatting } from '@/utils/namtrikInlineTokenizer';

export interface TaxonomyCoverImageProps {
  media: PublicVisualMedia;
  aspectClass?: string;
  priority?: boolean;
  sizes?: string;
  className?: string;
}

export function TaxonomyCoverImage({
  media,
  aspectClass = 'aspect-[16/9]',
  priority = false,
  sizes = '(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw',
  className,
}: TaxonomyCoverImageProps) {
  return (
    <div className={cn('relative w-full overflow-hidden bg-black/80', aspectClass, className)}>
      <LazyImage
        priority={priority}
        fetchPriority={priority ? 'high' : undefined}
        src={resolveApiAssetUrl(media.fallbackUrl)}
        webpSrcSet={buildWebpSrcSet(media.uuid, media.variants)}
        sizes={sizes}
        alt={stripInlineFormatting(media.altText)}
        width={media.anchoPx ?? undefined}
        height={media.altoPx ?? undefined}
        objectPosition={`${media.focalX}% ${media.focalY}%`}
        className="h-full w-full"
        imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090d14]/85 via-black/15 to-transparent"
      />
    </div>
  );
}
