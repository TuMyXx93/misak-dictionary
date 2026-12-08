import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NamtrikInlineText } from './NamtrikInlineText';

describe('NamtrikInlineText', () => {
  it('envuelve palabras Namtrik en <i lang="gum"> y cursivas _texto_ no Namtrik en <i class="italic">', () => {
    const { container } = render(
      <p>
        <NamtrikInlineText text="El pueblo Misak habla namtrik en Guambía sobre _pishau_, _Verbena officinalis_ y pɵshik." />
      </p>,
    );

    const gumItalics = Array.from(container.querySelectorAll('i[lang="gum"]'));
    expect(gumItalics.map((el) => el.textContent)).toEqual([
      'Misak',
      'namtrik',
      'pishau',
      'pɵshik',
    ]);
    for (const el of gumItalics) {
      expect(el).toHaveClass('font-namtrik', 'italic');
    }

    const neutralItalics = Array.from(container.querySelectorAll('i:not([lang])'));
    expect(neutralItalics.map((el) => el.textContent)).toEqual(['Verbena officinalis']);
    expect(neutralItalics[0]).toHaveClass('italic');
    expect(neutralItalics[0]).not.toHaveClass('font-namtrik');

    expect(container.textContent).toBe(
      'El pueblo Misak habla namtrik en Guambía sobre pishau, Verbena officinalis y pɵshik.',
    );
  });

  it('escapa etiquetas HTML como texto seguro sin dangerouslySetInnerHTML', () => {
    const { container } = render(
      <p>
        <NamtrikInlineText text='Misak <img src="x" onerror="alert(1)">' />
      </p>,
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('i[lang="gum"]')?.textContent).toBe('Misak');
    expect(container.textContent).toContain('<img src="x" onerror="alert(1)">');
  });
});
