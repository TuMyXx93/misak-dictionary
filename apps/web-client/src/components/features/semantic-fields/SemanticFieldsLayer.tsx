import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  type ConstellationProfile,
  getSemanticFieldConfig,
  SEMANTIC_FIELDS,
} from '@/constants/semanticFields';
import { useHomeSlots } from '@/hooks/useDictionary';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { SemanticFieldSummary } from '@/types/semanticField';
import { computeMisakSpiralLayout } from '@/utils/misakSpiralLayout';
import { SemanticFieldButton } from './SemanticFieldButton';
import { SemanticFieldModal } from './SemanticFieldModal';

const DEFAULT_STAGE_SIZE: Record<ConstellationProfile, { width: number; height: number }> = {
  standard: { width: 1024, height: 600 },
  'portrait-compact': { width: 366, height: 540 },
  'landscape-compact': { width: 640, height: 240 },
};

export const SemanticFieldsLayer = () => {
  const [activeField, setActiveField] = useState<SemanticFieldSummary | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const activeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const navigate = useNavigate();

  const isLandscapeCompact = useMediaQuery('(max-height: 500px)');
  const isPortraitCompact = useMediaQuery('(max-width: 639px) and (min-height: 501px)');

  const profile: ConstellationProfile = isLandscapeCompact
    ? 'landscape-compact'
    : isPortraitCompact
      ? 'portrait-compact'
      : 'standard';

  const [measuredSize, setMeasuredSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }

    const updateSize = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width > 0 && height > 0) {
        setMeasuredSize((prev) =>
          prev && prev.width === width && prev.height === height ? prev : { width, height },
        );
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  const { data: homeSlots } = useHomeSlots();
  const baseFields = useMemo(() => {
    if (homeSlots && homeSlots.length > 0) {
      return homeSlots.map((slot) => {
        const config = getSemanticFieldConfig(slot.campo?.slug ?? slot.clave);
        return {
          key: slot.clave,
          name: slot.etiqueta,
          nameSpanish: slot.campo?.espanolTermino ?? config?.nameSpanish ?? '',
          shortDescription: slot.campo?.espanolDescripcion ?? config?.shortDescription ?? '',
          iconKey: config?.iconKey ?? 'house',
          targetSlug: slot.campo?.slug ?? null,
        };
      });
    }

    return SEMANTIC_FIELDS.map((field) => ({
      key: field.id,
      name: field.name,
      nameSpanish: field.nameSpanish,
      shortDescription: field.shortDescription,
      iconKey: field.iconKey,
      targetSlug: field.id,
    }));
  }, [homeSlots]);

  const effectiveSize = measuredSize ?? DEFAULT_STAGE_SIZE[profile];
  const spiralLayout = useMemo(
    () =>
      computeMisakSpiralLayout({
        count: baseFields.length,
        width: effectiveSize.width,
        height: effectiveSize.height,
        profile,
      }),
    [baseFields.length, effectiveSize.width, effectiveSize.height, profile],
  );

  const items = useMemo(
    () =>
      baseFields.map((item, index) => {
        const nodePos = spiralLayout.nodes[index];
        const summary: SemanticFieldSummary = {
          id: item.key,
          name: item.name,
          nameSpanish: item.nameSpanish,
          shortDescription: item.shortDescription,
          iconKey: item.iconKey,
          position: nodePos ? { x: nodePos.xPct, y: nodePos.yPct } : { x: 50, y: 50 },
          drift: { amplitudeX: 0, amplitudeY: 0, duration: 0, delay: 0 },
        };

        return {
          key: item.key,
          field: summary,
          targetSlug: item.targetSlug,
        };
      }),
    [baseFields, spiralLayout.nodes],
  );

  const handleClick = (item: {
    key: string;
    field: SemanticFieldSummary;
    targetSlug: string | null;
  }) => {
    if (item.targetSlug) {
      navigate(`/campos/${item.targetSlug}`);
    } else {
      activeTriggerRef.current = buttonRefs.current[item.key] ?? null;
      setActiveField(item.field);
    }
  };

  const handleClose = () => {
    setActiveField(null);
  };

  return (
    <>
      <div
        ref={stageRef}
        data-constellation-profile={profile}
        data-spiral-mode={spiralLayout.mode}
        className="relative z-20 flex-1 w-full max-w-6xl mx-auto min-h-[220px] pointer-events-none"
      >
        <svg
          aria-hidden="true"
          data-testid="misak-spiral-svg"
          viewBox={`0 0 ${spiralLayout.viewBoxWidth} ${spiralLayout.viewBoxHeight}`}
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none select-none"
        >
          <path
            d={spiralLayout.svgPath}
            fill="none"
            stroke="rgba(255, 255, 255, 0.28)"
            strokeWidth="1.35"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {items.map(({ key, field, targetSlug }, index) => (
          <SemanticFieldButton
            key={key}
            buttonRef={(el) => {
              buttonRefs.current[key] = el;
            }}
            field={field}
            index={index}
            onClick={() => handleClick({ key, field, targetSlug })}
            layoutMode="spatial"
            displayMode={spiralLayout.mode}
          />
        ))}
      </div>

      <SemanticFieldModal field={activeField} onClose={handleClose} triggerRef={activeTriggerRef} />
    </>
  );
};
