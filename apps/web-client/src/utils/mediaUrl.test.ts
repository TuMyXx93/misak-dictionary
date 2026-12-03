import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAdminMediaStreamUrl,
  buildAdminMediaStreamUrlByUuid,
  buildPublicMediaStreamUrl,
  buildWebpSrcSet,
  resolveApiAssetUrl,
} from './mediaUrl';

describe('mediaUrl helpers', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('conserva URLs absolutas, data: y blob: sin alterarlas', () => {
    expect(resolveApiAssetUrl('https://cdn.misak.org/img.webp')).toBe(
      'https://cdn.misak.org/img.webp',
    );
    expect(resolveApiAssetUrl('blob:http://localhost:5173/1234')).toBe(
      'blob:http://localhost:5173/1234',
    );
    expect(resolveApiAssetUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(resolveApiAssetUrl('')).toBe('');
  });

  it('construye URLs públicas y administrativas de streaming con query params ordenados', () => {
    expect(buildPublicMediaStreamUrl('uuid-1')).toBe('/api/media/uuid-1/stream');
    expect(
      buildPublicMediaStreamUrl('uuid-1', {
        variant: 'hero_1600',
        hash: 'abcdef12',
        download: true,
      }),
    ).toBe('/api/media/uuid-1/stream?v=hero_1600&h=abcdef12&download=1');

    expect(buildAdminMediaStreamUrl('42')).toBe('/api/admin/medios/42/stream');
    expect(buildAdminMediaStreamUrl(42, { variant: 'thumb_320', download: true })).toBe(
      '/api/admin/medios/42/stream?v=thumb_320&download=1',
    );

    expect(buildAdminMediaStreamUrlByUuid('poster-uuid-9')).toBe(
      '/api/admin/medios/uuid/poster-uuid-9/stream',
    );
  });

  it('construye srcSet WebP ordenado ascendentemente por ancho con hash corto', () => {
    expect(buildWebpSrcSet('uuid-1', [])).toBeUndefined();
    expect(buildWebpSrcSet('uuid-1', undefined)).toBeUndefined();

    const srcSet = buildWebpSrcSet('uuid-1', [
      { perfil: 'hero_1600', anchoPx: 1600, hashSha256: '1122334455667788' },
      { perfil: 'thumb_320', anchoPx: 320, hashSha256: 'aabbccddeeff0011' },
      { perfil: 'card_640', anchoPx: 640 },
    ]);

    expect(srcSet).toBe(
      '/api/media/uuid-1/stream?v=thumb_320&h=aabbccdd 320w, /api/media/uuid-1/stream?v=card_640 640w, /api/media/uuid-1/stream?v=hero_1600&h=11223344 1600w',
    );
  });
});
