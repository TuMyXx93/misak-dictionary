import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { IMAGES } from '@/constants/assets';
import { PublicShellProvider } from '@/contexts/PublicShellContext';
import { renderWithQueryClient } from '../test/renderWithQueryClient';
import { Home } from './Home';

const renderHome = () =>
  renderWithQueryClient(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Home', () => {
  it('renderiza correctamente', async () => {
    renderHome();
    await waitFor(() => {
      expect(document.body).toBeInTheDocument();
    });
  });

  it('mantiene la cabecera pública oculta e inerte en el Hero inicial de la home', async () => {
    const { container } = renderHome();
    await waitFor(() => {
      const header = container.querySelector('header');
      expect(header).toBeInTheDocument();
      expect(header).toHaveClass('opacity-0', '-translate-y-full', 'pointer-events-none');
      expect(header).toHaveAttribute('inert');
    });
  });

  it('omite los elementos editoriales retirados del contenido del home', async () => {
    renderHome();
    await waitFor(() => {
      expect(screen.queryByText('Pueblo Misak · Resguardo de Guambia')).not.toBeInTheDocument();
      expect(
        screen.queryByText(
          'Explora la palabra viva a través del territorio, la memoria oral y los campos semánticos ancestrales.',
        ),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('Memoria Audiovisual · Nupirau')).not.toBeInTheDocument();
      expect(screen.queryByText('Cosmovisión y Lengua Namtrik')).not.toBeInTheDocument();
      expect(screen.queryByText('Magenta')).not.toBeInTheDocument();
      expect(screen.queryByText('Azul Piurek')).not.toBeInTheDocument();
      expect(screen.queryByText('Blanco')).not.toBeInTheDocument();
      expect(screen.queryByText('Negro Nupirau')).not.toBeInTheDocument();
      expect(screen.queryByText('Identidad y Autoridad Ancestral')).not.toBeInTheDocument();
      expect(
        screen.queryByText('Magenta · Azul Piurek · Blanco · Negro Nupirau'),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText('Autoridad ancestral, territorio y palabra viva'),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText('Investigación comunitaria Namtrik – Castellano'),
      ).not.toBeInTheDocument();
    });
  });

  it('usa el MainLayout con ámbito público oscuro Misak sin scroll-snap ni scroller interno', async () => {
    const { container } = renderHome();
    await waitFor(() => {
      const layout = container.querySelector('.misak-public-scope');
      expect(layout).toBeInTheDocument();
      expect(layout).not.toHaveClass('snap-y', 'overflow-y-scroll');
    });
  });

  it('renderiza HeroSection', async () => {
    renderHome();
    await waitFor(() => {
      const heroTitle = screen.getByText('Diccionario');
      expect(heroTitle).toBeInTheDocument();
    });
  });

  it('renderiza VideoSection con fachada ligera y monta el iframe al pulsar reproducir', async () => {
    const { container } = renderHome();
    const playButton = await screen.findByRole('button', {
      name: /Reproducir video: Recorrido del territorio Misak/i,
    });
    expect(container.querySelector('iframe')).toBeNull();

    fireEvent.click(playButton);
    await waitFor(() => {
      const iframe = container.querySelector('iframe');
      expect(iframe).toBeInTheDocument();
    });
  });

  it('renderiza InfoSection', async () => {
    renderHome();
    await waitFor(() => {
      const infoTitle = screen.getByText('El Territorio como metáfora');
      expect(infoTitle).toBeInTheDocument();
    });
  });

  it('renderiza GallerySection', async () => {
    renderHome();
    await waitFor(() => {
      const galleryTitle = screen.getByText('Bandera del pueblo Misak');
      expect(galleryTitle).toBeInTheDocument();
      expect(IMAGES.GALLERY.LINGUISTIC_TEAM_TEMP).toBe('/brand/equipo-linguistico-misak.svg');
    });
  });

  it('renderiza CreditsSection', async () => {
    renderHome();
    await waitFor(() => {
      const creditsTitle = screen.getByRole('heading', { name: 'Créditos' });
      expect(creditsTitle).toBeInTheDocument();
    });
  });

  it('todas las secciones están en el orden correcto sin snap-start y con capítulos scroll-mt-16', async () => {
    const { container } = renderHome();
    await waitFor(() => {
      const sections = Array.from(container.querySelectorAll('section'));
      expect(sections.length).toBe(5);
      expect(sections.map((s) => s.id)).toEqual([
        'inicio',
        'recorrido',
        'territorio-metafora',
        'simbolos',
        'creditos',
      ]);
      expect(container.querySelectorAll('section.snap-start')).toHaveLength(0);
      expect(sections[0]).toHaveClass('min-h-svh');
      for (const chapter of sections.slice(1)) {
        expect(chapter).toHaveClass('scroll-mt-16');
        expect(chapter).not.toHaveClass('min-h-dvh');
      }
    });
  });

  it('registra Wamtɵrmarɵpik como título de la raíz / para evitar prefijos "Inicio —" en <title>', async () => {
    const setPageTitle = vi.fn();
    renderWithQueryClient(
      <PublicShellProvider value={{ hasPublicShell: true, setPageTitle }}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<Home />} />
          </Routes>
        </MemoryRouter>
      </PublicShellProvider>,
    );

    await waitFor(() => {
      expect(setPageTitle).toHaveBeenCalledWith('Wamtɵrmarɵpik');
    });
  });
});
