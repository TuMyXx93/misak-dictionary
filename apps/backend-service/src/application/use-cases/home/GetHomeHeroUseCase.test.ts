import { describe, expect, it, vi } from 'vitest';
import type { HeroSlideRepository } from '../../../infrastructure/repositories/HeroSlideRepository.js';
import {
  DEFAULT_HOME_HERO_CONFIG,
  type SystemSettingsService,
} from '../../../shared/settings/SystemSettingsService.js';
import { GetHomeHeroUseCase } from './GetHomeHeroUseCase.js';

describe('GetHomeHeroUseCase', () => {
  it('retorna slides activos con focalX/Y, mobileFocalX/Y, variantes WebP y ETag determinista', async () => {
    const mockHeroRepo = {
      findPublicActiveSlides: vi.fn().mockResolvedValue([
        {
          id: 10n,
          orden: 0,
          focalX: 40,
          focalY: 35,
          mobileFocalX: 55,
          mobileFocalY: 60,
          scrimIntensity: 'alto',
          altTextOverride: 'Territorio Misak al amanecer',
          tituloCortoNamtrik: 'Nupirau',
          tituloCortoEspanol: 'Nuestro territorio',
          medio: {
            id: 22n,
            uuid: '11111111-1111-4111-8111-111111111111',
            hashSha256: 'abcd1234efgh5678',
            anchoPx: 1920,
            altoPx: 1080,
            mime: 'image/webp',
            mimetype: 'image/webp',
            altText: 'Alt original',
            descripcionEspanol: 'Paisaje de Guambía',
            hablanteAutor: 'Colectivo Misak',
            licenciaComunitaria: 'CC-BY-NC-SA',
            variantes: [
              {
                perfil: 'hero_1600',
                formato: 'webp',
                anchoPx: 1600,
                altoPx: 900,
                hashSha256: 'var12345hash',
              },
            ],
          },
        },
      ]),
    } as unknown as HeroSlideRepository;

    const mockSettingsService = {
      getHomeHeroConfig: vi.fn().mockResolvedValue({
        config: { ...DEFAULT_HOME_HERO_CONFIG, intervalSeconds: 10 },
        version: 2,
        updatedAt: new Date(),
      }),
    } as unknown as SystemSettingsService;

    const useCase = new GetHomeHeroUseCase(mockHeroRepo, mockSettingsService);
    const result1 = await useCase.execute(new Date('2026-12-01T12:00:00.000Z'));
    const result2 = await useCase.execute(new Date('2026-12-01T12:00:00.000Z'));

    expect(result1.config.intervalSeconds).toBe(10);
    expect(result1.slides).toHaveLength(1);
    expect(result1.slides[0]).toMatchObject({
      slideId: '10',
      uuid: '11111111-1111-4111-8111-111111111111',
      altText: 'Territorio Misak al amanecer',
      focalX: 40,
      focalY: 35,
      mobileFocalX: 55,
      mobileFocalY: 60,
      scrimIntensity: 'alto',
      tituloCortoNamtrik: 'Nupirau',
      tituloCortoEspanol: 'Nuestro territorio',
      variants: [
        {
          perfil: 'hero_1600',
          width: 1600,
          url: '/api/media/11111111-1111-4111-8111-111111111111/stream?v=hero_1600&h=var12345',
          mimetype: 'image/webp',
        },
      ],
    });
    expect(result1.etag).toMatch(/^"hero-[0-9a-f]{24}"$/);
    expect(result1.etag).toBe(result2.etag);
  });

  it('retorna arreglo de slides vacío sin fallar cuando no hay diapositivas ratificadas', async () => {
    const mockHeroRepo = {
      findPublicActiveSlides: vi.fn().mockResolvedValue([]),
    } as unknown as HeroSlideRepository;
    const mockSettingsService = {
      getHomeHeroConfig: vi.fn().mockResolvedValue({
        config: DEFAULT_HOME_HERO_CONFIG,
        version: 1,
        updatedAt: new Date(0),
      }),
    } as unknown as SystemSettingsService;

    const useCase = new GetHomeHeroUseCase(mockHeroRepo, mockSettingsService);
    const result = await useCase.execute();

    expect(result.slides).toEqual([]);
    expect(result.config).toEqual(DEFAULT_HOME_HERO_CONFIG);
    expect(result.etag).toMatch(/^"hero-[0-9a-f]{24}"$/);
  });
});
