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

  it('en modo spanish combina negrita font-bold (700) con detección automática Namtrik sin usar font-semibold', () => {
    const { container } = render(
      <p>
        <NamtrikInlineText text="**El pueblo Misak** y **uso de pɵshik** con **_nota_** y **Guambía**" />
      </p>,
    );

    const strongs = Array.from(container.querySelectorAll('strong'));
    expect(strongs.length).toBeGreaterThanOrEqual(4);
    for (const strong of strongs) {
      expect(strong).toHaveClass('font-bold');
      expect(strong).not.toHaveClass('font-semibold');
    }

    const misakNode = container.querySelector('strong > i[lang="gum"]');
    expect(misakNode?.textContent).toBe('Misak');
    expect(misakNode).toHaveClass('font-namtrik', 'italic');

    const gumNodes = Array.from(container.querySelectorAll('strong > i[lang="gum"]')).map(
      (el) => el.textContent,
    );
    expect(gumNodes).toEqual(['Misak', 'pɵshik']);
    expect(container.querySelector('strong > i:not([lang])')?.textContent).toBe('nota');
    expect(container.textContent).toBe('El pueblo Misak y uso de pɵshik con nota y Guambía');
  });

  it('en modo namtrik aplica **, _ y **_ sin duplicar lang="gum"', () => {
    const { container } = render(
      <p lang="gum">
        <NamtrikInlineText text="Nɵ **pɵshik** _kausrɵ_ **_nakchak_** y Misak" language="namtrik" />
      </p>,
    );

    expect(container.querySelectorAll('i[lang="gum"]')).toHaveLength(0);
    expect(container.querySelector('strong')?.textContent).toBe('pɵshik');
    expect(container.querySelector('strong')).toHaveClass('font-bold');
    expect(container.querySelector('i')?.textContent).toBe('kausrɵ');
    expect(container.querySelector('strong > i')?.textContent).toBe('nakchak');
    expect(container.textContent).toBe('Nɵ pɵshik kausrɵ nakchak y Misak');
  });

  it('escapa etiquetas HTML como texto seguro sin dangerouslySetInnerHTML', () => {
    const { container } = render(
      <p>
        <NamtrikInlineText text='Misak **<img src="x" onerror="alert(1)">**' />
      </p>,
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('i[lang="gum"]')?.textContent).toBe('Misak');
    expect(container.textContent).toContain('<img src="x" onerror="alert(1)">');
  });
});
