import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminHeroSlideItem } from '@/hooks/useAdmin';
import type { HomeHeroConfig } from '@/types/semanticField';
import { HeroLivePreview } from './HeroLivePreview';

const BASE_CONFIG: HomeHeroConfig = {
  autoRotateEnabled: true,
  intervalSeconds: 8,
  transitionDurationMs: 700,
  transitionStyle: 'crossfade',
  pauseOnHoverOrFocus: true,
  showIndicators: true,
  showCreditsChip: true,
};

const SLIDES: AdminHeroSlideItem[] = [
  {
    id: '1',
    uuid: 'u-1',
    medioId: '101',
    orden: 0,
    activo: true,
    tituloCortoNamtrik: 'Nupirau',
    tituloCortoEspanol: null,
    altTextOverride: 'Montañas',
    scrimIntensity: 'suave',
    focalX: 40,
    focalY: 50,
    mobileFocalX: 55,
    mobileFocalY: 45,
    estado: 'ratificado',
    version: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    medio: {
      id: '101',
      uuid: 'med-101',
      tipo: 'imagen',
      proposito: 'fotografia_territorio',
      filename: 'uno.webp',
      mimetype: 'image/webp',
      sizeBytes: '1234',
      hashSha256: 'abc',
      estado: 'ratificado',
      hablanteAutor: 'Cabildo Guambía',
      licenciaComunitaria: 'Misak',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  },
  {
    id: '2',
    uuid: 'u-2',
    medioId: '102',
    orden: 1,
    activo: true,
    tituloCortoNamtrik: null,
    tituloCortoEspanol: 'La huerta',
    altTextOverride: null,
    scrimIntensity: 'alto',
    focalX: 50,
    focalY: 50,
    mobileFocalX: 60,
    mobileFocalY: 40,
    estado: 'borrador',
    version: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    medio: {
      id: '102',
      uuid: 'med-102',
      tipo: 'imagen',
      proposito: 'fotografia_territorio',
      filename: 'dos.webp',
      mimetype: 'image/webp',
      sizeBytes: '1234',
      hashSha256: 'def',
      estado: 'ratificado',
      hablanteAutor: 'Mama Rosa',
      licenciaComunitaria: 'Misak',
      altText: 'Huerta tradicional',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  },
];

describe('HeroLivePreview', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra lienzo limpio sin navegación cuando no hay slides activos', () => {
    render(<HeroLivePreview slides={[]} config={BASE_CONFIG} />);
    expect(screen.getByText('Wamtɵrmarɵpik')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Siguiente slide' })).toBeNull();
  });

  it('cambia entre viewports desktop/móvil y navega entre múltiples slides', () => {
    render(<HeroLivePreview slides={SLIDES} config={BASE_CONFIG} />);

    expect(screen.getByText('Nupirau')).toBeInTheDocument();
    expect(screen.getByText('Foto: Cabildo Guambía')).toBeInTheDocument();
    expect(screen.getByText('Diapositiva activa 1 de 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Móvil vertical' }));
    expect(screen.getByRole('button', { name: 'Móvil vertical' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Móvil horizontal' }));
    expect(screen.getByRole('button', { name: 'Móvil horizontal' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente slide' }));
    expect(screen.getByText('Diapositiva activa 2 de 2')).toBeInTheDocument();
    expect(screen.getByText('La huerta')).toBeInTheDocument();
    expect(screen.getByText('Foto: Mama Rosa')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Slide anterior' }));
    expect(screen.getByText('Diapositiva activa 1 de 2')).toBeInTheDocument();
  });
});
