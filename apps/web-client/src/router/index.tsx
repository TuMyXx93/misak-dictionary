/**
 * Router — Exploración Pública & Panel Administrativo
 * Spec 006 (R-001, R-004, R-023, T-051) · Spec 015 (R-002, R-003)
 *
 * Uses createBrowserRouter (RR7 data router API) with RootLayout (<ScrollRestoration />),
 * persistent PublicLayout, and route.lazy for code splitting without global Suspense flashes.
 */

import { LoadingScreen } from '@components/ui/LoadingScreen';
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  type RouteObject,
  ScrollRestoration,
} from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { RequireAuth } from '@/components/admin/RequireAuth';
import { RequirePermission } from '@/components/admin/RequirePermission';
import { PublicLayout } from '@/components/layouts/PublicLayout';
import { PERMISSIONS, type Permission } from '@/shared/permissions';
import { firstAllowedRoute, useAuthStore } from '@/stores/authStore';

// biome-ignore lint/style/useComponentExportOnlyModules: componente auxiliar interno de layout raíz del router
const RootLayout = () => (
  <>
    <Outlet />
    <ScrollRestoration />
  </>
);

// biome-ignore lint/style/useComponentExportOnlyModules: componente auxiliar interno de redirección del router
const AdminIndexRedirect = () => {
  const { user } = useAuthStore();
  return <Navigate to={firstAllowedRoute(user)} replace />;
};

const withPermission = (
  permission: Permission,
  Page: React.ComponentType,
  anyOfPermissions?: Permission[],
): React.ComponentType => {
  const GuardedRoute = () => (
    <RequirePermission permission={permission} anyOfPermissions={anyOfPermissions}>
      <Page />
    </RequirePermission>
  );
  return GuardedRoute;
};

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    HydrateFallback: LoadingScreen,
    children: [
      // Public shell (persistent header, live region, focus/deep-link & global search)
      {
        element: <PublicLayout />,
        children: [
          {
            path: '/',
            lazy: async () => ({
              Component: (await import('@pages/Home')).Home,
            }),
          },
          {
            path: '/campos',
            lazy: async () => ({
              Component: (await import('@pages/CamposIndex')).CamposIndex,
            }),
          },
          {
            path: '/campos/:fieldSlug',
            lazy: async () => ({
              Component: (await import('@pages/CampoPage')).CampoPage,
            }),
          },
          {
            path: '/campos/:fieldSlug/:subfieldSlug',
            lazy: async () => ({
              Component: (await import('@pages/SubfieldPage')).SubfieldPage,
            }),
          },
          {
            path: '/campos/:fieldSlug/:subfieldSlug/:microfieldSlug',
            lazy: async () => ({
              Component: (await import('@pages/MicrofieldPage')).MicrofieldPage,
            }),
          },
        ],
      },

      // Admin login (public inside admin space)
      {
        path: '/admin/login',
        lazy: async () => ({
          Component: (await import('@/pages/admin/LoginPage')).LoginPage,
        }),
      },

      // Protected Admin Panel routes (R-001, R-004)
      {
        path: '/admin',
        element: (
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <AdminIndexRedirect /> },
          {
            path: 'cambiar-password',
            lazy: async () => ({
              Component: (await import('@/pages/admin/CambiarPasswordPage')).CambiarPasswordPage,
            }),
          },
          {
            path: 'sentidos',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.DICCIONARIO_LEER,
                (await import('@/pages/admin/SentidosPage')).SentidosPage,
              ),
            }),
          },
          {
            path: 'taxonomia',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.DICCIONARIO_LEER,
                (await import('@/pages/admin/TaxonomiaAdminPage')).TaxonomiaAdminPage,
              ),
            }),
          },
          {
            path: 'sentidos/nuevo',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.DICCIONARIO_ESCRIBIR,
                (await import('@/pages/admin/SentidoEditorPage')).SentidoEditorPage,
              ),
            }),
          },
          {
            path: 'sentidos/:id/editar',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.DICCIONARIO_ESCRIBIR,
                (await import('@/pages/admin/SentidoEditorPage')).SentidoEditorPage,
              ),
            }),
          },
          {
            path: 'medios',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.MEDIOS_LEER,
                (await import('@/pages/admin/AdminMediaPage')).AdminMediaPage,
              ),
            }),
          },
          {
            path: 'portada',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.MEDIOS_ESCRIBIR,
                (await import('@/pages/admin/AdminPortadaPage')).AdminPortadaPage,
                [
                  PERMISSIONS.MEDIOS_ESCRIBIR,
                  PERMISSIONS.AJUSTES_GESTIONAR,
                  PERMISSIONS.TAXONOMIA_RATIFICAR,
                ],
              ),
            }),
          },
          {
            path: 'revision',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.DICCIONARIO_LEER,
                (await import('@/pages/admin/RevisionPage')).RevisionPage,
                [
                  PERMISSIONS.DICCIONARIO_LEER,
                  PERMISSIONS.TAXONOMIA_RATIFICAR,
                  PERMISSIONS.TAXONOMIA_REVERTIR,
                ],
              ),
            }),
          },
          {
            path: 'dashboard',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.DICCIONARIO_LEER,
                (await import('@/pages/admin/DashboardPage')).DashboardPage,
                [PERMISSIONS.DICCIONARIO_LEER, PERMISSIONS.AUDITORIA_LEER],
              ),
            }),
          },
          {
            path: 'papelera',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.DICCIONARIO_BORRAR,
                (await import('@/pages/admin/PapeleraPage')).PapeleraPage,
                [PERMISSIONS.DICCIONARIO_BORRAR, PERMISSIONS.MEDIOS_BORRAR],
              ),
            }),
          },
          {
            path: 'usuarios',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.USUARIOS_GESTIONAR,
                (await import('@/pages/admin/UsuariosPage')).UsuariosPage,
              ),
            }),
          },
          {
            path: 'auditoria',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.AUDITORIA_LEER,
                (await import('@/pages/admin/AuditoriaPage')).AuditoriaPage,
              ),
            }),
          },
          {
            path: 'ajustes',
            lazy: async () => ({
              Component: withPermission(
                PERMISSIONS.AJUSTES_GESTIONAR,
                (await import('@/pages/admin/AjustesPage')).AjustesPage,
              ),
            }),
          },
        ],
      },

      // 404 Fallback
      {
        path: '*',
        lazy: async () => ({
          Component: (await import('@pages/NotFound')).NotFound,
        }),
      },
    ],
  },
];

export const router = createBrowserRouter(routes, { basename: '/' });
