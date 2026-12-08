import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScientificName } from './ScientificName';

describe('ScientificName', () => {
  it('envuelve el nombre científico completo en <i lang="la" className="italic">', () => {
    const samples = [
      'Allium sativum L.',
      'Nertera granadensis (Mutis ex L.f.) Druce',
      'Filicopsida',
      'Poáceas',
    ];

    for (const sample of samples) {
      const { container } = render(
        <ScientificName value={` ${sample} `} className="text-emerald-300" />,
      );
      const italics = Array.from(container.querySelectorAll('i'));
      expect(italics).toHaveLength(1);
      expect(italics[0]).toHaveAttribute('lang', 'la');
      expect(italics[0]).toHaveClass('italic', 'text-emerald-300');
      expect(italics[0].textContent).toBe(sample);
    }
  });

  it('retorna null cuando recibe una cadena vacía o solo espacios', () => {
    const { container } = render(<ScientificName value="   " />);
    expect(container.firstChild).toBeNull();
  });
});
