import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AudioPlayerProvider } from '@/contexts/AudioPlayerContext';
import { resolveBilingualTitle } from '@/types/semanticField';
import { resolveApiAssetUrl } from '@/utils/mediaUrl';
import {
  getCulturalResourceAdapter,
  registerCulturalResourceAdapter,
  SectionMediaShowcase,
  toLightboxMediaItem,
} from './CulturalResourceRegistry';

describe('CulturalResourceRegistry & resolveBilingualTitle', () => {
  it('resolveBilingualTitle deduplica subtítulos cuando Namtrik y Español coinciden', () => {
    const dup = resolveBilingualTitle('Nakchak', 'nakchak');
    expect(dup.title).toBe('Nakchak');
    expect(dup.subtitle).toBeUndefined();

    const distinct = resolveBilingualTitle('Ya', 'La Casa');
    expect(distinct.title).toBe('Ya');
    expect(distinct.subtitle).toBe('La Casa');
  });

  it('permite registrar adaptadores personalizados para futuros tipos de datos culturales', () => {
    registerCulturalResourceAdapter({
      tipo: 'espectrograma_fonetico',
      label: 'Espectrograma Fonético',
      badgeColorClass: 'bg-[#0055AA]/20 text-white border-[#0055AA]',
      renderViewer: (item) => <div data-testid="custom-spectrogram">{item.alt}</div>,
    });

    const adapter = getCulturalResourceAdapter('espectrograma_fonetico');
    expect(adapter.label).toBe('Espectrograma Fonético');
  });

  it('SectionMediaShowcase renderiza audios, imágenes y videos asociados a un nodo taxonómico', () => {
    render(
      <AudioPlayerProvider>
        <SectionMediaShowcase
          title="Ya"
          medios={[
            {
              uuid: 'aud-sec-1',
              tipo: 'audio',
              proposito: 'pronunciacion_lema',
              streamUrl: '/api/media/aud-sec-1/stream',
              descripcionEspanol: 'Pronunciación del campo Ya',
            },
            {
              uuid: 'vid-sec-1',
              tipo: 'video',
              proposito: 'recorrido_territorial',
              mimetype: 'video/mp4',
              streamUrl: '/api/media/vid-sec-1/stream',
              descripcionEspanol: 'Recorrido por la casa tradicional Misak',
              duracionSegundos: 62,
            },
          ]}
        />
      </AudioPlayerProvider>,
    );

    expect(
      screen.getByRole('button', { name: /reproducir pronunciación en namtrik de ya/i }),
    ).toBeInTheDocument();

    const videoCardBtn = screen.getByRole('button', {
      name: /abrir video cultural de ya/i,
    });
    expect(videoCardBtn).toBeInTheDocument();

    fireEvent.click(videoCardBtn);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(
      screen.getAllByText('Recorrido por la casa tradicional Misak').length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('renderiza galería visual y restaura exactamente el foco al disparador pulsado al cerrar (Spec 017 T-028)', () => {
    render(
      <AudioPlayerProvider>
        <SectionMediaShowcase
          title="Ya"
          galeria={[
            {
              id: '1',
              uuid: 'gal-1',
              altText: 'Cocina tradicional',
              anchoPx: 1200,
              altoPx: 800,
              focalX: 50,
              focalY: 50,
              fallbackUrl: '/api/media/gal-1/stream',
              variants: [],
              creditos: {
                autor: 'Comunidad',
                variante: 'Guambía',
                licencia: 'CC-BY-NC-SA',
                descripcionNamtrik: null,
                descripcionEspanol: null,
              },
            },
            {
              id: '2',
              uuid: 'gal-2',
              altText: 'Techo de paja',
              anchoPx: 1200,
              altoPx: 800,
              focalX: 50,
              focalY: 50,
              fallbackUrl: '/api/media/gal-2/stream',
              variants: [],
              creditos: {
                autor: 'Comunidad',
                variante: 'Guambía',
                licencia: 'CC-BY-NC-SA',
                descripcionNamtrik: null,
                descripcionEspanol: null,
              },
            },
          ]}
        />
      </AudioPlayerProvider>,
    );

    const secondThumb = screen.getByRole('button', { name: 'Ver imagen 2 de 2: Techo de paja' });
    fireEvent.click(secondThumb);
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar visor de imagen cultural' }));
    expect(document.activeElement).toBe(secondThumb);
  });

  it('toLightboxMediaItem normaliza posterUrl y posterUuid con resolveApiAssetUrl', () => {
    const withPosterUuid = toLightboxMediaItem(
      {
        uuid: 'vid-1',
        tipo: 'video',
        proposito: 'recorrido_territorial',
        streamUrl: '/api/media/vid-1/stream',
        posterUuid: 'poster-1',
      },
      'Ya',
    );
    expect(withPosterUuid.posterUrl).toBe(resolveApiAssetUrl('/api/media/poster-1/stream'));

    const withRelativePoster = toLightboxMediaItem(
      {
        uuid: 'vid-2',
        tipo: 'video',
        proposito: 'recorrido_territorial',
        posterUrl: '/api/media/poster-2/stream',
      },
      'Ya',
    );
    expect(withRelativePoster.posterUrl).toBe(resolveApiAssetUrl('/api/media/poster-2/stream'));
  });
});
