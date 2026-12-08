import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { SemanticFieldSummary } from '@/types/semanticField';
import { SemanticFieldButton } from './SemanticFieldButton';

describe('SemanticFieldButton', () => {
  const mockFieldLeft: SemanticFieldSummary = {
    id: 'ya',
    name: 'Ya',
    nameSpanish: 'La Casa',
    shortDescription: 'El hogar y el fogón central de la vida Misak.',
    iconKey: 'house',
    position: { x: 20, y: 60 },
    drift: { amplitudeX: 6, amplitudeY: 8, duration: 10, delay: 0 },
  };

  const mockFieldRight: SemanticFieldSummary = {
    id: 'namui-nu-piro',
    name: 'Namui Nu Pirɵ',
    nameSpanish: 'Nuestro Territorio',
    shortDescription: 'El territorio como un todo.',
    iconKey: 'territory',
    position: { x: 82, y: 66 },
    drift: { amplitudeX: 6, amplitudeY: 8, duration: 10, delay: 0 },
  };

  it('tiene aria-label bilingüe correcto', () => {
    render(<SemanticFieldButton field={mockFieldLeft} index={0} onClick={vi.fn()} />);
    expect(screen.getByRole('button')).toHaveAttribute('aria-label', 'Explorar campo Ya: La Casa');
  });

  it('muestra únicamente ícono y texto Namtrik con lang="gum" en modo espiral sin castellano visible', () => {
    render(<SemanticFieldButton field={mockFieldLeft} index={0} onClick={vi.fn()} />);
    const button = screen.getByRole('button');
    expect(button.querySelector('svg')).toBeInTheDocument();
    const label = screen.getByText('Ya');
    expect(label).toHaveAttribute('lang', 'gum');
    expect(label).toHaveClass('font-namtrik');
    expect(button.textContent).not.toContain('La Casa');
  });

  it('degrada limpiamente a solo ícono (icon-only) >= 48x48px conservando aria-label completo', () => {
    render(
      <SemanticFieldButton
        field={mockFieldLeft}
        index={0}
        onClick={vi.fn()}
        displayMode="icon-only"
      />,
    );
    const button = screen.getByRole('button', { name: 'Explorar campo Ya: La Casa' });
    expect(button.querySelector('svg')).toBeInTheDocument();
    expect(button.textContent).toBe('');
    expect(button).toHaveClass('w-12', 'h-12', 'min-w-[48px]', 'min-h-[48px]', 'rounded-full');
  });

  it('dispara callback al hacer click en desktop y en táctil en un único toque', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<SemanticFieldButton field={mockFieldLeft} index={0} onClick={onClick} />);
    await user.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  describe('variant="global-catalog" (8.º botón hacia /campos)', () => {
    const catalogField: SemanticFieldSummary = {
      id: 'global-catalog',
      name: 'Campos semánticos',
      nameSpanish: 'Catálogo de Campos Semánticos',
      shortDescription: 'Explora la totalidad de los campos semánticos de la cultura Misak.',
      iconKey: 'cosmos-grid',
      position: { x: 50, y: 50 },
      drift: { amplitudeX: 0, amplitudeY: 0, duration: 0, delay: 0 },
    };

    it('renderiza como enlace accesible hacia /campos con icono cosmos-grid', () => {
      render(
        <MemoryRouter>
          <SemanticFieldButton
            variant="global-catalog"
            field={catalogField}
            to="/campos"
            onClick={vi.fn()}
          />
        </MemoryRouter>,
      );

      const link = screen.getByRole('link', { name: /campos semánticos/i });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', '/campos');
      expect(link.textContent).toContain('Campos semánticos');
      expect(link.querySelector('svg')).toBeInTheDocument();
    });

    it('dispara onClick al hacer click en el enlace global-catalog', async () => {
      const user = userEvent.setup();
      const handleClick = vi.fn();

      render(
        <MemoryRouter>
          <SemanticFieldButton
            variant="global-catalog"
            field={catalogField}
            to="/campos"
            onClick={handleClick}
          />
        </MemoryRouter>,
      );

      const link = screen.getByRole('link', { name: /campos semánticos/i });
      await user.click(link);
      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('en modo spatial inicia expandido, se auto-contrae a los 3.5s y se expande en hover/focus', () => {
      vi.useFakeTimers();

      // Simular puntero desktop (hover: hover y pointer: fine)
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('hover') || query.includes('pointer'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));

      render(
        <MemoryRouter>
          <SemanticFieldButton
            variant="global-catalog"
            field={catalogField}
            layoutMode="spatial"
            to="/campos"
          />
        </MemoryRouter>,
      );

      const link = screen.getByRole('link', { name: /campos semánticos/i });
      // 1. Inicia expandido en spatial mostrando padding horizontal
      expect(link.className).toContain('px-5');
      expect(link.className).not.toContain('w-12');

      // 2. Transcurren los 3500ms de auto-colapso a icon-only (w-12 / 48px)
      act(() => {
        vi.advanceTimersByTime(3500);
      });
      expect(link.className).toContain('w-12');
      expect(link.className).not.toContain('px-5');

      // 3. Hover en desktop lo re-expande
      act(() => {
        fireEvent.mouseEnter(link);
      });
      expect(link.className).toContain('px-5');
      expect(link.className).not.toContain('w-12');

      // 4. Mouse leave lo vuelve a contraer
      act(() => {
        fireEvent.mouseLeave(link);
      });
      expect(link.className).toContain('w-12');
      expect(link.className).not.toContain('px-5');

      vi.useRealTimers();
    });
  });

  describe('modos de layout responsivos', () => {
    it('soporta layoutMode="grid-mobile" con expansión predeterminada', () => {
      render(
        <SemanticFieldButton
          field={mockFieldLeft}
          index={1}
          layoutMode="grid-mobile"
          onClick={vi.fn()}
        />,
      );

      const button = screen.getByRole('button');
      expect(button.textContent).toContain('Ya');
    });

    it('soporta layoutMode="grid-tablet"', () => {
      render(
        <SemanticFieldButton
          field={mockFieldLeft}
          index={2}
          layoutMode="grid-tablet"
          onClick={vi.fn()}
        />,
      );

      const button = screen.getByRole('button');
      expect(button.textContent).toContain('Ya');
    });

    it('soporta layoutMode="grid-landscape-compact"', () => {
      render(
        <SemanticFieldButton
          field={mockFieldLeft}
          index={0}
          layoutMode="grid-landscape-compact"
          onClick={vi.fn()}
        />,
      );

      const button = screen.getByRole('button');
      expect(button.textContent).toContain('Ya');
    });
  });

  describe('preservación de coordenadas exactas de la espiral', () => {
    it('preserva las coordenadas [0, 100] calculadas por misakSpiralLayout sin re-clamp que despegue el ícono del SVG', () => {
      const exactField: SemanticFieldSummary = {
        ...mockFieldRight,
        position: { x: 97.5, y: 4.5 },
      };

      const { container } = render(
        <SemanticFieldButton field={exactField} index={0} onClick={vi.fn()} />,
      );

      const element = container.firstChild as HTMLElement;
      expect(element).toBeInTheDocument();
      expect(element.style.left).toBe('97.5%');
      expect(element.style.top).toBe('4.5%');
      expect(element.className).toContain('-translate-x-1/2');
      expect(element.className).toContain('-translate-y-[24px]');
    });
  });
});
