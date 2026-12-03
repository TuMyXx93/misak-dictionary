import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHeroRuntimeState } from './useHeroRuntimeState';

const mockUseReducedMotion = vi.fn(() => false);

vi.mock('framer-motion', () => ({
  useReducedMotion: () => mockUseReducedMotion(),
}));

describe('useHeroRuntimeState', () => {
  let intersectionCallback: ((entries: Array<{ isIntersecting: boolean }>) => void) | null = null;
  const originalIntersectionObserver = globalThis.IntersectionObserver;

  beforeEach(() => {
    mockUseReducedMotion.mockReturnValue(false);
    intersectionCallback = null;

    class MockIntersectionObserver {
      constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
        intersectionCallback = cb;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    }

    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalIntersectionObserver;
    vi.restoreAllMocks();
  });

  it('pausa imágenes cuando la sección sale del viewport o la pestaña pasa a segundo plano', () => {
    const section = document.createElement('section');
    const ref = { current: section };

    const { result } = renderHook(() =>
      useHeroRuntimeState({
        sectionRef: ref,
        slideCount: 3,
        autoRotateEnabled: true,
        pauseOnHoverOrFocus: true,
      }),
    );

    expect(result.current.isImageRotationPaused).toBe(false);
    expect(result.current.isHeadingRotationPaused).toBe(false);
    expect(result.current.canPreloadNext).toBe(true);

    act(() => {
      intersectionCallback?.([{ isIntersecting: false }]);
    });

    expect(result.current.isViewportOrTabHidden).toBe(true);
    expect(result.current.isImageRotationPaused).toBe(true);
    expect(result.current.isHeadingRotationPaused).toBe(true);
    expect(result.current.canPreloadNext).toBe(false);

    act(() => {
      intersectionCallback?.([{ isIntersecting: true }]);
    });
    expect(result.current.isImageRotationPaused).toBe(false);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current.isDocumentVisible).toBe(false);
    expect(result.current.isImageRotationPaused).toBe(true);
    expect(result.current.isHeadingRotationPaused).toBe(true);
  });

  it('el botón manual userPaused afecta exclusivamente a las imágenes y no al H1 rotatorio', () => {
    const ref = { current: document.createElement('section') };

    const { result } = renderHook(() =>
      useHeroRuntimeState({
        sectionRef: ref,
        slideCount: 2,
      }),
    );

    act(() => {
      result.current.toggleUserPaused();
    });

    expect(result.current.userPaused).toBe(true);
    expect(result.current.isImageRotationPaused).toBe(true);
    expect(result.current.isHeadingRotationPaused).toBe(false);
  });

  it('deshabilita precarga cuando Save-Data está activo y pausa todo con prefers-reduced-motion', () => {
    mockUseReducedMotion.mockReturnValue(true);
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    });

    const ref = { current: document.createElement('section') };
    const { result } = renderHook(() =>
      useHeroRuntimeState({
        sectionRef: ref,
        slideCount: 3,
      }),
    );

    expect(result.current.prefersReducedMotion).toBe(true);
    expect(result.current.isSaveData).toBe(true);
    expect(result.current.canPreloadNext).toBe(false);
    expect(result.current.isImageRotationPaused).toBe(true);
    expect(result.current.isHeadingRotationPaused).toBe(true);
    expect(result.current.pauseReason).toBe('reduced-motion');
  });

  it('en saveData inicia pausado pero permite reanudar manualmente y expone auto-disabled si autoRotateEnabled=false', () => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    });

    const ref = { current: document.createElement('section') };
    const { result, rerender } = renderHook(
      ({ autoRotateEnabled }: { autoRotateEnabled: boolean }) =>
        useHeroRuntimeState({
          sectionRef: ref,
          slideCount: 3,
          autoRotateEnabled,
          pauseOnHoverOrFocus: false,
        }),
      { initialProps: { autoRotateEnabled: true } },
    );

    expect(result.current.pauseReason).toBe('save-data');
    expect(result.current.isPausedForControl).toBe(true);
    expect(result.current.isImageRotationPaused).toBe(true);

    act(() => {
      result.current.toggleUserPaused();
    });
    expect(result.current.pauseReason).toBeNull();
    expect(result.current.isImageRotationPaused).toBe(false);

    rerender({ autoRotateEnabled: false });
    expect(result.current.pauseReason).toBe('auto-disabled');
    expect(result.current.isImageRotationPaused).toBe(true);
  });
});
