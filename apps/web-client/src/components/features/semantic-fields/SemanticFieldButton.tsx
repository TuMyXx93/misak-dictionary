import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SemanticFieldSummary } from '@/types/semanticField';
import { cn } from '@/utils/cn';
import type { SpiralDisplayMode } from '@/utils/misakSpiralLayout';
import { SemanticFieldIcon } from './SemanticFieldIcon';

export type SemanticFieldButtonVariant = 'field-node' | 'global-catalog';
export type SemanticFieldLayoutMode =
  | 'spatial'
  | 'grid-tablet'
  | 'grid-landscape-compact'
  | 'grid-mobile';

export interface SemanticFieldButtonProps {
  /** Variante: 'field-node' (1..N campos activos) o 'global-catalog' (acceso hacia /campos) */
  variant?: SemanticFieldButtonVariant;
  /** Configuración del campo semántico o del catálogo */
  field: SemanticFieldSummary;
  /** Índice opcional para alternancia cromática Misak */
  index?: number;
  /** Callback al interactuar con el botón */
  onClick?: () => void;
  /** Modo de disposición responsivo */
  layoutMode?: SemanticFieldLayoutMode;
  /** Modo visual en espiral espacial (solo ícono o ícono + Namtrik visible) */
  displayMode?: SpiralDisplayMode;
  /** Compatibilidad hacia atrás para prop isMobile */
  isMobile?: boolean;
  /** Ruta destino (usado en variant='global-catalog') */
  to?: string;
  /** Referencia opcional al elemento <button> subyacente */
  buttonRef?: React.Ref<HTMLButtonElement>;
  className?: string;
}

const AUTO_COLLAPSE_GLOBAL_MS = 3500;
const MotionLink = motion.create(Link);

const isTouchPointer = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
};

export const SemanticFieldButton = ({
  variant = 'field-node',
  field,
  index = 0,
  onClick,
  layoutMode,
  displayMode = 'full-label',
  isMobile = false,
  to,
  buttonRef,
  className,
}: SemanticFieldButtonProps) => {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const resolvedMode: SemanticFieldLayoutMode =
    layoutMode ?? (isMobile ? 'grid-mobile' : 'spatial');
  const isSpatial = resolvedMode === 'spatial';

  const [isGlobalExpanded, setIsGlobalExpanded] = useState(
    !isSpatial || variant === 'global-catalog',
  );
  const collapseTimer = useRef<ReturnType<typeof setTimeout>>(null);

  const safeX = Math.min(Math.max(field.position?.x ?? 50, 0), 100);
  const safeY = Math.min(Math.max(field.position?.y ?? 50, 0), 100);
  const isBlueAccent = index % 2 === 1;

  const cancelCollapse = useCallback(() => {
    if (collapseTimer.current) {
      clearTimeout(collapseTimer.current);
      collapseTimer.current = null;
    }
  }, []);

  const scheduleCollapse = useCallback(() => {
    cancelCollapse();
    collapseTimer.current = setTimeout(() => setIsGlobalExpanded(false), AUTO_COLLAPSE_GLOBAL_MS);
  }, [cancelCollapse]);

  useEffect(() => {
    if (!isSpatial) {
      setIsGlobalExpanded(true);
      return;
    }

    if (variant === 'global-catalog') {
      setIsGlobalExpanded(true);
      scheduleCollapse();
    }

    return () => cancelCollapse();
  }, [isSpatial, variant, scheduleCollapse, cancelCollapse]);

  const handleGlobalMouseEnter = () => {
    if (!isSpatial || isTouchPointer()) return;
    cancelCollapse();
    setIsGlobalExpanded(true);
  };

  const handleGlobalMouseLeave = () => {
    if (!isSpatial || isTouchPointer()) return;
    cancelCollapse();
    setIsGlobalExpanded(false);
  };

  const handleGlobalFocus = () => {
    if (!isSpatial) return;
    cancelCollapse();
    setIsGlobalExpanded(true);
  };

  const handleGlobalBlur = () => {
    if (!isSpatial) return;
    cancelCollapse();
    setIsGlobalExpanded(false);
  };

  // --------------------------------------------------------------------------
  // VARIANTE: 'global-catalog' (acceso hacia /campos)
  // --------------------------------------------------------------------------
  if (variant === 'global-catalog') {
    const globalContent = (
      <>
        <span
          className="inline-flex items-center justify-center w-8 h-8 aspect-square rounded-full bg-white/15 border border-white/30 text-white shrink-0 group-hover:bg-[#E52D6D] group-hover:border-white/60 transition-colors"
          aria-hidden="true"
        >
          <SemanticFieldIcon iconKey={field.iconKey ?? 'cosmos-grid'} className="w-[64%] h-[64%]" />
        </span>
        <AnimatePresence initial={false}>
          {(isGlobalExpanded || !isSpatial) && (
            <motion.span
              key="global-label"
              initial={isSpatial ? { opacity: 0, width: 0 } : { opacity: 1, width: 'auto' }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={isSpatial ? { opacity: 0, width: 0 } : undefined}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              className="font-display font-bold text-sm tracking-wide text-white drop-shadow-xs whitespace-nowrap overflow-hidden pr-1"
            >
              {field.name || 'Campos semánticos'}
            </motion.span>
          )}
        </AnimatePresence>
      </>
    );

    const globalClasses = cn(
      'group inline-flex items-center min-h-[48px] rounded-full',
      'bg-gradient-to-r from-[#0055AA] via-[#082245] to-[#2B0818] text-white',
      'border border-white/40 hover:border-white/90 shadow-xl shadow-black/60',
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D] focus-visible:ring-offset-2 focus-visible:ring-offset-black',
      'transition-[border-color,background-color,box-shadow] duration-200 select-none cursor-pointer',
      isSpatial
        ? isGlobalExpanded
          ? 'px-5 py-2.5 gap-3'
          : 'w-12 h-12 md:w-13 md:h-13 min-h-[48px] min-w-[48px] justify-center p-0'
        : 'w-full max-w-sm px-5 py-3 rounded-2xl gap-3 justify-center text-center',
      className,
    );

    if (to) {
      return (
        <MotionLink
          to={to}
          onClick={() => onClick?.()}
          onMouseEnter={handleGlobalMouseEnter}
          onMouseLeave={handleGlobalMouseLeave}
          onFocus={handleGlobalFocus}
          onBlur={handleGlobalBlur}
          aria-label={`Acceder a ${field.name || 'Campos semánticos'}: Catálogo general del diccionario`}
          className={globalClasses}
          whileHover={!isSpatial || isTouchPointer() || prefersReducedMotion ? {} : { scale: 1.05 }}
          whileFocus={prefersReducedMotion ? {} : !isSpatial ? { scale: 1.01 } : { scale: 1.05 }}
        >
          {globalContent}
        </MotionLink>
      );
    }

    return (
      <motion.button
        ref={buttonRef}
        type="button"
        onClick={() => onClick?.()}
        onMouseEnter={handleGlobalMouseEnter}
        onMouseLeave={handleGlobalMouseLeave}
        onFocus={handleGlobalFocus}
        onBlur={handleGlobalBlur}
        aria-label={`Acceder a ${field.name || 'Campos semánticos'}: Catálogo general del diccionario`}
        className={globalClasses}
        whileHover={!isSpatial || isTouchPointer() || prefersReducedMotion ? {} : { scale: 1.05 }}
        whileFocus={prefersReducedMotion ? {} : !isSpatial ? { scale: 1.01 } : { scale: 1.05 }}
      >
        {globalContent}
      </motion.button>
    );
  }

  // --------------------------------------------------------------------------
  // VARIANTE: 'field-node' — Espiral Cosmovisión Misak (Spec 021 R-007)
  // --------------------------------------------------------------------------
  const isIconOnly = isSpatial && displayMode === 'icon-only';
  const showCompactLabel = isSpatial && displayMode === 'compact-label';

  const nodeStyle: CSSProperties | undefined = isSpatial
    ? {
        left: `${safeX}%`,
        top: `${safeY}%`,
      }
    : undefined;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => onClick?.()}
      aria-label={`Explorar campo ${field.name}: ${field.nameSpanish}`}
      className={cn(
        isSpatial
          ? cn(
              'absolute z-20 pointer-events-auto cursor-pointer select-none',
              isIconOnly
                ? '-translate-x-1/2 -translate-y-1/2 w-12 h-12 min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center p-0 bg-black/90 text-white shadow-lg'
                : '-translate-x-1/2 -translate-y-[24px] min-w-[48px] min-h-[48px] inline-flex flex-col items-center gap-1 rounded-2xl bg-transparent p-0 text-white',
            )
          : 'relative rounded-2xl w-full min-h-[48px] bg-black/90 text-white shadow-lg pointer-events-auto cursor-pointer flex items-center gap-2.5 px-4 py-3 justify-start text-left flex-row select-none',
        isSpatial &&
          isIconOnly &&
          (isBlueAccent
            ? 'border border-[#0055AA]/75 hover:border-[#0055AA] hover:bg-[#0055AA]/35 focus-visible:ring-[#0055AA]'
            : 'border border-[#E52D6D]/65 hover:border-[#E52D6D] hover:bg-[#E52D6D]/25 focus-visible:ring-[#E52D6D]'),
        !isSpatial &&
          (isBlueAccent
            ? 'border border-[#0055AA]/75 hover:border-[#0055AA] hover:bg-[#0055AA]/35 focus-visible:ring-[#0055AA]'
            : 'border border-[#E52D6D]/65 hover:border-[#E52D6D] hover:bg-[#E52D6D]/25 focus-visible:ring-[#E52D6D]'),
        'group transition-transform duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-black',
        isSpatial
          ? 'motion-safe:hover:scale-105 motion-safe:focus-visible:scale-105'
          : 'motion-safe:focus-visible:scale-[1.01]',
        className,
      )}
      style={nodeStyle}
    >
      <div
        className={cn(
          'rounded-full flex items-center justify-center shrink-0 border transition-colors duration-200 shadow-lg',
          isIconOnly ? 'w-9 h-9 border-0 shadow-none bg-transparent' : 'w-12 h-12 bg-black/90',
          !isIconOnly &&
            (isBlueAccent
              ? 'border-[#3b9eff]/80 text-[#8eccff] group-hover:text-white group-hover:border-[#0055AA] group-hover:bg-[#0055AA]/35'
              : 'border-[#E52D6D]/80 text-[#ff9ec0] group-hover:text-white group-hover:border-[#E52D6D] group-hover:bg-[#E52D6D]/25'),
        )}
      >
        <SemanticFieldIcon iconKey={field.iconKey} className="w-[62%] h-[62%]" />
      </div>

      {!isIconOnly && isSpatial && (
        <span
          lang="gum"
          className={cn(
            'font-namtrik font-bold text-white tracking-wide leading-tight text-center rounded-full bg-black/82 border px-2 py-0.5 shadow-md',
            isBlueAccent ? 'border-[#0055AA]/60' : 'border-[#E52D6D]/55',
            showCompactLabel
              ? 'text-[10.5px] leading-tight px-1.5 py-0.5 max-w-[84px]'
              : 'text-xs sm:text-sm whitespace-nowrap',
          )}
        >
          {field.name}
        </span>
      )}

      {!isSpatial && (
        <div className="flex flex-col min-w-0 pr-1 text-left">
          <span
            lang="gum"
            className="truncate font-namtrik font-bold text-xs sm:text-sm text-white"
          >
            {field.name}
          </span>
          {field.nameSpanish && (
            <span className="truncate text-[10px] sm:text-[11px] text-text-muted font-normal">
              {field.nameSpanish}
            </span>
          )}
        </div>
      )}
    </button>
  );
};
