/**
 * QueryBoundary Components
 * Spec 003 — Integración vertical
 * Estados de carga/error para vistas alimentadas por API.
 */

import { isColdStartError } from '@/lib/queryRetry';

export const DataLoading = ({ label = 'Cargando…' }: { label?: string }) => (
  <output className="flex items-center justify-center py-16" aria-live="polite">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      <p className="text-text-muted text-sm">{label}</p>
    </div>
  </output>
);

export const DataError = ({ onRetry, error }: { onRetry?: () => void; error?: unknown }) => {
  const coldStart = isColdStartError(error);

  return (
    <div className="flex items-center justify-center py-16" role="alert">
      <div className="text-center">
        <p className="text-lg text-primary mb-2">
          {coldStart ? 'El servicio está despertando' : 'No pudimos cargar el contenido'}
        </p>
        <p className="text-sm text-text-muted mb-4">
          {coldStart
            ? 'El servidor de datos está iniciando tras un periodo de inactividad. Intenta nuevamente en unos segundos.'
            : 'Verifica tu conexión e inténtalo de nuevo.'}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 rounded-lg border border-primary/40 text-primary hover:bg-primary/10 transition-colors"
          >
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
};
