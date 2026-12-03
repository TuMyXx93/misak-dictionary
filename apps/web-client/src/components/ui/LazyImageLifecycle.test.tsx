import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LazyImage } from './LazyImage';

describe('LazyImage — Ciclo real IntersectionObserver / onLoad / onError (Spec 017 R-004)', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('no marca loaded al intersectar ni descarga <source> hasta que intersecta y dispara onLoad/onError reales', () => {
    let observerCallback: IntersectionObserverCallback | undefined;
    const unobserve = vi.fn();
    const disconnect = vi.fn();

    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe = vi.fn();
      unobserve = unobserve;
      disconnect = disconnect;
      takeRecords = vi.fn(() => []);
      root = null;
      rootMargin = '100px';
      thresholds = [0];
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    const onLoadComplete = vi.fn();
    const onErrorFallback = vi.fn();

    const { container } = render(
      <LazyImage
        src="/api/media/uuid-1/stream"
        webpSrc="/api/media/uuid-1/stream?v=card_640"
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

    const sourceBefore = container.querySelector('source[type="image/webp"]');
    expect(sourceBefore).not.toHaveAttribute('srcset');

    const imgBefore = screen.getByAltText('Tejido ancestral');
    expect(imgBefore).toHaveClass('opacity-0');
    expect(imgBefore).toHaveStyle({ objectPosition: '50% 30%' });
    expect(imgBefore).toHaveAttribute('loading', 'lazy');

    // Simular intersección con viewport: activa src/srcset pero aún sigue en estado loading
    act(() => {
      observerCallback?.(
        [{ isIntersecting: true, target: imgBefore } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    const sourceAfter = container.querySelector('source[type="image/webp"]');
    expect(sourceAfter).toHaveAttribute('srcset', '/api/media/uuid-1/stream?v=card_640');
    expect(screen.getByAltText('Tejido ancestral')).toHaveClass('opacity-0');

    // Solo onLoad marca loaded (opacity-100)
    fireEvent.load(screen.getByAltText('Tejido ancestral'));
    expect(onLoadComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByAltText('Tejido ancestral')).toHaveClass('opacity-100');

    // Al fallar onError, renderiza fallback determinista sin <img> roto
    fireEvent.error(screen.getByAltText('Tejido ancestral'));
    expect(onErrorFallback).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('custom-fallback')).toBeInTheDocument();
    expect(screen.queryByAltText('Tejido ancestral')).toBeNull();
  });
});
