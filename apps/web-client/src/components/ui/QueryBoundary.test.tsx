import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DictionaryApiError } from '@/services/dictionaryApi';
import { DataError } from './QueryBoundary';

describe('QueryBoundary DataError (R-012)', () => {
  it('muestra aviso amigable de despertar ante errores 502/503/504', () => {
    const onRetry = vi.fn();
    render(<DataError error={new DictionaryApiError('Warming', 503)} onRetry={onRetry} />);

    expect(screen.getByText('El servicio está despertando')).toBeInTheDocument();
    expect(
      screen.getByText(/El servidor de datos está iniciando tras un periodo de inactividad/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('conserva el mensaje genérico cuando el error no corresponde a cold start', () => {
    render(<DataError error={new DictionaryApiError('Not found', 404)} />);

    expect(screen.getByText('No pudimos cargar el contenido')).toBeInTheDocument();
    expect(screen.getByText('Verifica tu conexión e inténtalo de nuevo.')).toBeInTheDocument();
  });
});
