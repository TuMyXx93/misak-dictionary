import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  type ConstellationProfile,
  getSemanticFieldConfig,
  resolveStagePosition,
  SEMANTIC_FIELDS,
} from '@/constants/semanticFields';
import { useHomeSlots } from '@/hooks/useDictionary';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { SemanticFieldSummary } from '@/types/semanticField';
import { SemanticFieldButton } from './SemanticFieldButton';
import { SemanticFieldModal } from './SemanticFieldModal';

export const SemanticFieldsLayer = () => {
  const [activeField, setActiveField] = useState<SemanticFieldSummary | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [isStageVisible, setIsStageVisible] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const activeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const navigate = useNavigate();

  // Pausa las animaciones CSS del drift cuando la constelación sale del viewport
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsStageVisible(entry.isIntersecting);
        }
      },
      { rootMargin: '100px 0px', threshold: 0 },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Perfiles de constelación interactiva bidimensional (preserva interactividad en todos los viewports)
  const isLandscapeCompact = useMediaQuery('(max-height: 539px)');
  const isPortraitCompact = useMediaQuery('(max-width: 639px) and (min-height: 540px)');

  const profile: ConstellationProfile = isLandscapeCompact
    ? 'landscape-compact'
    : isPortraitCompact
      ? 'portrait-compact'
      : 'standard';

  const { data: homeSlots } = useHomeSlots();

  // Construir los ítems a partir de home_slots de la BD o fallback a los 6 campos reales en SEMANTIC_FIELDS
  const items =
    homeSlots && homeSlots.length > 0
      ? homeSlots.map((slot, index) => {
          const config = getSemanticFieldConfig(slot.campo?.slug ?? slot.clave);
          const basePosition = config?.position ?? { x: 50, y: 50 };
          const summary: SemanticFieldSummary = {
            id: slot.clave,
            name: slot.etiqueta,
            nameSpanish: slot.campo?.espanolTermino ?? config?.nameSpanish ?? '',
            shortDescription: slot.campo?.espanolDescripcion ?? config?.shortDescription ?? '',
            iconKey: config?.iconKey ?? 'house',
            position: resolveStagePosition(index, homeSlots.length, basePosition, profile),
            drift: config?.drift ?? { amplitudeX: 5, amplitudeY: 5, duration: 10, delay: 0 },
          };
          return {
            key: slot.clave,
            field: summary,
            targetSlug: slot.campo?.slug ?? null,
          };
        })
      : SEMANTIC_FIELDS.map((field, index) => ({
          key: field.id,
          field: {
            ...field,
            position: resolveStagePosition(index, SEMANTIC_FIELDS.length, field.position, profile),
          },
          targetSlug: field.id,
        }));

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
        data-drift-paused={isStageVisible ? 'false' : 'true'}
        className="relative z-20 flex-1 w-full max-w-6xl mx-auto min-h-[220px] pointer-events-none"
      >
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
            onExpand={() => setExpandedKey(key)}
            forceCollapsed={expandedKey !== null && expandedKey !== key}
          />
        ))}
      </div>

      <SemanticFieldModal field={activeField} onClose={handleClose} triggerRef={activeTriggerRef} />
    </>
  );
};
