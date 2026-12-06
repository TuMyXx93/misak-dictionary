import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LazyImage } from './LazyImage';

describe('LazyImage — Preload scanner inmediato y eventos reales onLoad / onError (Spec 020 R-007)', () => {
  afterEach(() => {
    cleanup();
  });

  it('expone src y <source srcSet> inmediatamente sin esperar IntersectionObserver, sin animate-pulse, y responde a onLoad/onError reales', () => {
    const onLoadComplete = vi.fn();
    const onErrorFallback = vi.fn();

    const { container } = render(
      <LazyImage
        src="/api/media/uuid-1/stream"
        webpSrc="/api/media/uuid-1/stream?v=card_640&h=abcd1234"
        alt="Tejido ancestral"
        fit="contain"
        objectPosition="50% 30%"
        onLoadComplete={onLoadComplete}
        onErrorFallback={onErrorFallback}
        fallback={<div data-testid="custom-fallback">Sin imagen</div>}
      />,
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).not.toContain('min-w-[140px]');
    expect(container.querySelector('.animate-pulse')).toBeNull();

    const source = container.querySelector('source[type="image/webp"]');
    expect(source).toHaveAttribute('srcset', '/api/media/uuid-1/stream?v=card_640&h=abcd1234');

    const img = screen.getByAltText('Tejido ancestral');
    expect(img).toHaveAttribute('src', '/api/media/uuid-1/stream');
    expect(img).toHaveClass('opacity-0');
    expect(img).toHaveStyle({ objectPosition: '50% 30%' });
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');

    // Solo onLoad real marca loaded (opacity-100)
    fireEvent.load(img);
    expect(onLoadComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByAltText('Tejido ancestral')).toHaveClass('opacity-100');

    // Al fallar onError, renderiza fallback determinista sin <img> roto
    fireEvent.error(screen.getByAltText('Tejido ancestral'));
    expect(onErrorFallback).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('custom-fallback')).toBeInTheDocument();
    expect(screen.queryByAltText('Tejido ancestral')).toBeNull();
  });
});
