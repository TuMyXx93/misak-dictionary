import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiHomeHero } from '@/services/dictionaryApi';
import { renderWithQueryClient } from '../../test/renderWithQueryClient';
import { HeroSection, resolveBestPreloadUrl, shouldSkipSpeculativePreload } from './HeroSection';

let mockHeroResponse: ApiHomeHero | undefined;

vi.mock('@/hooks/useDictionary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useDictionary')>();
  return {
    ...actual,
    useHomeHero: () => ({
      data: mockHeroResponse,
      isLoading: false,
      isError: false,
    }),
  };
});

const BASE_CONFIG: ApiHomeHero['config'] = {
  autoRotateEnabled: true,
  intervalSeconds: 8,
  transitionDurationMs: 700,
  transitionStyle: 'crossfade',
  pauseOnHoverOrFocus: true,
  showIndicators: true,
  showCreditsChip: true,
};

function makeSlide(index: number) {
  return {
    id: String(100 + index),
    slideId: String(index),
    orden: index - 1,
    uuid: `11111111-1111-4111-8111-11111111111${index}`,
    altText: `Paisaje Misak ${index}`,
    anchoPx: 1600,
    altoPx: 900,
    focalX: 50,
    focalY: 40,
    mobileFocalX: 55,
    mobileFocalY: 45,
    scrimIntensity: 'medio' as const,
    tituloCortoNamtrik: null,
    tituloCortoEspanol: null,
    fallbackUrl: `/api/media/slide-${index}/stream`,
    variants: [
      {
        perfil: 'hero_1600' as const,
        width: 1600,
        url: `/api/media/slide-${index}/stream?v=hero_1600&h=abcd1234`,
        mimetype: 'image/webp' as const,
      },
    ],
    creditos: {
      autor: `Fotógrafo ${index}`,
      variante: 'Guambía',
      licencia: 'CC-BY-NC-SA',
      descripcionNamtrik: null,
      descripcionEspanol: null,
    },
  };
}

const renderHero = () =>
  renderWithQueryClient(
    <MemoryRouter>
      <HeroSection />
    </MemoryRouter>,
  );

describe('HeroSection', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    mockHeroResponse = {
      config: BASE_CONFIG,
      slides: [],
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it('con 0 slides renderiza lienzo atmosférico limpio sin <img>, sin controles ni octavo botón', () => {
    const { container } = renderHero();

    const section = container.querySelector('#inicio');
    expect(section).toHaveClass('relative', 'min-h-svh');
    expect(section).not.toHaveClass('snap-start', 'min-h-dvh');

    expect(container.querySelector('#inicio img')).toBeNull();
    expect(screen.queryByRole('group', { name: /Controles de imágenes del Hero/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /campos semánticos/i })).toBeNull();

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1).toHaveAttribute('tabindex', '-1');
    expect(h1).toHaveClass('font-namtrik');
    expect(h1.textContent).toContain('Wamtɵrmarɵpik — Diccionario Namtrik – Castellano');
    expect(screen.getByText('Diccionario')).toBeInTheDocument();

    const scrollIcon = container.querySelector('svg path[d*="M19 14l-7 7"]');
    expect(scrollIcon).toBeInTheDocument();
  });

  it('con 1 slide renderiza imagen LCP fetchPriority="high" sin controles de carrusel y con chip de crédito', () => {
    mockHeroResponse = {
      config: BASE_CONFIG,
      slides: [makeSlide(1)],
    };

    const { container } = renderHero();

    const img = container.querySelector('img[alt="Paisaje Misak 1"]');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('fetchpriority', 'high');
    expect(img).not.toHaveAttribute('loading', 'lazy');
    expect(screen.queryByRole('group', { name: /Controles de imágenes del Hero/i })).toBeNull();
    expect(screen.getByText(/Foto: Fotógrafo 1/i)).toBeInTheDocument();
  });

  it('con múltiples slides muestra controles minimalistas >= 48px, pausa solo imágenes y degrada tras error', async () => {
    mockHeroResponse = {
      config: BASE_CONFIG,
      slides: [makeSlide(1), makeSlide(2), makeSlide(3)],
    };

    const { container } = renderHero();

    const controls = screen.getByRole('group', { name: /Controles de imágenes del Hero/i });
    expect(controls).toBeInTheDocument();

    const prevBtn = screen.getByRole('button', { name: 'Imagen anterior del hero' });
    const pauseBtn = screen.getByRole('button', {
      name: 'Pausar presentación de imágenes del hero',
    });
    const nextBtn = screen.getByRole('button', { name: 'Siguiente imagen del hero' });

    expect(prevBtn).toHaveClass('min-w-[48px]', 'min-h-[48px]');
    expect(pauseBtn).toHaveClass('min-w-[48px]', 'min-h-[48px]');
    expect(nextBtn).toHaveClass('min-w-[48px]', 'min-h-[48px]');
    expect(pauseBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(pauseBtn);
    expect(pauseBtn).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'Reanudar presentación de imágenes del hero' }),
    ).toBeInTheDocument();

    // Avanza a diapositiva secundaria (fetchPriority="low") y actualiza región aria-live
    fireEvent.click(nextBtn);
    expect(controls.querySelector('output')).toHaveTextContent('Imagen 2 de 3');
    await waitFor(() => {
      const secondImg = container.querySelector('img[alt="Paisaje Misak 2"]');
      expect(secondImg).toBeInTheDocument();
      expect(secondImg).toHaveAttribute('fetchpriority', 'low');
    });

    // Simular fallo de carga del slide actual -> se excluye del carrusel
    const brokenImg = container.querySelector('img[alt="Paisaje Misak 2"]');
    expect(brokenImg).not.toBeNull();
    if (brokenImg) fireEvent.error(brokenImg);

    await waitFor(() => {
      expect(container.querySelector('img[alt="Paisaje Misak 2"]')).toBeNull();
    });
  });

  it('renderiza únicamente 3 controles minimalistas sin puntos paginadores ni backdrop-blur (R-008, R-022)', () => {
    mockHeroResponse = {
      config: BASE_CONFIG,
      slides: [makeSlide(1), makeSlide(2)],
    };

    renderHero();

    const controls = screen.getByRole('group', { name: /Controles de imágenes del Hero/i });
    expect(controls.className).not.toContain('backdrop-blur-md');
    expect(controls.className).not.toContain('bg-black/55');
    expect(controls.className).not.toContain('border-white/15');

    expect(controls.querySelectorAll('button')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /Mostrar imagen/i })).toBeNull();

    // Anuncio SR accesible solo tras navegación manual
    const liveStatus = controls.querySelector('output[aria-live="polite"]');
    expect(liveStatus).toBeInTheDocument();
    expect(liveStatus).toHaveTextContent('');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente imagen del hero' }));
    expect(liveStatus).toHaveTextContent('Imagen 2 de 2');
    fireEvent.click(screen.getByRole('button', { name: 'Imagen anterior del hero' }));
    expect(liveStatus).toHaveTextContent('Imagen 1 de 2');

    // Chip de créditos sin backdrop-blur-xs
    const credits = screen.getByText(/Foto: Fotógrafo 1/i);
    expect(credits.className).not.toContain('backdrop-blur');
    // Sin fieldset anidado
    expect(controls.querySelector('fieldset')).toBeNull();
  });

  it('rota automáticamente aunque h1 reciba foco programático o llegue un evento táctil, y pausa solo con puntero fino sobre controles (R-021)', () => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(hover: hover) and (pointer: fine)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    mockHeroResponse = {
      config: { ...BASE_CONFIG, intervalSeconds: 5 },
      slides: [makeSlide(1), makeSlide(2)],
    };

    const { container } = renderHero();

    // Simular useRouteFocus enfocando h1 dentro de #inicio -> NO debe pausar el carrusel
    const h1 = screen.getByRole('heading', { level: 1 });
    act(() => {
      h1.focus();
    });

    // Evento táctil sintético sobre la sección o controles tampoco debe pausar el carrusel
    const section = container.querySelector('#inicio') as HTMLElement;
    const controls = screen.getByRole('group', { name: /Controles de imágenes del Hero/i });
    act(() => {
      section.dispatchEvent(new Event('mouseenter', { bubbles: false }));
      const touchEnter = new Event('pointerenter', { bubbles: false });
      Object.defineProperty(touchEnter, 'pointerType', { value: 'touch' });
      controls.dispatchEvent(touchEnter);
    });

    act(() => {
      vi.advanceTimersByTime(5100);
    });
    expect(container.querySelector('img[alt="Paisaje Misak 2"]')).toBeInTheDocument();

    // Puntero fino (mouse) sobre los controles sí pausa temporalmente la rotación
    act(() => {
      const mouseEnter = new Event('pointerenter', { bubbles: false });
      Object.defineProperty(mouseEnter, 'pointerType', { value: 'mouse' });
      controls.dispatchEvent(mouseEnter);
    });
    act(() => {
      vi.advanceTimersByTime(5100);
    });
    // Sigue en slide 2
    expect(container.querySelector('img[alt="Paisaje Misak 2"]')).toBeInTheDocument();

    // Al retirar el puntero fino, vuelve a rotar
    act(() => {
      const mouseLeave = new Event('pointerleave', { bubbles: false });
      Object.defineProperty(mouseLeave, 'pointerType', { value: 'mouse' });
      controls.dispatchEvent(mouseLeave);
    });
    act(() => {
      vi.advanceTimersByTime(5100);
    });
    expect(container.querySelector('img[alt="Paisaje Misak 1"]')).toBeInTheDocument();
  });

  it('resolveBestPreloadUrl adapta variante al ancho de viewport y shouldSkipSpeculativePreload respeta Save-Data / 2G (Spec 020 T-015 / R-007)', () => {
    const slideWithVariants = {
      ...makeSlide(1),
      variants: [
        {
          perfil: 'thumb_320' as const,
          width: 320,
          url: '/api/media/slide-1/stream?v=thumb_320&h=11111111',
          mimetype: 'image/webp' as const,
        },
        {
          perfil: 'card_640' as const,
          width: 640,
          url: '/api/media/slide-1/stream?v=card_640&h=22222222',
          mimetype: 'image/webp' as const,
        },
        {
          perfil: 'medium_1024' as const,
          width: 1024,
          url: '/api/media/slide-1/stream?v=medium_1024&h=33333333',
          mimetype: 'image/webp' as const,
        },
        {
          perfil: 'hero_1600' as const,
          width: 1600,
          url: '/api/media/slide-1/stream?v=hero_1600&h=44444444',
          mimetype: 'image/webp' as const,
        },
      ],
    };

    expect(resolveBestPreloadUrl(slideWithVariants, 360)).toBe(
      '/api/media/slide-1/stream?v=medium_1024&h=33333333',
    );
    expect(resolveBestPreloadUrl(slideWithVariants, 1280)).toBe(
      '/api/media/slide-1/stream?v=hero_1600&h=44444444',
    );

    expect(shouldSkipSpeculativePreload(undefined)).toBe(false);
    expect(shouldSkipSpeculativePreload({})).toBe(false);
    expect(shouldSkipSpeculativePreload({ connection: { saveData: true } })).toBe(true);
    expect(shouldSkipSpeculativePreload({ connection: { effectiveType: 'slow-2g' } })).toBe(true);
    expect(shouldSkipSpeculativePreload({ connection: { effectiveType: '2g' } })).toBe(true);
    expect(
      shouldSkipSpeculativePreload({ connection: { saveData: false, effectiveType: '4g' } }),
    ).toBe(false);
  });

  it('no dispara new Image() especulativo para el siguiente slide cuando saveData=true (Spec 020 T-015)', () => {
    vi.useFakeTimers();
    const originalImage = globalThis.Image;
    const originalConnection = (navigator as Navigator & { connection?: unknown }).connection;
    const imageSpy = vi.fn();

    vi.stubGlobal('Image', imageSpy);
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true, effectiveType: '4g' },
    });

    try {
      mockHeroResponse = {
        config: { ...BASE_CONFIG, intervalSeconds: 5 },
        slides: [makeSlide(1), makeSlide(2)],
      };

      renderHero();
      act(() => {
        vi.advanceTimersByTime(4500);
      });

      expect(imageSpy).not.toHaveBeenCalled();
    } finally {
      vi.stubGlobal('Image', originalImage);
      Object.defineProperty(navigator, 'connection', {
        configurable: true,
        value: originalConnection,
      });
    }
  });
});
