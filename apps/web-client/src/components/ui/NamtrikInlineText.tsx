/**
 * NamtrikInlineText — Spec 021 R-003 + Spec 022 R-001
 *
 * Renderiza prosa descriptiva, glosas y notas culturales soportando formato inline seguro
 * (`**negrita**`, `_cursiva_` y `**_negrita+cursiva_**`) sin `dangerouslySetInnerHTML`.
 * - En `language="spanish"` (por defecto): además envuelve voces Namtrik y términos culturales
 *   ratificados en `<i lang="gum" className="font-namtrik italic">`.
 * - En `language="namtrik"`: aplica únicamente marcado explícito dentro de contenedores `lang="gum"`
 *   sin duplicar `lang="gum"` ni disparar reglas de castellano.
 */

import { Fragment } from 'react';
import { type InlineTextLanguage, tokenizeNamtrikInline } from '@/utils/namtrikInlineTokenizer';

export interface NamtrikInlineTextProps {
  text: string;
  language?: InlineTextLanguage;
}

export const NamtrikInlineText = ({ text, language = 'spanish' }: NamtrikInlineTextProps) => {
  const segments = tokenizeNamtrikInline(text, language);
  if (segments.length === 0) {
    return null;
  }

  let offset = 0;
  return (
    <>
      {segments.map((segment) => {
        const key = `${offset}-${segment.kind}-${segment.bold ? 'b' : ''}${segment.italic ? 'i' : ''}`;
        offset += segment.text.length;

        if (segment.isNamtrik) {
          const italicNode = (
            <i lang="gum" className="font-namtrik italic">
              {segment.text}
            </i>
          );
          return segment.bold ? (
            <strong key={key} className="font-bold">
              {italicNode}
            </strong>
          ) : (
            <Fragment key={key}>{italicNode}</Fragment>
          );
        }

        if (segment.bold && segment.italic) {
          return (
            <strong key={key} className="font-bold">
              <i className="italic">{segment.text}</i>
            </strong>
          );
        }

        if (segment.bold) {
          return (
            <strong key={key} className="font-bold">
              {segment.text}
            </strong>
          );
        }

        if (segment.italic) {
          return (
            <i key={key} className="italic">
              {segment.text}
            </i>
          );
        }

        return <Fragment key={key}>{segment.text}</Fragment>;
      })}
    </>
  );
};
