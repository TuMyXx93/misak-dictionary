import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VIDEOS } from '@/constants/assets';
import { VideoSection } from './VideoSection';

describe('VideoSection', () => {
  it('renderiza correctamente con fachada ligera inicial sin iframe montado (R-008)', () => {
    const { container } = render(<VideoSection />);

    const section = container.querySelector('section');
    expect(section).toBeInTheDocument();
    expect(container.querySelector('iframe')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Reproducir video: Recorrido del territorio Misak' }),
    ).toBeInTheDocument();
  });

  it('tiene el id "recorrido" y aria-labelledby para navegación y accesibilidad', () => {
    const { container } = render(<VideoSection />);

    const section = container.querySelector('section#recorrido');
    expect(section).toBeInTheDocument();
    expect(section).toHaveAttribute('aria-labelledby', 'recorrido-heading');

    const heading = container.querySelector('#recorrido-heading');
    expect(heading).toBeInTheDocument();
    expect(heading).toHaveClass('text-fluid-h2', 'text-white', 'font-display', 'font-bold');
    expect(heading).not.toHaveClass('text-primary');
  });

  it('monta el iframe de youtube-nocookie al pulsar el botón de fachada con los parámetros configurados', () => {
    const { container } = render(<VideoSection />);

    const playButton = screen.getByRole('button', {
      name: 'Reproducir video: Recorrido del territorio Misak',
    });
    fireEvent.click(playButton);

    const iframe = container.querySelector('iframe');
    expect(iframe).toBeInTheDocument();
    const src = iframe?.getAttribute('src') || '';

    expect(src).toContain('https://www.youtube-nocookie.com/embed/');
    expect(src).toContain(VIDEOS.RECORRIDO.ID);
    expect(src).toContain(`start=${VIDEOS.RECORRIDO.START_TIME}`);
    expect(src).toContain('autoplay=1');
    expect(src).toContain('controls=1');
    expect(src).toContain('rel=0');
    expect(iframe).toHaveAttribute('allowFullScreen');
    expect(iframe).toHaveAttribute('title', 'Recorrido del territorio Misak');
    expect(iframe).toHaveClass('rounded-lg', 'shadow-2xl');
  });

  it('aplica clases de capítulo scroll-mt-16 sin snap-start ni min-h-dvh (R-001)', () => {
    const { container } = render(<VideoSection />);

    const section = container.querySelector('section');
    expect(section).toHaveClass('scroll-mt-16', 'bg-background');
    expect(section).not.toHaveClass('snap-start', 'min-h-dvh');
  });

  it('el contenedor de video tiene aspect ratio 16:9', () => {
    const { container } = render(<VideoSection />);

    const videoContainer = container.querySelector('.aspect-video');
    expect(videoContainer).toBeInTheDocument();
  });

  it('tiene animación de framer-motion configurada', () => {
    const { container } = render(<VideoSection />);

    const motionDiv = container.querySelector('.max-w-4xl');
    expect(motionDiv).toBeInTheDocument();
  });
});
