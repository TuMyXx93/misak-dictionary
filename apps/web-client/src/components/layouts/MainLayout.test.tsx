import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PublicShellProvider } from '@/contexts/PublicShellContext';
import { MainLayout } from './MainLayout';

describe('MainLayout', () => {
  it('renderiza correctamente', () => {
    const { container } = render(
      <MainLayout>
        <div>Test Content</div>
      </MainLayout>,
    );

    expect(container).toBeInTheDocument();
  });

  it('renderiza los children correctamente', () => {
    const { getByText } = render(
      <MainLayout>
        <div>Test Content</div>
      </MainLayout>,
    );

    expect(getByText('Test Content')).toBeInTheDocument();
  });

  it('usa el flujo de documento raíz sin scroll-snap ni scroller anidado (Spec 015 Opción 2)', () => {
    const { container } = render(
      <MainLayout>
        <div>Content</div>
      </MainLayout>,
    );

    const wrapper = container.querySelector('.misak-public-scope');
    expect(wrapper).toBeInTheDocument();
    expect(wrapper).toHaveClass('min-h-dvh');
    expect(wrapper).not.toHaveClass(
      'snap-y',
      'snap-proximity',
      'md:snap-mandatory',
      'overflow-y-scroll',
      'h-dvh',
    );
  });

  it('delega al shell persistente cuando hasPublicShell es true', () => {
    const { container, getByText } = render(
      <PublicShellProvider value={{ hasPublicShell: true, setPageTitle: () => {} }}>
        <MainLayout>
          <div>Shell Content</div>
        </MainLayout>
      </PublicShellProvider>,
    );

    expect(getByText('Shell Content')).toBeInTheDocument();
    expect(container.querySelector('#home-scroll-container')).toBeNull();
  });

  it('permite múltiples children', () => {
    const { getByText } = render(
      <MainLayout>
        <div>First Section</div>
        <div>Second Section</div>
        <div>Third Section</div>
      </MainLayout>,
    );

    expect(getByText('First Section')).toBeInTheDocument();
    expect(getByText('Second Section')).toBeInTheDocument();
    expect(getByText('Third Section')).toBeInTheDocument();
  });
});
