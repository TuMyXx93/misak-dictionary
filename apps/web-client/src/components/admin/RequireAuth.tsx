/**
 * RequireAuth
 * Spec 006 (R-001, R-028) & Spec 020 (R-002) — Guarda de autenticación para rutas administrativas.
 * Preserva la pantalla sin redirigir a /admin/login cuando existe un fallo transitorio de conexión,
 * permitiendo reintento manual y autorecuperación en eventos `online` / `visibilitychange`.
 */

import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { restoreSession } from '@/services/adminHttp';
import { useAuthStore } from '@/stores/authStore';

interface RequireAuthProps {
  children?: ReactNode;
}

export const RequireAuth = ({ children }: RequireAuthProps) => {
  const location = useLocation();
  const { isAuthenticated, user, connectionIssue, clearSession, clearConnectionIssue } =
    useAuthStore();
  const [isVerifying, setIsVerifying] = useState(!isAuthenticated);
  const [isRetrying, setIsRetrying] = useState(false);
  const wasAuthenticatedRef = useRef(isAuthenticated);

  useEffect(() => {
    if (isAuthenticated) {
      wasAuthenticatedRef.current = true;
    }
  }, [isAuthenticated]);

  const attemptRestore = useCallback(async () => {
    setIsRetrying(true);
    try {
      const restoredUser = await restoreSession();
      if (restoredUser) {
        clearConnectionIssue();
        return;
      }
      if (!useAuthStore.getState().connectionIssue) {
        clearSession();
      }
    } catch {
      if (!useAuthStore.getState().connectionIssue) {
        clearSession();
      }
    } finally {
      setIsVerifying(false);
      setIsRetrying(false);
    }
  }, [clearConnectionIssue, clearSession]);

  useEffect(() => {
    let isMounted = true;

    async function checkExistingSession() {
      if (isAuthenticated) {
        if (isMounted) {
          setIsVerifying(false);
        }
        return;
      }

      try {
        // Spec 008 (R-001): Restaura la sesión en F5 con refresh single-flight
        const restoredUser = await restoreSession();
        if (!isMounted) return;
        if (restoredUser) {
          clearConnectionIssue();
        } else if (!useAuthStore.getState().connectionIssue) {
          clearSession();
        }
      } catch (_err) {
        if (isMounted && !useAuthStore.getState().connectionIssue) {
          clearSession();
        }
      } finally {
        if (isMounted) {
          setIsVerifying(false);
        }
      }
    }

    void checkExistingSession();

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, clearConnectionIssue, clearSession]);

  // Autorecuperación cuando vuelva la red o la pestaña regrese a primer plano
  useEffect(() => {
    if (isAuthenticated || !connectionIssue) {
      return;
    }

    const handleOnline = () => {
      void attemptRestore();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void attemptRestore();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, connectionIssue, attemptRestore]);

  if (isVerifying) {
    return (
      <div className="min-h-screen bg-background-dark flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <output
            aria-label="Verificando sesión"
            className="block w-8 h-8 rounded-full border-2 border-primary/20 border-t-primary animate-spin"
          />
          <span className="text-sm text-text-muted">Verificando sesión...</span>
        </div>
      </div>
    );
  }

  if ((!isAuthenticated || !user) && connectionIssue) {
    return (
      <div className="min-h-screen bg-background-dark flex items-center justify-center p-4">
        <output
          aria-live="polite"
          className="block max-w-md w-full rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 text-center space-y-4"
        >
          <p className="text-base font-semibold text-white">Reconectando con el servidor…</p>
          <p className="text-sm text-gray-200">{connectionIssue.message}</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void attemptRestore()}
              disabled={isRetrying}
              className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0055AA] hover:bg-[#004488] text-white font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isRetrying ? 'Reintentando…' : 'Reintentar'}
            </button>
            <Link
              to="/admin/login"
              className="w-full sm:w-auto inline-flex items-center justify-center min-h-[48px] px-4 py-2.5 rounded-xl border border-white/20 text-sm text-gray-200 hover:bg-white/10 transition-colors"
            >
              Ir a inicio de sesión
            </Link>
          </div>
        </output>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    // Si la sesión ya estaba activa y se cerró voluntariamente, no arrastrar 'from'
    if (wasAuthenticatedRef.current) {
      return <Navigate to="/admin/login" replace />;
    }
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  // R-028: Cambio de contraseña obligatorio en primer acceso
  if (user.mustChangePassword && location.pathname !== '/admin/cambiar-password') {
    return <Navigate to="/admin/cambiar-password" replace />;
  }

  return children ?? null;
};
