import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Term } from '@/types/semanticField';
import { TermList } from './TermList';

const mockTerms: Term[] = [
  { id: 't1', misak: 'Sruik', spanish: 'Olla de barro' },
  { id: 't2', misak: 'Pɵta', spanish: 'Plato hondo' },
];

describe('TermList', () => {
  it('renders all terms', () => {
    render(<TermList terms={mockTerms} />);
    expect(screen.getByText('Sruik')).toBeInTheDocument();
    expect(screen.getByText('Plato hondo')).toBeInTheDocument();
  });

  it('renders multiple terms', () => {
    render(<TermList terms={mockTerms} />);
    expect(screen.getAllByText('Sruik')).toHaveLength(1);
    expect(screen.getByText('Pɵta')).toBeInTheDocument();
  });

  it('renders empty list without crashing', () => {
    render(<TermList terms={[]} />);
    expect(screen.queryByText('Sruik')).not.toBeInTheDocument();
  });

  it('renderiza de inmediato sin staggerChildren ni opacity:0 oculto aplicando .misak-term-row-item y #term-{id} (Spec 020 T-015 / R-007)', () => {
    const manyTerms: Term[] = Array.from({ length: 143 }, (_, idx) => ({
      id: String(idx + 1),
      misak: `Termino ${idx + 1}`,
      spanish: `Glosa ${idx + 1}`,
    }));

    const { container } = render(<TermList terms={manyTerms} />);
    const rows = container.querySelectorAll('.misak-term-row-item');
    expect(rows).toHaveLength(143);
    expect(container.querySelector('#term-1')).toBeInTheDocument();
    expect(container.querySelector('#term-143')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('opacity: 0');
  });
});
