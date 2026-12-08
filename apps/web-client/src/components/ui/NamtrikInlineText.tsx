/**
 * NamtrikInlineText — Spec 021 R-003
 *
 * Renderiza prosa descriptiva, glosas y notas culturales en español envolviendo
 * voces Namtrik y términos culturales ratificados en `<i lang="gum" className="font-namtrik italic">`,
 * y cursivas neutras `_texto_` sin voces Namtrik en `<i className="italic">`.
 * No utiliza `dangerouslySetInnerHTML`.
 */

import { Fragment } from 'react';
import { tokenizeNamtrikInline } from '@/utils/namtrikInlineTokenizer';

export interface NamtrikInlineTextProps {
  text: string;
}

export const NamtrikInlineText = ({ text }: NamtrikInlineTextProps) => {
  const segments = tokenizeNamtrikInline(text);
  if (segments.length === 0) {
    return null;
  }

  let offset = 0;
  return (
    <>
      {segments.map((segment) => {
        const key = `${offset}-${segment.kind}`;
        offset += segment.text.length;
        if (segment.kind === 'namtrik') {
          return (
            <i key={key} lang="gum" className="font-namtrik italic">
              {segment.text}
            </i>
          );
        }
        if (segment.kind === 'italic') {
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
