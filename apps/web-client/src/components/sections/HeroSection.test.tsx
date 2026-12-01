import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiHomeHero } from '@/services/dictionaryApi';
import { renderWithQueryClient } from '../../test/renderWithQueryClient';
import { HeroSection } from './HeroSection';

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
  beforeEach(() => {
    mockHeroResponse = {
      config: BASE_CONFIG,
      slides: [],
    };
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
    expect(h1.textContent).toContain('Wamtɵrmarɵpik — Diccionario Misak Namtrik – Castellano');
    expect(screen.getByText('Diccionario Misak')).toBeInTheDocument();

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

    // Avanza a diapositiva secundaria (fetchPriority="low")
    fireEvent.click(nextBtn);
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
});
