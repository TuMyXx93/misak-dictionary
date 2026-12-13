/**
 * Determinista Unicode tokenizer for inline bold/italic formatting and wrapping Namtrik
 * and ratified cultural terms without using raw HTML or dangerouslySetInnerHTML.
 *
 * Spec 021 R-003 + Spec 022 R-001:
 * - Supports explicit inline markup in both `'spanish'` and `'namtrik'` modes:
 *   `**bold**`, `_italic_`, `**_bold+italic_**` (and `_**bold+italic**_`), plus `_italic_` nested inside `**...**`.
 * - Preserves `snake_case`, isolated operators (`2 * 3`), empty markers (`****`, `__`), and unclosed delimiters.
 * - In `'namtrik'` mode (`lang="gum"` contexts), evaluates only explicit markup without duplicating `lang="gum"`.
 * - In `'spanish'` mode, additionally highlights words carrying `ɵ`/`Ɵ` and the curated C1–C6 bridge list
 *   while excluding `Guambía`, Andean loanwords (`jigra`, `chumbe`, `anaco`, `tulpa`), and ambiguous particles.
 */

export type InlineTextLanguage = 'spanish' | 'namtrik';
export type InlineTextSegmentKind = 'plain' | 'namtrik' | 'italic';

export interface NamtrikInlineSegment {
  readonly text: string;
  readonly kind: InlineTextSegmentKind;
  readonly isNamtrik: boolean;
  readonly bold: boolean;
  readonly italic: boolean;
}

const CURATED_CULTURAL_PHRASES: readonly string[] = [
  'Kiship pi kuk',
  'tur pusrkuap',
  'Tata urek',
  'kash pura',
  'pulɵ pura',
  'michi ya',
];

const CURATED_CULTURAL_WORDS: readonly string[] = [
  'Tampalkuari',
  'tampalkuari',
  'Pishimisak',
  'pishimisak',
  'untakmisak',
  'kalukaik',
  'Pientamu',
  'pientamu',
  'trikkilus',
  'Mishatsik',
  'pusrkuap',
  'piuntsik',
  'parinkui',
  'tasikkui',
  'tasikwan',
  'kementik',
  'kuallip',
  'wamkaik',
  'kapkaik',
  'palapik',
  'kal-laik',
  'kualwan',
  'Namtrik',
  'namtrik',
  'Nakchak',
  'nakchak',
  'Nuisuik',
  'nuisuik',
  'Nupirau',
  'nupirau',
  'Karupik',
  'tsutsik',
  'pillmap',
  'Ellushi',
  'wasrpiu',
  'michiya',
  'naksruk',
  'Yukpiñi',
  'pumpuin',
  'Pishau',
  'pishau',
  'Wampik',
  'wampik',
  'wampia',
  'Wampia',
  'Piurek',
  'piurek',
  'Kallim',
  'kallim',
  'Pisita',
  'kasrak',
  'Pilele',
  'Kiship',
  'irchen',
  'inchen',
  'yastau',
  'piktur',
  'unkua',
  'kinap',
  'Ñimpe',
  'Lusek',
  'Kuahe',
  'Payan',
  'kuchí',
  'kuchi',
  'Yatul',
  'yatul',
  'kuari',
  'pirap',
  'Misak',
  'misak',
  'máma',
  'Máma',
  'táta',
  'Táta',
  'pisu',
  'urek',
  'kuk',
  'piu',
  'asr',
];

/**
 * Escapes RegExp metacharacters for safe literal pattern construction.
 */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const NAMTRIK_CONTENT_REGEX = new RegExp(
  `${CURATED_CULTURAL_PHRASES.map(escapeRegExp).join('|')}|[\\p{L}\\p{M}-]*[ɵƟ][\\p{L}\\p{M}-]*|(?<![\\p{L}\\p{M}])(?:${CURATED_CULTURAL_WORDS.map(escapeRegExp).join('|')})(?![\\p{L}\\p{M}])`,
  'u',
);

const BOLD_INNER_PATTERN = '([^\\s*](?:[^*\\n]*?[^\\s*])?)';
const ITALIC_INNER_PATTERN = '([^\\s_](?:[^_\\n]*?[^\\s_])?)';

const BOLD_MARKUP_PATTERN = `(?<!\\*)\\*\\*${BOLD_INNER_PATTERN}\\*\\*(?!\\*)`;
const EDITORIAL_MARKUP_PATTERN = `(?<![\\p{L}\\p{M}\\p{N}_])_${ITALIC_INNER_PATTERN}_(?![\\p{L}\\p{M}\\p{N}_])`;

const FULL_ITALIC_WRAPPER_REGEX = new RegExp(`^_${ITALIC_INNER_PATTERN}_$`, 'u');
const FULL_BOLD_WRAPPER_REGEX = new RegExp(`^\\*\\*${BOLD_INNER_PATTERN}\\*\\*$`, 'u');

const NAMTRIK_WORDS_PATTERN = `(?<![\\p{L}\\p{M}])(?:${CURATED_CULTURAL_PHRASES.map(escapeRegExp).join('|')}|[\\p{L}\\p{M}-]*[ɵƟ][\\p{L}\\p{M}-]*|${CURATED_CULTURAL_WORDS.map(escapeRegExp).join('|')})(?![\\p{L}\\p{M}])`;

const SPANISH_TOKEN_REGEX = new RegExp(
  `${BOLD_MARKUP_PATTERN}|${EDITORIAL_MARKUP_PATTERN}|(${NAMTRIK_WORDS_PATTERN})`,
  'gu',
);

const SPANISH_IN_BOLD_REGEX = new RegExp(
  `${EDITORIAL_MARKUP_PATTERN}|(${NAMTRIK_WORDS_PATTERN})`,
  'gu',
);

const NAMTRIK_EXPLICIT_REGEX = new RegExp(
  `${BOLD_MARKUP_PATTERN}|${EDITORIAL_MARKUP_PATTERN}`,
  'gu',
);

const NAMTRIK_EXPLICIT_IN_BOLD_REGEX = new RegExp(EDITORIAL_MARKUP_PATTERN, 'gu');

function classifyItalicSegment(
  inner: string,
  language: InlineTextLanguage,
  bold: boolean,
): NamtrikInlineSegment {
  if (language === 'spanish') {
    const isNamtrik = NAMTRIK_CONTENT_REGEX.test(inner);
    return {
      text: inner,
      kind: isNamtrik ? 'namtrik' : 'italic',
      isNamtrik,
      bold,
      italic: true,
    };
  }
  return {
    text: inner,
    kind: 'italic',
    isNamtrik: false,
    bold,
    italic: true,
  };
}

function tokenizePass(
  text: string,
  language: InlineTextLanguage,
  inBold: boolean,
): NamtrikInlineSegment[] {
  if (!text) {
    return [];
  }

  const regex =
    language === 'spanish'
      ? inBold
        ? SPANISH_IN_BOLD_REGEX
        : SPANISH_TOKEN_REGEX
      : inBold
        ? NAMTRIK_EXPLICIT_IN_BOLD_REGEX
        : NAMTRIK_EXPLICIT_REGEX;

  const segments: NamtrikInlineSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(regex)) {
    const rawMatched = match[0];
    const matchIndex = match.index ?? 0;

    if (matchIndex > lastIndex) {
      segments.push({
        text: text.slice(lastIndex, matchIndex),
        kind: 'plain',
        isNamtrik: false,
        bold: inBold,
        italic: false,
      });
    }

    const boldInner = inBold ? undefined : match[1];
    const italicInner = inBold ? match[1] : match[2];
    const namtrikWord = language === 'spanish' ? (inBold ? match[2] : match[3]) : undefined;

    if (boldInner !== undefined) {
      const fullItalic = FULL_ITALIC_WRAPPER_REGEX.exec(boldInner);
      if (fullItalic?.[1] !== undefined) {
        segments.push(classifyItalicSegment(fullItalic[1], language, true));
      } else {
        segments.push(...tokenizePass(boldInner, language, true));
      }
    } else if (italicInner !== undefined) {
      const fullBold = inBold ? null : FULL_BOLD_WRAPPER_REGEX.exec(italicInner);
      if (fullBold?.[1] !== undefined) {
        segments.push(classifyItalicSegment(fullBold[1], language, true));
      } else {
        segments.push(classifyItalicSegment(italicInner, language, inBold));
      }
    } else if (namtrikWord !== undefined) {
      segments.push({
        text: rawMatched,
        kind: 'namtrik',
        isNamtrik: true,
        bold: inBold,
        italic: true,
      });
    }

    lastIndex = matchIndex + rawMatched.length;
  }

  if (lastIndex < text.length) {
    segments.push({
      text: text.slice(lastIndex),
      kind: 'plain',
      isNamtrik: false,
      bold: inBold,
      italic: false,
    });
  }

  return segments;
}

/**
 * Splits prose into immutable segments supporting explicit `**bold**`, `_italic_`, and `**_bold+italic_**`
 * safely without HTML parsing.
 */
export function tokenizeNamtrikInline(
  text: string,
  language: InlineTextLanguage = 'spanish',
): ReadonlyArray<NamtrikInlineSegment> {
  return tokenizePass(text, language, false);
}

/**
 * Strips valid inline formatting markers (`**`, `_`, `**_`, `_**`) returning plain text
 * suitable for `aria-label`, `alt`, `title`, and non-visual metadata.
 */
export function stripInlineFormatting(text: string): string {
  if (!text) {
    return '';
  }
  return tokenizeNamtrikInline(text, 'namtrik')
    .map((segment) => segment.text)
    .join('');
}
