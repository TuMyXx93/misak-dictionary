/**
 * useRotatingText.test.ts
 * Pruebas unitarias para el hook useRotatingText
 */

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.unmock('@/hooks/useRotatingText');

const mockUseReducedMotion = vi.fn().mockReturnValue(false);
vi.mock('framer-motion', () => ({
  useReducedMotion: () => mockUseReducedMotion(),
}));

import { useRotatingText } from './useRotatingText';

describe('useRotatingText', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockUseReducedMotion.mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('retorna el primer texto inicialmente', () => {
    const { result } = renderHook(() =>
      useRotatingText({ texts: ['Texto 1', 'Texto 2', 'Texto 3'] }),
    );

    expect(result.current.displayText).toBe('Texto 1');
    expect(result.current.isVisible).toBe(true);
  });

  it('rota secuencialmente a través del array de textos según intervalMs', () => {
    const { result } = renderHook(() =>
      useRotatingText({
        texts: ['Primero', 'Segundo', 'Tercero'],
        intervalMs: 1000,
        fadeDurationMs: 100,
      }),
    );

    expect(result.current.displayText).toBe('Primero');

    // Avanzar hasta la transición
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.isVisible).toBe(false);

    // Avanzar duración del fade
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current.displayText).toBe('Segundo');
    expect(result.current.isVisible).toBe(true);

    // Siguiente rotación
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(result.current.displayText).toBe('Tercero');

    // Vuelve al inicio (módulo)
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(result.current.displayText).toBe('Primero');
  });

  it('limpia el setTimeout anidado al desmontar durante la ventana de fade (R-008)', () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    const errorSpy = vi.spyOn(console, 'error');

    const { unmount } = renderHook(() =>
      useRotatingText({
        texts: ['Uno', 'Dos'],
        intervalMs: 1000,
        fadeDurationMs: 300,
      }),
    );

    // Entrar en la ventana de fade donde swapTimeout está activo
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(errorSpy).not.toHaveBeenCalled();

    clearTimeoutSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('respeta prefers-reduced-motion fijando el índice configurado sin animar', () => {
    mockUseReducedMotion.mockReturnValue(true);

    const { result } = renderHook(() =>
      useRotatingText({
        texts: ['Estático', 'Wamtɵrmarɵpik', 'Otro'],
        intervalMs: 500,
        reducedMotionIndex: 1,
      }),
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(result.current.displayText).toBe('Wamtɵrmarɵpik');
    expect(result.current.isVisible).toBe(true);
  });

  it('detiene la rotación temporalmente cuando paused es true y la reanuda al volver a false', () => {
    mockUseReducedMotion.mockReturnValue(false);

    const { result, rerender } = renderHook(
      ({ paused }: { paused: boolean }) =>
        useRotatingText({
          texts: ['Primero', 'Segundo', 'Tercero'],
          intervalMs: 1000,
          fadeDurationMs: 100,
          paused,
        }),
      { initialProps: { paused: true } },
    );

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current.displayText).toBe('Primero');
    expect(result.current.isVisible).toBe(true);

    rerender({ paused: false });

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(result.current.displayText).toBe('Segundo');
  });
});
