/**
 * CulturalMediaLightbox.test.tsx — Spec 007
 *
 * Tests unitarios para el visor modal CulturalMediaLightbox (R-011):
 * - Cumplimiento WAI-ARIA (role="dialog", aria-modal="true").
 * - Comportamiento de cierre con Escape, backdrop y botón.
 * - Exhibición de créditos culturales comunitarios.
 */

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type CulturalMediaItem, CulturalMediaLightbox } from './CulturalMediaLightbox';

// Mock de LazyImage para aislar el test del diálogo
vi.mock('./LazyImage', () => ({
  LazyImage: ({
    src,
    webpSrcSet,
    sizes,
    priority,
    alt,
    className,
    imgClassName,
    fit,
    width,
    height,
  }: {
    src: string;
    webpSrcSet?: string;
    sizes?: string;
    priority?: boolean;
    alt: string;
    className?: string;
    imgClassName?: string;
    fit?: string;
    width?: number;
    height?: number;
  }) => (
    <img
      src={src}
      alt={alt}
      className={imgClassName ?? className}
      data-wrapper-class={className}
      data-fit={fit}
      data-webp-srcset={webpSrcSet}
      data-sizes={sizes}
      data-priority={priority ? 'true' : 'false'}
      width={width}
      height={height}
      data-testid="lightbox-image"
    />
  ),
}));

vi.mock('./AudioPlayButton', () => ({
  AudioPlayButton: ({ src, label }: { src: string; label?: string }) => (
    <button type="button" data-testid="audio-play-button" aria-label={label ?? 'Reproducir audio'}>
      {src}
    </button>
  ),
}));

describe('CulturalMediaLightbox', () => {
  const sampleMedia: CulturalMediaItem = {
    src: '/api/media/uuid-img-1/stream',
    alt: 'Sombrero tradicional Misak (Tampal)',
    descripcionEspanol: 'Prenda tradicional elaborada en lana virgen.',
    descripcionNamtrik: 'Tampal k+shk+',
    autor: 'Mama Rosa',
    variante: 'Guambía Central',
    licencia: 'Propiedad Intelectual Colectiva del Pueblo Misak',
  };

  const mockOnClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('no renderiza contenido cuando isOpen es false', () => {
    render(<CulturalMediaLightbox isOpen={false} onClose={mockOnClose} media={sampleMedia} />);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renderiza <dialog> nativo portaleado a document.body sin role/aria-modal redundantes (v0.7.1)', () => {
    const { container } = render(
      <div className="misak-term-row-item">
        <CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={sampleMedia} />
      </div>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeDefined();
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog).not.toHaveAttribute('role');
    expect(dialog).not.toHaveAttribute('aria-modal');
    expect(dialog).toHaveAttribute('closedby', 'any');
    expect(dialog.getAttribute('aria-label')).toBe(
      'Ilustración cultural: Sombrero tradicional Misak (Tampal)',
    );
    expect(dialog.parentElement).toBe(document.body);
    expect(container.querySelector('dialog')).toBeNull();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('llama a onClose al presionar la tecla Escape', () => {
    render(<CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={sampleMedia} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('llama a onClose al pulsar el botón de cierre accesible', () => {
    render(<CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={sampleMedia} />);

    const closeButton = screen.getByRole('button', {
      name: 'Cerrar visor de imagen cultural',
    });
    expect(closeButton.className).toContain('min-w-[48px]');
    expect(closeButton.className).toContain('min-h-[48px]');

    fireEvent.click(closeButton);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('llama a onClose al hacer clic en el backdrop', () => {
    render(<CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={sampleMedia} />);

    const dialogBackdrop = screen.getByRole('dialog');
    fireEvent.click(dialogBackdrop);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('muestra correctamente la ficha de metadatos culturales y licencia colectiva', () => {
    render(<CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={sampleMedia} />);

    expect(screen.getByText('«Tampal k+shk+»')).toBeDefined();
    expect(screen.getByText('Prenda tradicional elaborada en lana virgen.')).toBeDefined();
    expect(screen.getByText('Mama Rosa')).toBeDefined();
    expect(screen.getByText('Guambía Central')).toBeDefined();
    expect(screen.getByText('Propiedad Intelectual Colectiva del Pueblo Misak')).toBeDefined();
  });

  it('soporta tipo video con subtítulos accesibles y etiquetas correspondientes', () => {
    const videoMedia: CulturalMediaItem = {
      src: '/media/video.mp4',
      tipo: 'video',
      alt: 'Danza Misak',
      metadata: { captionsUrl: '/captions/danza.vtt' },
    };

    render(<CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={videoMedia} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Video cultural: Danza Misak');
    expect(screen.getByRole('button', { name: 'Cerrar visor multimedia cultural' })).toBeDefined();
    const video = dialog.querySelector('video');
    expect(video).toBeDefined();
    const track = dialog.querySelector('track');
    expect(track?.getAttribute('src')).toBe('/captions/danza.vtt');
  });

  it('soporta tipo audio y fallback sin texto alternativo', () => {
    const audioMedia: CulturalMediaItem = {
      src: '/media/canto.mp3',
      tipo: 'audio',
      alt: 'Canto Ancestral',
    };

    const { unmount } = render(
      <CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={audioMedia} />,
    );
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(
      'Recurso cultural: Canto Ancestral',
    );
    unmount();

    const noAltMedia: CulturalMediaItem = {
      src: '/media/sin-alt.jpg',
      tipo: 'imagen',
      alt: '',
    };
    render(<CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={noAltMedia} />);
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(
      'Visor de ilustración cultural',
    );
  });

  it('no cierra el modal al hacer clic en el contenido interior, ignora arrastre desde panel al backdrop y gestiona foco con triggerRef', () => {
    const triggerBtn = document.createElement('button');
    document.body.appendChild(triggerBtn);
    const triggerRef = { current: triggerBtn };

    const { rerender } = render(
      <CulturalMediaLightbox
        isOpen={true}
        onClose={mockOnClose}
        media={sampleMedia}
        triggerRef={triggerRef}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const closeBtn = screen.getByRole('button', { name: 'Cerrar visor de imagen cultural' });
    if (closeBtn.parentElement) {
      fireEvent.click(closeBtn.parentElement); // clic en contenedor, no en backdrop directo
    }
    expect(mockOnClose).not.toHaveBeenCalled();

    // Arrastre que inicia dentro del panel y suelta sobre el backdrop no debe cerrar
    fireEvent.pointerDown(closeBtn);
    fireEvent.click(dialog);
    expect(mockOnClose).not.toHaveBeenCalled();

    // Focus trap test con Tab
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: false });
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });

    // Cerrar y verificar restauración de foco
    rerender(
      <CulturalMediaLightbox
        isOpen={false}
        onClose={mockOnClose}
        media={sampleMedia}
        triggerRef={triggerRef}
      />,
    );
    expect(document.activeElement).toBe(triggerBtn);
    document.body.removeChild(triggerBtn);
  });

  it('usa layout flex sin scroll espurio en stage, fit="contain" en LazyImage y cabecera/pie shrink-0 portaleado fuera del contenedor padre', () => {
    const { container, baseElement } = render(
      <div className="misak-term-row-item">
        <CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={sampleMedia} />
      </div>,
    );

    expect(container.querySelector('.misak-lightbox-panel')).toBeNull();
    const panel = baseElement.querySelector('.misak-lightbox-panel');
    const header = baseElement.querySelector('.misak-lightbox-header');
    const stage = baseElement.querySelector('.misak-lightbox-stage');
    const footer = baseElement.querySelector('.misak-lightbox-footer');
    const title = screen.getByRole('heading', { level: 2 });
    const img = screen.getByTestId('lightbox-image');

    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute('data-has-descriptions', 'true');
    expect(header).toHaveClass('shrink-0');
    expect(title).not.toHaveClass('truncate');
    expect(stage).toHaveClass('flex-1', 'min-h-0', 'overflow-hidden');
    expect(footer).toHaveClass('shrink-0');
    expect(footer?.querySelector('.border-t')).toBeInTheDocument();
    expect(img).toHaveAttribute('data-fit', 'contain');
    expect(img).toHaveClass('misak-lightbox-img');
  });

  it('omite el divisor interno redundante cuando solo existe licencia y mantiene visible el pie', () => {
    const licenseOnlyMedia: CulturalMediaItem = {
      src: '/api/media/uuid-atuall/stream',
      tipo: 'imagen',
      alt: 'Atuall',
      licencia: 'Propiedad Intelectual Colectiva del Pueblo Misak',
    };

    const { baseElement } = render(
      <CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={licenseOnlyMedia} />,
    );

    const panel = baseElement.querySelector('.misak-lightbox-panel');
    const footer = baseElement.querySelector('.misak-lightbox-footer');

    expect(panel).not.toHaveAttribute('data-has-descriptions', 'true');
    expect(footer).toBeInTheDocument();
    expect(footer?.querySelector('.border-t')).toBeNull();
    expect(
      screen.getByText('Propiedad Intelectual Colectiva del Pueblo Misak'),
    ).toBeInTheDocument();
  });

  it('envuelve el reproductor de video con .misak-lightbox-video dentro del stage', () => {
    const videoMedia: CulturalMediaItem = {
      src: '/media/video.mp4',
      tipo: 'video',
      alt: 'Danza Misak',
    };

    const { baseElement } = render(
      <CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={videoMedia} />,
    );

    const stage = baseElement.querySelector('.misak-lightbox-stage');
    const videoWrapper = stage?.querySelector('.misak-lightbox-video');
    expect(videoWrapper).toBeInTheDocument();
    expect(videoWrapper?.querySelector('video')).toBeInTheDocument();
  });

  it('soporta navegación multi-ítem con botones ≥48px, flechas de teclado y contador N / M (Spec 017 T-028)', () => {
    const items: CulturalMediaItem[] = [
      { ...sampleMedia, uuid: 'u1', alt: 'Foto 1 — Territorio' },
      { ...sampleMedia, uuid: 'u2', alt: 'Foto 2 — Páramo' },
    ];

    const originalShowModal = HTMLDialogElement.prototype.showModal;
    const originalClose = HTMLDialogElement.prototype.close;
    const showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
    HTMLDialogElement.prototype.showModal = showModalSpy;
    HTMLDialogElement.prototype.close = closeSpy;

    try {
      render(
        <CulturalMediaLightbox
          isOpen={true}
          onClose={mockOnClose}
          media={items[0] ?? null}
          items={items}
          initialIndex={0}
        />,
      );

      expect(showModalSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText('1 / 2')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Foto 1 — Territorio' })).toBeInTheDocument();

      const nextBtn = screen.getByRole('button', { name: 'Elemento siguiente' });
      const prevBtn = screen.getByRole('button', { name: 'Elemento anterior' });
      expect(nextBtn.className).toContain('min-w-[48px]');
      expect(prevBtn.className).toContain('min-h-[48px]');

      fireEvent.click(nextBtn);
      expect(screen.getByText('2 / 2')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Foto 2 — Páramo' })).toBeInTheDocument();

      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      expect(screen.getByText('1 / 2')).toBeInTheDocument();

      expect(closeSpy).not.toHaveBeenCalled();
      expect(mockOnClose).not.toHaveBeenCalled();
      expect(showModalSpy).toHaveBeenCalledTimes(1);
    } finally {
      HTMLDialogElement.prototype.showModal = originalShowModal;
      HTMLDialogElement.prototype.close = originalClose;
    }
  });

  it('propaga webpSrcSet, sizes y priority=true al visor LazyImage y cae limpiamente sin webpSrcSet (Spec 020 T-014)', () => {
    const versionedMedia: CulturalMediaItem = {
      ...sampleMedia,
      src: '/api/media/uuid-img-1/stream?v=medium_1024&h=abcd1234',
      webpSrcSet:
        '/api/media/uuid-img-1/stream?v=card_640&h=11112222 640w, /api/media/uuid-img-1/stream?v=medium_1024&h=abcd1234 1024w',
    };

    const { rerender } = render(
      <CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={versionedMedia} />,
    );

    const img = screen.getByTestId('lightbox-image');
    expect(img).toHaveAttribute('src', '/api/media/uuid-img-1/stream?v=medium_1024&h=abcd1234');
    expect(img).toHaveAttribute(
      'data-webp-srcset',
      '/api/media/uuid-img-1/stream?v=card_640&h=11112222 640w, /api/media/uuid-img-1/stream?v=medium_1024&h=abcd1234 1024w',
    );
    expect(img).toHaveAttribute('data-sizes', '(max-width: 768px) 92vw, 896px');
    expect(img).toHaveAttribute('data-priority', 'true');

    rerender(<CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={sampleMedia} />);
    const fallbackImg = screen.getByTestId('lightbox-image');
    expect(fallbackImg).toHaveAttribute('src', '/api/media/uuid-img-1/stream');
    expect(fallbackImg).not.toHaveAttribute('data-webp-srcset');
    expect(fallbackImg).not.toHaveAttribute('data-sizes');
  });

  it('renderiza formato inline en descripcionNamtrik y limpia marcadores en aria-label/alt (Spec 022 R-002)', () => {
    const formattedMedia: CulturalMediaItem = {
      src: '/api/media/uuid-fmt/stream',
      alt: 'Tejido **tradicional** _Misak_',
      descripcionEspanol: 'Explicación **general** en _castellano_',
      descripcionNamtrik: 'Nɵ **pɵshik** _kausrɵ_',
    };

    const { container } = render(
      <CulturalMediaLightbox isOpen={true} onClose={mockOnClose} media={formattedMedia} />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-label', 'Ilustración cultural: Tejido tradicional Misak');
    expect(screen.getByRole('heading', { name: 'Tejido tradicional Misak' })).toBeInTheDocument();

    const namtrikLine = document.body.querySelector('p[lang="gum"]');
    expect(namtrikLine?.querySelector('strong')?.textContent).toBe('pɵshik');
    expect(namtrikLine?.querySelector('i:not([lang])')?.textContent).toBe('kausrɵ');
    expect(container.querySelector('dialog')).toBeNull();
  });
});
