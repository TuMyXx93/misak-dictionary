import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXTS } from '@/constants/assets';
import { type GallerySymbolItem, SymbolFlipCard } from './SymbolFlipCard';

const MOCK_BANDERA_ITEM: GallerySymbolItem = {
  id: 1,
  url: '/brand/bandera-misak.png',
  webpUrl: '/brand/bandera-misak.webp',
  alt: 'Bandera oficial del Pueblo Misak',
  title: 'Bandera del pueblo Misak',
  subtitle: 'Magenta · Azul Piurek · Blanco · Negro Nupirau',
  containEmblem: true,
  details: TEXTS.GALLERY.IMAGES[0].details,
};

const MOCK_ESCUDO_ITEM: GallerySymbolItem = {
  id: 2,
  url: '/brand/escudo-misak.png',
  webpUrl: '/brand/escudo-misak.webp',
  alt: 'Escudo oficial del Resguardo Indígena de Guambia',
  title: 'Escudo del pueblo Misak',
  subtitle: 'Autoridad ancestral, territorio y palabra viva',
  containEmblem: true,
  details: TEXTS.GALLERY.IMAGES[1].details,
};

const MOCK_LOGO_ITEM: GallerySymbolItem = {
  id: 3,
  url: '/brand/equipo-linguistico-misak.svg',
  alt: 'Icono local del libro abierto del equipo lingüístico',
  title: 'Logo del equipo lingüístico Misak',
  subtitle: 'Investigación comunitaria Namtrik – Castellano',
  containEmblem: false,
};

describe('SymbolFlipCard — Tarjeta Interactiva con Volteo 3D (Spec 009 Enmienda 0.3.0)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('renderiza la cara frontal del emblema inicialmente con su título', () => {
    render(<SymbolFlipCard item={MOCK_BANDERA_ITEM} index={0} />);

    expect(screen.getByText('Bandera del pueblo Misak')).toBeInTheDocument();
    expect(screen.getByText('Ver significado')).toBeInTheDocument();
  });

  it('voltea la tarjeta al recibir clic o Enter y muestra el reverso informativo completo', () => {
    render(<SymbolFlipCard item={MOCK_BANDERA_ITEM} index={0} />);

    const card = screen.getByRole('button', { name: /Bandera del pueblo Misak/i });
    expect(card).toHaveAttribute('aria-expanded', 'false');

    // Activar volteo con clic
    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-expanded', 'true');

    // Verifica que el contenido detallado de la bandera esté visible
    expect(
      screen.getByText(/La bandera Guambiana está conformada por cuatro franjas horizontales/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nuestra Bandera Guambiana fue creada en 1\.980/i)).toBeInTheDocument();
  });

  it('el reverso del Escudo contiene los términos en Namtrik con grafema canónico U+0275 y <i lang="gum"> (R-019, Spec 021)', () => {
    const { container } = render(<SymbolFlipCard item={MOCK_ESCUDO_ITEM} index={1} />);

    const card = screen.getByRole('button', { name: /Escudo del pueblo Misak/i });
    fireEvent.click(card);

    // Términos Namtrik canónicos (Kɵtrak, Kausrɵ, Tsurɵpall, pishintɵ waramik, Nuisuik)
    expect(container.textContent).toMatch(/El fondo azul claro, es el Kɵtrak/i);
    expect(container.textContent).toMatch(/es el Kausrɵ/i);
    expect(container.textContent).toMatch(/La Bandera Tsurɵpall le da la vuelta/i);
    expect(container.textContent).toMatch(/el blanco es el pishintɵ waramik/i);
    expect(container.textContent).toMatch(/El Escudo es el Nuisuik/i);

    const namtrikItalics = Array.from(container.querySelectorAll('i[lang="gum"]')).map(
      (el) => el.textContent,
    );
    expect(namtrikItalics).toEqual(
      expect.arrayContaining(['Kɵtrak', 'Kausrɵ', 'Tsurɵpall', 'pishintɵ', 'Nuisuik']),
    );
  });

  it('cierra la tarjeta con Escape o botón de cierre y restaura foco al botón frontal sin anidar interactivos', () => {
    const { container } = render(<SymbolFlipCard item={MOCK_BANDERA_ITEM} index={0} />);

    // Sin anidamiento inválido: ningún <article role="button"> ni <button> dentro de <button>
    expect(container.querySelector('article[role="button"]')).toBeNull();
    expect(container.querySelector('button button')).toBeNull();

    const card = screen.getByRole('button', { name: /Bandera del pueblo Misak/i });
    card.focus();
    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-expanded', 'true');

    const closeBtn = screen.getByLabelText('Volver al emblema');
    expect(closeBtn).toHaveFocus();
    expect(closeBtn.className).toContain('min-h-[48px]');

    // Cerrar con Escape restaura foco al botón frontal
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(card).toHaveAttribute('aria-expanded', 'false');
    expect(card).toHaveFocus();

    // Volver a abrir y cerrar con el botón de la X restaura foco al botón frontal
    fireEvent.click(card);
    expect(closeBtn).toHaveFocus();
    fireEvent.click(closeBtn);
    expect(card).toHaveAttribute('aria-expanded', 'false');
    expect(card).toHaveFocus();
  });

  it('la tarjeta del Logo sin details permanece estática y no tiene botón de volteo (R-020)', () => {
    render(<SymbolFlipCard item={MOCK_LOGO_ITEM} index={2} />);

    expect(screen.getByText('Logo del equipo lingüístico Misak')).toBeInTheDocument();
    expect(screen.queryByText('Ver significado')).toBeNull();
    expect(screen.queryByRole('button', { name: /Logo del equipo lingüístico Misak/i })).toBeNull();
  });
});
