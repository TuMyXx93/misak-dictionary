import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LazyImage } from './LazyImage';

// Mock del hook useLazyImage
vi.mock('@/hooks/useLazyImage', () => ({
  useLazyImage: vi.fn(() => ({
    imageSrc: 'test-image.jpg',
    isLoaded: true,
    imgRef: { current: null },
  })),
}));

describe('LazyImage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza correctamente con props básicas', () => {
    render(<LazyImage src="test.jpg" alt="Test Image" />);

    const img = screen.getByAltText('Test Image');
    expect(img).toBeInTheDocument();
  });

  it('aplica clases CSS adicionales', () => {
    const { container } = render(
      <LazyImage src="test.jpg" alt="Test Image" className="custom-class" />,
    );

    const wrapper = container.querySelector('.custom-class');
    expect(wrapper).toBeInTheDocument();
  });

  it('muestra la imagen cuando está cargada', () => {
    render(<LazyImage src="test.jpg" alt="Test Image" />);

    // Esperar a que la imagen sin priority siga sin animate-pulse ni ocultación al preload scanner
    expect(document.querySelector('.animate-pulse')).toBeNull();
    const img = screen.getByAltText('Test Image');
    expect(img).toHaveAttribute('src', 'test-image.jpg');
    expect(img).toHaveClass('opacity-100');
  });

  it('pasa props adicionales a motion.img', () => {
    render(<LazyImage src="test.jpg" alt="Test Image" data-testid="lazy-img" />);

    const img = screen.getByTestId('lazy-img');
    expect(img).toBeInTheDocument();
  });

  it('soporta srcSet y sizes en img', () => {
    render(
      <LazyImage
        src="test.jpg"
        alt="Test Image"
        srcSet="test-320.jpg 320w, test-640.jpg 640w"
        sizes="(max-width: 600px) 100vw, 50vw"
      />,
    );

    const img = screen.getByAltText('Test Image');
    expect(img).toHaveAttribute('srcset', 'test-320.jpg 320w, test-640.jpg 640w');
    expect(img).toHaveAttribute('sizes', '(max-width: 600px) 100vw, 50vw');
  });

  it('renderiza <picture> con WebP cuando se provee webpSrc', () => {
    const { container } = render(
      <LazyImage
        src="test.jpg"
        alt="Test Image"
        webpSrc="test.webp"
        srcSet="test-320.jpg 320w, test-640.jpg 640w"
        webpSrcSet="test-320.webp 320w, test-640.webp 640w"
        sizes="(max-width: 600px) 100vw, 50vw"
      />,
    );

    const picture = container.querySelector('picture');
    const source = container.querySelector('source[type="image/webp"]');
    const img = screen.getByAltText('Test Image');

    expect(picture).toBeInTheDocument();
    expect(source).toBeInTheDocument();
    expect(source).toHaveAttribute('srcset', 'test-320.webp 320w, test-640.webp 640w');
    expect(img).toHaveAttribute('srcset', 'test-320.jpg 320w, test-640.jpg 640w');
  });

  it('usa fit="cover" por defecto y soporta fit="contain" con imgClassName y dimensiones en <img>', () => {
    const { container, rerender } = render(<LazyImage src="test.jpg" alt="Cover Image" />);

    const coverImg = screen.getByAltText('Cover Image');
    expect(coverImg).toHaveClass('object-cover', 'w-full', 'h-full');
    expect(container.firstElementChild).toHaveClass('overflow-hidden');

    rerender(
      <LazyImage
        src="test.jpg"
        alt="Contain Image"
        fit="contain"
        className="wrapper-contain"
        imgClassName="misak-lightbox-img rounded-lg"
        width={800}
        height={800}
      />,
    );

    const wrapper = container.querySelector('.wrapper-contain');
    const containImg = screen.getByAltText('Contain Image');
    expect(wrapper).toHaveClass(
      'flex',
      'items-center',
      'justify-center',
      'max-w-full',
      'max-h-full',
    );
    expect(wrapper).not.toHaveClass('overflow-hidden');
    expect(containImg).toHaveClass(
      'object-contain',
      'max-w-full',
      'max-h-full',
      'w-auto',
      'h-auto',
    );
    expect(containImg).toHaveClass('misak-lightbox-img', 'rounded-lg');
    expect(containImg).not.toHaveClass('object-cover');
    expect(containImg).toHaveAttribute('width', '800');
    expect(containImg).toHaveAttribute('height', '800');
  });

  it('propaga fit="contain", imgClassName y dimensiones intrínsecas dentro de <picture>', () => {
    const { container } = render(
      <LazyImage
        src="test.jpg"
        webpSrc="test.webp"
        alt="Picture Contain"
        fit="contain"
        imgClassName="picture-contain-img"
        width={640}
        height={640}
      />,
    );

    const picture = container.querySelector('picture');
    const img = screen.getByAltText('Picture Contain');

    expect(picture).toBeInTheDocument();
    expect(img).toHaveClass('object-contain', 'picture-contain-img');
    expect(img).not.toHaveClass('object-cover');
    expect(img).toHaveAttribute('width', '640');
    expect(img).toHaveAttribute('height', '640');
  });

  it('soporta priority=true para imagen LCP sin skeleton, con fetchpriority="high" y sin loading="lazy" (R-008)', () => {
    const { container } = render(
      <LazyImage
        priority
        src="hero-lcp.webp"
        alt="Territorio prioritario"
        width={1920}
        height={1080}
        loading="lazy"
      />,
    );

    const img = screen.getByAltText('Territorio prioritario');
    expect(img).toHaveAttribute('src', 'hero-lcp.webp');
    expect(img).toHaveAttribute('fetchpriority', 'high');
    expect(img).not.toHaveAttribute('loading', 'lazy');
    expect(container.querySelector('.animate-pulse')).toBeNull();
  });

  it('no renderiza .animate-pulse ni oculta atributos cuando isLoaded=false (Spec 020 T-015)', async () => {
    const { useLazyImage } = await import('@/hooks/useLazyImage');
    vi.mocked(useLazyImage).mockReturnValueOnce({
      imageSrc: '/api/media/u1/stream',
      shouldLoad: true,
      status: 'loading',
      isLoaded: false,
      isError: false,
      imgRef: { current: null },
      handleLoad: vi.fn(),
      handleError: vi.fn(),
    });

    const { container } = render(
      <LazyImage
        src="/api/media/u1/stream"
        webpSrcSet="/api/media/u1/stream?v=card_640&h=abcd1234 640w"
        alt="Cargando sin pulso"
      />,
    );

    expect(container.querySelector('.animate-pulse')).toBeNull();
    expect(container.querySelector('source[type="image/webp"]')).toHaveAttribute(
      'srcset',
      '/api/media/u1/stream?v=card_640&h=abcd1234 640w',
    );
    expect(screen.getByAltText('Cargando sin pulso')).toHaveAttribute('loading', 'lazy');
  });
});
