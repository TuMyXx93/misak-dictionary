import { createHash } from 'node:crypto';
import { HeroSlideRepository } from '../../../infrastructure/repositories/HeroSlideRepository.js';
import {
  buildPublicVisualMedia,
  type HeroScrimIntensity,
  type PublicHeroSlide,
} from '../../../shared/media/publicVisualMedia.js';
import {
  type HomeHeroConfig,
  SystemSettingsService,
} from '../../../shared/settings/SystemSettingsService.js';

export interface GetHomeHeroResult {
  config: HomeHeroConfig;
  slides: PublicHeroSlide[];
  etag: string;
}

export class GetHomeHeroUseCase {
  constructor(
    private readonly heroSlideRepository: HeroSlideRepository = new HeroSlideRepository(),
    private readonly settingsService: SystemSettingsService = new SystemSettingsService(),
  ) {}

  async execute(now: Date = new Date()): Promise<GetHomeHeroResult> {
    const [configRecord, activeSlides] = await Promise.all([
      this.settingsService.getHomeHeroConfig(),
      this.heroSlideRepository.findPublicActiveSlides(now),
    ]);

    const slides: PublicHeroSlide[] = activeSlides.map((slide) => {
      const visual = buildPublicVisualMedia(
        slide.medio,
        slide.focalX,
        slide.focalY,
        slide.altTextOverride,
      );
      return {
        ...visual,
        slideId: slide.id.toString(),
        orden: slide.orden,
        mobileFocalX: slide.mobileFocalX,
        mobileFocalY: slide.mobileFocalY,
        scrimIntensity: slide.scrimIntensity as HeroScrimIntensity,
        tituloCortoNamtrik: slide.tituloCortoNamtrik ?? null,
        tituloCortoEspanol: slide.tituloCortoEspanol ?? null,
      };
    });

    const payload = {
      config: configRecord.config,
      slides,
    };

    const digest = createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 24);
    return {
      ...payload,
      etag: `"hero-${digest}"`,
    };
  }
}
