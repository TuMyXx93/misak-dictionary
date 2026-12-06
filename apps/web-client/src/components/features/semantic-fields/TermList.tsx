/**
 * TermList — Spec 001 / Spec 003 / Spec 020 (R-007)
 *
 * Renderizado inmediato de términos sin retardo acumulado de staggerChildren,
 * delegando la virtualización nativa en `content-visibility: auto` (`.misak-term-row-item`)
 * y preservando anclajes directos `#term-{id}` sin ocultar filas.
 */

import type { Term } from '@/types/semanticField';
import { TermRow } from './TermRow';

interface TermListProps {
  terms: Term[];
}

export const TermList = ({ terms }: TermListProps) => {
  return (
    <div className="space-y-3">
      {terms.map((term) => (
        <div key={term.id} className="misak-term-row-item">
          <TermRow term={term} />
        </div>
      ))}
    </div>
  );
};
