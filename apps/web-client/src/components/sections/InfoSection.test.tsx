import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TEXTS } from '@/constants/assets';
import { InfoSection } from './InfoSection';

describe('InfoSection', () => {
  it('renderiza correctamente', () => {
    render(<InfoSection />);

    const title = screen.getByText(TEXTS.INFO.TITLE);
    expect(title).toBeInTheDocument();
  });

  it('muestra el título correcto', () => {
    render(<InfoSection />);

    const title = screen.getByText('El Territorio como metáfora');
    expect(title).toBeInTheDocument();
    expect(title.tagName).toBe('H2');
  });

  it('muestra el contenido descriptivo completo con palabras Misak en cursiva', () => {
    const { container } = render(<InfoSection />);

    const paragraph = container.querySelector('#territorio-metafora p');
    expect(paragraph).toBeInTheDocument();
    expect(paragraph).toHaveTextContent(TEXTS.INFO.CONTENT);
    const italics = Array.from(container.querySelectorAll('i[lang="gum"]'));
    expect(italics.map((el) => el.textContent)).toEqual(['Misak', 'Misak', 'Misak']);
  });

  it('usa las constantes de texto correctamente', () => {
    const { container } = render(<InfoSection />);

    expect(screen.getByText(TEXTS.INFO.TITLE)).toBeInTheDocument();
    expect(container.querySelector('#territorio-metafora p')).toHaveTextContent(TEXTS.INFO.CONTENT);
  });

  it('aplica las clases de estilo correctas a la sección y región accesible', () => {
    const { container } = render(<InfoSection />);

    const section = container.querySelector('section');
    expect(section).toHaveClass('scroll-mt-16', 'bg-background');
    expect(section).not.toHaveClass('min-h-dvh', 'snap-start');
    expect(section).toHaveAttribute('aria-labelledby', 'info-heading');
    expect(section).toHaveAttribute('id', 'territorio-metafora');
  });

  it('aplica estilos de tipografía adecuados con escala fluida y contraste AAA (R-010, R-011)', () => {
    const { container } = render(<InfoSection />);

    const title = screen.getByText(TEXTS.INFO.TITLE);
    expect(title).toHaveClass('text-fluid-h2', 'font-display', 'font-bold', 'text-white');
    expect(title).not.toHaveClass('text-primary');

    const content = container.querySelector('#territorio-metafora p');
    expect(content).toHaveClass('text-lg', 'md:text-xl', 'text-gray-200');
  });

  it('tiene animación de framer-motion configurada', () => {
    const { container } = render(<InfoSection />);

    // El contenedor con motion.div debería existir
    const motionDiv = container.querySelector('.max-w-4xl');
    expect(motionDiv).toBeInTheDocument();
  });

  it('está centrado en la pantalla', () => {
    const { container } = render(<InfoSection />);

    const section = container.querySelector('section');
    expect(section).toHaveClass('flex', 'items-center', 'justify-center');
  });
});
