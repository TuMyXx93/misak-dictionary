/**
 * useDictionary.test.tsx
 * Spec 016 (R-005) — Normalización .trim() en useSearchTerms y retención keepPreviousData
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResponse } from '@/services/dictionaryApi';
import { fetchSearch } from '@/services/dictionaryApi';
import { useSearchTerms } from './useDictionary';

vi.mock('@/services/dictionaryApi', async () => {
  const actual = await vi.importActual<typeof import('@/services/dictionaryApi')>(
    '@/services/dictionaryApi',
  );
  return {
    ...actual,
    fetchSearch: vi.fn(),
  };
});

describe('useSearchTerms (Spec 016 R-005)', () => {
  let queryClient: QueryClient;

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
  });

  it('normaliza la consulta con .trim() antes de consultar fetchSearch y evita consultas vacías', async () => {
    vi.mocked(fetchSearch).mockResolvedValue({
      data: [
        {
          id: '1',
          resultKey: 'termino:1',
          namtrikTermino: 'Ya',
          espanolTermino: 'Casa',
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    const { result, rerender } = renderHook(({ q }: { q: string }) => useSearchTerms(q), {
      initialProps: { q: '   ' },
      wrapper,
    });

    expect(fetchSearch).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();

    rerender({ q: '  ya  ' });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(fetchSearch).toHaveBeenCalledTimes(1);
    expect(fetchSearch).toHaveBeenCalledWith('ya', expect.any(AbortSignal));

    // Una nueva consulta equivalente con espacios distintos reutiliza la misma cache key
    rerender({ q: 'ya' });
    expect(fetchSearch).toHaveBeenCalledTimes(1);
  });

  it('conserva los datos previos (keepPreviousData) mientras resuelve una nueva consulta', async () => {
    vi.mocked(fetchSearch).mockResolvedValueOnce({
      data: [
        {
          id: '8',
          resultKey: 'campo:8',
          namtrikTermino: 'Ya',
          espanolTermino: 'La casa',
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    const deferred: { resolve: ((val: SearchResponse) => void) | null } = { resolve: null };
    vi.mocked(fetchSearch).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          deferred.resolve = resolve;
        }),
    );

    const { result, rerender } = renderHook(({ q }: { q: string }) => useSearchTerms(q), {
      initialProps: { q: 'ya' },
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.data?.data[0]?.namtrikTermino).toBe('Ya');
    });

    rerender({ q: 'yal' });

    await waitFor(() => {
      expect(deferred.resolve).not.toBeNull();
    });
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data?.data[0]?.namtrikTermino).toBe('Ya');

    deferred.resolve?.({
      data: [
        {
          id: '9',
          resultKey: 'termino:9',
          namtrikTermino: 'Yalɵmɵ',
          espanolTermino: 'Yacuma',
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    await waitFor(() => {
      expect(result.current.isPlaceholderData).toBe(false);
      expect(result.current.data?.data[0]?.namtrikTermino).toBe('Yalɵmɵ');
    });
  });
});
