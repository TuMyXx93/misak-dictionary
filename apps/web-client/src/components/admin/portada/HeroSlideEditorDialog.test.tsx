import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminHeroSlideItem } from '@/hooks/useAdmin';
import { HeroSlideEditorDialog } from './HeroSlideEditorDialog';

const SAMPLE_SLIDE: AdminHeroSlideItem = {
  id: '10',
  uuid: 'slide-uuid-10',
  medioId: '100',
  orden: 0,
  activo: true,
  tituloCortoNamtrik: 'Nupirau',
  tituloCortoEspanol: 'Territorio',
  altTextOverride: 'Cordillera',
  scrimIntensity: 'medio',
  focalX: 50,
  focalY: 40,
  mobileFocalX: 55,
  mobileFocalY: 45,
  vigenteDesde: '2026-12-01T10:00:00.000Z',
  vigenteHasta: '2026-12-31T23:00:00.000Z',
  estado: 'borrador',
  version: 1,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  medio: null,
};

describe('HeroSlideEditorDialog', () => {
  const onClose = vi.fn();
  const onSave = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    onSave.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it('no renderiza contenido cuando está cerrado o sin diapositiva', () => {
    const { container } = render(
      <HeroSlideEditorDialog
        isOpen={false}
        slide={SAMPLE_SLIDE}
        isSaving={false}
        onClose={onClose}
        onSave={onSave}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('edita textos, scrim, rangos focales, vigencia y envía payload normalizado', async () => {
    render(
      <HeroSlideEditorDialog
        isOpen
        slide={SAMPLE_SLIDE}
        isSaving={false}
        errorMessage="Error de prueba"
        onClose={onClose}
        onSave={onSave}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Error de prueba');

    fireEvent.change(screen.getByLabelText('Título corto Namtrik'), {
      target: { value: '  Piurek  ' },
    });
    fireEvent.change(screen.getByLabelText('Título corto Español'), {
      target: { value: '  Laguna sagrada  ' },
    });
    fireEvent.change(screen.getByLabelText('Texto alternativo personalizado (alt)'), {
      target: { value: 'Paisaje de páramo' },
    });
    fireEvent.change(screen.getByLabelText('Intensidad del scrim'), {
      target: { value: 'alto' },
    });
    fireEvent.change(screen.getByLabelText('Vigente desde'), {
      target: { value: '2026-12-05T08:00' },
    });
    fireEvent.change(screen.getByLabelText('Vigente hasta'), {
      target: { value: '2026-12-20T18:00' },
    });
    fireEvent.click(screen.getByLabelText(/Diapositiva activa para el carrusel público/i));

    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '25' } });
    fireEvent.change(sliders[1], { target: { value: '35' } });
    fireEvent.change(sliders[2], { target: { value: '60' } });
    fireEvent.change(sliders[3], { target: { value: '70' } });

    const desktopFocalBtn = screen.getByRole('button', {
      name: /Seleccionar punto focal para escritorio/i,
    });
    vi.spyOn(desktopFocalBtn, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(desktopFocalBtn, { clientX: 80, clientY: 60 });

    const mobileFocalBtn = screen.getByRole('button', {
      name: /Seleccionar punto focal para móvil/i,
    });
    vi.spyOn(mobileFocalBtn, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 100,
      height: 200,
      right: 100,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(mobileFocalBtn, { clientX: 60, clientY: 140 });

    const form = document.getElementById('hero-slide-editor-form') as HTMLFormElement;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          tituloCortoNamtrik: 'Piurek',
          tituloCortoEspanol: 'Laguna sagrada',
          altTextOverride: 'Paisaje de páramo',
          scrimIntensity: 'alto',
          activo: false,
          focalX: 40,
          focalY: 60,
          mobileFocalX: 60,
          mobileFocalY: 70,
        }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
