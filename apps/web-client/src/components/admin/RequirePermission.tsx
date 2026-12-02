/**
 * RequirePermission
 * Spec 006 (R-004) — Bloquea el renderizado de componentes y peticiones de datos si
 * el usuario carece del permiso o rol requerido, mostrando mensaje accesible «Sin permiso».
 */

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getRoleDisplayName } from '@/pages/admin/usuarios/roleCatalog';
import { resolveFirstAllowedRoute } from '@/shared/adminRoutes';
import { useAuthStore } from '@/stores/authStore';

interface RequirePermissionProps {
  permission?: string;
  anyOfPermissions?: readonly string[];
  role?: string;
  children: ReactNode;
}

export const RequirePermission = ({
  permission,
  anyOfPermissions,
  role,
  children,
}: RequirePermissionProps) => {
  const { user, hasPermission, hasRole } = useAuthStore();

  const hasRequiredPermission = anyOfPermissions?.length
    ? anyOfPermissions.some((p) => hasPermission(p))
    : !permission || hasPermission(permission);

  const authorized = hasRequiredPermission && (!role || hasRole(role));

  if (!authorized) {
    const firstAllowedRoute = resolveFirstAllowedRoute(user);
    const roleLabel = user
      ? user.roles?.[0]
        ? getRoleDisplayName(user.roles[0])
        : (user.username ?? 'editorial')
      : 'invitado';

    return (
      <div
        role="alert"
        aria-live="assertive"
        className="p-8 max-w-lg mx-auto text-center bg-[var(--admin-surface)] border border-[var(--admin-border)] rounded-2xl shadow-sm my-8 flex flex-col items-center gap-4"
      >
        <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-300">
          <svg
            aria-hidden="true"
            className="w-6 h-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>
        <h2 className="text-xl font-display font-bold text-[var(--admin-text)]">
          Acceso restringido a esta sección
        </h2>
        <p className="text-sm text-[var(--admin-text-secondary)] leading-relaxed">
          Tu perfil actual ({roleLabel}) no incluye acceso a esta sección. Si necesitas habilitarla
          para tu labor editorial, comunícate con un Administrador.
        </p>
        <Link
          to={firstAllowedRoute}
          className="inline-flex items-center justify-center px-4 py-2 rounded-xl text-sm font-semibold bg-[#0055AA] text-white hover:bg-[#004488] transition-colors min-h-[48px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52D6D]"
        >
          Ir a mi sección principal
        </Link>
      </div>
    );
  }

  return <>{children}</>;
};
