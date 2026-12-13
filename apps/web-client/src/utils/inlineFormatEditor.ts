/**
 * Pure helper for inline formatting toggles (`**bold**`, `_italic_`, `**_bold+italic_**`)
 * in controlled `<input>` / `<textarea>` fields without external WYSIWYG dependencies.
 *
 * Spec 022 R-003:
 * - Trims peripheral spaces from mobile double-tap selections before wrapping/unwrapping.
 * - Normalizes combined bold + italic to canonical `**_texto_**`.
 * - Inserts centered empty markers (`**|**` / `_|_`) when there is no selection, and
 *   toggles off if the cursor sits inside an empty pair.
 */

export type InlineFormatAction = 'bold' | 'italic';

export interface InlineFormatActionResult {
  readonly nextValue: string;
  readonly nextSelectionStart: number;
  readonly nextSelectionEnd: number;
}

function replaceRange(source: string, start: number, end: number, replacement: string): string {
  return `${source.slice(0, start)}${replacement}${source.slice(end)}`;
}

export function applyInlineFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  action: InlineFormatAction,
): InlineFormatActionResult {
  const safeStart = Math.max(0, Math.min(selectionStart, value.length));
  const safeEnd = Math.max(0, Math.min(selectionEnd, value.length));
  const start = Math.min(safeStart, safeEnd);
  const end = Math.max(safeStart, safeEnd);
  const marker = action === 'bold' ? '**' : '_';

  // 1. Sin selección: alternar par vacío o insertar marcadores centrados
  if (start === end) {
    if (
      action === 'bold' &&
      value.slice(start - 2, start) === '**' &&
      value.slice(start, start + 2) === '**'
    ) {
      return {
        nextValue: replaceRange(value, start - 2, start + 2, ''),
        nextSelectionStart: start - 2,
        nextSelectionEnd: start - 2,
      };
    }

    if (action === 'italic' && value[start - 1] === '_' && value[start] === '_') {
      return {
        nextValue: replaceRange(value, start - 1, start + 1, ''),
        nextSelectionStart: start - 1,
        nextSelectionEnd: start - 1,
      };
    }

    const emptyPair = `${marker}${marker}`;
    const caret = start + marker.length;
    return {
      nextValue: replaceRange(value, start, start, emptyPair),
      nextSelectionStart: caret,
      nextSelectionEnd: caret,
    };
  }

  // 2. Recortar espacios periféricos (típicos de selección táctil en móvil)
  const rawSlice = value.slice(start, end);
  const leadingSpaces = rawSlice.match(/^\s*/)?.[0].length ?? 0;
  const trailingSpaces = rawSlice.match(/\s*$/)?.[0].length ?? 0;
  const innerStart = start + leadingSpaces;
  const innerEnd = end - trailingSpaces;

  if (innerStart >= innerEnd) {
    const emptyPair = `${marker}${marker}`;
    const caret = start + marker.length;
    return {
      nextValue: replaceRange(value, start, start, emptyPair),
      nextSelectionStart: caret,
      nextSelectionEnd: caret,
    };
  }

  const selected = value.slice(innerStart, innerEnd);
  const before = value.slice(0, innerStart);
  const after = value.slice(innerEnd);

  // 3. Caso A: marcadores rodeando la selección por fuera
  if (
    (before.endsWith('**_') && after.startsWith('_**')) ||
    (before.endsWith('_**') && after.startsWith('**_'))
  ) {
    const isOuterBold = before.endsWith('**_');
    if (action === 'bold') {
      const nextValue = isOuterBold
        ? `${value.slice(0, innerStart - 3)}_${selected}_${value.slice(innerEnd + 3)}`
        : `${value.slice(0, innerStart - 2)}${selected}${value.slice(innerEnd + 2)}`;
      return {
        nextValue,
        nextSelectionStart: innerStart - 2,
        nextSelectionEnd: innerEnd - 2,
      };
    }
    const nextValue = isOuterBold
      ? `${value.slice(0, innerStart - 1)}${selected}${value.slice(innerEnd + 1)}`
      : `${value.slice(0, innerStart - 3)}**${selected}**${value.slice(innerEnd + 3)}`;
    return {
      nextValue,
      nextSelectionStart: innerStart - 1,
      nextSelectionEnd: innerEnd - 1,
    };
  }

  if (
    before.endsWith('**') &&
    after.startsWith('**') &&
    !before.endsWith('***') &&
    !after.startsWith('***')
  ) {
    if (action === 'bold') {
      return {
        nextValue: replaceRange(value, innerStart - 2, innerEnd + 2, selected),
        nextSelectionStart: innerStart - 2,
        nextSelectionEnd: innerEnd - 2,
      };
    }
    return {
      nextValue: replaceRange(value, innerStart - 2, innerEnd + 2, `**_${selected}_**`),
      nextSelectionStart: innerStart + 1,
      nextSelectionEnd: innerEnd + 1,
    };
  }

  if (
    before.endsWith('_') &&
    after.startsWith('_') &&
    !before.endsWith('__') &&
    !after.startsWith('__')
  ) {
    if (action === 'italic') {
      return {
        nextValue: replaceRange(value, innerStart - 1, innerEnd + 1, selected),
        nextSelectionStart: innerStart - 1,
        nextSelectionEnd: innerEnd - 1,
      };
    }
    return {
      nextValue: replaceRange(value, innerStart - 1, innerEnd + 1, `**_${selected}_**`),
      nextSelectionStart: innerStart + 2,
      nextSelectionEnd: innerEnd + 2,
    };
  }

  // 4. Caso B: marcadores incluidos dentro de la selección
  if (
    ((selected.startsWith('**_') && selected.endsWith('_**')) ||
      (selected.startsWith('_**') && selected.endsWith('**_'))) &&
    selected.length > 6 &&
    !selected.slice(3, -3).includes('**') &&
    !selected.slice(3, -3).includes('_')
  ) {
    const core = selected.slice(3, -3);
    const replacement = action === 'bold' ? `_${core}_` : `**${core}**`;
    return {
      nextValue: replaceRange(value, innerStart, innerEnd, replacement),
      nextSelectionStart: innerStart,
      nextSelectionEnd: innerStart + replacement.length,
    };
  }

  if (
    selected.startsWith('**') &&
    selected.endsWith('**') &&
    selected.length > 4 &&
    !selected.slice(2, -2).includes('**')
  ) {
    const core = selected.slice(2, -2);
    const replacement = action === 'bold' ? core : `**_${core}_**`;
    return {
      nextValue: replaceRange(value, innerStart, innerEnd, replacement),
      nextSelectionStart: innerStart,
      nextSelectionEnd: innerStart + replacement.length,
    };
  }

  if (
    selected.startsWith('_') &&
    selected.endsWith('_') &&
    selected.length > 2 &&
    !selected.slice(1, -1).includes('_')
  ) {
    const core = selected.slice(1, -1);
    const replacement = action === 'italic' ? core : `**_${core}_**`;
    return {
      nextValue: replaceRange(value, innerStart, innerEnd, replacement),
      nextSelectionStart: innerStart,
      nextSelectionEnd: innerStart + replacement.length,
    };
  }

  // 5. Envolver selección limpia preservando núcleo seleccionado
  const wrapped = `${marker}${selected}${marker}`;
  return {
    nextValue: replaceRange(value, innerStart, innerEnd, wrapped),
    nextSelectionStart: innerStart + marker.length,
    nextSelectionEnd: innerEnd + marker.length,
  };
}
