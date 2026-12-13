/**
 * FieldHero.test.tsx
 * Spec 015 (Enmienda v0.1.1 R-007) — Pruebas de foco programático limpio en h1 y tarjetas accesibles
 */

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { FieldHero } from './FieldHero';
import { MicrofieldCard } from './MicrofieldCard';
import { SubfieldCard } from './SubfieldCard';

describe('FieldHero y tarjetas de taxonomía (Spec 015 R-007 v0.1.1)', () => {
  it('mantiene tabIndex=-1 en <h1> y suprime el contorno blanco del navegador en foco programático', () => {
    render(
      <MemoryRouter>
        <FieldHero title="Illimera" subtitle="Las aves" description="Descripción del subcampo" />
      </MemoryRouter>,
    );

    const h1 = screen.getByRole('heading', { level: 1, name: 'Illimera' });
    expect(h1).toHaveAttribute('tabindex', '-1');
    expect(h1).toHaveClass('focus:outline-none', 'focus-visible:outline-none');

    h1.focus();
    expect(document.activeElement).toBe(h1);
  });

  it('aplica indicador :focus-visible magenta Misak en SubfieldCard y MicrofieldCard', () => {
    render(
      <MemoryRouter>
        <SubfieldCard
          fieldId="kau-ushamera"
          subfield={{
            id: 'illimera',
            name: 'Illimera',
            nameSpanish: 'Las aves',
            description: 'Aves del territorio',
            microfields: [],
          }}
        />
        <MicrofieldCard
          fieldId="kau-ushamera"
          subfieldId="illimera"
          microfield={{
            id: 'aves-paramo',
            name: 'Aves del páramo',
            description: 'Listado de aves',
            terms: [],
            subniveles: [],
          }}
        />
      </MemoryRouter>,
    );

    const subLink = screen.getByRole('link', { name: /Illimera/i });
    const microLink = screen.getByRole('link', { name: /Aves del páramo/i });

    for (const link of [subLink, microLink]) {
      expect(link).toHaveClass(
        'focus:outline-none',
        'focus-visible:outline-2',
        'focus-visible:outline-[#E52D6D]',
        'focus-visible:outline-offset-2',
      );
    }
  });

  it('cuando existe portada oculta SemanticFieldIcon, renderiza imagen LCP con fetchPriority="high" y abre lightbox (Spec 017 R-015)', () => {
    const { container } = render(
      <MemoryRouter>
        <FieldHero
          title="Ya"
          subtitle="La Casa"
          iconKey="house"
          portada={{
            id: '10',
            uuid: 'ya-portada-uuid',
            altText: 'Casa tradicional de Guambía',
            anchoPx: 1600,
            altoPx: 900,
            focalX: 40,
            focalY: 50,
            fallbackUrl: '/api/media/ya-portada-uuid/stream',
            variants: [],
            creditos: {
              autor: 'Mama Elena',
              variante: 'Guambía',
              licencia: 'Propiedad Intelectual Colectiva del Pueblo Misak',
              descripcionNamtrik: null,
              descripcionEspanol: null,
            },
          }}
        />
      </MemoryRouter>,
    );

    const img = container.querySelector('img[alt="Casa tradicional de Guambía"]');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('fetchpriority', 'high');
    expect(container.querySelector('.misak-hero-emblem')).toBeNull();
    expect(container.querySelector('.misak-field-icon')).toBeNull();
    expect(screen.getByText(/Foto: Mama Elena/i)).toBeInTheDocument();
  });

  it('renderiza formato inline en descriptionMisak de FieldHero, SubfieldCard y MicrofieldCard y limpia aria-label de portada (Spec 022 R-002)', () => {
    const { container } = render(
      <MemoryRouter>
        <FieldHero
          title="Ya"
          subtitle="La Casa"
          descriptionMisak="Nɵ **pɵshik** _kausrɵ_"
          portada={{
            id: '11',
            uuid: 'ya-portada-fmt',
            altText: 'Casa **ancestral** _Misak_',
            anchoPx: 1600,
            altoPx: 900,
            focalX: 50,
            focalY: 50,
            fallbackUrl: '/api/media/ya-portada-fmt/stream',
            variants: [],
            creditos: {
              autor: null,
              variante: null,
              licencia: 'Propiedad Intelectual Colectiva del Pueblo Misak',
              descripcionNamtrik: null,
              descripcionEspanol: null,
            },
          }}
        />
        <SubfieldCard
          fieldId="ya"
          subfield={{
            id: 'nakchak',
            name: 'Nakchak',
            description: 'Subcampo de prueba',
            descriptionMisak: 'Ya **kausrɵ**',
            microfields: [],
          }}
        />
        <MicrofieldCard
          fieldId="ya"
          subfieldId="nakchak"
          microfield={{
            id: 'fogon',
            name: 'Nakkuk',
            description: 'Microcampo de prueba',
            descriptionMisak: 'Nakkuk _pɵshik_',
            terms: [],
            subniveles: [],
          }}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('button', { name: 'Ampliar portada de Ya: Casa ancestral Misak' }),
    ).toBeInTheDocument();

    const gumParagraphs = Array.from(container.querySelectorAll('p[lang="gum"]'));
    expect(gumParagraphs).toHaveLength(3);
    expect(gumParagraphs[0]?.querySelector('strong')?.textContent).toBe('pɵshik');
    expect(gumParagraphs[0]?.querySelector('i:not([lang])')?.textContent).toBe('kausrɵ');
    expect(gumParagraphs[1]?.querySelector('strong')?.textContent).toBe('kausrɵ');
    expect(gumParagraphs[2]?.querySelector('i:not([lang])')?.textContent).toBe('pɵshik');
  });
});
