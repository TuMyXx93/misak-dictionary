/**
 * Determinista Unicode tokenizer for wrapping Namtrik and ratified cultural terms
 * inside Spanish prose as `<i lang="gum">` without using raw HTML or dangerouslySetInnerHTML.
 *
 * Spec 021 R-003 (cultural-gate ratified):
 * - Captures `_término_` markup without underscores: renders `<i lang="gum">` (`kind: 'namtrik'`) when the inner
 *   text carries `ɵ`/`Ɵ` or ratified Namtrik vocabulary, and `<i class="italic">` (`kind: 'italic'`) for other
 *   non-Namtrik italics in prose (e.g. secondary Latin names `_Verbena officinalis_`), ignoring `snake_case`.
 * - Automatically captures words carrying exclusive Namtrik barred-O graphemes (`ɵ` / `Ɵ`).
 * - Matches curated cultural vocabulary (`CURATED_CULTURAL_WORDS` / `CURATED_CULTURAL_PHRASES`) as a
 *   transitional bridge for the plain-text C1–C6 corpus already stored in Neon. Permanent path for C7+:
 *   preserve OOXML `<r><rPr><i/></rPr>` runs as `_texto_` in `ooxmlWorkbookReader.ts` and author `_texto_` in `/admin`.
 * - Explicitly excludes `Guambía`, Andean Spanish loanwords (`jigra`, `chumbe`, `anaco`, `tulpa`),
 *   and isolated ambiguous particles (`pi`, `pura`, `taita`).
 */

export type InlineTextSegmentKind = 'plain' | 'namtrik' | 'italic';

export interface NamtrikInlineSegment {
  readonly text: string;
  readonly kind: InlineTextSegmentKind;
  readonly isNamtrik: boolean;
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const NAMTRIK_CONTENT_REGEX = new RegExp(
  `${CURATED_CULTURAL_PHRASES.map(escapeRegExp).join('|')}|[\\p{L}\\p{M}-]*[ɵƟ][\\p{L}\\p{M}-]*|(?<![\\p{L}\\p{M}])(?:${CURATED_CULTURAL_WORDS.map(escapeRegExp).join('|')})(?![\\p{L}\\p{M}])`,
  'u',
);

const EDITORIAL_MARKUP_PATTERN =
  '(?<![\\p{L}\\p{M}\\p{N}_])_(\\S(?:[^_\\n]*?\\S)?)_(?![\\p{L}\\p{M}\\p{N}_])';

const NAMTRIK_WORDS_PATTERN = `(?<![\\p{L}\\p{M}])(?:${CURATED_CULTURAL_PHRASES.map(escapeRegExp).join('|')}|[\\p{L}\\p{M}-]*[ɵƟ][\\p{L}\\p{M}-]*|${CURATED_CULTURAL_WORDS.map(escapeRegExp).join('|')})(?![\\p{L}\\p{M}])`;

const NAMTRIK_TOKEN_REGEX = new RegExp(
  `${EDITORIAL_MARKUP_PATTERN}|${NAMTRIK_WORDS_PATTERN}`,
  'gu',
);

/**
 * Splits Spanish/bilingual prose into immutable segments marking Namtrik (`kind: 'namtrik'`)
 * and explicit non-Namtrik italics (`kind: 'italic'`) safely without HTML parsing.
 */
export function tokenizeNamtrikInline(text: string): ReadonlyArray<NamtrikInlineSegment> {
  if (!text) {
    return [];
  }

  const segments: NamtrikInlineSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(NAMTRIK_TOKEN_REGEX)) {
    const rawMatched = match[0];
    const editorialInner = match[1];
    const matchIndex = match.index ?? 0;

    if (matchIndex > lastIndex) {
      segments.push({
        text: text.slice(lastIndex, matchIndex),
        kind: 'plain',
        isNamtrik: false,
      });
    }

    if (editorialInner !== undefined) {
      const hasNamtrikContent = NAMTRIK_CONTENT_REGEX.test(editorialInner);
      const kind: InlineTextSegmentKind = hasNamtrikContent ? 'namtrik' : 'italic';
      segments.push({
        text: editorialInner,
        kind,
        isNamtrik: hasNamtrikContent,
      });
    } else {
      segments.push({
        text: rawMatched,
        kind: 'namtrik',
        isNamtrik: true,
      });
    }

    lastIndex = matchIndex + rawMatched.length;
  }

  if (lastIndex < text.length) {
    segments.push({
      text: text.slice(lastIndex),
      kind: 'plain',
      isNamtrik: false,
    });
  }

  return segments;
}
