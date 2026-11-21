import { act, renderHook } from '@testing-library/react';
import type React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHomeNavigation } from './useHomeNavigation';

interface RecordedObserver {
  callback: (entries: Partial<IntersectionObserverEntry>[]) => void;
  options?: IntersectionObserverInit;
  observedIds: string[];
  disconnect: ReturnType<typeof vi.fn<() => void>>;
}

describe('useHomeNavigation', () => {
  let observers: RecordedObserver[];

  beforeEach(() => {
    vi.useFakeTimers();
    observers = [];

    class MockIntersectionObserver {
      private record: RecordedObserver;
      constructor(
        callback: (entries: Partial<IntersectionObserverEntry>[]) => void,
        options?: IntersectionObserverInit,
      ) {
        this.record = {
          callback,
          options,
          observedIds: [],
          disconnect: vi.fn<() => void>(),
        };
        observers.push(this.record);
      }
      observe = vi.fn((el: Element) => {
        if (el.id) {
          this.record.observedIds.push(el.id);
        }
      });
      disconnect = () => {
        this.record.disconnect();
      };
      unobserve = vi.fn();
      takeRecords = vi.fn(() => []);
      root = null;
      rootMargin = '';
      thresholds = [];
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    document.body.innerHTML = '';
  });

  const createWrapper = (initialEntry = '/') => {
    return ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter initialEntries={[initialEntry]}>{children}</MemoryRouter>
    );
  };

  const mountHomeDomSections = () => {
    const ids = [
      'inicio',
      'recorrido',
      'territorio-metafora',
      'simbolos',
      'creditos',
      'home-end-sentinel',
    ];
    const elements: Record<string, HTMLElement> = {};
    for (const id of ids) {
      const el = document.createElement('section');
      el.id = id;
      el.scrollIntoView = vi.fn();
      document.body.appendChild(el);
      elements[id] = el;
    }
    return elements;
  };

  const getBandObserver = () =>
    observers.find((obs) => obs.options?.rootMargin === '-38% 0px -54% 0px');

  const getHeroObserver = () =>
    observers.find((obs) => obs.observedIds.includes('inicio') && !obs.options?.rootMargin);

  const getSentinelObserver = () =>
    observers.find((obs) => obs.observedIds.includes('home-end-sentinel'));

  it('inicia en "inicio" con header oculto cuando no hay hash', () => {
    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/'),
    });

    expect(result.current.activeSection).toBe('inicio');
    expect(result.current.isHeaderVisible).toBe(false);
  });

  it('reconoce el hash inicial válido y activa el header', () => {
    const el = document.createElement('div');
    el.id = 'recorrido';
    el.scrollIntoView = vi.fn();
    document.body.appendChild(el);

    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/#recorrido'),
    });

    expect(result.current.activeSection).toBe('recorrido');
    expect(result.current.isHeaderVisible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(el.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('ignora hashes desconocidos y cae en "inicio"', () => {
    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/#inexistente'),
    });

    expect(result.current.activeSection).toBe('inicio');
    expect(result.current.isHeaderVisible).toBe(false);
  });

  it('detecta secciones altas como "simbolos" y agrupa "territorio-metafora" bajo "recorrido" usando threshold 0', () => {
    const elements = mountHomeDomSections();
    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/'),
    });

    const heroObs = getHeroObserver();
    const bandObs = getBandObserver();
    expect(heroObs).toBeDefined();
    expect(bandObs).toBeDefined();
    expect(bandObs?.options?.threshold).toBe(0);

    // Sale del Hero -> muestra header
    act(() => {
      heroObs?.callback([{ target: elements.inicio, isIntersecting: false }]);
      bandObs?.callback([{ target: elements['territorio-metafora'], isIntersecting: true }]);
    });

    expect(result.current.isHeaderVisible).toBe(true);
    expect(result.current.activeSection).toBe('recorrido');

    // Entra a Símbolos (aunque sea más alto que el viewport)
    act(() => {
      bandObs?.callback([
        { target: elements['territorio-metafora'], isIntersecting: false },
        { target: elements.simbolos, isIntersecting: true },
      ]);
    });

    expect(result.current.activeSection).toBe('simbolos');
    expect(result.current.isHeaderVisible).toBe(true);
  });

  it('activa "creditos" mediante el sentinela inferior #home-end-sentinel cuando el Hero no es visible', () => {
    const elements = mountHomeDomSections();
    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/'),
    });

    const heroObs = getHeroObserver();
    const sentinelObs = getSentinelObserver();

    act(() => {
      heroObs?.callback([{ target: elements.inicio, isIntersecting: false }]);
      sentinelObs?.callback([{ target: elements['home-end-sentinel'], isIntersecting: true }]);
    });

    expect(result.current.activeSection).toBe('creditos');
    expect(result.current.isHeaderVisible).toBe(true);
  });

  it('scrollToSection bloquea el spy durante scroll programático y se libera tras scrollend o interacción manual', () => {
    const elements = mountHomeDomSections();
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');

    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/'),
    });

    const heroObs = getHeroObserver();
    const bandObs = getBandObserver();

    act(() => {
      result.current.scrollToSection('creditos');
    });

    expect(elements.creditos.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
    expect(result.current.activeSection).toBe('creditos');
    expect(result.current.isHeaderVisible).toBe(true);

    // Durante el desplazamiento programático, las secciones intermedias no deben parpadear
    act(() => {
      heroObs?.callback([{ target: elements.inicio, isIntersecting: false }]);
      bandObs?.callback([{ target: elements.recorrido, isIntersecting: true }]);
    });
    expect(result.current.activeSection).toBe('creditos');

    // Al dispararse scrollend se libera el bloqueo sin llamar history.replaceState(null, ...)
    act(() => {
      window.dispatchEvent(new Event('scrollend'));
    });

    expect(replaceStateSpy).not.toHaveBeenCalled();

    // Ahora el spy vuelve a responder a scroll manual
    act(() => {
      bandObs?.callback([
        { target: elements.recorrido, isIntersecting: false },
        { target: elements.simbolos, isIntersecting: true },
      ]);
    });
    expect(result.current.activeSection).toBe('simbolos');

    replaceStateSpy.mockRestore();
  });

  it('scrollToSection usa behavior: "auto" cuando prefers-reduced-motion está activo', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const elements = mountHomeDomSections();
    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/'),
    });

    act(() => {
      result.current.scrollToSection('simbolos');
    });

    expect(elements.simbolos.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'start',
    });
  });

  it('scrollToSection maneja la ausencia del elemento sin lanzar error', () => {
    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/'),
    });

    expect(() => {
      act(() => {
        result.current.scrollToSection('creditos');
      });
    }).not.toThrow();
  });

  it('ignora entradas no intersectadas sin alterar "inicio" cuando no hay secciones activas', () => {
    const s1 = document.createElement('div');
    s1.id = 'recorrido';
    document.body.appendChild(s1);

    const { result } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/'),
    });

    const bandObs = getBandObserver();
    act(() => {
      bandObs?.callback([
        {
          target: s1,
          isIntersecting: false,
        },
      ]);
    });

    expect(result.current.activeSection).toBe('inicio');
  });

  it('desconecta todos los observadores al desmontar el hook', () => {
    mountHomeDomSections();
    const { unmount } = renderHook(() => useHomeNavigation(), {
      wrapper: createWrapper('/'),
    });

    expect(observers.length).toBe(3);
    unmount();
    for (const obs of observers) {
      expect(obs.disconnect).toHaveBeenCalled();
    }
  });
});
