/**
 * CampoNamtrik
 * Spec 006 (R-022) + Spec 022 (R-003) — Campo editorial reutilizable para Namtrik y Castellano.
 * - Soporta `language="namtrik" | "spanish"` y `formatting="none" | "italic" | "full"`.
 * - Normalización Unicode NFC obligatoria en cada edición.
 * - Micro-barra táctil y de teclado (`[B]`, `[I]`, `Vista previa` y `[ɵ]`/`[Ɵ]` en Namtrik)
 *   con `flex-wrap`, tap targets >= 44px y preservación de foco en Android/iOS (`preventDefault`).
 */

import type React from 'react';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { NamtrikInlineText } from '@/components/ui/NamtrikInlineText';
import { cn } from '@/utils/cn';
import { applyInlineFormat, type InlineFormatAction } from '@/utils/inlineFormatEditor';

export type EditorialFormattingMode = 'none' | 'italic' | 'full';
export type EditorialFieldLanguage = 'namtrik' | 'spanish';

export interface CampoNamtrikProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label?: string;
  error?: string;
  helperText?: string;
  multiline?: boolean;
  rows?: number;
  value?: string;
  onChange?: (value: string) => void;
  language?: EditorialFieldLanguage;
  formatting?: EditorialFormattingMode;
}

export const CampoNamtrik = forwardRef<HTMLInputElement | HTMLTextAreaElement, CampoNamtrikProps>(
  (
    {
      label,
      error,
      helperText,
      multiline = false,
      rows = 3,
      value = '',
      onChange,
      language = 'namtrik',
      formatting = 'none',
      className = '',
      id,
      onKeyDown,
      onSelect,
      onKeyUp,
      onMouseUp,
      onTouchEnd,
      ...rest
    },
    ref,
  ) => {
    const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
    const selectionRef = useRef<{ start: number; end: number } | null>(null);
    const [showPreview, setShowPreview] = useState(false);
    useImperativeHandle(ref, () => inputRef.current as HTMLInputElement | HTMLTextAreaElement);

    const isNamtrik = language === 'namtrik';
    const showBold = formatting === 'full';
    const showItalic = formatting === 'full' || formatting === 'italic';
    const showPreviewToggle = formatting === 'full';
    const showFormatToolbar = showBold || showItalic || showPreviewToggle;
    const showToolbar = isNamtrik || showFormatToolbar;

    const inputId =
      id ?? (label ? `namtrik-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

    const syncSelectionCache = (el: HTMLInputElement | HTMLTextAreaElement | null) => {
      if (!el) return;
      if (typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
        selectionRef.current = { start: el.selectionStart, end: el.selectionEnd };
      }
    };

    const getSelectionRange = (el: HTMLInputElement | HTMLTextAreaElement | null) => {
      if (el && document.activeElement === el) {
        return {
          start: el.selectionStart ?? value.length,
          end: el.selectionEnd ?? value.length,
        };
      }
      if (selectionRef.current) {
        return selectionRef.current;
      }
      return {
        start: el?.selectionStart ?? value.length,
        end: el?.selectionEnd ?? value.length,
      };
    };

    const restoreFocusAndSelection = (
      el: HTMLInputElement | HTMLTextAreaElement,
      start: number,
      end: number,
    ) => {
      selectionRef.current = { start, end };
      requestAnimationFrame(() => {
        el.focus();
        try {
          el.setSelectionRange(start, end);
        } catch {
          // Ignorar si el tipo de entrada no soporta rango de selección
        }
      });
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      syncSelectionCache(e.currentTarget);
      const normalized = e.target.value.normalize('NFC');
      onChange?.(normalized);
    };

    const preventFocusLoss = (e: React.SyntheticEvent<HTMLButtonElement>) => {
      e.preventDefault();
    };

    const insertCharacter = (char: 'ɵ' | 'Ɵ') => {
      const el = inputRef.current;
      if (!el) {
        onChange?.((value + char).normalize('NFC'));
        return;
      }

      const { start, end } = getSelectionRange(el);
      const before = value.substring(0, start);
      const after = value.substring(end);
      const newValue = (before + char + after).normalize('NFC');
      const nextPos = start + char.length;

      onChange?.(newValue);
      restoreFocusAndSelection(el, nextPos, nextPos);
    };

    const handleApplyFormat = (action: InlineFormatAction) => {
      if (action === 'bold' && !showBold) return;
      if (action === 'italic' && !showItalic) return;

      const el = inputRef.current;
      const { start, end } = getSelectionRange(el);
      const { nextValue, nextSelectionStart, nextSelectionEnd } = applyInlineFormat(
        value,
        start,
        end,
        action,
      );
      const normalized = nextValue.normalize('NFC');
      onChange?.(normalized);

      if (el) {
        restoreFocusAndSelection(el, nextSelectionStart, nextSelectionEnd);
      }
    };

    const handleFieldKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const isComposing = e.nativeEvent.isComposing || e.keyCode === 229;
      if (!isComposing && (e.ctrlKey || e.metaKey) && !e.altKey) {
        const keyLower = e.key.toLowerCase();
        if (keyLower === 'b' && showBold) {
          e.preventDefault();
          handleApplyFormat('bold');
          return;
        }
        if (keyLower === 'i' && showItalic) {
          e.preventDefault();
          handleApplyFormat('italic');
          return;
        }
      }

      if (onKeyDown) {
        onKeyDown(e as React.KeyboardEvent<HTMLInputElement>);
      }
    };

    const commonClasses = cn(
      'w-full rounded-xl bg-[var(--admin-input-bg)] border px-3.5 py-2.5 text-[var(--admin-text)] placeholder-[var(--admin-text-muted)] text-sm min-h-[44px] shadow-2xs focus:outline-none focus:ring-2 transition-colors',
      error
        ? 'border-red-600 focus:ring-red-600 focus:border-red-600'
        : 'border-[var(--admin-control-border)] focus:border-[#0055AA] focus:ring-[#0055AA]',
      className,
    );

    const sharedEventHandlers = {
      onKeyDown: handleFieldKeyDown,
      onSelect: (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        syncSelectionCache(e.currentTarget);
        onSelect?.(e as React.SyntheticEvent<HTMLInputElement>);
      },
      onKeyUp: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        syncSelectionCache(e.currentTarget);
        onKeyUp?.(e as React.KeyboardEvent<HTMLInputElement>);
      },
      onMouseUp: (e: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        syncSelectionCache(e.currentTarget);
        onMouseUp?.(e as React.MouseEvent<HTMLInputElement>);
      },
      onTouchEnd: (e: React.TouchEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        syncSelectionCache(e.currentTarget);
        onTouchEnd?.(e as React.TouchEvent<HTMLInputElement>);
      },
    };

    return (
      <div className="flex flex-col gap-1.5 w-full min-w-0">
        {label && (
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={inputId}
              className="text-xs font-bold uppercase tracking-wider text-[var(--admin-text-secondary)]"
            >
              {label}
            </label>
            <span className="text-[11px] text-[var(--admin-primary-text)] font-mono">
              lang=&quot;{isNamtrik ? 'gum' : 'es'}&quot; (NFC)
            </span>
          </div>
        )}

        <div className="relative flex flex-col gap-2 min-w-0">
          {multiline ? (
            <textarea
              {...(rest as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
              {...(sharedEventHandlers as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
              id={inputId}
              ref={inputRef as React.RefObject<HTMLTextAreaElement>}
              lang={isNamtrik ? 'gum' : 'es'}
              spellCheck={isNamtrik ? false : undefined}
              autoCapitalize={isNamtrik ? 'none' : undefined}
              autoCorrect={isNamtrik ? 'off' : undefined}
              rows={rows}
              value={value}
              onChange={handleChange}
              className={commonClasses}
            />
          ) : (
            <input
              {...rest}
              {...sharedEventHandlers}
              id={inputId}
              type="text"
              ref={inputRef as React.RefObject<HTMLInputElement>}
              lang={isNamtrik ? 'gum' : 'es'}
              spellCheck={isNamtrik ? false : undefined}
              autoCapitalize={isNamtrik ? 'none' : undefined}
              autoCorrect={isNamtrik ? 'off' : undefined}
              value={value}
              onChange={handleChange}
              className={commonClasses}
            />
          )}

          {showToolbar && (
            <div
              role="toolbar"
              aria-label={
                isNamtrik
                  ? 'Herramientas de formato y caracteres Namtrik'
                  : 'Herramientas de formato editorial'
              }
              className="flex flex-wrap items-center gap-2 max-w-full min-w-0"
            >
              {isNamtrik && (
                <>
                  <span className="text-xs text-[var(--admin-text-secondary)]">
                    Insertar caracter:
                  </span>
                  <button
                    type="button"
                    onPointerDown={preventFocusLoss}
                    onMouseDown={preventFocusLoss}
                    onClick={() => insertCharacter('ɵ')}
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--admin-primary-soft)] hover:bg-[#0055AA] text-[var(--admin-primary-text)] hover:text-white border border-[#0055AA]/35 font-display font-bold text-base transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055AA]"
                    aria-label="Insertar letra minúscula ɵ"
                  >
                    ɵ
                  </button>
                  <button
                    type="button"
                    onPointerDown={preventFocusLoss}
                    onMouseDown={preventFocusLoss}
                    onClick={() => insertCharacter('Ɵ')}
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--admin-accent-soft)] hover:bg-[#E52D6D] text-[var(--admin-accent-text)] hover:text-white border border-[#E52D6D]/35 font-display font-bold text-base transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D]"
                    aria-label="Insertar letra mayúscula Ɵ"
                  >
                    Ɵ
                  </button>
                </>
              )}

              {showBold && (
                <button
                  type="button"
                  onPointerDown={preventFocusLoss}
                  onMouseDown={preventFocusLoss}
                  onClick={() => handleApplyFormat('bold')}
                  aria-label="Aplicar o quitar negrita (Ctrl+B)"
                  title="Negrita (Ctrl+B)"
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--admin-surface)] hover:bg-[var(--admin-surface-muted)] text-[var(--admin-text)] border border-[var(--admin-control-border)] font-bold text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055AA]"
                >
                  B
                </button>
              )}

              {showItalic && (
                <button
                  type="button"
                  onPointerDown={preventFocusLoss}
                  onMouseDown={preventFocusLoss}
                  onClick={() => handleApplyFormat('italic')}
                  aria-label="Aplicar o quitar cursiva (Ctrl+I)"
                  title="Cursiva (Ctrl+I)"
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--admin-surface)] hover:bg-[var(--admin-surface-muted)] text-[var(--admin-text)] border border-[var(--admin-control-border)] italic font-serif text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055AA]"
                >
                  I
                </button>
              )}

              {showPreviewToggle && (
                <button
                  type="button"
                  aria-pressed={showPreview}
                  onClick={() => setShowPreview((prev) => !prev)}
                  className={cn(
                    'inline-flex items-center justify-center min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055AA]',
                    showPreview
                      ? 'border-[#0055AA] bg-[var(--admin-primary-soft)] text-[var(--admin-primary-text)]'
                      : 'border-[var(--admin-control-border)] bg-[var(--admin-surface)] hover:bg-[var(--admin-surface-muted)] text-[var(--admin-text-secondary)]',
                  )}
                >
                  {showPreview ? 'Ocultar vista previa' : 'Vista previa'}
                </button>
              )}
            </div>
          )}

          {showPreviewToggle && showPreview && (
            <output
              aria-live="polite"
              aria-label="Vista previa del formato"
              className="block rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)]/60 px-3.5 py-2.5 text-sm text-[var(--admin-text)] leading-relaxed break-words"
            >
              {value.trim() ? (
                <p
                  lang={isNamtrik ? 'gum' : 'es'}
                  className={isNamtrik ? 'font-namtrik font-normal' : 'font-sans'}
                >
                  <NamtrikInlineText text={value} language={language} />
                </p>
              ) : (
                <span className="text-xs italic text-[var(--admin-text-muted)]">
                  Sin contenido para previsualizar.
                </span>
              )}
            </output>
          )}
        </div>

        {error ? (
          <span role="alert" className="text-xs text-red-700 dark:text-red-400 font-medium">
            {error}
          </span>
        ) : helperText ? (
          <span className="text-xs text-[var(--admin-text-secondary)]">{helperText}</span>
        ) : null}
      </div>
    );
  },
);

CampoNamtrik.displayName = 'CampoNamtrik';
